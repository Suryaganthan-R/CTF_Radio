import type mongoose from 'mongoose';
type Db = NonNullable<typeof mongoose.connection.db>;
/** Baseline: normalize CTFtime "unrated" weights (0) to null on any pre-existing rows. */
export async function up(db: Db) {
  await db.collection('ctf_events').updateMany({ weight: 0 }, { $set: { weight: null } });
}
