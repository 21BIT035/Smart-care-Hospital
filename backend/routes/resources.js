import { Router } from 'express';
import { z } from 'zod';
import {
  User,
  Department,
  Patient,
  Bed,
  Admission,
  MedicalRecord,
  Equipment,
  EquipmentMaintenance,
  Settings,
  Notification,
  AuditLog,
  EmergencyAlert,
} from '../models/index.js';
import { id, str, dt, check, tx, admin, nursing, patientFor, code, audit } from '../middleware/core.js';
import { commit } from '../services/write.js';
import { forecast } from '../services/analysis.js';
export const resources = Router();
const past = dt.refine((x) => x <= new Date(), 'Date cannot be in the future'),
  qty = z.number().int().min(0).max(10000000);
const patient = z.object({
  name: str.max(100),
  age: qty.max(120),
  gender: str,
  dob: past,
  blood: str,
  phone: str.regex(/^[+\d() .-]{7,25}$/),
  emergency: str,
  email: z.string().email().optional(),
  address: str.optional(),
  history: str.optional(),
  conditions: str.optional(),
  allergies: str.optional(),
  department: id,
  doctor: id,
  nurse: id,
});
const bedSchema = z.object({
  ward: str,
  floor: str,
  department: id,
  type: str,
  cleaned: past.optional(),
  status: z.enum(['Available', 'Maintenance', 'Cleaning', 'Occupied']),
});
const equipment = z.object({
  name: str,
  category: str,
  serial: str,
  manufacturer: str,
  purchase: past,
  warranty: dt,
  location: str,
  department: id,
  quantity: qty.min(1),
  available: qty,
  status: z.enum(['Available', 'In Use', 'Under Maintenance', 'Out of Service']),
  last: past.optional(),
  next: dt,
  hours: qty,
  faults: qty,
});
export const log = (u, action, related) => new AuditLog({ user: u.id, action, related });
const event = (p, kind) =>
  new Notification({ patient: p.id, related: p.id, kind, message: p.name + ' · ' + kind });
