# MediQ — Hospital OPD Queue & Clinical Workstation

A complete outpatient department (OPD) queue coordination and clinical EHR workstation.

## Architecture

```
MediQ/
├── frontend/                     # Client Web Application
│   ├── index.html                # Home Landing Page & Doctor Directory
│   ├── login.html                # Patient & Doctor Authentication Portal
│   ├── register.html             # Patient & Doctor Registration
│   ├── dashboard.html            # Patient OPD Dashboard
│   ├── doctor-dashboard.html     # Doctor Clinical Station & Digital Prescription Pad
│   ├── book-appointment.html     # OPD Appointment Booking & Token Generator
│   ├── my-token.html             # Live OPD Queue & Token Tracker
│   ├── settings.html             # Account Preferences & Notification Settings
│   ├── forgot-password.html      # Account Recovery
│   ├── firebase-client.js        # Firebase Auth, Firestore, and Storage client
│   ├── medical-profile.js        # Optional medical profile dialog
│   ├── document-upload.js        # Private patient report uploads
│   ├── styles.css                # Global Healthcare Light Theme
│   └── script.js                 # Frontend Controller & Real-Time API Client
│
├── backend/                      # Complete Backend Server & Internal Database
│   ├── server.js                 # Express REST API Server & Frontend Host
│   ├── database.js               # Internal Relational Database Engine (SQLite + JSON)
│   ├── package.json              # Backend Package Manifest
│   └── data/
│       ├── existing SQLite file # SQLite Relational Database (filename retained for compatibility)
│       └── db.json               # JSON Data Mirror & Inspection
│
├── firestore.rules               # Patient and doctor record access rules
├── storage.rules                 # Private report upload and read rules
├── firebase.json                 # Firebase rules deployment config
├── package.json                  # Root NPM Configuration
└── README.md                     # Documentation
```

---

## Internal Database Engine

MediQ uses a zero-configuration, self-contained internal database with dual persistence:
1. **SQLite**: High-performance relational database with structured tables (`doctors`, `users`, `tokens`, `audit_logs`).
2. **JSON Mirror (`db.json`)**: Live-synchronized human-readable file for instant inspection, debugging, and portability.

### Database Tables:
* **`doctors`**: Staff ID, name, department, specialization, room, schedule, credentials.
* **`users`**: Patient registration records, demographics, contact info, credentials.
* **`tokens`**: Real-time queue appointments, status (`Waiting`, `In Consultation`, `Done`, `Cancelled`), priority, clinical vitals, and digital prescriptions.
* **`audit_logs`**: Timestamped operational event log for all consultations, bookings, and logins.

---

## RESTful API Endpoints

| Category | Method | Endpoint | Description |
|---|---|---|---|
| **System** | `GET` | `/api/health` | Uptime, database engine, and active queue counts |
| **Auth** | `POST` | `/api/auth/register` | Register new patient or doctor account |
| **Auth** | `POST` | `/api/auth/login` | Universal doctor/patient authentication |
| **Auth** | `POST` | `/api/auth/forgot-password` | Dispatches password reset instructions |
| **Users** | `GET` | `/api/users` | List registered patients (safe view) |
| **Users** | `PATCH` | `/api/users/:email` | Update patient profile details |
| **Doctors** | `GET` | `/api/doctors` | List all doctors (filterable by `?dept=`) |
| **Doctors** | `GET` | `/api/doctors/:id` | Get single doctor information |
| **Doctors** | `POST` | `/api/doctors` | Register new doctor directly |
| **Doctors** | `PATCH` | `/api/doctors/:id/status` | Update OPD status (`active`, `break`, `closed`) |
| **Queue** | `GET` | `/api/tokens` | List queue tokens (filterable by doctor, dept, status) |
| **Queue** | `GET` | `/api/tokens/:code` | Get specific token details & prescription |
| **Queue** | `POST` | `/api/tokens` | Book appointment & issue queue token |
| **Queue** | `POST` | `/api/tokens/walk-in` | Direct emergency walk-in token entry |
| **Queue** | `POST` | `/api/tokens/call-next` | Doctor "Call Next" patient from waiting queue |
| **Queue** | `PATCH` | `/api/tokens/:code` | Update status, vitals, or digital prescription |
| **Queue** | `DELETE` | `/api/tokens/:code` | Cancel / remove token |
| **Prescriptions** | `GET` | `/api/prescriptions` | Retrieve digital prescriptions by token/patient |
| **Analytics** | `GET` | `/api/stats` | Live OPD counts per department |
| **Audit** | `GET` | `/api/audit-logs` | Database transaction audit trail |
| **Database** | `GET` | `/api/database/export` | Export entire database as JSON |
| **Database** | `POST` | `/api/reset-data` | Reset to clean factory seed state |

---

## How to Run

```bash
# From workspace root
npm start
```
Open **`http://localhost:3000`** in your browser.

## Medical Profiles and Private Reports

Patient authentication and medical records use the Firebase project configured in
`frontend/firebase-client.js`. Queue and appointment data continue to use the
existing Express + SQLite/JSON backend.

Before patient signup/sign-in can finish, create the Firestore database and
deploy its rules. Patient authentication provisions `patients/{uid}` as part
of signup and sign-in. Report uploads additionally require Firebase Storage.

1. Enable Email/Password and Google providers in Firebase Authentication.
2. Create a Cloud Firestore database for the configured project.
3. Publish the Firestore rules with
   `firebase deploy --only firestore:rules --project mediq-65247`.
4. Create the Firebase Storage bucket and publish its rules with
   `firebase deploy --only storage --project mediq-65247`.
5. Create each doctor account in Firebase Authentication. In Firestore, add a
   `doctorAccess/{uid}` document for each approved doctor with
   `{ "email": "doctor@example.com", "enabled": true }`. Only a Firebase project
   administrator can create or change these access records.

Patient records are stored at `patients/{firebaseUid}`. Document binaries live
in `patients/{firebaseUid}/documents/` in Storage, while labels, sanitized
filenames, file type, size, upload date, and Storage paths are stored in the
patient's Firestore medical profile. The UI reads files through the authenticated
Firebase SDK instead of exposing public download-token URLs. Doctors can read
patient records and reports but cannot change them. Medical profile data is not
stored in browser localStorage.

The Storage rules also read the patient's Firestore document to enforce the
five-file limit; enable Firebase's cross-service rules access when prompted.
Browser downloads use authenticated Storage reads and may require the bucket's
CORS configuration to allow the app's origin.
