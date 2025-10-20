import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";

const app = express();
const PORT = 3000;
app.use(express.json());

// === File path setup ===
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Path to database file inside /data
const dbPath = path.resolve(__dirname, "./data/courses.db");

// === Initialize SQLite database ===
const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

console.log(`Database initialized at ${dbPath}`);

// === Initialize tables if not exist ===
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
    notBefore INTEGER,  -- store as UNIX timestamp
    notAfter INTEGER,
    FOREIGN KEY (termCode, section) REFERENCES courses(termCode, section) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS slots (
    slotID INTEGER PRIMARY KEY AUTOINCREMENT,
    sheetID INTEGER,
    startTime INTEGER,       -- UNIX timestamp
    slotDuration INTEGER,    -- 1-240 minutes
    maxMembers INTEGER,      -- 1-99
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
  FOREIGN KEY (memberID, termCode, section)
    REFERENCES members(memberID, termCode, section) ON DELETE CASCADE
);
`);

// === Helper function ===
function sanitizeString(str, maxLen) {
  if (typeof str !== "string") return "";
  
  return str.replace(/<[^>]*>?/gm, "").substring(0, maxLen);
}


// task 1
// Create a course
app.post("/api/courses", (req, res) => {
  let { termCode, courseName, section } = req.body;
  section = section || 1;

  if (!termCode || termCode < 1 || termCode > 9999) return res.status(400).json({ error: "Invalid term code (1-9999)" });

  if (!courseName) return res.status(400).json({ error: "Course name required" });

  courseName = sanitizeString(courseName, 100);

  try {
    const stmt = db.prepare(
      `INSERT INTO courses (termCode, courseName, section) VALUES (?, ?, ?)`
    );
    stmt.run(termCode, courseName, section);
    res.status(201).json({ message: "Course created", termCode, section });
  } catch (err) {
    if (err.message.includes("UNIQUE")) return res.status(400).json({ error: "Course already exists for this term and section" });
    res.status(500).json({ error: err.message });
  }
});

// Get list of courses
app.get("/api/courses", (req, res) => {
  try {
    const rows = db.prepare(`SELECT * FROM courses`).all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a course
app.delete("/api/courses", (req, res) => {
  let { termCode, section } = req.body;
  section = section || 1;

  try {
    const result = db
      .prepare(`DELETE FROM courses WHERE termCode=? AND section=?`)
      .run(termCode, section);

    if (result.changes === 0) return res.status(404).json({ error: "Course not found" });

    res.json({ message: "Course deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add members to a course
app.post("/api/courses/members", (req, res) => {
  let { termCode, section, members } = req.body;
  section = section || 1;

  if (!Array.isArray(members)) return res.status(400).json({ error: "Members must be an array" });

  const course = db
    .prepare(`SELECT * FROM courses WHERE termCode=? AND section=?`)
    .get(termCode, section);

  if (!course) return res.status(404).json({ error: "Course not found" });

  const insertStmt = db.prepare(`
    INSERT INTO members (memberID, firstName, lastName, role, termCode, section)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  let addedCount = 0;
  const ignored = [];

  for (const m of members) {
    const id = m.memberID?.trim();
    if (!id || id.length !== 8) continue;

    try {
      insertStmt.run(
        id,
        sanitizeString(m.firstName || "", 200),
        sanitizeString(m.lastName || "", 200),
        sanitizeString(m.role || "", 10),
        termCode,
        section
      );
      addedCount++;
    } catch (err) {
      if (err.message.includes("UNIQUE")) ignored.push(id);
    }
  }

  res.json({ addedCount, ignored });
});

