import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function FirstLoginPage() {
  // Field for new password user will set
  const [password, setPassword] = useState("");

  // Error message if something goes wrong
  const [error, setError] = useState("");

  // Router navigation hook
  const navigate = useNavigate();

  // Stored during login when mustChangePassword === 1
  const userID = sessionStorage.getItem("firstLoginUserID");

  // ----------------------------------------------------
  // Handle first-login password creation
  // ----------------------------------------------------
  async function handleReset(e: React.FormEvent) {
    e.preventDefault();

    // If user ID did not get stored, cannot continue
    if (!userID) {
      setError("Missing user ID. Please log in again.");
      return;
    }

    try {
      // Send new password + userId to backend
      const res = await fetch("http://localhost:8080/api/auth/first-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",   // cookie not really needed for this route
        body: JSON.stringify({ userID, password }),
      });

      const data = await res.json();

      // Show error returned by backend
      if (!res.ok) {
        setError(data.error || "Failed to reset password");
        return;
      }

      // Remove temporary stored ID (cleanup)
      sessionStorage.removeItem("firstLoginUserID");

      // Redirect back to login page afterwards
      navigate("/login");

    } catch (err) {
      // Backend unreachable
      setError("Server unreachable");
    }
  }

  // ----------------------------------------------------
  // UI
  // ----------------------------------------------------
  return (
    <div className="container mt-5" style={{ maxWidth: "400px" }}>
      <h2 className="text-center mb-4">Set New Password</h2>

      {/* Error messages (if any) */}
      {error && <div className="alert alert-danger">{error}</div>}

      {/* First login password form */}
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
