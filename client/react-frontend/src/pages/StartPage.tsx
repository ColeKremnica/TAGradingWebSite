import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

interface SheetResult {
  sheetId: number;
  courseName: string;
  termCode: string;
  section: string;
  assignmentName: string;
}

export default function StartPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SheetResult[]>([]);
  const navigate = useNavigate();

  async function searchSheets() {
    const res = await fetch(
      `http://localhost:8080/api/open/search-sheets?q=${encodeURIComponent(query)}`,
    );

    const data = await res.json();
    setResults(data);
  }

  return (
    <div className="container mt-5" style={{ maxWidth: "700px" }}>
      {/* APP NAME */}
      <h1 className="text-center mb-3">Kremnica Signup Portal</h1>

      {/* ABOUT BLURB */}
      <p className="text-center text-muted mb-4">
        Select time slots for labs, demonstrations, and evaluation sessions.
        Search for your course to view available sign-up sheets.
      </p>

      {/* LOGIN BUTTON */}
      <div className="text-center mb-4">
        <Link to="/login" className="btn btn-primary btn-lg">Login</Link>
      </div>

      <hr />

      {/* SEARCH */}
      <h4>Search for Sign-Up Sheets</h4>
      <div className="input-group mb-3">
        <input
          type="text"
          className="form-control"
          placeholder="Enter course code (e.g. 3316, se 3316, etc.)"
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
              <tr key={r.sheetId}>
                <td>
                  {r.courseName} — {r.termCode} ({r.section})
                </td>
                <td>{r.assignmentName}</td>

                <td>
                  <button
                    className="btn btn-secondary btn-sm"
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

      {results.length === 0 && query.trim() !== "" && (
        <p className="text-muted mt-3">No matching courses found.</p>
      )}
    </div>
  );
}
