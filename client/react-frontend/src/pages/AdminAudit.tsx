import { useEffect, useState } from "react";
import AdminNavBar from "../components/AdminNavBar"; 

export default function AdminAudit() {
  // State to store all audit log rows returned from backend
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    // Fetch audit log from backend when component loads
    fetch("http://localhost:8080/api/admin/audit", {
      credentials: "include", // sends the JWT cookie with the request
    })
      .then((res) => res.json()) // convert response to JSON
      .then((data) => setLogs(data)) // store in state
      .catch(() => console.error("Failed to load audit log"));
  }, []); 
  // Empty dependency array = run once on component mount

  return (
    <>
      {/* Admin navigation bar */}
      <AdminNavBar />

      <div className="container mt-4">
        <h2>Audit Log</h2>

        {/* Table to display audit log data */}
        <table className="table table-striped mt-3">
          <thead>
            <tr>
              <th>When</th>
              <th>User</th>
              <th>Type</th>
              <th>Description</th>
            </tr>
          </thead>

          <tbody>
            {/* Loop through logs and render each entry as a table row */}
            {logs.map((log: any) => (
              <tr key={log.id}>
                <td>{log.timestamp}</td>
                <td>{log.username}</td>
                <td>{log.type}</td>
                <td>{log.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
