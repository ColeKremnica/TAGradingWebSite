import { Link, useLocation } from "react-router-dom";

export default function TaNavbar() {
  // Used to detect the current page so we can highlight the active link
  const location = useLocation();

  // Returns a CSS class depending on whether the link is active
  function active(path: string) {
    return location.pathname.startsWith(path)
      ? "nav-link active fw-bold"
      : "nav-link";
  }

  // Logs the TA out by clearing cookie + sessionStorage
  async function handleLogout() {
    await fetch("http://localhost:8080/api/auth/logout", {
      method: "POST",
      credentials: "include"
    });

    sessionStorage.clear();
    window.location.href = "/";
  }

  return (
    <>
      {/* ========================== */}
      {/* MAIN NAVBAR (blue bar)     */}
      {/* ========================== */}
      <nav
        className="navbar navbar-expand-lg navbar-dark bg-primary fixed-top"
        style={{ zIndex: 2000 }}
      >
        <div className="container-fluid">

          {/* Left side — brand link */}
          <Link className="navbar-brand d-flex align-items-center gap-2" to="/grading">
            <i className="bi bi-pencil-square"></i>
            TA Panel
          </Link>

          {/* Right side — logout button */}
          <li className="nav-item ms-auto">
            <button
              className="btn btn-outline-light btn-sm"
              onClick={handleLogout}
            >
              <i className="bi bi-box-arrow-right me-1"></i>
              Logout
            </button>
          </li>

          {/* Hamburger button for mobile view */}
          <button
            className="navbar-toggler"
            type="button"
            data-bs-toggle="collapse"
            data-bs-target="#taNavbar"
          >
            <span className="navbar-toggler-icon"></span>
          </button>

          {/* Collapsible menu */}
          <div className="collapse navbar-collapse" id="taNavbar">
            <ul className="navbar-nav me-auto mb-2 mb-lg-0">

              {/* Grading page */}
              <li className="nav-item">
                <Link className={active("/grading")} to="/grading">
                  <i className="bi bi-pencil-square me-1"></i>
                  Grading
                </Link>
              </li>

              {/* Courses management */}
              <li className="nav-item">
                <Link className={active("/courses")} to="/courses">
                  <i className="bi bi-book-half me-1"></i>
                  Courses
                </Link>
              </li>

              {/* Signup sheet creation & slot management */}
              <li className="nav-item">
                <Link className={active("/signup")} to="/signup">
                  <i className="bi bi-card-checklist me-1"></i>
                  Signup Sheets
                </Link>
              </li>

            </ul>
          </div>
        </div>
      </nav>

      {/* ========================== */}
      {/* QUICK ACCESS RIBBON (below navbar) */}
      {/* ========================== */}
      <div
        className="bg-light border-bottom py-2 fixed-top"
        style={{ marginTop: "56px", zIndex: 1999 }}
      >
        <div className="container-fluid d-flex gap-3 flex-wrap">

          {/* Quick link: Grading */}
          <Link
            to="/grading"
            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
          >
            <i className="bi bi-pencil-square"></i>
            Grading
          </Link>

          {/* Quick link: Courses */}
          <Link
            to="/courses"
            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
          >
            <i className="bi bi-book-half"></i>
            Courses
          </Link>

          {/* Quick link: Signup sheets */}
          <Link
            to="/signup"
            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
          >
            <i className="bi bi-card-checklist"></i>
            Signup Sheets & Slots
          </Link>

        </div>
      </div>
    </>
  );
}
