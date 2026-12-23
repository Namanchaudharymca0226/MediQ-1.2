/* =========================================================
   MediQ — Advanced Healthcare Operating System
   100% Client-Side JavaScript Architecture (Zero Python/Backend Dependency)
   Storage Model:
     localStorage   → mq_users, mq_doctors, mq_tokens, mq_active_doc
     sessionStorage → mq_session (current authenticated user/doctor)
   ========================================================= */

/* ── Web Audio Synthesizer (Zero MP3 Dependencies) ───────── */
let mqAudioCtx = null;
let mqSoundEnabled = true;

function mqPlayHospitalChime() {
  if (!mqSoundEnabled) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!mqAudioCtx) mqAudioCtx = new AudioContext();
    if (mqAudioCtx.state === 'suspended') mqAudioCtx.resume();

    const now = mqAudioCtx.currentTime;
    
    // Classic 3-tone hospital chime: G4 (392Hz) -> C5 (523Hz) -> E5 (659Hz)
    const tones = [
      { freq: 392.00, time: 0.00, dur: 0.35 },
      { freq: 523.25, time: 0.28, dur: 0.38 },
      { freq: 659.25, time: 0.56, dur: 0.65 }
    ];

    tones.forEach(t => {
      const osc = mqAudioCtx.createOscillator();
      const gain = mqAudioCtx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(t.freq, now + t.time);

      gain.gain.setValueAtTime(0.001, now + t.time);
      gain.gain.exponentialRampToValueAtTime(0.25, now + t.time + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t.time + t.dur);

      osc.connect(gain);
      gain.connect(mqAudioCtx.destination);

      osc.start(now + t.time);
      osc.stop(now + t.time + t.dur);
    });
  } catch (e) {
    console.warn('Audio chime note:', e);
  }
}

/* ── Toast Notification System ────────────────────────────── */
function mqShowToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = 'toast-message';
  
  const icon = type === 'success' ? '✓' : type === 'urgent' ? '🚨' : '🔔';
  toast.innerHTML = `<span style="font-size:1.1rem;">${icon}</span><span>${message}</span>`;
  
  if (type === 'urgent') toast.style.borderColor = 'var(--danger)';
  if (type === 'success') toast.style.borderColor = 'var(--success)';

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

/* ── Storage Utilities ────────────────────────────────────── */
function mqGetItem(key, fallback) {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch (e) {
    return fallback;
  }
}

function mqSetItem(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch(e) {}
}

function mqGetSession() {
  return window.MediQAuth ? window.MediQAuth.getSession() : null;
}

function mqSetSession(obj) {
  if (window.MediQAuth) {
    window.MediQAuth.login(obj);
    return;
  }
  sessionStorage.setItem('mq_session', JSON.stringify(obj));
  localStorage.setItem('mq_session', JSON.stringify(obj));
}

function mqClearSession() {
  if (window.MediQAuth) {
    return window.MediQAuth.logout();
  }
  sessionStorage.removeItem('mq_session');
  localStorage.removeItem('mq_session');
  return Promise.resolve();
}

function mqGetUsers()   { return mqGetItem('mq_users', []); }
function mqGetDoctors() { return mqGetItem('mq_doctors', []); }
function mqGetTokens()  { return mqGetItem('mq_tokens', []); }
function mqSaveTokens(t){ mqSetItem('mq_tokens', t); }

function mqIsValidEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val).trim());
}

function mqIsValidPhone(val) {
  return /^[0-9]{10}$/.test(String(val).replace(/\D/g, ''));
}

function mqTodayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function mqTodayFormatted() {
  const d = new Date();
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/* ── Node.js Backend API Client ───────────────────────────── */
const mqApi = {
  // When running on localhost:3000 or via server.js, relative URL works; fallback to :3000 if opened locally via file:// or another port
  baseUrl: (typeof window !== 'undefined' && window.location.port === '3000') 
    ? '' 
    : (typeof window !== 'undefined' && window.location.hostname ? `${window.location.protocol === 'https:' ? 'https:' : 'http:'}//${window.location.hostname || 'localhost'}:3000` : 'http://localhost:3000'),
  isOnline: false,

  async checkHealth() {
    try {
      const res = await fetch(`${this.baseUrl}/api/health`, { method: 'GET' });
      if (res.ok) {
        this.isOnline = true;
        return true;
      }
    } catch (e) {
      this.isOnline = false;
    }
    return false;
  },

  async getDoctors() {
    try {
      const res = await fetch(`${this.baseUrl}/api/doctors`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          mqSetItem('mq_doctors', json.data);
          this.isOnline = true;
          return json.data;
        }
      }
    } catch (e) {}
    return mqGetItem('mq_doctors', []);
  },

  async getUsers() {
    const res = await fetch(`${this.baseUrl}/api/users`);
    if (!res.ok) throw new Error(`Patient search request failed (${res.status}).`);

    const json = await res.json();
    if (!json.success || !Array.isArray(json.data)) {
      throw new Error('The patient search response was invalid.');
    }

    const withoutMedicalData = user => {
      const {
        password, medicalProfile, medicalHistory, allergies, conditions,
        medications, documents, bloodGroup, blood, ...safeUser
      } = user;
      return safeUser;
    };
    const userKey = user => {
      const email = String(user.email || '').trim().toLowerCase();
      if (email) return `email:${email}`;
      const phone = String(user.phone || '').replace(/\D/g, '');
      const name = String(user.name || '').trim().toLowerCase();
      return phone ? `phone:${phone}` : `name:${name}`;
    };
    const users = new Map(mqGetUsers().map(user => {
      const safeUser = withoutMedicalData(user);
      return [userKey(safeUser), safeUser];
    }));
    json.data.forEach(user => {
      const safeUser = withoutMedicalData(user);
      const key = userKey(safeUser);
      users.set(key, { ...users.get(key), ...safeUser });
    });
    const firebasePatients = await window.MediQFirebase.getPatientsForDoctor();
    firebasePatients.forEach(user => {
      const key = userKey(user);
      users.set(key, { ...users.get(key), ...user, role: 'patient' });
    });
    const mergedUsers = [...users.values()];
    mqSetItem('mq_users', mergedUsers);
    this.isOnline = true;
    return mergedUsers;
  },

  async getTokens(query = {}) {
    try {
      const qs = new URLSearchParams(query).toString();
      const res = await fetch(`${this.baseUrl}/api/tokens${qs ? '?' + qs : ''}`, {
        headers: this.getAuthHeaders()
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          mqSetItem('mq_tokens', json.data);
          this.isOnline = true;
          return json.data;
        }
      }
    } catch (e) {}
    if (window.MediQAuth?.getSession()?.role === 'patient') return [];
    return mqGetItem('mq_tokens', []);
  },

  getAuthHeaders() {
    const session = window.MediQAuth?.getSession() || mqGetSession() || {};
    const headers = {};
    if (session.role) headers['x-mediq-role'] = String(session.role);
    if (session.email) headers['x-mediq-email'] = String(session.email).trim().toLowerCase();
    if (session.uid || session.id) headers['x-mediq-uid'] = String(session.uid || session.id);
    if (session.name) headers['x-mediq-name'] = String(session.name).trim();
    if (session.role === 'doctor') {
      if (session.id) headers['x-mediq-doctor-id'] = String(session.id);
      if (session.name) headers['x-mediq-doctor-name'] = String(session.name);
    }
    return headers;
  },

  async getAppointmentHistory(patientEmail) {
    if (!patientEmail) throw new Error('Patient email is required to load appointment history.');

    const query = new URLSearchParams({ patientEmail }).toString();
    const res = await fetch(`${this.baseUrl}/api/appointments/history?${query}`, {
      headers: this.getAuthHeaders()
    });
    if (!res.ok) throw new Error(`Appointment history request failed (${res.status}).`);

    const json = await res.json();
    if (!json.success || !Array.isArray(json.data)) {
      throw new Error('The appointment history response was invalid.');
    }

    this.isOnline = true;
    return json.data;
  },

  async getLastAppointment(patientEmail) {
    const query = patientEmail ? `?${new URLSearchParams({ patientEmail }).toString()}` : '';
    const res = await fetch(`${this.baseUrl}/api/patients/me/appointments/last${query}`, {
      headers: this.getAuthHeaders()
    });
    if (!res.ok) throw new Error(`Last appointment request failed (${res.status}).`);
    const json = await res.json();
    if (!json.success) throw new Error(json.message || 'Unable to load last appointment.');
    return json.data || null;
  },

  async downloadPrescriptionPdf(prescriptionId, fallbackFilename = 'Prescription.pdf') {
    const res = await fetch(`${this.baseUrl}/api/prescriptions/${encodeURIComponent(prescriptionId)}/pdf`, {
      headers: this.getAuthHeaders()
    });
    if (!res.ok) {
      let message = `Unable to download PDF (${res.status}).`;
      try {
        const errJson = await res.json();
        if (errJson?.message) message = errJson.message;
      } catch (_) {}
      throw new Error(message);
    }

    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const filename = match ? match[1] : fallbackFilename;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  async createToken(tokenData) {
    try {
      const res = await fetch(`${this.baseUrl}/api/tokens`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tokenData)
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.token) {
          this.isOnline = true;
          return json.token;
        }
      }
    } catch (e) {}
    return null;
  },

  async callNext(doctorName, dept) {
    try {
      const res = await fetch(`${this.baseUrl}/api/tokens/call-next`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doctorName, dept })
      });
      if (res.ok) {
        this.isOnline = true;
        return await res.json();
      }
    } catch (e) {}
    return null;
  },

  async updateToken(code, updates) {
    try {
      const res = await fetch(`${this.baseUrl}/api/tokens/${encodeURIComponent(code)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        this.isOnline = true;
        return await res.json();
      }
    } catch (e) {}
    return null;
  },

  async registerUser(userData) {
    try {
      const res = await fetch(`${this.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData)
      });
      return await res.json();
    } catch (e) {
      return { success: false, message: 'Could not connect to backend server.' };
    }
  },

  async loginUser(credentials) {
    try {
      const res = await fetch(`${this.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials)
      });
      return await res.json();
    } catch (e) {
      return { success: false, message: 'Could not connect to backend server.' };
    }
  },

  async forgotPassword(email) {
    try {
      const res = await fetch(`${this.baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      return await res.json();
    } catch (e) {
      return { success: false, message: 'Could not connect to backend server.' };
    }
  },

  async updateProfile(email, updates) {
    try {
      const res = await fetch(`${this.baseUrl}/api/users/${encodeURIComponent(email)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      return await res.json();
    } catch (e) {
      return { success: false, message: 'Could not connect to backend server.' };
    }
  },

  async updateDoctorStatus(doctorId, status) {
    try {
      const res = await fetch(`${this.baseUrl}/api/doctors/${encodeURIComponent(doctorId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      return await res.json();
    } catch (e) {}
    return null;
  }
};
window.MediQApi = mqApi;

// Initial Sync from Node.js backend
async function mqSyncFromBackend() {
  const healthy = await mqApi.checkHealth();
  if (healthy) {
    console.log('✅ Connected to MediQ Node.js backend API');
    await Promise.all([
      mqApi.getDoctors(),
      mqApi.getTokens()
    ]);
    // Refresh currently loaded view with synchronized backend data
    if (location.pathname.includes('doctor-dashboard') && typeof window.mqRefreshDoctorView === 'function') {
      window.mqRefreshDoctorView();
    } else if (location.pathname.includes('my-token')) {
      mqInitMyToken();
    } else if (location.pathname.includes('dashboard')) {
      mqInitDashboard();
    }
  }
}

// Background Queue Polling for Real-Time Multi-Tab / Multi-Device Sync
function mqStartQueuePolling() {
  const isQueuePage = location.pathname.includes('doctor-dashboard') || 
                      location.pathname.includes('my-token') || 
                      location.pathname.includes('dashboard');
  if (!isQueuePage) return;

  setInterval(async () => {
    try {
      const freshTokens = await mqApi.getTokens();
      if (freshTokens && Array.isArray(freshTokens)) {
        if (location.pathname.includes('doctor-dashboard') && typeof window.mqRefreshDoctorView === 'function') {
          window.mqRefreshDoctorView();
        } else if (location.pathname.includes('my-token')) {
          mqInitMyToken();
        } else if (location.pathname.includes('dashboard')) {
          mqInitDashboard();
        }
      }
    } catch (e) {}
  }, 4000);
}

/* ── Initial Data Seeding ─────────────────────────────────── */
function mqSeedData() {
  // 1. Seed doctors
  const existingDocs = mqGetDoctors();
  if (!existingDocs || existingDocs.length === 0) {
    const seedDocs = [
      { id:'DR-004', name:'Dr. Rohan Verma',   email:'rohan.verma@mediq.in',   dept:'General Medicine', spec:'Internal Medicine & Critical Care', exp:8,  license:'MCI-101556', hours:'08:00 – 14:00', room:'101', rating:4.8, initials:'RV', color:'c4', password:'doctor123' },
      { id:'DR-001', name:'Dr. Anjali Rao',    email:'anjali.rao@mediq.in',    dept:'Cardiology',       spec:'Interventional Cardiology',         exp:14, license:'MCI-204831', hours:'10:00 – 16:00', room:'204', rating:4.9, initials:'AR', color:'c1', password:'doctor123' },
      { id:'DR-002', name:'Dr. Sameer Khanna', email:'sameer.khanna@mediq.in', dept:'Orthopaedics',     spec:'Joint Replacement & Sports Med',    exp:11, license:'MCI-119024', hours:'09:00 – 13:00', room:'118', rating:4.8, initials:'SK', color:'c2', password:'doctor123' },
      { id:'DR-003', name:'Dr. Meera Iyer',    email:'meera.iyer@mediq.in',    dept:'Pediatrics',       spec:'Neonatology & Growth Pediatrics',   exp:9,  license:'MCI-302770', hours:'11:00 – 17:00', room:'302', rating:5.0, initials:'MI', color:'c3', password:'doctor123' },
      { id:'DR-005', name:'Dr. Nisha Pillai',  email:'nisha.pillai@mediq.in',  dept:'Dermatology',      spec:'Clinical & Aesthetic Dermatology',  exp:8,  license:'MCI-210341', hours:'12:00 – 18:00', room:'210', rating:4.9, initials:'NP', color:'c5', password:'doctor123' },
      { id:'DR-006', name:'Dr. Arjun Kapoor',  email:'arjun.kapoor@mediq.in',  dept:'Neurology',        spec:'Epilepsy & Neuro-Therapeutics',     exp:12, license:'MCI-305129', hours:'14:00 – 19:00', room:'305', rating:4.8, initials:'AK', color:'c6', password:'doctor123' },
    ];
    mqSetItem('mq_doctors', seedDocs);
  }

  // 2. Seed initial users
  const existingUsers = mqGetUsers();
  if (!existingUsers || existingUsers.length === 0) {
    const seedUsers = [
      {
        role: 'patient',
        name: 'Aditi Sharma',
        email: 'aditi@example.com',
        phone: '9876543210',
        age: '28',
        gender: 'Female',
        password: 'password123',
        joined: new Date().toISOString()
      },
      {
        role: 'patient',
        name: 'Aditi Sharma',
        email: 'you@example.com',
        phone: '9876543210',
        age: '28',
        gender: 'Female',
        password: 'password123',
        joined: new Date().toISOString()
      }
    ];
    mqSetItem('mq_users', seedUsers);
  }

  // 3. Seed initial tokens (with real clinical context)
  const existingTokens = mqGetTokens();
  if (!existingTokens || existingTokens.length === 0) {
    const seedTokens = [
      {
        code: 'G-231',
        patientName: 'Aditi Sharma',
        patientEmail: 'aditi@example.com',
        patientPhone: '9876543210',
        doctor: 'Dr. Rohan Verma',
        doctorName: 'Dr. Rohan Verma',
        dept: 'General Medicine',
        date: mqTodayFormatted(),
        prefDate: mqTodayFormatted(),
        status: 'In Consultation',
        reason: 'High fever, sore throat and dry cough for 3 days',
        priority: 'Normal',
        vitals: { age: '28', gender: 'F', blood: 'O+', bp: '120/80', spo2: '99%' },
        createdAt: new Date(Date.now() - 3600000).toISOString()
      },
      {
        code: 'G-232',
        patientName: 'Vikram Sengupta',
        patientEmail: 'vikram.s@example.com',
        patientPhone: '9811223344',
        doctor: 'Dr. Rohan Verma',
        doctorName: 'Dr. Rohan Verma',
        dept: 'General Medicine',
        date: mqTodayFormatted(),
        prefDate: mqTodayFormatted(),
        status: 'Waiting',
        reason: 'Severe migraine, nausea & photophobia',
        priority: 'Urgent',
        vitals: { age: '34', gender: 'M', blood: 'B+', bp: '135/88', spo2: '98%' },
        createdAt: new Date(Date.now() - 2400000).toISOString()
      },
      {
        code: 'G-233',
        patientName: 'Sunita Mehra',
        patientEmail: 'sunita.m@example.com',
        patientPhone: '9822334455',
        doctor: 'Dr. Rohan Verma',
        doctorName: 'Dr. Rohan Verma',
        dept: 'General Medicine',
        date: mqTodayFormatted(),
        prefDate: mqTodayFormatted(),
        status: 'Waiting',
        reason: 'Diabetes routine 3-month follow-up review',
        priority: 'Normal',
        vitals: { age: '52', gender: 'F', blood: 'A+', bp: '128/82', spo2: '97%' },
        createdAt: new Date(Date.now() - 1800000).toISOString()
      },
      {
        code: 'G-234',
        patientName: 'Devansh Roy',
        patientEmail: 'devansh.r@example.com',
        patientPhone: '9833445566',
        doctor: 'Dr. Rohan Verma',
        doctorName: 'Dr. Rohan Verma',
        dept: 'General Medicine',
        date: mqTodayFormatted(),
        prefDate: mqTodayFormatted(),
        status: 'Waiting',
        reason: 'Acute abdominal cramping after food',
        priority: 'Normal',
        vitals: { age: '24', gender: 'M', blood: 'AB+', bp: '118/76', spo2: '99%' },
        createdAt: new Date(Date.now() - 1200000).toISOString()
      },
      {
        code: 'C-104',
        patientName: 'Rajesh Kulkarni',
        patientEmail: 'rajesh.k@example.com',
        patientPhone: '9844556677',
        doctor: 'Dr. Anjali Rao',
        doctorName: 'Dr. Anjali Rao',
        dept: 'Cardiology',
        date: mqTodayFormatted(),
        prefDate: mqTodayFormatted(),
        status: 'Waiting',
        reason: 'Mild chest tightness upon climbing stairs',
        priority: 'Urgent',
        vitals: { age: '61', gender: 'M', blood: 'O+', bp: '142/90', spo2: '96%' },
        createdAt: new Date(Date.now() - 3000000).toISOString()
      },
      {
        code: 'O-058',
        patientName: 'Kavita Nair',
        patientEmail: 'kavita.n@example.com',
        patientPhone: '9855667788',
        doctor: 'Dr. Sameer Khanna',
        doctorName: 'Dr. Sameer Khanna',
        dept: 'Orthopaedics',
        date: mqTodayFormatted(),
        prefDate: mqTodayFormatted(),
        status: 'Waiting',
        reason: 'Right knee acute twist injury during badminton',
        priority: 'Normal',
        vitals: { age: '31', gender: 'F', blood: 'B+', bp: '115/75', spo2: '99%' },
        createdAt: new Date(Date.now() - 2000000).toISOString()
      },
      {
        code: 'G-229',
        patientName: 'Preeti Deshmukh',
        patientEmail: 'preeti.d@example.com',
        patientPhone: '9866778899',
        doctor: 'Dr. Rohan Verma',
        doctorName: 'Dr. Rohan Verma',
        dept: 'General Medicine',
        date: mqTodayFormatted(),
        prefDate: mqTodayFormatted(),
        status: 'Done',
        reason: 'Seasonal allergy & sinus congestion',
        prescription: {
          doctor: 'Dr. Rohan Verma',
          dept: 'General Medicine',
          diagnosis: 'Allergic Sinusitis',
          medicines: [
            { name: 'Tab. Cetirizine', dose: '10 mg', freq: '0-0-1', dur: '5 days', inst: 'Bedtime' },
            { name: 'Fluticasone Nasal Spray', dose: '50 mcg', freq: '1-0-1', dur: '10 days', inst: '1 puff per nostril' }
          ],
          labs: ['Complete Blood Count (CBC)'],
          advice: 'Steam inhalation twice daily. Avoid dusty environments.',
          followup: 'After 7 days'
        },
        createdAt: new Date(Date.now() - 7200000).toISOString()
      }
    ];
    mqSaveTokens(seedTokens);
  }
}

/* ── Token Code Generator ─────────────────────────────────── */
function mqGenerateTokenCode(dept) {
  const prefix = (dept && dept.length ? dept.charAt(0) : 'G').toUpperCase();
  const tokens = mqGetTokens();
  let num = 230 + tokens.length + 1;
  let code = `${prefix}-${num}`;
  while (tokens.some(t => t.code === code)) {
    num++;
    code = `${prefix}-${num}`;
  }
  return code;
}

/* ── Scroll Hide / Reveal Navbar ─────────────────────────── */
function mqInitScrollNavbar() {
  let lastScrollY = window.pageYOffset || document.documentElement.scrollTop;
  const navbar = document.querySelector('.navbar');
  if(!navbar) return;

  window.addEventListener('scroll', function() {
    const currentScrollY = window.pageYOffset || document.documentElement.scrollTop;
    if(currentScrollY < 0) return;

    if(currentScrollY > lastScrollY && currentScrollY > 60) {
      // User scrolling down -> hide navbar
      navbar.classList.add('nav-hidden');
      document.querySelector('.nav-links')?.classList.remove('open');
    } else if(currentScrollY < lastScrollY) {
      // User scrolling up -> reveal navbar
      navbar.classList.remove('nav-hidden');
    }
    lastScrollY = currentScrollY <= 0 ? 0 : currentScrollY;
  }, { passive: true });
}

/* ── Role-Based Route Privacy Guard ──────────────────────── */
function mqRoleGuard() {
  if (window.MediQAuth && !window.MediQAuth.guardCurrentPage()) return false;
  const session = mqGetSession();

  // Show pending toast notice if redirected from a previous guard check
  const pendingNotice = sessionStorage.getItem('mq_auth_notice');
  if (pendingNotice) {
    sessionStorage.removeItem('mq_auth_notice');
    setTimeout(() => {
      mqShowToast(pendingNotice, 'urgent');
    }, 250);
  }

  return true;
}

/* ── Global Navbar Rendering with Role Privacy & Correct Layout ── */
function mqRenderNav() {
  const session = mqGetSession();
  const isLoggedIn = Boolean(session && session.name);
  document.querySelectorAll('[data-cta-logged-out]').forEach(button => {
    button.hidden = isLoggedIn;
  });
  const ctaLoggedInButton = document.querySelector('[data-cta-logged-in]');
  if (ctaLoggedInButton) ctaLoggedInButton.hidden = !isLoggedIn;
  const ctaSubtitle = document.getElementById('home-cta-subtitle');
  if (ctaSubtitle) {
    ctaSubtitle.textContent = isLoggedIn
      ? 'Pick a doctor, grab your token, and skip the waiting room.'
      : 'Register once, and every future visit starts with a token — not a queue.';
  }

  const navCta  = document.querySelector('.nav-cta');
  const navLinksUl = document.querySelector('.nav-links');
  const navToggle = document.querySelector('.nav-toggle');
  const logoLink = document.querySelector('.navbar .logo');
  const isDoctor = isLoggedIn && session.role === 'doctor';
  const isPatient = isLoggedIn && session.role === 'patient';
  const isAuthPage = /(?:login|register|forgot-password)\.html$/i.test(location.pathname);

  if (logoLink && isDoctor) logoLink.href = 'doctor-dashboard.html';
  else if (logoLink && isPatient) logoLink.href = 'dashboard.html';
  if (navToggle) navToggle.hidden = isDoctor || isAuthPage;

  if (isPatient) {
    document.querySelectorAll('footer a[href="index.html"]').forEach(link => {
      link.setAttribute('href', 'dashboard.html');
    });
  }

  if(navLinksUl) {
    const historyLink = isPatient
      ? '<li><a href="history.html">My History</a></li>'
      : '';
    const homeHref = isPatient ? 'dashboard.html' : 'index.html';
    if (isAuthPage) {
      navLinksUl.innerHTML = '';
    } else if (isDoctor) {
      navLinksUl.innerHTML = '';
      navLinksUl.hidden = true;
    } else if (session && session.name) {
      navLinksUl.hidden = false;
      navLinksUl.innerHTML = `
        <li><a href="${homeHref}">Home</a></li>
        <li><a href="book-appointment.html">Book Appointment</a></li>
        ${historyLink}
        <li><a href="my-token.html">Live Queue</a></li>
      `;
    } else {
      navLinksUl.hidden = false;
      navLinksUl.innerHTML = `
        <li><a href="index.html">Home</a></li>
        <li><a href="book-appointment.html">Book Appointment</a></li>
      `;
    }
  } else if (!isDoctor && navToggle) {
    navToggle.hidden = false;
  }

  if(navLinksUl) {
    // Highlight current active link
    const currentFile = location.pathname.split('/').pop() || 'index.html';
    navLinksUl.querySelectorAll('a').forEach(a => {
      const href = a.getAttribute('href');
      if(href === currentFile || (currentFile === '' && href === 'index.html')) {
        a.classList.add('active');
      }
    });
  }

  if(!navCta) return;

  const settingsHtml = `
    <a href="settings.html" class="nav-icon-btn ${location.pathname.includes('settings')?'active':''}" aria-label="Settings" title="Settings">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>
    </a>
  `;

  if (session && session.name && !isAuthPage) {
    navCta.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="nav-logout-btn" type="button">Logout</button>
      ${settingsHtml}
    `;

    document.getElementById('nav-logout-btn')?.addEventListener('click', async function(e) {
      e.preventDefault();
      await mqClearSession();
      mqRenderNav();
      window.location.href = 'login.html';
    });
  } else {
    navCta.innerHTML = `
      <a href="login.html" class="nav-auth-login">Login</a>
      <a href="register.html" class="nav-auth-register">Register</a>
    `;
  }
}

/* ── Mobile Nav & Link Active State ───────────────────────── */
function mqInitNav() {
  const toggle = document.querySelector('.nav-toggle');
  const links  = document.querySelector('.nav-links');
  if(toggle && links) {
    toggle.addEventListener('click', () => links.classList.toggle('open'));
  }

  // Highlight active link based on current filename
  const currentFile = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach(a => {
    const href = a.getAttribute('href');
    if(href === currentFile || (currentFile === '' && href === 'index.html')) {
      a.classList.add('active');
    }
  });
}

function mqInitTelInputs() {
  document.querySelectorAll('input[type="tel"]').forEach(inp => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g,'').slice(0,10);
    });
  });
}

function mqPwStrength(val) {
  let score = 0;
  if(val.length >= 8)  score++;
  if(/[A-Z]/.test(val)) score++;
  if(/[0-9]/.test(val)) score++;
  if(/[^A-Za-z0-9]/.test(val)) score++;
  return score;
}

function mqRenderStrength(score, barEl, labelEl) {
  if(!barEl) return;
  const w = [0,25,50,75,100][score];
  const c = ['','var(--danger)','var(--amber)','var(--cyan)','var(--teal)'][score];
  const l = ['','Weak','Fair','Good','Strong'][score];
  barEl.style.width = w + '%';
  barEl.style.background = c;
  if(labelEl) labelEl.textContent = l ? ('Strength: ' + l) : '';
}

function mqValidateField(input) {
  if(!input) return true;
  const field = input.closest('.field');
  let ok = true;
  let msg = '';
  let errEl = field ? field.querySelector('.field-error') : null;

  if(input.required && !input.value.trim()) {
    ok = false;
    msg = 'This field is required.';
  } else if(input.type === 'email' && input.value.trim() && !mqIsValidEmail(input.value)) {
    ok = false;
    msg = 'Enter a valid email address.';
  } else if(input.type === 'tel' && input.value.trim() && !mqIsValidPhone(input.value)) {
    ok = false;
    msg = 'Enter a 10-digit phone number.';
  }

  if(!ok && field) {
    if(!errEl) {
      errEl = document.createElement('div');
      errEl.className = 'field-error';
      field.appendChild(errEl);
    }
    errEl.textContent = msg;
  }

  if(field) field.classList.toggle('has-error', !ok);
  return ok;
}

/* ═══════════════════════════════════════════════════════════
   DOCTOR DASHBOARD CONTROLLER (CLINICAL WORKSTATION)
   ═══════════════════════════════════════════════════════════ */

// Global helper to add a medicine row to prescription pad
window.mqAddMedicineRow = function(name = '', dose = '', freq = '1-0-1', dur = '5 days', inst = 'After meals') {
  const tbody = document.getElementById('rx-meds-body');
  if (!tbody) return;

  const esc = v => String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const presetFreqs = ['1-0-1', '1-1-1', '1-0-0', '0-0-1', 'SOS'];
  const customFreqOption = freq && !presetFreqs.includes(freq)
    ? `<option value="${esc(freq)}" selected>${esc(freq)}</option>`
    : '';
  const dosePlaceholder = dose === '' ? 'Enter weight-based dose' : 'Dosage';

  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="text" value="${esc(name)}" class="rx-m-name" placeholder="Medicine Name"></td>
    <td><input type="text" value="${esc(dose)}" class="rx-m-dose" placeholder="${dosePlaceholder}"></td>
    <td>
      <select class="rx-m-freq">
        ${customFreqOption}
        <option value="1-0-1" ${freq==='1-0-1'?'selected':''}>1-0-1 (Twice daily)</option>
        <option value="1-1-1" ${freq==='1-1-1'?'selected':''}>1-1-1 (Thrice daily)</option>
        <option value="1-0-0" ${freq==='1-0-0'?'selected':''}>1-0-0 (Morning only)</option>
        <option value="0-0-1" ${freq==='0-0-1'?'selected':''}>0-0-1 (Night only)</option>
        <option value="SOS" ${freq==='SOS'?'selected':''}>SOS (As needed)</option>
      </select>
    </td>
    <td><input type="text" value="${esc(dur)}" class="rx-m-dur" placeholder="Duration"></td>
    <td><input type="text" value="${esc(inst)}" class="rx-m-inst" placeholder="Instructions"></td>
    <td><button type="button" class="btn-del-med" onclick="this.closest('tr').remove()" title="Delete">✕</button></td>
  `;
  tbody.appendChild(tr);
};

const mqNamanPatientHistory = {
  profile: { name: 'Naman Chaudhary', age: '28', gender: 'Adult', blood: 'O+', phone: '9897564123' },
  conditions: [
    { name: 'Mild Seasonal Allergic Rhinitis', period: '2024 – Present', details: 'Dust and weather changes trigger sneezing and nasal congestion.' },
    { name: 'Recurrent Tension Headaches', period: 'Occasional', details: 'Linked to long screen hours.' },
    { name: 'Acute Gastroenteritis', period: 'Recovered — Aug 2025', details: 'Recovered after treatment.' }
  ],
  allergies: [
    { name: 'Penicillin', details: 'Mild skin rash' },
    { name: 'Dust mites' }
  ],
  currentNotes: 'Routine checkup, occasional mild fatigue & eye strain.',
  pastMedications: [
    'Cetirizine 10mg (SOS for allergy)',
    'Pantoprazole 40mg (previous GI course)',
    'Paracetamol 650mg (SOS)'
  ],
  appointments: [
    { date: '12 Nov 2026', sortDate: '2026-11-12', code: 'G-189', doctorName: 'Dr. Rohan Verma', dept: 'General Medicine', complaint: 'Seasonal cold & sore throat', status: 'Completed', summary: 'Rx: Paracetamol 650mg, Cetirizine 10mg.' },
    { date: '04 Sep 2026', sortDate: '2026-09-04', code: 'G-142', doctorName: 'Dr. Rohan Verma', dept: 'General Medicine', complaint: 'Mild headache & fatigue', status: 'Completed', summary: 'Rx: Rest, hydration, Paracetamol 650mg SOS.' },
    { date: '18 Aug 2025', sortDate: '2025-08-18', code: 'G-076', doctorName: 'Dr. Anjali Rao', dept: 'Cardiology / General', complaint: 'Routine BP & wellness checkup', status: 'Completed', summary: 'Notes: Vitals normal (BP 120/80, SpO2 99%).' }
  ]
};

function mqEscapeHistoryText(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function mqRenderPatientMedicalSummary(profile, errorMessage = '', loading = false) {
  const container = document.getElementById('patient-medical-summary-content');
  if (!container) return;
  if (loading) {
    container.innerHTML = '<p class="patient-history-empty">Loading medical profile…</p>';
    return;
  }
  if (errorMessage) {
    container.innerHTML = `<p class="patient-history-empty">${mqEscapeHistoryText(errorMessage)}</p>`;
    return;
  }

  const data = profile && typeof profile === 'object' ? profile : {};
  const allergies = Array.isArray(data.allergies) ? data.allergies : [];
  const conditions = Array.isArray(data.conditions) ? data.conditions : [];
  const contact = data.emergencyContact || {};
  const hasProfileDetails = Boolean(
    data.bloodGroup || allergies.length || conditions.length || data.medications ||
    contact.name || contact.phone
  );
  const bloodBadge = data.bloodGroup
    ? `<span class="patient-medical-badge">${mqEscapeHistoryText(data.bloodGroup)}</span>`
    : '';
  const allergyBadges = allergies.length
    ? allergies.map(allergy => `<span class="patient-medical-badge">${mqEscapeHistoryText(allergy)}</span>`).join('')
    : '<span class="patient-medical-badge patient-medical-badge-muted">No known allergies</span>';
  const conditionTags = conditions.length
    ? conditions.map(condition => `<span class="patient-medical-tag">${mqEscapeHistoryText(condition)}</span>`).join('')
    : '<span class="patient-history-muted">None recorded</span>';
  const documents = Array.isArray(data.documents) ? data.documents : [];
  const reportLinks = documents.length
    ? documents.map(document => {
      const date = document.uploadedAt
        ? new Date(document.uploadedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
        : 'Date not available';
      const title = `${document.label || 'Report'} · ${document.fileName || 'Document'} · ${date}`;
      const storagePath = document.storagePath || document.id || '';
      return `<li><a href="${mqEscapeHistoryText(storagePath)}" target="_blank" rel="noopener noreferrer" data-patient-document-link>${mqEscapeHistoryText(title)}</a></li>`;
    }).join('')
    : '<li class="patient-history-muted">No reports uploaded.</li>';
  const emergencyContact = [contact.name, contact.phone].filter(Boolean).join(' · ');

  container.innerHTML = `
    ${hasProfileDetails ? '' : '<p class="patient-medical-incomplete">Medical profile not completed yet.</p>'}
    <div class="patient-medical-highlight-row">
      ${bloodBadge}
      <div class="patient-medical-badges" aria-label="Allergies">${allergyBadges}</div>
    </div>
    <div class="patient-medical-summary-grid">
      <div><h4>Existing conditions</h4><div class="patient-medical-tags">${conditionTags}</div></div>
      <div><h4>Current medications</h4><p>${mqEscapeHistoryText(data.medications || 'None recorded')}</p></div>
      <div><h4>Emergency contact</h4><p>${mqEscapeHistoryText(emergencyContact || 'Not provided')}</p></div>
    </div>
    <div class="patient-medical-reports">
      <h4>Uploaded Reports</h4>
      <ul>${reportLinks}</ul>
    </div>`;
}

function mqRenderPatientHistoryModal(patient) {
  if (!patient) return;
  const normalizedName = String(patient.patientName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const isNaman = normalizedName === 'naman chaudhary';
  const sample = isNaman ? mqNamanPatientHistory : null;
  const vitals = patient.vitals && typeof patient.vitals === 'object' ? patient.vitals : {};
  const readValue = (...values) => {
    const value = values.find(item => item !== undefined && item !== null && String(item).trim() !== '');
    return value === undefined ? 'Not recorded' : String(value);
  };
  const profile = {
    name: readValue(patient.patientName),
    token: readValue(patient.code),
    ageGender: `${readValue(vitals.age, patient.age, sample?.profile.age)} / ${readValue(vitals.gender, patient.gender, sample?.profile.gender)}`,
    blood: readValue(vitals.blood, vitals.bloodGroup, patient.bloodGroup, sample?.profile.blood),
    phone: readValue(patient.patientPhone, patient.phone, sample?.profile.phone)
  };
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };
  setText('patient-history-name', profile.name);
  setText('patient-history-token', profile.token);
  setText('patient-history-age-gender', profile.ageGender);
  setText('patient-history-blood', profile.blood);
  setText('patient-history-phone', profile.phone);

  const storedHistory = patient.medicalHistory && typeof patient.medicalHistory === 'object'
    ? patient.medicalHistory
    : {};
  const asList = value => Array.isArray(value) ? value : value ? [value] : [];
  const conditions = sample
    ? sample.conditions
    : asList(storedHistory.conditions || storedHistory.knownIssues || patient.conditions || patient.medicalConditions);
  const allergies = sample
    ? sample.allergies
    : asList(storedHistory.allergies || patient.allergies);
  const pastMedications = sample
    ? sample.pastMedications
    : asList(storedHistory.pastMedications || storedHistory.medications || patient.pastMedications);
  const currentNotes = sample
    ? sample.currentNotes
    : (storedHistory.currentNotes || storedHistory.notes || patient.currentComplaints || patient.notes || '');
  const renderRecord = (record, type) => {
    const item = record && typeof record === 'object' ? record : { name: record };
    const title = item.name || item.condition || item.medication || item.title || 'Recorded item';
    const details = item.details || item.description || item.reaction || item.notes || '';
    const period = item.period || item.duration || item.status || '';
    if (type === 'condition') {
      return `<article class="patient-history-condition"><div><strong>${mqEscapeHistoryText(title)}</strong>${period ? ` <span>${mqEscapeHistoryText(period)}</span>` : ''}</div>${details ? `<p>${mqEscapeHistoryText(details)}</p>` : ''}</article>`;
    }
    return `<li>${mqEscapeHistoryText(title)}${details ? ` — ${mqEscapeHistoryText(details)}` : ''}</li>`;
  };

  const medicalContent = document.getElementById('patient-history-medical-content');
  if (medicalContent) {
    const sections = [];
    if (conditions.length) {
      sections.push(`<h4 class="patient-history-subheading">Known conditions &amp; past illnesses</h4>${conditions.map(item => renderRecord(item, 'condition')).join('')}`);
    }
    if (allergies.length) {
      sections.push(`<h4 class="patient-history-subheading">Allergies</h4><ul class="patient-history-list">${allergies.map(item => renderRecord(item, 'list')).join('')}</ul>`);
    }
    if (currentNotes) {
      sections.push(`<h4 class="patient-history-subheading">Current complaints / notes</h4><div class="patient-history-note"><p>${mqEscapeHistoryText(currentNotes)}</p></div>`);
    }
    if (pastMedications.length) {
      sections.push(`<h4 class="patient-history-subheading">Past medications</h4><ul class="patient-history-list">${pastMedications.map(item => renderRecord(item, 'list')).join('')}</ul>`);
    }
    medicalContent.innerHTML = sections.length
      ? sections.join('')
      : '<div class="patient-history-empty">No medical history recorded for this patient.</div>';
  }

  const normalizedPhone = value => String(value || '').replace(/\D/g, '');
  const currentEmail = String(patient.patientEmail || patient.email || '').trim().toLowerCase();
  const currentPhone = normalizedPhone(patient.patientPhone || patient.phone);
  const matchesPatient = record => {
    const recordEmail = String(record.patientEmail || record.email || '').trim().toLowerCase();
    const recordPhone = normalizedPhone(record.patientPhone || record.phone);
    const recordName = String(record.patientName || record.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const sameName = normalizedName && recordName === normalizedName;
    return (currentEmail && recordEmail && currentEmail === recordEmail) ||
      (currentPhone && recordPhone && currentPhone === recordPhone) ||
      (sameName && (!currentEmail || !recordEmail) && (!currentPhone || !recordPhone));
  };
  const appointmentSummary = appointment => {
    if (typeof appointment.summary === 'string' && appointment.summary) return appointment.summary;
    const prescription = appointment.prescription;
    if (typeof prescription === 'string') return prescription;
    if (prescription && typeof prescription === 'object') {
      const medicines = Array.isArray(prescription.medicines)
        ? prescription.medicines.map(medicine => {
          if (!medicine || typeof medicine !== 'object') return medicine ? String(medicine) : '';
          const name = medicine.name || medicine.medication || '';
          return [name, medicine.dose].filter(Boolean).join(' ');
        }).filter(Boolean)
        : [];
      if (medicines.length) return `Rx: ${medicines.join(', ')}`;
      const note = prescription.notes || prescription.advice || prescription.diagnosis;
      if (note) return `${prescription.notes ? 'Notes' : 'Rx'}: ${note}`;
    }
    return appointment.notes || '';
  };
  const appointmentTimestamp = appointment => {
    const date = appointment.sortDate || appointment.rawDate || appointment.prefDate || appointment.date || appointment.createdAt;
    const timestamp = Date.parse(date || '');
    return Number.isNaN(timestamp) ? 0 : timestamp;
  };
  const displayAppointmentDate = appointment => {
    const date = appointment.date || appointment.prefDate || appointment.rawDate || appointment.createdAt;
    const isoDate = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDate) {
      return new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]))
        .toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    return date ? String(date) : 'Date not recorded';
  };
  const appointmentMap = new Map();
  if (sample) {
    sample.appointments
      .filter(appointment => appointment.code !== patient.code)
      .forEach(appointment => appointmentMap.set(appointment.code, appointment));
  }
  mqGetTokens()
    .filter(record =>
      record.code !== patient.code &&
      ['done', 'completed'].includes(String(record.status || '').toLowerCase()) &&
      matchesPatient(record)
    )
    .forEach(record => {
      const code = String(record.code || '');
      const fallback = appointmentMap.get(code) || {};
      appointmentMap.set(code, {
        ...fallback,
        ...record,
        code: record.code || fallback.code,
        date: record.date || fallback.date,
        sortDate: record.rawDate || record.prefDate || record.date || fallback.sortDate,
        doctorName: record.doctorName || record.doctor || fallback.doctorName || fallback.doctor,
        dept: record.dept || fallback.dept,
        complaint: record.reason || record.complaint || fallback.complaint,
        summary: appointmentSummary(record) || fallback.summary
      });
    });

  const appointments = [...appointmentMap.values()].sort((first, second) =>
    appointmentTimestamp(second) - appointmentTimestamp(first)
  );
  const appointmentsContent = document.getElementById('patient-history-appointments');
  if (appointmentsContent) {
    appointmentsContent.innerHTML = appointments.length
      ? appointments.map(appointment => `
        <article class="patient-history-appointment">
          <div class="patient-history-appointment-head">
            <strong>${mqEscapeHistoryText(appointment.code || 'Token not recorded')}</strong>
            <span>${mqEscapeHistoryText(displayAppointmentDate(appointment))}</span>
          </div>
          <p>${mqEscapeHistoryText(appointment.doctorName || appointment.doctor || 'Doctor not recorded')} · ${mqEscapeHistoryText(appointment.dept || 'Department not recorded')}</p>
          <p>${mqEscapeHistoryText(appointment.complaint || appointment.reason || 'No complaint recorded')}</p>
          <p><strong>Completed</strong>${appointment.summary ? ` · ${mqEscapeHistoryText(appointment.summary)}` : ''}</p>
        </article>
      `).join('')
      : '<div class="patient-history-empty">No past appointments found.</div>';
  }
}

async function mqInitDoctorDashboard() {
  if (!location.pathname.includes('doctor-dashboard')) return;

  const docs = await mqApi.getDoctors();
  const session = mqGetSession();

  const sessionName = session && session.name ? session.name.trim().toLowerCase() : '';
  const sessionEmail = session && session.email ? session.email.trim().toLowerCase() : '';
  const sessionDoctor = session && session.role === 'doctor'
    ? docs.find(d =>
      d.id === session.id ||
      (sessionEmail && d.email && d.email.toLowerCase() === sessionEmail) ||
      (sessionName && String(d.name || '').toLowerCase() === sessionName)
    )
    : null;
  const savedDoctor = docs.find(d => d.id === localStorage.getItem('mq_active_doc_id'));
  const currentDocRecord = sessionDoctor ||
    (session?.role === 'doctor' ? null : savedDoctor || docs[0]) ||
    null;
  const currentDoc = {
    ...(currentDocRecord || {}),
    id: currentDocRecord?.id || session?.id || '',
    name: currentDocRecord?.name || session?.name || 'Doctor',
    dept: currentDocRecord?.department || currentDocRecord?.dept || session?.department || session?.dept || '',
    room: currentDocRecord?.room || '',
    license: currentDocRecord?.license || '',
    initials: currentDocRecord?.initials || ''
  };
  if (currentDoc.id) localStorage.setItem('mq_active_doc_id', currentDoc.id);

  // Load specialty-aware prescription template for the doctor's department
  const activeTemplate = typeof window.mqGetPrescriptionTemplate === 'function'
    ? window.mqGetPrescriptionTemplate(currentDoc.dept)
    : {
        diagnosisChips: ['Viral Pharyngitis', 'Hypertension', 'Gastroenteritis'],
        quickMedicines: [{ name: 'Paracetamol', dosage: '650mg', frequency: '1-0-1', duration: '5 days', instructions: 'After food' }],
        investigations: ['Complete Blood Count (CBC)', 'Fasting Blood Sugar'],
        defaultAdvice: 'Hydrate adequately and rest well.',
        defaultFollowUp: 'After 5 days',
        extraFields: []
      };
  if (typeof window.mqGetPrescriptionTemplate !== 'function') {
    console.warn('[MediQ] Prescription template config is unavailable. Falling back to a generic template.');
  }

  function renderSpecialtyPrescriptionPad() {
    const deptBadge = document.getElementById('rx-dept-badge');
    if (deptBadge) deptBadge.textContent = currentDoc.dept || 'Department unavailable';

    const diagChipsEl = document.getElementById('rx-diagnosis-chips');
    if (diagChipsEl) {
      diagChipsEl.innerHTML = '';
      (activeTemplate.diagnosisChips || []).forEach(chip => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quick-chip';
        btn.textContent = chip;
        btn.addEventListener('click', () => {
          const diagInput = document.getElementById('rx-diagnosis');
          if (diagInput) diagInput.value = chip;
        });
        diagChipsEl.appendChild(btn);
      });
    }

    const extraFieldsEl = document.getElementById('rx-extra-fields');
    const extraErrEl = document.getElementById('rx-extra-error');
    if (extraErrEl) extraErrEl.hidden = true;
    if (extraFieldsEl) {
      const fields = Array.isArray(activeTemplate.extraFields) ? activeTemplate.extraFields : [];
      extraFieldsEl.innerHTML = '';
      extraFieldsEl.hidden = fields.length === 0;
      fields.forEach(field => {
        const wrap = document.createElement('div');
        wrap.className = 'field';
        wrap.style.marginBottom = '0';

        const label = document.createElement('label');
        label.setAttribute('for', `rx-extra-${field.key}`);
        label.textContent = field.label;

        let input;
        if (field.type === 'select' && Array.isArray(field.options)) {
          input = document.createElement('select');
          const blankOpt = document.createElement('option');
          blankOpt.value = '';
          blankOpt.textContent = 'Select...';
          input.appendChild(blankOpt);
          field.options.forEach(optVal => {
            const opt = document.createElement('option');
            opt.value = optVal;
            opt.textContent = optVal;
            input.appendChild(opt);
          });
        } else {
          input = document.createElement('input');
          input.type = field.type || 'text';
          if (field.type === 'number') {
            input.min = '0';
            input.step = 'any';
          }
          input.placeholder = field.label;
        }
        input.id = `rx-extra-${field.key}`;
        input.dataset.extraKey = field.key;
        input.dataset.extraLabel = field.label;
        if (field.required) input.dataset.extraRequired = 'true';
        input.addEventListener('input', () => {
          if (extraErrEl) extraErrEl.hidden = true;
        });

        wrap.append(label, input);
        extraFieldsEl.appendChild(wrap);
      });
    }

    const quickMedsEl = document.getElementById('rx-quick-meds');
    const pedsWarningEl = document.getElementById('rx-peds-warning');
    const hasWeightBasedMeds = (activeTemplate.quickMedicines || []).some(m => m.dosage === 'weight-based');
    if (pedsWarningEl) pedsWarningEl.hidden = !hasWeightBasedMeds;

    if (quickMedsEl) {
      quickMedsEl.innerHTML = '<span style="font-size:0.74rem; color:var(--slate); align-self:center;">Quick Add:</span>';
      (activeTemplate.quickMedicines || []).forEach(med => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quick-chip';
        btn.textContent = `+ ${med.name}${med.dosage ? ` ${med.dosage}` : ''}`;
        btn.addEventListener('click', () => {
          let resolvedDosage = med.dosage || '';
          if (med.dosage === 'weight-based') {
            if (pedsWarningEl) pedsWarningEl.hidden = false;
            // The template has no dosing formula, so require the doctor to enter a verified dose.
            resolvedDosage = '';
          }
          mqAddMedicineRow(med.name, resolvedDosage, med.frequency, med.duration, med.instructions);
        });
        quickMedsEl.appendChild(btn);
      });
    }

    const invListEl = document.getElementById('rx-investigations-list');
    if (invListEl) {
      invListEl.innerHTML = '';
      (activeTemplate.investigations || []).forEach((inv, idx) => {
        const lbl = document.createElement('label');
        lbl.className = 'checkbox-row';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'rx-inv-checkbox';
        cb.id = `rx-inv-${idx}`;
        cb.value = inv;
        lbl.append(cb, document.createTextNode(` ${inv}`));
        invListEl.appendChild(lbl);
      });
    }

    const adviceEl = document.getElementById('rx-advice');
    if (adviceEl && activeTemplate.defaultAdvice) {
      adviceEl.value = activeTemplate.defaultAdvice;
    }

    const followupEl = document.getElementById('rx-followup');
    if (followupEl && activeTemplate.defaultFollowUp) {
      followupEl.value = activeTemplate.defaultFollowUp;
    }
  }

  function collectExtraFields() {
    const items = [];
    document.querySelectorAll('#rx-extra-fields [data-extra-key]').forEach(el => {
      const value = String(el.value || '').trim();
      if (value) {
        items.push({
          key: el.dataset.extraKey,
          label: el.dataset.extraLabel || el.dataset.extraKey,
          value
        });
      }
    });
    return items;
  }

  function collectSelectedInvestigations() {
    const selected = [];
    document.querySelectorAll('.rx-inv-checkbox:checked').forEach(cb => {
      if (cb.value) selected.push(cb.value);
    });
    return selected;
  }

  renderSpecialtyPrescriptionPad();

  let activeConsultationPatient = null;
  const patientHistoryModal = document.getElementById('patientHistoryModal');
  const patientHistoryButton = document.getElementById('btn-open-patient-history');
  const patientHistoryCloseButton = document.getElementById('patient-history-close');
  const patientSearchModal = document.getElementById('patientSearchModal');
  const patientSearchButton = document.getElementById('btn-open-patient-search');
  const patientSearchInput = document.getElementById('patient-search-input');
  const patientSearchResultsContainer = document.getElementById('patient-search-results');
  let patientHistoryReturnFocus = patientHistoryButton;
  let currentPatientSearchResults = [];

  function openPatientHistoryModal(patient, returnFocus = patientHistoryButton) {
    if (!patientHistoryModal || !patient) return;
    patientHistoryReturnFocus = returnFocus;
    mqRenderPatientHistoryModal(patient);
    mqRenderPatientMedicalSummary(null, '', true);
    patientHistoryModal.classList.add('open');
    patientHistoryModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('patient-history-modal-open');
    patientHistoryModal.querySelector('.patient-history-close')?.focus();
    const patientEmail = String(patient.patientEmail || patient.email || '').trim().toLowerCase();
    const patientPhone = String(patient.patientPhone || patient.phone || '');
    if (!patientEmail && !patientPhone) {
      mqRenderPatientMedicalSummary(null, 'Medical profile could not be loaded for this patient.');
      return;
    }
    window.MediQFirebase.getPatientMedicalProfile(patientEmail, patientPhone)
      .then(profile => mqRenderPatientMedicalSummary(profile))
      .catch(error => {
        console.error('Unable to load patient medical profile.', error);
        mqRenderPatientMedicalSummary(null, error.message || 'Medical profile could not be loaded.');
      });
  }

  const closePatientHistoryModal = (restoreFocus = true) => {
    if (!patientHistoryModal) return;
    patientHistoryModal.classList.remove('open');
    patientHistoryModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('patient-history-modal-open');
    if (restoreFocus) patientHistoryReturnFocus?.focus();
  };
  patientHistoryButton?.addEventListener('click', () => {
    if (activeConsultationPatient) openPatientHistoryModal(activeConsultationPatient);
  });
  patientHistoryCloseButton?.addEventListener('click', () => closePatientHistoryModal());
  patientHistoryModal?.addEventListener('click', event => {
    const documentLink = event.target.closest('[data-patient-document-link]');
    if (documentLink) {
      event.preventDefault();
      const tab = window.open('about:blank', '_blank');
      if (!tab) {
        mqShowToast('Please allow new tabs to open uploaded reports.', 'error');
        return;
      }
      tab.opener = null;
      window.MediQFirebase.getDocumentBlob(documentLink.getAttribute('href'))
        .then(blob => {
          const objectUrl = URL.createObjectURL(blob);
          tab.location.href = objectUrl;
          window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
        })
        .catch(error => {
          tab.close();
          mqShowToast(error.message || 'Could not open this report.', 'error');
        });
      return;
    }
    if (event.target === patientHistoryModal) closePatientHistoryModal();
  });

  function patientRecordTimestamp(record) {
    const value = record.rawDate || record.prefDate || record.date || record.createdAt;
    const timestamp = Date.parse(value || '');
    return Number.isNaN(timestamp) ? 0 : timestamp;
  }

  function patientRecordStatusRank(record) {
    const status = String(record.status || '').toLowerCase();
    if (status === 'in consultation') return 3;
    if (status === 'waiting') return 2;
    if (status === 'no appointments') return 0;
    return 1;
  }

  function getPatientSearchRecords() {
    const groups = [];
    const normalizePhone = value => String(value || '').replace(/\D/g, '');
    const normalizeName = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');

    const addRecord = record => {
      if (!record || !(record.patientName || record.name)) return;
      const email = String(record.patientEmail || record.email || '').trim().toLowerCase();
      const phone = normalizePhone(record.patientPhone || record.phone);
      const name = normalizeName(record.patientName || record.name);
      let group = groups.find(candidate =>
        (email && candidate.emails.has(email)) ||
        (phone && candidate.phones.has(phone)) ||
        (name === candidate.name && (!email || !candidate.emails.size) && (!phone || !candidate.phones.size))
      );
      if (!group) {
        group = { name, emails: new Set(), phones: new Set(), records: [] };
        groups.push(group);
      }
      if (email) group.emails.add(email);
      if (phone) group.phones.add(phone);
      group.records.push(record);
    };
    mqGetTokens().forEach(addRecord);
    mqGetUsers()
      .filter(user => user && String(user.role || 'patient').toLowerCase() !== 'doctor')
      .forEach(user => addRecord({
        patientName: user.name,
        patientEmail: user.email,
        patientPhone: user.phone,
        age: user.age,
        gender: user.gender,
        bloodGroup: user.bloodGroup || user.blood,
        status: 'No appointments',
        code: '',
        createdAt: user.createdAt
      }));

    const namanName = normalizeName(mqNamanPatientHistory.profile.name);
    const hasNaman = groups.some(group =>
      group.name === namanName || group.phones.has(normalizePhone(mqNamanPatientHistory.profile.phone))
    );
    if (!hasNaman) {
      groups.push({
        name: namanName,
        emails: new Set(),
        phones: new Set([normalizePhone(mqNamanPatientHistory.profile.phone)]),
        records: [{
          code: 'G-243',
          patientName: 'Naman Chaudhary',
          patientPhone: mqNamanPatientHistory.profile.phone,
          doctor: 'Dr. Rohan Verma',
          doctorName: 'Dr. Rohan Verma',
          dept: 'General Medicine',
          status: 'In Consultation',
          reason: mqNamanPatientHistory.currentNotes,
          vitals: { age: '28', gender: 'Adult', blood: 'O+' },
          createdAt: new Date().toISOString()
        }]
      });
    }

    return groups.map(group => {
      const sorted = group.records.slice().sort((first, second) =>
        patientRecordStatusRank(second) - patientRecordStatusRank(first) ||
        patientRecordTimestamp(second) - patientRecordTimestamp(first)
      );
      const selected = sorted[0] || {};
      const details = group.records.find(record =>
        (record.vitals && Object.keys(record.vitals).length) ||
        record.age || record.gender || record.bloodGroup
      ) || group.records.find(record => record.patientPhone || record.phone) || selected;
      const detailsVitals = details.vitals || {};
      const selectedVitals = selected.vitals || {};
      const mergedVitals = {
        ...detailsVitals,
        ...selectedVitals,
        age: selectedVitals.age || selected.age || detailsVitals.age || details.age,
        gender: selectedVitals.gender || selected.gender || detailsVitals.gender || details.gender,
        blood: selectedVitals.blood || selectedVitals.bloodGroup || selected.bloodGroup ||
          detailsVitals.blood || detailsVitals.bloodGroup || details.bloodGroup || details.blood
      };
      return {
        ...details,
        ...selected,
        patientName: selected.patientName || selected.name || details.patientName || details.name || 'Unknown patient',
        patientEmail: selected.patientEmail || selected.email || details.patientEmail || details.email || '',
        patientPhone: selected.patientPhone || selected.phone || details.patientPhone || details.phone || '',
        age: selected.age || details.age || '',
        gender: selected.gender || details.gender || '',
        bloodGroup: selected.bloodGroup || details.bloodGroup || details.blood || '',
        vitals: mergedVitals,
        status: selected.status || 'Unknown'
      };
    });
  }

  function renderPatientSearchResults(query) {
    if (!patientSearchResultsContainer) return;
    const searchTerm = String(query || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!searchTerm) {
      currentPatientSearchResults = [];
      patientSearchResultsContainer.innerHTML = '<div class="patient-search-message">Start typing a name or phone number to search...</div>';
      return;
    }
    const searchDigits = searchTerm.replace(/\D/g, '');
    currentPatientSearchResults = getPatientSearchRecords().filter(patient => {
      const name = String(patient.patientName || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const phone = String(patient.patientPhone || '').replace(/\D/g, '');
      return name.includes(searchTerm) || (searchDigits && phone.includes(searchDigits));
    });
    if (!currentPatientSearchResults.length) {
      patientSearchResultsContainer.innerHTML = `<div class="patient-search-message">No patient found matching '${mqEscapeHistoryText(String(query).trim())}'</div>`;
      return;
    }

    const readSearchValue = (...values) => {
      const value = values.find(item => item !== undefined && item !== null && String(item).trim() !== '');
      return value === undefined ? 'Not recorded' : String(value);
    };
    const statusLabel = status => {
      const normalized = String(status || '').toLowerCase();
      if (normalized === 'done' || normalized === 'completed') return 'Completed';
      if (normalized === 'in consultation') return 'In Consultation';
      if (normalized === 'no appointments') return 'No appointments';
      return status || 'Unknown';
    };
    const statusClass = status => {
      const normalized = String(status || '').toLowerCase();
      if (normalized === 'in consultation') return 'pill-serving';
      if (normalized === 'waiting') return 'pill-waiting';
      if (normalized === 'cancelled') return 'pill-cancelled';
      if (normalized === 'done' || normalized === 'completed') return 'pill-done';
      return '';
    };
    patientSearchResultsContainer.innerHTML = currentPatientSearchResults.map((patient, index) => {
      const vitals = patient.vitals || {};
      const ageGender = `${readSearchValue(vitals.age, patient.age)} / ${readSearchValue(vitals.gender, patient.gender)}`;
      const blood = readSearchValue(vitals.blood, vitals.bloodGroup, patient.bloodGroup);
      return `
        <article class="patient-search-result">
          <div class="patient-search-result-header">
            <div>
              <h3>${mqEscapeHistoryText(patient.patientName || 'Unknown patient')}</h3>
              <p>${mqEscapeHistoryText(patient.patientPhone || patient.phone || 'Phone not recorded')}</p>
            </div>
            <span class="pill ${statusClass(patient.status)}">${mqEscapeHistoryText(statusLabel(patient.status))}</span>
          </div>
          <div class="patient-search-result-grid">
            <div><span>Age / Gender</span><strong>${mqEscapeHistoryText(ageGender)}</strong></div>
            <div><span>Blood Group</span><strong>${mqEscapeHistoryText(blood)}</strong></div>
            <div><span>Latest / Active Token</span><strong>${mqEscapeHistoryText(patient.code || 'Not recorded')}</strong></div>
            <div><span>Status</span><strong>${mqEscapeHistoryText(statusLabel(patient.status))}</strong></div>
          </div>
          <p class="patient-search-complaint"><strong>Chief Complaint:</strong> ${mqEscapeHistoryText(patient.reason || patient.complaint || 'Not recorded')}</p>
          <button type="button" class="btn btn-outline btn-sm patient-search-history-button" data-patient-history-index="${index}">View History</button>
        </article>
      `;
    }).join('');
  }

  const closePatientSearchModal = (restoreFocus = true) => {
    if (!patientSearchModal) return;
    patientSearchModal.classList.remove('open');
    patientSearchModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('patient-search-modal-open');
    if (restoreFocus) patientSearchButton?.focus();
  };
  patientSearchButton?.addEventListener('click', () => {
    if (!patientSearchModal) return;
    if (patientSearchInput) patientSearchInput.value = '';
    renderPatientSearchResults('');
    patientSearchModal.classList.add('open');
    patientSearchModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('patient-search-modal-open');
    window.setTimeout(() => patientSearchInput?.focus(), 0);
    Promise.all([mqApi.getTokens(), mqApi.getUsers()]).then(() => {
      if (patientSearchModal.classList.contains('open')) {
        renderPatientSearchResults(patientSearchInput?.value || '');
      }
    }).catch(error => {
      console.error('Unable to refresh patient search records.', error);
      if (patientSearchModal.classList.contains('open')) {
        renderPatientSearchResults(patientSearchInput?.value || '');
        mqShowToast('Could not refresh patient records. Showing locally available results.', 'error');
      }
    });
  });
  if (window.location.hash === '#patient-search' && patientSearchButton) {
    patientSearchButton.click();
  }
  patientSearchModal?.addEventListener('click', event => {
    if (event.target === patientSearchModal) closePatientSearchModal();
  });
  document.getElementById('patient-search-close')?.addEventListener('click', () => closePatientSearchModal());
  patientSearchInput?.addEventListener('input', () => renderPatientSearchResults(patientSearchInput.value));
  document.getElementById('patient-search-form')?.addEventListener('submit', event => {
    event.preventDefault();
    renderPatientSearchResults(patientSearchInput?.value || '');
  });
  patientSearchResultsContainer?.addEventListener('click', event => {
    const historyButton = event.target.closest('[data-patient-history-index]');
    if (!historyButton) return;
    const patient = currentPatientSearchResults[Number(historyButton.dataset.patientHistoryIndex)];
    if (!patient) return;
    closePatientSearchModal(false);
    openPatientHistoryModal(patient, patientSearchButton);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (patientSearchModal?.classList.contains('open')) closePatientSearchModal();
      else if (patientHistoryModal?.classList.contains('open')) closePatientHistoryModal();
    }
  });

  // Logout button on doctor dashboard
  document.getElementById('doctor-logout-btn')?.addEventListener('click', async () => {
    await mqClearSession();
    mqShowToast('Logged out of Doctor Station');
    setTimeout(() => { window.location.href = 'login.html'; }, 500);
  });

  // Call Next buttons
  const callNextBtns = [
    document.getElementById('btn-call-next-header'),
    document.getElementById('btn-call-next-queue'),
    document.getElementById('btn-call-next-empty')
  ];
  callNextBtns.forEach(btn => {
    if (btn) {
      btn.addEventListener('click', () => {
        callNextPatient();
      });
    }
  });

  // Complete Consultation button
  document.getElementById('btn-complete-consultation')?.addEventListener('click', () => {
    completeConsultation();
  });

  // No-Show button
  document.getElementById('btn-noshow-consultation')?.addEventListener('click', () => {
    markNoShow();
  });

  // Preview Rx button
  document.getElementById('btn-preview-rx')?.addEventListener('click', () => {
    openRxModal();
  });

  function closeRxModal() {
    const modal = document.getElementById('rx-modal-overlay');
    if (modal) {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('rx-modal-open');
  }

  // Close Rx modal buttons & backdrop
  ['rx-modal-close', 'rx-modal-close-btn'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', closeRxModal);
  });
  document.getElementById('rx-modal-overlay')?.addEventListener('click', event => {
    if (event.target === event.currentTarget) closeRxModal();
  });

  // Direct PDF download using html2pdf.js
  const rxPrintBtn = document.getElementById('rx-print-btn');
  rxPrintBtn?.addEventListener('click', async () => {
    const targetEl = document.getElementById('rx-printable-content');
    if (!targetEl) return;

    const patientName = document.getElementById('rx-p-name')?.textContent || 'Patient';
    const tokenCode = document.getElementById('rx-p-token')?.textContent || 'RX';
    const filename = mqBuildPatientRxFilename(patientName, tokenCode);

    const originalHtml = rxPrintBtn.innerHTML;
    rxPrintBtn.disabled = true;
    rxPrintBtn.textContent = 'Generating PDF...';

    try {
      if (typeof window.html2pdf === 'function') {
        await mqGeneratePdfFromElement(targetEl, filename);
        closeRxModal();
      } else {
        window.print();
      }
    } catch (err) {
      console.error('PDF generation failed:', err);
      mqShowToast('Could not generate PDF. Please try again.', 'error');
    } finally {
      rxPrintBtn.disabled = false;
      rxPrintBtn.innerHTML = originalHtml;
    }
  });

  // Add custom medicine button
  document.getElementById('btn-add-med-row')?.addEventListener('click', () => {
    mqAddMedicineRow('', '', '1-0-1', '5 days', 'After meals');
  });

  // Queue search and filter input listeners
  document.getElementById('queue-search-input')?.addEventListener('input', () => renderQueueList());
  document.getElementById('queue-status-filter')?.addEventListener('change', () => renderQueueList());

  function renderDoctorView() {
    window.mqRefreshDoctorView = renderDoctorView;

    // 1. Update Doctor Info in Header
    const heroName = document.getElementById('doc-hero-name');
    const heroSub  = document.getElementById('doc-hero-sub');
    const navName  = document.getElementById('nav-doc-name');
    const navInit  = document.getElementById('nav-doc-initials');

    if (heroName) heroName.textContent = `${currentDoc.name}, MD`;
    if (heroSub)  heroSub.textContent = `Department of ${currentDoc.dept} · Room ${currentDoc.room || '101'} · Lic: ${currentDoc.license || 'MCI-101556'}`;
    if (navName)  navName.textContent = currentDoc.name.split(' ')[1] ? `Dr. ${currentDoc.name.split(' ')[1]}` : currentDoc.name;
    if (navInit)  navInit.textContent = currentDoc.initials || 'DR';

    const queueSub = document.getElementById('queue-subhead');
    if (queueSub) queueSub.textContent = `Patients waiting for ${currentDoc.name}`;

    // 2. Fetch and categorize tokens for this doctor/department
    const tokens = mqGetTokens();
    const docTokens = tokens.filter(t => t.doctor === currentDoc.name || t.dept === currentDoc.dept);

    const inConsultToken = docTokens.find(t => t.status === 'In Consultation');
    const waitingTokens  = docTokens.filter(t => t.status === 'Waiting');
    const doneTokens     = docTokens.filter(t => t.status === 'Done');

    // 3. Update Stat Cards
    const activeTokenVal = document.getElementById('stat-active-token');
    const waitingCountVal = document.getElementById('stat-waiting-count');
    const completedCountVal = document.getElementById('stat-completed-count');

    if (activeTokenVal)   activeTokenVal.textContent = inConsultToken ? inConsultToken.code : 'None';
    if (waitingCountVal)  waitingCountVal.textContent = waitingTokens.length;
    if (completedCountVal)completedCountVal.textContent = doneTokens.length;

    // 4. Update Active Consultation Box vs Empty Box
    const consultBox = document.getElementById('consultation-box');
    const emptyBox   = document.getElementById('consultation-empty');

    if (inConsultToken) {
      activeConsultationPatient = inConsultToken;
      if (patientHistoryModal?.classList.contains('open')) {
        mqRenderPatientHistoryModal(inConsultToken);
      }
      if (consultBox) consultBox.style.display = 'block';
      if (emptyBox)   emptyBox.style.display = 'none';

      // Fill patient data
      const nameEl = document.getElementById('active-patient-name');
      const codeEl = document.getElementById('active-token-id');
      const reasonEl = document.getElementById('active-patient-reason');
      const contactEl = document.getElementById('active-patient-contact');
      const vitals = inConsultToken.vitals || { age: '28', gender: 'F', blood: 'O+', bp: '120/80', spo2: '99%' };

      if (nameEl) nameEl.textContent = inConsultToken.patientName;
      if (codeEl) codeEl.textContent = inConsultToken.code;
      if (reasonEl) reasonEl.textContent = inConsultToken.reason || 'Routine consultation';
      if (contactEl) contactEl.textContent = `Phone: ${inConsultToken.patientPhone || '9876543210'} · Status: Active in Room ${currentDoc.room || '101'}`;

      const vAgeEl = document.getElementById('vital-age-gender');
      if (vAgeEl) vAgeEl.textContent = `${vitals.age || '28'} / ${vitals.gender || 'F'}`;
      const vBloodEl = document.getElementById('vital-blood');
      if (vBloodEl) vBloodEl.textContent = vitals.blood || 'O+';
      const vBpEl = document.getElementById('vital-bp');
      if (vBpEl) vBpEl.textContent = vitals.bp || '120/80 mmHg';
      const vSpo2El = document.getElementById('vital-spo2');
      if (vSpo2El) vSpo2El.textContent = vitals.spo2 ? (String(vitals.spo2).includes('bpm') ? vitals.spo2 : `76 bpm / ${vitals.spo2}`) : '76 bpm / 99%';

      const rxDiag = document.getElementById('rx-diagnosis');
      if (rxDiag && rxDiag.dataset.patientToken !== inConsultToken.code) {
        rxDiag.dataset.patientToken = inConsultToken.code;
        if (inConsultToken.prescription && inConsultToken.prescription.diagnosis) {
          rxDiag.value = inConsultToken.prescription.diagnosis;
        } else if (inConsultToken.reason) {
          rxDiag.value = inConsultToken.reason;
        }
      }
    } else {
      activeConsultationPatient = null;
      if (patientHistoryModal?.classList.contains('open')) {
        closePatientHistoryModal(false);
      }
      if (consultBox) consultBox.style.display = 'none';
      if (emptyBox)   emptyBox.style.display = 'block';
    }

    // 5. Render Queue List
    renderQueueList();

  }

  function renderQueueList() {
    const container = document.getElementById('queue-list-container');
    const emptyMsg  = document.getElementById('queue-empty-msg');
    if (!container) return;

    const tokens = mqGetTokens();
    const docTokens = tokens.filter(t => t.doctor === currentDoc.name || t.dept === currentDoc.dept);
    
    const searchVal = (document.getElementById('queue-search-input')?.value || '').toLowerCase().trim();
    const filterVal = document.getElementById('queue-status-filter')?.value || 'Waiting';

    let filtered = docTokens.filter(t => {
      const matchSearch = !searchVal || 
        t.code.toLowerCase().includes(searchVal) || 
        t.patientName.toLowerCase().includes(searchVal) ||
        (t.patientPhone && t.patientPhone.includes(searchVal));

      const matchStatus = filterVal === 'all' || t.status === filterVal;
      return matchSearch && matchStatus;
    });

    if (filtered.length === 0) {
      container.innerHTML = '';
      if (emptyMsg) emptyMsg.style.display = 'block';
      return;
    }

    if (emptyMsg) emptyMsg.style.display = 'none';

    container.innerHTML = filtered.map(t => {
      const isUrgent = t.priority === 'Urgent';
      const isCurrent = t.status === 'In Consultation';
      const pillClass = t.status === 'Done' ? 'pill-done' : isCurrent ? 'pill-serving' : 'pill-waiting';

      return `
        <div class="queue-patient-row ${isCurrent ? 'in-consult' : ''}">
          <div class="q-left">
            <div class="q-token-box">${t.code}</div>
            <div>
              <div class="q-patient-name">
                ${t.patientName} 
                ${isUrgent ? '<span class="pill pill-urgent" style="margin-left:6px;">URGENT</span>' : ''}
              </div>
              <div class="q-patient-meta">${t.reason || 'General Consult'} · ${t.date || 'Today'}</div>
            </div>
          </div>
          <div class="q-actions">
            <span class="pill ${pillClass}">${t.status}</span>
            ${t.status === 'Waiting' ? `
              <button type="button" class="btn btn-primary btn-sm" onclick="mqCallSpecificToken('${t.code}')">Call Now</button>
            ` : ''}
            ${t.status === 'In Consultation' ? `
              <button type="button" class="btn btn-success btn-sm" onclick="mqCompleteSpecificToken('${t.code}')">Complete</button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  async function callNextPatient() {
    // Try backend API first for server synchronization
    const res = await mqApi.callNext(currentDoc.name, currentDoc.dept);
    if (res && res.success && res.token) {
      await mqApi.getTokens();
      mqPlayHospitalChime();
      mqShowToast(`Now Calling: Token ${res.token.code} — ${res.token.patientName} to Room ${currentDoc.room || '101'}`);
      renderDoctorView();
      return;
    }

    const tokens = mqGetTokens();
    const docTokens = tokens.filter(t => (t.doctor === currentDoc.name || t.doctorName === currentDoc.name));
    
    // Find next waiting patient
    // Prioritize Urgent if available
    let nextToken = docTokens.find(t => t.status === 'Waiting' && t.priority === 'Urgent') 
                 || docTokens.find(t => t.status === 'Waiting');

    if (!nextToken) {
      mqShowToast(`No waiting patients for ${currentDoc.name}. Queue is clear!`);
      return;
    }

    // Auto-complete or close previous in-consultation token for this specific doctor
    tokens.forEach(t => {
      if ((t.doctor === currentDoc.name || t.doctorName === currentDoc.name) && t.status === 'In Consultation') {
        t.status = 'Done';
      }
    });

    // Mark next token in consultation
    const target = tokens.find(t => t.code === nextToken.code);
    if (target) {
      target.status = 'In Consultation';
    }

    mqSaveTokens(tokens);
    mqPlayHospitalChime();
    mqShowToast(`Now Calling: Token ${nextToken.code} — ${nextToken.patientName} to Room ${currentDoc.room || '101'}`);
    renderDoctorView();
  }

  window.mqCallSpecificToken = function(code) {
    const tokens = mqGetTokens();
    tokens.forEach(t => {
      if ((t.doctor === currentDoc.name || t.doctorName === currentDoc.name) && t.status === 'In Consultation') {
        t.status = 'Done';
      }
      if (t.code === code) {
        t.status = 'In Consultation';
      }
    });
    mqSaveTokens(tokens);
    mqApi.updateToken(code, { status: 'In Consultation' });
    mqPlayHospitalChime();
    mqShowToast(`Calling Token ${code} into consultation room.`);
    renderDoctorView();
  };

  window.mqCompleteSpecificToken = function(code) {
    const tokens = mqGetTokens();
    const target = tokens.find(t => t.code === code);
    if (target) {
      target.status = 'Done';
      mqSaveTokens(tokens);
      mqApi.updateToken(code, { status: 'Done' });
      mqShowToast(`Token ${code} marked consultation completed.`);
      renderDoctorView();
    }
  };

  function completeConsultation() {
    const tokens = mqGetTokens();
    const target = tokens.find(t => (t.doctor === currentDoc.name || t.doctorName === currentDoc.name) && t.status === 'In Consultation');
    
    if (!target) {
      mqShowToast('No active patient in consultation to complete.');
      return;
    }

    // Validate required specialty extra fields (e.g., Pediatrics child weight)
    const extraErrEl = document.getElementById('rx-extra-error');
    const requiredExtras = document.querySelectorAll('#rx-extra-fields [data-extra-required="true"]');
    for (const input of requiredExtras) {
      const val = String(input.value || '').trim();
      if (!val || (input.type === 'number' && Number(val) <= 0)) {
        if (extraErrEl) {
          extraErrEl.textContent = `Please enter "${input.dataset.extraLabel || 'required field'}" before issuing this prescription.`;
          extraErrEl.hidden = false;
        }
        input.focus();
        return;
      }
    }
    if (extraErrEl) extraErrEl.hidden = true;

    // Collect prescription data
    const diagnosis = document.getElementById('rx-diagnosis')?.value || 'Acute illness';
    const advice = document.getElementById('rx-advice')?.value || 'Routine clinical advice';
    const followup = document.getElementById('rx-followup')?.value || 'After 5 days';
    const extraFields = collectExtraFields();

    const meds = [];
    document.querySelectorAll('#rx-meds-body tr').forEach(tr => {
      const name = tr.querySelector('.rx-m-name')?.value.trim();
      const dose = tr.querySelector('.rx-m-dose')?.value.trim();
      const freq = tr.querySelector('.rx-m-freq')?.value;
      const dur  = tr.querySelector('.rx-m-dur')?.value.trim();
      const inst = tr.querySelector('.rx-m-inst')?.value.trim();
      if (name) meds.push({ name, dose, freq, dur, inst });
    });

    const labs = collectSelectedInvestigations();

    target.status = 'Done';
    target.prescription = {
      doctor: currentDoc.name,
      doctorName: currentDoc.name,
      doctorId: currentDoc.id,
      dept: currentDoc.dept,
      department: currentDoc.dept,
      room: currentDoc.room || '101',
      license: currentDoc.license || 'MCI-101556',
      regNo: currentDoc.license || 'MCI-101556',
      diagnosis: diagnosis,
      extraFields: extraFields,
      medicines: meds,
      labs: labs,
      investigations: labs,
      advice: advice,
      followup: followup,
      followUpAfterDays: followup,
      date: mqTodayFormatted(),
      issuedAt: new Date().toISOString()
    };

    mqSaveTokens(tokens);
    mqApi.updateToken(target.code, {
      status: 'Done',
      prescription: target.prescription
    });
    mqShowToast(`Consultation completed for ${target.patientName} (${target.code})! Prescription issued.`, 'success');
    
    // Open prescription modal
    openRxModal(target);
    renderDoctorView();
  }

  function markNoShow() {
    const tokens = mqGetTokens();
    const target = tokens.find(t => (t.doctor === currentDoc.name || t.doctorName === currentDoc.name) && t.status === 'In Consultation');
    if (target) {
      target.status = 'Cancelled';
      mqSaveTokens(tokens);
      mqApi.updateToken(target.code, { status: 'Cancelled' });
      mqShowToast(`Token ${target.code} marked as No-Show / Cancelled.`);
      renderDoctorView();
    }
  }

  function openRxModal(tokenRecord) {
    const modal = document.getElementById('rx-modal-overlay');
    if (!modal) return;

    const tokens = mqGetTokens();
    const active = tokenRecord || tokens.find(t => (t.doctor === currentDoc.name || t.doctorName === currentDoc.name) && t.status === 'In Consultation') 
                 || tokens.filter(t => t.prescription).pop();

    if (!active) {
      mqShowToast('No prescription record available to preview.');
      return;
    }

    // Read current medications from DOM if active prescription is not finalized yet
    let currentMeds = [];
    document.querySelectorAll('#rx-meds-body tr').forEach(tr => {
      const name = tr.querySelector('.rx-m-name')?.value.trim();
      const dose = tr.querySelector('.rx-m-dose')?.value.trim();
      const freq = tr.querySelector('.rx-m-freq')?.value;
      const dur  = tr.querySelector('.rx-m-dur')?.value.trim();
      const inst = tr.querySelector('.rx-m-inst')?.value.trim();
      if (name) currentMeds.push({ name, dose, freq, dur, inst });
    });
    if (currentMeds.length === 0) {
      currentMeds = [
        { name: 'Tab. Paracetamol', dose: '650 mg', freq: '1-0-1', dur: '5 days', inst: 'After meals' }
      ];
    }

    const currentLabs = collectSelectedInvestigations();
    const currentExtras = collectExtraFields();

    const rx = active.prescription || {
      doctor: currentDoc.name,
      dept: currentDoc.dept,
      diagnosis: document.getElementById('rx-diagnosis')?.value || 'Clinical examination',
      extraFields: currentExtras,
      medicines: currentMeds,
      labs: currentLabs,
      advice: document.getElementById('rx-advice')?.value || activeTemplate.defaultAdvice || 'Hydrate well and rest.',
      followup: document.getElementById('rx-followup')?.value || activeTemplate.defaultFollowUp || 'After 5 days'
    };

    const docNameEl = document.getElementById('rx-modal-doc-name');
    if (docNameEl) docNameEl.textContent = rx.doctor || currentDoc.name;
    const docDeptEl = document.getElementById('rx-modal-doc-dept');
    if (docDeptEl) docDeptEl.textContent = rx.dept || rx.department || currentDoc.dept;
    const docLicEl = document.getElementById('rx-modal-doc-lic');
    if (docLicEl) docLicEl.textContent = `Reg. No: ${currentDoc.license || 'MCI-101556'} · Room ${currentDoc.room || '101'}`;

    const pNameEl = document.getElementById('rx-p-name');
    if (pNameEl) pNameEl.textContent = active.patientName || 'Aditi Sharma';
    const pTokenEl = document.getElementById('rx-p-token');
    if (pTokenEl) pTokenEl.textContent = active.code || 'G-231';
    const pAgeEl = document.getElementById('rx-p-age');
    if (pAgeEl) pAgeEl.textContent = active.vitals ? `${active.vitals.age} / ${active.vitals.gender}` : '28 / F';
    const pDateEl = document.getElementById('rx-p-date');
    if (pDateEl) pDateEl.textContent = mqTodayFormatted();
    const pDiagEl = document.getElementById('rx-p-diag');
    if (pDiagEl) pDiagEl.textContent = rx.diagnosis;

    const modalExtraEl = document.getElementById('rx-modal-extra-fields');
    if (modalExtraEl) {
      const extras = Array.isArray(rx.extraFields) ? rx.extraFields.filter(f => f && f.value) : [];
      if (extras.length) {
        modalExtraEl.innerHTML = extras.map(f => `<span style="margin-right:16px;"><strong>${mqEscapeText(f.label)}:</strong> ${mqEscapeText(f.value)}</span>`).join('');
        modalExtraEl.style.display = 'block';
      } else {
        modalExtraEl.innerHTML = '';
        modalExtraEl.style.display = 'none';
      }
    }
    const adviceEl = document.getElementById('rx-modal-advice');
    if (adviceEl) adviceEl.textContent = rx.advice;
    const followupEl = document.getElementById('rx-modal-followup');
    if (followupEl) followupEl.textContent = rx.followup;
    const labsEl = document.getElementById('rx-modal-labs');
    if (labsEl) labsEl.textContent = rx.labs && rx.labs.length ? rx.labs.join(', ') : 'None indicated at this stage.';

    const medsTbody = document.getElementById('rx-modal-meds-list');
    if (medsTbody) {
      medsTbody.innerHTML = (rx.medicines || []).map((m, idx) => `
        <tr style="border-bottom:1px solid var(--palette-f1f5f9); font-size:0.86rem;">
          <td style="padding:6px; color:var(--palette-64748b);">${idx + 1}</td>
          <td style="padding:6px; font-weight:700; color:var(--palette-0f172a);">${m.name}</td>
          <td style="padding:6px;">${m.dose}</td>
          <td style="padding:6px;"><span style="background:var(--palette-e0f2fe); color:var(--palette-0369a1); padding:2px 6px; border-radius:4px; font-weight:700;">${m.freq}</span></td>
          <td style="padding:6px;">${m.dur}</td>
          <td style="padding:6px; color:var(--palette-475569);">${m.inst}</td>
        </tr>
      `).join('');
    }

    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('rx-modal-open');
  }

  // Initial render
  renderDoctorView();
}

/* ═══════════════════════════════════════════════════════════
   PATIENT REGISTRATION & AUTHENTICATION
   ═══════════════════════════════════════════════════════════ */
function mqInitRegister() {
  if (!/register\.html$/i.test(location.pathname)) return;
  const patientForm = document.getElementById('patient-reg-form');
  if(!patientForm) return;

  // Password strength hooks
  document.querySelectorAll('.pw-strength-wrap').forEach(wrap => {
    const input = wrap.closest('.field')?.querySelector('input[type="password"]');
    const fill  = wrap.querySelector('.pw-strength-fill');
    const label = wrap.querySelector('.pw-strength-label');
    if(input && fill) {
      input.addEventListener('input', () => mqRenderStrength(mqPwStrength(input.value), fill, label));
    }
  });

  patientForm.addEventListener('submit', async function(e) {
    e.preventDefault();
    const fnameInput = document.getElementById('p-fname');
    const phoneInput = document.getElementById('p-phone');
    const emailInput = document.getElementById('p-email');
    const ageInput   = document.getElementById('p-age') || document.getElementById('p-dob');
    const genderInput= document.getElementById('p-gender');
    const pwInput    = document.getElementById('p-password');
    const cpwInput   = document.getElementById('p-cpassword');

    let ok = true;
    [fnameInput, phoneInput, emailInput, ageInput, genderInput, pwInput, cpwInput].forEach(inp => {
      if(inp && !mqValidateField(inp)) ok = false;
    });

    if(pwInput && cpwInput && pwInput.value !== cpwInput.value) {
      ok = false;
      const f = cpwInput.closest('.field');
      if(f) {
        f.classList.add('has-error');
        const err = f.querySelector('.field-error');
        if(err) err.textContent = "Passwords don't match.";
      }
    }

    const alertSuccess = patientForm.querySelector('.alert-success');
    const alertError   = patientForm.querySelector('.alert-error');

    if(!ok) {
      if(alertError) {
        alertError.textContent = "Please check the highlighted fields.";
        alertError.style.display = 'block';
        alertError.className = 'alert alert-error show';
      }
      return;
    }

    const email = emailInput.value.trim().toLowerCase();
    const newUser = {
      role: 'patient',
      name: fnameInput.value.trim(),
      phone: phoneInput.value.trim(),
      email: email,
      age: ageInput ? ageInput.value : '28',
      gender: genderInput ? genderInput.value : 'Female',
      password: pwInput.value
    };

    const submitButton = patientForm.querySelector('button[type="submit"]');
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = 'Creating your account…';
    }
    let response;
    try {
      response = await window.MediQFirebase.createPatientAccount(newUser);
    } catch (error) {
      response = { message: error.message || 'We could not create your account. Please try again.' };
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = 'Create patient account';
      }
    }
    if (!response?.user || !response.patient) {
      if (alertError) {
        alertError.textContent = response?.message || 'We could not create your account. Please try again.';
        alertError.className = 'alert alert-error show';
      }
      return;
    }

    const users = mqGetUsers();
    users.push({ ...response.patient });
    mqSetItem('mq_users', users);
    mqSetSession({
      role: 'patient',
      uid: response.user.uid,
      name: response.patient.name,
      email: response.patient.email,
      phone: response.patient.phone
    });

    if(alertError) alertError.style.display = 'none';
    if(alertSuccess) {
      alertSuccess.textContent = "Account created! Add your medical profile if you like.";
      alertSuccess.style.display = 'block';
      alertSuccess.className = 'alert alert-success show';
    }

    mqShowToast('Registration successful! Welcome to MediQ.', 'success');
    window.MediQMedicalProfile.open({
      mode: 'registration',
      onSkip: () => { window.location.href = 'dashboard.html'; }
    });
  });
}

/* ── Login Logic (Doctor & Patient Routes) ─────────────────── */
function mqInitLogin() {
  if (!/login\.html$/i.test(location.pathname)) return;
  const patientForm = document.querySelector('form[data-role-panel="patient"]') || document.getElementById('patient-login-form');
  const doctorForm  = document.querySelector('form[data-role-panel="doctor"]')  || document.getElementById('doctor-login-form');
  if(!patientForm && !doctorForm) return;
  const doctorLogin = new URLSearchParams(location.search).get('role') === 'doctor';
  if (patientForm) patientForm.style.display = doctorLogin ? 'none' : 'block';
  if (doctorForm) doctorForm.style.display = doctorLogin ? 'block' : 'none';

  // Patient login
  if(patientForm) {
    patientForm.addEventListener('submit', async function(e) {
      e.preventDefault();
      const emailInput = document.getElementById('patient-email') || document.getElementById('pl-email');
      const pwInput    = document.getElementById('patient-password') || document.getElementById('pl-password');
      const alertSuccess = patientForm.querySelector('.alert-success');
      const alertError   = patientForm.querySelector('.alert-error');

      if(!emailInput || !pwInput || !emailInput.value.trim() || !pwInput.value.trim()) {
        if(alertError) {
          alertError.textContent = "Please fill in both fields correctly.";
          alertError.style.display = 'block';
          alertError.className = 'alert alert-error show';
        }
        return;
      }

      const emailVal = emailInput.value.trim().toLowerCase();
      const pwVal    = pwInput.value;
      let user;
      let patient;
      try {
        await window.MediQFirebase.setPersistence(
          window.MediQFirebase.auth,
          window.MediQFirebase.browserSessionPersistence
        );
        const credential = await window.MediQFirebase.signInWithEmailAndPassword(
          window.MediQFirebase.auth, emailVal, pwVal
        );
        user = credential.user;
        patient = await window.MediQFirebase.ensurePatientRecord(user);
      } catch (error) {
        if(alertError) {
          alertError.textContent = error.message || "No account found with this email. Please register first.";
          alertError.style.display = 'block';
          alertError.className = 'alert alert-error show';
        }
        return;
      }

      const redirectTo = window.MediQAuth
        ? window.MediQAuth.login({
          role: 'patient',
          uid: user.uid,
          name: user.displayName || patient.name,
          email: user.email,
          phone: patient.phone || ''
        })
        : 'dashboard.html';

      if (patient.isNew) {
        window.MediQMedicalProfile.open({
          mode: 'registration',
          onSkip: () => { window.location.href = redirectTo; },
          onComplete: () => { window.location.href = redirectTo; }
        });
        return;
      }

      if(alertError) alertError.style.display = 'none';
      if(alertSuccess) {
        alertSuccess.textContent = `Welcome back, ${user.name.split(' ')[0]}! Continuing to your requested page…`;
        alertSuccess.style.display = 'block';
        alertSuccess.className = 'alert alert-success show';
      }

      mqShowToast(`Welcome back, ${user.name}!`, 'success');
      setTimeout(() => {
        window.location.href = redirectTo;
      }, 700);
    });
  }

  // Doctor login
  if(doctorForm) {
    doctorForm.addEventListener('submit', async function(e) {
      e.preventDefault();
      const idInput    = document.getElementById('doctor-id') || document.getElementById('dl-id');
      const pwInput    = document.getElementById('doctor-password') || document.getElementById('dl-password');
      const alertSuccess = doctorForm.querySelector('.alert-success');
      const alertError   = doctorForm.querySelector('.alert-error');

      if(!idInput || !pwInput || !idInput.value.trim() || !pwInput.value.trim()) {
        if(alertError) {
          alertError.textContent = "Please fill in both fields correctly.";
          alertError.style.display = 'block';
          alertError.className = 'alert alert-error show';
        }
        return;
      }

      const idVal = idInput.value.trim();
      const pwVal = pwInput.value;
      let credential;
      let doctorName;
      try {
        await window.MediQFirebase.setPersistence(
          window.MediQFirebase.auth,
          window.MediQFirebase.browserSessionPersistence
        );
        credential = await window.MediQFirebase.signInWithEmailAndPassword(
          window.MediQFirebase.auth, idVal, pwVal
        );
        const searchId = idVal.toLowerCase().split('@')[0];
        const doctor = mqGetDoctors().find(item =>
          item.email.toLowerCase() === idVal.toLowerCase() ||
          item.name.toLowerCase().includes(searchId)
        );
        doctorName = doctor?.name || credential.user.displayName || idVal;
        await window.MediQFirebase.assertDoctorAccount(credential.user);
      } catch (error) {
        if(alertError) {
          alertError.textContent = error.message || "Doctor email or password is incorrect.";
          alertError.style.display = 'block';
          alertError.className = 'alert alert-error show';
        }
        return;
      }
      const doc = { id: credential.user.uid, name: doctorName, dept: 'General Medicine' };

      const redirectTo = window.MediQAuth
        ? window.MediQAuth.login({
          role: 'doctor',
          id: doc.uid,
          name: doc.name,
          email: doc.email,
          dept: doc.dept || 'General Medicine',
        })
        : 'doctor-dashboard.html';
      localStorage.setItem('mq_active_doc_id', doc.uid);

      if(alertError) alertError.style.display = 'none';
      if(alertSuccess) {
        alertSuccess.textContent = `Welcome, ${doc.name}! Launching Clinical Station…`;
        alertSuccess.style.display = 'block';
        alertSuccess.className = 'alert alert-success show';
      }

      mqPlayHospitalChime();
      mqShowToast(`Doctor session verified for ${doc.name}`, 'success');
      setTimeout(() => {
        window.location.href = redirectTo;
      }, 700);
    });
  }
}

/* ── Home Page Live Board & Modal ─────────────────────────── */
function mqInitHome() {
  const boardRow = document.querySelector('.board-row .token-chip');
  if(boardRow) {
    const demos = ['G-231','C-104','O-058','P-077','D-019','N-043'];
    let tick = 0;
    setInterval(() => {
      tick++;
      boardRow.textContent = demos[tick % demos.length];
    }, 3200);
  }

  // Doctor modal on index.html
  const modal   = document.getElementById('doctor-modal');
  const overlay = document.getElementById('modal-overlay');
  if(!modal || !overlay) return;

  function openModal(card) {
    const photo = modal.querySelector('.modal-photo');
    if(photo) {
      photo.className = 'modal-photo ' + (card.dataset.color || 'c1');
      photo.textContent = card.dataset.initials || 'DR';
    }
    const nameEl   = modal.querySelector('#m-name');
    const specEl   = modal.querySelector('#m-spec');
    const bioEl    = modal.querySelector('#m-bio');
    const hoursEl  = modal.querySelector('#m-hours');
    const roomEl   = modal.querySelector('#m-room');
    const expEl    = modal.querySelector('#m-exp');
    const ratingEl = modal.querySelector('#m-rating');
    const bookBtn  = modal.querySelector('#m-book');

    if(nameEl)   nameEl.textContent   = card.dataset.name || 'Doctor';
    if(specEl)   specEl.textContent   = card.dataset.spec || 'Specialist';
    if(bioEl)    bioEl.textContent    = card.dataset.bio  || '';
    if(hoursEl)  hoursEl.textContent  = card.dataset.hours || 'Mon–Fri';
    if(roomEl)   roomEl.textContent   = 'Room ' + (card.dataset.room || '101');
    if(expEl)    expEl.textContent    = (card.dataset.exp || '10') + ' yrs exp';
    if(ratingEl) ratingEl.textContent = '★ ' + (card.dataset.rating || '4.9');

    if(bookBtn) {
      bookBtn.href = 'book-appointment.html?doc=' + encodeURIComponent(card.dataset.name || '');
    }

    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    overlay.classList.remove('open');
    document.body.style.overflow = '';
  }

  document.querySelectorAll('.doctor-card').forEach(card => {
    card.addEventListener('click', () => openModal(card));
  });

  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-close-2')?.addEventListener('click', closeModal);
  overlay.addEventListener('click', e => { if(e.target === overlay) closeModal(); });
  document.addEventListener('keydown', e => { if(e.key === 'Escape') closeModal(); });
}

/* ── Book Appointment Page ────────────────────────────────── */
async function mqInitBookAppointment() {
  const form = document.getElementById('book-appointment-form') || document.getElementById('book-form');
  if(!form) return;

  const session = mqGetSession();
  const nameInput   = document.getElementById('patient-name') || document.getElementById('ba-name');
  const phoneInput  = document.getElementById('patient-phone') || document.getElementById('ba-phone');
  const dateInput   = document.getElementById('appointment-date') || document.getElementById('ba-date');
  const timeInput   = document.getElementById('appointment-time');
  const docSelect   = document.getElementById('doctor-select') || document.getElementById('ba-doctor');
  const reasonInput = document.getElementById('visit-reason') || document.getElementById('ba-reason');

  if(session && session.name) {
    if(nameInput && !nameInput.value) nameInput.value = session.name;
    if(phoneInput && !phoneInput.value && session.phone) phoneInput.value = session.phone;
  }

  // Populate doctor select dropdown dynamically with registered doctors
  const docs = (await mqApi.getDoctors()).filter(doctor => {
    const key = `${String(doctor.name || '').trim().toLowerCase()}|${String(doctor.dept || doctor.department || '').trim().toLowerCase()}`;
    return key !== 'dr. naman chaudhary|general medicine' &&
      key !== 'dr. rohan verma|cardiology';
  });
  if(docSelect && docs && docs.length > 0) {
    const curVal = docSelect.value;
    docSelect.innerHTML = `<option value="">Select a doctor</option>` + docs.map(d => `
      <option value="${d.name}" data-dept="${d.dept || d.department}">${d.name} — ${d.dept || d.department}</option>
    `).join('');
    if(curVal) docSelect.value = curVal;
  }

  // Pre-select doctor if passed via URL ?doc=
  const urlParams = new URLSearchParams(window.location.search);
  const docParam = urlParams.get('doc');
  if(docSelect && docParam) {
    const decoded = decodeURIComponent(docParam).toLowerCase();
    for(let i = 0; i < docSelect.options.length; i++) {
      const optText = docSelect.options[i].text.toLowerCase();
      if(optText.includes(decoded) || docSelect.options[i].value.toLowerCase().includes(decoded)) {
        docSelect.selectedIndex = i;
        break;
      }
    }
  }

  if(dateInput) {
    dateInput.min = mqTodayStr();
    if(!dateInput.value) dateInput.value = mqTodayStr();
  }

  form.addEventListener('submit', function(e) {
    e.preventDefault();

    if(!nameInput.value.trim()) {
      mqShowToast('Please enter patient full name.', 'urgent');
      nameInput.focus();
      return;
    }
    if(!docSelect.value) {
      mqShowToast('Please select a doctor or department.', 'urgent');
      docSelect.focus();
      return;
    }

    const selectedOption = docSelect.options[docSelect.selectedIndex];
    const dept = selectedOption.dataset.dept || (selectedOption.text.includes('—') ? selectedOption.text.split('—')[1].trim() : 'General Medicine');
    const docName = (selectedOption.value || selectedOption.text).split('—')[0].trim();
    const patientName = nameInput.value.trim();
    const patientPhone = phoneInput ? phoneInput.value.trim() : '9876543210';
    const dateVal = (dateInput && dateInput.value) ? dateInput.value : mqTodayStr();
    const reasonVal = reasonInput ? reasonInput.value.trim() : 'General Consultation';

    const tokenCode = mqGenerateTokenCode(dept);

    let displayDate = dateVal;
    try {
      const dParts = dateVal.split('-');
      if(dParts.length === 3) {
        const dObj = new Date(parseInt(dParts[0]), parseInt(dParts[1]) - 1, parseInt(dParts[2]));
        const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        displayDate = `${String(dObj.getDate()).padStart(2, '0')} ${months[dObj.getMonth()]} ${dObj.getFullYear()}`;
      }
    } catch(err) {}

    const newToken = {
      code: tokenCode,
      patientName: patientName,
      patientPhone: patientPhone,
      patientEmail: session ? session.email : 'aditi@example.com',
      doctor: docName,
      doctorName: docName,
      dept: dept,
      date: displayDate,
      prefDate: displayDate,
      rawDate: dateVal,
      appointmentTime: timeInput ? timeInput.value : '',
      reason: reasonVal,
      status: 'Waiting',
      priority: 'Normal',
      vitals: { age: '28', gender: 'Adult', blood: 'O+', bp: '120/80', spo2: '99%' },
      createdAt: new Date().toISOString()
    };

    const tokens = mqGetTokens();
    tokens.push(newToken);
    mqSaveTokens(tokens);
    localStorage.setItem('mq_active_token', JSON.stringify(newToken));

    // Synchronize booking with Node.js backend
    mqApi.createToken(newToken);

    mqShowToast(`Token ${tokenCode} generated successfully!`, 'success');

    // Display the Token Result Card
    const resultCard = document.getElementById('token-result');
    if(resultCard) {
      resultCard.style.display = 'block';

      const codeEl = document.getElementById('token-result-code') || document.getElementById('tr-code');
      const docEl  = document.getElementById('token-result-doctor') || document.getElementById('tr-doctor');
      const dateEl = document.getElementById('token-result-date') || document.getElementById('tr-date');

      if(codeEl) codeEl.textContent = tokenCode;
      if(docEl)  docEl.textContent  = `${docName} · ${dept}`;
      if(dateEl) dateEl.textContent = `Date: ${displayDate} · Time: ${timeInput ? timeInput.value : '—'}`;

      let actionRow = document.getElementById('token-result-nav-actions');
      if(!actionRow) {
        actionRow = document.createElement('div');
        actionRow.id = 'token-result-nav-actions';
        actionRow.style.display = 'flex';
        actionRow.style.gap = '12px';
        actionRow.style.marginTop = '18px';
        actionRow.style.flexWrap = 'wrap';
        actionRow.innerHTML = `
          <a href="my-token.html" class="btn btn-primary btn-sm">Track in Live Queue →</a>
          <a href="dashboard.html" class="btn btn-outline btn-sm">Patient Dashboard</a>
          <a href="doctor-dashboard.html" class="btn btn-ghost btn-sm">View in Doctor Station</a>
        `;
        resultCard.appendChild(actionRow);
      }

      resultCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

/* ── My Token / Live Queue Page ───────────────────────────── */
function mqInitMyToken() {
  const table = document.getElementById('my-token-table');
  const tbody = document.getElementById('my-token-list') || document.getElementById('token-tbody');
  const emptyEl = document.getElementById('my-token-empty') || document.getElementById('token-empty');

  if(!tbody && !table) return;

  const session = mqGetSession();
  const allTokens = mqGetTokens();
  const userEmail = String(session?.email || '').trim().toLowerCase();
  const userUid = String(session?.uid || session?.id || '').trim().toLowerCase();
  const userName = String(session?.name || '').trim().toLowerCase();
  const isPatient = session?.role === 'patient';
  const tokens = isPatient ? allTokens.filter(t => {
    const email = String(t.patientEmail || '').trim().toLowerCase();
    const uid = String(t.patientId || t.patientUid || t.uid || '').trim().toLowerCase();
    if ((userEmail && email === userEmail) || (userUid && uid === userUid)) return true;
    return !email && !uid && !!userName && String(t.patientName || '').trim().toLowerCase() === userName;
  }) : allTokens;
  if(!tokens || tokens.length === 0) {
    if(table) table.style.display = 'none';
    if(emptyEl) {
      emptyEl.style.display = 'block';
      if (isPatient) {
        const message = emptyEl.querySelector('p');
        if (message) message.textContent = 'No tokens found for your account.';
      }
    }
    return;
  }

  if(table) table.style.display = '';
  if(emptyEl) emptyEl.style.display = 'none';

  const reversedTokens = tokens.slice().reverse();
  tbody.innerHTML = reversedTokens.map((t, idx) => {
    const isFirst = idx === 0;
    const tokenEmail = String(t.patientEmail || '').trim().toLowerCase();
    const tokenUid = String(t.patientId || t.patientUid || t.uid || '').trim().toLowerCase();
    const isMine = isPatient && ((userEmail && tokenEmail === userEmail) || (userUid && tokenUid === userUid) ||
      (!tokenEmail && !tokenUid && userName && String(t.patientName || '').trim().toLowerCase() === userName));
    const pillClass = t.status === 'Done' ? 'pill-done' : t.status === 'In Consultation' ? 'pill-serving' : t.status === 'Cancelled' ? 'pill-cancelled' : 'pill-waiting';
    return `
      <tr style="${isFirst ? 'background:var(--teal-soft);' : isMine ? 'background:var(--color-15-118-110-0-08);' : ''}">
        <td>
          <strong style="color:var(--amber); font-family:var(--font-mono); font-size:1.15rem; letter-spacing:0.04em;">${t.code}</strong>
          ${isFirst ? '<span style="margin-left:8px; font-size:0.68rem; font-weight:800; background:var(--teal); color:var(--palette-051a18); padding:2px 8px; border-radius:999px;">LATEST</span>' : ''}
          ${isMine ? '<span style="margin-left:6px; font-size:0.68rem; font-weight:700; background:var(--teal); color:var(--palette-fff); padding:2px 6px; border-radius:4px;">YOU</span>' : ''}
        </td>
        <td><strong>${t.patientName || 'Aditi Sharma'}</strong></td>
        <td>${t.doctorName || t.doctor || '—'} <span style="font-size:0.78rem; color:var(--slate);">(${t.dept || 'General'})</span></td>
        <td>${t.prefDate || t.date || '—'}</td>
        <td><span class="pill ${pillClass}">${t.status || 'Waiting'}</span></td>
      </tr>
    `;
  }).join('');
}

function mqHistoryDate(appointment) {
  const value = appointment.rawDate || appointment.prefDate || appointment.date;
  if (!value) return null;

  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function mqHistoryTimestamp(appointment) {
  const date = mqHistoryDate(appointment) || new Date(appointment.createdAt || 0);
  const time = appointment.appointmentTime || appointment.timeSlot || '';
  if (/^\d{2}:\d{2}$/.test(time) && !Number.isNaN(date.getTime())) {
    const [hours, minutes] = time.split(':').map(Number);
    date.setHours(hours, minutes, 0, 0);
  }
  return date.getTime();
}

function mqFormatHistoryDate(appointment) {
  const date = mqHistoryDate(appointment);
  if (!date) return appointment.date || 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }).format(date);
}

function mqFormatHistoryTime(appointment) {
  const time = appointment.appointmentTime || appointment.timeSlot || '';
  if (!time) return 'Time not recorded';
  if (!/^\d{2}:\d{2}$/.test(time)) return time;

  const [hours, minutes] = time.split(':').map(Number);
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  }).format(new Date(2000, 0, 1, hours, minutes));
}

function mqHistoryStatus(appointment) {
  const status = String(appointment.status || 'Waiting').trim();
  const normalized = status.toLowerCase();
  if (normalized === 'done' || normalized === 'completed') return 'Completed';
  if (normalized === 'cancelled' || normalized === 'canceled' || normalized === 'no-show') return 'Cancelled';
  if (normalized === 'in consultation') return 'In Consultation';
  if (normalized === 'waiting') {
    return mqHistoryTimestamp(appointment) > Date.now() ? 'Upcoming' : 'In Queue';
  }
  return status;
}

function mqEscapeText(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function mqBuildPatientRxFilename(patientName, tokenCode) {
  const safePatient = String(patientName || 'Patient')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const safeToken = String(tokenCode || 'RX')
    .trim()
    .replace(/[^a-zA-Z0-9-]+/g, '')
    .replace(/^-+|-+$/g, '');
  return `Prescription_${safePatient || 'Patient'}_${safeToken || 'RX'}.pdf`;
}

async function mqGeneratePdfFromElement(element, filename) {
  const opt = {
    margin: 10,
    filename,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };
  await window.html2pdf().set(opt).from(element).save();
}

async function mqHandleRxPdfDownload(button, prescription, errorTarget, appointment) {
  if (!button || !prescription) return;
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'Generating PDF...';
  if (errorTarget) errorTarget.hidden = true;

  try {
    const patientName = prescription.patientName || appointment?.patientName || mqGetSession()?.name || 'Patient';
    const tokenCode = prescription.appointmentId || appointment?.code || 'RX';
    const filename = mqBuildPatientRxFilename(patientName, tokenCode);
    const printableEl = document.getElementById('rx-printable-content');

    if (typeof window.html2pdf === 'function' && printableEl) {
      mqPopulateReadOnlyRxModal(appointment, prescription);
      await mqGeneratePdfFromElement(printableEl, filename);
    } else {
      const rxId = prescription.id || prescription.appointmentId;
      await mqApi.downloadPrescriptionPdf(rxId, filename);
    }
  } catch (err) {
    if (errorTarget) {
      errorTarget.textContent = err.message || 'Could not download prescription PDF. Please try again.';
      errorTarget.hidden = false;
    } else {
      mqShowToast(err.message || 'Could not download prescription PDF.', 'error');
    }
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function mqPopulateReadOnlyRxModal(appointment, prescription) {
  if (!prescription) return;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText('rx-modal-doc-name', prescription.doctorName || prescription.doctor || appointment?.doctorName || 'Doctor');
  setText('rx-modal-doc-dept', prescription.department || prescription.dept || appointment?.dept || 'General Medicine');
  setText('rx-modal-doc-lic', `Reg. No: ${prescription.regNo || prescription.license || 'MCI-101556'} · Room ${prescription.room || '101'}`);
  setText('rx-p-name', prescription.patientName || appointment?.patientName || mqGetSession()?.name || 'Patient');
  setText('rx-p-token', prescription.appointmentId || appointment?.code || '—');
  setText('rx-p-age', prescription.patientAgeSex || 'Adult');
  setText('rx-p-date', mqFormatHistoryDate(appointment || { date: String(prescription.issuedAt || '').slice(0, 10) }));
  setText('rx-p-diag', prescription.diagnosis || 'Clinical examination');

  const modalExtraEl = document.getElementById('rx-modal-extra-fields');
  if (modalExtraEl) {
    const extras = Array.isArray(prescription.extraFields) ? prescription.extraFields.filter(f => f && f.value) : [];
    if (extras.length) {
      modalExtraEl.innerHTML = extras.map(f => `<span style="margin-right:16px;"><strong>${mqEscapeText(f.label)}:</strong> ${mqEscapeText(f.value)}</span>`).join('');
      modalExtraEl.style.display = 'block';
    } else {
      modalExtraEl.innerHTML = '';
      modalExtraEl.style.display = 'none';
    }
  }

  const investigations = Array.isArray(prescription.investigations)
    ? prescription.investigations
    : (Array.isArray(prescription.labs) ? prescription.labs : []);
  setText('rx-modal-labs', investigations.length ? investigations.join(', ') : 'None indicated at this stage.');
  setText('rx-modal-advice', prescription.advice || 'Routine clinical advice.');
  setText('rx-modal-followup', prescription.followUpAfterDays || prescription.followup || 'As required');

  const medsTbody = document.getElementById('rx-modal-meds-list');
  if (medsTbody) {
    const meds = Array.isArray(prescription.medicines) ? prescription.medicines : [];
    medsTbody.innerHTML = meds.length
      ? meds.map((m, idx) => `
          <tr style="border-bottom:1px solid var(--palette-f1f5f9); font-size:0.86rem;">
            <td style="padding:6px; color:var(--palette-64748b);">${idx + 1}</td>
            <td style="padding:6px; font-weight:700; color:var(--palette-0f172a);">${mqEscapeText(m.name)}</td>
            <td style="padding:6px;">${mqEscapeText(m.dosage || m.dose || '—')}</td>
            <td style="padding:6px;"><span style="background:var(--palette-e0f2fe); color:var(--palette-0369a1); padding:2px 6px; border-radius:4px; font-weight:700;">${mqEscapeText(m.frequency || m.freq || '—')}</span></td>
            <td style="padding:6px;">${mqEscapeText(m.duration || m.dur || '—')}</td>
            <td style="padding:6px; color:var(--palette-475569);">${mqEscapeText(m.instructions || m.inst || '—')}</td>
          </tr>
        `).join('')
      : '<tr><td colspan="6" style="padding:10px 6px; color:var(--palette-64748b); text-align:center;">No medications prescribed.</td></tr>';
  }
}

function mqOpenReadOnlyRxModal(appointment, prescription) {
  const modal = document.getElementById('rx-modal-overlay');
  if (!modal || !prescription) return;

  mqPopulateReadOnlyRxModal(appointment, prescription);

  const downloadBtn = document.getElementById('rx-modal-download-btn');
  if (downloadBtn) {
    downloadBtn.onclick = () => mqHandleRxPdfDownload(downloadBtn, prescription, null, appointment);
  }

  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('rx-modal-open');
}

function mqCreateHistoryCard(appointment) {
  const card = document.createElement('article');
  card.className = 'panel-card appointment-history-card';

  const details = document.createElement('div');
  const token = document.createElement('div');
  token.className = 'appointment-history-token';
  token.textContent = appointment.code || 'Token unavailable';

  const doctor = document.createElement('h3');
  doctor.textContent = appointment.doctorName || appointment.doctor || 'Doctor not recorded';

  const department = document.createElement('p');
  department.className = 'appointment-history-department';
  department.textContent = appointment.dept || appointment.spec || 'Department not recorded';

  const schedule = document.createElement('div');
  schedule.className = 'appointment-history-schedule';
  const date = document.createElement('span');
  date.textContent = `Date: ${mqFormatHistoryDate(appointment)}`;
  const time = document.createElement('span');
  time.textContent = `Time slot: ${mqFormatHistoryTime(appointment)}`;
  schedule.append(date, time);
  details.append(token, doctor, department, schedule);

  if (appointment.prescription) {
    const diag = document.createElement('p');
    diag.className = 'last-rx-diagnosis';
    diag.style.fontSize = '0.84rem';
    diag.textContent = `Diagnosis: ${appointment.prescription.diagnosis || 'Clinical examination'}`;

    const actions = document.createElement('div');
    actions.className = 'last-rx-actions';
    actions.style.marginTop = '10px';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'btn btn-outline btn-sm';
    viewBtn.textContent = 'View Prescription';
    viewBtn.addEventListener('click', () => mqOpenReadOnlyRxModal(appointment, appointment.prescription));

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'btn btn-primary btn-sm';
    dlBtn.textContent = 'Download PDF';

    const errMsg = document.createElement('div');
    errMsg.className = 'history-rx-error';
    errMsg.hidden = true;

    dlBtn.addEventListener('click', () => mqHandleRxPdfDownload(dlBtn, appointment.prescription, errMsg, appointment));
    actions.append(viewBtn, dlBtn, errMsg);
    details.append(diag, actions);
  }

  const status = mqHistoryStatus(appointment);
  const badge = document.createElement('span');
  badge.className = `pill ${
    status === 'Completed' ? 'pill-done'
      : status === 'Cancelled' ? 'pill-cancelled'
        : status === 'In Queue' || status === 'In Consultation' ? 'pill-serving'
          : 'pill-waiting'
  }`;
  badge.textContent = status;

  card.append(details, badge);
  return card;
}

function mqInitAppointmentHistory() {
  const historyList = document.getElementById('history-list');
  if (!historyList) return;

  const session = mqGetSession();
  if (!session || session.role !== 'patient' || !session.email) {
    window.location.replace('login.html');
    return;
  }

  const loading = document.getElementById('history-loading');
  const empty = document.getElementById('history-empty');
  const error = document.getElementById('history-error');
  const retry = document.getElementById('history-retry');
  const lastRxSection = document.getElementById('last-rx-section');

  // Wire read-only prescription modal close controls
  const closeReadOnlyModal = () => {
    const modal = document.getElementById('rx-modal-overlay');
    if (modal) {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('rx-modal-open');
  };
  ['rx-modal-close', 'rx-modal-close-btn'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', closeReadOnlyModal);
  });
  document.getElementById('rx-modal-overlay')?.addEventListener('click', event => {
    if (event.target === event.currentTarget) closeReadOnlyModal();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.getElementById('rx-modal-overlay')?.classList.contains('open')) {
      closeReadOnlyModal();
    }
  });

  function renderLastAppointmentPrescription(lastAppt) {
    if (!lastRxSection) return;
    if (!lastAppt) {
      lastRxSection.hidden = true;
      lastRxSection.replaceChildren();
      return;
    }

    lastRxSection.hidden = false;
    const card = document.createElement('div');
    card.className = 'last-rx-card';

    const meta = document.createElement('div');
    meta.className = 'last-rx-meta';
    const eyebrow = document.createElement('div');
    eyebrow.style.cssText = 'font-size:0.72rem; font-weight:800; text-transform:uppercase; letter-spacing:0.06em; color:var(--teal);';
    eyebrow.textContent = 'Latest Visit Prescription';

    const title = document.createElement('h3');
    title.textContent = lastAppt.doctorName || lastAppt.doctor || 'Doctor';

    const sub = document.createElement('p');
    sub.textContent = `${lastAppt.dept || 'General Medicine'} · ${mqFormatHistoryDate(lastAppt)}`;
    meta.append(eyebrow, title, sub);

    if (lastAppt.prescription) {
      const diag = document.createElement('p');
      diag.className = 'last-rx-diagnosis';
      diag.textContent = `Diagnosis: ${lastAppt.prescription.diagnosis || 'Clinical examination'}`;
      meta.append(diag);

      const actions = document.createElement('div');
      actions.className = 'last-rx-actions';

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'btn btn-outline btn-sm';
      viewBtn.textContent = 'View Prescription';
      viewBtn.addEventListener('click', () => mqOpenReadOnlyRxModal(lastAppt, lastAppt.prescription));

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'btn btn-primary btn-sm';
      dlBtn.textContent = 'Download PDF';

      const errMsg = document.createElement('div');
      errMsg.className = 'history-rx-error';
      errMsg.hidden = true;

      dlBtn.addEventListener('click', () => mqHandleRxPdfDownload(dlBtn, lastAppt.prescription, errMsg, lastAppt));
      actions.append(viewBtn, dlBtn, errMsg);
      card.append(meta, actions);
    } else {
      const note = document.createElement('span');
      note.className = 'last-rx-empty-note';
      note.textContent = 'No prescription issued for this visit.';
      card.append(meta, note);
    }

    lastRxSection.replaceChildren(card);
  }

  async function loadHistory() {
    loading.hidden = false;
    empty.hidden = true;
    error.hidden = true;
    if (lastRxSection) lastRxSection.hidden = true;
    historyList.replaceChildren();

    try {
      const [appointments, lastAppt] = await Promise.all([
        mqApi.getAppointmentHistory(session.email),
        mqApi.getLastAppointment(session.email).catch(() => null)
      ]);
      loading.hidden = true;

      if (appointments.length === 0) {
        empty.hidden = false;
        return;
      }

      appointments.sort((a, b) => mqHistoryTimestamp(b) - mqHistoryTimestamp(a));
      const fallbackLast = appointments.find(a => mqHistoryStatus(a) === 'Completed') || appointments[0];
      renderLastAppointmentPrescription(lastAppt || fallbackLast);
      historyList.replaceChildren(...appointments.map(mqCreateHistoryCard));
    } catch (requestError) {
      console.error('Unable to load appointment history.', requestError);
      loading.hidden = true;
      error.hidden = false;
    }
  }

  retry?.addEventListener('click', loadHistory);
  loadHistory();
}

function mqRenderDepartmentMonitor(tokens) {
  const list = document.getElementById('dept-monitor-list');
  if (!list) return;

  const departmentDoctors = [
    { name: 'General Medicine', room: '101', doctor: 'Dr. Rohan Verma' },
    { name: 'Cardiology', room: '204', doctor: 'Dr. Anjali Rao' },
    { name: 'Orthopaedics', room: '118', doctor: 'Dr. Sameer Khanna' },
    { name: 'Pediatrics', room: '302', doctor: 'Dr. Meera Iyer' },
    { name: 'Dermatology', room: '210', doctor: 'Dr. Nisha Pillai' },
    { name: 'Neurology', room: '305', doctor: 'Dr. Arjun Kapoor' }
  ];
  const queueTokens = tokens || mqGetTokens();

  list.innerHTML = departmentDoctors.map(department => {
    const waitingCount = queueTokens.filter(token =>
      token.dept === department.name && token.status === 'Waiting'
    ).length;
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:var(--panel-elevated); border:1px solid var(--line); border-radius:8px;">
        <div>
          <div style="font-weight:700; font-size:0.86rem; color:var(--ink);">${department.name} <span style="font-size:0.75rem; color:var(--slate);">(${department.room})</span></div>
          <div style="font-size:0.74rem; color:var(--slate);">${department.doctor}</div>
        </div>
        <div style="text-align:right;">
          <span class="pill ${waitingCount > 0 ? 'pill-waiting' : 'pill-done'}">${waitingCount} waiting</span>
        </div>
      </div>
    `;
  }).join('');
}

/* ── Patient Dashboard Controller ─────────────────────────── */
function mqInitDashboard() {
  const greetingEl = document.getElementById('dashboard-greeting') || document.getElementById('dash-greeting');
  if(!greetingEl && !document.querySelector('.stat-grid')) return;

  const session = mqGetSession();
  const userName = session && session.name ? session.name : 'Aditi Sharma';
  const firstName = userName.split(' ')[0];

  const hour = new Date().getHours();
  const tod = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  if(greetingEl) {
    greetingEl.textContent = `Good ${tod}, ${firstName}`;
  }

  const tokens = mqGetTokens();
  mqRenderDepartmentMonitor(tokens);
  const userEmail = session && session.email ? session.email.toLowerCase() : '';
  const fullName = session && session.name ? session.name.toLowerCase() : '';

  // Filter tokens relevant to the current authenticated user
  const userTokens = tokens.filter(t => {
    if (!session || !session.name) return true;
    const matchEmail = userEmail && t.patientEmail && t.patientEmail.toLowerCase() === userEmail;
    const matchName = fullName && t.patientName && t.patientName.toLowerCase() === fullName;
    return matchEmail || matchName;
  });

  const waitingTokens = userTokens.filter(t => t.status === 'Waiting' || t.status === 'In Consultation');
  const activeToken = waitingTokens[waitingTokens.length - 1] || null;
  const pastTokens = userTokens.filter(t => t.status === 'Done' || t.status === 'Cancelled');

  // Real-time accurate calculation of patients ahead in this specific OPD queue
  let patientsAhead = 0;
  if (activeToken && activeToken.status === 'Waiting') {
    patientsAhead = tokens.filter(t => 
      (t.doctor === activeToken.doctor || t.dept === activeToken.dept) &&
      t.status === 'Waiting' &&
      t.code !== activeToken.code &&
      new Date(t.createdAt || 0) < new Date(activeToken.createdAt || 0)
    ).length;
  }

  // Update Stat Cards
  const statCards = document.querySelectorAll('.stat-grid .stat-card');
  if(statCards.length >= 4) {
    const tokenVal = statCards[0].querySelector('.stat-value');
    if(tokenVal) tokenVal.textContent = activeToken ? activeToken.code : '—';

    const aheadVal = statCards[1].querySelector('.stat-value');
    if(aheadVal) aheadVal.textContent = activeToken ? (activeToken.status === 'In Consultation' ? 'NOW IN ROOM' : String(patientsAhead)) : '0';

    const waitVal = statCards[2].querySelector('.stat-value');
    if(waitVal) waitVal.textContent = activeToken ? (activeToken.status === 'In Consultation' ? 'Calling' : `~${Math.max(5, (patientsAhead + 1) * 10)} min`) : '0 min';

    const pastVal = statCards[3].querySelector('.stat-value');
    if(pastVal) pastVal.textContent = String(pastTokens.length);
  }

  // Update Upcoming Appointment Panel Table
  const panelCards = document.querySelectorAll('.panel-card');
  if(panelCards.length > 0) {
    const upcomingPanel = panelCards[0];
    const upcomingTbody = upcomingPanel.querySelector('table tbody');
    if(upcomingTbody) {
      if(activeToken) {
        const pillClass = activeToken.status === 'In Consultation' ? 'pill-serving' : 'pill-waiting';
        upcomingTbody.innerHTML = `
          <tr>
            <td><strong style="color:var(--amber); font-family:var(--font-mono); font-size:1.1rem;">${activeToken.code}</strong></td>
            <td>${activeToken.doctorName || activeToken.doctor}</td>
            <td>${activeToken.dept}</td>
            <td>${activeToken.prefDate || activeToken.date}</td>
            <td><span class="pill ${pillClass}">${activeToken.status}</span></td>
          </tr>
        `;
      } else {
        upcomingTbody.innerHTML = `
          <tr>
            <td colspan="5" style="text-align:center; padding:18px; color:var(--slate);">
              No active upcoming appointments. <a href="book-appointment.html" class="link-teal">Book an appointment now →</a>
            </td>
          </tr>
        `;
      }
    }
  }

  // Update Recent Visits Table (Panel Card 1) with actual historical visits
  if(panelCards.length > 1) {
    const recentPanel = panelCards[1];
    const recentTbody = recentPanel.querySelector('table tbody');
    if(recentTbody) {
      if(pastTokens.length > 0) {
        recentTbody.innerHTML = pastTokens.slice().reverse().map(t => `
          <tr>
            <td><strong style="color:var(--amber); font-family:var(--font-mono); font-size:1.05rem;">${t.code}</strong></td>
            <td>${t.doctorName || t.doctor || '—'}</td>
            <td>${t.dept || 'General'}</td>
            <td>${t.prefDate || t.date || '—'}</td>
            <td><span class="pill ${t.status === 'Done' ? 'pill-done' : 'pill-cancelled'}">${t.status}</span></td>
          </tr>
        `).join('');
      } else {
        recentTbody.innerHTML = `
          <tr>
            <td colspan="5" style="text-align:center; padding:18px; color:var(--slate);">
              No past consultations completed yet.
            </td>
          </tr>
        `;
      }
    }
  }

  // Update Live Queue Snapshot Board with real tokens
  const boardEl = document.querySelector('.panel-card .board');
  if (boardEl) {
    const servingTokens = tokens.filter(t => t.status === 'In Consultation');
    const waitingList = tokens.filter(t => t.status === 'Waiting');
    if (servingTokens.length > 0 || waitingList.length > 0) {
      let boardHtml = `<div class="board-title"><span>NOW SERVING</span><span>OPD LIVE</span></div>`;
      servingTokens.slice(0, 3).forEach(t => {
        boardHtml += `
          <div class="board-row">
            <span class="token-code">${t.code}</span>
            <span class="token-meta"><div class="token-dept">${t.dept}</div><div class="token-status">In consultation (${t.doctorName || t.doctor})</div></span>
          </div>
        `;
      });
      waitingList.slice(0, 2).forEach(t => {
        boardHtml += `
          <div class="board-row">
            <span class="token-code">${t.code}</span>
            <span class="token-meta"><div class="token-dept">${t.dept}</div><div class="token-status waiting">${t.patientName} (${t.doctorName || t.doctor})</div></span>
          </div>
        `;
      });
      boardEl.innerHTML = boardHtml;
    }
  }

  // Patient quick action shortcuts: add Track Token if not present (patients only)
  const headerBtnDiv = document.querySelector('.app-header .container > div > div:last-child');
  const currentRole = window.MediQAuth?.getSession()?.role;
  if(currentRole !== 'doctor' && headerBtnDiv && !document.getElementById('patient-track-token-cta')) {
    const trackBtn = document.createElement('a');
    trackBtn.id = 'patient-track-token-cta';
    trackBtn.href = 'my-token.html';
    trackBtn.className = 'btn btn-outline btn-sm';
    trackBtn.style.marginLeft = '8px';
    trackBtn.textContent = 'Track My Token';
    headerBtnDiv.appendChild(trackBtn);
  }
}

/* ── Settings Page (Role-Aware Privacy & Options) ────────── */
function mqInitSettings() {
  const form = document.getElementById('settings-form');
  const clearBtn = document.getElementById('btn-clear-session');
  const session = mqGetSession();
  const role = window.MediQAuth?.getSession()?.role || session?.role;
  if (role === 'doctor') {
    document.getElementById('patient-track-token-cta')?.remove();
  }
  const patientMedicalSettings = document.getElementById('patient-medical-settings');
  if (patientMedicalSettings) {
    patientMedicalSettings.hidden = session?.role !== 'patient';
  }

  if(form) {
    const nameInp = document.getElementById('settings-name');
    const emailInp = document.getElementById('settings-email');
    const phoneInp = document.getElementById('settings-phone');

    if(session && session.name && nameInp) nameInp.value = session.name;
    if(session && session.email && emailInp) emailInp.value = session.email;
    if(session && session.phone && phoneInp) phoneInp.value = session.phone;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const updated = {
        ...(session || { role:'patient' }),
        name: nameInp.value.trim(),
        email: emailInp.value.trim(),
        phone: phoneInp.value.trim()
      };
      mqSetSession(updated);
      mqShowToast('Profile settings saved successfully!', 'success');
      mqRenderNav();

      // Sync with backend internal database
      if (updated.email) {
        mqApi.updateProfile(updated.email, updated);
      }
    });
  }

  // Role-Aware Quick Navigation Links in Settings Page (Strict Isolation)
  const quickNavBox = document.getElementById('quick-nav-card') ||
    document.querySelector('.panel-card a[href="dashboard.html"]')?.closest('.panel-card');
  if(quickNavBox) {
    const navContent = document.getElementById('quick-nav-links') || quickNavBox.querySelector('div');
    const role = window.MediQAuth?.getSession()?.role || session?.role;
    if(navContent) {
      if(role === 'doctor') {
        navContent.innerHTML = `
          <a href="doctor-dashboard.html" class="btn btn-primary btn-block">Doctor Station (Workstation)</a>
          <a href="my-token.html" class="btn btn-outline btn-block">Live OPD Queue</a>
          <a href="doctor-dashboard.html#patient-search" class="btn btn-outline btn-block">Patient History / Search</a>
        `;
      } else if(role === 'patient') {
        navContent.innerHTML = `
          <a href="dashboard.html" class="btn btn-outline btn-block">Patient Dashboard</a>
          <a href="book-appointment.html" class="btn btn-outline btn-block">Book New Appointment</a>
          <a href="my-token.html" class="btn btn-outline btn-block">View Live Token Tracker</a>
          <a href="dashboard.html" class="btn btn-ghost btn-block">Back to Home</a>
        `;
      } else {
        navContent.innerHTML = `
          <a href="login.html" class="btn btn-primary btn-block">Log In</a>
          <a href="register.html" class="btn btn-outline btn-block">Create Account</a>
          <a href="my-token.html" class="btn btn-outline btn-block">View Live Queue</a>
          <a href="index.html" class="btn btn-ghost btn-block">Back to Home</a>
        `;
      }
    }
  }

  if(clearBtn) {
    clearBtn.addEventListener('click', async () => {
      await mqClearSession();
      mqShowToast('Session cleared.');
      setTimeout(() => { window.location.href = 'login.html'; }, 500);
    });
  }
}

/* ── Forgot Password Page ─────────────────────────────────── */
function mqInitForgotPassword() {
  const form = document.getElementById('forgot-form');
  if(!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const emailInp = document.getElementById('reset-email');
    const email = emailInp ? emailInp.value.trim() : '';
    const alertEl = document.getElementById('reset-alert');
    const submitButton = form.querySelector('button[type="submit"]');
    if (!email || !mqIsValidEmail(email)) {
      if (alertEl) {
        alertEl.textContent = 'Enter a valid email address.';
        alertEl.className = 'alert alert-error show';
        alertEl.style.display = 'block';
      }
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Sending…';
    try {
      await window.MediQFirebase.sendPasswordResetEmail(email);
      if (alertEl) {
        alertEl.textContent = 'Password reset instructions sent! Check your inbox.';
        alertEl.className = 'alert alert-success show';
        alertEl.style.display = 'block';
      }
      mqShowToast('Reset link dispatched to your email.', 'success');
    } catch (error) {
      if (alertEl) {
        alertEl.textContent = error.message || 'Could not send reset instructions. Please try again.';
        alertEl.className = 'alert alert-error show';
        alertEl.style.display = 'block';
      }
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Send reset instructions';
    }
  });
}

/* ── Real-Time Cross-Tab / Cross-Page Synchronization ──────── */
window.addEventListener('storage', function(e) {
  if(e.key === 'mq_tokens' || e.key === 'mq_active_doc_id') {
    if(location.pathname.includes('doctor-dashboard')) {
      mqInitDoctorDashboard();
    } else if(location.pathname.includes('my-token')) {
      mqInitMyToken();
    } else if(location.pathname.includes('dashboard')) {
      mqInitDashboard();
    }
  }
});

/* ═══════════════════════════════════════════════════════════
   GLOBAL APPLICATION ENTRY POINT
   ═══════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', function() {
  // 1. Enforce strict role-based access privacy first
  if (!mqRoleGuard()) return;

  mqSeedData();
  mqInitNav();
  mqInitScrollNavbar();
  mqRenderNav();
  mqInitTelInputs();
  mqInitHome();
  mqInitRegister();
  mqInitLogin();
  mqInitBookAppointment();
  if (location.pathname.includes('my-token')) {
    mqInitMyToken();
    mqApi.getTokens().then(() => mqInitMyToken());
  } else {
    mqInitMyToken();
  }
  mqInitAppointmentHistory();
  mqInitDashboard();
  const patientMedicalSettings = document.getElementById('patient-medical-settings');
  const shouldLoadPatientMedical = !patientMedicalSettings || mqGetSession()?.role === 'patient';
  if (document.getElementById('medical-profile-summary') && shouldLoadPatientMedical) {
    const firebase = window.MediQFirebase;
    if (firebase?.onAuthStateChanged) {
      firebase.onAuthStateChanged(firebase.auth, user => {
        window.MediQMedicalProfile?.initDashboard(user);
        window.MediQDocumentUpload?.init(user);
      });
    } else {
      const profileSummary = document.getElementById('medical-profile-summary');
      if (profileSummary) profileSummary.textContent = 'We could not connect to your account. Please refresh the page.';
    }
  }
  mqInitDoctorDashboard();
  mqInitSettings();
  mqInitForgotPassword();

  // Background backend synchronization & live queue polling
  mqSyncFromBackend();
  mqStartQueuePolling();
});
