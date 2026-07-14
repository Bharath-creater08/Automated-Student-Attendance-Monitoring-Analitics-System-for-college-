/**
  AcuAttend Application Logic
  Orchestrates Routing, Dashboard, Analytics, Simulators and Databases
**/

const app = (function () {
  // --- STATE MANAGEMENT ---
  let students = [];
  let logs = [];
  let departments = {};
  
  // Active UI Navigation state
  let currentView = 'dashboard';
  
  // Global Chart.js Instances (to destroy before recreating)
  let trendChartInstance = null;
  let breakdownChartInstance = null;
  let deptBarChartInstance = null;

  // Scanner Intervals / Streams
  let qrInterval = null;
  let qrRotationTimer = 15;
  let faceCameraStream = null;
  let faceSimulateInterval = null;
  let faceOverlayCtx = null;
  let faceCanvasAnimationId = null;

  // --- AUDIO SYNTHESIS BEEP HELPER ---
  function playBeep(frequency = 880, duration = 0.15, type = 'sine') {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      
      gainNode.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + duration);
    } catch (e) {
      console.warn("Audio Context blocked or unsupported:", e);
    }
  }

  // --- VOICE SYNTHESIS WELCOME HELPER ---
  function speakWelcome(name) {
    if ('speechSynthesis' in window) {
      // Cancel active speaking to avoid queuing lag
      window.speechSynthesis.cancel();
      const text = `Welcome, ${name}. Check-in successful.`;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = 1.0;
      utterance.rate = 1.05;
      utterance.volume = 0.8;
      
      // Select a nice female or clear voice if available
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice = voices.find(v => v.lang.includes('en') && (v.name.includes('Google') || v.name.includes('Natural')));
      if (preferredVoice) utterance.voice = preferredVoice;

      window.speechSynthesis.speak(utterance);
    }
  }

  // Initialize DB from LocalStorage or MockData fallback
  function initDatabase() {
    const storedStudents = localStorage.getItem('acu_students');
    const storedLogs = localStorage.getItem('acu_logs');
    
    // Load structure from mockData
    departments = window.AttendanceMockData.departments;

    if (storedStudents && storedLogs) {
      students = JSON.parse(storedStudents);
      logs = JSON.parse(storedLogs);
    } else {
      students = window.AttendanceMockData.students;
      logs = window.AttendanceMockData.attendanceLogs;
      saveDatabase();
    }
  }

  function saveDatabase() {
    localStorage.setItem('acu_students', JSON.stringify(students));
    localStorage.setItem('acu_logs', JSON.stringify(logs));
  }

  // --- HELPER METRIC CALCULATORS ---
  function getStudentAttendanceRate(studentId) {
    const studentLogs = logs.filter(l => l.studentId === studentId);
    if (studentLogs.length === 0) return 100;
    
    const presentCount = studentLogs.filter(l => l.status === 'Present' || l.status === 'Late').length;
    return Math.round((presentCount / studentLogs.length) * 100);
  }

  function getAtRiskStudents() {
    return students.map(s => {
      return {
        ...s,
        rate: getStudentAttendanceRate(s.id)
      };
    }).filter(s => s.rate < 75).sort((a, b) => a.rate - b.rate);
  }

  function getLatestLogDate() {
    if (logs.length === 0) return new Date().toISOString().split("T")[0];
    // Sort logs descending by date
    const sorted = [...logs].sort((a,b) => b.date.localeCompare(a.date));
    return sorted[0].date;
  }

  // --- DYNAMIC CLOCK ---
  function startClock() {
    const clockEl = document.getElementById('live-clock');
    setInterval(() => {
      const now = new Date();
      clockEl.textContent = now.toLocaleTimeString([], { hour12: false });
    }, 1000);
  }

  // --- ROUTING ENGINE ---
  function initRouting() {
    const menuItems = document.querySelectorAll('.menu-item');
    menuItems.forEach(item => {
      item.addEventListener('click', () => {
        // Toggle Active menu class
        menuItems.forEach(mi => mi.classList.remove('active'));
        item.classList.add('active');

        // Toggle active view pane
        const target = item.getAttribute('data-target');
        navigateTo(target);
      });
    });
  }

  function navigateTo(target) {
    currentView = target;
    const views = document.querySelectorAll('.page-view');
    views.forEach(v => v.classList.remove('active'));
    
    const targetView = document.getElementById(target);
    if (targetView) targetView.classList.add('active');

    // Update Titles
    const titleEl = document.getElementById('current-page-title');
    const subtitleEl = document.getElementById('current-page-subtitle');

    // Clean up active simulator loops
    stopAllSimulators();

    switch (target) {
      case 'dashboard':
        titleEl.textContent = "Dashboard";
        subtitleEl.textContent = "Welcome back, Dr. Das. Here's today's overview.";
        renderDashboard();
        break;
      case 'scanner':
        titleEl.textContent = "Automated Scanner Simulators";
        subtitleEl.textContent = "Demonstrate Face Recognition, QR Scan, or RFID swipes.";
        renderScannerSetup();
        break;
      case 'register':
        titleEl.textContent = "Manual Attendance Register";
        subtitleEl.textContent = "Manually record, review, or override attendance sheets.";
        renderRegisterSetup();
        break;
      case 'database':
        titleEl.textContent = "Student Directory";
        subtitleEl.textContent = "Manage student cards, profiles, and registration records.";
        renderDirectory();
        break;
      case 'analytics':
        titleEl.textContent = "Analytics & Reports";
        subtitleEl.textContent = "Drill down into attendance rates and export metrics.";
        renderAnalyticsReports();
        break;
    }
    
    // Refresh Icons dynamically
    lucide.createIcons();
  }

  // --- DASHBOARD CONTROLLER ---
  function renderDashboard() {
    // 1. Calculate Stats
    const totalStudentsCount = students.length;
    document.getElementById('dash-total-students').textContent = totalStudentsCount;

    // Present today check (use latest log date in mock logs or current day)
    const targetDate = getLatestLogDate();
    const todayLogs = logs.filter(l => l.date === targetDate);
    const presentTodayCount = todayLogs.filter(l => l.status === 'Present' || l.status === 'Late').length;
    
    document.getElementById('dash-present-today').textContent = todayLogs.length > 0 ? presentTodayCount : "0";
    const presentRate = todayLogs.length > 0 ? Math.round((presentTodayCount / (todayLogs.length)) * 100) : 0;
    document.getElementById('dash-present-rate').textContent = `${presentRate}% rate`;

    // Overall Average Attendance
    const allPresent = logs.filter(l => l.status === 'Present' || l.status === 'Late').length;
    const avgRate = logs.length > 0 ? Math.round((allPresent / logs.length) * 100) : 100;
    document.getElementById('dash-avg-attendance').textContent = `${avgRate}%`;

    // At Risk Count
    const atRiskCount = getAtRiskStudents().length;
    document.getElementById('dash-at-risk').textContent = atRiskCount;

    // 2. Render Recent logs list (last 10 checkins)
    const sortedLogs = [...logs]
      .filter(l => l.status !== 'Absent')
      .sort((a,b) => b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp))
      .slice(0, 10);
      
    const recentBody = document.getElementById('dash-recent-logs');
    recentBody.innerHTML = '';
    
    if (sortedLogs.length === 0) {
      recentBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-dark);">No check-in logs recorded yet today.</td></tr>`;
    } else {
      sortedLogs.forEach(log => {
        const student = students.find(s => s.id === log.studentId) || {};
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td style="font-family: monospace;">${log.studentId}</td>
          <td>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: ${student.avatarColor || '#fff'}"></span>
              <strong>${log.studentName}</strong>
            </div>
          </td>
          <td><span class="badge" style="background: rgba(255,255,255,0.05);">${log.dept}</span></td>
          <td>${log.subjectName}</td>
          <td>${log.timestamp}</td>
          <td><span class="badge badge-${log.status.toLowerCase()}">${log.status}</span></td>
        `;
        recentBody.appendChild(tr);
      });
    }

    // 3. Render Trend Chart & Breakdown Chart
    renderDashboardCharts(targetDate);
  }

  function renderDashboardCharts(targetDate) {
    // Destroy previous charts to avoid canvas duplicate renders
    if (trendChartInstance) trendChartInstance.destroy();
    if (breakdownChartInstance) breakdownChartInstance.destroy();

    const selectedDept = document.getElementById('trend-dept-select').value;
    
    // --- 1. TREND LINE CHART (Last 7 active days) ---
    // Retrieve dates
    const uniqueDates = [...new Set(logs.map(l => l.date))].sort().slice(-7);
    
    const datasets = [];
    let chartData = [];
    
    uniqueDates.forEach(date => {
      const dateLogs = logs.filter(l => l.date === date && (selectedDept === 'ALL' || l.dept === selectedDept));
      if (dateLogs.length === 0) {
        chartData.push(100);
      } else {
        const present = dateLogs.filter(l => l.status === 'Present' || l.status === 'Late').length;
        chartData.push(Math.round((present / dateLogs.length) * 100));
      }
    });

    const ctxTrend = document.getElementById('trend-chart').getContext('2d');
    trendChartInstance = new Chart(ctxTrend, {
      type: 'line',
      data: {
        labels: uniqueDates.map(d => {
          const parts = d.split('-');
          return `${parts[2]}/${parts[1]}`; // DD/MM format
        }),
        datasets: [{
          label: 'Attendance Rate (%)',
          data: chartData,
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.1)',
          fill: true,
          tension: 0.4,
          borderWidth: 3,
          pointBackgroundColor: '#06b6d4',
          pointBorderColor: '#fff',
          pointHoverRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          y: {
            min: 40,
            max: 100,
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: { color: '#9ca3af' }
          },
          x: {
            grid: { display: false },
            ticks: { color: '#9ca3af' }
          }
        }
      }
    });

    // --- 2. BREAKDOWN DOUGHNUT CHART (All Logs) ---
    const totalPresent = logs.filter(l => l.status === 'Present').length;
    const totalLate = logs.filter(l => l.status === 'Late').length;
    const totalAbsent = logs.filter(l => l.status === 'Absent').length;

    const ctxBreakdown = document.getElementById('breakdown-chart').getContext('2d');
    breakdownChartInstance = new Chart(ctxBreakdown, {
      type: 'doughnut',
      data: {
        labels: ['On-Time', 'Late', 'Absent'],
        datasets: [{
          data: [totalPresent, totalLate, totalAbsent],
          backgroundColor: ['#10b981', '#f59e0b', '#ef4444'],
          borderWidth: 2,
          borderColor: '#0f0d22'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#9ca3af', font: { family: 'Plus Jakarta Sans', size: 11 } }
          }
        },
        cutout: '70%'
      }
    });
  }

  // --- AUTOMATED SCANNER VIEW CONTROLLER ---
  function renderScannerSetup() {
    // Populate active subject selection
    const subSelect = document.getElementById('scan-subject-select');
    subSelect.innerHTML = '';
    
    // Set scanner Date to today's date
    const todayStr = new Date().toISOString().split("T")[0];
    document.getElementById('scan-date').value = todayStr;

    // Load subjects
    Object.keys(departments).forEach(deptCode => {
      const dept = departments[deptCode];
      dept.subjects.forEach(sub => {
        const opt = document.createElement('option');
        opt.value = `${deptCode}|${sub.id}|${sub.name}`;
        opt.textContent = `[${deptCode}] ${sub.name}`;
        subSelect.appendChild(opt);
      });
    });

    // Populate RFID student card dropdown selection
    populateRfidStudentDropdown();

    // Tab bindings inside Simulator Workspace
    const tabs = document.querySelectorAll('.simulator-tab');
    const views = document.querySelectorAll('.simulator-view');

    tabs.forEach(tab => {
      tab.onclick = () => {
        tabs.forEach(t => t.classList.remove('active'));
        views.forEach(v => v.classList.remove('active'));

        tab.classList.add('active');
        const simId = tab.getAttribute('data-simulator');
        document.getElementById(`view-${simId}`).classList.add('active');

        // Stop previous routines
        stopAllSimulators();
        
        // Re-align layouts or start indicators
        if (simId === 'rfid') {
          updateRfidCardPreview();
        }
      };
    });

    // Set default RFID screen text
    document.getElementById('terminal-screen').innerHTML = "STANDBY<br>TAP STUDENT CARD";
    document.getElementById('terminal-led').className = "rfid-led standby";

    // Setup action buttons for Face recognition
    setupFaceSimulatorEvents();
    // Setup action buttons for QR
    setupQrSimulatorEvents();
    // Setup RFID swipes
    setupRfidSimulatorEvents();
  }

  function populateRfidStudentDropdown() {
    const rfidSelect = document.getElementById('rfid-student-select');
    rfidSelect.innerHTML = '<option value="">-- Choose Student --</option>';
    
    // Sort students alphabetically
    const sorted = [...students].sort((a,b) => a.name.localeCompare(b.name));
    sorted.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.name} (${s.dept})`;
      rfidSelect.appendChild(opt);
    });
  }

  function stopAllSimulators() {
    // 1. QR code clear
    if (qrInterval) {
      clearInterval(qrInterval);
      qrInterval = null;
    }
    document.getElementById('btn-start-qr').disabled = false;
    document.getElementById('btn-stop-qr').disabled = true;

    // 2. Camera feed stop
    if (faceCameraStream) {
      faceCameraStream.getTracks().forEach(track => track.stop());
      faceCameraStream = null;
    }
    if (faceSimulateInterval) {
      clearInterval(faceSimulateInterval);
      faceSimulateInterval = null;
    }
    if (faceCanvasAnimationId) {
      cancelAnimationFrame(faceCanvasAnimationId);
      faceCanvasAnimationId = null;
    }
    document.getElementById('btn-start-camera').disabled = false;
    document.getElementById('btn-stop-camera').disabled = true;
    document.getElementById('btn-simulate-face').disabled = true;

    // Clear face canvas box overlay
    const overlay = document.getElementById('camera-overlay');
    if (overlay) {
      const ctx = overlay.getContext('2d');
      ctx.clearRect(0, 0, overlay.width, overlay.height);
    }
    document.getElementById('scanner-detect-box').style.display = 'none';
  }

  // --- 1. FACE SCAN SIMULATION ---
  function setupFaceSimulatorEvents() {
    const startCamBtn = document.getElementById('btn-start-camera');
    const stopCamBtn = document.getElementById('btn-stop-camera');
    const simulateBtn = document.getElementById('btn-simulate-face');
    const videoMock = document.getElementById('webcam-stream');
    const logBox = document.getElementById('face-log-lines');
    const canvasOverlay = document.getElementById('camera-overlay');

    startCamBtn.onclick = async () => {
      logBox.innerHTML += `<div class="scan-feed-line info">[System] Booting webcam hardware components...</div>`;
      
      try {
        // Try requesting real media stream
        faceCameraStream = await navigator.mediaDevices.getUserMedia({ video: { width: 420, height: 280 } });
        videoMock.srcObject = faceCameraStream;
        videoMock.play();
        logBox.innerHTML += `<div class="scan-feed-line success">[System] Optical feed connected. Status: ACTIVE</div>`;
      } catch (err) {
        logBox.innerHTML += `<div class="scan-feed-line error">[Warning] Webcam blocked or unavailable. Initializing animated camera simulator stream...</div>`;
        // Fallback mockup stream using canvas animations
        videoMock.srcObject = null;
        startCanvasSimulationStream();
      }

      startCamBtn.disabled = true;
      stopCamBtn.disabled = false;
      simulateBtn.disabled = false;

      // Start custom face bounding animation handler
      initCanvasGuides();
    };

    stopCamBtn.onclick = () => {
      stopAllSimulators();
      logBox.innerHTML += `<div class="scan-feed-line">[System] Face scanner system offline.</div>`;
    };

    simulateBtn.onclick = () => {
      // Trigger a face match simulation
      simulateFaceMatch();
    };
  }

  // Generate animated background inside frame if real camera is missing
  function startCanvasSimulationStream() {
    const canvas = document.getElementById('camera-overlay');
    canvas.width = 420;
    canvas.height = 280;
    faceOverlayCtx = canvas.getContext('2d');

    let particleY = 0;
    function drawFallbackFeed() {
      if (!faceOverlayCtx || !faceCameraStream === null) {
        // Clear background
        faceOverlayCtx.fillStyle = '#090514';
        faceOverlayCtx.fillRect(0, 0, 420, 280);

        // Draw camera scanner noise grid
        faceOverlayCtx.strokeStyle = 'rgba(6, 182, 212, 0.08)';
        faceOverlayCtx.lineWidth = 1;
        for (let x = 0; x < 420; x += 20) {
          faceOverlayCtx.beginPath();
          faceOverlayCtx.moveTo(x, 0);
          faceOverlayCtx.lineTo(x, 280);
          faceOverlayCtx.stroke();
        }
        for (let y = 0; y < 280; y += 20) {
          faceOverlayCtx.beginPath();
          faceOverlayCtx.moveTo(0, y);
          faceOverlayCtx.lineTo(420, y);
          faceOverlayCtx.stroke();
        }

        // Draw camera crosshairs text
        faceOverlayCtx.fillStyle = 'rgba(6, 182, 212, 0.3)';
        faceOverlayCtx.font = '10px monospace';
        faceOverlayCtx.fillText("SIM_FEED_ONLINE // AUTO_FOCUS", 15, 20);
        faceOverlayCtx.fillText("FPS: 60 / EV: 0.0", 310, 20);

        // Draw rotating sonar effect
        const centX = 210, centY = 140;
        faceOverlayCtx.beginPath();
        faceOverlayCtx.arc(centX, centY, 90, 0, Math.PI * 2);
        faceOverlayCtx.strokeStyle = 'rgba(99, 102, 241, 0.15)';
        faceOverlayCtx.lineWidth = 2;
        faceOverlayCtx.stroke();

        faceCanvasAnimationId = requestAnimationFrame(drawFallbackFeed);
      }
    }
    drawFallbackFeed();
  }

  function initCanvasGuides() {
    // If real camera is working, setup standard overlays
    const canvas = document.getElementById('camera-overlay');
    canvas.width = 420;
    canvas.height = 280;
    const ctx = canvas.getContext('2d');

    // Run simple frame loops
    if (!faceCanvasAnimationId) {
      function runGuides() {
        if (!faceCameraStream) return;
        ctx.clearRect(0, 0, 420, 280);
        
        ctx.fillStyle = 'rgba(6, 182, 212, 0.6)';
        ctx.font = '10px monospace';
        ctx.fillText("CAM_STREAM: ACTIVE", 15, 20);
        ctx.fillText(`ISO: 800`, 350, 20);

        faceCanvasAnimationId = requestAnimationFrame(runGuides);
      }
      runGuides();
    }
  }

  function simulateFaceMatch() {
    const logBox = document.getElementById('face-log-lines');
    
    // Get subject configurations
    const activeSubVal = document.getElementById('scan-subject-select').value;
    const [deptCode, subjectId, subjectName] = activeSubVal.split('|');
    const scanDate = document.getElementById('scan-date').value;

    // Filter students belonging to this department
    const deptStudents = students.filter(s => s.dept === deptCode);
    if (deptStudents.length === 0) {
      logBox.innerHTML += `<div class="scan-feed-line error">[Scanner] Error: No students registered in ${deptCode} department.</div>`;
      return;
    }

    // Filter students who are not marked present/late yet for this subject and date
    const presentIds = logs
      .filter(l => l.date === scanDate && l.subjectId === subjectId && (l.status === 'Present' || l.status === 'Late'))
      .map(l => l.studentId);

    const absentStudents = deptStudents.filter(s => !presentIds.includes(s.id));

    if (absentStudents.length === 0) {
      logBox.innerHTML += `<div class="scan-feed-line info">[Scanner] Complete: All ${deptCode} students are checked in for this session.</div>`;
      return;
    }

    // Pick a random absent student
    const student = absentStudents[Math.floor(Math.random() * absentStudents.length)];

    // Trigger visual overlay of Face ID lock bounding box inside scanner
    const detectBox = document.getElementById('scanner-detect-box');
    const nameLabel = document.getElementById('detected-student-name');
    
    // Position box randomly around target center guides
    const xPos = 120 + Math.floor(Math.random() * 40);
    const yPos = 50 + Math.floor(Math.random() * 30);
    const size = 120 + Math.floor(Math.random() * 20);

    detectBox.style.left = `${xPos}px`;
    detectBox.style.top = `${yPos}px`;
    detectBox.style.width = `${size}px`;
    detectBox.style.height = `${size}px`;
    detectBox.style.display = 'flex';
    nameLabel.textContent = `Analyzing Face...`;

    logBox.innerHTML += `<div class="scan-feed-line">[Scanner] Analyzing feature landmarks...</div>`;
    playBeep(440, 0.1, 'sawtooth');

    setTimeout(() => {
      // Complete Match
      nameLabel.textContent = `${student.name} (MATCH: 98.4%)`;
      detectBox.style.borderColor = 'var(--success)';
      detectBox.style.boxShadow = '0 0 15px var(--success)';
      
      // Play audio beep & speech synthesis welcome
      playBeep(880, 0.2, 'sine');
      speakWelcome(student.name.split(' ')[0]);

      // Record to attendance log
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      
      // Update or create log
      recordCheckIn(scanDate, student, deptCode, subjectId, subjectName, 'Present', timeStr);
      
      logBox.innerHTML += `<div class="scan-feed-line success">[Matched] Student: ${student.name} | UID: ${student.id} checked present at ${timeStr}</div>`;
      
      // Scroll to bottom of log feed
      const scrollContainer = logBox.parentElement;
      scrollContainer.scrollTop = scrollContainer.scrollHeight;

      // Hide bounding box after 2 seconds
      setTimeout(() => {
        detectBox.style.display = 'none';
        detectBox.style.borderColor = 'var(--success)';
        detectBox.style.boxShadow = '0 0 10px var(--success)';
      }, 2000);

    }, 1500);
  }

  function recordCheckIn(date, student, deptCode, subjectId, subjectName, status, timestamp) {
    // Delete duplicate log for same student, subject, and date
    logs = logs.filter(l => !(l.date === date && l.studentId === student.id && l.subjectId === subjectId));
    
    // Add new checkin log
    logs.push({
      date: date,
      studentId: student.id,
      studentName: student.name,
      dept: deptCode,
      subjectId: subjectId,
      subjectName: subjectName,
      status: status,
      timestamp: timestamp
    });

    saveDatabase();
  }

  // --- 2. QR CODE SIMULATION ---
  function setupQrSimulatorEvents() {
    const startQrBtn = document.getElementById('btn-start-qr');
    const stopQrBtn = document.getElementById('btn-stop-qr');
    const qrImg = document.getElementById('qr-code-image');
    const logBox = document.getElementById('qr-log-lines');
    const scanCountEl = document.getElementById('qr-scanned-count');

    let qrCodeCount = 0;

    startQrBtn.onclick = () => {
      // Retrieve subject configurations
      const activeSubVal = document.getElementById('scan-subject-select').value;
      const [deptCode, subjectId, subjectName] = activeSubVal.split('|');
      const scanDate = document.getElementById('scan-date').value;

      logBox.innerHTML += `<div class="scan-feed-line info">[System] Starting attendance session for ${subjectName}...</div>`;
      
      // Generate QR Code image source using dynamic API
      const sessionKey = `ACU-${deptCode}-${subjectId}-${scanDate}-${Math.floor(Math.random() * 9000 + 1000)}`;
      qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${sessionKey}&color=0f0d22`;

      startQrBtn.disabled = true;
      stopQrBtn.disabled = false;
      
      qrRotationTimer = 15;
      document.getElementById('qr-timer-seconds').textContent = qrRotationTimer;
      qrCodeCount = 0;
      scanCountEl.textContent = qrCodeCount;

      // Start periodic QR scanner simulation loop
      qrInterval = setInterval(() => {
        qrRotationTimer--;
        
        // Refresh timer visual
        document.getElementById('qr-timer-seconds').textContent = qrRotationTimer;

        // Check if QR code needs rotation
        if (qrRotationTimer <= 0) {
          qrRotationTimer = 15;
          const rotatedKey = `ACU-${deptCode}-${subjectId}-${scanDate}-${Math.floor(Math.random() * 9000 + 1000)}`;
          qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${rotatedKey}&color=0f0d22`;
          logBox.innerHTML += `<div class="scan-feed-line info">[Security] Rotated QR security token.</div>`;
          playBeep(600, 0.05, 'triangle');
        }

        // Randomly simulate a student scanning the QR code every 3-4 seconds (30% probability per tick)
        if (Math.random() < 0.45) {
          const deptStudents = students.filter(s => s.dept === deptCode);
          if (deptStudents.length > 0) {
            // Find student not scanned yet
            const presentIds = logs
              .filter(l => l.date === scanDate && l.subjectId === subjectId && (l.status === 'Present' || l.status === 'Late'))
              .map(l => l.studentId);

            const absentStudents = deptStudents.filter(s => !presentIds.includes(s.id));
            
            if (absentStudents.length > 0) {
              const student = absentStudents[Math.floor(Math.random() * absentStudents.length)];
              
              const now = new Date();
              const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              
              // Record Check-in
              recordCheckIn(scanDate, student, deptCode, subjectId, subjectName, 'Present', timeStr);
              
              qrCodeCount++;
              scanCountEl.textContent = qrCodeCount;

              logBox.innerHTML += `<div class="scan-feed-line success">[QR Scan] ${student.name} scanned successfully at ${timeStr}</div>`;
              playBeep(880, 0.1, 'sine');
              
              // Auto-scroll
              const scrollContainer = logBox.parentElement;
              scrollContainer.scrollTop = scrollContainer.scrollHeight;
            }
          }
        }

      }, 1000);
    };

    stopQrBtn.onclick = () => {
      stopAllSimulators();
      logBox.innerHTML += `<div class="scan-feed-line">[System] Attendance session terminated. All recorded scans saved.</div>`;
    };
  }

  // --- 3. RFID virtual SWIPING NODE ---
  function setupRfidSimulatorEvents() {
    const selectEl = document.getElementById('rfid-student-select');
    const tapBtn = document.getElementById('btn-tap-rfid');
    const logBox = document.getElementById('rfid-log-lines');

    selectEl.onchange = () => {
      updateRfidCardPreview();
    };

    tapBtn.onclick = () => {
      const studentId = selectEl.value;
      if (!studentId) return;

      const student = students.find(s => s.id === studentId);
      if (!student) return;

      const activeSubVal = document.getElementById('scan-subject-select').value;
      const [deptCode, subjectId, subjectName] = activeSubVal.split('|');
      const scanDate = document.getElementById('scan-date').value;

      const led = document.getElementById('terminal-led');
      const screen = document.getElementById('terminal-screen');

      // LED feedback: Blue -> Amber/Blinking -> Green (success) or Red (error)
      led.className = "rfid-led";
      led.style.background = "#f59e0b"; // orange/processing
      led.style.boxShadow = "0 0 12px #f59e0b";
      screen.innerHTML = `CARD SWIPED<br>READING UID...`;

      playBeep(500, 0.08, 'square');

      setTimeout(() => {
        // Verify student department matching active subject class department
        if (student.dept !== deptCode) {
          // Access Denied: Wrong class department mismatch!
          led.className = "rfid-led error";
          screen.innerHTML = `ACCESS DENIED<br>WRONG CLASS DEPT`;
          logBox.innerHTML += `<div class="scan-feed-line error">[RFID Reader] Denied: Student ${student.name} is enrolled in ${student.dept}, not ${deptCode}.</div>`;
          playBeep(220, 0.35, 'sawtooth');
          
          setTimeout(() => {
            led.className = "rfid-led standby";
            screen.innerHTML = `STANDBY<br>TAP STUDENT CARD`;
          }, 3000);
          return;
        }

        // Access Granted: Check student present
        led.className = "rfid-led success";
        screen.innerHTML = `ACCESS GRANTED<br>WELCOME ${student.name.split(' ')[0].toUpperCase()}`;
        
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        recordCheckIn(scanDate, student, deptCode, subjectId, subjectName, 'Present', timeStr);
        
        logBox.innerHTML += `<div class="scan-feed-line success">[RFID Swipe] Card Tap: Student ${student.name} checked present for ${subjectName} at ${timeStr}</div>`;
        playBeep(1200, 0.15, 'sine');
        speakWelcome(student.name.split(' ')[0]);

        // Auto-scroll
        const scrollContainer = logBox.parentElement;
        scrollContainer.scrollTop = scrollContainer.scrollHeight;

        setTimeout(() => {
          led.className = "rfid-led standby";
          screen.innerHTML = `STANDBY<br>TAP STUDENT CARD`;
        }, 3000);

      }, 1000);
    };
  }

  function updateRfidCardPreview() {
    const studentId = document.getElementById('rfid-student-select').value;
    const nameEl = document.getElementById('card-student-name');
    const uidEl = document.getElementById('card-student-uid');
    const tapBtn = document.getElementById('btn-tap-rfid');

    if (!studentId) {
      nameEl.textContent = "Select a Student";
      uidEl.textContent = "UID: -- -- -- --";
      tapBtn.disabled = true;
    } else {
      const student = students.find(s => s.id === studentId);
      nameEl.textContent = student.name;
      uidEl.textContent = `UID: ${student.rfid || 'RFID-MOCK-TAG'}`;
      tapBtn.disabled = false;
    }
  }

  // --- MANUAL REGISTER VIEW CONTROLLER ---
  function renderRegisterSetup() {
    // Set date field to today if empty
    const regDateInput = document.getElementById('reg-date');
    if (!regDateInput.value) {
      regDateInput.value = new Date().toISOString().split("T")[0];
    }

    const deptSelect = document.getElementById('reg-dept-select');
    const subSelect = document.getElementById('reg-subject-select');

    // Populate subjects based on active department Selection
    function populateSubjects() {
      const deptCode = deptSelect.value;
      const dept = departments[deptCode];
      subSelect.innerHTML = '';
      
      dept.subjects.forEach(sub => {
        const opt = document.createElement('option');
        opt.value = sub.id;
        opt.textContent = sub.name;
        subSelect.appendChild(opt);
      });
    }

    deptSelect.onchange = () => {
      populateSubjects();
      renderRegisterList();
    };

    subSelect.onchange = () => {
      renderRegisterList();
    };

    regDateInput.onchange = () => {
      renderRegisterList();
    };

    // Bind search bar
    document.getElementById('reg-search').oninput = () => {
      renderRegisterList();
    };

    populateSubjects();
    renderRegisterList();

    // Setup Save Changes Button
    document.getElementById('btn-save-register').onclick = () => {
      saveRegisterOverrides();
    };
  }

  function renderRegisterList() {
    const deptCode = document.getElementById('reg-dept-select').value;
    const subjectId = document.getElementById('reg-subject-select').value;
    const dateStr = document.getElementById('reg-date').value;
    const searchVal = document.getElementById('reg-search').value.toLowerCase();

    // 1. Get all students in this department
    const deptStudents = students.filter(s => s.dept === deptCode && (
      s.name.toLowerCase().includes(searchVal) || s.id.toLowerCase().includes(searchVal)
    ));

    const tableBody = document.getElementById('register-table-body');
    tableBody.innerHTML = '';

    if (deptStudents.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-dark);">No students match filter criteria.</td></tr>`;
      return;
    }

    deptStudents.forEach(student => {
      // Find log entry for this student, subject, and date
      const logEntry = logs.find(l => l.studentId === student.id && l.subjectId === subjectId && l.date === dateStr);
      const currentStatus = logEntry ? logEntry.status : 'Absent'; // Absent by default if not recorded
      const currentSwipe = logEntry ? logEntry.timestamp : '--:--';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="font-family: monospace;">${student.id}</td>
        <td>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="width: 8px; height: 8px; border-radius: 50%; background: ${student.avatarColor}"></span>
            <strong>${student.name}</strong>
          </div>
        </td>
        <td>${student.email}</td>
        <td><span class="badge badge-${currentStatus.toLowerCase()}">${currentStatus}</span></td>
        <td>${currentSwipe}</td>
        <td>
          <div style="display: flex; gap: 4px; justify-content: center;">
            <button class="btn btn-sm ${currentStatus === 'Present' ? 'btn-success' : ''}" style="padding: 0.3rem 0.6rem; font-size: 0.75rem;" onclick="app.setTempStatus('${student.id}', 'Present')">Present</button>
            <button class="btn btn-sm ${currentStatus === 'Late' ? 'btn-primary' : ''}" style="padding: 0.3rem 0.6rem; font-size: 0.75rem;" onclick="app.setTempStatus('${student.id}', 'Late')">Late</button>
            <button class="btn btn-sm ${currentStatus === 'Absent' ? 'btn-danger' : ''}" style="padding: 0.3rem 0.6rem; font-size: 0.75rem;" onclick="app.setTempStatus('${student.id}', 'Absent')">Absent</button>
          </div>
        </td>
      `;
      tableBody.appendChild(tr);
    });
  }

  // Set transient status directly in array
  function setTempStatus(studentId, newStatus) {
    const subjectId = document.getElementById('reg-subject-select').value;
    const activeSubVal = document.getElementById('reg-subject-select');
    const subjectName = activeSubVal.options[activeSubVal.selectedIndex].text;
    
    const dateStr = document.getElementById('reg-date').value;
    const deptCode = document.getElementById('reg-dept-select').value;
    
    const student = students.find(s => s.id === studentId);

    // Delete existing log matching
    logs = logs.filter(l => !(l.studentId === studentId && l.subjectId === subjectId && l.date === dateStr));

    const now = new Date();
    const timeStr = newStatus === 'Absent' ? '--:--' : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    logs.push({
      date: dateStr,
      studentId: studentId,
      studentName: student.name,
      dept: deptCode,
      subjectId: subjectId,
      subjectName: subjectName,
      status: newStatus,
      timestamp: timeStr
    });

    playBeep(900, 0.05, 'triangle');
    renderRegisterList();
  }

  function saveRegisterOverrides() {
    saveDatabase();
    alert("Class registers successfully sync'd to server analytics database!");
  }

  // --- STUDENT DIRECTORY VIEW CONTROLLER ---
  function renderDirectory() {
    const deptFilter = document.getElementById('dir-dept-select').value;
    const searchVal = document.getElementById('dir-search').value.toLowerCase();

    const filtered = students.filter(s => 
      (deptFilter === 'ALL' || s.dept === deptFilter) && 
      (s.name.toLowerCase().includes(searchVal) || s.id.toLowerCase().includes(searchVal))
    );

    const body = document.getElementById('directory-table-body');
    body.innerHTML = '';

    if (filtered.length === 0) {
      body.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dark);">No student database records match criteria.</td></tr>`;
      return;
    }

    filtered.forEach(student => {
      const overallRate = getStudentAttendanceRate(student.id);
      
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="font-family: monospace;">${student.id}</td>
        <td>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="width: 24px; height: 24px; border-radius: 50%; background: ${student.avatarColor}; display:flex; align-items:center; justify-content:center; font-size:0.65rem; color:white; font-weight:700;">${student.name[0]}</span>
            <strong>${student.name}</strong>
          </div>
        </td>
        <td><span class="badge" style="background: rgba(255,255,255,0.05);">${student.dept}</span></td>
        <td>${student.email}</td>
        <td style="font-family: monospace; font-size: 0.8rem;">${student.rfid || '--'}</td>
        <td>
          <div style="display: flex; align-items: center; gap: 6px;">
            <strong style="color: ${overallRate < 75 ? 'var(--danger)' : 'var(--success)'}">${overallRate}%</strong>
            <span style="font-size:0.65rem; color:var(--text-muted);">rate</span>
          </div>
        </td>
        <td style="text-align: right;">
          <div style="display: flex; gap: 6px; justify-content: flex-end;">
            <button class="btn btn-sm" style="padding:0.25rem 0.5rem;" onclick="app.openEditStudentModal('${student.id}')"><i data-lucide="edit-2" style="width:12px; height:12px;"></i></button>
            <button class="btn btn-sm btn-danger" style="padding:0.25rem 0.5rem;" onclick="app.deleteStudent('${student.id}')"><i data-lucide="trash-2" style="width:12px; height:12px;"></i></button>
          </div>
        </td>
      `;
      body.appendChild(tr);
    });

    lucide.createIcons();
  }

  // --- CRUD STUDENTS ---
  function openAddStudentModal() {
    document.getElementById('modal-title').textContent = "Add New Student";
    document.getElementById('form-action').value = "ADD";
    document.getElementById('student-id-input').value = "";
    document.getElementById('student-id-input').disabled = false;
    document.getElementById('student-name-input').value = "";
    document.getElementById('student-email-input').value = "";
    document.getElementById('student-rfid-input').value = `RFID-${Math.floor(Math.random() * 9000 + 1000)}-${String.fromCharCode(65 + Math.floor(Math.random() * 26))}`;
    
    document.getElementById('student-modal').classList.add('active');
  }

  function openEditStudentModal(studentId) {
    const student = students.find(s => s.id === studentId);
    if (!student) return;

    document.getElementById('modal-title').textContent = "Edit Student Profile";
    document.getElementById('form-action').value = "EDIT";
    document.getElementById('student-id-input').value = student.id;
    document.getElementById('student-id-input').disabled = true;
    document.getElementById('student-name-input').value = student.name;
    document.getElementById('student-dept-input').value = student.dept;
    document.getElementById('student-email-input').value = student.email;
    document.getElementById('student-rfid-input').value = student.rfid;

    document.getElementById('student-modal').classList.add('active');
  }

  function deleteStudent(studentId) {
    if (confirm(`Are you sure you want to delete student ${studentId}? All matching attendance logs will be purged.`)) {
      students = students.filter(s => s.id !== studentId);
      logs = logs.filter(l => l.studentId !== studentId);
      saveDatabase();
      renderDirectory();
      playBeep(300, 0.15, 'sawtooth');
    }
  }

  function setupDirectoryModalEvents() {
    const modal = document.getElementById('student-modal');
    const closeBtn = document.getElementById('modal-close');
    const cancelBtn = document.getElementById('modal-cancel-btn');
    const form = document.getElementById('student-form');

    document.getElementById('btn-add-student').onclick = openAddStudentModal;
    
    const closeModal = () => modal.classList.remove('active');
    closeBtn.onclick = closeModal;
    cancelBtn.onclick = closeModal;

    form.onsubmit = (e) => {
      e.preventDefault();
      
      const action = document.getElementById('form-action').value;
      const sId = document.getElementById('student-id-input').value;
      const sName = document.getElementById('student-name-input').value;
      const sDept = document.getElementById('student-dept-input').value;
      const sEmail = document.getElementById('student-email-input').value;
      const sRfid = document.getElementById('student-rfid-input').value;

      if (action === 'ADD') {
        // Validate duplicate enrollment code
        if (students.some(s => s.id === sId)) {
          alert("Error: Enrollment ID already exists in register!");
          return;
        }

        const colors = ["#4f46e5", "#06b6d4", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#3b82f6", "#ef4444", "#14b8a6", "#f97316"];
        const randomColor = colors[Math.floor(Math.random() * colors.length)];

        students.push({
          id: sId,
          name: sName,
          dept: sDept,
          email: sEmail,
          rfid: sRfid,
          avatarColor: randomColor
        });
      } else {
        // EDIT Mode
        const index = students.findIndex(s => s.id === sId);
        if (index !== -1) {
          students[index].name = sName;
          students[index].dept = sDept;
          students[index].email = sEmail;
          students[index].rfid = sRfid;
        }
      }

      saveDatabase();
      closeModal();
      renderDirectory();
      playBeep(1000, 0.15, 'sine');
    };

    // Bind filters
    document.getElementById('dir-dept-select').onchange = renderDirectory;
    document.getElementById('dir-search').oninput = renderDirectory;
  }

  // --- ANALYTICS & REPORTS VIEW CONTROLLER ---
  function renderAnalyticsReports() {
    // 1. Populate Risk List
    const riskContainer = document.getElementById('at-risk-list');
    riskContainer.innerHTML = '';
    
    const riskStudents = getAtRiskStudents();
    
    if (riskStudents.length === 0) {
      riskContainer.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 2rem;">No students are currently at attendance risk (&gt;75%).</div>`;
    } else {
      riskStudents.slice(0, 5).forEach(student => {
        const item = document.createElement('div');
        item.className = 'at-risk-item';
        item.innerHTML = `
          <div class="at-risk-student">
            <span style="width: 24px; height: 24px; border-radius: 50%; background: ${student.avatarColor}; display:flex; align-items:center; justify-content:center; font-size:0.65rem; color:white; font-weight:700;">${student.name[0]}</span>
            <div>
              <div style="font-size: 0.85rem; font-weight:600;">${student.name}</div>
              <div style="font-size: 0.7rem; color: var(--text-muted);">${student.id} (${student.dept})</div>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 1rem;">
            <span class="at-risk-rate">${student.rate}%</span>
            <button class="btn btn-sm" style="padding:0.25rem 0.5rem; font-size:0.7rem;" onclick="app.sendWarningEmail('${student.id}')"><i data-lucide="mail" style="width:12px; height:12px; margin-right:4px;"></i> Alert</button>
          </div>
        `;
        riskContainer.appendChild(item);
      });
    }

    // 2. Render Dept Bar Chart comparison
    renderDeptBarChart();

    // 3. Render Query table report list
    populateReportTableDropdowns();
    renderReportLogs();
  }

  function renderDeptBarChart() {
    if (deptBarChartInstance) deptBarChartInstance.destroy();

    const deptRates = {};
    Object.keys(departments).forEach(deptCode => {
      const deptLogs = logs.filter(l => l.dept === deptCode);
      if (deptLogs.length === 0) {
        deptRates[deptCode] = 100;
      } else {
        const present = deptLogs.filter(l => l.status === 'Present' || l.status === 'Late').length;
        deptRates[deptCode] = Math.round((present / deptLogs.length) * 100);
      }
    });

    const ctx = document.getElementById('dept-bar-chart').getContext('2d');
    deptBarChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: Object.keys(departments).map(code => departments[code].name.split(' ')[0]),
        datasets: [{
          data: Object.values(deptRates),
          backgroundColor: ['rgba(99, 102, 241, 0.65)', 'rgba(6, 182, 212, 0.65)', 'rgba(16, 185, 129, 0.65)', 'rgba(245, 158, 11, 0.65)'],
          borderColor: ['#6366f1', '#06b6d4', '#10b981', '#f59e0b'],
          borderWidth: 1.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          y: {
            min: 50,
            max: 100,
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: { color: '#9ca3af' }
          },
          x: {
            grid: { display: false },
            ticks: { color: '#9ca3af' }
          }
        }
      }
    });
  }

  function populateReportTableDropdowns() {
    const subSelect = document.getElementById('rep-subject-select');
    const currentSelVal = subSelect.value;
    subSelect.innerHTML = '<option value="ALL">All Subjects</option>';

    Object.keys(departments).forEach(deptCode => {
      departments[deptCode].subjects.forEach(sub => {
        const opt = document.createElement('option');
        opt.value = sub.id;
        opt.textContent = `[${deptCode}] ${sub.name}`;
        subSelect.appendChild(opt);
      });
    });

    if (currentSelVal) {
      subSelect.value = currentSelVal;
    }
  }

  function renderReportLogs() {
    const dept = document.getElementById('rep-dept-select').value;
    const subject = document.getElementById('rep-subject-select').value;
    const status = document.getElementById('rep-status-select').value;
    const searchVal = document.getElementById('rep-search').value.toLowerCase();

    // Filter logs
    const filteredLogs = logs.filter(l => 
      (dept === 'ALL' || l.dept === dept) && 
      (subject === 'ALL' || l.subjectId === subject) &&
      (status === 'ALL' || l.status === status) &&
      (l.studentName.toLowerCase().includes(searchVal) || l.studentId.toLowerCase().includes(searchVal))
    ).sort((a,b) => b.date.localeCompare(a.date));

    const body = document.getElementById('reports-table-body');
    body.innerHTML = '';

    if (filteredLogs.length === 0) {
      body.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dark);">No log entries match criteria.</td></tr>`;
      return;
    }

    filteredLogs.forEach(log => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="font-family: monospace;">${log.date}</td>
        <td style="font-family: monospace;">${log.studentId}</td>
        <td><strong>${log.studentName}</strong></td>
        <td><span class="badge" style="background: rgba(255,255,255,0.05);">${log.dept}</span></td>
        <td>${log.subjectName}</td>
        <td><span class="badge badge-${log.status.toLowerCase()}">${log.status}</span></td>
        <td>${log.timestamp}</td>
      `;
      body.appendChild(tr);
    });

    lucide.createIcons();
  }

  function setupReportFilterEvents() {
    document.getElementById('rep-dept-select').onchange = renderReportLogs;
    document.getElementById('rep-subject-select').onchange = renderReportLogs;
    document.getElementById('rep-status-select').onchange = renderReportLogs;
    document.getElementById('rep-search').oninput = renderReportLogs;
    
    // Bind CSV Export
    document.getElementById('btn-export-csv').onclick = exportToCSV;

    // Send Warning to all
    document.getElementById('btn-email-all-risk').onclick = () => {
      const risk = getAtRiskStudents();
      if (risk.length === 0) {
        alert("Success: No students are currently under the 75% critical limit.");
        return;
      }
      if (confirm(`Send formal attendance warning emails to all ${risk.length} students currently at risk?`)) {
        risk.forEach(s => sendWarningEmail(s.id, false));
        alert(`Success: Sent out automated warning emails and parental dashboard alerts to ${risk.length} students!`);
      }
    };
  }

  function sendWarningEmail(studentId, showAlert = true) {
    const student = students.find(s => s.id === studentId);
    if (!student) return;

    const rate = getStudentAttendanceRate(studentId);
    const emailSubject = `URGENT: Low Attendance Notice - ${student.name}`;
    const emailBody = `
      Dear ${student.name},
      
      Our records indicate that your overall attendance rate has dropped to ${rate}%, which is below the mandatory university threshold of 75%.
      
      Please contact the department office immediately to regularize your attendance records and avoid academic penalties.
      
      Sincerely,
      Academic Administration Office,
      College Council System.
    `;

    console.log(`Sending warning alert notification: To: ${student.email}\nSubject: ${emailSubject}\nBody: ${emailBody}`);
    playBeep(980, 0.25, 'sine');
    
    if (showAlert) {
      alert(`Warning Alert Sent!\n\nTo: ${student.email}\nAttendance: ${rate}%\n\nNotification sent to student email and logged in system registry.`);
    }
  }

  function exportToCSV() {
    const dept = document.getElementById('rep-dept-select').value;
    const subject = document.getElementById('rep-subject-select').value;
    const status = document.getElementById('rep-status-select').value;
    const searchVal = document.getElementById('rep-search').value.toLowerCase();

    // Filtered Logs
    const filteredLogs = logs.filter(l => 
      (dept === 'ALL' || l.dept === dept) && 
      (subject === 'ALL' || l.subjectId === subject) &&
      (status === 'ALL' || l.status === status) &&
      (l.studentName.toLowerCase().includes(searchVal) || l.studentId.toLowerCase().includes(searchVal))
    ).sort((a,b) => b.date.localeCompare(a.date));

    if (filteredLogs.length === 0) {
      alert("No records to export.");
      return;
    }

    // Build CSV Content
    let csv = "Date,Student ID,Student Name,Department,Subject,Status,Timestamp\n";
    filteredLogs.forEach(log => {
      csv += `"${log.date}","${log.studentId}","${log.studentName}","${log.dept}","${log.subjectName}","${log.status}","${log.timestamp}"\n`;
    });

    // Create Download Link
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `attendance_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    playBeep(1100, 0.15, 'sine');
  }

  // --- DYNAMIC NOTIFICATIONS ---
  function setupNotificationBell() {
    const trigger = document.getElementById('notification-trigger');
    trigger.onclick = () => {
      const risk = getAtRiskStudents().length;
      alert(`System Notifications Summary:\n\n- ${risk} students have dropped below the 75% required attendance limit.\n- Automated Face Recognition and RFID logging channels are standing by.\n- Last database backup completed successfully.`);
      playBeep(1000, 0.05, 'triangle');
    };
  }

  // Bind Dashboard Select Change (dynamic chart filters)
  function setupDashboardEvents() {
    document.getElementById('trend-dept-select').onchange = () => {
      const targetDate = getLatestLogDate();
      renderDashboardCharts(targetDate);
    };
  }

  // --- INITIALIZE APPLICATION MODULE ---
  function init() {
    console.log("AcuAttend Application bootstrapping...");
    initDatabase();
    startClock();
    initRouting();
    
    // Bind page-specific event listeners
    setupDashboardEvents();
    setupDirectoryModalEvents();
    setupReportFilterEvents();
    setupNotificationBell();

    // Default load: Dashboard
    renderDashboard();
    
    // Initialize icons
    lucide.createIcons();
    console.log("AcuAttend Ready.");
  }

  return {
    init: init,
    navigateTo: navigateTo,
    setTempStatus: setTempStatus,
    openEditStudentModal: openEditStudentModal,
    deleteStudent: deleteStudent,
    sendWarningEmail: sendWarningEmail
  };

})();

// Bootstrap app once loaded
window.addEventListener('DOMContentLoaded', () => {
  app.init();
});
