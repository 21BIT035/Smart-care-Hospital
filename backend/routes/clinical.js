import { Router } from 'express';
import { z } from 'zod';
import {
  EmergencyAlert,
  VitalReading,
  PatientRiskPrediction,
  Settings,
  Notification,
  Equipment,
} from '../models/index.js';
import { check, patientFor, nursing, admin, str, id } from '../middleware/core.js';
import { commit } from '../services/write.js';
import { alertDocuments } from '../services/events.js';
import { analyze, forecast } from '../services/analysis.js';
import { write, log, validateStaff } from './resources.js';
export const clinical = Router();
const positive = (max) => z.number().positive().max(max);
const values = z
  .object({
    hr: positive(300),
    rr: positive(100),
    spo2: positive(100),
    temp: positive(50).min(20),
    sys: positive(350),
    dia: positive(250),
  })
  .refine((v) => v.dia < v.sys, 'Systolic must exceed diastolic');
const random = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export function sample(abnormal = false) {
  return {
    hr: abnormal ? random(120, 145) : random(62, 96),
    rr: random(13, 20),
    spo2: abnormal ? 88 : random(95, 100),
    temp: random(363, 375) / 10,
    sys: random(109, 134),
    dia: random(64, 83),
  };
}
export const flags = (x, s) =>
  [...s.ranges].filter(([k, [lo, hi]]) => x[k] < lo || x[k] > hi).map(([k]) => k);
clinical.post(
  '/patients/:key/vitals',
  nursing,
  write(async ({ u, params, body }) => {
    const p = await patientFor(u, params.key),
      simulated = body.simulated === true;
    check(p.status === 'Admitted', 'Choose an admitted patient', 409);
    const x = simulated ? sample(body.abnormal === true) : values.parse(body);
    const abnormal = flags(x, await Settings.findOne({ key: 'demo' }));
    const at = new Date(),
      common = { patient: p.id, department: p.department, simulated };
    const r = new VitalReading({ ...common, ...x, by: u.id, at, abnormal });
    const prev = await VitalReading.findOne({
      patient: p.id,
      simulated,
      at: { $gte: p.admittedAt },
    }).sort({ at: -1 });
    const dob = p.dob.toISOString(),
      today = at.toISOString().slice(0, 10);
    p.age = at.getUTCFullYear() - p.dob.getUTCFullYear() - Number(today.slice(5) < dob.slice(5, 10));
    const estimate = await analyze('patient', {
      age: p.age,
      ...x,
      previousHr: prev?.hr ?? null,
      previousSpo2: prev?.spo2 ?? null,
    });
    const prediction = new PatientRiskPrediction({ ...common, ...estimate, reading: r.id });
    p.risk = estimate.risk || undefined;
    const docs = [
      r,
      prediction,
      p,
      log(u, 'Recorded ' + (simulated ? 'simulated ' : '') + 'vitals', r.id),
    ];
    if (abnormal.length) {
      const event = alertDocuments(p, u, {
        type: 'Abnormal vitals',
        severity: 'High',
        description: 'Outside demo ranges: ' + abnormal.join(', '),
        simulated,
      });
      if (!(await EmergencyAlert.exists({ openKey: event[0].openKey }))) docs.push(...event);
      else
        docs.push(
          new Notification({
            kind: 'Vitals',
            patient: p.id,
            related: r.id,
            message: (simulated ? 'SIMULATED · ' : '') + p.name + ' · Further abnormal reading',
          }),
        );
    }
    await commit(...docs);
    return { reading: r, prediction };
  }),
);
clinical.post(
  '/alerts',
  write(async ({ u, body }) => {
    const p = await patientFor(u, body.patient);
    check(p.status === 'Admitted', 'Select an admitted patient', 422);
    const simulated = body.simulated === true;
    const x = simulated
      ? {
          type: 'Emergency drill',
          severity: 'Critical',
          description: 'Simulated software emergency for training.',
        }
      : z
          .object({
            type: str.max(70),
            severity: z.enum(['Critical', 'High', 'Medium', 'Low']),
            description: str.max(1500),
          })
          .parse(body);
    check(x.type.toLowerCase() !== 'abnormal vitals', 'Reserved automatic event type', 422);
    const docs = alertDocuments(p, u, { ...x, simulated });
    await commit(...docs);
    return docs[0];
  }),
);
clinical.post(
  '/alerts/:key',
  write(async ({ u, params, body }) => {
    const a = check(await EmergencyAlert.findById(id.parse(params.key)));
    if (u.role !== 'Admin' && ![String(a.doctor), String(a.nurse)].includes(u.id))
      await patientFor(u, String(a.patient));
    check(a.status !== 'Resolved', 'Alert already resolved', 409);
    const { action, note } = z
      .object({ action: z.enum(['Acknowledge', 'Resolve', 'Note', 'Assign']), note: str })
      .parse(body);
    if (action === 'Acknowledge') {
      check(a.status === 'Active', 'Already acknowledged', 409);
      a.status = 'Acknowledged';
    }
    if (action === 'Resolve') {
      check(a.status === 'Acknowledged', 'Acknowledge first', 409);
      a.status = 'Resolved';
      a.openKey = undefined;
    }
    if (action === 'Assign') {
      check(u.role === 'Admin', 'Administrator required', 403);
      const staff = z.object({ doctor: id, nurse: id }).parse(body);
      await validateStaff(staff);
      a.set(staff);
    }
    a.notes.push({ at: new Date(), by: u.id, text: action + ' · ' + note });
    const extra =
      action === 'Assign'
        ? [
            new Notification({
              kind: 'Alert',
              message: 'Assigned alert · ' + a.code,
              patient: a.patient,
              related: a.id,
            }),
          ]
        : [];
    await commit(a, log(u, action + ' alert', a.id), ...extra);
    return a;
  }),
);
clinical.post(
  '/equipment/:key/forecast',
  admin,
  write(async ({ u, params }) => {
    const e = check(await Equipment.findById(id.parse(params.key)));
    e.forecast = await forecast(e);
    await commit(e, log(u, 'Estimated maintenance risk', e.id));
  }),
);
