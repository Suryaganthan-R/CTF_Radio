import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { runSync } from '../src/services/ctftime/sync.js';
const kind = (process.argv[2] ?? 'manual') as 'manual' | 'past' | 'upcoming' | 'running';
await mongoose.connect(env.MONGODB_URI);
const r = await runSync(kind);
console.log(JSON.stringify(r, null, 2));
await mongoose.disconnect();
process.exit(r.ok ? 0 : 1);