export const write = (fn) => async (req, res) => {
  const result = await tx(() => fn(req));
  res.json(result || { ok: true });
};
export async function validateStaff(a) {
  for (const role of ['Doctor', 'Nurse'])
    check(
      await User.exists({ _id: a[role.toLowerCase()], role, active: true }),
      'Select an active ' + role,
      422,
    );
}
async function admit(p, k, date, u, creating = false) {
  const b = check(
    await Bed.findOne({
      _id: id.parse(k),
      status: 'Available',
      department: p.department,
      patient: null,
    }),
    'Choose an available bed in the same department',
    409,
  );
  const move = p.status === 'Admitted',
    docs = [];
  let a;
  if (move) {
    const old = check(await Bed.findOne({ _id: p.bed, patient: p.id }), 'Bed record mismatch', 409);
    a = check(await Admission.findOne({ patient: p.id, dischargedAt: null }));
    a.transfers.push({ from: p.bed, to: b.id, at: new Date() });
    a.bed = b.id;
    old.patient = undefined;
    old.status = 'Cleaning';
    docs.push(old);
  } else {
    const at = date ? past.parse(date) : new Date();
    const prev = await Admission.findOne({ patient: p.id }).sort({ dischargedAt: -1 });
    check(
      at >= p.dob && (!prev || at >= prev.dischargedAt),
      'Admission must follow birth and any previous discharge. Leave date blank for now.',
      422,
    );
    a = new Admission({ patient: p.id, bed: b.id, department: p.department, admittedAt: at });
    p.status = 'Admitted';
    p.admittedAt = at;
    p.risk = undefined;
  }
  p.bed = b.id;
  b.patient = p.id;
  b.status = 'Occupied';
  if (creating) docs.push(log(u, 'Created patient', p.id));
  await commit(
    ...docs,
    b,
    p,
    a,
    event(p, move ? 'Bed transfer' : 'Admission'),
    log(u, move ? 'Transferred bed' : 'Admitted and assigned bed', p.id),
  );
}
for (const path of ['/patients', '/patients/:key']) {
  resources[path.endsWith('key') ? 'put' : 'post'](
    path,
    admin,
    write(async ({ u, body, params }) => {
      const input = patient.parse(body);
      await validateStaff(input);
      check(await Department.exists({ _id: input.department }));
      const now = new Date(),
        born = input.dob,
        years =
          now.getUTCFullYear() -
          born.getUTCFullYear() -
          Number(now.toISOString().slice(5, 10) < born.toISOString().slice(5, 10));
      check(years === input.age, 'Age must match date of birth', 422);
      const p = params.key
        ? await patientFor(u, params.key)
        : new Patient({ code: code('PT'), status: 'Registered' });
      check(
        !p.bed || p.department.equals(input.department),
        'Discharge before changing department',
        409,
      );
      for (const key of Object.keys(patient.shape)) p.set(key, input[key]);
      if (!params.key && body.bed) await admit(p, body.bed, body.admittedAt, u, true);
      else {
        check(!body.admittedAt, 'Select a bed to admit the patient', 422);
        const docs = [p, log(u, params.key ? 'Updated patient' : 'Created patient', p.id)];
        if (params.key && (p.isModified('doctor') || p.isModified('nurse'))) {
          for (const a of await EmergencyAlert.find({ patient: p.id, status: { $ne: 'Resolved' } })) {
            a.doctor = p.doctor;
            a.nurse = p.nurse;
            docs.push(a);
          }
        }
        await commit(...docs);
      }
      return p;
    }),
  );
}
resources.post(
  '/patients/:key/assign',
  nursing,
  write(async ({ u, params, body }) => {
    const p = await patientFor(u, params.key);
    check(u.role === 'Admin' || p.status === 'Admitted', 'Only administrators can admit', 403);
    check(
      (body.from || null) === (p.bed?.toString() || null),
      'Assignment changed. Refresh and try again.',
      409,
    );
    await admit(p, body.bed, body.admittedAt, u);
  }),
);
resources.post(
  '/patients/:key/discharge',
  admin,
  write(async ({ u, params }) => {
    const p = await patientFor(u, params.key);
    check(p.bed, 'Patient is not admitted', 409);
    check(
      !(await EmergencyAlert.exists({ patient: p.id, status: { $ne: 'Resolved' } })),
      'Resolve open alerts before discharge',
      409,
    );
    const b = check(await Bed.findOne({ _id: p.bed, patient: p.id })),
      a = check(await Admission.findOne({ patient: p.id, dischargedAt: null }));
    a.dischargedAt = new Date();
    b.status = 'Cleaning';
    b.patient = undefined;
    p.status = 'Discharged';
    p.bed = undefined;
    p.admittedAt = undefined;
    await commit(a, b, p, event(p, 'Discharge'), log(u, 'Discharged patient', p.id));
  }),
);
resources.post(
  '/patients/:key/notes',
  write(async ({ u, params, body }) => {
    const p = await patientFor(u, params.key);
    const { kind, note } = z
      .object({ kind: z.enum(['Diagnosis', 'Treatment', 'Nursing']), note: str })
      .parse(body);
    check(
      u.role === 'Admin' || (kind === 'Nursing' ? u.role === 'Nurse' : u.role === 'Doctor'),
      'Wrong note type for role',
      403,
    );
    await commit(
      new MedicalRecord({ patient: p.id, kind, note, author: u.id }),
      log(u, 'Added ' + kind + ' note', p.id),
    );
  }),
);
resources.post(
  '/beds',
  admin,
  write(async ({ u, body }) => {
    const x = bedSchema.parse(body);
    check(await Department.exists({ _id: x.department }));
    check(x.status !== 'Occupied', 'Occupancy requires patient assignment', 422);
    const b = new Bed({ ...x, code: code('B') });
    await commit(b, log(u, 'Created bed', b.id));
    return b;
  }),
);
resources.put(
  '/beds/:key',
  nursing,
  write(async ({ u, body, params }) => {
    const b = check(await Bed.findById(id.parse(params.key)));
    const x = bedSchema.parse(
      u.role === 'Admin'
        ? body
        : {
            ...b.toObject(),
            department: String(b.department),
            status: body.status,
            cleaned: body.cleaned || b.cleaned,
          },
    );
    check(await Department.exists({ _id: x.department }));
    check(
      b.patient
        ? x.status === 'Occupied' && b.department.equals(x.department) && u.role === 'Admin'
        : x.status !== 'Occupied',
      'Use transfer or discharge for occupancy changes',
      409,
    );
    if (b.status === 'Cleaning' && x.status === 'Available') x.cleaned = new Date();
    b.set(x);
    await commit(b, log(u, 'Updated bed · ' + x.status, b.id));
  }),
);
export async function reminders(e) {
  const s = await Settings.findOne({ key: 'demo' });
  for (const [kind, active] of [
    ['Low stock', e.available <= s.stock],
    ['Maintenance due', +e.next <= Date.now() + s.days * 86400000],
  ]) {
    const dedup = kind + e.id;
    if (active)
      await Notification.updateOne(
        { dedup },
        { $setOnInsert: { kind, related: e.id, message: e.code + ' · ' + e.name + ' · ' + kind } },
        { upsert: true },
      );
    else await Notification.updateOne({ dedup }, { $unset: { dedup: 1 } });
  }
}
for (const path of ['/equipment', '/equipment/:key']) {
  resources[path.endsWith('key') ? 'put' : 'post'](
    path,
    admin,
    write(async ({ u, params, body }) => {
      const x = equipment.parse(body);
      check(await Department.exists({ _id: x.department }));
      check(
        x.available <= x.quantity &&
          (x.status === 'Available'
            ? x.available > 0
            : x.status === 'In Use'
              ? x.available < x.quantity
              : x.available === 0),
        'Check available stock against quantity and status',
        422,
      );
      check(
        x.warranty >= x.purchase && (!x.last || x.last >= x.purchase) && x.next > (x.last || x.purchase),
        'Check purchase, warranty and service dates',
        422,
      );
      const e = params.key
        ? check(await Equipment.findById(id.parse(params.key)))
        : new Equipment({ code: code('EQ') });
      check(!params.key || x.hours >= e.hours, 'Usage hours cannot decrease', 422);
      if (params.key && e.last)
        check(x.last && +x.last === +e.last, 'Record service from the maintenance page', 422);
      e.set(x);
      e.usage.push({ hours: e.hours, available: e.available, at: new Date(), by: u.id });
      e.forecast = await forecast(e);
      await commit(e, log(u, params.key ? 'Updated equipment' : 'Created equipment', e.id));
      await reminders(e);
      return e;
    }),
  );
}
resources.post(
  '/equipment/:key/maintenance',
  admin,
  write(async ({ u, params, body }) => {
    const e = check(await Equipment.findById(id.parse(params.key)));
    const x = z.object({ at: past, next: dt, note: str, hours: qty }).parse(body);
    check(
      x.at >= (e.last || e.purchase) && x.next > x.at && x.hours >= e.hours,
      'Check service dates and cumulative hours',
      422,
    );
    e.last = x.at;
    e.next = x.next;
    e.hours = x.hours;
    e.usage.push({ hours: x.hours, available: e.available, at: new Date(), by: u.id });
    const m = new EquipmentMaintenance({ ...x, by: u.id, equipment: e.id, department: e.department });
    e.forecast = await forecast(e, 1);
    await commit(m, e, log(u, 'Recorded maintenance', e.id));
    await reminders(e);
  }),
);
resources.put(
  '/settings',
  admin,
  write(async ({ u, body }) => {
    const s = await Settings.findOne({ key: 'demo' });
    const ranges = {};
    for (const k of s.ranges.keys()) {
      const [lo, hi] = z
        .tuple([z.number().nonnegative(), z.number().positive()])
        .parse(body.ranges?.[k]);
      check(lo < hi, 'Minimum must be below maximum for ' + k, 422);
      ranges[k] = [lo, hi];
    }
    s.ranges = ranges;
    s.days = qty.max(365).parse(body.days);
    s.stock = qty.parse(body.stock);
    await commit(s, log(u, 'Updated demonstration thresholds', s.id));
    for (const e of await Equipment.find()) await reminders(e);
  }),
);
// Deletion is limited to unused entries. Episodes, clinical notes and response
// histories remain traceable. Staff accounts are disabled instead of deleted.
resources.delete(
  '/patients/:key',
  admin,
  write(async ({ u, params }) => {
    const p = await patientFor(u, params.key);
    check(
      p.status === 'Registered' &&
        !(await Admission.exists({ patient: p.id })) &&
        !(await MedicalRecord.exists({ patient: p.id })),
      'Only unused registrations can be removed',
      409,
    );
    await p.deleteOne();
    await audit(u, 'Removed unused registration', p.id);
  }),
);
resources.delete(
  '/beds/:key',
  admin,
  write(async ({ u, params }) => {
    const b = check(await Bed.findById(id.parse(params.key)));
    check(
      !b.patient &&
        !(await Admission.exists({
          $or: [{ bed: b.id }, { 'transfers.from': b.id }, { 'transfers.to': b.id }],
        })),
      'Cannot delete a bed with admission history',
      409,
    );
    await b.deleteOne();
    await audit(u, 'Removed unused bed', b.id);
  }),
);
resources.delete(
  '/equipment/:key',
  admin,
  write(async ({ u, params }) => {
    const e = check(await Equipment.findById(id.parse(params.key)));
    check(
      !e.hours &&
        e.status === 'Available' &&
        e.available === e.quantity &&
        !(await EquipmentMaintenance.exists({ equipment: e.id })),
      'Only unused equipment can be removed',
      409,
    );
    await e.deleteOne();
    await Notification.deleteMany({ related: e.id });
    await audit(u, 'Removed unused asset', e.id);
  }),
);
export async function checkReminders() {
  for (const e of await Equipment.find()) await reminders(e);
}
