// Co Host money: private live money page. Reads YallaPMS read-only (role coho_ro), serves under /money.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { compute, dubaiToday } from './compute.mjs';
import * as CC from './command.mjs'; // Business Command Centre (15 Dec 2026)

const __dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 3050);
const BASE = '/money';
const DATA = process.env.DATA_DIR || '/var/lib/coho-money';
const POLL_MS = +(process.env.POLL_MS || 120000);
const config = JSON.parse(fs.readFileSync(process.env.CONFIG || path.join(__dir, 'config.json'), 'utf8'));
const USERS_FILE = path.join(DATA, 'users.json');
let users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
let usersMtime = fs.statSync(USERS_FILE).mtimeMs;
function reloadUsers() { // pick up password changes made by scripts/setup-link without a restart
  try { const m = fs.statSync(USERS_FILE).mtimeMs; if (m !== usersMtime) { users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); usersMtime = m; } } catch (e) { console.error('users reload failed:', e.message); }
}
// The Co-Host hub (13 Dec 2026): Operations opens YallaPMS. The owner gets Clifford's one-tap link (kept only in the service env file, never in static files); viewers get the plain address.
const YALLA_BASE = process.env.YALLAPMS_BASE_URL || 'https://145-241-118-107.sslip.io/';
const YALLA_OWNER_URL = process.env.YALLAPMS_OPS_URL || '';
const MEDIA_DIR = path.join(__dir, 'public', 'media');
const sessionKey = fs.readFileSync(path.join(DATA, 'session.key'));
const LOGIN_HTML = fs.readFileSync(path.join(__dir, 'public', 'login.html'), 'utf8');
const APP_HTML = fs.readFileSync(path.join(__dir, 'public', 'app.html'), 'utf8');
const CC_JS = fs.readFileSync(path.join(__dir, 'public', 'cc.js'), 'utf8');

