// Mock database containing students, classes, and historical attendance logs.
// Stored on the window object for simple, CORS-free loading in plain HTML/JS.

(function () {
  const departments = {
    "CS": {
      name: "Computer Science & Engineering",
      subjects: [
        { id: "CS301", name: "Data Structures & Algorithms" },
        { id: "CS302", name: "Database Management Systems" },
        { id: "CS303", name: "Web Application Development" },
        { id: "CS304", name: "Artificial Intelligence" }
      ]
    },
    "ECE": {
      name: "Electronics & Communication",
      subjects: [
        { id: "EC301", name: "Digital Signal Processing" },
        { id: "EC302", name: "Embedded Systems" },
        { id: "EC303", name: "Wireless Networks" }
      ]
    },
    "ME": {
      name: "Mechanical Engineering",
      subjects: [
        { id: "ME301", name: "Thermodynamics" },
        { id: "ME302", name: "Fluid Mechanics" },
        { id: "ME303", name: "Machine Design" }
      ]
    },
    "EE": {
      name: "Electrical Engineering",
      subjects: [
        { id: "EE301", name: "Power Systems" },
        { id: "EE302", name: "Control Systems" },
        { id: "EE303", name: "Electrical Machines" }
      ]
    }
  };

  const studentsList = [
    // CS Students
    { id: "CS-2024-001", name: "Aarav Sharma", dept: "CS", email: "aarav.sharma@college.edu", rfid: "RFID-9281-A", avatarColor: "#4f46e5" },
    { id: "CS-2024-002", name: "Ananya Iyer", dept: "CS", email: "ananya.iyer@college.edu", rfid: "RFID-1029-B", avatarColor: "#06b6d4" },
    { id: "CS-2024-003", name: "Aditya Verma", dept: "CS", email: "aditya.verma@college.edu", rfid: "RFID-4482-C", avatarColor: "#10b981" },
    { id: "CS-2024-004", name: "Diya Patel", dept: "CS", email: "diya.patel@college.edu", rfid: "RFID-8812-D", avatarColor: "#f59e0b" },
    { id: "CS-2024-005", name: "Kabir Mehta", dept: "CS", email: "kabir.mehta@college.edu", rfid: "RFID-7261-E", avatarColor: "#ec4899" },
    { id: "CS-2024-006", name: "Ishaan Reddy", dept: "CS", email: "ishaan.reddy@college.edu", rfid: "RFID-3190-F", avatarColor: "#8b5cf6" },
    { id: "CS-2024-007", name: "Meera Nair", dept: "CS", email: "meera.nair@college.edu", rfid: "RFID-5521-G", avatarColor: "#3b82f6" },
    { id: "CS-2024-008", name: "Rohan Gupta", dept: "CS", email: "rohan.gupta@college.edu", rfid: "RFID-6729-H", avatarColor: "#ef4444" },
    { id: "CS-2024-009", name: "Sanya Sen", dept: "CS", email: "sanya.sen@college.edu", rfid: "RFID-1982-I", avatarColor: "#14b8a6" },
    { id: "CS-2024-010", name: "Vivaan Saxena", dept: "CS", email: "vivaan.saxena@college.edu", rfid: "RFID-8347-J", avatarColor: "#f97316" },

    // ECE Students
    { id: "EC-2024-011", name: "Arya Joshi", dept: "ECE", email: "arya.joshi@college.edu", rfid: "RFID-1122-K", avatarColor: "#4f46e5" },
    { id: "EC-2024-012", name: "Devendra Singh", dept: "ECE", email: "devendra.s@college.edu", rfid: "RFID-3344-L", avatarColor: "#06b6d4" },
    { id: "EC-2024-013", name: "Gauri Krishnan", dept: "ECE", email: "gauri.k@college.edu", rfid: "RFID-5566-M", avatarColor: "#10b981" },
    { id: "EC-2024-014", name: "Hrithik Roy", dept: "ECE", email: "hrithik.r@college.edu", rfid: "RFID-7788-N", avatarColor: "#f59e0b" },
    { id: "EC-2024-015", name: "Kavya Menon", dept: "ECE", email: "kavya.m@college.edu", rfid: "RFID-9900-O", avatarColor: "#ec4899" },
    { id: "EC-2024-016", name: "Nikhil Rao", dept: "ECE", email: "nikhil.r@college.edu", rfid: "RFID-1234-P", avatarColor: "#8b5cf6" },
    { id: "EC-2024-017", name: "Prisha Bhatt", dept: "ECE", email: "prisha.b@college.edu", rfid: "RFID-5678-Q", avatarColor: "#3b82f6" },
    { id: "EC-2024-018", name: "Reyansh Goel", dept: "ECE", email: "reyansh.g@college.edu", rfid: "RFID-9012-R", avatarColor: "#ef4444" },
    { id: "EC-2024-019", name: "Shruti Hegde", dept: "ECE", email: "shruti.h@college.edu", rfid: "RFID-3456-S", avatarColor: "#14b8a6" },
    { id: "EC-2024-020", name: "Tushar Kapoor", dept: "ECE", email: "tushar.k@college.edu", rfid: "RFID-7890-T", avatarColor: "#f97316" },

    // ME Students
    { id: "ME-2024-021", name: "Amit Yadav", dept: "ME", email: "amit.yadav@college.edu", rfid: "RFID-4532-U", avatarColor: "#4f46e5" },
    { id: "ME-2024-022", name: "Bhavna Chaudhary", dept: "ME", email: "bhavna.c@college.edu", rfid: "RFID-8219-V", avatarColor: "#06b6d4" },
    { id: "ME-2024-023", name: "Chirag Malhotra", dept: "ME", email: "chirag.m@college.edu", rfid: "RFID-9348-W", avatarColor: "#10b981" },
    { id: "ME-2024-024", name: "Deepak Mishra", dept: "ME", email: "deepak.m@college.edu", rfid: "RFID-5029-X", avatarColor: "#f59e0b" },
    { id: "ME-2024-025", name: "Esha Dutt", dept: "ME", email: "esha.dutt@college.edu", rfid: "RFID-6102-Y", avatarColor: "#ec4899" },
    { id: "ME-2024-026", name: "Farhan Akhtar", dept: "ME", email: "farhan.a@college.edu", rfid: "RFID-1930-Z", avatarColor: "#8b5cf6" },
    { id: "ME-2024-027", name: "Gita Phogat", dept: "ME", email: "gita.p@college.edu", rfid: "RFID-8833-1", avatarColor: "#3b82f6" },
    { id: "ME-2024-028", name: "Himanshu Pal", dept: "ME", email: "himanshu.p@college.edu", rfid: "RFID-2244-2", avatarColor: "#ef4444" },

    // EE Students
    { id: "EE-2024-029", name: "Indu Mathew", dept: "EE", email: "indu.m@college.edu", rfid: "RFID-3355-3", avatarColor: "#4f46e5" },
    { id: "EE-2024-030", name: "Jatin Khurana", dept: "EE", email: "jatin.k@college.edu", rfid: "RFID-7711-4", avatarColor: "#06b6d4" },
    { id: "EE-2024-031", name: "Karan Johar", dept: "EE", email: "karan.j@college.edu", rfid: "RFID-9944-5", avatarColor: "#10b981" },
    { id: "EE-2024-032", name: "Lata Mangeshkar", dept: "EE", email: "lata.m@college.edu", rfid: "RFID-8877-6", avatarColor: "#f59e0b" },
    { id: "EE-2024-033", name: "Manish Malhotra", dept: "EE", email: "manish.m@college.edu", rfid: "RFID-4400-7", avatarColor: "#ec4899" },
    { id: "EE-2024-034", name: "Nehal Gupta", dept: "EE", email: "nehal.g@college.edu", rfid: "RFID-1188-8", avatarColor: "#8b5cf6" },
    { id: "EE-2024-035", name: "Ojaswi Sen", dept: "EE", email: "ojaswi.s@college.edu", rfid: "RFID-6699-9", avatarColor: "#3b82f6" },
    { id: "EE-2024-036", name: "Pooja Hegde", dept: "EE", email: "pooja.h@college.edu", rfid: "RFID-2277-0", avatarColor: "#ef4444" }
  ];

  // Helper to generate historical logs for the past 14 days, excluding Sundays
  function generateHistoricalLogs(students, depts) {
    const logs = [];
    const today = new Date();
    const totalDays = 14;

    for (let i = totalDays; i >= 0; i--) {
      const currentDate = new Date(today);
      currentDate.setDate(today.getDate() - i);

      // Skip Sunday (day 0)
      if (currentDate.getDay() === 0) continue;

      const dateStr = currentDate.toISOString().split("T")[0];

      // For each department and subject, simulate a lecture and check-in logs
      Object.keys(depts).forEach(deptCode => {
        const deptInfo = depts[deptCode];
        deptInfo.subjects.forEach(subject => {
          // Filter students in this department
          const deptStudents = students.filter(s => s.dept === deptCode);

          deptStudents.forEach(student => {
            // Generate pseudo-random attendance.
            const idNum = parseInt(student.id.split("-").pop()) || 5;
            let presentProb = 0.82; // Base attendance rate

            if (idNum % 7 === 0) presentProb = 0.58; // Low attendance student
            if (idNum % 9 === 0) presentProb = 0.65; // Borderline student
            if (idNum % 4 === 0) presentProb = 0.95; // Perfect attendee

            const isPresent = Math.random() < presentProb;
            const isLate = isPresent && Math.random() < 0.15; // 15% late

            logs.push({
              date: dateStr,
              studentId: student.id,
              studentName: student.name,
              dept: student.dept,
              subjectId: subject.id,
              subjectName: subject.name,
              status: isPresent ? (isLate ? "Late" : "Present") : "Absent",
              timestamp: isPresent ? (isLate ? "09:12 AM" : "08:55 AM") : "--:--"
            });
          });
        });
      });
    }

    return logs;
  }

  // Generate initial database states
  const attendanceLogs = generateHistoricalLogs(studentsList, departments);

  window.AttendanceMockData = {
    departments: departments,
    students: studentsList,
    attendanceLogs: attendanceLogs
  };

  console.log("Mock database initialized. Loaded", studentsList.length, "students and", attendanceLogs.length, "attendance records.");
})();
