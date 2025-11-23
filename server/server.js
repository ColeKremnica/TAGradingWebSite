// ==========================
// Imports & App Setup
// ==========================
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import rateLimit from "express-rate-limit";

const app = express();
//const preferredPort = 80;
const PORT = 8080;

// ==========================
// Security Middleware
// ==========================

// Limit JSON request body size to prevent abuse
app.use(express.json({ limit: "10kb" }));

// Basic rate limiting — 60 requests per minute per IP
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: "Too many requests, please try again later",
});
app.use(limiter);

// ==========================
// File & Database Setup
// ==========================
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.resolve(__dirname, "./data/courses.db");

// Initialize SQLite connection
const db = new Database(dbPath);
db.pragma("foreign_keys = ON"); // enforce FK constraints

// ==========================
// Table Creation
// ==========================
db.exec(`
-- ==========================
-- USERS (accounts for login)
-- ==========================
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  firstName TEXT NOT NULL,
  lastName TEXT NOT NULL,
  passwordHash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'ta', 'student')),
  mustChangePassword INTEGER DEFAULT 1,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);

-- =========================================
-- COURSES (term + code + section)
-- =========================================
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  termCode TEXT NOT NULL,
  courseName TEXT NOT NULL,
  section TEXT NOT NULL,
  UNIQUE(termCode, section)
);

-- =========================================
-- COURSE MEMBERS (users enrolled in course)
-- =========================================
CREATE TABLE IF NOT EXISTS course_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  courseId INTEGER NOT NULL,
  userId INTEGER NOT NULL,
  FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE,
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(courseId, userId)
);

-- =========================================
-- SIGNUP SHEETS (one per course + assignment)
-- =========================================
CREATE TABLE IF NOT EXISTS signup_sheets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  courseId INTEGER NOT NULL,
  assignmentName TEXT NOT NULL,
  notBefore TEXT,
  notAfter TEXT,
  FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE,
  UNIQUE(courseId, assignmentName)
);

-- =========================================
-- SLOTS (within a signup sheet)
-- =========================================
CREATE TABLE IF NOT EXISTS slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sheetId INTEGER NOT NULL,
  startTime TEXT NOT NULL,
  endTime TEXT NOT NULL,
  maxMembers INTEGER NOT NULL,
  FOREIGN KEY (sheetId) REFERENCES signup_sheets(id) ON DELETE CASCADE
);

-- =========================================
-- SIGNUPS (student signs up for a slot)
-- =========================================
CREATE TABLE IF NOT EXISTS signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slotId INTEGER NOT NULL,
  userId INTEGER NOT NULL,
  signupTime TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (slotId) REFERENCES slots(id) ON DELETE CASCADE,
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(slotId, userId)
);

-- =========================================
-- GRADES (one per signup)
-- =========================================
CREATE TABLE IF NOT EXISTS grades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  signupId INTEGER NOT NULL,
  mark REAL,
  bonus REAL,
  penalty REAL,
  comment TEXT,
  gradedBy INTEGER,
  gradedAt TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (signupId) REFERENCES signups(id) ON DELETE CASCADE,
  FOREIGN KEY (gradedBy) REFERENCES users(id) ON DELETE SET NULL
);

-- =========================================
-- AUDIT LOG (changes to a grade)
-- =========================================
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  signupId INTEGER NOT NULL,
  userId INTEGER NOT NULL,
  timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
  description TEXT,
  type TEXT NOT NULL,
  FOREIGN KEY (signupId) REFERENCES signups(id) ON DELETE CASCADE,
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);
`);

// ==========================
// Helper Sanitization Functions
// ==========================

// Remove HTML tags & limit string length
function sanitizeString(str, maxLen) {
  if (typeof str !== "string") return "";
  return str.replace(/<[^>]*>?/gm, "").substring(0, maxLen);
}

// Validate and clamp numeric values
function sanitizeNumber(num, min, max) {
  if (!Number.isInteger(num)) return null;
  if (min !== undefined && num < min) return null;
  if (max !== undefined && num > max) return null;
  return num;
}

// Ensure array size limit
function sanitizeArray(arr, maxLen) {
  if (!Array.isArray(arr)) return [];
  if (arr.length > maxLen) arr = arr.slice(0, maxLen);
  return arr;
}

// ==========================
// === COURSES ENDPOINTS ===
// ==========================

