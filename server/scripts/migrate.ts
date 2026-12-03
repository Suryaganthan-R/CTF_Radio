/** Minimal forward-only migration runner. Migrations live in scripts/migrations/NNN-name.ts exporting up(db). Applied versions are recorded in `_migrations`. */
import mongoose from 'mongoose';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { env } from '../src/config/env.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'migrations');
async function main() {
  await mongoose.connect(env.MONGODB_ADMIN_URI ?? env.MONGODB_URI);
  const db = mongoose.connection.db!;
  const done = new Set((await db.collection('_migrations').find().toArray()).map((d) => d.name as string));
  const files = readdirSync(dir).filter((f) => /^\d+-.*\.(ts|js)$/.test(f)).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const mod = await import(pathToFileURL(join(dir, f)).href);
    console.log('applying', f);
    await mod.up(db);
    await db.collection('_migrations').insertOne({ name: f, at: new Date() });
  }
  console.log(`migrations up to date (${files.length} total)`);
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
