import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import rateLimit from "express-rate-limit";

const app = express();
const PORT = 3000;

// ==========================
// Security Middleware
// ==========================

// Limit request body size to 10KB
app.use(express.json({ limit: "10kb" }));

// Simple rate limiting: max 60 requests per IP per minute
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60,
  message: "Too many requests, please try again later",
});
app.use(limiter);

// ==========================
// File path & DB setup
// ==========================
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.resolve(__dirname, "./data/courses.db");

// === Serve static frontend ===
// Resolves to "../client" relative to server.js
app.use(express.static(path.resolve(__dirname, "../client")));

// Initialize SQLite DB
const db = new Database(dbPath);
db.pragma('foreign_keys = ON'); // enforce foreign key constraints

// ==========================
// Table initialization
// ==========================
db.exec(`
CREATE TABLE IF NOT EXISTS courses (
  termCode INTEGER,
  courseName TEXT,
  section INTEGER DEFAULT 1,
  PRIMARY KEY (termCode, section)
);

CREATE TABLE IF NOT EXISTS members (
  memberID TEXT,
  firstName TEXT,
  lastName TEXT,
  role TEXT,
  termCode INTEGER,
  section INTEGER DEFAULT 1,
  PRIMARY KEY (memberID, termCode, section),
  FOREIGN KEY (termCode, section) REFERENCES courses(termCode, section) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS signup_sheets (
  sheetID INTEGER PRIMARY KEY AUTOINCREMENT,
  termCode INTEGER,
  section INTEGER DEFAULT 1,
  assignmentName TEXT,
  notBefore INTEGER,
  notAfter INTEGER,
  FOREIGN KEY (termCode, section) REFERENCES courses(termCode, section) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS slots (
  slotID INTEGER PRIMARY KEY AUTOINCREMENT,
  sheetID INTEGER,
  startTime INTEGER,
  slotDuration INTEGER,
  maxMembers INTEGER,
  FOREIGN KEY (sheetID) REFERENCES signup_sheets(sheetID) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS signups (
  sheetID INTEGER,
  slotID INTEGER,
  memberID TEXT,
  termCode INTEGER,
  section INTEGER DEFAULT 1,
  PRIMARY KEY (slotID, memberID),
  FOREIGN KEY (slotID) REFERENCES slots(slotID) ON DELETE CASCADE,
  FOREIGN KEY (sheetID) REFERENCES signup_sheets(sheetID) ON DELETE CASCADE,
  FOREIGN KEY (memberID, termCode, section) REFERENCES members(memberID, termCode, section) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS grades (
  slotID INTEGER,
  memberID TEXT,
  grade INTEGER CHECK(grade BETWEEN 0 AND 999),
  comment TEXT,
  PRIMARY KEY (slotID, memberID),
  FOREIGN KEY (slotID, memberID) REFERENCES signups(slotID, memberID) ON DELETE CASCADE
);
`);

// ==========================
// Helper functions
// ==========================

// Sanitize string inputs, remove HTML tags, and limit length
function sanitizeString(str, maxLen) {
  if (typeof str !== "string") return "";
  return str.replace(/<[^>]*>?/gm, "").substring(0, maxLen);
}

// Sanitize number inputs and enforce min/max constraints
// Sanitize number inputs and enforce min/max constraints
function sanitizeNumber(num, min, max) {
  if (!Number.isInteger(num)) return null;
  if (min !== undefined && num < min) return null;
  if (max !== undefined && num > max) return null;
  return num;
}

// Limit array length to maxLen
function sanitizeArray(arr, maxLen) {
  if (!Array.isArray(arr)) return [];
  if (arr.length > maxLen) arr = arr.slice(0, maxLen);
  return arr;
}

// ==========================
// Courses Endpoints
// ==========================

// Create a course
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
    if (err.message.includes("UNIQUE")) return res.status(400).json({ error: "Course already exists" });
    res.status(500).json({ error: err.message });
  }
});

