# SmartCare architecture

## Request path

React and React Router render a single-page application. Ant Design provides dialogs, dropdowns, skeletons and pagination. Tailwind utility classes and component CSS share the same palette. Recharts draws charts, Framer Motion handles route transitions and Lucide supplies icons. Axios calls the same-origin Express API. Express serves the compiled application, uses Mongoose for local MongoDB and calls the local FastAPI service with numeric features. Socket.IO sends a refresh signal after successful changes. Each client refetches its authorized view. A timed refresh covers missed messages.

## Data ownership

| Model | Relationships and purpose |
|---|---|
| User | Unique email, role, department, password hash, session epoch, activity state and sound preference |
| Department | Unique display name referenced by resources and staff |
| Patient | Unique generated code, demographics, history, assigned doctor/nurse, current bed and status |
| Bed | Unique code, department, ward, occupancy, current patient, cleaning status |
| Admission | Patient, department, admission and discharge times, last bed and transfer entries |
| MedicalRecord | Patient, author, record kind and note |
| Equipment | Unique serial and code, department, inventory, usage history and latest forecast |
| EquipmentMaintenance | Asset, author, service record, hours, next service and department |
| VitalReading | Patient, department, recorder, six values, flags, source and timestamp |
| PatientRiskPrediction | Unique reading reference, patient, model inputs, estimate or reason, timestamp |
| EmergencyAlert | Patient, bed and team at trigger, event key, severity, status and responses |
| Notification | Related record, optional patient, message and users who have read it |
| AuditLog | Acting user, action, related record ID and timestamp |
| Settings | A singleton with editable demonstration ranges and stock/reminder thresholds |

Mongoose assigns collection names and ObjectId references. All domain models have creation and update timestamps. The pending_writes collection is reserved for recovery. Do not manually edit it.

## REST surface

Routes below have the /api prefix. Use JSON and send X-SmartCare: 1 for mutations. Success responses are JSON objects or lists. Failures use an error string and HTTP status. JWT sessions are HTTP-only, SameSite=Strict cookies with an eight-hour lifetime. Logout and password changes invalidate earlier sessions. Passwords use bcrypt. Protected requests reload active account and role state. Account and password endpoints enforce a request limit. Cross-origin writes are rejected.

| Method | Route | Access |
|---|---|---|
| GET | /health | Public API readiness |
| POST | /login, /forgot | Public sign-in and administrator-assisted recovery |
| GET, PUT | /me | Session and profile |
| POST | /logout, /password | Session controls |
| GET | /workspace | Role-scoped data and database aggregations |
| POST, PUT | /staff, /staff/:key | Admin account management |
| POST | /staff/:key/reset | Admin temporary password |
| POST, PUT, DELETE | /patients, /patients/:key | Admin registration, editing and unused registrations |
| POST | /patients/:key/assign | Admin admission/transfer or assigned nurse transfer |
| POST | /patients/:key/discharge | Admin after outstanding alerts close |
| GET, POST | /patients/:key/notes | Assigned team; diagnosis and treatment for doctors, nursing records for nurses, all for admins |
| POST | /patients/:key/vitals | Admin or assigned nurse, admitted patient |
| POST, PUT, DELETE | /beds, /beds/:key | Admin inventory and nurse non-occupancy status changes |
| POST, PUT, DELETE | /equipment, /equipment/:key | Admin inventory and unused assets |
| POST | /equipment/:key/maintenance, /equipment/:key/forecast | Admin service history and forecasts |
| POST | /alerts, /alerts/:key | Scoped trigger and response; staff assignment is admin-only |
| POST | /read | Mark visible notifications read |
| GET | /audit?page=1&size=12&user=&q= | Admin activity search with bounded server pagination |
| PUT | /settings | Admin threshold and reminder configuration |

Account dashboards and reports share the same scoped data. Staff see assigned patients, the bed overview and their alert assignments. Reassigned responders can see the relevant alert without access to the full unrelated chart. Reports, ordinary list filtering and pagination run in the browser over this scoped workspace. Admin inventory is excluded from staff responses. When handling larger volumes, move report, search and time-series pagination to dedicated server endpoints and apply retention policies.

## Local consistency and recovery

The intended deployment uses one API process and one standalone MongoDB instance. The application serializes critical mutations. Unique partial indexes guard the patient-to-bed, bed-to-patient and active admission relationships. A transfer must provide the current bed ID, and a destination must be available in the same department. A vacated bed returns to cleaning. Admission history captures each transfer. A unique unresolved event key combines patient, normalized type and simulation source. Further abnormal readings for the same open event create notifications without additional simultaneous alerts.

The write service validates documents, records before-images in a durable journal and saves the affected documents in order. On failure it restores prior values in reverse order. Startup and queued writes first recover any unfinished journal. This compensating strategy does not provide database transaction isolation. Separate writers, manual edits and multiple API processes are outside its design. Avoid reading a backup or manipulating collections while the application is active. Unused resources may be removed, while historical records and disabled staff remain traceable.

## Future ingestion

backend/services/events.js exposes alertDocuments(patient, actor, event). A future authenticated ingestion adapter would validate a device identity and timestamp, resolve a permitted patient, enforce event idempotency, then call the existing event builder inside the serialized commit path. The current project has no device endpoint, radio, hardware listener, device credentials or simulated connection indicator.

## Limits

This is a demonstration for local use with fictional records. It has no certified clinical alarm delivery, escalation service, independent clinical validation, tamper-proof external logging, production identity provider, high availability or verified compliance controls. Socket updates need a connected browser. Browser sound can be blocked. Real deployment would require a separate security, privacy, operational safety and clinical review.
