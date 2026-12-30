import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { port, uri, prod, origin } from './config/index.js';
import { init } from './models/index.js';
import { account } from './routes/auth.js';
import { errors, check } from './middleware/core.js';
import { sockets } from './sockets/index.js';
import { resolve } from 'node:path';
await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
await init();
import { recover } from './services/write.js';
await recover();
const app = express(),
  server = createServer(app),
  refresh = sockets(server);
app.disable('x-powered-by');
app.use(
  helmet({
    strictTransportSecurity: prod ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': prod ? [] : null,
        'connect-src': ["'self'", origin.replace(/^http/, 'ws')],
      },
    },
  }),
  cookieParser(),
  express.json({ limit: '80kb' }),
);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const change = !['GET', 'HEAD'].includes(req.method);
  if (change)
    check(
      req.get('x-smartcare') === '1' && (!req.headers.origin || req.headers.origin === origin),
      'Invalid request origin',
      403,
    );
  res.on('finish', () => {
    if (change && res.statusCode < 300) refresh();
    console.info(req.method, req.route?.path || 'api', res.statusCode);
  });
  next();
});
app.get('/api/health', (req, res) => res.json({ ok: true }));
import { barrier } from './services/write.js';
app.use('/api', barrier);
app.use('/api', account);
import { read } from './routes/read.js';
app.use('/api', read);
import { resources } from './routes/resources.js';
app.use('/api', resources);
import { clinical } from './routes/clinical.js';
app.use('/api', clinical);
// MODULES
app.use('/api', (_, res) => res.status(404).json({ error: 'Unknown API endpoint' }));
app.use(express.static('frontend/dist'));
app.get('/{*path}', (req, res) => res.sendFile(resolve('frontend/dist/index.html')));
app.use(errors);
server.listen(port, prod ? '0.0.0.0' : '127.0.0.1', () => console.log('SmartCare', origin));
import { checkReminders } from './routes/resources.js';
import { tx } from './services/write.js';
function scan() {
  tx(checkReminders)
    .then(refresh)
    .catch(() => console.error('Maintenance reminder scan failed'));
}
scan();
setInterval(scan, 3600000).unref();
