import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

interface Slot {
  slotId: number;
  courseName: string;
  assignmentName: string;
  startTime: string;
  endTime: string;
  members: number;
  maxMembers: number;
}

export default function StudentBrowsePage() {
  const [availableSlots, setAvailableSlots] = useState<Slot[]>([]);
  const [message, setMessage] = useState("");

  // Load available slots for the student
  async function loadAvailableSlots() {
    const res = await fetch("http://localhost:8080/api/secure/student/slots", {
      credentials: "include",
    });

    const data = await res.json();

    if (res.ok) {
      setAvailableSlots(data.availableSlots);
    } else {
      setMessage(data.error);
    }
  }

  useEffect(() => {
    loadAvailableSlots();
  }, []);

  // Sign up for a slot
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

    if (res.ok) loadAvailableSlots();  // Reload available slots after signing up
  }

  return (
    <div className="container mt-4">
      <h2>Browse Slots</h2>

      {message && <div className="alert alert-info mt-3">{message}</div>}

      {/* Navigation Bar */}
      <div className="btn-group mt-3 mb-4">
        <Link to="/student" className="btn btn-outline-primary">
          Dashboard
        </Link>
        <Link to="/student/courses" className="btn btn-outline-primary">
          My Courses
        </Link>
        <Link to="/student/grades" className="btn btn-outline-primary">
          My Grades
        </Link>
        <Link to="/student/browse" className="btn btn-outline-primary">
          Browse Slots
        </Link>
      </div>

      {/* Available Slots Table */}
      <h4 className="mt-4">Available Slots</h4>
      <table className="table table-bordered mt-2">
        <thead>
          <tr>
            <th>Course</th>
            <th>Assignment</th>
            <th>Time</th>
            <th>Members</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {availableSlots.map((slot) => (
            <tr key={slot.slotId}>
              <td>{slot.courseName}</td>
              <td>{slot.assignmentName}</td>
              <td>{slot.startTime} → {slot.endTime}</td>
              <td>
                {slot.members}/{slot.maxMembers}
              </td>
              <td>
                <button
                  className="btn btn-success btn-sm"
                  onClick={() => signup(slot.slotId)}
                  disabled={slot.members >= slot.maxMembers}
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
