import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

export default function StudentSlotPage() {
  const { slotId } = useParams();
  const [slot, setSlot] = useState<any>(null);
  const [message, setMessage] = useState("");

  async function loadSlot() {
    const res = await fetch(`http://localhost:8080/api/secure/student/slot/${slotId}`, {
      credentials: "include"
    });

    const data = await res.json();
    if (res.ok) setSlot(data);
    else setMessage(data.error);
  }

  useEffect(() => {
    loadSlot();
  }, []);

  async function signup() {
    const res = await fetch(
      `http://localhost:8080/api/secure/student/signup/${slotId}`,
      { method: "POST", credentials: "include" }
    );
    const data = await res.json();
    setMessage(data.message || data.error);
    if (res.ok) loadSlot();
  }

  async function leave() {
    const res = await fetch(
      `http://localhost:8080/api/secure/student/leave/${slot.signupId}`,
      { method: "DELETE", credentials: "include" }
    );
    const data = await res.json();
    setMessage(data.message || data.error);
    if (res.ok) loadSlot();
  }

  if (!slot) return <p className="mt-4">Loading slot…</p>;

  const finalGrade =
    (slot.mark ?? 0) + (slot.bonus ?? 0) - (slot.penalty ?? 0);

  return (
    <div className="container mt-4">
      <h2>Slot Details</h2>
      {message && <div className="alert alert-info">{message}</div>}

      <div className="card p-3 mt-3">
        <h4>{slot.assignmentName}</h4>
        <p><strong>Course:</strong> {slot.courseName}</p>
        <p><strong>Time:</strong> {slot.startTime} → {slot.endTime}</p>
        <p><strong>Members:</strong> {slot.members}/{slot.maxMembers}</p>

        <h5 className="mt-3">Grade</h5>
        <p><strong>Final:</strong> {isNaN(finalGrade) ? "-" : finalGrade}</p>
        <p><strong>Comment:</strong> {slot.comment ?? "-"}</p>

        {/* ACTION BUTTONS */}
        {slot.signupId ? (
          <button className="btn btn-danger mt-3" onClick={leave}>
            Leave Slot
          </button>
        ) : (
          <button className="btn btn-success mt-3" onClick={signup}>
            Sign Up
          </button>
        )}

        <a href="/student" className="btn btn-secondary mt-3 ms-2">
          ← Back
        </a>
      </div>
    </div>
  );
}
