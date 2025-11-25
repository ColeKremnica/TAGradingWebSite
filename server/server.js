// ==========================
// Imports & App Setup
// ==========================
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import rateLimit from "express-rate-limit";
import cors from "cors";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";



const app = express();
app.use(cors());
app.use(express.json());

//const preferredPort = 8080;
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
const JWT_SECRET = "ScooshWoosh"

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

function sanitizeString(str, maxLen = 255) {
  if (typeof str !== "string") return "";
  return str.replace(/<[^>]*>?/gm, "").substring(0, maxLen);
}

function sanitizeNumber(num, min, max) {
  if (!Number.isFinite(num)) return null;
  num = Math.floor(num);
  if (min !== undefined && num < min) return null;
  if (max !== undefined && num > max) return null;
  return num;
}

function sanitizeArray(arr, maxLen) {
  if (!Array.isArray(arr)) return [];
  if (arr.length > maxLen) arr = arr.slice(0, maxLen);
  return arr;
}

// =====================================================
// JWT AUTH MIDDLEWARE
// =====================================================

function authenticateJWT(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "Missing token" });

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).json({ error: "Invalid token" });
    req.user = decoded; // {id, username, role}
    next();
  });
}

// Restrict to a specific role
function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role)
      return res.status(403).json({ error: "Forbidden" });
    next();
  };
}

// Dedicated admin middleware
function requireAdmin(req, res, next) {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" });
  next();
}

// =====================================================
// CSV Parser
// =====================================================
function parseCSV(text) {
  return text
    .trim()
    .split("\n")
    .map(line => line.split(",").map(x => x.trim()));
}

// =====================================================
// PUBLIC ENDPOINTS (/api/open/*)
// =====================================================

// Search courses
app.get("/api/open/courses", (req, res) => {
  const termCode = sanitizeNumber(Number(req.query.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.query.section), 1, 99);
  const name = sanitizeString(req.query.name, 100);

  if (termCode === null) 
    return res.status(400).json({ error: "termCode must be a number 1–9999" });

  if (section === null) 
    return res.status(400).json({ error: "section must be a number 1–99" });

  let sql = `
    SELECT id, termCode, courseName, section
    FROM courses
    WHERE 1 = 1
  `;
  const params = [];

  if (termCode) {
    sql += " AND termCode = ?";
    params.push(termCode);
  }

  if (section) {
    sql += " AND section = ?";
    params.push(section);
  }

  if (name) {
    sql += " AND courseName LIKE ?";
    params.push(`%${name}%`);
  }

  sql += " ORDER BY termCode DESC, courseName ASC";

  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

// ==========================
// PUBLIC: LIST SHEETS FOR COURSE
// ==========================
app.get("/api/open/sheets/:courseId", (req, res) => {
  const courseId = sanitizeNumber(Number(req.params.courseId));

  if (courseId === null)
    return res.status(400).json({ error: "Invalid course ID" });

  const course = db.prepare(`
    SELECT * FROM courses WHERE id = ?
  `).get(courseId);

  if (!course)
    return res.status(404).json({ error: "Course not found" });

  const sheets = db.prepare(`
    SELECT id, assignmentName, notBefore, notAfter
    FROM signup_sheets
    WHERE courseId = ?
    ORDER BY id ASC
  `).all(courseId);

  res.json(sheets);
});

// ==========================
// PUBLIC: LIST SHEETS FOR COURSE
// ==========================
app.get("/api/open/sheets/:courseId", (req, res) => {
  const courseId = sanitizeNumber(Number(req.params.courseId));

  if (courseId === null)
    return res.status(400).json({ error: "Invalid course ID" });

  const course = db.prepare(`
    SELECT * FROM courses WHERE id = ?
  `).get(courseId);

  if (!course)
    return res.status(404).json({ error: "Course not found" });

  const sheets = db.prepare(`
    SELECT id, assignmentName, notBefore, notAfter
    FROM signup_sheets
    WHERE courseId = ?
    ORDER BY id ASC
  `).all(courseId);

  res.json(sheets);
});

// =====================================================
// AUTH ENDPOINTS (/api/auth/*)
// =====================================================

// Login
app.post("/api/auth/login", (req, res) => {

  const username = sanitizeString(req.body.username, 25);
  const password = sanitizeString(req.body.password, 100);

  if (!username || !password)
    return res.status(400).json({ error: "Missing username or password" });

  const user = db.prepare(`
    SELECT id, username, firstName, lastName, passwordHash, role, mustChangePassword
    FROM users
    WHERE username = ?
  `).get(username);

  if (!user)
    return res.status(401).json({ error: "Invalid username or password" });

  const validPassword = bcrypt.compareSync(password, user.passwordHash);

  if (!validPassword)
    return res.status(401).json({ error: "Invalid username or password" });

  // If first login → must change password
  if (user.mustChangePassword === 1) {
    return res.json({
      mustChangePassword: true,
      userId: user.id,
      message: "Password change required"
    });
  }

  // Generate JWT
  const token = jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role
    },
    JWT_SECRET,
    { expiresIn: "24h" }
  );

  return res.json({
    token,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName
  });
});


