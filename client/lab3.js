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
      e.target.reset();           
      updateAllTermCodes(); 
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
document.getElementById("loadMembersForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const formData = new FormData(e.target);
  const form = Object.fromEntries(formData.entries());

  const termCode = form.termCode;
  const section = form.section || 1;

  const res = await fetch(`/api/courses/members?termCode=${termCode}&section=${section}`);
  const members = await res.json();

  const list = document.getElementById("memberList");
  list.innerHTML = "";

  if (!Array.isArray(members) || members.length === 0) {
    list.innerHTML = "<li>No members found.</li>";
    return;
  }

  members.forEach((m) => {
    const li = document.createElement("li");
    li.dataset.memberId = m.memberID;
    li.textContent = `${sanitize(m.memberID)}: ${sanitize(m.firstName)} ${sanitize(m.lastName)} (${sanitize(m.role)})`;
    list.appendChild(li);
  });
});

// === delete members ===
document.getElementById("deleteAllMembers").addEventListener("click", async () => {
  const listItems = document.querySelectorAll("#memberList li");
  if (listItems.length === 0) {
    alert("No members to delete.");
    return;
  }

  if (!confirm("Are you sure you want to delete ALL members in this list?")) return;

  // Extract memberIDs from the displayed list
  const memberIDs = Array.from(listItems)
    .map(li => li.dataset.memberId)
    .filter(id => id); // remove undefined

  if (memberIDs.length === 0) {
    alert("No valid member IDs found.");
    return;
  }

  // Get termCode and section from the Load Members form
  const termCode = Number(document.querySelector("#loadMembersForm input[name='termCode']").value);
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
      // Reload members
      document.getElementById("loadMembersForm").dispatchEvent(new Event("submit"));
    } else {
      alert(`Error deleting members: ${result.error}`);
    }
  } catch (err) {
    console.error(err);
    alert("Failed to delete members.");
  }
});

