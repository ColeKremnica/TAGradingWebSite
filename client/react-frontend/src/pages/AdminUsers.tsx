import { useEffect, useState } from "react";
import AdminNavBar from "../components/AdminNavBar"; 

export default function AdminUsers() {
  const [users, setUsers] = useState<any[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  // create users 
  const [newUsername, setNewUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newFirst, setNewFirst] = useState("");
  const [newLast, setNewLast] = useState("");
  const [newRole, setNewRole] = useState("student");

  const loadUsers = async () => {
  try {
    const res = await fetch("http://localhost:8080/api/secure/admin/users", {
      credentials: "include",
    });

    if (!res.ok) throw new Error("Failed to load users");
    const data = await res.json();
    setUsers(data);
  } catch {
    setMessage("Failed to load users");
  } finally {
    setLoading(false);
  }
};


    useEffect(() => {
    loadUsers();
    }, []);

  async function promote(id: number) {
    const res = await fetch(`http://localhost:8080/api/admin/promote/${id}`, {
      method: "POST",
      credentials: "include",
    });

    const data = await res.json();
    setMessage(data.message);

    if (res.ok) {
      setUsers((old) => old.map((u) => (u.id === id ? { ...u, role: "ta" } : u)));
      await loadUsers();  // refresh
    }
  }

  async function demote(id: number) {
    const res = await fetch(`http://localhost:8080/api/admin/demote/${id}`, {
      method: "POST",
      credentials: "include",
    });

    const data = await res.json();
    setMessage(data.message);

    if (res.ok) {
      setUsers((old) => old.map((u) => (u.id === id ? { ...u, role: "student" } : u)));
      await loadUsers();  // refresh
    }
  }

  async function resetPassword(id: number) {
    const res = await fetch(`http://localhost:8080/api/admin/reset-password/${id}`, {
      method: "POST",
      credentials: "include",
    });

    const data = await res.json();
    setMessage(`Temporary password: ${data.tempPassword}`);
  }

  async function createUser() {
    const res = await fetch("http://localhost:8080/api/admin/create-user", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: newUsername,
        email: newEmail,
        firstName: newFirst,
        lastName: newLast,
        role: newRole
      })
    });

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) {
      setUsers((u) => [...u, data]);

      alert("Temporary password for user: " + data.tempPassword);

      // Clear fields
      setNewUsername("");
      setNewEmail("");
      setNewFirst("");
      setNewLast("");
      setNewRole("student");
    }
  }

  async function deleteUser(id: number) {
  if (!window.confirm("Delete this user?")) return;

  const res = await fetch(`http://localhost:8080/api/admin/delete-user/${id}`, {
    method: "DELETE",
    credentials: "include",
  });

  const data = await res.json();
  setMessage(data.message || data.error);

  if (res.ok) {
    setUsers((old) => old.filter((u) => u.id !== id));
  }
}

  if (loading) return <p>Loading users…</p>;

  return (
    <>
      <AdminNavBar />

        <div className="container mt-4">
      <h2>Manage Users</h2>

      {message && <div className="alert alert-info mt-3">{message}</div>}

      <div className="row mt-4">

        {/* LEFT SIDEBAR: Create User */}
        <div className="col-3">
          <div className="card p-3">
            <h5>Create User</h5>

            <input
              className="form-control mt-2"
              placeholder="Username"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
            />

            <input
              className="form-control"
              placeholder="Email (auto-generated)"
              value={`${newUsername}@gmail.com`}
              readOnly
            />

            <input
              className="form-control mt-2"
              placeholder="First Name"
              value={newFirst}
              onChange={(e) => setNewFirst(e.target.value)}
            />

            <input
              className="form-control mt-2"
              placeholder="Last Name"
              value={newLast}
              onChange={(e) => setNewLast(e.target.value)}
            />

            <select
              className="form-select mt-2"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
            >
              <option value="student">Student</option>
              <option value="ta">TA</option>
              <option value="admin">Admin</option>
            </select>

            <button className="btn btn-primary w-100 mt-3" onClick={createUser}>
              Create User
            </button>
          </div>
        </div>

        {/* RIGHT SIDE: Users Table */}
        <div className="col-9">
          <table className="table table-bordered">
            <thead>
              <tr>
                <th>ID</th>
                <th>Username</th>
                <th>Email</th>
                <th>Name</th>
                <th>Role</th>
                <th style={{ width: "300px" }}>Actions</th>
              </tr>
            </thead>

            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.id}</td>
                  <td>{u.username}</td>
                  <td>{u.email}</td>
                  <td>{u.firstName} {u.lastName}</td>
                  <td>{u.role}</td>
                  
                  <td>
                    {/* Promote → only if STUDENT */}
                    {u.role === "student" && (
                      <button
                        className="btn btn-success btn-sm me-2"
                        onClick={() => promote(u.id)}
                      >
                        Promote to TA
                      </button>
                    )}

                    {/* Demote → only if TA */}
                    {u.role === "ta" && (
                      <button
                        className="btn btn-warning btn-sm me-2"
                        onClick={() => demote(u.id)}
                      >
                        Demote to Student
                      </button>
                    )}

                    {/* Reset password → ALL USERS */}
                    <button
                      className="btn btn-secondary btn-sm me-2"
                      onClick={() => resetPassword(u.id)}
                    >
                      Reset Password
                    </button>

                    {/* Delete → any role EXCEPT ADMIN */}
                    {u.role !== "admin" && (
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => deleteUser(u.id)}
                      >
                        Delete
                      </button>
                    )}

                  
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </div>
    </div>
  </>
    
  );
}