// Change password
app.post("/api/auth/change-password", (req, res) => {

  const username = sanitizeString(req.body.username, 25);
  const oldPassword = sanitizeString(req.body.oldPassword, 100);
  const newPassword = sanitizeString(req.body.newPassword, 100);

  if (!username || !oldPassword || !newPassword)
    return res.status(400).json({ error: "Missing fields" });

  const user = db.prepare(`SELECT * FROM users WHERE username = ?`).get(username);

  if (!user)
    return res.status(404).json({ error: "User not found" });

  const valid = bcrypt.compareSync(oldPassword, user.passwordHash);

  if (!valid)
    return res.status(401).json({ error: "Old password incorrect" });

  const newHash = bcrypt.hashSync(newPassword, 10);

  db.prepare(`
    UPDATE users
    SET passwordHash = ?, mustChangePassword = 0
    WHERE username = ?
  `).run(newHash, username);

  return res.json({ message: "Password updated successfully" });
});


// First login password reset
app.post("/api/auth/first-login", (req, res) => {

  const userId = sanitizeNumber(Number(req.body.userId));
  const newPassword = sanitizeString(req.body.newPassword, 100);

  if (!userId || !newPassword)
    return res.status(400).json({ error: "Missing fields" });

  const hashed = bcrypt.hashSync(newPassword, 10);

  db.prepare(`
    UPDATE users
    SET passwordHash = ?, mustChangePassword = 0
    WHERE id = ?
  `).run(hashed, userId);

  return res.json({ message: "Password set. You may now log in." });
});

// =====================================================
// SECURE ENDPOINTS (ALL REQUIRE LOGIN)
// =====================================================
app.use("/api/secure", authenticateJWT);

// --------------------
// COURSE ENDPOINTS
// --------------------
app.post("/api/secure/courses", (req, res) => {
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const courseName = sanitizeString(req.body.courseName, 100);
  const section = sanitizeString(req.body.section, 10);

  if (termCode === null) return res.status(400).json({ error: "Term code must be 1–9999" });
  if (!courseName) return res.status(400).json({ error: "Course name required" });
  if (!section) return res.status(400).json({ error: "Section required" });

  const exists = db
    .prepare("SELECT * FROM courses WHERE termCode = ? AND section = ?")
    .get(termCode, section);

  if (exists)
    return res.status(409).json({ error: "Course already exists" });

  db.prepare(`
    INSERT INTO courses (termCode, courseName, section)
    VALUES (?, ?, ?)
  `).run(termCode, courseName, section);

  res.json({ message: "Course created" });
});