// Get all courses
app.get("/api/courses", (req, res) => {
  try { res.json(db.prepare(`SELECT * FROM courses`).all()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete a course
app.delete("/api/courses", (req, res) => {
  const termCode = sanitizeNumber(Number(req.query.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.query.section) || 1, 1, 99);

  if (termCode === null) return res.status(400).json({ error: "Term code must be 1-9999" });
  if (section === null) return res.status(400).json({ error: "Section must be 1-99" });

  try {
    const result = db.prepare(`DELETE FROM courses WHERE termCode=? AND section=?`).run(termCode, section);
    if (!result.changes) return res.status(404).json({ error: "Course not found" });
    res.json({ message: "Course deleted" });
  } catch (err) {
    console.error("Delete error:", err.message);
    res.status(500).json({ error: err.message });
  }
});
// ===============================
// === Add members to a course ===
// ===============================

app.post("/api/courses/members", (req, res) => {
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.body.section) || 1, 1, 99);
  const members = sanitizeArray(req.body.members, 50);

  if (termCode === null) return res.status(400).json({ error: "Term code must be 1-9999" });
  if (section === null) return res.status(400).json({ error: "Section must be 1-99" });
  
  if (!Array.isArray(members))
    return res.status(400).json({ error: "Members must be an array" });

  // Validate course existence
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
      insert.run(
        id,
        sanitizeString(m.firstName || "", 200),
        sanitizeString(m.lastName || "", 200),
        sanitizeString(m.role || "", 10),
        termCode,
        section
      );
      added++;
    } catch (err) {
      if (err.message.includes("UNIQUE")) ignored.push(id);
    }
  }

  res.json({ addedCount: added, ignored });
});