// Create a new course
app.post("/api/courses", (req, res) => {
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const courseName = sanitizeString(req.body.courseName, 100);
  const section = sanitizeNumber(Number(req.body.section) || 1, 1, 99);

  if (termCode === null) return res.status(400).json({ error: "Term code must be 1-9999" });
  if (section === null) return res.status(400).json({ error: "Section must be 1-99" });
  if (!courseName) return res.status(400).json({ error: "Course name required" });

  try {
    db.prepare(`INSERT INTO courses (termCode, courseName, section) VALUES (?, ?, ?)`)
      .run(termCode, courseName, section);
    res.status(201).json({ message: "Course created", termCode, section });
  } catch (err) {
    if (err.message.includes("UNIQUE"))
      return res.status(400).json({ error: "Course already exists" });
    res.status(500).json({ error: err.message });
  }
});

// Get all courses
app.get("/api/courses", (req, res) => {
  try {
    res.json(db.prepare(`SELECT * FROM courses`).all());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a course
app.delete("/api/courses", (req, res) => {
  const termCode = sanitizeNumber(Number(req.query.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.query.section) || 1, 1, 99);

  if (termCode === null) return res.status(400).json({ error: "Invalid termCode" });

  try {
    const result = db.prepare(`DELETE FROM courses WHERE termCode=? AND section=?`).run(termCode, section);
    if (!result.changes) return res.status(404).json({ error: "Course not found" });
    res.json({ message: "Course deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================
// === MEMBERS ENDPOINTS ===
// ==========================

// Add members to a course
app.post("/api/courses/members", (req, res) => {
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.body.section) || 1, 1, 99);
  const members = sanitizeArray(req.body.members, 50);

  // Ensure course exists before adding members
  const course = db.prepare(`SELECT * FROM courses WHERE termCode=? AND section=?`).get(termCode, section);
  if (!course) return res.status(404).json({ error: "Course not found" });

  const insert = db.prepare(`
    INSERT INTO members (memberID, firstName, lastName, role, termCode, section)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  let added = 0, ignored = [];
  for (const m of members) {
    const id = sanitizeString(m.memberID, 8);
    if (!id || id.length !== 8) continue;
    try {
      insert.run(id, sanitizeString(m.firstName, 200), sanitizeString(m.lastName, 200), sanitizeString(m.role, 10), termCode, section);
      added++;
    } catch (err) {
      if (err.message.includes("UNIQUE")) ignored.push(id);
    }
  }
  res.json({ addedCount: added, ignored });
});

// Get all members for a course
app.get("/api/courses/members", (req, res) => {
  const termCode = sanitizeNumber(Number(req.query.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.query.section) || 1, 1, 99);
  const role = sanitizeString(req.query.role || "", 10);

  let query = `SELECT * FROM members WHERE termCode=? AND section=?`;
  const params = [termCode, section];
  if (role) { query += " AND role=?"; params.push(role); }

  try {
    res.json(db.prepare(query).all(...params));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete selected members
app.delete("/api/courses/members", (req, res) => {
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.body.section) || 1, 1, 99);
  const memberIDs = sanitizeArray(req.body.memberIDs, 50)
    .map(id => sanitizeString(id, 8))
    .filter(id => id.length === 8);

  if (!memberIDs.length) return res.status(400).json({ error: "No valid member IDs" });

  const placeholders = memberIDs.map(() => "?").join(",");
  const query = `DELETE FROM members WHERE memberID IN (${placeholders}) AND termCode=? AND section=?`;

  try {
    const result = db.prepare(query).run(...memberIDs, termCode, section);
    res.json({ deletedCount: result.changes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================
// === SIGNUP SHEETS ===
// ==========================

// Create a new signup sheet
app.post("/api/signup-sheets", (req, res) => {
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.body.section) || 1, 1, 99);
  const assignmentName = sanitizeString(req.body.assignmentName, 100);
  const notBefore = sanitizeNumber(Number(req.body.notBefore));
  const notAfter = sanitizeNumber(Number(req.body.notAfter));

  try {
    const info = db.prepare(`INSERT INTO signup_sheets (termCode, section, assignmentName, notBefore, notAfter) VALUES (?, ?, ?, ?, ?)`)
      .run(termCode, section, assignmentName, notBefore, notAfter);
    res.status(201).json({ message: "Signup sheet created", sheetID: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get signup sheets for a course
app.get("/api/signup-sheets", (req, res) => {
  const termCode = sanitizeNumber(Number(req.query.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.query.section) || 1, 1, 99);
  try {
    res.json(db.prepare(`SELECT * FROM signup_sheets WHERE termCode=? AND section=?`).all(termCode, section));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete signup sheet
app.delete("/api/signup-sheets/:sheetID", (req, res) => {
  const sheetID = sanitizeNumber(Number(req.params.sheetID));
  try {
    const result = db.prepare(`DELETE FROM signup_sheets WHERE sheetID=?`).run(sheetID);
    if (!result.changes) return res.status(404).json({ error: "Signup sheet not found" });
    res.json({ message: "Signup sheet deleted" });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==========================
// === SLOTS ===
// ==========================

// Create slots for a signup sheet
app.post("/api/slots", (req, res) => {
  const sheetID = sanitizeNumber(Number(req.body.sheetID));
  const start = sanitizeNumber(Number(req.body.start));
  const slotDuration = sanitizeNumber(Number(req.body.slotDuration), 1, 240);
  const numSlots = sanitizeNumber(Number(req.body.numSlots), 1, 99);
  const maxMembers = sanitizeNumber(Number(req.body.maxMembers), 1, 99);

  const insert = db.prepare(`INSERT INTO slots (sheetID, startTime, slotDuration, maxMembers) VALUES (?, ?, ?, ?)`);

  let created = 0;
  for (let i = 0; i < numSlots; i++) {
    const startTime = start + i * slotDuration * 60; // create sequential slots
    insert.run(sheetID, startTime, slotDuration, maxMembers);
    created++;
  }

  res.status(201).json({ message: "Slots created", count: created });
});

// Get all slots for a sheet
app.get("/api/slots", (req, res) => {
  const sheetID = Number(req.query.sheetID);
  try {
    const slots = db.prepare(`SELECT slotID, sheetID, startTime, slotDuration, maxMembers FROM slots WHERE sheetID=? ORDER BY startTime ASC`).all(sheetID);
    res.json(slots);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================
// === SIGNUPS ===
// ==========================

// Register a member for a slot
app.post("/api/signups", (req, res) => {
  const sheetID = sanitizeNumber(Number(req.body.sheetID));
  const slotID = sanitizeNumber(Number(req.body.slotID));
  const memberID = sanitizeString(req.body.memberID, 8);
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.body.section) || 1, 1, 99);

  // Validate slot and member existence
  const slot = db.prepare(`SELECT * FROM slots WHERE slotID=?`).get(slotID);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const member = db.prepare(`SELECT * FROM members WHERE memberID=? AND termCode=? AND section=?`)
    .get(memberID, termCode, section);
  if (!member) return res.status(404).json({ error: "Member not found in this course" });

  // Ensure slot not full and member not already signed up
  const count = db.prepare(`SELECT COUNT(*) as cnt FROM signups WHERE slotID=?`).get(slotID).cnt;
  if (count >= slot.maxMembers) return res.status(400).json({ error: "Slot is full" });

  const existing = db.prepare(`SELECT * FROM signups WHERE slotID=? AND memberID=?`).get(slotID, memberID);
  if (existing) return res.status(400).json({ error: "Member already signed up" });

  // Add signup
  db.prepare(`INSERT INTO signups (sheetID, slotID, memberID, termCode, section) VALUES (?, ?, ?, ?, ?)`)
    .run(sheetID, slotID, memberID, termCode, section);
  res.json({ message: "Member signed up" });
});

// ==========================
// === GRADES ===
// ==========================

// Get all grades for a slot
app.get("/api/grades/slot/:slotID", (req, res) => {
  const slotID = sanitizeNumber(Number(req.params.slotID));
  const slot = db.prepare(`SELECT * FROM slots WHERE slotID=?`).get(slotID);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const members = db.prepare(`
    SELECT m.memberID, m.firstName, m.lastName, m.role, g.grade, g.comment
    FROM signups s
    JOIN members m ON s.memberID=m.memberID AND s.termCode=m.termCode AND s.section=m.section
    LEFT JOIN grades g ON g.slotID=s.slotID AND g.memberID=s.memberID
    WHERE s.slotID=?
  `).all(slotID);

  res.json({ slot, members });
});

// Add or update a grade
app.post("/api/grades", (req, res) => {
  const memberID = sanitizeString(req.body.memberID, 8);
  const slotID = sanitizeNumber(Number(req.body.slotID));
  const grade = sanitizeNumber(Number(req.body.grade), 0, 999);
  const comment = sanitizeString(req.body.comment || "", 500);

  const existing = db.prepare(`SELECT * FROM grades WHERE memberID=? AND slotID=?`).get(memberID, slotID);

  if (existing) {
    const newComment = comment ? (existing.comment ? existing.comment + "\n" + comment : comment) : existing.comment;
    db.prepare(`UPDATE grades SET grade=?, comment=? WHERE memberID=? AND slotID=?`)
      .run(grade, newComment, memberID, slotID);
    res.json({ message: "Grade updated" });
  } else {
    db.prepare(`INSERT INTO grades (memberID, slotID, grade, comment) VALUES (?, ?, ?, ?)`)
      .run(memberID, slotID, grade, comment);
    res.status(201).json({ message: "Grade created" });
  }
});

// ==========================
// Serve Frontend + Start Server
// ==========================
app.use(express.static(path.resolve(__dirname, "../client")));
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
