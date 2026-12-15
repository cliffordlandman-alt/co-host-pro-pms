// Business Command Centre tests: migrations, seed, progress maths, targets, finance split, permissions, validation, agent API, audit.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { compute } from '../compute.mjs';
import * as CC from '../command.mjs';
let n = 0; const ok = (name, fn) => { fn(); n++; };
const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE comments (id INTEGER PRIMARY KEY, ts TEXT, user TEXT, text TEXT); INSERT INTO comments (ts,user,text) VALUES ('x','clifford','keep me');");
CC.migrate(db); CC.migrate(db); // idempotent
ok('existing tables untouched', () => assert.equal(db.prepare('SELECT count(*) n FROM comments').get().n, 1));
assert.equal(CC.seed(db), true); assert.equal(CC.seed(db), false);
ok('13 departments seeded once', () => assert.equal(db.prepare('SELECT count(*) n FROM cc_departments').get().n, 13));
ok('4 real projects only', () => assert.equal(db.prepare('SELECT count(*) n FROM cc_projects').get().n, 4));
ok('no targets invented', () => assert.equal(db.prepare('SELECT count(*) n FROM cc_targets').get().n, 0));
ok('progress from weights', () => { assert.equal(CC.projectProgress([{ weight: 1, done: 1 }, { weight: 3, done: 0 }]), 25); assert.equal(CC.projectProgress([]), null); });
ok('overdue derived, not stored', () => { assert.equal(CC.effectiveStatus({ status: 'In Progress', deadline: '2026-01-01' }, '2026-12-15'), 'Overdue'); assert.equal(CC.effectiveStatus({ status: 'Completed', deadline: '2026-01-01' }, '2026-12-15'), 'Completed'); });
ok('increase target', () => { const r = CC.evalTarget({ metric: 'active_properties', direction: 'increase', start_value: 10, target_value: 20, start_date: '2026-12-01', deadline: '2027-01-01' }, { active_properties: 15 }, '2026-12-15'); assert.equal(r.pct, 50); assert.equal(r.gap, 5); assert.ok(r.forecast > 15); assert.ok(['On track', 'At risk', 'Behind schedule'].includes(r.state)); });
ok('decrease target', () => { const r = CC.evalTarget({ metric: 'manual', manual_current: 800, direction: 'decrease', start_value: 1000, target_value: 600, start_date: '2026-12-01', deadline: '2027-01-01' }, {}, '2026-12-15'); assert.equal(r.pct, 50); assert.equal(r.gap, 200); });
ok('unknown metric value = Data Unavailable', () => { const r = CC.evalTarget({ metric: 'occupancy_month_AED', direction: 'increase', start_value: null, target_value: 80, start_date: '2026-12-01', deadline: '2027-01-01' }, {}, '2026-12-15'); assert.equal(r.current, null); assert.equal(r.state, 'Data Unavailable'); assert.equal(r.pct, null); });
// finance split identity
const SOON = new Date(Date.now() + 5 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });
const config = { targetOccupancy: 0.8, rateLookbackDays: 120, monthsAhead: 2, unitsById: { 1: { label: 'Managed', currency: 'AED', rule: 'managed', share: 0.15 }, 2: { label: 'Lease', currency: 'AED', rule: 'lease', share: 1 } }, manualUnits: [] };
const S = compute({ properties: [{ id: 1, name: 'M', status: 'active' }, { id: 2, name: 'L', status: 'active' }], reservations: [
  { id: 1, property_id: 1, status: 'confirmed', check_in: '2026-12-16', check_out: '2026-12-20', airbnb_payout: '1000' },
  { id: 2, property_id: 2, status: 'confirmed', check_in: '2026-12-18', check_out: '2026-12-19', airbnb_payout: '500' },
  { id: 3, property_id: 1, status: 'confirmed', check_in: '2026-12-21', check_out: '2026-12-22' }], cheques: [{ id: 1, property_id: 2, currency: 'AED', due_date: SOON, amount: '300', paid_on: null, seq: 1 }], config, today: '2026-12-15', bankByCcy: { AED: { amount: 5000, asOf: '2026-12-10' } } });
