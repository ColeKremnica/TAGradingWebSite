
import './App.css'

import { Routes, Route } from "react-router-dom";

// Page components (we will create them next)
import LoginPage from "./pages/LoginPage";
import CoursesPage from "./pages/CoursesPage";
import SignupPage from "./pages/SignupPage";
import GradingPage from "./pages/GradingPage";
import AdminPage from "./pages/AdminPage";

function App() {
  return (
    <div className="container mt-4">
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route path="/courses" element={<CoursesPage />} />

        <Route path="/signup" element={<SignupPage />} />

        <Route path="/grading/:slotId" element={<GradingPage />} />

        <Route path="/admin" element={<AdminPage />} />
      </Routes>
    </div>
  );
}


export default App