app.put("/api/secure/courses/:courseId", (req, res) => {
  const courseId = sanitizeNumber(Number(req.params.courseId));
  if (courseId === null) return res.status(400).json({ error: "Invalid ID" });

  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const courseName = sanitizeString(req.body.courseName, 100);
  const section = sanitizeString(req.body.section, 10);

  const existing = db.prepare("SELECT * FROM courses WHERE id = ?").get(courseId);
  if (!existing)
    return res.status(404).json({ error: "Course not found" });

  // updated values
  const newTermCode = termCode ?? existing.termCode;
  const newCourseName = courseName || existing.courseName;
  const newSection = section || existing.section;

  // Check unique constraint
  const conflict = db.prepare(`
    SELECT * FROM courses
    WHERE termCode = ? AND section = ? AND id != ?
  `).get(newTermCode, newSection, courseId);

  if (conflict)
    return res.status(409).json({ error: "Another course already uses this term + section" });

  db.prepare(`
    UPDATE courses
    SET termCode = ?, courseName = ?, section = ?
    WHERE id = ?
  `).run(newTermCode, newCourseName, newSection, courseId);

  res.json({ message: "Course updated" });
});

app.delete("/api/secure/courses/:courseId", (req, res) => {
  const courseId = sanitizeNumber(Number(req.params.courseId));
  if (courseId === null) return res.status(400).json({ error: "Invalid course ID" });

  const course = db.prepare("SELECT * FROM courses WHERE id = ?").get(courseId);
  if (!course) return res.status(404).json({ error: "Course not found" });

  // Check signup sheets
  const sheet = db
    .prepare("SELECT * FROM signup_sheets WHERE courseId = ?")
    .get(courseId);

  if (sheet)
    return res.status(400).json({ error: "Cannot delete course with existing signup sheets" });

  // Check enrolled members
  const member = db
    .prepare("SELECT * FROM course_members WHERE courseId = ?")
    .get(courseId);

  if (member)
    return res.status(400).json({ error: "Cannot delete course with enrolled users" });

  db.prepare("DELETE FROM courses WHERE id = ?").run(courseId);

  res.json({ message: "Course deleted" });
});

// --------------------
// MEMBERS ENDPOINTS
// --------------------
app.post("/api/secure/members/:courseId", (req, res) => {
  const courseId = sanitizeNumber(Number(req.params.courseId));
  if (courseId === null) return res.status(400).json({ error: "Invalid course ID" });

  const firstName = sanitizeString(req.body.firstName, 50);
  const lastName = sanitizeString(req.body.lastName, 50);
  const username = sanitizeString(req.body.username, 25);
  const password = sanitizeString(req.body.password, 30);

  if (!firstName || !lastName || !username || !password)
    return res.status(400).json({ error: "Missing required fields" });

  // Check if user exists
  let user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);

  if (!user) {
    // Create user
    const hash = bcrypt.hashSync(password, 10);

    db.prepare(`
      INSERT INTO users (username, firstName, lastName, passwordHash, role, mustChangePassword)
      VALUES (?, ?, ?, ?, 'student', 1)
    `).run(username, firstName, lastName, hash);

    user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
  }

  // Add to course_members
  const exists = db.prepare(`
    SELECT * FROM course_members
    WHERE courseId = ? AND userId = ?
  `).get(courseId, user.id);

  if (exists)
    return res.status(409).json({ error: "User already in this course" });

  db.prepare(`
    INSERT INTO course_members (courseId, userId)
    VALUES (?, ?)
  `).run(courseId, user.id);

  res.json({ message: "Member added" });
});


app.post("/api/secure/members/:courseId/upload", (req, res) => {
  const courseId = sanitizeNumber(Number(req.params.courseId));
  if (courseId === null) return res.status(400).json({ error: "Invalid course ID" });

  const csvText = sanitizeString(req.body.csvText, 50000);
  if (!csvText) return res.status(400).json({ error: "Missing CSV text" });

  const rows = csvText.trim().split("\n");
  const results = [];

  for (let row of rows) {
    const [lastName, firstName, username, password] =
      row.split(",").map(x => x.trim());

    if (!firstName || !lastName || !username || !password) {
      results.push({ row, status: "error", reason: "Missing fields" });
      continue;
    }

    let user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);

    if (!user) {
      // create new user
      const hash = bcrypt.hashSync(password, 10);
      db.prepare(`
        INSERT INTO users (username, firstName, lastName, passwordHash, role, mustChangePassword)
        VALUES (?, ?, ?, ?, 'student', 1)
      `).run(username, firstName, lastName, hash);

      user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
    }

    // Check membership
    const exists = db.prepare(`
      SELECT * FROM course_members
      WHERE courseId = ? AND userId = ?
    `).get(courseId, user.id);

    if (exists) {
      results.push({ row, status: "skipped", reason: "Already enrolled" });
      continue;
    }

    db.prepare(`
      INSERT INTO course_members (courseId, userId)
      VALUES (?, ?)
    `).run(courseId, user.id);

    results.push({ row, status: "imported" });
  }

  res.json({ message: "CSV processed", results });
});

