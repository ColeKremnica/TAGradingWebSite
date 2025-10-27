// ==========================
// Basic XSS sanitization
// ==========================
// Prevents malicious code injection when displaying text
function sanitize(str) {
  const temp = document.createElement("div");
  temp.textContent = str;
  return temp.innerHTML;
}

// ==========================
// Tab Switching
// ==========================
// Switch between sections when nav buttons are clicked
document.querySelectorAll("nav button").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(tab => tab.classList.remove("active"));
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

// ==========================
// COURSES
// ==========================

// --- Create a Course ---
document.getElementById("createCourseForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const formData = new FormData(e.target);
  const data = Object.fromEntries(formData.entries());
  data.termCode = Number(data.termCode);
  data.section = Number(data.section) || 1;

  try {
    const res = await fetch("/api/courses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const result = await res.json();
    if (!res.ok) {
      alert(`Error ${res.status}: ${result.error}`);
    } else {
      alert("Course created successfully!");
      e.target.reset();
      updateAllTermCodes(); // Refresh dropdowns
    }
  } catch (err) {
    console.error("Fetch error:", err);
    alert("Failed to connect to backend");
  }
});

// --- Load & Delete Courses ---
document.getElementById("loadCourses").addEventListener("click", async () => {
  try {
    const res = await fetch("/api/courses");
    const courses = await res.json();

    const list = document.getElementById("courseList");
    list.innerHTML = "";

    if (!Array.isArray(courses) || courses.length === 0) {
      list.innerHTML = "<li>No courses found.</li>";
      return;
    }

    // Display all courses with delete buttons
    courses.forEach(course => {
      const li = document.createElement("li");
      li.innerHTML = `
        📘 Term: ${course.termCode} | Section: ${course.section} | ${course.courseName}
        <button class="delete-btn" data-term="${course.termCode}" data-section="${course.section}">🗑️ Delete</button>
      `;
      list.appendChild(li);
    });

    // Handle delete clicks
    document.querySelectorAll(".delete-btn").forEach(button => {
      button.addEventListener("click", async e => {
        const termCode = e.target.dataset.term;
        const section = e.target.dataset.section;
        if (!confirm(`Delete course ${termCode}-${section}?`)) return;

        try {
          const delRes = await fetch(`/api/courses?termCode=${termCode}&section=${section}`, {
            method: "DELETE"
          });
          const result = await delRes.json();
          alert(result.message || result.error);
          document.getElementById("loadCourses").click(); // Reload list
        } catch (err) {
          console.error("Error deleting course:", err);
        }
      });
    });
  } catch (err) {
    console.error("Error loading courses:", err);
    alert("Failed to load courses.");
  }
});

// ==========================
// MEMBERS
// ==========================

// --- Add Members ---
document.getElementById("addMembersForm").addEventListener("submit", async e => {
  e.preventDefault();

  const formData = new FormData(e.target);
  const form = Object.fromEntries(formData);

  // Wrap member info inside an array
  form.members = [{
    memberID: form.memberID,
    firstName: form.firstName,
    lastName: form.lastName,
    role: form.role
  }];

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

// --- Load Members ---
document.getElementById("loadMembersForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const formData = new FormData(e.target);
  const form = Object.fromEntries(formData.entries());
  const { termCode, section = 1 } = form;

  const res = await fetch(`/api/courses/members?termCode=${termCode}&section=${section}`);
  const members = await res.json();

  const list = document.getElementById("memberList");
  list.innerHTML = "";

  if (!Array.isArray(members) || members.length === 0) {
    list.innerHTML = "<li>No members found.</li>";
    return;
  }

  // Display members
  members.forEach(m => {
    const li = document.createElement("li");
    li.dataset.memberId = m.memberID;
    li.textContent = `${sanitize(m.memberID)}: ${sanitize(m.firstName)} ${sanitize(m.lastName)} (${sanitize(m.role)})`;
    list.appendChild(li);
  });
});

// --- Delete All Members ---
document.getElementById("deleteAllMembers").addEventListener("click", async () => {
  const listItems = document.querySelectorAll("#memberList li");
  if (listItems.length === 0) return alert("No members to delete.");
  if (!confirm("Delete ALL members in this list?")) return;

  const memberIDs = Array.from(listItems)
    .map(li => li.dataset.memberId)
    .filter(id => id);

  const termCode = Number(document.querySelector("#loadMembersForm select[name='termCode']").value);
  const section = Number(document.querySelector("#loadMembersForm input[name='section']").value) || 1;

  try {
    const res = await fetch("/api/courses/members", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberIDs, termCode, section })
    });

    const result = await res.json();
    if (res.ok) {
      alert(`${result.deletedCount || 0} members deleted`);
      document.getElementById("loadMembersForm").dispatchEvent(new Event("submit"));
    } else {
      alert(`Error: ${result.error}`);
    }
  } catch (err) {
    console.error(err);
    alert("Failed to delete members.");
  }
});

