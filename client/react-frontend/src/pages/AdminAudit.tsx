import { useEffect, useState } from "react";
import AdminNavBar from "../components/AdminNavBar"; 

export default function AdminAudit() {
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    fetch("http://localhost:8080/api/admin/audit", {
      credentials: "include", //  send JWT cookie
    })
      .then((res) => res.json())
      .then((data) => setLogs(data))
      .catch(() => console.error("Failed to load audit log"));
  }, []);

  return (
      <>
     <AdminNavBar />
    <div className="container mt-4">
         
      <h2>Audit Log</h2>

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
