import { Link } from "react-router-dom";
import AdminNavbar from "../components/AdminNavBar"; 

export default function AdminDashboard() {
  return (
        <>
      <AdminNavbar />
    <div className="container mt-4">
      <h1>Admin Dashboard</h1>



        {/* USER MANAGEMENT */}
        <Link to="/admin/users" className="list-group-item list-group-item-action">
          Manage Users (Promote / Demote / Reset Password)
        </Link>

        {/* AUDIT LOG */}
        <Link to="/admin/audit" className="list-group-item list-group-item-action">
          View Audit Log
        </Link>

        {/* COURSES (TA/ADMIN) */}
        <Link to="/courses" className="list-group-item list-group-item-action">
          Manage Courses
        </Link>

        {/* SIGNUP SHEETS & SLOTS */}
        <Link to="/signup" className="list-group-item list-group-item-action">
          Manage Signup Sheets & Slots
        </Link>

        {/* GRADING MODE — this page requires starting from a slotId */}
        <Link to="/grading" className="list-group-item list-group-item-action">
          Start Grading (Choose Slot)
        </Link>

      </div>

    </>
  );
}