// ========== SIGNUP SHEETS ==========
document.getElementById("createSheetForm").addEventListener("submit", async e => {
  e.preventDefault();

  const data = Object.fromEntries(new FormData(e.target));

  // Convert date-time strings to Unix timestamps (seconds)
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

document.getElementById("loadSheets").addEventListener("click", async () => {
  const termEl = document.getElementById("sheetsTerm");
  const sectionEl = document.getElementById("sheetsSection");

  // Use nullish coalescing/defaults
  const termCode = termEl?.value;
  const section = sectionEl?.value || 1;

  if (!termCode) {
    alert("Please select a term code.");
    return;
  }

  try {
    const res = await fetch(`/api/signup-sheets?termCode=${termCode}&section=${section}`);
    const sheets = await res.json();

    const list = document.getElementById("sheetList");
    list.innerHTML = "";

    sheets.forEach(s => {
      const li = document.createElement("li");

      const notBeforeStr = new Date(s.notBefore * 1000).toLocaleString();
      const notAfterStr = new Date(s.notAfter * 1000).toLocaleString();

      li.innerHTML = `
        ID ${s.sheetID}: ${sanitize(s.assignmentName)}
        | Not Before: ${notBeforeStr}
        | Not After: ${notAfterStr}
        <button data-id="${s.sheetID}">Delete</button>
      `;
      list.appendChild(li);
    });
  } catch (err) {
    console.error(err);
    alert("Failed to load sheets");
  }
});

document.getElementById("sheetList").addEventListener("click", async (e) => {
  if (e.target.tagName === "BUTTON" && e.target.dataset.id) {
    const sheetID = e.target.dataset.id;

    try {
      const res = await fetch(`/api/signup-sheets/${sheetID}`, { method: "DELETE" });
      const data = await res.json();

      if (res.ok) {
        alert(`Sheet ${sheetID} deleted`);
        e.target.parentElement.remove(); // remove the <li> from DOM
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to delete sheet");
    }
  }
});



// ==========================
// Add Slots Form
// ==========================
document.getElementById("addSlotsForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));

  // Convert start from datetime-local string to Unix timestamp (seconds)
  data.start = Math.floor(new Date(data.start).getTime() / 1000);

  // Convert numeric fields to numbers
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

// --- Load Slots for a Given Sheet ---
document.getElementById("loadSlotsForSheet").addEventListener("click", async () => {
  const sheetID = Number(document.getElementById("signupSheetID").value);
  const select = document.getElementById("slotSelect");

  if (!sheetID) {
    alert("Please enter a valid Sheet ID first.");
    return;
  }

  select.innerHTML = '<option value="">Loading...</option>';

  try {
    const res = await fetch(`/api/slots?sheetID=${sheetID}`);
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    const slots = await res.json();

    select.innerHTML = "";

    if (slots.length === 0) {
      select.innerHTML = '<option value="">No slots found for this sheet</option>';
      return;
    }

    slots.forEach(slot => {
      const start = new Date(slot.startTime * 1000).toLocaleString();
      const option = document.createElement("option");
      option.value = slot.slotID;
      option.textContent = `Slot ${slot.slotID} - ${start} (${slot.maxMembers} max)`;
      select.appendChild(option);
    });
  } catch (err) {
    console.error("Failed to load slots:", err);
    alert("Error loading slots for this sheet");
  }
});

// ==========================
// SIGNUPS
// ==========================

// === Add Signup ===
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
    alert(result.message || "Signup successful!");
  } catch (err) {
    console.error("Failed to add signup:", err);
    alert("Failed to add signup");
  }
});


// === Load Signups ===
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
      list.innerHTML = "<li>No signups found for this sheet.</li>";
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





// ==================== GRADES ====================
const gradeForm = document.getElementById("gradeForm");
const loadGradesBtn = document.getElementById("loadGrades");

async function loadGrades(slotID) {
  if (!slotID) return;

  try {
    const res = await fetch(`/api/grades/slot/${slotID}`);
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    const data = await res.json();

    const list = document.getElementById("gradeList");
    list.innerHTML = "";

    (data.members || []).forEach(m => {
      const comments = m.comment
        ? `<br><strong>Comments:</strong><br>${sanitize(m.comment).replace(/\n/g, "<br>")}`
        : "";
      const li = document.createElement("li");
      li.innerHTML = `
        <strong>${sanitize(m.memberID)}</strong> - 
        ${sanitize(m.firstName)} ${sanitize(m.lastName)}
        : Grade ${m.grade ?? "N/A"}
        ${comments}
      `;
      list.appendChild(li);
    });
  } catch (err) {
    console.error("Failed to load grades:", err);
    alert("Failed to load grades. Check console for details.");
  }
}

// Form submit handler
gradeForm.addEventListener("submit", async e => {
  e.preventDefault();

  const memberID = e.target.memberID.value.trim();
  const slotID = e.target.slotID.value.trim();
  const grade = e.target.grade.value.trim();
  const comment = e.target.comment.value.trim();

  // Validation
  if (!memberID || memberID.length !== 8) {
    alert("Member ID must be exactly 8 characters.");
    return;
  }
  if (!slotID) {
    alert("Slot ID is required.");
    return;
  }
  const gradeNum = Number(grade);
  if (isNaN(gradeNum) || gradeNum < 0 || gradeNum > 999) {
    alert("Grade must be a number between 0 and 999.");
    return;
  }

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
    loadGrades(slotID); // Update the grade list after submission
  } catch (err) {
    console.error("Failed to submit grade:", err);
    alert(err.message);
  }
});

// Dedicated load grades button
loadGradesBtn.addEventListener("click", () => {
  const slotID = document.getElementById("gradeSlotID").value.trim();
  if (!slotID) {
    alert("Please enter a slot ID.");
    return;
  }
  loadGrades(slotID);
});


// ===== Utility to populate term and section dropdowns =====

// Load all distinct term codes from database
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


// update drop downs
async function updateAllTermCodes() {
  await populateTermCodes("membersTerm");
  await populateTermCodes("loadMembersTerm");
  await populateTermCodes("sheetsTerm");
  await populateTermCodes("slotsTerm");
}



document.addEventListener("DOMContentLoaded", async () => {
  await populateTermCodes("membersTerm");
  await populateTermCodes("loadMembersTerm");
  await populateTermCodes("sheetsTerm");
  await populateTermCodes("signupTerm");
});


