# SmartCare

**Intelligent hospital resource monitoring and predictive emergency alerts**

SmartCare is a software-only postgraduate demonstration. Use fictional information. It does not monitor real patients, certify equipment, provide medical advice, contact emergency services or integrate hardware. Alerts are in-app events. Estimates describe patterns in simulated data.

## Local Windows installation

Install these prerequisites on the same computer.

- Node.js 22.14 or newer with npm. Node 24 is recommended.
- Python 3.12 x64 with the Windows Python launcher and pip.
- MongoDB Community Server 7 or 8, installed as a Windows service. Start the MongoDB service from Services.
- MongoDB Compass, the desktop client. The local database server must be running even when Compass is closed.

Extract the ZIP to a writable folder such as C:\Projects\SmartCare. Keep the folder structure intact.

1. Double-click **Setup.bat** once. It installs Python dependencies in .venv, restores the locked npm packages, generates local secrets and builds the frontend. Internet access is required during setup.
2. Double-click **Run.bat**. Leave the window open. The first launch trains the baselines, verifies the services and creates the fictional dataset. Wait until the terminal displays the address.
3. Open **http://127.0.0.1:4000**. Use this exact host for cookie and origin checks. Press Ctrl+C in the terminal to stop the web and ML processes. MongoDB remains a separate local service.
4. In Compass, select Add new connection and paste **mongodb://127.0.0.1:27017/smartcare**. Connect and refresh after first launch. The database name is **smartcare**.

The default is a standalone loopback MongoDB instance. No Docker, cloud database, replica set, hardware or external API keys are required. Keep MongoDB bound to loopback and use a private development computer. Use only one running SmartCare instance with this database. Inspect it in Compass without editing application records while the server runs.

### Exact Command Prompt alternative

Run in the extracted directory containing package.json.

```cmd
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r ml\requirements.txt
npm ci
npm run setup
npm run build
npm run local
```

For subsequent runs, use only npm run local. After editing the React code, rerun npm run build. macOS/Linux users can replace the first two commands with python3.12 -m venv .venv and .venv/bin/python -m pip install -r ml/requirements.txt.

## Demo sign-in

| Role | Local email | Initial password |
|---|---|---|
| Admin | admin@smartcare.test | SmartDemo!42 |
| Doctor | doctor@smartcare.test | SmartDemo!42 |
| Nurse | nurse@smartcare.test | SmartDemo!42 |

These shared credentials are exclusively for a local demo. The remaining fictional staff have random passwords. Use Staff to issue a temporary password for any other staff member. A temporary password must be changed on sign-in. Forgot password places a request in the admin inbox and staff directory. An administrator verifies identity separately and gives the person a temporary password offline. There is no email delivery. Create another admin before changing the only admin password if you need a recovery account.

The seed script skips populated databases. It does not clear existing data. The dataset includes 30 patients, five doctors, eight nurses, one administrator, five departments, 40 beds, 30 inventory entries, 126 simulated readings, sample alerts, admissions, notes and service history. Equipment units sum the quantities across entries. To start another demo without erasing anything, stop the app and change the local database name in .env to smartcare_demo2, then start again.

## Suggested demonstration

1. Open Overview. Compare admissions with discharges and inspect occupancy. Change the period. The four headline cards pair eight live measures.
2. Open Patients. Register a fictional patient with a date of birth, care team and department. Select an available bed to admit immediately or admit from the patient page later. Leave the admission date blank for the current time. Open the profile tabs. Use Transfer bed, then check that the old bed is in Cleaning.
3. Use different browser profiles for different staff accounts. Sign in as the assigned nurse and record two manual readings. Alternatively select Simulate and choose Routine or Outlier twice. Manual and simulated histories are separate for model inputs. The first observation of each source cannot produce an estimate.
4. Open Emergency alerts. Trigger a drill on an admitted patient without an open drill. Check a second signed-in browser. Acknowledge, add response notes and resolve. Resolve all outstanding events before discharge. Bed status changes from Cleaning to Available only after a staff action.
5. Use Equipment to change stock and cumulative hours. Open an asset and record maintenance. Available stock must be zero for out-of-service or maintenance entries. Use Predictions to refresh a forecast and inspect priorities. Reported faults and estimates are separate.
6. Use Reports to select a report, department, dates and search term. CSV and PDF contain every matching row, including later pages. Print uses the browser print dialog. Report filter dates are UTC days. Bed and stock reports use current snapshots filtered by last update. Department statistics group registrations by department.
7. Inspect Staff, Audit log and Settings. Enable sound in Edit profile and use Test notification sound in each browser tab if autoplay is blocked. All alerts remain in software. Only newly active events trigger a sound.

## Development and verification

- npm run local manages FastAPI on 127.0.0.1:8091 and Express with the compiled SPA and Socket.IO on 127.0.0.1:4000. The launcher checks the ML service before the first seed. The React client calls relative /api routes. MongoDB uses port 27017.
- npm start runs Express alone. For separate startup, run the following commands from the root in separate terminals after setup. Leave the first one running. The seed command is for an empty demo database only.
  
  ```cmd
  .venv\Scripts\python.exe -m uvicorn ml.app:app --env-file .env --host 127.0.0.1 --port 8091
  npm run seed
  npm start
  ```

- For hot reload, set APP_ORIGIN=http://127.0.0.1:5173 in .env, use the separate startup above, then npm run dev. The Vite server proxies /api and Socket.IO. Restore APP_ORIGIN=http://127.0.0.1:4000 before returning to the local launcher.
- With local MongoDB and ML running, execute **npm test** in a second terminal. The integration suite uses port 4198 and a new randomly named smartcare_test_ database on port 27017. It drops only that temporary database after the test.
- To run the optional browser smoke test, keep the seeded app running with unchanged credentials. Run the following commands from the project root.
  
  ```cmd
  .venv\Scripts\python.exe -m pip install playwright
  .venv\Scripts\python.exe -m playwright install chromium
  .venv\Scripts\python.exe tests\browser.py
  ```

- Reproduce the model evaluation with .venv\Scripts\python.exe -m ml.baseline. See ml/README.md and ml/validation.txt.
- See ARCHITECTURE.md for ownership, API contracts, crash recovery and deployment limits. See VERIFICATION.md for test coverage.

## Troubleshooting

- A refusal on 27017 indicates that the database service is unreachable. Check MongoDB Server in Windows Services, the local port and the connection in Compass. Installing Compass alone does not install a running database service.
- If 4000 or 8091 is occupied, stop the previous SmartCare process and relaunch. The first run may take longer while Python imports packages and seed predictions are calculated.
- For invalid origin errors, use the exact URL printed by the launcher and check APP_ORIGIN. Reopen the app after changing .env. Run npm run setup if .env is absent. Existing .env files are preserved.
- If ML stops, the app can still store new readings and reports unavailable estimates. Restore the service and add a new reading or refresh the equipment estimate. A failed historical estimate is retained as unavailable.
- Vite can report large frontend chunks. The PDF renderer and embedded fonts load on the first PDF export. All fonts and scripts are served locally after installation.
