import { useEffect, useState } from "react";

interface GroupedCourse {
  courseName: string;
  assignments: {
    assignmentName: string;
    signedSlots: any[];
    availableSlots: any[];
  }[];
}

export default function StudentCoursesPage() {
  const [courses, setCourses] = useState<GroupedCourse[]>([]);
  const [message, setMessage] = useState("");

  async function loadCourses() {
    const res = await fetch("http://localhost:8080/api/secure/student/slots", {
      credentials: "include"
    });

    const data = await res.json();

    if (!res.ok) {
      setMessage(data.error);
      return;
    }

    // GROUP BY COURSE + ASSIGNMENT
    const map: any = {};

    data.mySlots.forEach((slot: any) => {
      if (!map[slot.courseName]) map[slot.courseName] = {};
      if (!map[slot.courseName][slot.assignmentName])
        map[slot.courseName][slot.assignmentName] = {
          signedSlots: [],
          availableSlots: []
        };

      map[slot.courseName][slot.assignmentName].signedSlots.push(slot);
    });

    data.availableSlots.forEach((slot: any) => {
      if (!map[slot.courseName]) map[slot.courseName] = {};
      if (!map[slot.courseName][slot.assignmentName])
        map[slot.courseName][slot.assignmentName] = {
          signedSlots: [],
          availableSlots: []
        };

      map[slot.courseName][slot.assignmentName].availableSlots.push(slot);
    });

    // Convert nested object → array structure
    const grouped: GroupedCourse[] = Object.keys(map).map(course => ({
      courseName: course,
      assignments: Object.keys(map[course]).map(a => ({
        assignmentName: a,
        signedSlots: map[course][a].signedSlots,
        availableSlots: map[course][a].availableSlots
      }))
    }));

    setCourses(grouped);
  }

  useEffect(() => {
    loadCourses();
  }, []);

  return (
    <div className="container mt-4">
      <h2>Your Courses</h2>

      {message && <div className="alert alert-info">{message}</div>}

      {courses.map((c) => (
        <div key={c.courseName} className="card mt-4 p-3">
          <h4>{c.courseName}</h4>

          {c.assignments.map((a) => (
            <div key={a.assignmentName} className="mt-3">
              <h5>{a.assignmentName}</h5>

              <p className="fw-bold">Your Slots</p>
              {a.signedSlots.length === 0 && <p className="text-muted">None</p>}

              <ul>
                {a.signedSlots.map((s) => (
                  <li key={s.slotId}>
                    {s.startTime} → {s.endTime} 
                    <a href={`/student/slot/${s.slotId}`} className="ms-2">
                      View
                    </a>
                  </li>
                ))}
              </ul>

              <p className="fw-bold mt-3">Available Slots</p>
              {a.availableSlots.length === 0 && (
                <p className="text-muted">None</p>
              )}

              <ul>
                {a.availableSlots.map((s) => (
                  <li key={s.slotId}>
                    {s.startTime} → {s.endTime}
                    <a href={`/student/slot/${s.slotId}`} className="ms-2">
                      View
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