// ==========================
// SIGNUP SHEETS
// ==========================

// --- Create Signup Sheet ---
document.getElementById("createSheetForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));

  // Convert dates to Unix timestamps
  if (data.notBefore) data.notBefore = Math.floor(new Date(data.notBefore).getTime() / 1000);
  if (data.notAfter) data.notAfter = Math.floor(new Date(data.notAfter).getTime() / 1000);

  try {
    const res = await fetch("/api/signup-sheets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    alert(result.message || "Signup sheet created");
  } catch (err) {
    console.error(err);
    alert("Failed to create signup sheet");
  }
});

// --- Load & Delete Signup Sheets ---
document.getElementById("loadSheets").addEventListener("click", async () => {
  const termCode = document.getElementById("sheetsTerm")?.value;
  const section = document.getElementById("sheetsSection")?.value || 1;

  if (!termCode) return alert("Please select a term code.");

  try {
    const res = await fetch(`/api/signup-sheets?termCode=${termCode}&section=${section}`);
    const sheets = await res.json();

    const list = document.getElementById("sheetList");
    list.innerHTML = "";

    sheets.forEach(s => {
      const li = document.createElement("li");
      li.innerHTML = `
        ID ${s.sheetID}: ${sanitize(s.assignmentName)}
        | Not Before: ${new Date(s.notBefore * 1000).toLocaleString()}
        | Not After: ${new Date(s.notAfter * 1000).toLocaleString()}
        <button data-id="${s.sheetID}">Delete</button>
      `;
      list.appendChild(li);
    });
  } catch (err) {
    console.error(err);
    alert("Failed to load sheets");
  }
});

