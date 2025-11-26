import { Link } from "react-router-dom";


export default function AdminDashboard() {
  return (
    <div className="container mt-4">
      <h1>Admin Dashboard</h1>

      <div className="list-group mt-3">
        <Link to="/admin/users" className="list-group-item list-group-item-action">
          Manage Users (Promote / Demote / Reset Password)
        </Link>

        <Link to="/admin/audit" className="list-group-item list-group-item-action">
          View Audit Log
        </Link>
      </div>
    </div>
  );
}