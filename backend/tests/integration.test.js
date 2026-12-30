import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { io } from 'socket.io-client';
import mongoose from 'mongoose';
import 'dotenv/config';
const host = 'http://127.0.0.1:4198';
const db = 'smartcare_test_' + randomUUID().replaceAll('-', '');
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/' + db;
process.env.PORT = '4198';
process.env.APP_ORIGIN = host;
const { seed } = await import('../seed.js');
const { commit, recover } = await import('../services/write.js');
const { Bed, Department } = await import('../models/index.js');
function client() {
  let cookie = '';
  async function call(url, body, method, status = 200) {
    const r = await fetch(host + '/api' + url, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'X-SmartCare': '1', 'Content-Type': 'application/json', Cookie: cookie },
      body: body ? JSON.stringify(body) : undefined,
    });
    const x = await r.json();
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    assert.equal(r.status, status, url + ' · ' + (x.error || r.status));
    return x;
  }
  call.login = (role) => call('/login', { email: role + '@smartcare.test', password: 'SmartDemo!42' });
  call.socket = () => io(host, { extraHeaders: { Cookie: cookie }, transports: ['websocket'] });
  return call;
}
test('Standalone MongoDB + Express + Socket.IO + FastAPI', { timeout: 150000 }, async (t) => {
  let child, socket;
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await seed();
    child = spawn(process.execPath, ['backend/server.js'], { stdio: 'inherit' });
    for (let n = 0; n < 50; n++) {
      try {
        if ((await fetch(host + '/api/health')).ok) break;
      } catch {}
      await sleep(300);
    }
    const a = client(),
      d = client(),
      n = client();
    await t.test('authentication and role boundaries', async () => {
      await a('/workspace', null, 'GET', 401);
      await a.login('admin');
      await d.login('doctor');
      await n.login('nurse');
      const w = await a('/workspace'),
        dw = await d('/workspace');
      assert.deepEqual(
        [
          w.staff.length,
          w.patients.length,
          w.equipment.length,
          w.beds.length,
          w.departments.length,
          w.vitals.length,
        ],
        [14, 30, 30, 40, 5, 126],
      );
      assert.equal(w.stats.beds.Occupied, 21);
      assert.equal(dw.patients.length, 6);
      assert(dw.patients.every((p) => p.doctor === dw.me._id));
      assert(!dw.equipment.length);
      assert(!JSON.stringify(w.staff).includes('"hash"'));
      await d('/staff', {}, 'POST', 403);
      await n('/audit', null, 'GET', 403);
      const other = w.patients.find((p) => p.doctor !== dw.me._id);
      await d('/patients/' + other._id + '/notes', null, 'GET', 404);
    });
    let w = await a('/workspace'),
      p = w.patients.find((x) => x.code === 'PT-001');
    await t.test('admission race, stale transfer, move, discharge and cleaning', async () => {
      const b = w.beds.find((b) => b.status === 'Available'),
        others = w.patients.filter((x) => !x.bed);
      const patients = [];
      for (let i = 0; i < 2; i++)
        patients.push(
          await a('/patients', {
            ...others[i],
            name: 'Test Patient ' + i,
            department: b.department,
            bed: null,
            admittedAt: null,
          }),
        );
      const results = await Promise.all(
        patients.map((x) =>
          fetch(host + '/api/health').then(async () => {
            try {
              await a('/patients/' + x._id + '/assign', { bed: b._id });
              return x;
            } catch (e) {
              if (e.actual === 409) return null;
              throw e;
            }
          }),
        ),
      );
      assert.equal(results.filter(Boolean).length, 1);
      const k = results.find(Boolean)._id;
      w = await a('/workspace');
      assert.equal(w.beds.find((v) => v._id === b._id).patient, k);
      const spare = w.beds.find((x) => x.department === b.department && x.status === 'Available');
      await a('/patients/' + k + '/assign', { bed: spare._id }, 'POST', 409);
      await a('/patients/' + k + '/assign', { bed: p.bed, from: b._id }, 'POST', 409);
      await a('/patients/' + k + '/assign', { bed: spare._id, from: b._id });
      await a('/patients/' + k + '/discharge', {});
      w = await a('/workspace');
      assert.equal(w.beds.find((r) => r._id === b._id).status, 'Cleaning');
      assert.equal(w.beds.find((r) => r._id === spare._id).status, 'Cleaning');
      assert.equal(w.admissions.find((r) => r.patient === k).transfers.length, 1);
      await n('/beds/' + b._id, { status: 'Available' }, 'PUT');
    });
    await t.test('rollback after a unique-index error and restart recovery', async () => {
      const b = await Bed.findOne({ status: 'Available' }),
        dept = await Department.findOne();
      b.status = 'Maintenance';
      await assert.rejects(commit(b, new Department({ name: dept.name })), (e) => e.code === 11000);
      assert.equal((await Bed.findById(b.id)).status, 'Available');
      const old = await Bed.findById(b.id).lean();
      await mongoose.connection.db
        .collection('pending_writes')
        .insertOne({ changes: [{ model: 'Bed', id: b._id, old }] });
      await Bed.updateOne({ _id: b.id }, { status: 'Maintenance' });
      await recover();
      assert.equal((await Bed.findById(b.id)).status, 'Available');
    });
    await t.test('clinical notes, model history and alert deduplication', async () => {
      const path = '/patients/' + p._id;
      await d(path + '/notes', { kind: 'Diagnosis', note: 'Demo' });
      await n(path + '/notes', { kind: 'Nursing', note: 'Demo' });
      await n(path + '/notes', { kind: 'Diagnosis', note: 'Demo' }, 'POST', 403);
      await d(path + '/vitals', { simulated: true }, 'POST', 403);
      const reading = { hr: 120, rr: 26, temp: 38.3, spo2: 89, sys: 140, dia: 77 };
      await n(path + '/vitals', { ...reading, dia: 145 }, 'POST', 422);
      const first = await n(path + '/vitals', reading);
      assert.match(first.prediction.reason, /Insufficient/);
      const second = await n(path + '/vitals', reading);
      assert(second.prediction.risk);
      assert.equal(
        (await a('/workspace')).alerts.filter(
          (x) => x.patient === p._id && !x.simulated && x.type === 'Abnormal vitals',
        ).length,
        1,
      );
      assert((await n(path + '/vitals', { simulated: true })).reading.simulated);
    });
    await t.test('real-time refresh and alert transitions', async () => {
      socket = d.socket();
      await new Promise((ok, no) => {
        socket.once('connect', ok);
        socket.once('connect_error', no);
        setTimeout(() => no(Error('socket timeout')), 5000).unref();
      });
      const updated = new Promise((ok, no) => {
        socket.once('refresh', ok);
        setTimeout(() => no(Error('no update')), 4000).unref();
      });
      const input = { patient: p._id, type: 'Test call', description: 'Demo', severity: 'High' };
      const alert = await a('/alerts', input);
      await updated;
      await a('/alerts', input, 'POST', 409);
      const route = '/alerts/' + alert._id;
      await n(route, { action: 'Resolve', note: 'early' }, 'POST', 409);
      await d(route, { action: 'Acknowledge', note: 'Received' });
      await n(route, { action: 'Note', note: 'Test response' });
      assert.equal((await a(route, { action: 'Resolve', note: 'Done' })).status, 'Resolved');
      await a('/alerts', input);
    });
    await t.test('equipment service and thresholds', async () => {
      const e = w.equipment[0],
        path = '/equipment/' + e._id;
      await a(path, { ...e, available: 200 }, 'PUT', 422);
      await a(path, { ...e, hours: e.hours + 1 }, 'PUT');
      await a(path + '/maintenance', {
        note: 'Test service',
        at: new Date(),
        next: new Date(Date.now() + 86400000),
        hours: e.hours + 1,
      });
      const eq = (await a('/workspace')).equipment.find((x) => x._id === e._id);
      assert(eq.forecast.risk);
      assert.equal(eq.forecast.inputs.services, 2);
      await a('/settings', { ...w.settings, stock: 2 }, 'PUT');
      await a('/read', {});
      assert((await a('/audit?q=service')).rows);
    });
    await t.test('unused resources can be removed, historical resources are retained', async () => {
      const b = await a('/beds', {
        ward: 'Test',
        floor: '1',
        status: 'Available',
        department: p.department,
        type: 'Standard',
      });
      await a('/beds/' + b._id, {}, 'DELETE');
      await a('/beds/' + p.bed, {}, 'DELETE', 409);
      await a('/patients/' + p._id, {}, 'DELETE', 409);
      const reg = await a('/patients', { ...p, bed: null, admittedAt: null });
      await a('/patients/' + reg._id, {}, 'DELETE');
      const e = await a('/equipment', {
        ...w.equipment[0],
        hours: 0,
        quantity: 1,
        available: 1,
        status: 'Available',
        serial: 'TEST-UNUSED',
      });
      await a('/equipment/' + e._id, {}, 'DELETE');
    });
    await t.test('staff creation, reset, forced change, revocation and logout', async () => {
      const temp = client(),
        v = {
          name: 'Test Staff',
          role: 'Nurse',
          email: 'staff@smartcare.test',
          department: p.department,
          active: true,
          password: 'TrainingTest!5',
        };
      await a('/staff', v);
      await temp('/forgot', { email: v.email });
      const staff = (await a('/workspace')).staff.find((x) => x.email === v.email);
      assert(staff.resetRequested);
      await a('/staff/' + staff._id + '/reset', { password: v.password });
      await temp('/login', v);
      await temp('/workspace', null, 'GET', 403);
      await temp('/password', { current: v.password, next: 'SecondTest!47' });
      await temp('/login', { ...v, password: 'SecondTest!47' });
      await a('/staff/' + staff._id, { ...v, active: false }, 'PUT');
      await temp('/workspace', null, 'GET', 401);
      await d('/logout', {});
      await d('/workspace', null, 'GET', 401);
    });
  } finally {
    socket?.close();
    child?.kill();
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
