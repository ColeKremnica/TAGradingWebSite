import { useEffect, useState } from "react";

export default function AdminUsers() {
  const [users, setUsers] = useState<any[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadUsers() {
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
    }

    loadUsers();
  }, []);

  async function promote(id: number) {
    const res = await fetch(`http://localhost:8080/api/admin/promote/${id}`, {
      method: "POST",
      credentials: "include",
    });
    const data = await res.json();
    setMessage(data.message);

    setUsers((old) =>
      old.map((u) => (u.id === id ? { ...u, role: "ta" } : u))
    );
  }

  async function demote(id: number) {
    const res = await fetch(`http://localhost:8080/api/admin/demote/${id}`, {
      method: "POST",
      credentials: "include",
    });
    const data = await res.json();
    setMessage(data.message);

    setUsers((old) =>
      old.map((u) => (u.id === id ? { ...u, role: "student" } : u))
    );
  }

  async function resetPassword(id: number) {
    const res = await fetch(
      `http://localhost:8080/api/admin/reset-password/${id}`,
      {
        method: "POST",
        credentials: "include",
      }
    );

    const data = await res.json();
    setMessage(`Temporary password: ${data.tempPassword}`);
  }

  if (loading) return <p>Loading users…</p>;

  return (
    <div className="container mt-4">
      <h2>Manage Users</h2>

      {message && <div className="alert alert-info mt-3">{message}</div>}

      <table className="table table-bordered mt-3">
        <thead>
          <tr>
            <th>ID</th>
            <th>Username</th>
            <th>Role</th>
            <th style={{ width: "300px" }}>Actions</th>
          </tr>
        </thead>

        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.id}</td>
              <td>{u.username}</td>
              <td>{u.role}</td>
              <td>
                <button
                  className="btn btn-success btn-sm me-2"
                  onClick={() => promote(u.id)}
                >
                  Promote to TA
                </button>

                <button
                  className="btn btn-warning btn-sm me-2"
                  onClick={() => demote(u.id)}
                >
                  Demote to Student
                </button>

                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => resetPassword(u.id)}
                >
                  Reset Password
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