// Get list of members
app.get("/api/courses/members", (req, res) => {
  let { termCode, section, role } = req.query;
  section = section || 1;

  let query = `SELECT * FROM members WHERE termCode=? AND section=?`;
  const params = [termCode, section];

  if (role && role.trim() !== "") {
    query += ` AND role=?`;
    params.push(role);
  }

  try {
    const rows = db.prepare(query).all(...params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete list of members
app.delete("/api/courses/members", (req, res) => {
  let { termCode, section, memberIDs } = req.body;
  section = section || 1;

  if (!Array.isArray(memberIDs))
    return res.status(400).json({ error: "memberIDs must be an array" });

  const placeholders = memberIDs.map(() => "?").join(",");
  const params = [...memberIDs, termCode, section];

  const query = `DELETE FROM members WHERE memberID IN (${placeholders}) AND termCode=? AND section=?`;

  try {
    const result = db.prepare(query).run(...params);
    res.json({ deletedCount: result.changes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// task 2

// add signup sheets
app.post("/api/signup-sheets", (req, res) => {
  let { termCode, section, assignmentName, notBefore, notAfter } = req.body;
  section = section || 1;

  if (!termCode || !assignmentName || !notBefore || !notAfter) {
    return res.status(400).json({ error: "Missing required parameters" });
  }

  assignmentName = sanitizeString(assignmentName, 100);

  try {
    const stmt = db.prepare(`
      INSERT INTO signup_sheets (termCode, section, assignmentName, notBefore, notAfter)
      VALUES (?, ?, ?, ?, ?)
    `);
    const info = stmt.run(termCode, section, assignmentName, notBefore, notAfter);
    res.status(201).json({ message: "Signup sheet created", sheetID: info.lastInsertRowid });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// delete sign up sheets

app.delete("/api/signup-sheets/:sheetID", (req, res) => {
  const { sheetID } = req.params;

  try {
    const result = db.prepare(`DELETE FROM signup_sheets WHERE sheetID=?`).run(sheetID);
    if (result.changes === 0)
      return res.status(404).json({ error: "Signup sheet not found" });

    res.json({ message: "Signup sheet deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

//get list of sign up sheets

app.get("/api/signup-sheets", (req, res) => {
  const { termCode, section = 1 } = req.query;

  if (!termCode)
    return res.status(400).json({ error: "termCode is required" });

  try {
    const sheets = db
      .prepare(`SELECT * FROM signup_sheets WHERE termCode=? AND section=?`)
      .all(termCode, section);
    res.json(sheets);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

//add slots for a sign up sheet

app.post("/api/slots", (req, res) => {
  const { sheetID, start, slotDuration, numSlots, maxMembers } = req.body;

  if (!sheetID || !start || !slotDuration || !numSlots || !maxMembers)
    return res.status(400).json({ error: "Missing required parameters" });

  if (slotDuration < 1 || slotDuration > 240)
    return res.status(400).json({ error: "Invalid slot duration (1–240)" });

  if (numSlots < 1 || numSlots > 99)
    return res.status(400).json({ error: "Invalid numSlots (1–99)" });

  if (maxMembers < 1 || maxMembers > 99)
    return res.status(400).json({ error: "Invalid maxMembers (1–99)" });

  try {
    const insert = db.prepare(`
      INSERT INTO slots (sheetID, startTime, slotDuration, maxMembers)
      VALUES (?, ?, ?, ?)
    `);

    let created = 0;
    for (let i = 0; i < numSlots; i++) {
      const startTime = start + i * slotDuration * 60; // offset in seconds
      insert.run(sheetID, startTime, slotDuration, maxMembers);
      created++;
    }

    res.status(201).json({ message: "Slots created", count: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// get slots from sign sheets
app.get("/api/slots", (req, res) => {
  const { sheetID } = req.query;
  if (!sheetID) return res.status(400).json({ error: "sheetID required" });

  try {
    const rows = db.prepare(`SELECT * FROM slots WHERE sheetID=?`).all(sheetID);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// modify a slot
app.put("/api/slots/:slotID", (req, res) => {
  const { slotID } = req.params;
  const { startTime, slotDuration, maxMembers } = req.body;

  const slot = db.prepare(`SELECT * FROM slots WHERE slotID=?`).get(slotID);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  try {
    const stmt = db.prepare(`
      UPDATE slots
      SET startTime = ?, slotDuration = ?, maxMembers = ?
      WHERE slotID = ?
    `);
    stmt.run(startTime || slot.startTime, slotDuration || slot.slotDuration, maxMembers || slot.maxMembers, slotID);

    // return list of memberIDs signed up
    const members = db.prepare(`SELECT memberID FROM signups WHERE slotID=?`).all(slotID).map(r => r.memberID);

    res.json({ message: "Slot updated", members });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// sign up for an assignment
app.post("/api/signups", (req, res) => {
  const { sheetID, slotID, memberID, termCode, section } = req.body;

  if (!sheetID || !slotID || !memberID || !termCode)
    return res.status(400).json({ error: "Missing parameters" });

  // ensure section defaults to 1
  const sec = section || 1;

  // check slot validity
  const slot = db.prepare(`SELECT * FROM slots WHERE slotID=?`).get(slotID);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  // ensure member exists in same course
  const member = db.prepare(`
    SELECT * FROM members WHERE memberID=? AND termCode=? AND section=?
  `).get(memberID, termCode, sec);
  if (!member) return res.status(404).json({ error: "Member not found in this course" });

  // check slot capacity
  const currentCount = db.prepare(`SELECT COUNT(*) as cnt FROM signups WHERE slotID=?`).get(slotID).cnt;
  if (currentCount >= slot.maxMembers)
    return res.status(400).json({ error: "Slot is full" });

  // check if already signed up
  const existing = db.prepare(`
    SELECT * FROM signups WHERE slotID=? AND memberID=?
  `).get(slotID, memberID);
  if (existing) return res.status(400).json({ error: "Member already signed up" });

  try {
    db.prepare(`
      INSERT INTO signups (sheetID, slotID, memberID, termCode, section)
      VALUES (?, ?, ?, ?, ?)
    `).run(sheetID, slotID, memberID, termCode, sec);

    res.json({ message: "Member signed up" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// delete sign ups 
app.delete("/api/signups", (req, res) => {
  const { sheetID, memberID, termCode, section } = req.body;

  if (!sheetID || !memberID || !termCode)
    return res.status(400).json({ error: "Missing parameters" });

  const sec = section || 1;

  const signup = db.prepare(`
    SELECT * FROM signups
    WHERE sheetID=? AND memberID=? AND termCode=? AND section=?
  `).get(sheetID, memberID, termCode, sec);

  if (!signup) return res.status(404).json({ error: "Signup not found" });

  try {
    db.prepare(`
      DELETE FROM signups
      WHERE sheetID=? AND memberID=? AND termCode=? AND section=?
    `).run(sheetID, memberID, termCode, sec);

    const slot = db.prepare(`SELECT * FROM slots WHERE slotID=?`).get(signup.slotID);
    res.json({ message: "Signup deleted", slot });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// === Start server ===
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
