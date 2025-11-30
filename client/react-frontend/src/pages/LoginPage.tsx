import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function LoginPage() {
  // Track email + password input fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Stores login errors
  const [error, setError] = useState("");

  // Allows redirecting after login
  const navigate = useNavigate();

  // ---------------------------------------------------------
  // Handles the login form submission
  // ---------------------------------------------------------
  async function handleLogin(e: React.FormEvent) {
    e.preventDefault(); // Prevent page reload
    setError("");

    try {
      // Send login data to backend
      const res = await fetch("http://localhost:8080/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include", // send cookie
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      // Wrong login credentials
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }

      // -----------------------------------------------------
      // FIRST LOGIN → must change password
      // -----------------------------------------------------
      if (data.mustChangePassword) {
        // Store user ID temporarily for password reset page
        sessionStorage.setItem("firstLoginUserID", data.userID);
        navigate("/first-login");
        return;
      }

      // -----------------------------------------------------
      // Fetch user role from /auth/me (trusted source)
      // -----------------------------------------------------
      const meRes = await fetch("http://localhost:8080/api/auth/me", {
        credentials: "include",
      });

      const me = await meRes.json();

      // Store role in front-end session
      sessionStorage.setItem("role", me.role);

      // -----------------------------------------------------
      // Redirect based on role
      // -----------------------------------------------------
      if (me.role === "admin") navigate("/admin/users");
      else if (me.role === "ta") navigate("/courses");
      else navigate("/student");

    } catch (err) {
      // Backend unreachable
      setError("Server unreachable");
    }
  }

  // ---------------------------------------------------------
  // UI
  // ---------------------------------------------------------
  return (
    <div className="container mt-5" style={{ maxWidth: "400px" }}>
      <h2 className="text-center mb-4">Login</h2>

      {/* Show error message if login fails */}
      {error && <div className="alert alert-danger">{error}</div>}

      <form onSubmit={handleLogin}>
        {/* Email input */}
        <div className="mb-3">
          <label className="form-label">Email</label>
          <input
            type="email"
            className="form-control"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        {/* Password input */}
        <div className="mb-3">
          <label className="form-label">Password</label>
          <input
            type="password"
            className="form-control"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {/* Submit button */}
        <button className="btn btn-primary w-100" type="submit">
          Login
        </button>
      </form>
    </div>
  );
}
