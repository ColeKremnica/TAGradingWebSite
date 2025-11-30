import { useEffect, useState } from "react";
import RoleNavBar from "../components/RoleNavBar"; 

// Course shape returned from backend
interface Course {
  id: number;
  termCode: string;
  courseName: string;
  section: string;
}

// Info about each course member
interface Member {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  role: string;
}

export default function CoursesPage() {
  // All courses
  const [courses, setCourses] = useState<Course[]>([]);

  // Currently selected course for editing/managing members
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  // Members of selected course
  const [members, setMembers] = useState<Member[]>([]);

  // UI state
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Form fields for creating / editing a course
  const [termCode, setTermCode] = useState("");
  const [courseName, setCourseName] = useState("");
  const [section, setSection] = useState("");

  // Input for adding a member
  const [newMemberEmail, setNewMemberEmail] = useState("");

  // ----------------------------------------------------
  // Load ALL COURSES (public endpoint)
  // ----------------------------------------------------
  const loadCourses = async () => {
    try {
      const res = await fetch("http://localhost:8080/api/open/courses");
      if (!res.ok) throw new Error("Failed to load courses");

      const data = await res.json();
      setCourses(data);
    } catch (err) {
      console.error(err);
      setMessage("Failed to load courses");
    } finally {
      setLoading(false);
    }
  };

  // Load courses when page first mounts
  useEffect(() => {
    loadCourses();
  }, []);

  // ----------------------------------------------------
  // Load MEMBERS for one course
  // ----------------------------------------------------
  const loadMembers = async (courseId: number) => {
    try {
      const res = await fetch(
        `http://localhost:8080/api/secure/courses/${courseId}/members`,
        { credentials: "include" }
      );

      if (!res.ok) throw new Error("Failed to load members");

      const data = await res.json();
      setMembers(data);
    } catch (err) {
      console.error(err);
    }
  };

  // ----------------------------------------------------
  // SELECT course → populate form + load members
  // ----------------------------------------------------
  const selectCourse = (course: Course) => {
    setSelectedCourse(course);
    setTermCode(course.termCode);
    setCourseName(course.courseName);
    setSection(course.section);
    loadMembers(course.id);
  };

  // ----------------------------------------------------
  // RESET course form & clear selection
  // ----------------------------------------------------
  const resetCourseForm = () => {
    setSelectedCourse(null);
    setTermCode("");
    setCourseName("");
    setSection("");
    setMembers([]);
  };

  // ----------------------------------------------------
  // CREATE COURSE (POST)
  // ----------------------------------------------------
  const createCourse = async (e: React.FormEvent) => {
    e.preventDefault();

    const res = await fetch("http://localhost:8080/api/secure/courses", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ termCode, courseName, section }),
    });

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) {
      resetCourseForm();
      await loadCourses();
    }
  };

  // ----------------------------------------------------
  // UPDATE COURSE (PUT)
  // ----------------------------------------------------
  const updateCourse = async () => {
    if (!selectedCourse) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/courses/${selectedCourse.id}`,
      {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ termCode, courseName, section }),
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) {
      await loadCourses();
    }
  };

  // ----------------------------------------------------
  // DELETE COURSE
  // ----------------------------------------------------
  const deleteCourse = async () => {
    if (!selectedCourse) return;
    if (!window.confirm("Delete course?")) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/courses/${selectedCourse.id}`,
      { method: "DELETE", credentials: "include" }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) {
      resetCourseForm();
      await loadCourses();
    }
  };

  // ----------------------------------------------------
  // ADD MEMBER BY EMAIL
  // ----------------------------------------------------
  const addMember = async () => {
    if (!selectedCourse || !newMemberEmail) return;

    try {
      const res = await fetch(
        `http://localhost:8080/api/secure/courses/${selectedCourse.id}/members`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: newMemberEmail }),
        }
      );

      const data = await res.json();
      setMessage(data.message || data.error);

      if (res.ok) {
        setNewMemberEmail(""); // clear input
        await loadMembers(selectedCourse.id);
      }
    } catch (error) {
      setMessage("An error occurred while adding the member.");
      console.error("Error adding member:", error);
    }
  };

  // ----------------------------------------------------
  // REMOVE MEMBER FROM COURSE
  // ----------------------------------------------------
  const removeMember = async (userId: number) => {
    if (!selectedCourse) return;
    if (!window.confirm("Remove this user from course?")) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/courses/${selectedCourse.id}/members/${userId}`,
      { method: "DELETE", credentials: "include" }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) {
      await loadMembers(selectedCourse.id);
      await loadCourses();
    }
  };

  // ----------------------------------------------------
  // BULK ADD MEMBERS VIA CSV FILE
  // ----------------------------------------------------
  const uploadCSV = async (csvText: string) => {
    if (!selectedCourse) return;

    const res = await fetch(
      `http://localhost:8080/api/secure/courses/${selectedCourse.id}/members/bulk`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      }
    );

    const data = await res.json();
    setMessage(data.message || data.error);

    if (res.ok) {
      await loadMembers(selectedCourse.id);
      await loadCourses();
    }
  };

  // If still loading courses
  if (loading) return <p>Loading courses…</p>;

  // ======================================================
  // UI STARTS HERE
  // ======================================================
  return (
    <>
      <RoleNavBar />

      <div className="container mt-4">
        <h2>Courses</h2>

        {/* Show backend message (success/error) */}
        {message && <div className="alert alert-info">{message}</div>}

        {/* ---------------------------------------------
            CREATE / EDIT COURSE FORM
        ----------------------------------------------*/}
        <div className="card p-3 mt-4">
          <h4>{selectedCourse ? "Edit Course" : "Create Course"}</h4>

          <form onSubmit={createCourse}>
            <div className="row mt-2">
              <div className="col">
                <input
                  className="form-control"
                  placeholder="Term Code"
                  value={termCode}
                  onChange={(e) => setTermCode(e.target.value)}
                  required
                />
              </div>

              <div className="col">
                <input
                  className="form-control"
                  placeholder="Course Name"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  required
                />
              </div>

              <div className="col">
                <input
                  className="form-control"
                  placeholder="Section"
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="mt-3">
              {!selectedCourse && (
                <button className="btn btn-success">Create Course</button>
              )}

              {selectedCourse && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary me-2"
                    onClick={updateCourse}
                  >
                    Save Changes
                  </button>

                  <button
                    type="button"
                    className="btn btn-danger me-2"
                    onClick={deleteCourse}
                  >
                    Delete
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={resetCourseForm}
                  >
                    ← Back
                  </button>
                </>
              )}
            </div>
          </form>
        </div>

        {/* ---------------------------------------------
            COURSE LIST TABLE
        ----------------------------------------------*/}
        <h4 className="mt-4">Existing Courses</h4>
        <table className="table table-striped mt-2">
          <thead>
            <tr>
              <th>Term</th>
              <th>Name</th>
              <th>Section</th>
              <th></th>
            </tr>
          </thead>

          <tbody>
            {courses.map((c) => (
              <tr key={c.id}>
                <td>{c.termCode}</td>
                <td>{c.courseName}</td>
                <td>{c.section}</td>
                <td>
                  <button
                    className="btn btn-outline-primary btn-sm"
                    onClick={() => selectCourse(c)}
                  >
                    Manage
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ---------------------------------------------
            MEMBERS FOR SELECTED COURSE
        ----------------------------------------------*/}
        {selectedCourse && (
          <div className="card mt-5 p-3">
            <h4>
              Members for {selectedCourse.courseName} (Section{" "}
              {selectedCourse.section})
            </h4>

            {/* Add member input */}
            <div className="input-group mt-3" style={{ maxWidth: "400px" }}>
              <input
                className="form-control"
                placeholder="Email"
                value={newMemberEmail}
                onChange={(e) => setNewMemberEmail(e.target.value)}
              />
              <button className="btn btn-success" onClick={addMember}>
                Add
              </button>
            </div>

            {/* Members table */}
            <table className="table table-bordered mt-3">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Name</th>
                  <th>Role</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td>{m.username}</td>
                    <td>{m.firstName} {m.lastName}</td>
                    <td>{m.role}</td>
                    <td>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => removeMember(m.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ---------------------------------------------
            BULK CSV UPLOAD
        ----------------------------------------------*/}
        {selectedCourse && (
          <div className="card p-3 mt-4" style={{ maxWidth: "500px" }}>
            <h5>Bulk Add Members (CSV)</h5>
            <p className="text-muted">
              Format: <code>lastName, firstName, username, password</code>
            </p>

            <input
              type="file"
              accept=".csv,text/csv"
              className="form-control"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;

                const reader = new FileReader();
                reader.onload = () => {
                  uploadCSV(reader.result as string);
                };
                reader.readAsText(file);
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}
