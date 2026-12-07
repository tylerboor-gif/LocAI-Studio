// v6.8.8.6 session 5A (Gate F1) — the errand record the launcher keeps: replaced by id, stale writers refused, closed stays
// closed, bounded, on disk with mode 0600, and served by the standing routes. Real store and real service on a temp dir; a
// fake clock; made-up errands. No Mac, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createErrandStore, sanitizeErrand, ERRANDS_MAX, CLOSED_KEEP_MS, ERRANDS_SCHEMA } from './errands.mjs';
import { createStandingService } from './service.mjs';

const T0 = 1_700_000_000_000;
const tmp = () => mkdtempSync(join(tmpdir(), 'locai-errands-'));
const rec = (o = {}) => ({ id: 'errand-aaaa0001', goal: 'Find my Chicago trip', kind: 'trip', place: 'Chicago', state: 'asking',
  fields: { destination: { value: 'Chicago', from: 'ty', confirmed: true, at: T0 }, leaves: { value: '2026-12-11', day: '2026-12-11', from: 'calendar', evidenceId: 'calendar:ev1', confirmed: false, at: T0 } },
  missing: ['returns'], evidence: [{ id: 'calendar:ev1', source: 'calendar', title: 'Chicago trip', when: 'Fri', detail: 'O Hare', at: T0 }],
  tried: [{ at: T0, what: 'Calendar', source: 'calendar', outcome: 'found', detail: '1 event' }], revisions: [], createdAt: T0, updatedAt: T0, rev: 0, sessionId: 's1', ...o });

test('sanitizeErrand keeps a well-formed record and refuses one without an id or a goal', () => {
  const ok = sanitizeErrand(rec());
  assert.equal(ok.id, 'errand-aaaa0001'); assert.equal(ok.fields.leaves.day, '2026-12-11'); assert.equal(ok.fields.leaves.from, 'calendar');
  assert.equal(sanitizeErrand(rec({ id: 'bogus' })), null, 'an id must look like errand-…');
  assert.equal(sanitizeErrand(rec({ goal: '   ' })), null, 'a goal is required');
  assert.equal(sanitizeErrand(null), null); assert.equal(sanitizeErrand([]), null);
  const odd = sanitizeErrand(rec({ kind: 'x', state: 'weird', missing: ['returns', 'nope', 'returns'], fields: { leaves: { value: '', from: 'calendar' }, returns: { value: 'v', day: 'not-a-day', from: 'martian' } } }));
  assert.equal(odd.kind, 'other', 'an unknown kind is other'); assert.equal(odd.state, 'finding', 'an unknown state is finding');
  assert.deepEqual(odd.missing, ['returns'], 'unknown and repeated missing fields are dropped');
  assert.equal(odd.fields.leaves, undefined, 'a field without a value is dropped');
  assert.equal(odd.fields.returns.day, undefined, 'a bad day is dropped'); assert.equal(odd.fields.returns.from, 'ty', 'an unknown source reads as Ty');
  assert.equal(odd.fields.returns.confirmed, false, 'confirmed is only ever true when it was true');
});

test('save replaces by id: one record, rev counts up, createdAt stays', () => {
  let t = T0; const s = createErrandStore({ dir: tmp(), now: () => t });
  const a = s.save({ errand: rec() });
  assert.equal(a.ok, true); assert.equal(a.errand.rev, 1);
  t = T0 + 5000;
  const b = s.save({ errand: rec({ goal: 'Find my Chicago trip (changed)', createdAt: 99 }) });
  assert.equal(b.errand.rev, 2); assert.equal(b.errand.createdAt, T0, 'createdAt is the first save\'s');
  assert.equal(b.errand.updatedAt, T0 + 5000);
  assert.equal(s.list().length, 1, 'OLD risk: a correction written as a new record would make two errands; the same id is one');
  assert.equal(s.save({ errand: { id: 'x' } }).code, 422);
});

test('baseRev: the stale writer gets 409 and the stored record; the current one is saved', () => {
  const s = createErrandStore({ dir: tmp(), now: () => T0 });
  s.save({ errand: rec() });                       // rev 1
  s.save({ errand: rec({ goal: 'Second writer' }), baseRev: 1 });   // rev 2
  const stale = s.save({ errand: rec({ goal: 'Stale writer' }), baseRev: 1 });
  assert.equal(stale.ok, false); assert.equal(stale.code, 409);
  assert.equal(stale.errand.goal, 'Second writer', 'the stored record is handed back');
  assert.equal(s.get('errand-aaaa0001').rev, 2, 'nothing was written');
  assert.equal(s.save({ errand: rec({ goal: 'Third' }), baseRev: 2 }).ok, true);
  assert.equal(s.save({ errand: rec({ id: 'errand-bbbb0002' }), baseRev: 7 }).ok, true, 'a new id has nothing to be stale against');
});

