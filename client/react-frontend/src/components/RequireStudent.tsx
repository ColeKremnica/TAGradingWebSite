import { Navigate, Outlet } from "react-router-dom";

export default function RequireStudent() {
  // Read role from sessionStorage.
  // This is set after a successful login.
  const role = sessionStorage.getItem("role");

  // ----------------------------------------------------
  // CASE 1 — Not logged in at all
  // ----------------------------------------------------
  // If no role is stored, the user has not authenticated.
  // Redirect them to the login page.
  if (!role) {
    return <Navigate to="/login" replace />;
  }

  // ----------------------------------------------------
  // CASE 2 — Logged in but NOT a student
  // ----------------------------------------------------
  // A TA or Admin shouldn't access student-only routes.
  // Show an access-denied message.
  if (role !== "student") {
    return (
      <div className="container mt-4">
        <h3 className="text-danger">Access Denied</h3>
        <p>You must be logged in as a student to view this page.</p>
      </div>
    );
  }

  // ----------------------------------------------------
  // CASE 3 — Student verified
  // ----------------------------------------------------
  // Allow the routed page to render using <Outlet>.
  return <Outlet />;
}
