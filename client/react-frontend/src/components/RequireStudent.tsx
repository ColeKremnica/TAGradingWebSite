import { Navigate, Outlet } from "react-router-dom";

export default function RequireStudent() {
  const role = sessionStorage.getItem("role");

  // Not logged in → send to login
  if (!role) {
    return <Navigate to="/login" replace />;
  }

  // Logged in but NOT a student → block access
  if (role !== "student") {
    return (
      <div className="container mt-4">
        <h3 className="text-danger">Access Denied</h3>
        <p>You must be logged in as a student to view this page.</p>
      </div>
    );
  }

  // OK → allow page to render
  return <Outlet />;
}