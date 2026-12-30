import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { uri, prod } from './config/index.js';
import {
  init,
  User,
  Department,
  Patient,
  Admission,
  Bed,
  Equipment,
  EquipmentMaintenance,
  MedicalRecord,
  EmergencyAlert,
  Settings,
  VitalReading,
  PatientRiskPrediction,
  Notification,
  AuditLog,
} from './models/index.js';
import { sample, flags } from './routes/clinical.js';
import { analyze, forecast } from './services/analysis.js';
import { alertDocuments } from './services/events.js';
import { reminders } from './routes/resources.js';
import { commit, tx } from './services/write.js';
const ago = (n) => new Date(Date.now() - n * 86400000);
const tag = (p, i) => p + '-' + String(i + 1).padStart(3, '0');
export async function seed() {
  if (prod || !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/smartcare[\w-]*(?:\?|$)/.test(uri))
    throw Error('Seed is restricted to local smartcare databases');
  await init();
  for (const model of Object.values(mongoose.models))
    if (model !== Settings && (await model.exists({}))) {
      console.info('Existing data found. No seed changes.');
      return;
    }
  const probe = await analyze('patient', {
    age: 33,
    hr: 80,
    rr: 16,
    temp: 37,
    spo2: 99,
    sys: 117,
    dia: 76,
    previousHr: 81,
    previousSpo2: 98,
  });
  if (!probe.risk) throw Error('Start the Python ML service with the same ML_KEY before seeding');
  const settings = await Settings.findOne();
  const docs = [],
    add = (x) => {
      docs.push(x);
      return x;
    };
  const deps = ['Cardiology', 'Neurology', 'Orthopedics', 'General Medicine', 'Emergency'].map((name) =>
    add(new Department({ name })),
  );
  const department = (i) => deps[i % 5]._id;
  const makeStaff = async (role, names) => {
    const result = [];
    for (const [i, name] of names.entries()) {
      const email = role.toLowerCase() + (i ? i + 1 : '') + '@smartcare.test';
      result.push(
        add(
          new User({
            name,
            role,
            email,
            department: department(i),
            hash: await bcrypt.hash(i ? crypto.randomUUID() : 'SmartDemo!42', 12),
          }),
        ),
      );
    }
    return result;
  };
  const [u] = await makeStaff('Admin', ['Aarav Mehta']);
  const doctors = await makeStaff('Doctor', [
    'Dr. Maya Nair',
    'Dr. Kabir Shah',
    'Dr. Reva Kumar',
    'Dr. Tara Sen',
    'Dr. Neel Bose',
  ]);
  const nurses = await makeStaff('Nurse', [
    'Priya Das',
    'Leo Roy',
    'Asha Rao',
    'Nina Jain',
    'Zoya Ray',
    'Aryan Das',
    'Varsha Pal',
    'Farah Paul',
  ]);
  const beds = Array.from({ length: 40 }, (_, i) =>
    add(
      new Bed({
        code: tag('B', i),
        ward: 'Ward ' + String.fromCharCode(65 + (i % 5)),
        department: department(i),
        floor: String(1 + (i % 5)),
        type: i % 3 ? 'Standard' : 'Observation',
        status: i < 21 ? 'Occupied' : i < 34 ? 'Available' : i < 38 ? 'Cleaning' : 'Maintenance',
        cleaned: ago((i % 3) + 1),
      }),
    ),
  );
  const names = [
    'Aditi Sharma',
    'Rohan Menon',
    'Meera Kapoor',
    'Neil Raman',
    'Isha Das',
    'Vihaan Roy',
    'Nila Kumar',
    'Tanya Verma',
    'Anika Paul',
    'Aditya Iyer',
    'Rishi Shah',
    'Manu Gupta',
    'Zara Nair',
    'Dev Patel',
    'Kiran Mehra',
    'Rhea Thomas',
    'Amal Raj',
    'Mira Joseph',
    'Riya Singh',
    'Sahil Dev',
    'Aman Bose',
    'Pia Reddy',
    'Rahul Rao',
    'Noor Ali',
    'Manav Nair',
    'Arya Venu',
    'Dina Khan',
    'Samir George',
    'Sara Varun',
    'Vikram Rao',
  ];
  const schedule = [
    0.12, 0.19, 1.2, 2.1, 2.5, 3.2, 4.2, 4.3, 4.5, 5.1, 6.1, 7.1, 7.2, 7.4, 8.1, 9.1, 10.2, 10.3, 11.1,
    12.1, 13.1, 3.3, 6.3, 7.3, 9.2, 10.5, 13.2, 13.4,
  ];
  for (let i = 0; i < 30; i++) {
    const admitted = i < 21,
      at = ago(schedule[i] || 0.01),
      age = 22 + ((i * 13) % 58),
      dob = new Date();
    dob.setUTCFullYear(dob.getUTCFullYear() - age);
    dob.setUTCHours(0, 0, 0, 0);
    const p = add(
      new Patient({
        name: names[i],
        code: tag('PT', i),
        age,
        dob,
        gender: i % 2 ? 'Male' : 'Female',
        blood: ['B+', 'O+', 'AB+', 'A-'][i % 4],
        phone: '000000' + String(1000 + i),
        email: 'patient' + i + '@example.test',
        emergency: 'Demo contact · 0000000000',
        address: 'Training campus, Block ' + ((i % 5) + 1),
        history: 'Fictional intake record for training.',
        conditions: 'Not recorded',
        allergies: 'Unknown',
        doctor: doctors[i % 5]._id,
        nurse: nurses[i % 8]._id,
        department: department(i),
        status: admitted ? 'Admitted' : i < 28 ? 'Discharged' : 'Registered',
        createdAt: at,
      }),
    );
    if (i >= 28) continue;
    const b = beds[i];
    add(
      new Admission({
        patient: p.id,
        department: p.department,
        bed: b.id,
        admittedAt: at,
        dischargedAt: admitted ? null : ago([1.1, 2.2, 4.1, 4.3, 5.4, 7.1, 10.1][i - 21]),
        createdAt: at,
      }),
    );
    add(
      new MedicalRecord({
        patient: p.id,
        author: p.doctor,
        kind: 'Treatment',
        note: 'DEMO · Intake reviewed. Training case ' + p.code,
        createdAt: at,
      }),
    );
    if (!admitted) continue;
    b.patient = p._id;
    p.bed = b._id;
    p.admittedAt = at;
    if (i < 3)
      add(
        new Notification({
          kind: 'Admission',
          patient: p.id,
          related: p.id,
          message: p.name + ' · Admission',
          createdAt: at,
        }),
      );
    let previous;
    for (let t = 5; t >= 0; t--) {
      const when = ago(Math.min(0.013 * t + 0.002, schedule[i] * 0.8));
      const x =
        i % 6 === 0 && t === 0
          ? sample(true)
          : i % 4 === 1 && t === 0
            ? { ...sample(), hr: 113, rr: 23 }
            : sample();
      const common = { patient: p.id, department: p.department, simulated: true, createdAt: when };
      const v = add(
        new VitalReading({ ...x, ...common, by: p.nurse, at: when, abnormal: flags(x, settings) }),
      );
      const pred = await analyze('patient', {
        ...x,
        age,
        previousHr: previous?.hr ?? null,
        previousSpo2: previous?.spo2 ?? null,
      });
      if (t < 5 && !pred.risk) throw Error(pred.reason);
      add(new PatientRiskPrediction({ ...common, ...pred, at: when, reading: v.id }));
      p.risk = pred.risk;
      previous = x;
      if (v.abnormal.length) {
        const [a, n, l] = alertDocuments(p, u, {
          type: 'Abnormal vitals',
          severity: i % 6 === 0 ? 'High' : 'Medium',
          description: 'Outside demonstration ranges: ' + v.abnormal.join(', '),
          simulated: true,
        });
        if (i > 6) {
          a.status = 'Resolved';
          a.openKey = undefined;
          a.notes.push({ by: u.id, text: 'Resolved training example', at: ago(0.001) });
        } else if (i === 1) {
          a.status = 'Acknowledged';
          a.notes.push({ by: p.nurse, text: 'Drill acknowledged', at: new Date() });
        }
        for (const item of [a, n, l]) {
          item.createdAt = when;
          add(item);
        }
      }
    }
    if (i === 0 || i > 10) {
      const [a, n, l] = alertDocuments(p, u, {
        type: 'Emergency drill',
        severity: i ? 'Low' : 'Critical',
        description: 'Simulated response exercise',
        simulated: true,
      });
      const time = i ? ago(1 + ((i * 7) % Math.floor(schedule[i]))) : ago(0.0005);
      if (i) {
        a.status = 'Resolved';
        a.openKey = undefined;
        a.notes.push({ by: p.doctor, text: 'Exercise complete', at: time });
      }
      for (const item of [a, n, l]) {
        item.createdAt = time;
        add(item);
      }
    }
  }
  const categories = [
    'Ventilator',
    'Oxygen Cylinder',
    'Patient Monitor',
    'Wheelchair',
    'ECG Machine',
    'Infusion Pump',
    'Other',
  ];
  const equipment = [];
  for (let i = 0; i < 30; i++) {
    const category = categories[i % 7],
      quantity = i % 7 === 1 ? 8 : 1,
      status =
        i % 11 === 0
          ? 'Under Maintenance'
          : i % 13 === 0
            ? 'Out of Service'
            : i % 3 === 0
              ? 'In Use'
              : 'Available',
      available = status === 'Available' ? quantity : status === 'In Use' ? Math.floor(quantity / 2) : 0;
    const hours = 700 + i * 500,
      last = ago(35 + i * 6),
      next = ago(3 - i * 3);
    const e = add(
      new Equipment({
        code: tag('EQ', i),
        name: category === 'Other' ? 'Portable light' : category,
        category,
        manufacturer: 'SimLab ' + ((i % 4) + 1),
        serial: tag('LAB', i),
        location: beds[i].ward,
        department: department(i),
        purchase: ago(600 + i * 65),
        warranty: ago(100 - i * 25),
        quantity,
        available,
        status,
        hours,
        faults: i % 6,
        last,
        next,
        usage: [
          { by: u.id, hours: hours - 60, at: last, available: 0 },
          { by: u.id, hours, available, at: new Date() },
        ],
      }),
    );
    add(
      new EquipmentMaintenance({
        equipment: e.id,
        department: e.department,
        by: u.id,
        at: last,
        next,
        note: 'DEMO · Scheduled inspection completed',
        hours: hours - 60,
      }),
    );
    e.forecast = await forecast(e, 1);
    equipment.push(e);
  }
  add(new AuditLog({ user: u.id, action: 'Initialized fictional training data' }));
  await tx(() => commit(...docs));
  for (const e of equipment) await reminders(e);
  console.log('Seed complete · 30 patients, 40 beds, 30 assets, 14 staff, 5 departments');
}
if (process.argv[1]?.endsWith('seed.js')) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 });
    await seed();
  } finally {
    await mongoose.disconnect();
  }
}
