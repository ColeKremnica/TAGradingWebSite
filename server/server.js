// server.js - Updated for NEW schema (global TA)
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import rateLimit from "express-rate-limit";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";


// --------------------
// Config
// --------------------
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.resolve(__dirname, "./data/courses.db");
const JWT_SECRET = process.env.JWT_SECRET || "ScooshWoosh"; // change in prod
const PORT = process.env.PORT || 8080;

// --------------------
// App
// --------------------
const app = express();
app.use(
  cors({
    origin: "http://localhost:5173", // Vite frontend
    credentials: true,               // allow cookies
  })
);
app.use(express.json({ limit: "10kb" })); // body limit
app.use(cookieParser());

// simple rate limiter
app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: 200,
    message: "Too many requests, try again later",
  })
);

// --------------------
// DB init
// --------------------
const db = new Database(dbPath);
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  firstName TEXT NOT NULL,
  lastName TEXT NOT NULL,
  passwordHash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','ta','student')),
  mustChangePassword INTEGER DEFAULT 1,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  termCode TEXT NOT NULL,
  courseName TEXT NOT NULL,
  section TEXT NOT NULL,
  UNIQUE(termCode, section)
);

CREATE TABLE IF NOT EXISTS course_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  courseId INTEGER NOT NULL,
  userId INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  FOREIGN KEY(courseId) REFERENCES courses(id) ON DELETE CASCADE,
  FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(courseId, userId)
);

CREATE TABLE IF NOT EXISTS signup_sheets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  courseId INTEGER NOT NULL,
  assignmentName TEXT NOT NULL,
  notBefore TEXT,
  notAfter TEXT,
  FOREIGN KEY(courseId) REFERENCES courses(id) ON DELETE CASCADE,
  UNIQUE(courseId, assignmentName)
);

CREATE TABLE IF NOT EXISTS slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sheetId INTEGER NOT NULL,
  startTime TEXT NOT NULL,
  endTime TEXT NOT NULL,
  maxMembers INTEGER NOT NULL,
  FOREIGN KEY(sheetId) REFERENCES signup_sheets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slotId INTEGER NOT NULL,
  userId INTEGER NOT NULL,
  signupTime TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(slotId) REFERENCES slots(id) ON DELETE CASCADE,
  FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(slotId, userId)
);

