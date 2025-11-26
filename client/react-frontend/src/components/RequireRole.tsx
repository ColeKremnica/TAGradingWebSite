import { useEffect, useState } from "react";
import { useNavigate, Outlet } from "react-router-dom";

export default function RequireTAorAdmin() {
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    async function checkRole() {
      try {
        const res = await fetch("http://localhost:8080/api/auth/me", {
          credentials: "include",
        });

        if (!res.ok) {
          navigate("/login");
          return;
        }

        const data = await res.json();

        // Allow admin and TA
        if (data.role === "admin" || data.role === "ta") {
          setAllowed(true);
        } else {
          navigate("/courses"); // students → redirect
        }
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

  return <Outlet />;
}