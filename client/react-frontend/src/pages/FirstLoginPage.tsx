import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function FirstLoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const navigate = useNavigate();
  const userID = sessionStorage.getItem("firstLoginUserID");

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();

    if (!userID) {
      setError("Missing user ID. Please log in again.");
      return;
    }

    try {
      const res = await fetch("http://localhost:8080/api/auth/first-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",            // not required here, but safe
        body: JSON.stringify({ userID, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to reset password");
        return;
      }

      // ✔ Cleanup temporary storage
      sessionStorage.removeItem("firstLoginUserID");

      // ✔ Redirect back to login
      navigate("/login");

    } catch (err) {
      setError("Server unreachable");
    }
  }

  return (
    <div className="container mt-5" style={{ maxWidth: "400px" }}>
      <h2 className="text-center mb-4">Set New Password</h2>

      {error && <div className="alert alert-danger">{error}</div>}

      <form onSubmit={handleReset}>
        <div className="mb-3">
          <label className="form-label">New Password</label>
          <input
            type="password"
            className="form-control"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button className="btn btn-success w-100" type="submit">
          Save Password
        </button>
      </form>
    </div>
  );
}
