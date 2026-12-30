import { mlKey } from '../config/index.js';
import { EquipmentMaintenance } from '../models/index.js';
export async function analyze(kind, inputs) {
  try {
    const r = await fetch((process.env.ML_URL || 'http://127.0.0.1:8091') + '/' + kind, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-ML-Key': mlKey },
      body: JSON.stringify(inputs),
      signal: AbortSignal.timeout(3500),
    });
    if (!r.ok) throw Error();
    const { risk, reason } = await r.json();
    return { inputs, at: new Date(), risk, reason };
  } catch {
    return {
      inputs,
      at: new Date(),
      reason: 'Prediction unavailable. Check the ML service or input range.',
    };
  }
}
export async function forecast(e, added = 0) {
  const services = (await EquipmentMaintenance.countDocuments({ equipment: e._id })) + added;
  const ageDays = Math.floor((Date.now() - e.purchase) / 86400000);
  return analyze('equipment', {
    hours: e.hours,
    ageDays,
    services,
    frequency: (services * 365) / Math.max(1, ageDays),
    since: e.last ? Math.floor((Date.now() - e.last) / 86400000) : null,
    faults: e.faults,
  });
}
