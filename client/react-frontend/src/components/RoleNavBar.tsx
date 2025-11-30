import AdminNavBar from "./AdminNavBar";
import TaNavBar from "./TaNavBar";

export default function RoleNavBar() {
  // The user’s role is stored in sessionStorage after login.
  // This determines which navigation bar to show.
  const role = sessionStorage.getItem("role");

  // --------------------------
  // Render Navbar by Role
  // --------------------------

  // Administrators see the AdminNavBar
  if (role === "admin") return <AdminNavBar />;

  // TAs see the TA-specific navigation bar
  if (role === "ta") return <TaNavBar />;

  // Students do not get a navbar in your UI design
  return null;
}
