import './App.css'

import { Routes, Route } from "react-router-dom";

import LoginPage from "./pages/LoginPage";
import FirstLoginPage from "./pages/FirstLoginPage";
import CoursesPage from "./pages/CoursesPage";
import SignupPage from "./pages/SignupPage";
import GradingPage from "./pages/GradingPage";
//import AdminDashboard from "./pages/AdminDashboard";
import AdminAudit from "./pages/AdminAudit";
import AdminUsers from "./pages/AdminUsers";
import RequireAdmin from "./components/RequireAdmin";
import RequireTAorAdmin from './components/RequireRole';
import GradingSelectPage from './pages/GradingSelectPage';
import StudentDashboard from './pages/StudentDashboard';
import RequireStudent from './components/RequireStudent';
import StudentCoursesPage from './pages/StudentCoursesPage';
import StudentGradesPage from './pages/StudentGradesPage';
import StudentSlotPage from './pages/StudentSlotsPage';
import StudentBrowsePage from './pages/StudentBrowsePage';


function App() {
  return (
    <div className="container mt-4">
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route path="/first-login" element={<FirstLoginPage />} />

        <Route element={<RequireStudent />}>
          <Route path="/student"element={<StudentDashboard />}/>
          <Route path="/student/grades"element={<StudentGradesPage />}/>
          <Route path="/student/courses"element={<StudentCoursesPage/>}/>
          <Route path="/student/slot/:slotId"element={<StudentSlotPage/>}/>
          <Route path="/student/browse"element={<StudentBrowsePage/>}/>
        </Route> 

        <Route element={<RequireTAorAdmin />}>
          <Route path="/courses" element={<CoursesPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/grading/:slotId" element={<GradingPage />} />
          <Route path="/grading/"element={<GradingSelectPage />} />
        </Route>


        {/* -------------------------- */}
        {/*  PROTECTED ADMIN ROUTES */}
        {/* -------------------------- */}
        <Route element={<RequireAdmin />}>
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
