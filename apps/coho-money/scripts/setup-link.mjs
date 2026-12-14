// Create a one-time "set your password" link for a Co Host money user.
// usage: node scripts/setup-link.mjs <user> [--hours 48] [--by name]
// Stores only the SHA-256 hash of the token. Prints the link once (keep it private).
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const user = args.find((a) => !a.startsWith('--'));
const hours = +(args.includes('--hours') ? args[args.indexOf('--hours') + 1] : 48);
const by = args.includes('--by') ? args[args.indexOf('--by') + 1] : 'khalid-it';
const DATA = process.env.DATA_DIR || '/var/lib/coho-money';
const PUBLIC = process.env.PUBLIC_URL || 'https://145-241-118-107.sslip.io/money';
if (!user) { console.error('usage: setup-link.mjs <user> [--hours 48]'); process.exit(2); }
const users = JSON.parse(fs.readFileSync(path.join(DATA, 'users.json'), 'utf8'));
if (!users[user]) { console.error('unknown user'); process.exit(2); }
const db = new DatabaseSync(path.join(DATA, 'coho.db'));
db.exec('CREATE TABLE IF NOT EXISTS setup_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT, created_by TEXT)');
const token = crypto.randomBytes(32).toString('base64url');
const now = new Date(), exp = new Date(now.getTime() + hours * 3600e3);
// a new link replaces any earlier unused link for the same user
db.prepare('UPDATE setup_tokens SET used_at=? WHERE user=? AND used_at IS NULL').run(now.toISOString(), user);
db.prepare('INSERT INTO setup_tokens (user,token_hash,created_at,expires_at,created_by) VALUES (?,?,?,?,?)')
  .run(user, crypto.createHash('sha256').update(token).digest('hex'), now.toISOString(), exp.toISOString(), by);
console.log(`${PUBLIC}/setup/${token}`);
console.error(`user=${user} created=${now.toISOString()} expires=${exp.toISOString()}`);