// ---------- local store (comments, bank balance history)
const db = new DatabaseSync(path.join(DATA, 'coho.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, user TEXT NOT NULL, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS setup_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT, created_by TEXT);
CREATE TABLE IF NOT EXISTS bank_balances (id INTEGER PRIMARY KEY AUTOINCREMENT, currency TEXT NOT NULL, amount REAL NOT NULL, as_of TEXT NOT NULL, note TEXT, set_by TEXT NOT NULL, set_at TEXT NOT NULL);
`);
// first-run seed of the bank balance comes from the environment (BANK_SEED_JSON), never from source code
if (process.env.BANK_SEED_JSON && !db.prepare('SELECT 1 FROM bank_balances LIMIT 1').get()) {
  try { const b = JSON.parse(process.env.BANK_SEED_JSON); db.prepare('INSERT INTO bank_balances (currency,amount,as_of,note,set_by,set_at) VALUES (?,?,?,?,?,?)').run(b.currency || 'AED', +b.amount, b.as_of, b.note || 'seed', 'system', new Date().toISOString()); } catch (e) { console.error('bank seed failed:', e.message); }
}
CC.migrate(db); CC.seed(db);
// Preview mode: BANK_DB_RO points at the live database, opened read-only, so bank balances always match the live page.
const bankDb = process.env.BANK_DB_RO ? new DatabaseSync(process.env.BANK_DB_RO, { readOnly: true }) : db;
const PREVIEW = !!process.env.PREVIEW_LABEL;
// A file drop also works: /var/lib/coho-money/bank_balance.json = {"currency":"AED","amount":12345.67,"as_of":"2026-11-30","note":"..."} (read each poll, then renamed to .done)
function ingestBankFile() {
  const f = path.join(DATA, 'bank_balance.json');
  try {
    if (!fs.existsSync(f)) return;
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    const list = Array.isArray(j) ? j : [j];
    for (const b of list) saveBank(b.currency || 'AED', b.amount, b.as_of, b.note || 'via file', 'file');
    fs.renameSync(f, f + '.done-' + Date.now());
  } catch (e) { console.error('bank file ingest failed:', e.message); }
}
function saveBank(currency, amount, asOf, note, by) {
  if (bankDb !== db) throw new Error('Preview: set the bank balance on the live money page.');
  currency = String(currency || '').toUpperCase();
  amount = Number(amount);
  if (!['AED', 'ZAR'].includes(currency)) throw new Error('currency must be AED or ZAR');
  if (!Number.isFinite(amount) || Math.abs(amount) > 1e10) throw new Error('amount invalid');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf || '')) throw new Error('date must be YYYY-MM-DD');
  db.prepare('INSERT INTO bank_balances (currency,amount,as_of,note,set_by,set_at) VALUES (?,?,?,?,?,?)')
    .run(currency, Math.round(amount * 100) / 100, asOf, String(note || '').slice(0, 300), by, new Date().toISOString());
}
function bankLatest() {
  const out = {};
  for (const c of ['AED', 'ZAR']) {
    const r = bankDb.prepare('SELECT amount,as_of,note,set_by,set_at FROM bank_balances WHERE currency=? ORDER BY as_of DESC, id DESC LIMIT 1').get(c);
    if (r) out[c] = { amount: r.amount, asOf: r.as_of, note: r.note, setBy: r.set_by, setAt: r.set_at };
  }
  return out;
}

// ---------- YallaPMS read-only polling
const pool = new pg.Pool({ host: process.env.PGHOST || '127.0.0.1', port: +(process.env.PGPORT || 5432), database: 'launchriot', user: 'coho_ro', password: process.env.COHO_RO_DB_PASSWORD, max: +(process.env.PGMAX || 2), idleTimeoutMillis: 30000, options: '-c default_transaction_read_only=on' });
let snap = null, snapErr = null, polling = null;
async function poll() {
  if (polling) return polling;
  polling = (async () => {
    try {
      const [p, r, c, meta] = await Promise.all([
        pool.query('SELECT id,name,status,currency FROM properties'),
        pool.query("SELECT id,property_id,guest_name,platform,check_in,check_out,status,external_id,airbnb_payout,gross_amount,channel_fees,channel_amount,owner_amount,management_amount FROM reservations WHERE check_out >= to_char(now() - interval '400 days','YYYY-MM-DD')"),
        pool.query('SELECT c.id,l.property_id,l.currency,l.landlord,c.seq,c.due_date,c.amount,c.paid_on FROM lease_cheques c JOIN lease_schedules l ON l.id=c.lease_id'),
        pool.query("SELECT (SELECT max(created_at) FROM reservations) AS last_created, (SELECT count(*) FROM reservations WHERE status IN ('confirmed','checked_in')) AS active"),
      ]);
      snap = { props: p.rows, res: r.rows, cheques: c.rows, at: new Date(), lastCreated: meta.rows[0].last_created, activeCount: +meta.rows[0].active };
      snapErr = null;
    } catch (e) { snapErr = e.message; console.error('poll failed:', e.message); }
    finally { polling = null; }
  })();
  return polling;
}
setInterval(() => { ingestBankFile(); poll(); }, POLL_MS).unref?.();

function summary() {
  const today = dubaiToday();
  const out = compute({ properties: snap.props, reservations: snap.res, cheques: snap.cheques.map((c) => ({ ...c, due_date: String(c.due_date).slice(0, 10), paid_on: c.paid_on ? String(c.paid_on).slice(0, 10) : null })), config, today, bankByCcy: bankLatest() });
  out.refreshedAt = snap.at.toISOString();
  out.lastBookingCreatedAt = snap.lastCreated ? new Date(snap.lastCreated).toISOString() : null;
  out.pollSeconds = POLL_MS / 1000;
  out.error = snapErr;
  out.target = config.targetOccupancy;
  return out;
}

// ---------- auth
function verifyPw(user, pw) {
  const u = users[user];
  const salt = Buffer.from(u ? u.salt : 'AAAAAAAAAAAAAAAAAAAAAA==', 'base64');
  const h = crypto.scryptSync(String(pw), salt, 32);
  if (!u) return false;
  return crypto.timingSafeEqual(h, Buffer.from(u.hash, 'base64'));
}
const b64u = (b) => Buffer.from(b).toString('base64url');
// persistent sign-in (added 11 Dec 2026): owner (Clifford) sessions last 10 years and are renewed on every visit (sliding)
const LONG_SESSION_MS = 3650 * 864e5, COOKIE_MAX_LONG = 400 * 86400;
// 11 Dec 2026: viewers (Gareth) with a one-tap link also get the long, sliding session, like the owner. Role checks (owner-only actions) are unchanged.
const isLong = (user) => ['owner', 'viewer'].includes(users[user]?.role);
const sessionCookie = (user) => `coho_session=${makeSession(user)}; Path=${BASE}; HttpOnly; Secure; SameSite=Lax; Max-Age=${isLong(user) ? COOKIE_MAX_LONG : 14 * 86400}`;
function makeSession(user) {
  const body = b64u(JSON.stringify({ u: user, e: Date.now() + (isLong(user) ? LONG_SESSION_MS : 14 * 864e5) }));
  return body + '.' + crypto.createHmac('sha256', sessionKey).update(body).digest('base64url');
}
function readSession(req) {
  const m = /(?:^|;\s*)coho_session=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const [body, sig] = m[1].split('.');
  if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', sessionKey).update(body).digest('base64url');
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
  try { const s = JSON.parse(Buffer.from(body, 'base64url').toString()); if (s.e < Date.now() || !users[s.u]) return null; return { user: s.u, role: users[s.u].role }; } catch { return null; }
}
const fails = new Map(); // ip|user -> {n, until}
// clearing lockouts without a restart: touch a file in DATA (checked on each request)
const CLEAR_FILE = path.join(DATA, 'clear-lockout');
function maybeClearFails() { try { if (fs.existsSync(CLEAR_FILE)) { fails.clear(); fs.unlinkSync(CLEAR_FILE); console.log('login lockouts cleared'); } } catch {} }

// ---------- reusable one-tap sign-in links (owner only), SHA-256 hashes only
const AUTO_FILE = path.join(DATA, 'auto-links.json');
const AUTO_PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>Signing in…</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;color:#334}p{font-size:17px}</style></head>
<body><p id="m">Signing you in…</p><script>
(async()=>{const m=document.getElementById("m");const t=(location.hash||"").slice(1);if(t)history.replaceState(null,"","/money/go");
try{const r=await fetch("/money/api/autologin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({t})});
if(!r.ok)throw 0;location.replace("/money/");}
catch(e){m.innerHTML='Could not sign you in automatically. <a href="/money/">Open Co Host money</a>';}})();
</script></body></html>`;
function findAutoLink(t) {
  if (typeof t !== 'string' || !/^[A-Za-z0-9_-]{40,100}$/.test(t)) return null;
  let links = []; try { links = JSON.parse(fs.readFileSync(AUTO_FILE, 'utf8')); } catch { return null; }
  const h = Buffer.from(tokenHash(t), 'hex');
  for (const l of links) {
    if (!l || typeof l.sha256 !== 'string' || l.revoked || !users[l.user] || !isLong(l.user)) continue;
    const x = Buffer.from(l.sha256, 'hex');
    if (x.length === h.length && crypto.timingSafeEqual(x, h)) return l;
  }
  return null;
}
function throttled(k) { const f = fails.get(k); return f && f.until > Date.now() && f.n >= 5; }
function noteFail(k) { const f = fails.get(k) || { n: 0, until: 0 }; f.n++; f.until = Date.now() + 15 * 60e3; fails.set(k, f); }

// ---------- one-time "set your password" links
const SETUP_HTML = fs.readFileSync(path.join(__dir, 'public', 'setup.html'), 'utf8');
const SETUP_TTL_MS = 48 * 3600e3;
const tokenHash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
function findSetupToken(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43,128}$/.test(token)) return null; // 32 bytes base64url = 43 chars
  const row = db.prepare('SELECT id,user,expires_at,used_at FROM setup_tokens WHERE token_hash=?').get(tokenHash(token));
  if (!row || row.used_at || Date.parse(row.expires_at) <= Date.now() || !users[row.user]) return null;
  return row;
}
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return { salt: salt.toString('base64'), hash: crypto.scryptSync(String(pw), salt, 32).toString('base64') };
}
function saveUsers() {
  const tmp = USERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(users, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, USERS_FILE);
  usersMtime = fs.statSync(USERS_FILE).mtimeMs;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function setupInvalidPage() {
  return SETUP_HTML.replace('<!--STATE-->', '<h1>Co Host money</h1><p>This setup link is not valid any more. It may have been used already or it may have expired. Please ask for a new link, or sign in with your password.</p><a class="btnlink" href="/money/">Go to sign in</a>');
}
function setupFormPage(user) {
  return SETUP_HTML.replace('<!--STATE-->', `<h1>Set your password</h1><p>Choose a password for your Co Host money login.</p>
<form id="sf" autocomplete="off">
<label>Username</label><input id="su" value="${esc(user)}" readonly autocomplete="username">
<label for="p1">New password (at least 8 characters)</label><input id="p1" type="password" autocomplete="new-password" minlength="8" required>
<label for="p2">Type it again</label><input id="p2" type="password" autocomplete="new-password" minlength="8" required>
<button type="submit">Save password and sign in</button><div class="err" id="e" role="alert"></div></form>
<script>
document.getElementById('sf').addEventListener('submit',async ev=>{ev.preventDefault();const e=document.getElementById('e');e.textContent='';
if(p1.value.length<8){e.textContent='Password must be at least 8 characters.';return}
if(p1.value!==p2.value){e.textContent='The two passwords do not match.';return}
const r=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:p1.value,confirm:p2.value})});
if(r.ok){location.href='/money/'}else{const j=await r.json().catch(()=>({}));e.textContent=j.error||'Could not save the password.'}});
</script>`);
}

// ---------- http
const SEC = {
  'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const send = (res, code, body, type = 'application/json; charset=utf-8', extra = {}) => { const pre = res.getHeader('Set-Cookie'); if (pre && !extra['Set-Cookie']) extra = { ...extra, 'Set-Cookie': pre }; res.writeHead(code, { 'Content-Type': type, ...SEC, ...extra }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
function readBody(req) { return new Promise((resolve, reject) => { let s = ''; req.on('data', (d) => { s += d; if (s.length > 20000) { reject(new Error('too big')); req.destroy(); } }); req.on('end', () => resolve(s)); req.on('error', reject); }); }
const ip = (req) => req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;

http.createServer(async (req, res) => {
  maybeClearFails();
  try {
    const url = new URL(req.url, 'http://x');
    let p = url.pathname;
    if (!p.startsWith(BASE)) return send(res, 404, 'not found', 'text/plain');
    p = p.slice(BASE.length) || '/';
    if (p === '/healthz') return send(res, 200, { ok: true, data: !!snap, error: snapErr });
    if (p === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /\n', 'text/plain');
    reloadUsers();
    const sess = readSession(req);
    if (sess && isLong(sess.user)) { res.setHeader('Set-Cookie', sessionCookie(sess.user)); }

    if (p === '/go' || p === '/go/') return send(res, 200, AUTO_PAGE, 'text/html; charset=utf-8');
    if (p === '/api/autologin' && req.method === 'POST') {
      let t; try { t = JSON.parse((await readBody(req)) || '{}').t; } catch {}
      if (!t) { const m = /(?:^|;\s*)coho_autologin=([^;]+)/.exec(req.headers.cookie || ''); if (m) t = m[1]; }
      const link = findAutoLink(t);
      if (!link) return send(res, 401, { error: 'Invalid link' });
      return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': [sessionCookie(link.user), `coho_autologin=${t}; Max-Age=${COOKIE_MAX_LONG}; Path=${BASE}; Secure; HttpOnly; SameSite=Lax`] });
    }

    const sm = /^\/setup\/([^/]+)$/.exec(p);
    if (sm) {
      const token = decodeURIComponent(sm[1]);
      // no throttle here: a 32-byte random token cannot be guessed, and failed guesses must not lock Clifford out of his own link
      const row = findSetupToken(token);
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (!row) return send(res, 410, setupInvalidPage(), 'text/html; charset=utf-8');
        return send(res, 200, setupFormPage(row.user), 'text/html; charset=utf-8');
      }
      if (req.method === 'POST') {
        if (!row) return send(res, 410, { error: 'This setup link is not valid any more.' });
        const body = JSON.parse((await readBody(req)) || '{}');
        const pw = String(body.password ?? ''), cf = String(body.confirm ?? '');
        if (pw.length < 8) return send(res, 400, { error: 'Password must be at least 8 characters.' });
        if (pw !== cf) return send(res, 400, { error: 'The two passwords do not match.' });
        // save the new password first; only then burn the link, so a failed save never wastes the link
        const prev = users[row.user];
        users[row.user] = { ...prev, ...hashPassword(pw) };
        try { saveUsers(); } catch (e) { users[row.user] = prev; throw e; }
        const used = db.prepare('UPDATE setup_tokens SET used_at=? WHERE id=? AND used_at IS NULL').run(new Date().toISOString(), row.id);
        if (!used.changes) return send(res, 410, { error: 'This setup link is not valid any more.' });
        db.prepare('UPDATE setup_tokens SET used_at=? WHERE user=? AND used_at IS NULL').run(new Date().toISOString(), row.user); // any other open link for this user also stops working
        return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': sessionCookie(row.user) });
      }
      return send(res, 405, 'method not allowed', 'text/plain');
    }

    if (p === '/login' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      let user = String(body.user || '').toLowerCase().trim();
      if (!users[user] && user.includes('@')) { const o = Object.keys(users).find((n) => users[n].role === 'owner' && (users[n].email || '').toLowerCase() === user || (n === 'clifford' && user === 'clifford.landman@gmail.com')); if (o) user = o; }
      const k = ip(req) + '|' + user;
      if (throttled(k) || throttled(ip(req) + '|*')) return send(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
      if (users[user] && verifyPw(user, body.password)) { fails.delete(k); return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': sessionCookie(user) }); }
      verifyPw('', 'x'); noteFail(k); noteFail(ip(req) + '|*');
      return send(res, 401, { error: 'Wrong username or password.' });
    }
    if (p === '/logout' && req.method === 'POST') return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `coho_session=; Path=${BASE}; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });

    if (p === '/cc.js') { if (!sess) return send(res, 401, 'not signed in', 'text/plain'); return send(res, 200, CC_JS, 'text/javascript; charset=utf-8'); }
    if (p === '/' || p === '/index.html') return send(res, 200, sess ? APP_HTML : LOGIN_HTML, 'text/html; charset=utf-8');

    const mm = /^\/media\/([a-z0-9-]+\.jpg)$/.exec(p);
    if (mm && (req.method === 'GET' || req.method === 'HEAD')) { // property photos for the hub, signed-in users only
      if (!sess) return send(res, 401, 'not signed in', 'text/plain');
      let buf; try { buf = fs.readFileSync(path.join(MEDIA_DIR, mm[1])); } catch { return send(res, 404, 'not found', 'text/plain'); }
      return send(res, 200, buf, 'image/jpeg', { 'Cache-Control': 'private, max-age=86400' });
    }

    if (p === '/api/cc/agent-update' && req.method === 'POST') { const r = await CC.agentUpdate(req, db, readBody); return send(res, r.code, r.data); } // agents use their own bearer token
    if (p.startsWith('/api/')) {
      if (!sess) return send(res, 401, { error: 'Not signed in.' });
      if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'coho') return send(res, 403, { error: 'Bad request.' });
      if (p === '/api/me') return send(res, 200, { user: sess.user, role: sess.role, preview: PREVIEW });
      if (p === '/api/summary' && req.method === 'GET') {
        if (!snap || Date.now() - snap.at.getTime() > 60000) await poll();
        if (!snap) return send(res, 503, { error: 'YallaPMS data not available yet: ' + snapErr });
        return send(res, 200, { me: { user: sess.user, role: sess.role }, ...summary(), operationsUrl: sess.role === 'owner' && YALLA_OWNER_URL ? YALLA_OWNER_URL : YALLA_BASE });
      }
      if (p === '/api/comments' && req.method === 'GET') return send(res, 200, db.prepare('SELECT id,ts,user,text FROM comments ORDER BY id DESC LIMIT 200').all());
      if (p === '/api/comments' && req.method === 'POST') {
        const b = JSON.parse((await readBody(req)) || '{}'); const text = String(b.text || '').trim();
        if (!text || text.length > 1000) return send(res, 400, { error: 'Comment must be 1 to 1000 characters.' });
        const ts = new Date().toISOString();
        const r = db.prepare('INSERT INTO comments (ts,user,text) VALUES (?,?,?)').run(ts, sess.user, text);
        return send(res, 201, { id: Number(r.lastInsertRowid), ts, user: sess.user, text });
      }
      const dm = /^\/api\/comments\/(\d+)$/.exec(p);
      if (dm && req.method === 'DELETE') {
        if (sess.role !== 'owner') return send(res, 403, { error: 'Only the owner can delete comments.' });
        db.prepare('DELETE FROM comments WHERE id=?').run(+dm[1]); return send(res, 200, { ok: true });
      }
      if (p === '/api/bank' && req.method === 'POST') {
        if (sess.role !== 'owner') return send(res, 403, { error: 'Only the owner can set the bank balance.' });
        const b = JSON.parse((await readBody(req)) || '{}');
        try { saveBank(b.currency, b.amount, b.as_of, b.note, sess.user); } catch (e) { return send(res, 400, { error: e.message }); }
        return send(res, 200, { ok: true, bank: bankLatest() });
      }
      if (p.startsWith('/api/cc/')) {
        const r = await CC.handle(p, req, { db, sess, readBody, bankHistory: () => bankDb.prepare('SELECT id,currency,amount,as_of,note,set_by,set_at FROM bank_balances ORDER BY id DESC LIMIT 200').all(),
          getSummary: async () => { if (!snap || Date.now() - snap.at.getTime() > 60000) await poll(); return snap ? summary() : null; } });
        return send(res, r.code, r.data);
      }
      if (p === '/api/bank/history' && req.method === 'GET') return send(res, 200, bankDb.prepare('SELECT id,currency,amount,as_of,note,set_by,set_at FROM bank_balances ORDER BY id DESC LIMIT 50').all());
      return send(res, 404, { error: 'not found' });
    }
    return send(res, 404, 'not found', 'text/plain');
  } catch (e) { console.error(e); send(res, 500, { error: 'Server error' }); }
}).listen(PORT, '127.0.0.1', () => console.log('coho-money on', PORT));

ingestBankFile(); poll();