const F = CC.financeOverview(S, [], '2026-12-15').currencies.AED;
ok('company revenue = compute confirmedIn', () => assert.equal(F.companyRevenueMonth, S.currencies.AED.months[0].confirmedIn));
ok('gross = company + owners', () => { assert.equal(F.grossBookingRevenueMonth, 1500); assert.equal(F.companyRevenueMonth, 650); assert.equal(F.ownerShareMonth, 850); });
ok('company split adds up', () => assert.equal(F.companyFromGrossMonth + F.companyFixedMonth, F.companyRevenueMonth));
ok('net profit = revenue - rent', () => assert.equal(F.netProfitMonth, 350));
ok('month-end forecast only with this month\'s bank figure', () => { assert.ok(F.monthEndCash !== null); const F2 = CC.financeOverview({ ...S, currencies: { AED: { ...S.currencies.AED, bank: { amount: 1, asOf: '2026-10-01' } } } }, [], '2026-12-15').currencies.AED; assert.equal(F2.monthEndCash, null); });
ok('booking without amount is outstanding', () => assert.equal(F.outstanding.bookingsWithoutAmount, 1));
const OS = CC.ownerStatements(S);
ok('owner statement', () => { assert.equal(OS.length, 1); assert.equal(OS[0].months['2026-12'].owner, 850); assert.equal(OS[0].missing, 1); });
// HTTP handler
const req = (method, url, body, headers = {}) => { const r = Readable.from(body ? [JSON.stringify(body)] : []); r.method = method; r.url = url; r.headers = headers; return r; };
const readBody = (r) => new Promise((res) => { let s = ''; r.on('data', (d) => (s += d)); r.on('end', () => res(s)); });
const ctx = (role) => ({ db, sess: { user: role === 'owner' ? 'clifford' : 'gareth', role }, readBody, getSummary: async () => S });
const call = (role, method, url, body) => CC.handle(new URL(url, 'http://x').pathname, req(method, url, body), ctx(role));
let r = await call('viewer', 'POST', '/api/cc/projects', { name: 'x' });
ok('viewer cannot write', () => assert.equal(r.code, 403));
r = await call('viewer', 'GET', '/api/cc/board');
ok('viewer can read board', () => { assert.equal(r.code, 200); assert.equal(r.data.exec.activeProperties, 2); });
r = await call('owner', 'POST', '/api/cc/projects', { name: '' });
ok('validation: name required', () => assert.equal(r.code, 400));
r = await call('owner', 'POST', '/api/cc/projects', { name: 'Onboard test', status: 'Bogus' });
ok('validation: status enum', () => assert.equal(r.code, 400));
r = await call('owner', 'POST', '/api/cc/projects', { name: 'Onboard test', status: 'In Progress', start_date: '2026-12-20', deadline: '2026-12-01' });
ok('validation: dates', () => assert.equal(r.code, 400));
r = await call('owner', 'POST', '/api/cc/projects', { name: 'Onboard test', status: 'In Progress', budget: '1000' }); const pid = r.data.id;
ok('project created', () => assert.equal(r.code, 201));
const m1 = (await call('owner', 'POST', '/api/cc/projects/' + pid + '/milestones', { title: 'A', weight: 3 })).data.id;
await call('owner', 'POST', '/api/cc/projects/' + pid + '/milestones', { title: 'B', weight: 1 });
r = await call('owner', 'PATCH', '/api/cc/milestones/' + m1, { done: true });
ok('milestone completion without evidence allowed (one-tap tick)', () => assert.equal(r.code, 200));
await call('owner', 'PATCH', '/api/cc/milestones/' + m1, { done: true, evidence: 'signed contract' });
r = await call('owner', 'GET', '/api/cc/board');
ok('project progress 75% from weights', () => assert.equal(r.data.projects.find((p) => p.id === pid).progress, 75));
r = await call('owner', 'POST', '/api/cc/targets', { name: 'Props', metric: 'active_properties', period: 'monthly', target_value: 4, start_date: '2026-12-01', deadline: '2026-12-31' });
ok('target saved with live starting value', () => { assert.equal(r.code, 201); assert.equal(db.prepare('SELECT start_value FROM cc_targets WHERE id=?').get(r.data.id).start_value, 2); });
r = await call('owner', 'GET', '/api/cc/attention');
ok('attention lists awaiting approval + rent', () => { assert.ok(r.data.some((a) => a.type === 'Outstanding approval')); assert.ok(r.data.some((a) => a.type === 'Upcoming payment')); assert.ok(r.data.every((a) => a.href.startsWith('#'))); });
r = await call('owner', 'GET', '/api/cc/briefing');
ok('briefing is rule-based', () => assert.match(r.data.briefing.engine, /rule-based/));
r = await call('owner', 'GET', '/api/cc/ask?q=' + encodeURIComponent('Can I afford to onboard another property?'));
ok('ask separates facts and recommendations', () => { assert.ok(r.data.facts.length); assert.ok(Array.isArray(r.data.recommendations)); });
// agent API
const aid = (await call('owner', 'POST', '/api/cc/agents', { name: 'Khalid', project_id: pid })).data.id;
const tok = (await call('owner', 'POST', '/api/cc/agents/' + aid + '/token')).data.token;
ok('token hash only', () => assert.equal(db.prepare('SELECT count(*) n FROM cc_agent_tokens WHERE sha256=?').get(tok).n, 0));
r = await CC.agentUpdate(req('POST', '/x', { activity: 'x' }, { authorization: 'Bearer ' + 'a'.repeat(43) }), db, readBody);
ok('bad agent token rejected', () => assert.equal(r.code, 401));
r = await CC.agentUpdate(req('POST', '/x', { activity: 'Built preview', test_status: 'passed' }, { authorization: 'Bearer ' + tok }), db, readBody);
ok('agent update accepted', () => assert.equal(r.code, 200));
r = await call('owner', 'GET', '/api/cc/board');
ok('agent active only after confirmed update', () => assert.match(r.data.agents[0].activity, /^Active/));
ok('audit history written', () => assert.ok(db.prepare("SELECT count(*) n FROM cc_activity WHERE user='clifford'").get().n >= 6));
r = await call('owner', 'GET', '/api/cc/timeline?project=' + pid);
ok('timeline filter by project', () => assert.ok(r.data.length && r.data.every((x) => x.project_id === pid)));