app.delete("/api/secure/members/:courseId/:userId", (req, res) => {
  const courseId = sanitizeNumber(Number(req.params.courseId));
  const userId = sanitizeNumber(Number(req.params.userId));

  if (courseId === null || userId === null)
    return res.status(400).json({ error: "Invalid parameters" });

  // Check if they have any signups
  const used = db.prepare(`
    SELECT * FROM signups
    WHERE userId = ?
  `).get(userId);

  if (used)
    return res.status(400).json({ error: "Cannot remove member with signups" });

  // Remove from the course
  const info = db.prepare(`
    DELETE FROM course_members
    WHERE courseId = ? AND userId = ?
  `).run(courseId, userId);

  if (info.changes === 0)
    return res.status(404).json({ error: "Not enrolled in this course" });

  res.json({ message: "Member removed" });
});

// --------------------
// SIGNUP SHEETS
// --------------------
app.post("/api/secure/sheets/:courseId", (req, res) => {
  const courseId = sanitizeNumber(Number(req.params.courseId));
  if (courseId === null)
    return res.status(400).json({ error: "Invalid course ID" });

  const assignmentName = sanitizeString(req.body.assignmentName, 100);
  const notBefore = sanitizeString(req.body.notBefore, 50);
  const notAfter = sanitizeString(req.body.notAfter, 50);

  if (!assignmentName)
    return res.status(400).json({ error: "Assignment name required" });

  // Check course exists
  const course = db.prepare(`SELECT * FROM courses WHERE id = ?`).get(courseId);
  if (!course)
    return res.status(404).json({ error: "Course not found" });

  // Prevent duplicate assignment names in the same course
  const exists = db.prepare(`
    SELECT * FROM signup_sheets
    WHERE courseId = ? AND assignmentName = ?
  `).get(courseId, assignmentName);

  if (exists)
    return res.status(409).json({ error: "Assignment already exists in this course" });

  db.prepare(`
    INSERT INTO signup_sheets (courseId, assignmentName, notBefore, notAfter)
    VALUES (?, ?, ?, ?)
  `).run(courseId, assignmentName, notBefore, notAfter);

  res.json({ message: "Signup sheet created" });
});

app.delete("/api/secure/sheets/:sheetId", (req, res) => {
  const sheetId = sanitizeNumber(Number(req.params.sheetId));
  if (sheetId === null)
    return res.status(400).json({ error: "Invalid sheet ID" });

  // Check if any slot under this sheet has signups
  const hasSignups = db.prepare(`
    SELECT su.id
    FROM signups su
    JOIN slots s ON s.id = su.slotId
    WHERE s.sheetId = ?
    LIMIT 1
  `).get(sheetId);

  if (hasSignups)
    return res.status(400).json({ error: "Cannot delete sheet with existing signups" });

  // Safe: CASCADE will remove slots
  const info = db.prepare(`
    DELETE FROM signup_sheets WHERE id = ?
  `).run(sheetId);

  if (info.changes === 0)
    return res.status(404).json({ error: "Signup sheet not found" });

  res.json({ message: "Signup sheet deleted" });
});


