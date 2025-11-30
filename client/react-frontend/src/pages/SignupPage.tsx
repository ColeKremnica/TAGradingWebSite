import { useEffect, useState } from "react";
import RoleNavBar from "../components/RoleNavBar";

// Basic course information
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
  notBefore: string | null;
  notAfter: string | null;
}

// Info about each time slot
interface Slot {
  id: number;
  startTime: string;
  endTime: string;
  maxMembers: number;
}

export default function SignupPage() {
  // -------------------------------
  // COURSE STATE
  // -------------------------------
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  // -------------------------------
  // SHEET STATE
  // -------------------------------
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<Sheet | null>(null);

  // -------------------------------
  // SLOT STATE
  // -------------------------------
  const [slots, setSlots] = useState<Slot[]>([]);
  const [editSlot, setEditSlot] = useState<Slot | null>(null); // slot being edited

  // Status message (errors / success)
  const [message, setMessage] = useState("");

  // -------------------------------
  // SHEET FORM VALUES
  // -------------------------------
  const [assignmentName, setAssignmentName] = useState("");
  const [notBefore, setNotBefore] = useState("");
  const [notAfter, setNotAfter] = useState("");

  // -------------------------------
  // SLOT FORM VALUES
  // -------------------------------
  const [slotStart, setSlotStart] = useState("");
  const [slotEnd, setSlotEnd] = useState("");
  const [slotMax, setSlotMax] = useState(1);

  // ============================================================
  // LOAD ALL COURSES (public endpoint)
  // ============================================================
  useEffect(() => {
    async function loadCourses() {
      const res = await fetch("http://localhost:8080/api/open/courses");
      const data = await res.json();
      setCourses(data);
    }
    loadCourses();
  }, []);

  // ============================================================
  // LOAD SHEETS for selected course
  // ============================================================
  async function loadSheets(courseId: number) {
    const res = await fetch(
      `http://localhost:8080/api/secure/courses/${courseId}/sheets`,
      { credentials: "include" }
    );

    const data = await res.json();

    if (res.ok) setSheets(data);
    else {
      setMessage(data.error);
      setSheets([]); // clear on error
    }
  }

  // ============================================================
  // LOAD SLOTS for selected sheet
  // ============================================================
  async function loadSlots(sheetId: number) {
    const res = await fetch(
      `http://localhost:8080/api/secure/sheets/${sheetId}/slots`,
      { credentials: "include" }
    );

    const data = await res.json();

    if (res.ok) setSlots(data);
    else {
      setMessage(data.error);
      setSlots([]); // clear on error
    }
  }

  // ============================================================
  // CREATE A NEW SHEET
  // ============================================================
  async function createSheet(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;

    // Send POST request to backend
    const res = await fetch(
      `http://localhost:8080/api/secure/courses/${selectedCourse.id}/sheets`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentName,
          notBefore: notBefore || null,
          notAfter: notAfter || null,
        }),
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    // On success, clear fields and reload sheets
    if (res.ok) {
      setAssignmentName("");
      setNotBefore("");
      setNotAfter("");
      await loadSheets(selectedCourse.id);
    }
  }

  // ============================================================
  // DELETE SHEET
  // ============================================================
  async function deleteSheet(sheetId: number) {
    if (!window.confirm("Delete this signup sheet?")) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/sheets/${sheetId}`,
      { method: "DELETE", credentials: "include" }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    // Reset if successful
    if (res.ok && selectedCourse) {
      setSelectedSheet(null);
      setSlots([]);
      loadSheets(selectedCourse.id);
    }
  }

  // ============================================================
  // CREATE NEW SLOT
  // ============================================================
  async function createSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSheet) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/sheets/${selectedSheet.id}/slots`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startTime: slotStart,
          endTime: slotEnd,
          maxMembers: slotMax,
        }),
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    // Reset slot form if successful
    if (res.ok) {
      setSlotStart("");
      setSlotEnd("");
      setSlotMax(1);
      loadSlots(selectedSheet.id);
    }
  }

  // ============================================================
  // SAVE EDITED SLOT
  // ============================================================
  async function saveSlotEdit() {
    if (!editSlot || !selectedSheet) return;

    // PUT update
    const res = await fetch(
      `http://localhost:8080/api/secure/slots/${editSlot.id}`,
      {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editSlot),
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) {
      setEditSlot(null); // close modal
      loadSlots(selectedSheet.id);
    }
  }

  // ============================================================
  // DELETE SLOT
  // ============================================================
  async function deleteSlot(slotId: number) {
    if (!window.confirm("Delete this slot?")) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/slots/${slotId}`,
      { method: "DELETE", credentials: "include" }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok && selectedSheet) loadSlots(selectedSheet.id);
  }

  // Convert "2025-01-01T10:30:00Z" → "2025-01-01T10:30"
  function toLocalDatetime(dt: string) {
    return dt ? dt.slice(0, 16) : "";
  }

  // ============================================================
  // UI RENDER
  // ============================================================
  return (
    <>
      <RoleNavBar />

      <div className="container mt-4">
        <h2>Signup Sheets & Slots</h2>

        {message && <div className="alert alert-info">{message}</div>}

        {/* ---------------------------------------------------------
           COURSE LIST
        --------------------------------------------------------- */}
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
                      setSelectedSheet(null);
                      setSlots([]);
                      loadSheets(c.id);
                    }}
                  >
                    Manage Sheets
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ---------------------------------------------------------
           SHEETS FOR SELECTED COURSE
        --------------------------------------------------------- */}
        {selectedCourse && (
          <>
            <h3 className="mt-4">
              Sheets for {selectedCourse.courseName} ({selectedCourse.section})
            </h3>

            {/* Create Sheet Form */}
            <div className="card p-3 mt-3">
              <h5>Create New Sheet</h5>

              <form onSubmit={createSheet}>
                <div className="row mt-2">
                  {/* Assignment name */}
                  <div className="col">
                    <input
                      className="form-control"
                      placeholder="Assignment Name"
                      value={assignmentName}
                      onChange={(e) => setAssignmentName(e.target.value)}
                      required
                    />
                  </div>

                  {/* notBefore datetime */}
                  <div className="col">
                    <input
                      type="datetime-local"
                      className="form-control"
                      value={notBefore}
                      onChange={(e) => setNotBefore(e.target.value)}
                    />
                  </div>

                  {/* notAfter datetime */}
                  <div className="col">
                    <input
                      type="datetime-local"
                      className="form-control"
                      value={notAfter}
                      onChange={(e) => setNotAfter(e.target.value)}
                    />
                  </div>
                </div>

                <button className="btn btn-success mt-3">
                  Create Sheet
                </button>
              </form>
            </div>

            {/* List of Sheets */}
            <table className="table table-bordered mt-3">
              <thead>
                <tr>
                  <th>Assignment</th>
                  <th>Opens</th>
                  <th>Closes</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {sheets.map((s) => (
                  <tr key={s.id}>
                    <td>{s.assignmentName}</td>
                    <td>{s.notBefore ?? "-"}</td>
                    <td>{s.notAfter ?? "-"}</td>

                    <td>
                      {/* Load slots for selected sheet */}
                      <button
                        className="btn btn-outline-primary btn-sm me-2"
                        onClick={() => {
                          setSelectedSheet(s);
                          loadSlots(s.id);
                        }}
                      >
                        Slots
                      </button>

                      {/* Delete sheet */}
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => deleteSheet(s.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {/* ---------------------------------------------------------
           SLOTS FOR SELECTED SHEET
        --------------------------------------------------------- */}
        {selectedSheet && (
          <>
            <h3 className="mt-5">
              Slots for: {selectedSheet.assignmentName}
            </h3>

            {/* Add new slot */}
            <div className="card p-3 mt-3">
              <h5>Create Slot</h5>

              <form onSubmit={createSlot}>
                <div className="row mt-2">
                  {/* Start time */}
                  <div className="col">
                    <label>Start</label>
                    <input
                      type="datetime-local"
                      className="form-control"
                      value={slotStart}
                      onChange={(e) => setSlotStart(e.target.value)}
                      required
                    />
                  </div>

                  {/* End time */}
                  <div className="col">
                    <label>End</label>
                    <input
                      type="datetime-local"
                      className="form-control"
                      value={slotEnd}
                      onChange={(e) => setSlotEnd(e.target.value)}
                      required
                    />
                  </div>

                  {/* Max members */}
                  <div className="col">
                    <label>Max Members</label>
                    <input
                      type="number"
                      className="form-control"
                      min={1}
                      value={slotMax}
                      onChange={(e) => setSlotMax(Number(e.target.value))}
                    />
                  </div>
                </div>

                <button className="btn btn-success mt-3">
                  Add Slot
                </button>
              </form>
            </div>

            {/* Slot List */}
            <table className="table table-bordered mt-3">
              <thead>
                <tr>
                  <th>Start</th>
                  <th>End</th>
                  <th>Max</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {slots.map((sl) => (
                  <tr key={sl.id}>
                    <td>{sl.startTime}</td>
                    <td>{sl.endTime}</td>
                    <td>{sl.maxMembers}</td>

                    <td>
                      {/* Edit slot */}
                      <button
                        className="btn btn-outline-primary btn-sm me-2"
                        onClick={() => setEditSlot(sl)}
                      >
                        Edit
                      </button>

                      {/* Delete slot */}
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => deleteSlot(sl.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Edit Slot Modal */}
            {editSlot && (
              <div className="card p-3 mt-4 border border-primary">
                <h5>Edit Slot</h5>

                <div className="row mt-2">
                  {/* Edit start */}
                  <div className="col">
                    <label>Start</label>
                    <input
                      type="datetime-local"
                      className="form-control"
                      value={toLocalDatetime(editSlot.startTime)}
                      onChange={(e) =>
                        setEditSlot({ ...editSlot, startTime: e.target.value })
                      }
                    />
                  </div>

                  {/* Edit end */}
                  <div className="col">
                    <label>End</label>
                    <input
                      type="datetime-local"
                      className="form-control"
                      value={toLocalDatetime(editSlot.endTime)}
                      onChange={(e) =>
                        setEditSlot({ ...editSlot, endTime: e.target.value })
                      }
                    />
                  </div>

                  {/* Edit max members */}
                  <div className="col">
                    <label>Max Members</label>
                    <input
                      type="number"
                      className="form-control"
                      min={1}
                      value={editSlot.maxMembers}
                      onChange={(e) =>
                        setEditSlot({
                          ...editSlot,
                          maxMembers: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <button
                    className="btn btn-success me-2"
                    onClick={saveSlotEdit}
                  >
                    Save
                  </button>

                  <button
                    className="btn btn-secondary"
                    onClick={() => setEditSlot(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