// === Get members for a course (optionally filter by role) ===
app.get("/api/courses/members", (req, res) => {
  const termCode = sanitizeNumber(Number(req.query.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.query.section) || 1, 1, 99);
  const role = sanitizeString(req.query.role || "", 10);

  if (termCode === null) return res.status(400).json({ error: "Term code must be 1-9999" });
  if (section === null) return res.status(400).json({ error: "Section must be 1-99" });

  let query = `SELECT * FROM members WHERE termCode=? AND section=?`;
  const params = [termCode, section];
  if (role) { query += " AND role=?"; params.push(role); }

  try {
    res.json(db.prepare(query).all(...params));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// === Delete members from a course ===
app.delete("/api/courses/members", (req, res) => {
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.body.section) || 1, 1, 99);
  const memberIDs = sanitizeArray(req.body.memberIDs, 50)
    .map(id => sanitizeString(id, 8))
    .filter(id => id.length === 8);

  if (termCode === null) return res.status(400).json({ error: "Term code must be 1-9999" });
  if (section === null) return res.status(400).json({ error: "Section must be 1-99" });

  if (!memberIDs.length)
    return res.status(400).json({ error: "memberIDs must be valid" });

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
// Signup Sheets Endpoints
// ==========================

// Create signup sheet
app.post("/api/signup-sheets", (req, res) => {
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.body.section) || 1, 1, 99);
  const assignmentName = sanitizeString(req.body.assignmentName, 100);
  const notBefore = sanitizeNumber(Number(req.body.notBefore));
  const notAfter = sanitizeNumber(Number(req.body.notAfter));

  if (termCode === null) return res.status(400).json({ error: "Term code must be 1-9999" });
  if (section === null) return res.status(400).json({ error: "Section must be 1-99" });
  if (!assignmentName) return res.status(400).json({ error: "Assignment name required" });
  if (notBefore === null || notAfter === null) return res.status(400).json({ error: "Invalid timestamps" });

  try {
    const info = db.prepare(`INSERT INTO signup_sheets (termCode, section, assignmentName, notBefore, notAfter) VALUES (?, ?, ?, ?, ?)`)
      .run(termCode, section, assignmentName, notBefore, notAfter);
    res.status(201).json({ message: "Signup sheet created", sheetID: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get signup sheets
app.get("/api/signup-sheets", (req, res) => {
  const termCode = sanitizeNumber(Number(req.query.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.query.section) || 1, 1, 99);

  if (termCode === null) return res.status(400).json({ error: "Term code must be 1–9999" });
  if (section === null) return res.status(400).json({ error: "Section must be 1–99" });

  try { res.json(db.prepare(`SELECT * FROM signup_sheets WHERE termCode=? AND section=?`).all(termCode, section)); }
  catch (err) { res.status(500).json({ error: err.message }); }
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

// Get all signups for a given sheet
app.get("/api/signups", (req, res) => {
  const sheetID = sanitizeNumber(Number(req.query.sheetID));

  if (!sheetID) {
    return res.status(400).json({ error: "Missing sheetID" });
  }

  try {
    const signups = db.prepare(`
      SELECT s.memberID, m.firstName, m.lastName, s.slotID, s.termCode, s.section
      FROM signups s
      JOIN members m
        ON s.memberID = m.memberID
       AND s.termCode = m.termCode
       AND s.section = m.section
      WHERE s.sheetID = ?
      ORDER BY s.slotID ASC
    `).all(sheetID);

    res.json(signups);
  } catch (err) {
    console.error("Error fetching signups:", err.message);
    res.status(500).json({ error: "Failed to fetch signups" });
  }
});


// ==========================
// Slots Endpoints
// ==========================

// Create slots for a signup sheet
app.post("/api/slots", (req, res) => {
  const sheetID = sanitizeNumber(Number(req.body.sheetID));
  const start = sanitizeNumber(Number(req.body.start));
  const slotDuration = sanitizeNumber(Number(req.body.slotDuration), 1, 240);
  const numSlots = sanitizeNumber(Number(req.body.numSlots), 1, 99);
  const maxMembers = sanitizeNumber(Number(req.body.maxMembers), 1, 99);

  if (sheetID === null) return res.status(400).json({ error: "Invalid sheetID" });
  if (start === null) return res.status(400).json({ error: "Invalid start time" });
  if (slotDuration === null) return res.status(400).json({ error: "Slot duration must be 1-240 minutes" });
  if (numSlots === null) return res.status(400).json({ error: "Number of slots must be 1-99" });
  if (maxMembers === null) return res.status(400).json({ error: "Max members must be 1-99" });
  

  if (!sheetID || !start || !slotDuration || !numSlots || !maxMembers)
    return res.status(400).json({ error: "Missing required parameters" });

  const insert = db.prepare(`INSERT INTO slots (sheetID, startTime, slotDuration, maxMembers) VALUES (?, ?, ?, ?)`);
  let created = 0;
  for (let i = 0; i < numSlots; i++) {
    const startTime = start + i * slotDuration * 60;
    insert.run(sheetID, startTime, slotDuration, maxMembers);
    created++;
  }
  res.status(201).json({ message: "Slots created", count: created });
});

// ==========================
// Update a slot
// ==========================
app.put("/api/slots/:slotID", (req, res) => {
  const slotID = sanitizeNumber(Number(req.params.slotID));
  let startTime = sanitizeNumber(req.body.startTime);
  let slotDuration = sanitizeNumber(Number(req.body.slotDuration), 1, 240);
  let maxMembers = sanitizeNumber(Number(req.body.maxMembers), 1, 50);

  if (slotID === null) return res.status(400).json({ error: "Invalid slotID" });

  // Fetch the existing slot
  const slot = db.prepare(`SELECT * FROM slots WHERE slotID=?`).get(slotID);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  // Update slot values, default to existing if not provided
  try {
    db.prepare(`
      UPDATE slots
      SET startTime = ?, slotDuration = ?, maxMembers = ?
      WHERE slotID = ?
    `).run(
      startTime || slot.startTime,
      slotDuration || slot.slotDuration,
      maxMembers || slot.maxMembers,
      slotID
    );

    // Return memberIDs of anyone signed up for this slot
    const members = db.prepare(`SELECT memberID FROM signups WHERE slotID=?`).all(slotID).map(r => r.memberID);

    res.json({ message: "Slot updated", members });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// === GET Slots by Sheet ID ===
app.get("/api/slots", (req, res) => {
  const sheetID = Number(req.query.sheetID);

  if (sheetID === null) return res.status(400).json({ error: "Invalid sheetID" });

  if (!sheetID) {
    return res.status(400).json({ error: "Missing or invalid sheetID" });
  }

  try {
    const slots = db.prepare(`
      SELECT slotID, sheetID, startTime, slotDuration, maxMembers
      FROM slots
      WHERE sheetID = ?
      ORDER BY startTime ASC
    `).all(sheetID);

    res.json(slots);
  } catch (err) {
    console.error("Error retrieving slots:", err);
    res.status(500).json({ error: "Failed to fetch slots" });
  }
});

// ==========================
// Signups Endpoints
// ==========================

// Member signs up for a slot
app.post("/api/signups", (req, res) => {
  const sheetID = sanitizeNumber(Number(req.body.sheetID));
  const slotID = sanitizeNumber(Number(req.body.slotID));
  const memberID = sanitizeString(req.body.memberID, 8);
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.body.section) || 1, 1, 99);

  if (sheetID === null) return res.status(400).json({ error: "Invalid sheetID" });
  if (slotID === null) return res.status(400).json({ error: "Invalid slotID" });
  if (!memberID) return res.status(400).json({ error: "Invalid memberID" });
  if (termCode === null) return res.status(400).json({ error: "Invalid termCode" });
  if (section === null) return res.status(400).json({ error: "Invalid section" });

  if (!sheetID || !slotID || !memberID || !termCode)
    return res.status(400).json({ error: "Missing parameters" });

  // Validate slot exists
  const slot = db.prepare(`SELECT * FROM slots WHERE slotID=?`).get(slotID);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  // Validate member exists in same course/section
  const member = db.prepare(`
    SELECT * FROM members WHERE memberID=? AND termCode=? AND section=?
  `).get(memberID, termCode, section);
  if (!member) return res.status(404).json({ error: "Member not found in this course" });

  // Check slot capacity
  const currentCount = db.prepare(`SELECT COUNT(*) as cnt FROM signups WHERE slotID=?`).get(slotID).cnt;
  if (currentCount >= slot.maxMembers) return res.status(400).json({ error: "Slot is full" });

  // Prevent double signup
  const existing = db.prepare(`SELECT * FROM signups WHERE slotID=? AND memberID=?`).get(slotID, memberID);
  if (existing) return res.status(400).json({ error: "Member already signed up" });

  // Insert signup
  try {
    db.prepare(`INSERT INTO signups (sheetID, slotID, memberID, termCode, section) VALUES (?, ?, ?, ?, ?)`)
      .run(sheetID, slotID, memberID, termCode, section);

    res.json({ message: "Member signed up" });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete a signup
app.delete("/api/signups", (req, res) => {
  const sheetID = sanitizeNumber(Number(req.body.sheetID));
  const memberID = sanitizeString(req.body.memberID, 8);
  const termCode = sanitizeNumber(Number(req.query.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.query.section) || 1, 1, 99);

  if (!sheetID || !memberID || !termCode)
    return res.status(400).json({ error: "Missing parameters" });

  // Validate signup exists
  const signup = db.prepare(`
    SELECT * FROM signups WHERE sheetID=? AND memberID=? AND termCode=? AND section=?
  `).get(sheetID, memberID, termCode, section);

  if (!signup) return res.status(404).json({ error: "Signup not found" });

  // Delete signup
  try {
    db.prepare(`
      DELETE FROM signups WHERE sheetID=? AND memberID=? AND termCode=? AND section=?
    `).run(sheetID, memberID, termCode, section);

    const slot = db.prepare(`SELECT * FROM slots WHERE slotID=?`).get(signup.slotID);
    res.json({ message: "Signup deleted", slot });
  } catch (err) { res.status(500).json({ error: err.message }); }
});



// ==========================
// Grades Endpoints
// ==========================

// Get all members and grades for a given slot
app.get("/api/grades/slot/:slotID", (req, res) => {
  const slotID = sanitizeNumber(Number(req.params.slotID));
  if (slotID === null) return res.status(400).json({ error: "Invalid slotID" });

  // Validate slot exists
  const slot = db.prepare(`SELECT * FROM slots WHERE slotID=?`).get(slotID);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  try {
    const members = db.prepare(`
      SELECT m.memberID, m.firstName, m.lastName, m.role,
             g.grade, g.comment
      FROM signups s
      JOIN members m ON s.memberID = m.memberID AND s.termCode = m.termCode AND s.section = m.section
      LEFT JOIN grades g ON g.slotID = s.slotID AND g.memberID = s.memberID
      WHERE s.slotID = ?
    `).all(slotID);

    res.json({ slot, members });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Enter or update a grade/comment
app.post("/api/grades", (req, res) => {
  const memberID = sanitizeString(req.body.memberID, 8);
  const slotID = sanitizeNumber(Number(req.body.slotID));
  const grade = sanitizeNumber(Number(req.body.grade, 0, 999));
  const comment = sanitizeString(req.body.comment || "", 500);

  if (!memberID) return res.status(400).json({ error: "memberID required" });
  if (slotID === null) return res.status(400).json({ error: "Invalid slotID" });
  if (grade === null) return res.status(400).json({ error: "Grade must be 0–999" });

  try {
    const existing = db.prepare(`SELECT * FROM grades WHERE memberID=? AND slotID=?`).get(memberID, slotID);

    if (existing) {
      // Update grade and append comment if provided
      const newComment = comment
        ? (existing.comment ? existing.comment + "\n" + comment : comment)
        : existing.comment;

      db.prepare(`UPDATE grades SET grade=?, comment=? WHERE memberID=? AND slotID=?`)
        .run(grade, newComment, memberID, slotID);

      res.json({ message: "Grade updated", originalGrade: existing.grade, updated: true });
    } else {
      db.prepare(`INSERT INTO grades (memberID, slotID, grade, comment) VALUES (?, ?, ?, ?)`)
        .run(memberID, slotID, grade, comment);

      res.status(201).json({ message: "Grade created", new: true });
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.use(express.static(path.join(__dirname, "")));

// ==========================
// Start server
// ==========================
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
