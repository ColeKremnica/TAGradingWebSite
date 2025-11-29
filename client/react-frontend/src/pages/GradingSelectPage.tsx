import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AdminNavbar from "../components/AdminNavBar"; 

interface Course {
  id: number;
  termCode: string;
  courseName: string;
  section: string;
}

interface Sheet {
  id: number;
  assignmentName: string;
}

interface Slot {
  id: number;
  startTime: string;
  endTime: string;
}

export default function GradingSelectPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<Sheet | null>(null);

  const [slots, setSlots] = useState<Slot[]>([]);
  const [message, setMessage] = useState("");

  // -----------------------------
  // Load courses
  // -----------------------------
  async function loadCourses() {
    const res = await fetch("http://localhost:8080/api/open/courses");
    const data = await res.json();
    setCourses(data);
  }

  useEffect(() => {
    loadCourses();
  }, []);

  // -----------------------------
  // Load sheets for selected course
  // -----------------------------
  async function loadSheets(courseId: number) {
    const res = await fetch(`http://localhost:8080/api/open/sheets/${courseId}`);
    const data = await res.json();
    setSheets(data);
  }

  // -----------------------------
  // Load slots for selected sheet
  // -----------------------------
  async function loadSlots(sheetId: number) {
    const res = await fetch(
      `http://localhost:8080/api/open/sheets/${sheetId}/slots`
    );
    const data = await res.json();
    setSlots(data);
  }

  return (
        <>
      <AdminNavbar />
    <div className="container mt-4">

      <h2>Start Grading</h2>
      {message && <div className="alert alert-info">{message}</div>}

      {/* ---------------------- */}
      {/* COURSE SELECTION       */}
      {/* ---------------------- */}

      {!selectedCourse && (
        <>
          <h4 className="mt-4">Select Course</h4>
          <table className="table table-striped mt-2">
            <thead>
              <tr>
                <th>Term</th>
                <th>Name</th>
                <th>Section</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {courses.map((c) => (
                <tr key={c.id}>
                  <td>{c.termCode}</td>
                  <td>{c.courseName}</td>
                  <td>{c.section}</td>
                  <td>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setSelectedCourse(c);
                        loadSheets(c.id);
                      }}
                    >
                      Select
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* ---------------------- */}
      {/* SHEET SELECTION        */}
      {/* ---------------------- */}

      {selectedCourse && !selectedSheet && (
        <div className="mt-5">
          <h4>
            Sheets for {selectedCourse.courseName} ({selectedCourse.section})
          </h4>

          <button
            className="btn btn-secondary mb-3"
            onClick={() => setSelectedCourse(null)}
          >
            ← Back to Courses
          </button>

          <table className="table table-striped mt-2">
            <thead>
              <tr>
                <th>Assignment</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {sheets.map((s) => (
                <tr key={s.id}>
                  <td>{s.assignmentName}</td>
                  <td>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setSelectedSheet(s);
                        loadSlots(s.id);
                      }}
                    >
                      Select
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------------------- */}
      {/* SLOT SELECTION         */}
      {/* ---------------------- */}

      {selectedCourse && selectedSheet && (
        <div className="mt-5">
          <h4>Slots for {selectedSheet.assignmentName}</h4>

          <button
            className="btn btn-secondary mb-3 me-2"
            onClick={() => setSelectedSheet(null)}
          >
            ← Back to Sheets
          </button>

          <button
            className="btn btn-secondary mb-3"
            onClick={() => {
              setSelectedSheet(null);
              setSelectedCourse(null);
            }}
          >
            ← Back to Courses
          </button>

          <table className="table table-striped mt-2">
            <thead>
              <tr>
                <th>Start</th>
                <th>End</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {slots.map((sl) => (
                <tr key={sl.id}>
                  <td>{sl.startTime}</td>
                  <td>{sl.endTime}</td>
                  <td>
                    <Link
                      to={`/grading/${sl.id}`}
                      className="btn btn-success btn-sm"
                    >
                      Grade This Slot →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {slots.length === 0 && (
            <p className="text-muted">No slots created for this sheet.</p>
          )}
        </div>
      )}
    </div>
    </>
  );
}