CREATE TABLE IF NOT EXISTS grades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  signupId INTEGER NOT NULL,
  mark REAL,
  bonus REAL,
  penalty REAL,
  comment TEXT,
  gradedBy INTEGER,
  gradedAt TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(signupId) REFERENCES signups(id) ON DELETE CASCADE,
  FOREIGN KEY(gradedBy) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  signupId INTEGER,
  userId INTEGER,
  timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
  description TEXT,
  type TEXT NOT NULL,
  FOREIGN KEY(signupId) REFERENCES signups(id) ON DELETE CASCADE,
  FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE
);
`);

// -------------------- 
// // Create default admin (if none) 
// --------------------
(() => {
  const adminUsername = "admin";
  const adminPassword = "admin123";
  const adminEmail = "admin@gmail.com";

  const existing = db
    .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
    .get();

  if (!existing) {
    const hash = bcrypt.hashSync(adminPassword, 10);

    db.prepare(
      `INSERT INTO users (username, email, firstName, lastName, passwordHash, role)
       VALUES (?, ?, ?, ?, ?, 'admin')`
    ).run(
      adminUsername,    // username
      adminEmail,       // email
      "Admin",          // firstName
      "User",           // lastName
      hash              // passwordHash
    );

    console.log("✔ Default admin created → username: admin, password: admin123");
  }
})();


// --------------------
// Helpers: sanitization
// --------------------
function sanitizeString(str, maxLen = 200) {
  if (typeof str !== "string") return "";
  let cleaned = str.replace(/<[^>]*>?/gm, "");
  // Remove all non-printable / dangerous unicode
  cleaned = cleaned.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "");
  // Enforce length limit
  return cleaned.substring(0, maxLen).trim();
}
function sanitizeNumber(n, min, max) {
  if (n === null || n === undefined) return null;
  const v = Number(n);
  if (!Number.isFinite(v) || Number.isNaN(v)) return null;
  if (min !== undefined && v < min) return null;
  if (max !== undefined && v > max) return null;
  return Math.trunc(v);
}

// Safe number sanitizer that allows null
function sanitizeOptionalNumber(value, min = 0, max = 999) {
  if (value === null || value === undefined || value === "") {
    return null; // means "no change"
  }
  return sanitizeNumber(value, min, max);
}

// Safe string sanitizer
function sanitizeOptionalString(value, max = 800) {
  if (value === null || value === undefined) return null;
  return sanitizeString(value, max);
}

// --------------------
// JWT middleware
// --------------------
function authenticateJWT(req, res, next) {
  const token = req.cookies.authToken;

  if (!token)
    return res.status(401).json({ error: "Missing auth cookie" });

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err)
      return res.status(403).json({ error: "Invalid token" });

    req.user = decoded; // contains { id, username, role }
    next();
  });
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Not authenticated" });
    if (req.user.role !== role) return res.status(403).json({ error: "Forbidden" });
    next();
  };
}

function requireAdminOrTA(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Not authenticated" });
  if (req.user.role !== "admin" && req.user.role !== "ta") {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
}

function validateSlotHours(startTime, endTime) {
  const start = new Date(startTime);
  const end = new Date(endTime);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return "Invalid date format";
  }

  const diffMinutes = (end - start) / (1000 * 60);

  if (diffMinutes <= 0) {
    return "End time must be after start time";
  }

  if (diffMinutes > 240) {
    return "Slot duration cannot exceed 240 minutes";
  }

  return null; // VALID
}

// --------------------
// PUBLIC (open) endpoints
// --------------------

// Search courses (optional filters)
app.get("/api/open/courses", (req, res) => {
  const termCode = sanitizeNumber(Number(req.query.termCode), 1, 9999);
  const section = sanitizeNumber(Number(req.query.section), 1, 99);

  if (termCode && section) {
    const rows = db.prepare(
      "SELECT * FROM courses WHERE termCode = ? AND section = ?"
    ).all(termCode, section);
    return res.json(rows);

  } else if (termCode) {
    const rows = db.prepare(
      "SELECT * FROM courses WHERE termCode = ?"
    ).all(termCode);
    return res.json(rows);

  } else {
    const rows = db.prepare(
      "SELECT * FROM courses ORDER BY termCode DESC, section"
    ).all();
    return res.json(rows);
  }
});

// PUBLIC: Search signup sheets by course code
app.get("/api/open/search-sheets", (req, res) => {
  const query = sanitizeString(req.query.q || "", 50).toLowerCase().replace(/\s+/g, "");

  if (!query) return res.json([]);

  const sheets = db.prepare(`
    SELECT 
      ss.id AS sheetId,
      c.courseName,
      c.termCode,
      c.section,
      ss.assignmentName
    FROM signup_sheets ss
    JOIN courses c ON c.id = ss.courseId
    WHERE REPLACE(LOWER(c.courseName), ' ', '') LIKE '%' || ? || '%'
       OR REPLACE(LOWER(c.termCode), ' ', '') LIKE '%' || ? || '%'
       OR REPLACE(LOWER(c.section), ' ', '') LIKE '%' || ? || '%'
  `).all(query, query, query);

  res.json(sheets);
});

// List slots for a sheet
app.get("/api/open/sheets/:sheetId/slots", (req, res) => {
  const sheetId = sanitizeNumber(req.params.sheetId);
  if (sheetId === null) return res.status(400).json({ error: "Invalid sheetId" });

  const slots = db.prepare("SELECT * FROM slots WHERE sheetId = ? ORDER BY startTime").all(sheetId);
  res.json(slots);
});

// --------------------
// AUTH endpoints
// --------------------

// Login
app.post("/api/auth/login", (req, res) => {
  const password = sanitizeString(req.body.password, 200);
  const email = sanitizeString(req.body.email, 200);

  if (!email || !password)
   return res.status(400).json({ error: "Missing email or password" });

    const user = db.prepare(`
    SELECT id, username, email, firstName, lastName, passwordHash, role, mustChangePassword
    FROM users WHERE email = ?
  `).get(email);


  if (!user) return res.status(401).json({ error: "Invalid username or password" });

  const valid = bcrypt.compareSync(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: "Invalid username or password" });

  // Handle first-login
  if (user.mustChangePassword === 1) {
    return res.json({
      mustChangePassword: true,
      userID: user.id,
      role: user.role,       
      message: "Password change required"
    });
  }

  // Generate token
  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: "24h" }
  );

  // Set HttpOnly cookie
  res.cookie("authToken", token, {
    httpOnly: true,
    secure: false,         // change to true on HTTPS/EC2
    sameSite: "strict",
    path: "/", 
    maxAge: 24 * 60 * 60 * 1000
  });

  res.json({
  loggedIn: true,
  user: {
    id: user.id,
    username: user.username,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role
  }
  });
});

// Change password (regular)
app.post("/api/auth/change-password", authenticateJWT, (req, res) => {
  const username = sanitizeString(req.body.username, 50);
  const oldPassword = sanitizeString(req.body.oldPassword, 200);
  const newPassword = sanitizeString(req.body.newPassword, 200);
  if (!username || !oldPassword || !newPassword) return res.status(400).json({ error: "Missing fields" });

  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
  if (!user) return res.status(404).json({ error: "User not found" });

  if (!bcrypt.compareSync(oldPassword, user.passwordHash)) return res.status(401).json({ error: "Old password incorrect" });

  const newHash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE users SET passwordHash = ?, mustChangePassword = 0 WHERE username = ?").run(newHash, username);

  res.json({ message: "Password updated" });
});

// First-login password set (no old password)
app.post("/api/auth/first-login", (req, res) => {
  
  const userID = sanitizeNumber(req.body.userID);
  const newPassword = sanitizeString(req.body.password, 200);
  if (userID === null || !newPassword) return res.status(400).json({ error: "Missing fields" });

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userID);
  if (!user) return res.status(404).json({ error: "User not found" });

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE users SET passwordHash = ?, mustChangePassword = 0 WHERE id = ?").run(hash, userID);

  res.json({ message: "Password set. You may now log in." });
});


// log out
app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("authToken", {
    httpOnly: true,
    secure: false,
    sameSite: "strict",
    path: "/",       
  });

  return res.json({ message: "Logged out" });
});
// verifies the user (admin,ta,student)
app.get("/api/auth/me", authenticateJWT, (req, res) => {
  const user = db.prepare("SELECT email FROM users WHERE id = ?").get(req.user.id);

  res.json({
  id: req.user.id,
  username: req.user.username,
  email: user?.email,
  role: req.user.role
});
});



// --------------------
// Secure endpoints require JWT
// --------------------
app.use("/api/secure", authenticateJWT);

//-------------------------
// Student endpoints
//------------------------


// --------------------
// STUDENT GRADE VIEW
// --------------------
app.get("/api/secure/student/grades", authenticateJWT, (req, res) => {
  const userId = req.user.id;

  const rows = db.prepare(`
    SELECT 
      ss.assignmentName,
      sl.startTime,
      sl.endTime,
      g.mark,
      g.bonus,
      g.penalty,
      (g.mark + IFNULL(g.bonus,0) - IFNULL(g.penalty,0)) AS final
    FROM signups su
    JOIN slots sl ON sl.id = su.slotId
    JOIN signup_sheets ss ON ss.id = sl.sheetId
    LEFT JOIN grades g ON g.signupId = su.id
    WHERE su.userId = ?
    ORDER BY sl.startTime ASC
  `).all(userId);

  res.json(rows);
});



// ------------------------------------------------------------
// GET ALL STUDENT SLOTS (my slots + available slots)
// ------------------------------------------------------------
app.get("/api/secure/student/slots", authenticateJWT, (req, res) => {
  const userId = req.user.id;
  const now = Date.now();

  // ------------------------------
  // 1. Slots the student is signed up for
  // ------------------------------
  const mySlotsRaw = db.prepare(`
    SELECT 
      su.id AS signupId,
      sl.id AS slotId,
      sl.startTime,
      sl.endTime,
      sl.maxMembers,
      sh.assignmentName,
      c.courseName,
      g.mark,
      g.bonus,
      g.penalty,
      g.comment
    FROM signups su
    JOIN slots sl ON su.slotId = sl.id
    JOIN signup_sheets sh ON sl.sheetId = sh.id
    JOIN courses c ON sh.courseId = c.id
    LEFT JOIN grades g ON su.id = g.signupId
    WHERE su.userId = ?
    ORDER BY sl.startTime ASC
  `).all(userId);

  // Add dynamic member counts
  const mySlots = mySlotsRaw.map(s => {
    const count = db.prepare(
      "SELECT COUNT(*) AS c FROM signups WHERE slotId = ?"
    ).get(s.slotId).c;

    return { ...s, members: count };
  });

  // ------------------------------
  // 2. All available slots for browsing
  // ------------------------------
  const availableRaw = db.prepare(`
    SELECT 
      sl.id AS slotId,
      sl.startTime,
      sl.endTime,
      sl.maxMembers,
      sh.assignmentName,
      c.courseName
    FROM slots sl
    JOIN signup_sheets sh ON sl.sheetId = sh.id
    JOIN courses c ON sh.courseId = c.id
    WHERE sl.id NOT IN (SELECT slotId FROM signups WHERE userId = ?)
    ORDER BY sl.startTime ASC
  `).all(userId);

  // Add dynamic member counts
  const availableWithCounts = availableRaw.map(s => {
    const count = db.prepare(
      "SELECT COUNT(*) AS c FROM signups WHERE slotId = ?"
    ).get(s.slotId).c;

    return { ...s, members: count };
  });

  // Filter those ≥1h away & not full
  const availableFiltered = availableWithCounts.filter(s =>
    new Date(s.startTime).getTime() - now >= 60 * 60 * 1000 &&
    s.members < s.maxMembers
  );

  res.json({
    mySlots,
    availableSlots: availableFiltered
  });
});


// ------------------------------------------------------------
// SIGN UP FOR A SLOT
// ------------------------------------------------------------
app.post("/api/secure/student/signup/:slotId", authenticateJWT, (req, res) => {
  const userId = req.user.id;
  const slotId = Number(req.params.slotId);

  const slot = db.prepare(`
    SELECT sl.*, sh.notBefore, sh.notAfter
    FROM slots sl
    JOIN signup_sheets sh ON sl.sheetId = sh.id
    WHERE sl.id = ?
  `).get(slotId);

  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const now = Date.now();
  const start = new Date(slot.startTime).getTime();

  // Already signed?
  const existing = db.prepare(
    "SELECT id FROM signups WHERE userId = ? AND slotId = ?"
  ).get(userId, slotId);

  if (existing)
    return res.status(400).json({ error: "You already signed up for this slot" });

  // Dynamic count
  const count = db.prepare(
    "SELECT COUNT(*) AS c FROM signups WHERE slotId = ?"
  ).get(slotId).c;

  if (count >= slot.maxMembers)
    return res.status(400).json({ error: "Slot is full" });

  // Must be ≥ 1 hour away
  if (start - now < 60 * 60 * 1000)
    return res.status(400).json({ error: "Slot starts within 1 hour" });

  // Signup window
  if (slot.notBefore && now < new Date(slot.notBefore).getTime())
    return res.status(400).json({ error: "Signup not open yet" });

  if (slot.notAfter && now > new Date(slot.notAfter).getTime())
    return res.status(400).json({ error: "Signup window closed" });

  // Insert signup
  const info = db.prepare(
    "INSERT INTO signups (userId, slotId) VALUES (?, ?)"
  ).run(userId, slotId);

  res.json({
    message: "Signup successful",
    signupId: info.lastInsertRowid
  });
});


// ------------------------------------------------------------
// LEAVE A SLOT
// ------------------------------------------------------------
app.delete("/api/secure/student/leave/:signupId", authenticateJWT, (req, res) => {
  const userId = req.user.id;
  const signupId = Number(req.params.signupId);

  const slot = db.prepare(`
    SELECT sl.id AS slotId, sl.startTime
    FROM signups su
    JOIN slots sl ON su.slotId = sl.id
    WHERE su.id = ? AND su.userId = ?
  `).get(signupId, userId);

  if (!slot) return res.status(404).json({ error: "Signup not found" });

  const now = Date.now();
  const start = new Date(slot.startTime).getTime();

  if (start - now < 2 * 60 * 60 * 1000)
    return res.status(400).json({ error: "Cannot leave within 2 hours" });

  db.prepare("DELETE FROM signups WHERE id = ?").run(signupId);

  res.json({ message: "You have left the slot" });
});




//-------------------
// ta-admin endpoints
//-------------------
// Create course (admin or ta)
app.post("/api/secure/courses", requireAdminOrTA, (req, res) => {
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const courseName = sanitizeString(req.body.courseName, 200);
  const section = sanitizeNumber(Number(req.body.section), 1, 99);

  if (!termCode || !courseName || !section)
    return res.status(400).json({ error: "Missing fields" });

  const exists = db
    .prepare("SELECT id FROM courses WHERE termCode = ? AND section = ?")
    .get(termCode, section);

  if (exists) return res.status(409).json({ error: "Course exists" });

  db.prepare(
    "INSERT INTO courses (termCode, courseName, section) VALUES (?, ?, ?)"
  ).run(termCode, courseName, section);

  res.json({ message: "Course created" });
});


// Update course (admin or ta)
app.put("/api/secure/courses/:courseId", requireAdminOrTA, (req, res) => {
  const courseId = sanitizeNumber(req.params.courseId);
  const termCode = sanitizeNumber(Number(req.body.termCode), 1, 9999);
  const courseName = sanitizeString(req.body.courseName, 200);
  const section = sanitizeString(String(req.body.section || "1"), 20);

  if (courseId === null)
    return res.status(400).json({ error: "Invalid courseId" });

  const course = db
    .prepare("SELECT * FROM courses WHERE id = ?")
    .get(courseId);

  if (!course) return res.status(404).json({ error: "Course not found" });

  db.prepare(
    `UPDATE courses 
     SET termCode = COALESCE(?, termCode),
         courseName = COALESCE(?, courseName),
         section = COALESCE(?, section)
     WHERE id = ?`
  ).run(termCode || null, courseName || null, section || null, courseId);

  res.json({ message: "Course updated" });
});

// Delete course (admin or ta)
app.delete("/api/secure/courses/:courseId", requireAdminOrTA, (req, res) => {
  const courseId = sanitizeNumber(req.params.courseId);
  if (courseId === null)
    return res.status(400).json({ error: "Invalid courseId" });

  // Prevent delete if sheets exist
  const sheets = db
    .prepare("SELECT 1 FROM signup_sheets WHERE courseId = ? LIMIT 1")
    .get(courseId);

  if (sheets)
    return res
      .status(400)
      .json({ error: "Cannot delete course with signup sheets" });

  const info = db
    .prepare("DELETE FROM courses WHERE id = ?")
    .run(courseId);

  if (info.changes === 0)
    return res.status(404).json({ error: "Course not found" });

  res.json({ message: "Course deleted" });
});



// --------------------
// COURSE MEMBERS (add/remove users to course) - admin or TA
// --------------------

// Add member to course (admin or TA)
app.post("/api/secure/courses/:courseId/members", requireAdminOrTA, (req, res) => {
  const courseId = sanitizeNumber(req.params.courseId);
  const email = sanitizeString(req.body.email, 200);

  if (!email) return res.status(400).json({ error: "Missing email" });

  // Fetch the course
  const course = db.prepare("SELECT * FROM courses WHERE id = ?").get(courseId);
  if (!course) return res.status(404).json({ error: "Course not found" });

  // Fetch the user by email
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user) return res.status(404).json({ error: "User not found" });

  // Fetch the role from the user (ensuring we use the correct role)
  const role = user.role; // Assuming you want to use the user's actual role

  // Check if user is already a member of the course
  const exists = db.prepare("SELECT * FROM course_members WHERE courseId = ? AND userId = ?")
    .get(courseId, user.id);

  if (exists) return res.status(409).json({ error: "User already member of this course" });

  try {
    // Add user to the course with their role
    const info = db.prepare("INSERT INTO course_members (courseId, userId, role) VALUES (?, ?, ?)")
      .run(courseId, user.id, role);

    // Send success message
    res.json({ message: "Member added to course successfully", id: info.lastInsertRowid });
  } catch (error) {
    console.error("Error inserting member into course:", error);
    res.status(500).json({ error: "Failed to add member to course" });
  }
});


// Remove member from course (admin or TA)
app.delete("/api/secure/courses/:courseId/members/:userId", requireAdminOrTA, (req, res) => {


  const courseId = sanitizeNumber(req.params.courseId);
  const userId = sanitizeNumber(req.params.userId);
  if (courseId === null || userId === null) return res.status(400).json({ error: "Invalid ids" });

  // prevent removal if signups exist
  const signup = db.prepare(`
    SELECT 1 FROM signups su
    JOIN slots s ON s.id = su.slotId
    JOIN signup_sheets ss ON ss.id = s.sheetId
    WHERE ss.courseId = ? AND su.userId = ?
    LIMIT 1
  `).get(courseId, userId);

  if (signup) return res.status(400).json({ error: "Cannot remove member with signups" });

  const info = db.prepare("DELETE FROM course_members WHERE courseId = ? AND userId = ?").run(courseId, userId);
  if (info.changes === 0) return res.status(404).json({ error: "Member not found" });

  res.json({ message: "Member removed" });
});

// ---------------------------
// GET course members (admin or TA)
// ---------------------------
app.get("/api/secure/courses/:courseId/members", requireAdminOrTA, (req, res) => {
  const courseId = sanitizeNumber(req.params.courseId);
  if (courseId === null)
    return res.status(400).json({ error: "Invalid courseId" });

  const rows = db.prepare(`
    SELECT u.id, u.username, u.firstName, u.lastName, cm.role
    FROM course_members cm
    JOIN users u ON u.id = cm.userId
    WHERE cm.courseId = ?
    ORDER BY u.lastName, u.firstName
  `).all(courseId);

  res.json(rows);
});

// ---------------------------
// BULK CSV UPLOAD (admin or TA)
// ---------------------------
app.post("/api/secure/courses/:courseId/members/bulk", requireAdminOrTA, (req, res) => {
  const courseId = sanitizeNumber(req.params.courseId);
  
  const rawCSV = req.body.csvText;
  const csvText = sanitizeString(rawCSV,20000);

  

  if (!csvText) {
  return res.status(400).json({ error: "Invalid or empty CSV" });
  }

  if (courseId === null || !csvText) {
    return res.status(400).json({ error: "Missing CSV data" });
  }

  const course = db.prepare("SELECT * FROM courses WHERE id = ?").get(courseId);
  if (!course) return res.status(404).json({ error: "Course not found" });

  const lines = csvText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  let added = 0;
  let skipped = 0;

  for (const line of lines) {
    const parts = line.split(",").map(s => sanitizeString(s.trim(), 100));
    

    if (parts.length < 4) {
      skipped++;
      continue;
    }

    const [lastName, firstName, username, password] = parts;

    const email = `${username}@gmail.com`; 

    // Check if user exists
    let user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);

    if (!user) {
      // Create new user
      const passwordHash = bcrypt.hashSync(password, 10);
      const info = db.prepare(
        `INSERT INTO users (username, email, firstName, lastName, passwordHash, role, mustChangePassword)
        VALUES (?, ?, ?, ?, ?, 'student', 1)`
      ).run(username, email, firstName, lastName, passwordHash);

      user = { id: info.lastInsertRowid };
    }
    

    // Check if already in course
    const exists = db.prepare(
      "SELECT 1 FROM course_members WHERE courseId = ? AND userId = ?"
    ).get(courseId, user.id);

    if (exists) {
      skipped++;
      continue;
    }

    db.prepare(
      "INSERT INTO course_members (courseId, userId) VALUES (?, ?)"
    ).run(courseId, user.id);

    added++;
  }

  res.json({ message: `Bulk upload complete. Added: ${added}, Skipped: ${skipped}` });
});

// ------------------------------------------------------
//  SIGNUP SHEETS (Admin + TA)
// ------------------------------------------------------

app.get("/api/secure/courses/:courseId/sheets", requireAdminOrTA, (req, res) => {
  const courseId = sanitizeNumber(req.params.courseId, 1, 99);
  if (courseId === null) return res.status(400).json({ error: "Invalid courseId" });

  const sheets = db.prepare(`
    SELECT id, assignmentName, notBefore, notAfter
    FROM signup_sheets
    WHERE courseId = ?
    ORDER BY id ASC
  `).all(courseId);

  return res.json(sheets);
});

app.post("/api/secure/courses/:courseId/sheets", requireAdminOrTA, (req, res) => {
  const courseId = sanitizeNumber(req.params.courseId, 1, 99);
  const assignmentName = sanitizeString(req.body.assignmentName, 200);
  const notBefore = req.body.notBefore ? String(req.body.notBefore) : null;
  const notAfter = req.body.notAfter ? String(req.body.notAfter) : null;

  if (!courseId || !assignmentName)
    return res.status(400).json({ error: "Missing fields" });

  // Does course exist?
  const course = db.prepare("SELECT id FROM courses WHERE id = ?").get(courseId);
  if (!course) return res.status(404).json({ error: "Course not found" });

  // Prevent duplicates
  const exists = db.prepare(`
    SELECT 1 FROM signup_sheets
    WHERE courseId = ? AND assignmentName = ?
  `).get(courseId, assignmentName);

  if (exists) return res.status(409).json({ error: "Signup sheet exists" });

  db.prepare(`
    INSERT INTO signup_sheets (courseId, assignmentName, notBefore, notAfter)
    VALUES (?, ?, ?, ?)
  `).run(courseId, assignmentName, notBefore, notAfter);

  res.json({ message: "Signup sheet created" });
});


app.delete("/api/secure/sheets/:sheetId", requireAdminOrTA, (req, res) => {
  const sheetId = sanitizeNumber(req.params.sheetId, 1, 99);
  if (sheetId === null) return res.status(400).json({ error: "Invalid sheetId" });

  // Block deletion if signups exist
  const linked = db.prepare(`
    SELECT 1 FROM slots s
    JOIN signups su ON su.slotId = s.id
    WHERE s.sheetId = ?
    LIMIT 1
  `).get(sheetId);

  if (linked) return res.status(400).json({ error: "Cannot delete sheet with signups" });

  const info = db.prepare("DELETE FROM signup_sheets WHERE id = ?").run(sheetId);
  if (info.changes === 0)
    return res.status(404).json({ error: "Signup sheet not found" });

  res.json({ message: "Signup sheet deleted" });
});


// ------------------------------------------------------
//  SLOTS (Admin + TA)
// ------------------------------------------------------


app.get("/api/secure/sheets/:sheetId/slots", requireAdminOrTA, (req, res) => {
  const sheetId = sanitizeNumber(req.params.sheetId, 1, 99);
  if (sheetId === null) return res.status(400).json({ error: "Invalid sheetId" });

  const slots = db.prepare(`
    SELECT id, startTime, endTime, maxMembers
    FROM slots
    WHERE sheetId = ?
    ORDER BY startTime ASC
  `).all(sheetId);

  res.json(slots);
});

app.post("/api/secure/sheets/:sheetId/slots", requireAdminOrTA, (req, res) => {
  const sheetId = sanitizeNumber(req.params.sheetId, 1, 99);
  const startTime = sanitizeString(req.body.startTime, 50);
  const endTime = sanitizeString(req.body.endTime, 50);
  const maxMembers = sanitizeNumber(req.body.maxMembers);

  if (sheetId === null || !startTime || !endTime || maxMembers === null)
    return res.status(400).json({ error: "Missing fields" });

  const err = validateSlotHours(startTime, endTime);
  if (err) return res.status(400).json({ error: err });

  const sheet = db.prepare("SELECT * FROM signup_sheets WHERE id = ?").get(sheetId);
  if (!sheet) return res.status(404).json({ error: "Sheet not found" });

  // Check overlaps
  const overlap = db.prepare(`
    SELECT 1 FROM slots
    WHERE sheetId = ?
      AND NOT (endTime <= ? OR startTime >= ?)
    LIMIT 1
  `).get(sheetId, startTime, endTime);

  if (overlap) return res.status(400).json({ error: "Slot overlaps existing slot" });

  db.prepare(`
    INSERT INTO slots (sheetId, startTime, endTime, maxMembers)
    VALUES (?, ?, ?, ?)
  `).run(sheetId, startTime, endTime, maxMembers);

  res.json({ message: "Slot created" });
});


app.put("/api/secure/slots/:slotId", requireAdminOrTA, (req, res) => {
  const slotId = sanitizeNumber(req.params.slotId);
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const slot = db.prepare("SELECT * FROM slots WHERE id = ?").get(slotId);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const startTime = req.body.startTime || slot.startTime;
  const endTime = req.body.endTime || slot.endTime;
  const maxMembers = req.body.maxMembers ?? slot.maxMembers;

  const err = validateSlotHours(startTime, endTime);
  if (err) return res.status(400).json({ error: err });

  // Check overlaps (exclude current slot)
  const overlap = db.prepare(`
    SELECT 1 FROM slots
    WHERE sheetId = ?
      AND id != ?
      AND NOT (endTime <= ? OR startTime >= ?)
    LIMIT 1
  `).get(slot.sheetId, slotId, startTime, endTime);

  if (overlap) return res.status(400).json({ error: "Edited slot overlaps existing slot" });

  db.prepare(`
    UPDATE slots 
    SET startTime = ?, endTime = ?, maxMembers = ?
    WHERE id = ?
  `).run(startTime, endTime, maxMembers, slotId);

  res.json({ message: "Slot updated" });
});


app.delete("/api/secure/slots/:slotId", requireAdminOrTA, (req, res) => {
  const slotId = sanitizeNumber(req.params.slotId);
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const used = db.prepare("SELECT 1 FROM signups WHERE slotId = ? LIMIT 1").get(slotId);
  if (used) return res.status(400).json({ error: "Cannot delete slot with signups" });

  const info = db.prepare("DELETE FROM slots WHERE id = ?").run(slotId);
  if (info.changes === 0)
    return res.status(404).json({ error: "Slot not found" });

  res.json({ message: "Slot deleted" });
});



// --------------------
// STUDENT SIGNUPS
// --------------------
app.get("/api/secure/signups/mine", (req, res) => {
  const userId = req.user.id;

  const rows = db.prepare(`
    SELECT su.id AS signupId, su.slotId, sl.startTime, sl.endTime, ss.assignmentName, c.courseName
    FROM signups su
    JOIN slots sl ON sl.id = su.slotId
    JOIN signup_sheets ss ON ss.id = sl.sheetId
    JOIN courses c ON c.id = ss.courseId
    WHERE su.userId = ?
    ORDER BY sl.startTime ASC
  `).all(userId);

  res.json(rows);
});

app.get("/api/secure/signups/available", (req, res) => {
  const userId = req.user.id;
  const now = new Date().toISOString();

  // Get courses student is a member of
  const sheets = db.prepare(`
    SELECT ss.*, c.courseName
    FROM signup_sheets ss
    JOIN courses c ON c.id = ss.courseId
    JOIN course_members cm ON cm.courseId = c.id
    WHERE cm.userId = ?
  `).all(userId);

  const available = [];

  for (const sheet of sheets) {
    if (sheet.notBefore && now < sheet.notBefore) continue;
    if (sheet.notAfter && now > sheet.notAfter) continue;

    const already = db.prepare("SELECT 1 FROM signups su JOIN slots s ON s.id = su.slotId WHERE su.userId = ? AND s.sheetId = ? LIMIT 1").get(userId, sheet.id);
    if (already) continue;

    const slots = db.prepare("SELECT * FROM slots WHERE sheetId = ? ORDER BY startTime").all(sheet.id);

    for (const slot of slots) {
      const count = db.prepare("SELECT COUNT(*) AS c FROM signups WHERE slotId = ?").get(slot.id).c;
      if (count >= slot.maxMembers) continue;

      // 2-hour/day rule (optional): compute day by date part
      const startDate = slot.startTime.slice(0, 10);
      const todays = db.prepare(`
        SELECT sl.startTime, sl.endTime FROM signups su
        JOIN slots sl ON sl.id = su.slotId
        WHERE su.userId = ? AND DATE(sl.startTime) = DATE(?)
      `).all(userId, slot.startTime);

      let used = 0;
      for (const s of todays) {
        used += (new Date(s.endTime) - new Date(s.startTime)) / 1000;
      }
      const newDur = (new Date(slot.endTime) - new Date(slot.startTime)) / 1000;
      if (used + newDur > 7200) continue;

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
  const userId = req.user.id;

  // Only students are allowed to sign themselves up
  if (req.user.role !== "student") {
    return res.status(403).json({ error: "Only students may sign up" });
  }

  const slotId = sanitizeNumber(req.params.slotId, 1, 99);
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const slot = db.prepare("SELECT * FROM slots WHERE id = ?").get(slotId);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const sheet = db.prepare("SELECT * FROM signup_sheets WHERE id = ?").get(slot.sheetId);
  if (!sheet) return res.status(404).json({ error: "Sheet not found" });

  const now = new Date().toISOString();
  if (sheet.notBefore && now < sheet.notBefore) return res.status(403).json({ error: "Signup not open yet" });
  if (sheet.notAfter && now > sheet.notAfter) return res.status(403).json({ error: "Signup closed" });

  // Already signed up on this sheet?
  const exists = db.prepare(`
    SELECT 1 FROM signups su 
    JOIN slots s ON s.id = su.slotId 
    WHERE su.userId = ? AND s.sheetId = ? 
    LIMIT 1
  `).get(userId, sheet.id);

  if (exists) return res.status(400).json({ error: "Already signed up for this sheet" });

  // Capacity check
  const count = db.prepare("SELECT COUNT(*) AS c FROM signups WHERE slotId = ?").get(slotId).c;
  if (count >= slot.maxMembers) return res.status(400).json({ error: "Slot full" });

  // Daily 2-hour limit
  const todays = db.prepare(`
    SELECT sl.startTime, sl.endTime FROM signups su
    JOIN slots sl ON sl.id = su.slotId
    WHERE su.userId = ? AND DATE(sl.startTime) = DATE(?)
  `).all(userId, slot.startTime);

  let used = 0;
  for (const s of todays) used += (new Date(s.endTime) - new Date(s.startTime)) / 1000;

  const newDur = (new Date(slot.endTime) - new Date(slot.startTime)) / 1000;
  if (used + newDur > 7200) {
    return res.status(400).json({ error: "Exceeds daily 2-hour limit" });
  }

  // Membership check
  const member = db.prepare("SELECT 1 FROM course_members WHERE courseId = ? AND userId = ?").get(sheet.courseId, userId);
  if (!member) return res.status(403).json({ error: "Not enrolled in this course" });

  // FINAL: Insert signup
  try {
    db.prepare("INSERT INTO signups (slotId, userId) VALUES (?, ?)").run(slotId, userId);
    return res.json({ message: "Signed up" });
  } catch (err) {
    return res.status(400).json({ error: "Already signed up or slot full" });
  }
});


app.delete("/api/secure/signups/:slotId", (req, res) => {
  const userId = req.user.id;
  const slotId = sanitizeNumber(req.params.slotId,1,99);
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const signup = db.prepare("SELECT * FROM signups WHERE slotId = ? AND userId = ?").get(slotId, userId);
  if (!signup) return res.status(404).json({ error: "Not signed up for this slot" });

  db.prepare("DELETE FROM signups WHERE id = ?").run(signup.id);
  res.json({ message: "Signup withdrawn" });
});

// ---------------------------
// GET SLOTS FOR A SHEET  (TA/Admin only)
// ---------------------------
app.get("/api/secure/sheets/:sheetId/slots", requireAdminOrTA, (req, res) => {
  const sheetId = sanitizeNumber(req.params.sheetId, 1, 99);
  if (sheetId === null) return res.status(400).json({ error: "Invalid sheetId" });

  const slots = db.prepare(`
    SELECT id, startTime, endTime, maxMembers
    FROM slots
    WHERE sheetId = ?
    ORDER BY datetime(startTime)
  `).all(sheetId);

  return res.json(slots);
});

// --------------------
// GRADING (TA global can grade any course)
// --------------------

app.get("/api/secure/grades/:slotId/current", requireAdminOrTA, (req, res) => {
  const slotId = sanitizeNumber(req.params.slotId, 1, 99);
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const slot = db.prepare(`
    SELECT sl.id, sl.startTime, sl.endTime, sl.sheetId,
           ss.assignmentName
    FROM slots sl
    JOIN signup_sheets ss ON ss.id = sl.sheetId
    WHERE sl.id = ?
  `).get(slotId);

  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const students = db.prepare(`
    SELECT su.id AS signupId,
           u.id AS userId,
           u.firstName, u.lastName,
           g.mark, g.bonus, g.penalty, g.comment
    FROM signups su
    JOIN users u ON u.id = su.userId
    LEFT JOIN grades g ON g.signupId = su.id
    WHERE su.slotId = ?
    ORDER BY u.lastName, u.firstName
  `).all(slotId);

  return res.json({ slot, students });
});


// --------------------
// Previous Slot
// --------------------
app.get("/api/secure/grading/:slotId/prev", requireAdminOrTA, (req, res) => {
  const slotId = sanitizeNumber(req.params.slotId, 1, 99);
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const slot = db.prepare(`
    SELECT id, sheetId, startTime
    FROM slots
    WHERE id = ?
  `).get(slotId);

  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const prev = db.prepare(`
    SELECT id, startTime, endTime
    FROM slots
    WHERE sheetId = ?
      AND datetime(startTime) < datetime(?)
    ORDER BY datetime(startTime) DESC
    LIMIT 1
  `).get(slot.sheetId, slot.startTime);

  if (!prev) return res.status(404).json({ error: "No previous slot" });

  return res.json(prev);
});


// --------------------
// Next Slot
// --------------------
app.get("/api/secure/grading/:slotId/next", requireAdminOrTA, (req, res) => {
  const slotId = sanitizeNumber(req.params.slotId, 1, 99);
  if (slotId === null) return res.status(400).json({ error: "Invalid slotId" });

  const slot = db.prepare(`
    SELECT id, sheetId, startTime
    FROM slots
    WHERE id = ?
  `).get(slotId);

  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const next = db.prepare(`
    SELECT id, startTime, endTime
    FROM slots
    WHERE sheetId = ?
      AND datetime(startTime) > datetime(?)
    ORDER BY datetime(startTime) ASC
    LIMIT 1
  `).get(slot.sheetId, slot.startTime);

  if (!next) return res.status(404).json({ error: "No next slot" });

  return res.json(next);
});


// --------------------
// SAVE GRADE + COMMENT HISTORY + GRADE CHANGE LOG
// --------------------
app.post("/api/secure/grading/:signupId", requireAdminOrTA, (req, res) => {
  const signupId = sanitizeNumber(req.params.signupId, 1, 99);
  if (signupId === null) return res.status(400).json({ error: "Invalid signupId" });

  // sanitize numeric fields (null = keep old)
  const mark = req.body.mark === null || req.body.mark === ""
      ? null : sanitizeNumber(req.body.mark, 0, 999);

  const bonus = req.body.bonus === null || req.body.bonus === ""
      ? null : sanitizeNumber(req.body.bonus, 0, 999);

  const penalty = req.body.penalty === null || req.body.penalty === ""
      ? null : sanitizeNumber(req.body.penalty, 0, 999);

  const comment = sanitizeString(req.body.comment, 800);
  if (!comment || !comment.trim())
    return res.status(400).json({ error: "Comment is required" });

  const signup = db.prepare("SELECT * FROM signups WHERE id = ?").get(signupId);
  if (!signup) return res.status(404).json({ error: "Signup not found" });

  const existing = db.prepare("SELECT * FROM grades WHERE signupId = ?").get(signupId);

  const finalMark = mark !== null ? mark : existing?.mark ?? 0;
  const finalBonus = bonus !== null ? bonus : existing?.bonus ?? 0;
  const finalPenalty = penalty !== null ? penalty : existing?.penalty ?? 0;

  const now = new Date().toISOString();

  // TA identity
  const editor = db.prepare(`
    SELECT firstName, lastName FROM users WHERE id = ?
  `).get(req.user.id);

  const timestamp = now.replace("T", " ").split(".")[0];

  // CHANGE LOG LINES
  const markLine =
    existing && existing.mark !== finalMark
      ? `Mark: ${existing.mark ?? "-"} → ${finalMark}`
      : null;

  const bonusLine =
    existing && existing.bonus !== finalBonus
      ? `Bonus: ${existing.bonus ?? "-"} → ${finalBonus}`
      : null;

  const penaltyLine =
    existing && existing.penalty !== finalPenalty
      ? `Penalty: ${existing.penalty ?? "-"} → ${finalPenalty}`
      : null;

  const changeLines = [markLine, bonusLine, penaltyLine]
    .filter(Boolean)
    .join("\n");

  // BUILD FINAL COMMENT BLOCK
  const newBlock =
    `[${timestamp}] ${editor.firstName} ${editor.lastName}:\n` +
    (changeLines ? changeLines + "\n" : "") +
    `Comment: ${comment.trim()}\n\n`;

  const finalComment = existing?.comment
    ? existing.comment + newBlock
    : newBlock;

  // UPSERT (no ON CONFLICT)
  if (!existing) {
    db.prepare(`
      INSERT INTO grades
        (signupId, mark, bonus, penalty, comment, gradedBy, gradedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      signupId,
      finalMark,
      finalBonus,
      finalPenalty,
      finalComment,
      req.user.id,
      now
    );
  } else {
    db.prepare(`
      UPDATE grades
      SET mark = ?, bonus = ?, penalty = ?, comment = ?, gradedBy = ?, gradedAt = ?
      WHERE signupId = ?
    `).run(
      finalMark,
      finalBonus,
      finalPenalty,
      finalComment,
      req.user.id,
      now,
      signupId
    );
  }

  // AUDIT LOG
  db.prepare(`
    INSERT INTO audit_log (signupId, userId, type, description)
    VALUES (?, ?, 'grade', ?)
  `).run(
    signupId,
    req.user.id,
    `Grade updated: mark=${finalMark}, bonus=${finalBonus}, penalty=${finalPenalty}`
  );

  return res.json({ message: "Grade saved" });
});


