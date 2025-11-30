import { useEffect, useState } from "react";

// Structure of slot data sent from backend
interface Slot {
  signupId?: number;       // student's signup record (if they are signed up)
  slotId: number;          // slot identifier
  courseName: string;
  assignmentName: string;
  startTime: string;
  endTime: string;
  members: number;         // number of people already signed up
  maxMembers: number;      // max allowed members
  mark?: number;           // grading fields
  bonus?: number;
  penalty?: number;
  comment?: string;
}

export default function StudentDashboard() {
  // Slots the student is currently signed up for
  const [mySlots, setMySlots] = useState<Slot[]>([]);

  // Slots in courses the student is enrolled in and *eligible* to sign up for
  const [availableSlots, setAvailableSlots] = useState<Slot[]>([]);

  // Feedback message (errors, confirmations)
  const [message, setMessage] = useState("");

  // ------------------------------------------------------
  // LOGOUT HANDLER
  // ------------------------------------------------------
  async function handleLogout() {
    // Ask backend to remove JWT cookie
    await fetch("http://localhost:8080/api/auth/logout", {
      method: "POST",
      credentials: "include"
    });

    // Clear any frontend session info
    sessionStorage.clear();

    // Redirect to login/home
    window.location.href = "/";
  }

  // ------------------------------------------------------
  // LOAD STUDENT DATA: signed-up slots + available slots
  // ------------------------------------------------------
  async function loadData() {
    const res = await fetch(
      "http://localhost:8080/api/secure/student/slots",
      { credentials: "include" }
    );

    const data = await res.json();

    if (res.ok) {
      setMySlots(data.mySlots);
      setAvailableSlots(data.availableSlots);
    } else {
      setMessage(data.error);
    }
  }

  // Load immediately on page visit
  useEffect(() => {
    loadData();
  }, []);

  // ------------------------------------------------------
  // SIGN UP FOR A SLOT
  // ------------------------------------------------------
  async function signup(slotId: number) {
    const res = await fetch(
      `http://localhost:8080/api/secure/student/signup/${slotId}`,
      {
        method: "POST",
        credentials: "include",
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) loadData(); // refresh tables
  }

  // ------------------------------------------------------
  // LEAVE A SLOT THE STUDENT SIGNED UP FOR
  // ------------------------------------------------------
  async function leave(signupId: number) {
    const res = await fetch(
      `http://localhost:8080/api/secure/student/leave/${signupId}`,
      {
        method: "DELETE",
        credentials: "include",
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) loadData(); // refresh tables
  }

  // ------------------------------------------------------
  // RENDER
  // ------------------------------------------------------
  return (
    <div className="container mt-4">

      {/* Header bar with logout button */}
      <div className="d-flex justify-content-between align-items-center">
        <h2>Student Dashboard</h2>

        <button
          className="btn btn-outline-danger btn-sm"
          onClick={handleLogout}
        >
          <i className="bi bi-box-arrow-right me-1"></i>
          Logout
        </button>
      </div>

      {message && (
        <div className="alert alert-info mt-3">{message}</div>
      )}

      {/* ================================================== */}
      {/* SECTION 1 — STUDENT'S CURRENT SIGNUPS */}
      {/* ================================================== */}
      <h4 className="mt-4">Your Signed-Up Slots</h4>

      <table className="table table-striped mt-2">
        <thead>
          <tr>
            <th>Course</th>
            <th>Assignment</th>
            <th>Time</th>
            <th>Final Grade</th>
            <th></th>
          </tr>
        </thead>

        <tbody>
          {mySlots.map((s) => {
            // Compute student final grade using backend fields
            const finalGrade =
              s.mark == null
                ? null
                : s.mark + (s.bonus ?? 0) - (s.penalty ?? 0);

            return (
              <tr key={s.slotId}>
                <td>{s.courseName}</td>
                <td>{s.assignmentName}</td>
                <td>{s.startTime} → {s.endTime}</td>

                <td>
                  {/* If not graded, show message */}
                  {finalGrade === null
                    ? "Not graded"
                    : Math.max(0, Math.min(100, finalGrade))}
                </td>

                <td>
                  {/* Allows the student to withdraw from a slot */}
                  {s.signupId && (
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => leave(s.signupId!)}
                    >
                      Leave
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* ================================================== */}
      {/* SECTION 2 — AVAILABLE SLOTS TO SIGN UP FOR */}
      {/* ================================================== */}
      <h4 className="mt-5">Available Slots</h4>

      <table className="table table-bordered mt-2">
        <thead>
          <tr>
            <th>Course</th>
            <th>Assignment</th>
            <th>Time</th>
            <th>Members</th>
            <th></th>
          </tr>
        </thead>

        <tbody>
          {availableSlots.map((s) => (
            <tr key={s.slotId}>
              <td>{s.courseName}</td>
              <td>{s.assignmentName}</td>
              <td>{s.startTime} → {s.endTime}</td>

              <td>
                {s.members}/{s.maxMembers}
              </td>

              <td>
                {/* Sign up button */}
                <button
                  className="btn btn-success btn-sm"
                  onClick={() => signup(s.slotId)}
                >
                  Sign Up
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

    </div>
  );
}
