import { Link, useLocation } from "react-router-dom";

export default function AdminNavbar() {
  // Detect the current URL so we can highlight active links
  const location = useLocation();

  // Returns appropriate CSS class for active navigation item
  function active(path: string) {
    return location.pathname.startsWith(path)
      ? "nav-link active fw-bold"
      : "nav-link";
  }

  // Logout handler: tells backend to remove JWT cookie,
  // then clears sessionStorage and returns to home/login.
  async function handleLogout() {
    await fetch("http://localhost:8080/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });

    sessionStorage.clear();
    window.location.href = "/";
  }

  return (
    <>
      {/* ==========================================================
          MAIN ADMIN NAVBAR (dark bar at the top)
         ========================================================== */}
      <nav
        className="navbar navbar-expand-lg navbar-dark bg-dark fixed-top"
        style={{ zIndex: 2000 }}
      >
        <div className="container-fluid">

          {/* Brand link always takes admin to the Users page */}
          <Link
            className="navbar-brand d-flex align-items-center gap-2"
            to="/admin/users"
          >
            <i className="bi bi-speedometer2"></i>
            Admin Dashboard
          </Link>

          {/* Logout button (floats to the right) */}
          <li className="nav-item ms-auto">
            <button
              className="btn btn-outline-light btn-sm"
              onClick={handleLogout}
            >
              <i className="bi bi-box-arrow-right me-1"></i>
              Logout
            </button>
          </li>

          {/* Hamburger for mobile menu */}
          <button
            className="navbar-toggler"
            type="button"
            data-bs-toggle="collapse"
            data-bs-target="#adminNavbar"
          >
            <span className="navbar-toggler-icon"></span>
          </button>

          {/* Collapsible admin menu */}
          <div className="collapse navbar-collapse" id="adminNavbar">
            <ul className="navbar-nav me-auto mb-2 mb-lg-0">

              {/* Admin-only: Manage Users */}
              <li className="nav-item">
                <Link className={active("/admin/users")} to="/admin/users">
                  <i className="bi bi-people-fill me-1"></i>
                  Manage Users
                </Link>
              </li>

              {/* Admin-only: Audit log */}
              <li className="nav-item">
                <Link className={active("/admin/audit")} to="/admin/audit">
                  <i className="bi bi-journal-text me-1"></i>
                  Audit Log
                </Link>
              </li>

              {/* Shared between Admin & TAs */}
              <li className="nav-item">
                <Link className={active("/courses")} to="/courses">
                  <i className="bi bi-book-half me-1"></i>
                  Courses
                </Link>
              </li>

              <li className="nav-item">
                <Link className={active("/signup")} to="/signup">
                  <i className="bi bi-card-checklist me-1"></i>
                  Signup Sheets
                </Link>
              </li>

              <li className="nav-item">
                <Link className={active("/grading")} to="/grading">
                  <i className="bi bi-pencil-square me-1"></i>
                  Grading
                </Link>
              </li>

            </ul>
          </div>
        </div>
      </nav>

      {/* ==========================================================
          QUICK ACTION RIBBON (white bar under navbar)
         ========================================================== */}
      <div
        className="bg-light border-bottom py-2 fixed-top"
        style={{ marginTop: "56px", zIndex: 1999 }}
      >
        <div className="container-fluid d-flex gap-3 flex-wrap">

          {/* Quick link: Manage users */}
          <Link
            to="/admin/users"
            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
          >
            <i className="bi bi-people-fill"></i>
            Manage Users
          </Link>

          {/* Quick link: Audit logs */}
          <Link
            to="/admin/audit"
            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
          >
            <i className="bi bi-journal-text"></i>
            Audit Log
          </Link>

          {/* Quick link: Courses */}
          <Link
            to="/courses"
            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
          >
            <i className="bi bi-book-half"></i>
            Manage Courses
          </Link>

          {/* Quick link: Signup sheets */}
          <Link
            to="/signup"
            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
          >
            <i className="bi bi-card-checklist"></i>
            Signup Sheets & Slots
          </Link>

          {/* Quick link: Grading */}
          <Link
            to="/grading"
            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
          >
            <i className="bi bi-pencil-square"></i>
            Grading
          </Link>

        </div>
      </div>
    </>
  );
}
