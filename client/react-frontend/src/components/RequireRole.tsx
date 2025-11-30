import { useEffect, useState } from "react";
import { useNavigate, Outlet } from "react-router-dom";

export default function RequireTAorAdmin() {
  // Track whether the role check is still running
  const [loading, setLoading] = useState(true);

  // Whether the user is allowed to access the route
  const [allowed, setAllowed] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    async function checkRole() {
      try {
        // Ask backend who the user is (role is trusted here)
        const res = await fetch("http://localhost:8080/api/auth/me", {
          credentials: "include", // send JWT cookie
        });

        // If not authenticated → go to login
        if (!res.ok) {
          navigate("/login");
          return;
        }

        const data = await res.json();

        // Only Admins and TAs are allowed to view this route
        if (data.role === "admin" || data.role === "ta") {
          setAllowed(true);
        } else {
          // Students attempting to access admin/TA routes → redirect
          navigate("/courses");
        }
      } catch (err) {
        // Network error or server unreachable → force login
        navigate("/login");
      } finally {
        // Always stop loading spinner after request resolves
        setLoading(false);
      }
    }

    // Run check on initial mount
    checkRole();
  }, [navigate]);

  // While waiting for backend role check
  if (loading) return <p>Loading...</p>;

  // If user not allowed, return nothing (redirect already happened)
  if (!allowed) return null;

  // Allowed → render the protected page
  return <Outlet />;
}
