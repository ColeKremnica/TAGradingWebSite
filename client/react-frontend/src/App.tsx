import './App.css'

import { Routes, Route } from "react-router-dom";

import LoginPage from "./pages/LoginPage";
import FirstLoginPage from "./pages/FirstLoginPage";
import CoursesPage from "./pages/CoursesPage";
import SignupPage from "./pages/SignupPage";
import GradingPage from "./pages/GradingPage";
import AdminDashboard from "./pages/AdminDashboard";
import AdminAudit from "./pages/AdminAudit";
import AdminUsers from "./pages/AdminUsers";
import RequireAdmin from "./components/RequireAdmin";
import RequireTAorAdmin from './components/RequireRole';

function App() {
  return (
    <div className="container mt-4">
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route path="/first-login" element={<FirstLoginPage />} />

        <Route element={<RequireTAorAdmin />}>
          <Route path="/courses" element={<CoursesPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/grading/:slotId" element={<GradingPage />} />
        </Route>


        {/* -------------------------- */}
        {/*  PROTECTED ADMIN ROUTES */}
        {/* -------------------------- */}
        <Route element={<RequireAdmin />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/users" element={<AdminUsers />} />
          <Route path="/admin/audit" element={<AdminAudit />} />
        </Route>

        {/* Optional: 404 handler */}
        {/* <Route path="*" element={<NotFoundPage />} /> */}
      </Routes>
    </div>
  );
}

export default App;
