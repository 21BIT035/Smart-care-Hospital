import 'dotenv/config';
export const secret = process.env.JWT_SECRET,
  mlKey = process.env.ML_KEY,
  port = Number(process.env.PORT || 4000),
  origin = process.env.APP_ORIGIN || 'http://127.0.0.1:' + port;
export const uri = process.env.MONGO_URI;
export const prod = process.env.NODE_ENV === 'production';
if (
  !uri ||
  secret?.length < 32 ||
  !secret ||
  !mlKey ||
  mlKey.length < 32 ||
  (prod && !origin.startsWith('https://'))
)
  throw Error('Configure MongoDB, JWT_SECRET, ML_KEY (32+ characters) and an HTTPS production origin');