test('a closed errand never reopens; closing twice keeps the first close; unknown id is 404', () => {
  let t = T0; const s = createErrandStore({ dir: tmp(), now: () => t });
  s.save({ errand: rec() });
  assert.equal(s.close('errand-nope0000').code, 404);
  const c = s.close('errand-aaaa0001', 'cancelled', 'ty');
  assert.equal(c.errand.state, 'closed'); assert.equal(c.errand.outcome, 'cancelled'); assert.equal(c.errand.closedBy, 'ty'); assert.equal(c.errand.closedAt, T0);
  t = T0 + 1000;
  const again = s.close('errand-aaaa0001', 'done', 'tia');
  assert.equal(again.errand.outcome, 'cancelled', 'the first close is kept'); assert.equal(again.errand.closedBy, 'ty');
  const reopen = s.save({ errand: rec({ state: 'ready' }) });
  assert.equal(reopen.ok, false); assert.equal(reopen.code, 409, 'Ty\'s close wins over a late writer');
  assert.equal(s.get('errand-aaaa0001').state, 'closed');
  assert.equal(s.save({ errand: { ...c.errand } }).ok, true, 'a closed record may be saved as closed');
});

test('the record survives a restart: a new store on the same dir reads it, file mode 0600', () => {
  const dir = tmp(); const a = createErrandStore({ dir, now: () => T0 });
  a.save({ errand: rec() }); a.save({ errand: rec({ id: 'errand-bbbb0002', goal: 'Other' }) }); a.close('errand-bbbb0002');
  const b = createErrandStore({ dir, now: () => T0 });
  assert.equal(b.list().length, 2, 'both records were read from disk');
  const back = b.get('errand-aaaa0001');
  assert.equal(back.fields.leaves.value, '2026-12-11'); assert.equal(back.evidence[0].id, 'calendar:ev1'); assert.equal(back.tried[0].outcome, 'found');
  assert.equal(b.get('errand-bbbb0002').state, 'closed');
  assert.equal(statSync(join(dir, 'errands.json')).mode & 0o777, 0o600, 'the file is private to this Mac user');
  assert.equal(JSON.parse(readFileSync(join(dir, 'errands.json'), 'utf8')).schema, ERRANDS_SCHEMA);
});

test('a damaged or foreign file reads as no errands, not a crash', () => {
  const dir = tmp(); writeFileSync(join(dir, 'errands.json'), '{not json');
  assert.deepEqual(createErrandStore({ dir, now: () => T0 }).list(), []);
  writeFileSync(join(dir, 'errands.json'), JSON.stringify({ schema: 'other/1', errands: [rec()] }));
  assert.deepEqual(createErrandStore({ dir, now: () => T0 }).list(), [], 'a different schema is not read');
});

test('bounds: closed errands older than CLOSED_KEEP_MS go; over ERRANDS_MAX, closed ones go before open ones', () => {
  let t = T0; const s = createErrandStore({ dir: tmp(), now: () => t });
  s.save({ errand: rec({ id: 'errand-old00001' }) }); s.close('errand-old00001');
  t = T0 + CLOSED_KEEP_MS - 1; s.save({ errand: rec({ id: 'errand-new00001' }) });
  assert.ok(s.get('errand-old00001'), 'just inside the keep window it is still there');
  t = T0 + CLOSED_KEEP_MS; s.save({ errand: rec({ id: 'errand-new00002' }) });
  assert.equal(s.get('errand-old00001'), null, 'at the window it is dropped');
  const big = createErrandStore({ dir: tmp(), now: () => T0 });
  for (let i = 0; i < 10; i++) { const id = `errand-clsd${String(i).padStart(4, '0')}`; big.save({ errand: rec({ id }) }); big.close(id); }
  for (let i = 0; i < ERRANDS_MAX; i++) big.save({ errand: rec({ id: `errand-open${String(i).padStart(4, '0')}` }) });
  assert.equal(big.list().length, ERRANDS_MAX, 'never more than ERRANDS_MAX');
  assert.ok(big.list().every((e) => e.state !== 'closed'), 'with ERRANDS_MAX open errands every closed one was dropped first');
});

