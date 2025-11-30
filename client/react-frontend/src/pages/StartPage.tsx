import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

interface SheetResult {
  sheetId: number;
  courseName: string;
  termCode: string;
  section: string;
  assignmentName: string;
  notBefore?: string | null;
  notAfter?: string | null;
}

interface SlotInfo {
  id: number;
  startTime: string;
  endTime: string;
  maxMembers: number;
  used?: number;
}

export default function StartPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SheetResult[]>([]);
  const [expandedSheet, setExpandedSheet] = useState<number | null>(null);
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const navigate = useNavigate();

  // ----------------------------------------------
  // Search for sheets
  // ----------------------------------------------
  async function searchSheets() {
    const res = await fetch(
      `http://localhost:8080/api/open/search-sheets?q=${encodeURIComponent(query)}`
    );

    const data = await res.json();
    setResults(data);
    setExpandedSheet(null);
    setSlots([]);
  }

  // ----------------------------------------------
  // Load slots for a specific sheet
  // ----------------------------------------------
  async function loadSlots(sheetId: number) {
  const res = await fetch(
    `http://localhost:8080/api/open/sheets/${sheetId}/slots`
  );

  const data = await res.json();

  if (res.ok) {
    setExpandedSheet(sheetId);
    setSlots(data.slots);   // updated
  }
}

  return (
    <div className="container mt-5" style={{ maxWidth: "800px" }}>
      {/* APP NAME */}
      <h1 className="text-center mb-3">Kremnica Signup Portal</h1>

      {/* ABOUT */}
      <p className="text-center text-muted mb-4">
        View course sign-up sheets, timeslots, and availability.
        Login is required to reserve a spot.
      </p>

      {/* LOGIN BUTTON */}
      <div className="text-center mb-4">
        <Link to="/login" className="btn btn-primary btn-lg">
          Login
        </Link>
      </div>

      <hr />

      {/* SEARCH */}
      <h4>Search for Sign-Up Sheets</h4>
      <div className="input-group mb-3">
        <input
          type="text"
          className="form-control"
          placeholder="Enter course code (e.g., '3316' or 'SE 3316')"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="btn btn-outline-primary" onClick={searchSheets}>
          Search
        </button>
      </div>

      {/* RESULTS */}
      {results.length > 0 && (
        <table className="table table-striped mt-3">
          <thead>
            <tr>
              <th>Course</th>
              <th>Assignment</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <>
                <tr key={r.sheetId}>
                  <td>
                    {r.courseName} ({r.section}) — {r.termCode}
                  </td>
                  <td>{r.assignmentName}</td>
                  <td>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => loadSlots(r.sheetId)}
                    >
                      View Slots
                    </button>
                  </td>
                </tr>

                {/* Expanded Sheet Detail */}
                {expandedSheet === r.sheetId && (
                  <tr>
                    <td colSpan={3}>
                      <div className="p-3 border rounded bg-light">
                        <h5>Available Slots</h5>

                        

                        {slots.length === 0 && (
                          <p className="text-muted">No slots created.</p>
                        )}

                        {slots.length > 0 && (
                          <table className="table table-bordered mt-2">
                            <thead>
                              <tr>
                                <th>Start</th>
                                <th>End</th>
                                <th>Capacity</th>
                                <th></th>
                              </tr>
                            </thead>

                            <tbody>
                              {slots.map((sl) => (
                                <tr key={sl.id}>
                                  <td>{sl.startTime}</td>
                                  <td>{sl.endTime}</td>
                                  <td>{sl.used ?? 0}/{sl.maxMembers}</td>
                                  <td>
                                    <button
                                      className="btn btn-outline-primary btn-sm"
                                      onClick={() => navigate("/login")}
                                    >
                                      Login to Sign Up
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </>
            ))}
          </tbody>
        </table>
      )}

      {results.length === 0 && query.trim() !== "" && (
        <p className="text-muted mt-3">No matching courses found.</p>
      )}
    </div>
  );
}
