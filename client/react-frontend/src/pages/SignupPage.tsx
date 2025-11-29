import { useEffect, useState } from "react";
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
  notBefore: string | null;
  notAfter: string | null;
}

interface Slot {
  id: number;
  startTime: string;
  endTime: string;
  maxMembers: number;
}

export default function SignupPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<Sheet | null>(null);

  const [slots, setSlots] = useState<Slot[]>([]);

  const [message, setMessage] = useState("");

  // inputs for sheet creation
  const [assignmentName, setAssignmentName] = useState("");
  const [notBefore, setNotBefore] = useState("");
  const [notAfter, setNotAfter] = useState("");

  // inputs for slot creation
  const [slotStart, setSlotStart] = useState("");
  const [slotEnd, setSlotEnd] = useState("");
  const [slotMax, setSlotMax] = useState(1);

  // input for editing a slot
  const [editSlot, setEditSlot] = useState<Slot | null>(null);

  // -------------------------
  // Load courses
  // -------------------------
  useEffect(() => {
    async function loadCourses() {
      const res = await fetch("http://localhost:8080/api/open/courses");
      const data = await res.json();
      setCourses(data);
    }
    loadCourses();
  }, []);

  // -------------------------
  // Load sheets for selected course
  // -------------------------
  async function loadSheets(courseId: number) {
    const res = await fetch(`http://localhost:8080/api/open/sheets/${courseId}`);
    const data = await res.json();
    setSheets(data);
  }

  // -------------------------
  // Load slots for selected sheet
  // -------------------------
  async function loadSlots(sheetId: number) {
    const res = await fetch(
      `http://localhost:8080/api/open/sheets/${sheetId}/slots`
    );
    const data = await res.json();
    setSlots(data);
  }

  // -------------------------
  // Create sheet
  // -------------------------
  async function createSheet(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;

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

    if (res.ok) {
      setAssignmentName("");
      setNotBefore("");
      setNotAfter("");
      loadSheets(selectedCourse.id);
    }
  }

  // -------------------------
  // Delete sheet
  // -------------------------
  async function deleteSheet(sheetId: number) {
    if (!window.confirm("Delete this signup sheet?")) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/sheets/${sheetId}`,
      {
        method: "DELETE",
        credentials: "include",
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok && selectedCourse) {
      setSelectedSheet(null);
      loadSheets(selectedCourse.id);
    }
  }

  // -------------------------
  // Create slot
  // -------------------------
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

    if (res.ok) {
      setSlotStart("");
      setSlotEnd("");
      setSlotMax(1);
      loadSlots(selectedSheet.id);
    }
  }

  // -------------------------
  // Save edited slot
  // -------------------------
  async function saveSlotEdit() {
    if (!editSlot) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/slots/${editSlot.id}`,
      {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startTime: editSlot.startTime,
          endTime: editSlot.endTime,
          maxMembers: editSlot.maxMembers,
        }),
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok && selectedSheet) {
      setEditSlot(null);
      loadSlots(selectedSheet.id);
    }
  }

  // -------------------------
  // Delete slot
  // -------------------------
  async function deleteSlot(slotId: number) {
    if (!window.confirm("Delete this slot?")) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/slots/${slotId}`,
      {
        method: "DELETE",
        credentials: "include",
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok && selectedSheet) loadSlots(selectedSheet.id);
  }

//date helper
  function toLocalDatetimeValue(dateString: string) {
  if (!dateString) return "";
  return dateString.slice(0, 16);
}

  return (
        <>
      <AdminNavbar />
    <div className="container mt-4">
      <h2>Signup Sheets & Slots</h2>

      {message && <div className="alert alert-info mt-2">{message}</div>}

      {/* ---------------------- */}
      {/* COURSE SELECTION */}
      {/* ---------------------- */}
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

      {/* ---------------------- */}
      {/* SHEET MANAGEMENT */}
      {/* ---------------------- */}
      {selectedCourse && (
        <div className="mt-5">
          <h3>
            Sheets for {selectedCourse.courseName} ({selectedCourse.section})
          </h3>

          {/* Create sheet */}
          <div className="card p-3 mt-3">
            <h5>Create Signup Sheet</h5>

            <form onSubmit={createSheet}>
              <div className="row mt-2">
                <div className="col">
                  <input
                    className="form-control"
                    placeholder="Assignment Name"
                    value={assignmentName}
                    onChange={(e) => setAssignmentName(e.target.value)}
                    required
                  />
                </div>

                <div className="col">
                  <input
                    className="form-control"
                    type="datetime-local"
                    value={notBefore}
                    onChange={(e) => setNotBefore(e.target.value)}
                    placeholder="Open time"
                  />
                </div>

                <div className="col">
                  <input
                    className="form-control"
                    type="datetime-local"
                    value={notAfter}
                    onChange={(e) => setNotAfter(e.target.value)}
                    placeholder="Close time"
                  />
                </div>
              </div>

              <button className="btn btn-success mt-3">Create Sheet</button>
            </form>
          </div>

          <table className="table table-bordered mt-4">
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
                  <td>{s.notBefore || "-"}</td>
                  <td>{s.notAfter || "-"}</td>
                  <td>
                    <button
                      className="btn btn-outline-primary btn-sm me-2"
                      onClick={() => {
                        setSelectedSheet(s);
                        loadSlots(s.id);
                      }}
                    >
                      Slots
                    </button>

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
        </div>
      )}

      {/* ---------------------- */}
      {/* SLOT MANAGEMENT */}
      {/* ---------------------- */}
      {selectedSheet && (
        <div className="mt-5">
          <h3>Slots for: {selectedSheet.assignmentName}</h3>

          {/* Create Slot */}
          <div className="card p-3 mt-3">
            <h5>Create Slot</h5>

            <form onSubmit={createSlot}>
              <div className="row mt-2">
                <div className="col">
                  <label>Start Time</label>
                  <input
                    className="form-control"
                    type="datetime-local"
                    value={slotStart}
                    onChange={(e) => setSlotStart(e.target.value)}
                    required
                  />
                </div>

                <div className="col">
                  <label>End Time</label>
                  <input
                    className="form-control"
                    type="datetime-local"
                    value={slotEnd}
                    onChange={(e) => setSlotEnd(e.target.value)}
                    required
                  />
                </div>

                <div className="col">
                  <label>Max Members</label>
                  <input
                    className="form-control"
                    type="number"
                    min={1}
                    value={slotMax}
                    onChange={(e) => setSlotMax(Number(e.target.value))}
                    required
                  />
                </div>
              </div>

              <button className="btn btn-success mt-3">Add Slot</button>
            </form>
          </div>

          {/* Slot List */}
          <table className="table table-bordered mt-4">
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
                    <button
                      className="btn btn-outline-primary btn-sm me-2"
                      onClick={() => setEditSlot(sl)}
                    >
                      Edit
                    </button>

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

          {/* -------------------------------- */}
          {/* EDIT SLOT MODAL */}
          {/* -------------------------------- */}
          {editSlot && (
            <div key={editSlot.id} className="card p-3 mt-4 border border-primary">
              <h5>Edit Slot</h5>

              <div className="row mt-2">
                <div className="col">
                  <label>Start</label>
                  <input
                    type="datetime-local"
                    className="form-control"
                    value={toLocalDatetimeValue(editSlot.startTime)}
                    onChange={(e) =>
                      setEditSlot({ ...editSlot, startTime: e.target.value })
                    }
                  />
                </div>

                <div className="col">
                  <label>End</label>
                  <input
                    type="datetime-local"
                    className="form-control"
                    value={toLocalDatetimeValue(editSlot.endTime)}
                    onChange={(e) =>
                      setEditSlot({ ...editSlot, endTime: e.target.value })
                    }
                  />
                </div>

                <div className="col">
                  <label>Max</label>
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
                <button className="btn btn-success me-2" onClick={() => saveSlotEdit()}>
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
        </div>
      )}
    </div>
    </>
  );
}