test('the service routes: list, get, save, stale 409, close, restart, and the guard', async () => {
  const dir = tmp();
  const mk = () => createStandingService({ prefsDir: dir, platform: 'linux', now: () => T0, guardRequest: (req) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' }), readBoundedJson: async (req, limit) => { mk.limits.push(limit); return { body: req.body }; } });
  mk.limits = [];
  const svc = mk();
  const call = async (method, path, body, s = svc) => { let out; await s.handle(new URL(`http://x/tai/standing/${path}`), { method, headers: { 'x-locai-client': 'locai-app' }, body }, (code, b) => { out = { code, body: b }; }); return out; };
  let guarded; await svc.handle(new URL('http://x/tai/standing/errands'), { method: 'GET', headers: {} }, (code) => { guarded = code; });
  assert.equal(guarded, 403, 'guarded like the other routes');
  assert.deepEqual((await call('GET', 'errands')).body, { errands: [] });
  const saved = await call('POST', 'errand', { errand: rec() });
  assert.equal(saved.code, 200); assert.equal(saved.body.errand.rev, 1);
  assert.equal(mk.limits.at(-1), 32768, 'an errand POST reads up to 32768 bytes');
  assert.equal((await call('POST', 'errand', { errand: { id: 'x' } })).code, 422, 'not an errand: 422');
  assert.equal((await call('GET', 'errand?id=errand-aaaa0001')).body.errand.goal, 'Find my Chicago trip');
  assert.equal((await call('GET', 'errand?id=errand-none')).body.errand, null);
  assert.equal((await call('POST', 'errand', { errand: rec({ goal: 'Edited' }), baseRev: 1 })).body.errand.rev, 2);
  const stale = await call('POST', 'errand', { errand: rec({ goal: 'Stale' }), baseRev: 1 });
  assert.equal(stale.code, 409); assert.equal(stale.body.errand.goal, 'Edited', 'the 409 carries the stored record');
  assert.equal((await call('GET', 'errands')).body.errands.length, 1, 'one record after a correction');
  // a second service on the same dir (a restart) still has it
  const svc2 = mk();
  assert.equal((await call('GET', 'errands', undefined, svc2)).body.errands[0].goal, 'Edited', 'it survives a restart');
  assert.equal((await call('POST', 'errand/close', { id: 'errand-none' })).code, 404);
  const closed = await call('POST', 'errand/close', { id: 'errand-aaaa0001', outcome: 'cancelled', by: 'ty' });
  assert.equal(closed.code, 200); assert.equal(closed.body.errand.state, 'closed');
  assert.equal((await call('POST', 'errand', { errand: rec({ state: 'ready' }) })).code, 409, 'a closed errand never reopens through the route either');
  assert.equal(svc.errands.get('errand-aaaa0001').state, 'closed');
});

test('v6.8.8.6 session 6 (Gate H): the booking part keeps the site (practice or parkrdu), the lot and the HH:MM times, the plate as before, and drops anything else', () => {
  const b = (o) => sanitizeErrand(rec({ booking: o })).booking;
  assert.deepEqual(b({ wanted: true, vehicle: 'DEMO-123', site: 'parkrdu', lot: 'Central', inTime: '06:00', outTime: '21:30' }), { wanted: true, vehicle: 'DEMO-123', site: 'parkrdu', lot: 'Central', inTime: '06:00', outTime: '21:30' });
  assert.deepEqual(b({ wanted: true, site: 'practice' }), { wanted: true, site: 'practice' }, 'no plate asked up front: a booking is wanted without one');
  assert.deepEqual(b({ wanted: true, site: 'example.com', lot: '<b>x</b>', inTime: '6:00 am', outTime: 'noon' }), { wanted: true }, 'an unknown site, a lot with markup and a time that is not HH:MM are dropped');
  assert.deepEqual(b({ wanted: true, inTime: '25:61x', outTime: '24:00' }), { wanted: true }, 'a time is kept only when the whole value is a real HH:MM clock time, never a cut-off string');
  assert.deepEqual(b({ wanted: true, inTime: '00:00', outTime: '23:59' }), { wanted: true, inTime: '00:00', outTime: '23:59' }, 'the ends of the day are kept');
  assert.deepEqual(b({ wanted: true, inTime: '21:30', outTime: '09:05' }), { wanted: true, inTime: '21:30', outTime: '09:05' });
  assert.equal(sanitizeErrand(rec()).booking, undefined, 'no booking part, none kept');
});