// --------------------
// SLOTS
// --------------------
app.post("/api/secure/slots/:sheetId", (req, res) => {
  const sheetId = sanitizeNumber(Number(req.params.sheetId));
  if (sheetId === null)
    return res.status(400).json({ error: "Invalid sheet ID" });

  const startTime = sanitizeString(req.body.startTime, 50);
  const endTime   = sanitizeString(req.body.endTime, 50);
  const maxMembers = sanitizeNumber(Number(req.body.maxMembers), 1, 999);

  if (!startTime || !endTime)
    return res.status(400).json({ error: "Start and end times are required" });

  // Ensure sheet exists
  const sheet = db.prepare(`SELECT * FROM signup_sheets WHERE id = ?`).get(sheetId);
  if (!sheet)
    return res.status(404).json({ error: "Signup sheet not found" });

  // Overlap detection
  const overlap = db.prepare(`
    SELECT * FROM slots
    WHERE sheetId = ?
      AND NOT (endTime <= ? OR startTime >= ?)
  `).get(sheetId, startTime, endTime);

  if (overlap)
    return res.status(400).json({ error: "Slot overlaps existing slot" });

  db.prepare(`
    INSERT INTO slots (sheetId, startTime, endTime, maxMembers)
    VALUES (?, ?, ?, ?)
  `).run(sheetId, startTime, endTime, maxMembers);

  res.json({ message: "Slot created" });
});

app.put("/api/secure/slots/:slotId", (req, res) => {
  const slotId = sanitizeNumber(Number(req.params.slotId));
  if (slotId === null)
    return res.status(400).json({ error: "Invalid slot ID" });

  const slot = db.prepare(`SELECT * FROM slots WHERE id = ?`).get(slotId);
  if (!slot)
    return res.status(404).json({ error: "Slot not found" });

  const startTime  = sanitizeString(req.body.startTime  ?? slot.startTime, 50);
  const endTime    = sanitizeString(req.body.endTime    ?? slot.endTime, 50);
  const maxMembers = sanitizeNumber(Number(req.body.maxMembers ?? slot.maxMembers), 1, 999);

  // Overlap detection
  const overlap = db.prepare(`
    SELECT * FROM slots
    WHERE sheetId = ?
      AND id != ?
      AND NOT (endTime <= ? OR startTime >= ?)
  `).get(slot.sheetId, slotId, startTime, endTime);

  if (overlap)
    return res.status(400).json({ error: "Edited slot overlaps another slot" });

  db.prepare(`
    UPDATE slots
    SET startTime = ?, endTime = ?, maxMembers = ?
    WHERE id = ?
  `).run(startTime, endTime, maxMembers, slotId);

  res.json({ message: "Slot updated" });
});

app.delete("/api/secure/slots/:slotId", (req, res) => {
  const slotId = sanitizeNumber(Number(req.params.slotId));
  if (slotId === null)
    return res.status(400).json({ error: "Invalid slot ID" });

  // Check if slot has signups
  const used = db.prepare(`
    SELECT id FROM signups WHERE slotId = ? LIMIT 1
  `).get(slotId);

  if (used)
    return res.status(400).json({ error: "Cannot delete slot with signups" });

  const info = db.prepare(`
    DELETE FROM slots WHERE id = ?
  `).run(slotId);

  if (info.changes === 0)
    return res.status(404).json({ error: "Slot not found" });

  res.json({ message: "Slot deleted" });
});

// --------------------
// STUDENT SIGNUPS
// --------------------
app.get("/api/secure/signups/mine", authenticateJWT, (req, res) => {
  const userId = req.user.userID;

  const rows = db.prepare(`
    SELECT 
      su.id AS signupId,
      su.slotId,
      sl.startTime,
      sl.endTime,
      ss.assignmentName,
      c.courseName,
      c.termCode,
      c.section
    FROM signups su
    JOIN slots sl         ON sl.id = su.slotId
    JOIN signup_sheets ss ON ss.id = sl.sheetId
    JOIN courses c        ON c.id = ss.courseId
    WHERE su.userId = ?
    ORDER BY sl.startTime ASC
  `).all(userId);

  res.json(rows);
});


