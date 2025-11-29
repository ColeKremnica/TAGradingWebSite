import AdminNavBar from "./AdminNavBar";
import TaNavBar from "./TaNavBar";

// This assumes your user object is stored somewhere (context/localStorage)
export default function RoleNavBar() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const role = user.role; // "admin", "ta", "student"

  if (role === "admin") return <AdminNavBar />;
  if (role === "ta") return <TaNavBar />;
  console.log("ROLE:", role);

  return null; // no navbar for students
}