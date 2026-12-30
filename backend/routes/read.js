import { Router } from 'express';
import {
  Patient,
  Department,
  User,
  Bed,
  Equipment,
  EmergencyAlert,
  PatientRiskPrediction,
  VitalReading,
  EquipmentMaintenance,
  Notification,
  Settings,
  AuditLog,
  Admission,
  MedicalRecord,
} from '../models/index.js';
import { scope, patientFor, admin, id, check } from '../middleware/core.js';
export const read = Router();
read.get('/workspace', async ({ u }, res) => {
  const all = u.role === 'Admin',
    s = scope(u),
    patients = await Patient.find(s).sort({ createdAt: -1 }).lean();
  const today = new Date().toISOString().slice(0, 10);
  for (const p of patients) {
    const dob = p.dob.toISOString();
    p.age =
      Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - Number(today.slice(5) < dob.slice(5, 10));
  }
  const rel = all ? {} : { patient: { $in: patients.map((x) => x._id) } };
  const visibleAlerts = all ? {} : { $or: [rel, s] };
  const notices = all
    ? {}
    : { $or: [rel, { related: { $in: await EmergencyAlert.find(s).distinct('_id') }, kind: 'Alert' }] };
  const [
    departments,
    staff,
    beds,
    equipment,
    alerts,
    predictions,
    vitals,
    maintenance,
    notifications,
    settings,
    admissions,
    stats,
    bedStats,
    stock,
    urgent,
  ] = await Promise.all([
    Department.find().sort('name'),
    User.find().select(all ? '-__v' : 'name role department active'),
    Bed.find().sort('code').lean(),
    all ? Equipment.find().sort('code') : [],
    EmergencyAlert.find(visibleAlerts).sort({ createdAt: -1 }),
    PatientRiskPrediction.find(rel).sort({ at: -1 }),
    VitalReading.find(rel).sort({ at: -1 }),
    all ? EquipmentMaintenance.find().sort({ at: -1 }) : [],
    Notification.find(notices).sort({ createdAt: -1 }).limit(100),
    Settings.findOne({ key: 'demo' }),
    Admission.find(rel).sort({ admittedAt: -1 }),
    Patient.aggregate([
      { $match: s },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          admitted: { $sum: { $cond: [{ $eq: ['$status', 'Admitted'] }, 1, 0] } },
          high: { $sum: { $cond: [{ $eq: ['$risk', 'High Risk'] }, 1, 0] } },
        },
      },
    ]),
    Bed.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    all
      ? Equipment.aggregate([
          { $group: { _id: null, total: { $sum: '$quantity' }, available: { $sum: '$available' } } },
        ])
      : [],
    EmergencyAlert.countDocuments({ ...visibleAlerts, status: 'Active' }),
  ]);
  const ids = new Set(patients.map((p) => String(p._id)));
  if (!all) for (const b of beds) if (!ids.has(String(b.patient))) delete b.patient;
  const { epoch, ...me } = u.toObject();
  res.json({
    me,
    patients,
    departments,
    staff,
    beds,
    equipment,
    alerts,
    predictions,
    vitals,
    maintenance,
    notifications,
    settings,
    admissions,
    stats: {
      total: 0,
      admitted: 0,
      high: 0,
      ...stats[0],
      beds: Object.fromEntries(bedStats.map((b) => [b._id, b.n])),
      stock: stock[0] || { total: 0, available: 0 },
      urgent,
    },
  });
});
read.get('/patients/:key/notes', async ({ u, params }, res) => {
  const p = await patientFor(u, params.key);
  res.json(await MedicalRecord.find({ patient: p.id }).sort({ createdAt: -1 }));
});
read.post('/read', async ({ u }, res) => {
  const s = u.role === 'Admin' ? {} : { patient: { $in: await Patient.find(scope(u)).distinct('_id') } };
  const visible =
    u.role === 'Admin'
      ? {}
      : {
          $or: [
            s,
            { related: { $in: await EmergencyAlert.find(scope(u)).distinct('_id') }, kind: 'Alert' },
          ],
        };
  await Notification.updateMany(visible, { $addToSet: { read: u.id } });
  res.json({ ok: true });
});
read.get('/audit', admin, async ({ query: q }, res) => {
  const num = (x, def, max) => Math.min(max, Math.max(1, parseInt(x) || def)),
    page = num(q.page, 1, 100000),
    size = num(q.size, 12, 100);
  const filter = {};
  if (q.user) filter.user = id.parse(q.user);
  if (q.q)
    filter.action = {
      $regex: String(q.q)
        .slice(0, 60)
        .replace(/[^\w ]/g, ''),
      $options: 'i',
    };
  res.json({
    rows: await AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * size)
      .limit(size),
    total: await AuditLog.countDocuments(filter),
  });
});
