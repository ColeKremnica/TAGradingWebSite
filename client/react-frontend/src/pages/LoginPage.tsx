import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const navigate = useNavigate();

  async function handleLogin(e: React.FormEvent) {
  e.preventDefault();
  setError("");

  try {
    const res = await fetch("http://localhost:8080/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password }),
    });

    const data = await res.json();

    if (!res.ok) {
      setError(data.error || "Login failed");
      return;
    }

    // FIRST LOGIN
    if (data.mustChangePassword) {
      sessionStorage.setItem("firstLoginUserID", data.userID);
      navigate("/first-login");
      return;
    }

    // ALWAYS GET REAL ROLE FROM BACKEND COOKIE
    const meRes = await fetch("http://localhost:8080/api/auth/me", {
      credentials: "include",
    });
    const me = await meRes.json();

    sessionStorage.setItem("role", me.role);

    // REDIRECT BY ROLE
    if (me.role === "admin") navigate("/admin/users");
    else if (me.role === "ta") navigate("/courses"); 
    else navigate("/student");

  } catch (err) {
    setError("Server unreachable");
  }
}


  return (
    <div className="container mt-5" style={{ maxWidth: "400px" }}>
      <h2 className="text-center mb-4">Login</h2>

      {error && <div className="alert alert-danger">{error}</div>}

      <form onSubmit={handleLogin}>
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

        <button className="btn btn-primary w-100" type="submit">
          Login
        </button>
      </form>
    </div>
  );
}
