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

// ========== COURSES ==========
document.getElementById("createCourseForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await fetch("/api/courses", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(data)
  });
  alert((await res.json()).message || "Done");
});

document.getElementById("loadCourses").addEventListener("click", async () => {
  const res = await fetch("/api/courses");
  const courses = await res.json();
  const list = document.getElementById("courseList");
  list.innerHTML = "";
  courses.forEach(c => {
    const li = document.createElement("li");
    li.innerHTML = `${sanitize(c.courseName)} (${c.termCode}-${c.section}) <button data-term="${c.termCode}" data-section="${c.section}">Delete</button>`;
    list.appendChild(li);
  });
  list.querySelectorAll("button").forEach(btn =>
    btn.addEventListener("click", async () => {
      await fetch("/api/courses", {
        method: "DELETE",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({ termCode: btn.dataset.term, section: btn.dataset.section })
      });
      btn.parentElement.remove();
    })
  );
});

// ========== MEMBERS ==========
document.getElementById("addMembersForm").addEventListener("submit", async e => {
  e.preventDefault();
  const form = Object.fromEntries(new FormData(e.target));
  form.members = JSON.parse(form.members);
  const res = await fetch("/api/courses/members", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(form)
  });
  alert(JSON.stringify(await res.json(), null, 2));
});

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


