import { useEffect, useState } from "react";

export default function StudentGradesPage() {
  const [grades, setGrades] = useState<any[]>([]);
  const [message, setMessage] = useState("");

  async function loadGrades() {
    const res = await fetch("http://localhost:8080/api/secure/student/grades", {
      credentials: "include"
    });

    const data = await res.json();

    if (res.ok) setGrades(data);
    else setMessage(data.error);
  }

  useEffect(() => {
    loadGrades();
  }, []);

  return (
    <div className="container mt-4">
      <h2>All Grades</h2>

      {message && <div className="alert alert-info">{message}</div>}

      <table className="table table-striped mt-3">
        <thead>
          <tr>
            <th>Course</th>
            <th>Assignment</th>
            <th>Slot</th>
            <th>Final Grade</th>
            <th>Comment</th>
          </tr>
        </thead>

        <tbody>
          {grades.map((g) => {
            const finalGrade =
              (g.mark ?? 0) + (g.bonus ?? 0) - (g.penalty ?? 0);

            return (
              <tr key={g.signupId}>
                <td>{g.courseName}</td>
                <td>{g.assignmentName}</td>
                <td>{g.startTime}</td>
                <td>{isNaN(finalGrade) ? "-" : finalGrade}</td>
                <td>{g.comment ?? "-"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