app.get("/api/secure/signups/available", authenticateJWT, (req, res) => {
  const userId = req.user.userID;
  const now = new Date().toISOString();

  // 1. Find courses student is enrolled in
  const sheets = db.prepare(`
    SELECT ss.*, c.courseName, c.termCode, c.section
    FROM signup_sheets ss
    JOIN courses c ON c.id = ss.courseId
    JOIN course_members cm ON cm.courseId = c.id
    WHERE cm.userId = ?
  `).all(userId);

  let available = [];

  for (let sheet of sheets) {
    // 2. Signup window check
    if (sheet.notBefore && now < sheet.notBefore) continue;
    if (sheet.notAfter && now > sheet.notAfter) continue;

    // 3. Already signed up?
    const already = db.prepare(`
      SELECT 1 FROM signups WHERE userId = ?
      AND slotId IN (
        SELECT id FROM slots WHERE sheetId = ?
      )
    `).get(userId, sheet.id);

    if (already) continue;

    // 4. Get all slots for this sheet
    const slots = db.prepare(`
      SELECT *
      FROM slots
      WHERE sheetId = ?
      ORDER BY startTime ASC
    `).all(sheet.id);

    for (let slot of slots) {
      // Capacity check
      const count = db.prepare(`
        SELECT COUNT(*) AS c FROM signups WHERE slotId = ?
      `).get(slot.id).c;

      if (count >= slot.maxMembers) continue;

      // ✔ Optional 2-hour/day rule (ISO datetime safe)
      const slotDate = new Date(slot.startTime).toISOString().slice(0, 10);

      const todays = db.prepare(`
        SELECT sl.startTime, sl.endTime
        FROM signups su
        JOIN slots sl ON sl.id = su.slotId
        WHERE su.userId = ?
          AND DATE(sl.startTime) = DATE(?)
      `).all(userId, slot.startTime);

      let used = 0;

      for (let x of todays) {
        used += (new Date(x.endTime) - new Date(x.startTime)) / 1000;
      }

      const newDuration =
        (new Date(slot.endTime) - new Date(slot.startTime)) / 1000;

      if (used + newDuration > 7200) continue;

      available.push({
        sheetId: sheet.id,
        assignmentName: sheet.assignmentName,
        slotId: slot.id,
        startTime: slot.startTime,
        endTime: slot.endTime,
        maxMembers: slot.maxMembers,
        used: count,
        courseName: sheet.courseName
      });
    }
  }

  res.json(available);
});

app.post("/api/secure/signups/:slotId", authenticateJWT, (req, res) => {
  const slotId = sanitizeNumber(Number(req.params.slotId));
  const userId = req.user.userID;

  if (slotId === null)
    return res.status(400).json({ error: "Invalid slotId" });

  const slot = db.prepare(`SELECT * FROM slots WHERE id = ?`).get(slotId);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const sheet = db.prepare(`
    SELECT ss.*, c.id AS courseId
    FROM signup_sheets ss
    JOIN courses c ON c.id = ss.courseId
    WHERE ss.id = ?
  `).get(slot.sheetId);

  if (!sheet) return res.status(404).json({ error: "Sheet not found" });

  const now = new Date().toISOString();

  // Window check
  if (sheet.notBefore && now < sheet.notBefore)
    return res.status(403).json({ error: "Signup not open yet" });

  if (sheet.notAfter && now > sheet.notAfter)
    return res.status(403).json({ error: "Signup closed" });

  // Must be enrolled in course
  const enrolled = db.prepare(`
    SELECT 1 FROM course_members
    WHERE courseId = ? AND userId = ?
  `).get(sheet.courseId, userId);

  if (!enrolled)
    return res.status(403).json({ error: "Not enrolled in this course" });

  // Already signed up?
  const alreadySheet = db.prepare(`
    SELECT 1 FROM signups
    WHERE userId = ?
      AND slotId IN (SELECT id FROM slots WHERE sheetId = ?)
  `).get(userId, sheet.id);

  if (alreadySheet)
    return res.status(400).json({ error: "Already signed up for this sheet" });

  // Capacity
  const count = db.prepare(`
    SELECT COUNT(*) AS c FROM signups WHERE slotId = ?
  `).get(slotId).c;

  if (count >= slot.maxMembers)
    return res.status(400).json({ error: "Slot full" });

  // All checks passed → insert
  db.prepare(`
    INSERT INTO signups (slotId, userId)
    VALUES (?, ?)
  `).run(slotId, userId);

  res.json({ message: "Signup successful" });
});

