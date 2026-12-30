import { EmergencyAlert, Notification, AuditLog } from '../models/index.js';
import { code } from '../middleware/core.js';
// Internal event boundary. Call from a serialized write after checking the actor and patient.
export function alertDocuments(p, u, event) {
  const { type, severity, description, simulated } = event;
  const a = new EmergencyAlert({
    subjectName: p.name,
    subjectCode: p.code,
    patient: p.id,
    department: p.department,
    doctor: p.doctor,
    nurse: p.nurse,
    bed: p.bed,
    code: code('AL'),
    type,
    severity,
    description,
    simulated,
    status: 'Active',
    openKey: [p.id, type.toLowerCase(), simulated ? 'demo' : 'manual'].join(':'),
  });
  return [
    a,
    new Notification({
      kind: 'Alert',
      message: (simulated ? 'SIMULATED · ' : '') + severity + ' · ' + type + ' · ' + p.name,
      patient: p.id,
      related: a.id,
    }),
    new AuditLog({ user: u.id, action: 'Created alert', related: a.id }),
  ];
}
