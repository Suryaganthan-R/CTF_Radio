/** Creates every collection with a DB-level $jsonSchema validator and builds all indexes. Idempotent. */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import * as models from '../src/db/models/index.js';

const validators: Record<string, object> = {
  users: { bsonType: 'object', required: ['email', 'username', 'usernameLower', 'role'], properties: { email: { bsonType: 'string' }, username: { bsonType: 'string', minLength: 3, maxLength: 24 }, role: { enum: ['user', 'moderator', 'admin'] }, status: { enum: ['active', 'suspended'] } } },
  ctf_events: { bsonType: 'object', required: ['ctftimeId', 'title', 'start', 'finish', 'onsite', 'ctftimeUrl', 'contentHash', 'lastSyncedAt'], properties: { ctftimeId: { bsonType: ['int', 'long', 'double'] }, start: { bsonType: 'date' }, finish: { bsonType: 'date' }, onsite: { bsonType: 'bool' }, weight: { bsonType: ['double', 'int', 'null'], minimum: 0 } } },
  bookmarks: { bsonType: 'object', required: ['user', 'targetType', 'targetId'], properties: { targetType: { enum: ['event', 'writeup'] } } },
  reminders: { bsonType: 'object', required: ['user', 'event', 'minutesBefore', 'fireAt', 'status'], properties: { status: { enum: ['pending', 'sent', 'skipped', 'failed'] } } },
  teams: { bsonType: 'object', required: ['name', 'nameLower', 'owner'], properties: { memberCount: { bsonType: ['int', 'long', 'double'], minimum: 0 } } },
  team_members: { bsonType: 'object', required: ['team', 'user', 'status'], properties: { status: { enum: ['active', 'invited', 'requested'] }, role: { enum: ['owner', 'admin', 'member'] } } },
  refresh_tokens: { bsonType: 'object', required: ['user', 'tokenHash', 'family', 'expiresAt'] },
  writeups: { bsonType: 'object', required: ['author', 'title', 'ctfName', 'category', 'difficulty', 'body'] },
};

async function main() {
  await mongoose.connect(env.MONGODB_ADMIN_URI ?? env.MONGODB_URI);
  const db = mongoose.connection.db!;
  for (const m of Object.values(models) as unknown as { collection: { name: string }; createCollection?: () => Promise<unknown>; syncIndexes: () => Promise<unknown> }[]) {
    if (typeof m?.syncIndexes !== 'function') continue;
    const name = m.collection.name;
    const exists = (await db.listCollections({ name }).toArray()).length > 0;
    if (!exists) await db.createCollection(name);
    const v = validators[name];
    if (v) await db.command({ collMod: name, validator: { $jsonSchema: v }, validationLevel: 'moderate', validationAction: 'error' });
    await m.syncIndexes();
    console.log(`${exists ? 'updated' : 'created'} ${name}${v ? ' (validator)' : ''}`);
  }
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