app.delete("/api/secure/signups/:slotId", authenticateJWT, (req, res) => {
  const slotId = sanitizeNumber(Number(req.params.slotId));
  const userId = req.user.userID;

  if (slotId === null)
    return res.status(400).json({ error: "Invalid slotId" });

  const signup = db.prepare(`
    SELECT * FROM signups 
    WHERE slotId = ? AND userId = ?
  `).get(slotId, userId);

  if (!signup)
    return res.status(404).json({ error: "You are not signed up for this slot" });

  db.prepare(`
    DELETE FROM signups WHERE id = ?
  `).run(signup.id);

  res.json({ message: "Signup withdrawn" });
});

// --------------------
// GRADING
// --------------------
app.get("/api/secure/grades/:slotId/current", authenticateJWT, requireRole("ta"), (req, res) => {
  const slotId = sanitizeNumber(Number(req.params.slotId));
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const slot = db.prepare(`
    SELECT sl.*, ss.assignmentName, ss.id AS sheetId
    FROM slots sl
    JOIN signup_sheets ss ON ss.id = sl.sheetId
    WHERE sl.id = ?
  `).get(slotId);

  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const students = db.prepare(`
    SELECT 
      su.id AS signupId,
      u.id AS userId,
      u.firstName,
      u.lastName,
      g.mark,
      g.bonus,
      g.penalty,
      g.comment
    FROM signups su
    JOIN users u ON u.id = su.userId
    LEFT JOIN grades g ON g.signupId = su.id
    WHERE su.slotId = ?
    ORDER BY u.lastName, u.firstName
  `).all(slotId);

  res.json({
    slot,
    students
  });
});

// =====================================================
// GRADING: PREVIOUS SLOT
// =====================================================
app.get("/api/secure/grades/:slotId/prev", authenticateJWT, requireRole("ta"), (req, res) => {
  const slotId = sanitizeNumber(Number(req.params.slotId));
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const slot = db.prepare(`SELECT * FROM slots WHERE id = ?`).get(slotId);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const prev = db.prepare(`
    SELECT *
    FROM slots
    WHERE sheetId = ? AND startTime < ?
    ORDER BY startTime DESC
    LIMIT 1
  `).get(slot.sheetId, slot.startTime);

  if (!prev) return res.status(404).json({ error: "No previous slot" });

  res.json(prev);
});

// =====================================================
// GRADING: NEXT SLOT
// =====================================================
app.get("/api/secure/grades/:slotId/next", authenticateJWT, requireRole("ta"), (req, res) => {
  const slotId = sanitizeNumber(Number(req.params.slotId));
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const slot = db.prepare(`SELECT * FROM slots WHERE id = ?`).get(slotId);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const next = db.prepare(`
    SELECT *
    FROM slots
    WHERE sheetId = ? AND startTime > ?
    ORDER BY startTime ASC
    LIMIT 1
  `).get(slot.sheetId, slot.startTime);

  if (!next) return res.status(404).json({ error: "No next slot" });

  res.json(next);
});
// =====================================================
// GRADING: SUBMIT OR UPDATE GRADE
// =====================================================
app.post("/api/secure/grading/:signupId", authenticateJWT, requireRole("ta"), (req, res) => {
  const signupId = sanitizeNumber(Number(req.params.signupId));
  if (signupId === null) return res.status(400).json({ error: "Invalid signupId" });

  const mark   = sanitizeNumber(Number(req.body.mark),   0, 999);
  const bonus  = sanitizeNumber(Number(req.body.bonus),  0, 999);
  const penalty = sanitizeNumber(Number(req.body.penalty), 0, 999);
  const comment = sanitizeString(req.body.comment, 500);

  if (mark === null) return res.status(400).json({ error: "Invalid mark" });

  const signup = db.prepare(`SELECT * FROM signups WHERE id = ?`).get(signupId);
  if (!signup) return res.status(404).json({ error: "Signup not found" });

  // UPSERT grade
  db.prepare(`
    INSERT INTO grades (signupId, mark, bonus, penalty, comment, gradedBy)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(signupId)
    DO UPDATE SET mark = excluded.mark,
                  bonus = excluded.bonus,
                  penalty = excluded.penalty,
                  comment = excluded.comment,
                  gradedBy = excluded.gradedBy,
                  gradedAt = CURRENT_TIMESTAMP
  `).run(signupId, mark, bonus, penalty, comment, req.user.userID);

  // AUDIT LOG
  db.prepare(`
    INSERT INTO audit_log (signupId, userId, type, description)
    VALUES (?, ?, 'grade', ?)
  `).run(
    signupId,
    req.user.userID,
    `Updated grade: mark=${mark}, bonus=${bonus}, penalty=${penalty}`
  );

  res.json({ message: "Grade saved" });
});

