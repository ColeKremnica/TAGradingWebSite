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
    FOREIGN KEY (termCode, section) REFERENCES courses(termCode, section)
  );
`);

// === Helper function ===
function sanitizeString(str, maxLen) {
  if (typeof str !== "string") return "";
  
  return str.replace(/<[^>]*>?/gm, "").substring(0, maxLen);
}


// courses routes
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

// === Start server ===
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
