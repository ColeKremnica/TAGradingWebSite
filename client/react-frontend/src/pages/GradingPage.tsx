import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import RoleNavBar from "../components/RoleNavBar";

// Student info returned from backend while grading
interface Student {
  signupId: number;
  userId: number;
  firstName: string;
  lastName: string;
  mark: number | null;
  bonus: number | null;
  penalty: number | null;
  comment: string | null;
}

// Slot metadata returned by backend
interface SlotInfo {
  id: number;
  startTime: string;
  endTime: string;
  assignmentName: string;
  sheetId: number;
}

export default function GradingPage() {
  // Slot ID pulled from URL ( /grading/:slotId )
  const { slotId } = useParams();

  // For navigating between slots or back to previous view
  const navigate = useNavigate();

  // Slot info + enrolled students
  const [slot, setSlot] = useState<SlotInfo | null>(null);
  const [students, setStudents] = useState<Student[]>([]);

  // Global UI message (errors, success messages)
  const [message, setMessage] = useState("");

  // Modal state for grading
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  // Editable grade values
  const [editMark, setEditMark] = useState("");
  const [editBonus, setEditBonus] = useState("");
  const [editPenalty, setEditPenalty] = useState("");
  const [editComment, setEditComment] = useState("");

  // Grade history modal state
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyList, setHistoryList] = useState<any[]>([]);

  // -------------------------------------------------------
  // Load slot info + students enrolled in this slot
  // -------------------------------------------------------
  async function loadSlot(id: string | undefined) {
    if (!id) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/grades/${id}/current`,
      { credentials: "include" }
    );

    const data = await res.json();
    setMessage(data.error || "");

    if (res.ok) {
      setSlot(data.slot);
      setStudents(data.students);
    }
  }

  // Load when slotId in URL changes
  useEffect(() => {
    loadSlot(slotId);
  }, [slotId]);


  // -------------------------------------------------------
  // Navigation between slots (previous / next in same sheet)
  // -------------------------------------------------------
  async function goPrev() {
    if (!slot) return;
    const res = await fetch(
      `http://localhost:8080/api/secure/grading/${slot.id}/prev`,
      { credentials: "include" }
    );
    const data = await res.json();
    if (res.ok) navigate(`/grading/${data.id}`);
    else setMessage(data.error);
  }

  async function goNext() {
    if (!slot) return;
    const res = await fetch(
      `http://localhost:8080/api/secure/grading/${slot.id}/next`,
      { credentials: "include" }
    );
    const data = await res.json();
    if (res.ok) navigate(`/grading/${data.id}`);
    else setMessage(data.error);
  }


  // -------------------------------------------------------
  // Open grade history modal
  // -------------------------------------------------------
  async function openHistoryModal(signupId: number) {
    const res = await fetch(
      `http://localhost:8080/api/secure/grades/${signupId}/history`,
      { credentials: "include" }
    );

    const data = await res.json();

    if (res.ok) {
      setHistoryList(data.history);
      setHistoryModalOpen(true);
    } else {
      setMessage(data.error);
    }
  }


  // -------------------------------------------------------
  // Open grade editing modal
  // -------------------------------------------------------
  function openModal(s: Student) {
    setEditingStudent(s);

    // Fill inputs with existing values or blank
    setEditMark(s.mark !== null ? String(s.mark) : "");
    setEditBonus(s.bonus !== null ? String(s.bonus) : "");
    setEditPenalty(s.penalty !== null ? String(s.penalty) : "");
    setEditComment("");

    setModalOpen(true);
  }

  // Close the modal and reset editing state
  function closeModal() {
    setModalOpen(false);
    setEditingStudent(null);
  }


  // -------------------------------------------------------
  // Save grade to backend
  // -------------------------------------------------------
  async function saveGrade() {
    if (!editingStudent) return;

    // Backend requires a comment for every edit
    if (!editComment.trim()) {
      setMessage("A comment is required.");
      return;
    }

    const res = await fetch(
      `http://localhost:8080/api/secure/grading/${editingStudent.signupId}`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mark: editMark === "" ? null : Number(editMark),
          bonus: editBonus === "" ? null : Number(editBonus),
          penalty: editPenalty === "" ? null : Number(editPenalty),
          comment: editComment,
        }),
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) {
      closeModal();
      loadSlot(slotId); // refresh data
    }
  }


  // -------------------------------------------------------
  // If slot has not loaded yet
  // -------------------------------------------------------
  if (!slot) return <p className="mt-4">Loading slot...</p>;


  // -------------------------------------------------------
  // RENDER UI
  // -------------------------------------------------------
  return (
    <>
      <RoleNavBar />

      <div className="container mt-4">
        <h2>Grading Mode</h2>

        {message && <div className="alert alert-info">{message}</div>}

        {/* Slot info + navigation */}
        <div className="card p-3 mt-3">
          <h4>{slot.assignmentName}</h4>

          <p>
            <strong>Slot:</strong> {slot.startTime} → {slot.endTime}
          </p>

          <button className="btn btn-outline-primary me-2" onClick={goPrev}>
            ← Previous Slot
          </button>

          <button className="btn btn-outline-primary" onClick={goNext}>
            Next Slot →
          </button>

          <button
            className="btn btn-secondary me-2 mt-2"
            onClick={() => navigate(`/grading?sheet=${slot.sheetId}`)}
          >
            ← Back to Slots
          </button>
        </div>

        {/* Students table */}
        <h4 className="mt-4">Students in this slot</h4>

        <table className="table table-striped mt-2">
          <thead>
            <tr>
              <th>Name</th>
              <th>Mark</th>
              <th>Bonus</th>
              <th>Penalty</th>
              <th>Final</th>
              <th>History</th>
              <th></th>
            </tr>
          </thead>

          <tbody>
            {students.map((s) => {
              // Compute final mark (0–100 clamp)
              const raw = (s.mark ?? 0) + (s.bonus ?? 0) - (s.penalty ?? 0);
              const final = Math.max(0, Math.min(100, raw));

              return (
                <tr key={s.signupId}>
                  <td>{s.firstName} {s.lastName}</td>
                  <td>{s.mark ?? "-"}</td>
                  <td>{s.bonus ?? "-"}</td>
                  <td>{s.penalty ?? "-"}</td>
                  <td>{isNaN(raw) ? "-" : final}</td>

                  {/* History modal button */}
                  <td>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => openHistoryModal(s.signupId)}
                    >
                      View
                    </button>
                  </td>

                  {/* Grade modal button */}
                  <td>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => openModal(s)}
                    >
                      Grade
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* ---------------------------------------------------
            Grade Modal
        ----------------------------------------------------*/}
        {modalOpen && editingStudent && (
          <div className="card p-4 mt-4 border border-primary">
            <h5>
              Grade: {editingStudent.firstName} {editingStudent.lastName}
            </h5>

            <div className="row mt-3">
              <div className="col">
                <label>Mark</label>
                <input
                  type="number"
                  className="form-control"
                  value={editMark}
                  onChange={(e) => setEditMark(e.target.value)}
                />
              </div>

              <div className="col">
                <label>Bonus</label>
                <input
                  type="number"
                  className="form-control"
                  value={editBonus}
                  onChange={(e) => setEditBonus(e.target.value)}
                />
              </div>

              <div className="col">
                <label>Penalty</label>
                <input
                  type="number"
                  className="form-control"
                  value={editPenalty}
                  onChange={(e) => setEditPenalty(e.target.value)}
                />
              </div>
            </div>

            <div className="mt-3">
              <label>Comment (required)</label>
              <textarea
                className="form-control"
                rows={3}
                value={editComment}
                onChange={(e) => setEditComment(e.target.value)}
              />
            </div>

            <div className="mt-3">
              <button className="btn btn-success me-2" onClick={saveGrade}>
                Save
              </button>

              <button className="btn btn-secondary" onClick={closeModal}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------
            History Modal
        ----------------------------------------------------*/}
        {historyModalOpen && (
          <div className="card p-4 mt-4 border border-secondary">
            <h5>Comment History</h5>

            {historyList.length === 0 && (
              <p className="text-muted">No history recorded.</p>
            )}

            {historyList.map((h, i) => (
              <div key={i} className="border rounded p-2 mt-2">
                <strong>{h.editor}</strong>
                <span className="text-muted"> — {h.timestamp}</span>
                <div>{h.message}</div>
              </div>
            ))}

            <button
              className="btn btn-secondary mt-3"
              onClick={() => setHistoryModalOpen(false)}
            >
              Close
            </button>
          </div>
        )}
      </div>
    </>
  );
}
