// Basic XSS sanitization
function sanitize(str) {
  const temp = document.createElement("div");
  temp.textContent = str;
  return temp.innerHTML;
}

// Tab switching
document.querySelectorAll("nav button").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(tab => tab.classList.remove("active"));
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

//=====Courses======
// CREATE COURSE
document.getElementById("createCourseForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const formData = new FormData(e.target);
  const data = Object.fromEntries(formData.entries());

  // Convert strings to numbers
  data.termCode = Number(data.termCode);
  data.section = Number(data.section) || 1;

  // Debug log
  console.log("Sending to /api/courses:", data);

  try {
    const res = await fetch("/api/courses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const result = await res.json();
    console.log("Server response:", result);

    if (!res.ok) {
      alert(`Error ${res.status}: ${result.error}`);
    } else {
      alert("Course created successfully!");
    }
  } catch (err) {
    console.error("Fetch error:", err);
    alert("Failed to connect to backend");
  }
});

// Load courses with Delete 
document.getElementById("loadCourses").addEventListener("click", async () => {
  try {
    const res = await fetch("/api/courses");
    const courses = await res.json();

    console.log("Courses fetched:", courses);

    const list = document.getElementById("courseList");
    list.innerHTML = "";

    if (!Array.isArray(courses) || courses.length === 0) {
      const li = document.createElement("li");
      li.textContent = "No courses found.";
      list.appendChild(li);
      return;
    }

    courses.forEach(course => {
      const li = document.createElement("li");
      li.innerHTML = `
        📘 Term: ${course.termCode} | Section: ${course.section} | ${course.courseName}
        <button class="delete-btn" data-term="${course.termCode}" data-section="${course.section}">🗑️ Delete</button>
      `;
      list.appendChild(li);
    });

    // Add event listeners for delete buttons
    document.querySelectorAll(".delete-btn").forEach(button => {
      button.addEventListener("click", async e => {
        const termCode = e.target.dataset.term;
        const section = e.target.dataset.section;

        if (!confirm(`Are you sure you want to delete course ${termCode}-${section}?`)) return;

        try {
          const delRes = await fetch(`/api/courses?termCode=${termCode}&section=${section}`, {
            method: "DELETE"
          });

          const result = await delRes.json();
          alert(result.message || result.error);

          // Reload the course list
          document.getElementById("loadCourses").click();
        } catch (err) {
          console.error("Error deleting course:", err);
          alert("Failed to delete course. Check console for details.");
        }
      });
    });

  } catch (err) {
    console.error("Error loading courses:", err);
    alert("Failed to load courses. Check console for details.");
  }
});

// === Add Members ===
document.getElementById("addMembersForm").addEventListener("submit", async e => {
  e.preventDefault();

  const formData = new FormData(e.target);
  const form = Object.fromEntries(formData);

  // Construct members array based on individual fields
  form.members = [
    {
      memberID: form.memberID,
      firstName: form.firstName,
      lastName: form.lastName,
      role: form.role
    }
  ];

  // Remove these from the top-level form since they are now inside members
  delete form.memberID;
  delete form.firstName;
  delete form.lastName;
  delete form.role;

  const res = await fetch("/api/courses/members", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(form)
  });

  alert(JSON.stringify(await res.json(), null, 2));
});

// === Load Members ===
document.getElementById("loadMembers").addEventListener("click", async () => {
  const termCode = prompt("Term code?");
  const section = prompt("Section?", "1");
  const res = await fetch(`/api/courses/members?termCode=${termCode}&section=${section}`);
  const members = await res.json();

  const list = document.getElementById("memberList");
  list.innerHTML = "";
  members.forEach(m => {
    const li = document.createElement("li");
    li.textContent = `${sanitize(m.memberID)}: ${sanitize(m.firstName)} ${sanitize(m.lastName)} (${sanitize(m.role)})`;
    list.appendChild(li);
  });
});

// ========== SIGNUP SHEETS ==========
document.getElementById("createSheetForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await fetch("/api/signup-sheets", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(data)
  });
  alert((await res.json()).message || "Created");
});

document.getElementById("loadSheets").addEventListener("click", async () => {
  const termCode = prompt("Term code?");
  const res = await fetch(`/api/signup-sheets?termCode=${termCode}`);
  const sheets = await res.json();
  const list = document.getElementById("sheetList");
  list.innerHTML = "";
  sheets.forEach(s => {
    const li = document.createElement("li");
    li.innerHTML = `ID ${s.sheetID}: ${sanitize(s.assignmentName)} <button data-id="${s.sheetID}">Delete</button>`;
    list.appendChild(li);
  });
  list.querySelectorAll("button").forEach(btn =>
    btn.addEventListener("click", async () => {
      await fetch(`/api/signup-sheets/${btn.dataset.id}`, { method: "DELETE" });
      btn.parentElement.remove();
    })
  );
});

// ========== SLOTS ==========
document.getElementById("addSlotsForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await fetch("/api/slots", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(data)
  });
  alert((await res.json()).message || "Slots added");
});

// ========== SIGNUPS ==========
document.getElementById("signupForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await fetch("/api/signups", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(data)
  });
  alert((await res.json()).message || "Signed up");
});

// ========== GRADES ==========
document.getElementById("gradeForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await fetch("/api/grades", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(data)
  });
  alert((await res.json()).message || "Grade updated");
});

document.getElementById("loadGrades").addEventListener("click", async () => {
  const slotID = document.getElementById("gradeSlotID").value;
  const res = await fetch(`/api/grades/slot/${slotID}`);
  const data = await res.json();
  const list = document.getElementById("gradeList");
  list.innerHTML = "";
  (data.members || []).forEach(m => {
    const li = document.createElement("li");
    li.innerHTML = `${sanitize(m.memberID)} - ${sanitize(m.firstName)} ${sanitize(m.lastName)} : Grade ${m.grade || "N/A"}`;
    list.appendChild(li);
  });
});


