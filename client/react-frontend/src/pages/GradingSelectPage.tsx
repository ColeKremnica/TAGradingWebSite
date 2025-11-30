import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import RoleNavBar from "../components/RoleNavBar";

// Basic course info
interface Course {
  id: number;
  termCode: string;
  courseName: string;
  section: string;
}

// Info about each signup sheet
interface Sheet {
  id: number;
  assignmentName: string;
}

// Slot info for grading
interface Slot {
  id: number;
  startTime: string;
  endTime: string;
}

export default function GradingSelectPage() {
  // All courses (public fetch)
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  // Sheets for a selected course
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<Sheet | null>(null);

  // Slots for a selected sheet
  const [slots, setSlots] = useState<Slot[]>([]);

  // UI message (errors / notices)
  const [message, setMessage] = useState("");

  // --------------------------------------------------------
  // Load all courses (open endpoint)
  // --------------------------------------------------------
  async function loadCourses() {
    const res = await fetch("http://localhost:8080/api/open/courses");
    const data = await res.json();
    setCourses(data);
  }

  // Load list of courses on component mount
  useEffect(() => {
    loadCourses();
  }, []);

  // --------------------------------------------------------
  // Load all signup sheets for a specific course
  // (TA/Admin only - secure)
  // --------------------------------------------------------
  async function loadSheets(courseId: number) {
    const res = await fetch(
      `http://localhost:8080/api/secure/courses/${courseId}/sheets`,
      { credentials: "include" }
    );

    const data = await res.json();

    if (!res.ok) {
      setMessage(data.error);
    } else {
      setSheets(data);
    }
  }

  // --------------------------------------------------------
  // Load all slots for a selected sheet
  // --------------------------------------------------------
  async function loadSlots(sheetId: number) {
    const res = await fetch(
      `http://localhost:8080/api/secure/sheets/${sheetId}/slots`,
      { credentials: "include" }
    );

    const data = await res.json();

    if (!res.ok) {
      setMessage(data.error);
    } else {
      setSlots(data);
    }
  }

  // --------------------------------------------------------
  // UI
  // --------------------------------------------------------
  return (
    <>
      <RoleNavBar />

      <div className="container mt-4">
        <h2>Start Grading</h2>
        {message && <div className="alert alert-info">{message}</div>}

        {/* --------------------------------------------------------
            COURSE SELECTION
        -------------------------------------------------------- */}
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
                          // When selecting, store course and load its sheets
                          setSelectedCourse(c);
                          setSelectedSheet(null);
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

        {/* --------------------------------------------------------
            SHEET SELECTION
        -------------------------------------------------------- */}
        {selectedCourse && !selectedSheet && (
          <div className="mt-5">
            <h4>
              Sheets for {selectedCourse.courseName} ({selectedCourse.section})
            </h4>

            {/* Go back to course list */}
            <button
              className="btn btn-secondary mb-3"
              onClick={() => {
                setSelectedCourse(null);
                setSheets([]);
              }}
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
                          // When selecting sheet, load slots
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

            {sheets.length === 0 && (
              <p className="text-muted">No signup sheets created yet.</p>
            )}
          </div>
        )}

        {/* --------------------------------------------------------
            SLOT SELECTION
        -------------------------------------------------------- */}
        {selectedCourse && selectedSheet && (
          <div className="mt-5">
            <h4>Slots for {selectedSheet.assignmentName}</h4>

            {/* Back to sheets */}
            <button
              className="btn btn-secondary mb-3 me-2"
              onClick={() => {
                setSelectedSheet(null);
                setSlots([]);
              }}
            >
              ← Back to Sheets
            </button>

            {/* Full reset back to courses */}
            <button
              className="btn btn-secondary mb-3"
              onClick={() => {
                setSelectedSheet(null);
                setSelectedCourse(null);
                setSlots([]);
                setSheets([]);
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
                      {/* Link to grading page for this slot */}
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
