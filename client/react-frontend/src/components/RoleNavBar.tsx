import AdminNavBar from "./AdminNavBar";
import TaNavBar from "./TaNavBar";

export default function RoleNavBar() {
  const role = sessionStorage.getItem("role");   // <<< FIXED

  if (role === "admin") return <AdminNavBar />;
  if (role === "ta") return <TaNavBar />;

  return null;  // student has no navbar
}