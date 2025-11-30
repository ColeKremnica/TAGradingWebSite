import { useEffect, useState } from "react";
import { useNavigate, Outlet } from "react-router-dom";

export default function RequireAdmin() {
  // While backend role-check is running
  const [loading, setLoading] = useState(true);

  // Whether the user is allowed to view this route
  const [allowed, setAllowed] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    async function checkRole() {
      try {
        // Ask backend who the user is (token-based authentication)
        const res = await fetch("http://localhost:8080/api/auth/me", {
          method: "GET",
          credentials: "include", // Send JWT cookie
        });

        // Not authenticated → redirect to login
        if (!res.ok) {
          navigate("/login");
          return;
        }

        const data = await res.json();

        // Authenticated but not an admin → redirect away
        if (data.role !== "admin") {
          navigate("/courses"); // fallback page for non-admins
          return;
        }

        // Admin verified
        setAllowed(true);
      } catch (err) {
        // Any server/network error → force login
        navigate("/login");
      } finally {
        // Always stop loading state afterwards
        setLoading(false);
      }
    }

    checkRole(); // run on mount
  }, [navigate]);

  // Shown while waiting for backend to verify the user's role
  if (loading) return <p>Loading...</p>;

  // If not allowed, don't render protected content (redirect already happened)
  if (!allowed) return null;

  // Authorized → render the protected route
  return <Outlet />;
}