// standalone tasks, Waiting status, manual percentage
{
  let x = await call('owner', 'POST', '/api/cc/tasks', { title: 'Standalone', status: 'Waiting' });
  ok('standalone task created', () => assert.equal(x.code, 201));
  const tid = x.data.id;
  x = await call('owner', 'GET', '/api/cc/board');
  ok('board lists standalone task as Waiting', () => assert.equal(x.data.tasks.find((t) => t.id === tid).status, 'Waiting'));
  x = await call('owner', 'PATCH', '/api/cc/tasks/' + tid, { manual_pct: 40 });
  ok('task manual pct saved', () => assert.equal(db.prepare('SELECT manual_pct FROM cc_tasks WHERE id=?').get(tid).manual_pct, 40));
  x = await call('owner', 'PATCH', '/api/cc/projects/' + pid, { manual_pct: 55 });
  ok('project manual pct saved alone', () => { assert.equal(x.code, 200); assert.equal(db.prepare('SELECT manual_pct, name FROM cc_projects WHERE id=?').get(pid).manual_pct, 55); assert.equal(db.prepare('SELECT name FROM cc_projects WHERE id=?').get(pid).name, 'Onboard test'); });
  x = await call('owner', 'PATCH', '/api/cc/projects/' + pid, { manual_pct: 150 });
  ok('manual pct over 100 rejected', () => assert.equal(x.code, 400));
  x = await call('owner', 'PATCH', '/api/cc/projects/' + pid, { manual_pct: null });
  ok('manual pct cleared', () => assert.equal(db.prepare('SELECT manual_pct FROM cc_projects WHERE id=?').get(pid).manual_pct, null));
  x = await call('viewer', 'POST', '/api/cc/tasks', { title: 'nope' });
  ok('viewer cannot add tasks', () => assert.equal(x.code, 403));
  x = await call('owner', 'DELETE', '/api/cc/tasks/' + tid);
}
console.log('command centre tests ok (' + n + ' checks)');
