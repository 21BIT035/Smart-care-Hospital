// One local API process owns writes. Durable before-images cover multi-record changes.
// This does not claim MongoDB multi-document atomicity on standalone databases.
import mongoose from 'mongoose';
const pending = () => mongoose.connection.db.collection('pending_writes');
let queued = Promise.resolve();
export function tx(fn) {
  const work = queued.then(async () => {
    await recover();
    return fn();
  });
  queued = work.catch(() => {});
  return work;
}
export async function barrier(req, res, next) {
  await queued;
  next();
}
async function undo(batch) {
  for (const { model, id, old } of [...batch.changes].reverse()) {
    const c = mongoose.model(model).collection;
    if (old) await c.replaceOne({ _id: id }, old, { upsert: true });
    else await c.deleteOne({ _id: id });
  }
  await pending().deleteOne({ _id: batch._id });
}
export async function recover() {
  for (const b of await pending().find().toArray()) await undo(b);
}
export async function commit(...docs) {
  const changes = [];
  for (const doc of docs) {
    await doc.validate();
    const model = doc.constructor.modelName,
      id = doc._id;
    changes.push({ model, id, old: await doc.constructor.collection.findOne({ _id: id }) });
  }
  const batch = { _id: new mongoose.Types.ObjectId(), changes };
  await pending().insertOne(batch, { writeConcern: { w: 1, j: true } });
  try {
    for (const doc of docs) await doc.save();
    await pending().deleteOne({ _id: batch._id }, { writeConcern: { w: 1, j: true } });
  } catch (e) {
    await undo(batch);
    throw e;
  }
}