// --- Delete Sheet Handler ---
document.getElementById("sheetList").addEventListener("click", async (e) => {
  if (e.target.tagName === "BUTTON" && e.target.dataset.id) {
    const sheetID = e.target.dataset.id;
    try {
      const res = await fetch(`/api/signup-sheets/${sheetID}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        alert(`Sheet ${sheetID} deleted`);
        e.target.parentElement.remove();
      } else alert(`Error: ${data.error}`);
    } catch (err) {
      console.error(err);
      alert("Failed to delete sheet");
    }
  }
});

// ==========================
// SLOTS
// ==========================

// --- Add Slots ---
document.getElementById("addSlotsForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  data.start = Math.floor(new Date(data.start).getTime() / 1000);
  data.sheetID = Number(data.sheetID);
  data.slotDuration = Number(data.slotDuration);
  data.numSlots = Number(data.numSlots);
  data.maxMembers = Number(data.maxMembers);

  try {
    const res = await fetch("/api/slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    alert(result.message || "Slots added");
  } catch (err) {
    console.error(err);
    alert("Failed to add slots");
  }
});

// --- Load Slots for a Sheet ---
document.getElementById("loadSlotsForSheet").addEventListener("click", async () => {
  const sheetID = Number(document.getElementById("signupSheetID").value);
  const select = document.getElementById("slotSelect");
  if (!sheetID) return alert("Please enter a valid Sheet ID first.");

  select.innerHTML = '<option value="">Loading...</option>';

  try {
    const res = await fetch(`/api/slots?sheetID=${sheetID}`);
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    const slots = await res.json();

    select.innerHTML = "";
    if (slots.length === 0) {
      select.innerHTML = '<option value="">No slots found</option>';
      return;
    }

    slots.forEach(slot => {
      const option = document.createElement("option");
      option.value = slot.slotID;
      option.textContent = `Slot ${slot.slotID} - ${new Date(slot.startTime * 1000).toLocaleString()} (${slot.maxMembers} max)`;
      select.appendChild(option);
    });
  } catch (err) {
    console.error("Failed to load slots:", err);
    alert("Error loading slots");
  }
});

// ==========================
// SIGNUPS
// ==========================

// --- Add Signup ---
document.getElementById("addSignupForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  data.termCode = Number(data.termCode);
  data.section = Number(data.section);
  data.sheetID = Number(data.sheetID);
  data.slotID = Number(data.slotID);

  try {
    const res = await fetch("/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const result = await res.json();

    // Handle custom error messages
    if (!res.ok) {
      if (result.error?.includes("Member not found")) alert("Member not found in this course.");
      else if (result.error?.includes("Slot is full")) alert("This slot is already full.");
      else if (result.error?.includes("already signed up")) alert("This member is already signed up.");
      else alert(`Signup failed: ${result.error}`);
      return;
    }

    alert(result.message || "Signup successful!");
    e.target.reset();
  } catch (err) {
    console.error("Failed to add signup:", err);
    alert("Network or server error while adding signup.");
  }
});

// --- Load Signups ---
document.getElementById("loadSignupsForm").addEventListener("submit", async e => {
  e.preventDefault();
  const sheetID = Number(e.target.sheetID.value);
  const list = document.getElementById("signupList");
  list.innerHTML = "";

  try {
    const res = await fetch(`/api/signups?sheetID=${sheetID}`);
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    const signups = await res.json();

    if (signups.length === 0) {
      list.innerHTML = "<li>No signups found.</li>";
      return;
    }

    signups.forEach(s => {
      const li = document.createElement("li");
      li.textContent = `Member ${s.memberID} (${s.firstName} ${s.lastName}) → Slot ${s.slotID}`;
      list.appendChild(li);
    });
  } catch (err) {
    console.error("Failed to load signups:", err);
    alert("Error loading signups");
  }
});

// ==========================
// GRADES
// ==========================

// --- Helper: Load Grades for a Slot ---
async function loadGrades(slotID) {
  if (!slotID) return;
  try {
    const res = await fetch(`/api/grades/slot/${slotID}`);
    const data = await res.json();
    const list = document.getElementById("gradeList");
    list.innerHTML = "";

    (data.members || []).forEach(m => {
      const comments = m.comment ? `<br><strong>Comments:</strong><br>${sanitize(m.comment).replace(/\n/g, "<br>")}` : "";
      const li = document.createElement("li");
      li.innerHTML = `
        <strong>${sanitize(m.memberID)}</strong> - ${sanitize(m.firstName)} ${sanitize(m.lastName)} : Grade ${m.grade ?? "N/A"}
        ${comments}
      `;
      list.appendChild(li);
    });
  } catch (err) {
    console.error("Failed to load grades:", err);
  }
}

// --- Submit Grade ---
const gradeForm = document.getElementById("gradeForm");
gradeForm.addEventListener("submit", async e => {
  e.preventDefault();

  const memberID = e.target.memberID.value.trim();
  const slotID = e.target.slotID.value.trim();
  const grade = e.target.grade.value.trim();
  const comment = e.target.comment.value.trim();

  // Validation checks
  if (!memberID || memberID.length !== 8) return alert("Member ID must be 8 characters.");
  if (!slotID) return alert("Slot ID is required.");
  const gradeNum = Number(grade);
  if (isNaN(gradeNum) || gradeNum < 0 || gradeNum > 999) return alert("Grade must be 0–999.");

  try {
    const res = await fetch("/api/grades", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberID, slotID: Number(slotID), grade: gradeNum, comment })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to submit grade");

    alert(data.message);
    gradeForm.reset();
    loadGrades(slotID); // Refresh list
  } catch (err) {
    console.error("Failed to submit grade:", err);
    alert(err.message);
  }
});

// --- Manual Load Grades Button ---
document.getElementById("loadGrades").addEventListener("click", () => {
  const slotID = document.getElementById("gradeSlotID").value.trim();
  if (!slotID) return alert("Please enter a slot ID.");
  loadGrades(slotID);
});

// ==========================
// TERM CODE UTILITIES
// ==========================

// --- Populate dropdowns with unique term codes ---
async function populateTermCodes(selectElementId) {
  try {
    const res = await fetch("/api/courses");
    const courses = await res.json();
    const termCodes = [...new Set(courses.map(c => c.termCode))].sort((a,b)=>a-b);

    const select = document.getElementById(selectElementId);
    select.innerHTML = '<option value="">Select Term</option>';
    termCodes.forEach(tc => {
      const opt = document.createElement("option");
      opt.value = tc;
      opt.textContent = tc;
      select.appendChild(opt);
    });
  } catch (err) {
    console.error("Failed to populate term codes:", err);
  }
}

// --- Update all dropdowns when needed ---
async function updateAllTermCodes() {
  await populateTermCodes("membersTerm");
  await populateTermCodes("loadMembersTerm");
  await populateTermCodes("sheetsTerm");
  await populateTermCodes("slotsTerm");
  await populateTermCodes("signupTerm");
}

// --- Initialize on page load ---
document.addEventListener("DOMContentLoaded", async () => {
  await updateAllTermCodes();
});
