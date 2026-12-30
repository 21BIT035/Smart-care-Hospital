import mongoose from 'mongoose';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { User, AuditLog, Notification, Patient } from '../models/index.js';
import { secret } from '../config/index.js';
export { tx } from '../services/write.js';
export const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
export const str = z.string().trim().min(1).max(2500);
export const dt = z.coerce.date();
export const code = (p) => p + '-' + randomUUID().slice(0, 8).toUpperCase();
export function check(ok, msg = 'Record not found', status = 404) {
  if (!ok) throw Object.assign(Error(msg), { status });
  return ok;
}
export const audit = (u, action, related) => AuditLog.create({ user: u._id, action, related });
export const notify = (kind, message, patient, related) =>
  Notification.create({ kind, message, patient, related });
export async function identity(token) {
  let p;
  try {
    p = jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch {
    check(false, 'Sign in again', 401);
  }
  return check(
    await User.findOne({ _id: p.sub, epoch: p.epoch, active: true }).select('+epoch'),
    'Session ended',
    401,
  );
}
export async function auth(req, res, next) {
  req.u = await identity(req.cookies.session);
  check(
    !req.u.mustChange || ['/me', '/password', '/logout'].includes(req.path),
    'Change temporary password first',
    403,
  );
  next();
}
export const allow =
  (...roles) =>
  (req, res, next) => {
    check(roles.includes(req.u.role), 'Permission denied', 403);
    next();
  };
export const admin = allow('Admin'),
  nursing = allow('Nurse', 'Admin');
export const scope = (u) => (u.role === 'Admin' ? {} : { [u.role.toLowerCase()]: u._id });
export const patientFor = (u, k) =>
  Patient.findOne({ _id: id.parse(k), ...scope(u) }).then((p) => check(p));
export function errors(e, req, res, next) {
  if (e instanceof TypeError && req.body === undefined && ['PUT', 'POST'].includes(req.method))
    return res.status(400).json({ error: 'Send a JSON request body' });
  let status =
    e.code === 11000
      ? 409
      : e instanceof z.ZodError || ['ValidationError', 'CastError'].includes(e.name)
        ? 422
        : e.status || 500;
  if (status >= 500) console.error(e.name, e.code || 'unexpected server failure');
  const msg =
    status >= 500
      ? 'Could not complete request. Check service logs.'
      : e.code === 11000
        ? 'Duplicate record or unresolved event. Refresh and check existing entries.'
        : e.issues?.map((x) => x.path.join('.') + ' ' + x.message).join(', ') || e.message;
  res.status(status).json({ error: msg });
}
