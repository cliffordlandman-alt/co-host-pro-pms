// One-time setup link tests. Runs against a LOCAL throwaway instance (never the live one),
// with throwaway users/passwords, so Clifford's real link and password are never touched.
// usage: BASE=http://127.0.0.1:3099 DATA_DIR=/path/to/throwaway/data node test/setup.test.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const BASE = process.env.BASE || 'http://127.0.0.1:3099';
const DATA = process.env.DATA_DIR;
if (!DATA || /145-241|sslip/.test(BASE) || !/127\.0\.0\.1|localhost/.test(BASE)) { console.error('Refusing: setup tests only run against a local throwaway instance.'); process.exit(2); }
let pass = 0, fail = 0;
const t = (name, got, want) => { if (String(got) === String(want)) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, `(got ${got}, want ${want})`); } };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const usersBefore = sha(path.join(DATA, 'users.json'));

const mk = (user, opts = []) => execFileSync('node', [new URL('../scripts/setup-link.mjs', import.meta.url).pathname, user, ...opts], { env: { ...process.env, DATA_DIR: DATA, PUBLIC_URL: BASE + '/money' } }).toString().trim();
const get = (url) => fetch(url, { redirect: 'manual' });
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const login = (user, password) => post(BASE + '/money/login', { user, password });

// token for clifford (throwaway instance)
const link = mk('clifford');
const token = link.split('/setup/')[1];
t('token is >= 32 bytes (43 base64url chars)', token.length >= 43, true);
const db = new DatabaseSync(path.join(DATA, 'coho.db'));
const stored = db.prepare('SELECT token_hash FROM setup_tokens').all().map((r) => r.token_hash);
t('only the hash is stored (raw token not in db)', stored.includes(token), false);
t('hash of token is stored', stored.includes(crypto.createHash('sha256').update(token).digest('hex')), true);

let r = await get(link);
let html = await r.text();
t('valid link GET 200', r.status, 200);
t('page says Set your password', html.includes('Set your password'), true);
t('page shows username clifford', /id="su" value="clifford"/.test(html), true);
t('GET does not use up the link', (await get(link)).status, 200);

r = await post(link, { password: 'short', confirm: 'short' });
t('password under 8 chars rejected 400', r.status, 400);
r = await post(link, { password: 'longenough1', confirm: 'different22' });
t('mismatched passwords rejected 400', r.status, 400);
t('link still valid after rejected attempts', (await get(link)).status, 200);

r = await post(link, { password: 'newpass-123', confirm: 'newpass-123' });
const cookie = r.headers.get('set-cookie') || '';
t('setting password works (200)', r.status, 200);
t('signs him in (session cookie set)', /coho_session=[^;]+/.test(cookie), true);
const me = await fetch(BASE + '/money/api/me', { headers: { cookie: cookie.split(';')[0] } });
t('session is clifford', (await me.json()).user, 'clifford');
t('second use of link fails (GET 410)', (await get(link)).status, 410);
t('second use of link fails (POST 410)', (await post(link, { password: 'another-123', confirm: 'another-123' })).status, 410);

t('new password works on existing login', (await login('clifford', 'newpass-123')).status, 200);
t('old password no longer works', (await login('clifford', 'throwaway-cliff-1')).status, 401);
t('other user login unchanged (gareth)', (await login('gareth', 'throwaway-gar-1')).status, 200);

// expired link
const expLink = mk('clifford');
db.prepare('UPDATE setup_tokens SET expires_at=? WHERE token_hash=?').run(new Date(Date.now() - 1000).toISOString(), crypto.createHash('sha256').update(expLink.split('/setup/')[1]).digest('hex'));
t('expired link fails (GET 410)', (await get(expLink)).status, 410);
t('expired link fails (POST 410)', (await post(expLink, { password: 'whatever-1', confirm: 'whatever-1' })).status, 410);

// bad token
const bad = BASE + '/money/setup/' + crypto.randomBytes(32).toString('base64url');
t('bad token fails (GET 410)', (await get(bad)).status, 410);
t('bad token fails (POST 410)', (await post(bad, { password: 'whatever-1', confirm: 'whatever-1' })).status, 410);
t('malformed token fails (GET 410)', (await get(BASE + '/money/setup/abc')).status, 410);

// a newer link replaces an older unused one
const l1 = mk('clifford'), l2 = mk('clifford');
t('older unused link replaced by newer one', (await get(l1)).status, 410);
t('newest link works', (await get(l2)).status, 200);
t('no link was created for gareth', db.prepare("SELECT count(*) n FROM setup_tokens WHERE user='gareth'").get().n, 0);

console.log(`setup tests: pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