// =====================================================
// ADMIN ENDPOINTS
// =====================================================
app.use("/api/admin", authenticateJWT, requireRole("admin"));

app.post("/api/admin/promote/:userId", authenticateJWT, requireRole("admin"), (req, res) => {
  const userId = sanitizeNumber(Number(req.params.userId));
  if (userId === null) return res.status(400).json({ error: "Invalid userId" });

  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  db.prepare(`UPDATE users SET role = 'ta' WHERE id = ?`).run(userId);

  db.prepare(`
    INSERT INTO audit_log (type, userId, timestamp, description)
    VALUES ('admin-promote', ?, strftime('%s','now'), ?)
  `).run(
    req.user.userID,
    `Promoted user ${user.username} (ID ${userId}) to TA`
  );

  res.json({ message: `${user.username} promoted to TA` });
});

app.post("/api/admin/demote/:userId", authenticateJWT, requireRole("admin"), (req, res) => {
  const userId = sanitizeNumber(Number(req.params.userId));
  if (userId === null) return res.status(400).json({ error: "Invalid userId" });

  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  db.prepare(`UPDATE users SET role = 'student' WHERE id = ?`).run(userId);

  db.prepare(`
    INSERT INTO audit_log (type, userId, timestamp, description)
    VALUES ('admin-demote', ?, strftime('%s','now'), ?)
  `).run(
    req.user.userID,
    `Demoted user ${user.username} (ID ${userId}) to student`
  );

  res.json({ message: `${user.username} demoted to student` });
});

// =====================================================
// ADMIN: RESET USER PASSWORD
// =====================================================
app.post("/api/admin/reset-password/:userId", authenticateJWT, requireRole("admin"), (req, res) => {
  const userId = sanitizeNumber(Number(req.params.userId));
  if (userId === null) return res.status(400).json({ error: "Invalid userId" });

  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  // Generate temporary password
  const tempPass = Math.random().toString(36).slice(-10);
  const hash = bcrypt.hashSync(tempPass, 10);

  db.prepare(`
    UPDATE users
    SET passwordHash = ?, mustChangePassword = 1
    WHERE id = ?
  `).run(hash, userId);

  db.prepare(`
    INSERT INTO audit_log (type, userId, timestamp, description)
    VALUES ('admin-reset-password', ?, strftime('%s','now'), ?)
  `).run(
    req.user.userID,
    `Admin reset password for user ${user.username} (ID ${userId})`
  );

  res.json({
    message: "Password reset",
    tempPassword: tempPass
  });
});


// =====================================================
// ADMIN: VIEW AUDIT LOG
// =====================================================
app.get("/api/admin/audit", authenticateJWT, requireRole("admin"), (req, res) => {
  const rows = db.prepare(`
    SELECT a.*, u.username
    FROM audit_log a
    LEFT JOIN users u ON u.id = a.userId
    ORDER BY a.timestamp DESC
    LIMIT 500
  `).all();

  res.json(rows);
});


/*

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
*/



// ==========================
// Serve Frontend + Start Server
// ==========================
app.use(express.static(path.resolve(__dirname, "../client")));
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