// --------------------
// COMMENT HISTORY PARSER (returns JSON list)
// --------------------
app.get("/api/secure/grades/:signupId/history", requireAdminOrTA, (req, res) => {
  const signupId = sanitizeNumber(req.params.signupId, 1, 99);
  if (signupId === null) return res.status(400).json({ error: "Invalid signupId" });

  const grade = db.prepare(`
    SELECT comment FROM grades WHERE signupId = ?
  `).get(signupId);

  if (!grade || !grade.comment) return res.json({ history: [] });

  const blocks = grade.comment
    .split(/\n\n+/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((block) => {
      const headerMatch = block.match(/^\[(.+?)\]\s+(.+?):/);
      if (!headerMatch) return null;

      const timestamp = headerMatch[1];
      const editor = headerMatch[2];

      const message = block.replace(/^\[.+?\]\s+.+?:\s*/, "");

      return { timestamp, editor, message: message.trim() };
    })
    .filter(Boolean);

  return res.json({ history: blocks });
});


// --------------------
// ADMIN endpoints (global)
// --------------------
app.post("/api/admin/promote/:userId", authenticateJWT, requireRole("admin"), (req, res) => {
  const userId = sanitizeNumber(req.params.userId);
  if (userId === null) return res.status(400).json({ error: "Invalid userId" });

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  db.prepare("UPDATE users SET role = 'ta' WHERE id = ?").run(userId);
  db.prepare("INSERT INTO audit_log (userId, type, description) VALUES (?, 'admin-promote', ?)").run(req.user.id, `Promoted user ${user.username} to TA`);

  res.json({ message: `${user.username} promoted to TA` });
});

app.post("/api/admin/demote/:userId", authenticateJWT, requireRole("admin"), (req, res) => {
  const userId = sanitizeNumber(req.params.userId);
  if (userId === null) return res.status(400).json({ error: "Invalid userId" });

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  db.prepare("UPDATE users SET role = 'student' WHERE id = ?").run(userId);
  db.prepare("INSERT INTO audit_log (userId, type, description) VALUES (?, 'admin-demote', ?)").run(req.user.id, `Demoted user ${user.username} to student`);

  res.json({ message: `${user.username} demoted to student` });
});

// Reset password (admin)
app.post("/api/admin/reset-password/:userId", authenticateJWT, requireRole("admin"), (req, res) => {
  const userId = sanitizeNumber(req.params.userId);
  if (userId === null) return res.status(400).json({ error: "Invalid userId" });

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  const temp = Math.random().toString(36).slice(-10);
  const hash = bcrypt.hashSync(temp, 10);
  db.prepare("UPDATE users SET passwordHash = ?, mustChangePassword = 1 WHERE id = ?").run(hash, userId);
  db.prepare("INSERT INTO audit_log (userId, type, description) VALUES (?, 'admin-reset-password', ?)").run(req.user.id, `Admin reset password for ${user.username}`);

  res.json({ message: "Password reset", tempPassword: temp });
});

// View audit log (admin)
app.get("/api/admin/audit", authenticateJWT, requireRole("admin"), (req, res) => {
  const rows = db.prepare("SELECT a.*, u.username FROM audit_log a LEFT JOIN users u ON u.id = a.userId ORDER BY a.timestamp DESC LIMIT 500").all();
  res.json(rows);
});

// View all users in data base:
app.get("/api/secure/admin/users", authenticateJWT, requireRole("admin"), (req, res) => {
  const rows = db.prepare(`
    SELECT id, username, email, firstName, lastName, role
    FROM users
    ORDER BY username ASC
  `).all();

  res.json(rows);
});

app.post("/api/admin/create-user", authenticateJWT, requireRole("admin"), (req, res) => {
  const username = sanitizeString(req.body.username, 50);
  const firstName = sanitizeString(req.body.firstName, 50);
  const lastName = sanitizeString(req.body.lastName, 50);
  const role = sanitizeString(req.body.role || "student", 20);

  if (!username || !firstName || !lastName)
    return res.status(400).json({ error: "Missing required fields" });

  // FORCE email = username + "@gmail.com"
  const email = `${username}@gmail.com`;

  // Prevent duplicates
  const exists = db.prepare("SELECT 1 FROM users WHERE username = ? OR email = ?")
    .get(username, email);

  if (exists)
    return res.status(409).json({ error: "Username/email already exists" });

  const tempPassword = Math.random().toString(36).slice(-10);
  const hash = bcrypt.hashSync(tempPassword, 10);

  const info = db.prepare(`
    INSERT INTO users (username, email, firstName, lastName, passwordHash, role, mustChangePassword)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(username, email, firstName, lastName, hash, role);

  res.json({
  message: "User created",
  id: info.lastInsertRowid,
  username,
  email,
  firstName,
  lastName,
  role,
  tempPassword
});
});

// delete users

app.delete("/api/admin/delete-user/:userId", authenticateJWT, requireRole("admin"), (req, res) => {
  const userId = sanitizeNumber(req.params.userId);

  if (userId === null) return res.status(400).json({ error: "Invalid ID" });

  // Prevent deleting yourself
  if (userId === req.user.id)
    return res.status(400).json({ error: "Admins cannot delete themselves" });

  // Prevent deleting the only admin (safety)
  const otherAdmins = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role='admin' AND id!=?").get(userId);
  if (otherAdmins.c === 0)
    return res.status(400).json({ error: "Cannot delete the only admin" });

  db.prepare("DELETE FROM users WHERE id = ?").run(userId);

  res.json({ message: "User deleted" });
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

// debug

const test = db.prepare("SELECT * FROM course_members WHERE userId = 4;");
console.log(test.all());  // Execute the query to get all rows

const test2 = db.prepare(`
  SELECT sl.*, c.courseName 
  FROM signups su 
  JOIN slots sl ON su.slotId = sl.id 
  JOIN signup_sheets ss ON sl.sheetId = ss.id 
  JOIN courses c ON ss.courseId = c.id 
  WHERE su.userId = 4;
`);
console.log(test2.all());  // Execute the query to get all matching rows


const test3 = db.prepare("SELECT * FROM course_members WHERE userId = 4;");
console.log(test3.all());  // Execute the query to get all rows






// ==========================
// Serve Frontend + Start Server
// ==========================




app.use(express.static(path.resolve(__dirname, "../client")));
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
