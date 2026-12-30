import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
if (!fs.existsSync('.env')) {
  const key = () => randomBytes(48).toString('hex');
  fs.writeFileSync(
    '.env',
    fs
      .readFileSync('.env.example', 'utf8')
      .replace('JWT_SECRET=', 'JWT_SECRET=' + key())
      .replace('ML_KEY=', 'ML_KEY=' + key()),
    { mode: 0o600, flag: 'wx' },
  );
}
