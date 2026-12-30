# Verification record

The application was exercised on Linux x64 using Node 24.24, Python 3.12.16, standalone MongoDB 7.0.24, and headless Chromium. All records were fictional. No live hospital, patient, device, pharmacy or dispatch service participated.

| Phase | Checks performed | Outcome |
|---|---|---|
| 1 · Foundation | Restored npm dependencies, built Vite, signed in with a cookie, read protected data and opened the dashboard against a standalone database | Passed |
| 2 · Resources | Registered and admitted patients, submitted competing bed requests, attempted stale and unavailable transfers, transferred, discharged, marked a bed clean, created an asset and recorded service | Passed |
| 3 · Monitoring | Tested note permissions, invalid readings, manual and simulated observations, duplicate events, response notes, acknowledgement and resolution, and a Socket.IO refresh in a second authenticated session | Passed |
| 4 · Models | Trained and evaluated both baselines, sent Express requests to FastAPI, checked missing history and repeated observations, and included new maintenance in forecasts | Passed |
| 5 · Reporting and controls | Opened all report choices, checked CSV contents and PDF signature for admission exports, tested settings, reset requests, temporary passwords, session revocation, audit search and guarded resource deletion | Passed |

The Node test runner reported nine passes, including the parent integration test and eight subtests. It also verified recovery from an injected uncommitted journal entry and rollback after a uniqueness violation. The script creates and removes its own temporary test database. See backend/tests/integration.test.js.

The browser smoke script visited all 11 top-level admin routes at 1440 and 390 CSS pixels. No document-level horizontal overflow was found. Wide tables have internal scrolling. All six patient tab views were opened. CSV and PDF export were exercised at both widths. An additional browser exercise used the forms to register and admit a patient, enter two manual observations, simulate one reading, acknowledge and resolve an event, discharge the patient, add a bed and an equipment record, and save thresholds.

## Boundaries

- Windows launchers were reviewed, but no Windows desktop, Windows service manager or MongoDB Compass GUI was available. The direct Python dependency wheels for the six initial runtime packages were checked for Python 3.12 on Windows x64. Full Windows installation was not executed.
- The package includes source and dependency manifests. The Windows setup builds the frontend and creates the environment. Vite reports a bundle size warning. npm may warn about deprecated dependencies, including Recharts 2 and transitive PDF packages.
- Browser sound output, OS printing and each possible filter/role combination were not exhaustively tested. No load, penetration, hospital acceptance or clinical validation testing was performed.
- The single-writer recovery design was exercised with real standalone MongoDB. Multi-server concurrency, power failures and network partitions have not been qualified.
- ML validation measures agreement with the synthetic labeling functions only. Details and actual measured metrics are in ml/README.md and ml/validation.txt.
