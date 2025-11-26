import { useEffect, useState } from "react";
import { useNavigate, Outlet } from "react-router-dom";

export default function RequireAdmin() {
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    async function checkRole() {
      try {
        const res = await fetch("http://localhost:8080/api/auth/me", {
          method: "GET",
          credentials: "include",   // ⬅ needed for cookies
        });

        if (!res.ok) {
          navigate("/login");
          return;
        }

        const data = await res.json();

        if (data.role !== "admin") {
          navigate("/courses");
          return;
        }

        setAllowed(true);
      } catch (err) {
        navigate("/login");
      } finally {
        setLoading(false);
      }
    }

    checkRole();
  }, [navigate]);

  if (loading) return <p>Loading...</p>;
  if (!allowed) return null;

  return <Outlet />;  //  Correct for protected routes in v6
}
