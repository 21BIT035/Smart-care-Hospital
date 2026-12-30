import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { secret, prod } from '../config/index.js';
import { User, Department, Patient, EmergencyAlert } from '../models/index.js';
import { check, auth, admin, str, id, tx, audit, notify } from '../middleware/core.js';
export const account = Router();
const password = z
  .string()
  .min(10)
  .max(64)
  .refine((v) => Buffer.byteLength(v) <= 72, 'Use at most 72 bytes');
const email = z.string().trim().email().toLowerCase();
const staff = z.object({
  email,
  name: str.max(80),
  role: z.enum(['Admin', 'Doctor', 'Nurse']),
  active: z.boolean(),
  department: id,
});
const limit = rateLimit({
  windowMs: 900000,
  limit: 40,
  message: { error: 'Too many attempts. Try later.' },
});
const cookie = { httpOnly: true, sameSite: 'strict', secure: prod, path: '/' };
const safe = (u) => ({
  _id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  department: u.department,
  sound: u.sound,
  mustChange: u.mustChange,
});
const fallback = bcrypt.hashSync('no-session-fallback', 12);
account.post('/login', limit, async (req, res) => {
  const input = z.object({ email, password: z.string().max(100) }).parse(req.body);
  const u = await User.findOne({ email: input.email, active: true }).select('+hash +epoch');
  check(
    (await bcrypt.compare(input.password, u?.hash || fallback)) && u,
    'Invalid email or password',
    401,
  );
  await tx(async () => {
    await User.updateOne({ _id: u.id }, { lastLogin: new Date() });
    await audit(u, 'Signed in', u.id);
  });
  const token = jwt.sign({ sub: u.id, epoch: u.epoch }, secret, { expiresIn: '8h' });
  res.cookie('session', token, { ...cookie, maxAge: 28800000 }).json(safe(u));
});
account.post('/forgot', limit, async (req, res) => {
  const u = await User.findOneAndUpdate(
    { email: email.parse(req.body.email), active: true, resetRequested: null },
    { resetRequested: new Date() },
  );
  if (u)
    await notify(
      'Staff',
      'Password reset requested. Verify the staff member’s identity offline.',
      null,
      u.id,
    );
  res.json({ ok: true });
});
account.use(auth);
account.get('/me', (req, res) => res.json(safe(req.u)));
account.post('/logout', async ({ u }, res) => {
  await tx(async () => {
    await User.updateOne({ _id: u.id }, { $inc: { epoch: 1 } });
    await audit(u, 'Signed out', u.id);
  });
  res.clearCookie('session', cookie).json({ ok: true });
});
account.put('/me', async ({ u, body }, res) => {
  const data = z.object({ name: str.max(80), sound: z.boolean() }).parse(body);
  await User.updateOne({ _id: u.id }, data);
  await audit(u, 'Updated profile', u.id);
  res.json(safe(Object.assign(u, data)));
});
account.post('/password', limit, async ({ u, body }, res) => {
  const { current, next } = z.object({ current: str, next: password }).parse(body);
  const user = await User.findById(u.id).select('+hash');
  check(
    current !== next && (await bcrypt.compare(current, user.hash)),
    'Check current password and choose a different new password',
    400,
  );
  const result = await User.updateOne(
    { _id: u.id, epoch: u.epoch },
    { hash: await bcrypt.hash(next, 12), mustChange: false, $inc: { epoch: 1 } },
  );
  check(result.modifiedCount, 'Session changed. Sign in again.', 401);
  await audit(u, 'Changed password', u.id);
  res.clearCookie('session', cookie).json({ ok: true });
});
account.post('/staff/:key/reset', admin, async ({ u, body, params }, res) => {
  const k = id.parse(params.key);
  check(k !== u.id, 'Use your profile to change your password', 422);
  const hash = await bcrypt.hash(password.parse(body.password), 12);
  await tx(async () => {
    check(
      await User.findByIdAndUpdate(k, {
        hash,
        resetRequested: null,
        mustChange: true,
        $inc: { epoch: 1 },
      }),
    );
    await audit(u, 'Issued temporary password', k);
  });
  res.json({ ok: true });
});
account.post('/staff', admin, async ({ u, body }, res) => {
  const data = staff.parse(body);
  check(await Department.exists({ _id: data.department }));
  const hash = await bcrypt.hash(password.parse(body.password), 12);
  await tx(async () => {
    const a = await User.create({ ...data, hash, mustChange: true });
    await audit(u, 'Created staff account', a.id);
  });
  res.json({ ok: true });
});
account.put('/staff/:key', admin, async ({ u, body, params }, res) => {
  const k = id.parse(params.key),
    data = staff.parse(body);
  await tx(async () => {
    const a = check(await User.findById(k));
    check(await Department.exists({ _id: data.department }));
    check(
      k !== u.id || (data.active && data.role === 'Admin'),
      'Cannot disable or demote yourself',
      422,
    );
    if (!data.active || data.role !== a.role) {
      const assigned = { $or: [{ doctor: k }, { nurse: k }] };
      check(
        !(await Patient.exists(assigned)) &&
          !(await EmergencyAlert.exists({ ...assigned, status: { $ne: 'Resolved' } })),
        'Reassign patients and open alerts first',
        409,
      );
    }
    await User.updateOne({ _id: k }, { ...data, $inc: { epoch: k === u.id ? 0 : 1 } });
    await audit(u, 'Updated staff account', k);
  });
  res.json({ ok: true });
});
