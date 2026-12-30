import './setup.js';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { setTimeout as delay } from 'node:timers/promises';
const { uri, origin } = await import('./backend/config/index.js');
const python = resolve(process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python');
const procs = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const proc of procs) proc.kill();
  process.exitCode = code;
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
function start(exe, args) {
  const c = spawn(exe, args, { stdio: 'inherit', env: process.env });
  procs.push(c);
  c.on('error', (e) => {
    console.error(e.message);
    stop(1);
  });
  c.on('exit', (code) => {
    if (!stopping) {
      console.error('A service stopped.', code);
      stop(1);
    }
  });
}
async function wait(url) {
  for (let i = 0; i < 160 && !stopping; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (r.ok) return;
    } catch {}
    await delay(500);
  }
  throw Error('Could not reach ' + url);
}
try {
  if (!existsSync('frontend/dist/index.html'))
    throw Error('Build the frontend first with npm run build');
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/smartcare[\w-]*$/.test(uri))
    throw Error('Use a standalone local smartcare database for npm run local');
  for (const port of [Number(process.env.PORT || 4000), 8091]) {
    await new Promise((ok, fail) => {
      const probe = createServer();
      probe.on('error', () =>
        fail(Error('Port ' + port + ' is in use. Close any previous SmartCare instance.')),
      );
      probe.listen(port, '127.0.0.1', () => probe.close(ok));
    });
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const { recover } = await import('./backend/services/write.js');
  const { seed } = await import('./backend/seed.js');
  await recover();
  start(existsSync(python) ? python : 'python', [
    '-m',
    'uvicorn',
    'ml.app:app',
    '--host',
    '127.0.0.1',
    '--port',
    '8091',
    '--no-access-log',
  ]);
  await wait('http://127.0.0.1:8091/health');
  await seed();
  await mongoose.disconnect();
  start(process.execPath, ['backend/server.js']);
  await wait(origin + '/api/health');
  console.log('\nOpen ' + origin + ' in your browser. Press Ctrl+C to stop.\n');
} catch (e) {
  console.error(e.message);
  if (e.name.includes('ServerSelection'))
    console.error('Start the local MongoDB Community Server service first. Compass is a client.');
  await mongoose.disconnect();
  stop(1);
}
