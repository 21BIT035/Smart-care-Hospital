import mongoose from 'mongoose';
const { Schema } = mongoose;
const text = { type: String, trim: true, required: true, maxlength: 2500 },
  code = { ...text, unique: true },
  num = { type: Number, min: 0, required: true },
  date = { type: Date, required: true };
const ref = (model, required = true) => ({
  type: Schema.Types.ObjectId,
  ref: model,
  required,
  index: true,
});
const one = (...values) => ({ type: String, enum: values, required: true });
function make(name, fields, indexes = []) {
  const schema = new Schema(fields, { timestamps: true, strict: 'throw', versionKey: false });
  for (const args of indexes) schema.index(...args);
  return mongoose.model(name, schema);
}
export const Department = make('Department', { name: code });
export const User = make('User', {
  name: text,
  email: { ...code, lowercase: true },
  hash: { ...text, select: false },
  role: one('Admin', 'Doctor', 'Nurse'),
  department: ref('Department', false),
  active: { type: Boolean, default: true },
  epoch: { type: Number, default: 0, select: false },
  sound: { type: Boolean, default: false },
  resetRequested: Date,
  mustChange: Boolean,
  lastLogin: Date,
});
export const Patient = make(
  'Patient',
  {
    code,
    name: text,
    age: { ...num, max: 120 },
    dob: date,
    gender: text,
    blood: text,
    phone: text,
    email: String,
    address: String,
    emergency: text,
    history: String,
    conditions: String,
    allergies: String,
    department: ref('Department'),
    doctor: ref('User'),
    nurse: ref('User'),
    status: one('Registered', 'Admitted', 'Discharged'),
    bed: { ...ref('Bed', false), index: false },
    admittedAt: Date,
    risk: String,
  },
  [
    [{ name: 'text' }],
    [{ status: 1, department: 1 }],
    [{ bed: 1 }, { unique: true, partialFilterExpression: { bed: { $type: 'objectId' } } }],
  ],
);
export const Bed = make(
  'Bed',
  {
    code,
    ward: text,
    department: ref('Department'),
    type: text,
    floor: text,
    status: one('Available', 'Occupied', 'Cleaning', 'Maintenance'),
    patient: { ...ref('Patient', false), index: false },
    cleaned: Date,
  },
  [[{ patient: 1 }, { unique: true, partialFilterExpression: { patient: { $type: 'objectId' } } }]],
);
export const Admission = make(
  'Admission',
  {
    patient: { ...ref('Patient'), index: false },
    department: ref('Department'),
    bed: ref('Bed'),
    admittedAt: date,
    dischargedAt: Date,
    transfers: [{ from: ref('Bed'), to: ref('Bed'), at: date }],
  },
  [
    [{ patient: 1 }, { unique: true, partialFilterExpression: { dischargedAt: null } }],
    [{ admittedAt: -1 }],
  ],
);
export const MedicalRecord = make('MedicalRecord', {
  patient: ref('Patient'),
  author: ref('User'),
  kind: one('Diagnosis', 'Treatment', 'Nursing'),
  note: text,
});
export const Equipment = make('Equipment', {
  code,
  name: text,
  category: text,
  serial: { ...code, uppercase: true },
  manufacturer: text,
  purchase: date,
  warranty: date,
  location: text,
  department: ref('Department'),
  quantity: num,
  available: num,
  status: one('Available', 'In Use', 'Under Maintenance', 'Out of Service'),
  last: Date,
  next: date,
  hours: num,
  faults: num,
  forecast: { risk: String, at: Date, inputs: Schema.Types.Mixed, reason: String },
  usage: [{ hours: Number, available: Number, at: Date, by: ref('User') }],
});
export const EquipmentMaintenance = make('EquipmentMaintenance', {
  equipment: ref('Equipment'),
  department: ref('Department'),
  at: date,
  by: ref('User'),
  note: text,
  hours: num,
  next: date,
});
export const VitalReading = make(
  'VitalReading',
  {
    patient: ref('Patient'),
    department: ref('Department'),
    by: ref('User'),
    hr: num,
    spo2: num,
    temp: num,
    rr: num,
    sys: num,
    dia: num,
    at: date,
    abnormal: [String],
    simulated: Boolean,
  },
  [[{ patient: 1, at: -1 }]],
);
export const PatientRiskPrediction = make(
  'PatientRiskPrediction',
  {
    patient: ref('Patient'),
    department: ref('Department'),
    reading: { ...ref('VitalReading'), unique: true },
    inputs: Schema.Types.Mixed,
    risk: String,
    reason: String,
    at: date,
    simulated: Boolean,
  },
  [[{ patient: 1, at: -1 }]],
);
export const EmergencyAlert = make(
  'EmergencyAlert',
  {
    code,
    subjectName: String,
    subjectCode: String,
    patient: ref('Patient'),
    department: ref('Department'),
    doctor: ref('User'),
    nurse: ref('User'),
    bed: ref('Bed', false),
    type: text,
    severity: one('Critical', 'High', 'Medium', 'Low'),
    description: text,
    status: one('Active', 'Acknowledged', 'Resolved'),
    simulated: Boolean,
    openKey: String,
    notes: [{ by: ref('User'), at: date, text: text }],
  },
  [[{ openKey: 1 }, { unique: true, sparse: true }], [{ status: 1, createdAt: -1 }]],
);
export const Notification = make(
  'Notification',
  {
    kind: text,
    message: text,
    patient: ref('Patient', false),
    related: Schema.Types.ObjectId,
    read: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    dedup: String,
  },
  [[{ dedup: 1 }, { unique: true, sparse: true }], [{ createdAt: -1 }]],
);
export const AuditLog = make(
  'AuditLog',
  { user: ref('User'), action: text, related: Schema.Types.ObjectId },
  [[{ createdAt: -1 }]],
);
export const Settings = make('Settings', {
  key: code,
  ranges: { type: Map, of: [Number], required: true },
  stock: num,
  days: num,
});
export const ranges = {
  hr: [55, 110],
  spo2: [92, 100],
  temp: [35, 38.5],
  rr: [10, 24],
  sys: [90, 155],
  dia: [55, 100],
};
export async function init() {
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await Settings.updateOne(
    { key: 'demo' },
    { $setOnInsert: { ranges, stock: 1, days: 14 } },
    { upsert: true },
  );
}
