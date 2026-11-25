// v6.8.8.2 Gate D (D1, D3, D7, D8): the sleep pass's scheduler, journal, consolidation and undo, on a real memory store in
// a temporary folder. No model (a scripted typed decide), no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';
import { createSleepService, planConsolidation, mayRun, inSleepWindow, hostTextsOf, assertAllowed, FORBIDDEN_CHANGES, ALLOWED_CHANGES, QUIET_MS } from './sleep.mjs';

const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const at = (h, m = 0) => new Date(2026, 10, 25, h, m).getTime();
function world({ clock = at(2), turns = [], decide = null, live = false, critical = false, idleWork = true } = {}) {
  let t = clock;
  const now = () => t;
  const store = createMemoryStore({ dir: tmp('sleep-mem-'), now });
  const state = { live, critical, idleWork };
  const svc = createSleepService({ dir: tmp('sleep-dir-'), memory: () => store, turns: () => turns, decide, now, autoTick: false,
    conversationLive: () => state.live, critical: () => state.critical, idleWork: () => state.idleWork });
  return { store, svc, state, advance: (ms) => { t += ms; }, now };
}
const noticed = (store, text, extra = {}) => store.put({ text, kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['session:s1'], ...extra }, { by: 'noticer' }).memory;
const owner = (store, text, extra = {}) => store.put({ text, kind: 'fact', source: 'owner', ...extra }, { by: 'owner' }).memory;

test('mayRun: overnight or after 30 quiet minutes; never in a conversation; "warning" is not a reason to wait, "critical" is', () => {
  const base = { live: false, critical: false, idleWork: true, paused: false };
  assert.equal(mayRun({ ...base, now: at(2), lastConversationAt: at(1, 59) }).ok, true, 'overnight, even right after a conversation');
  assert.equal(mayRun({ ...base, now: at(14), lastConversationAt: at(14) - QUIET_MS + 1 }).why, 'not-yet');
  assert.equal(mayRun({ ...base, now: at(14), lastConversationAt: at(14) - QUIET_MS }).why, 'quiet');
  assert.equal(mayRun({ ...base, live: true, now: at(2) }).why, 'conversation');
  assert.equal(mayRun({ ...base, critical: true, now: at(2) }).why, 'memory-critical');
  assert.equal(mayRun({ ...base, paused: true, now: at(2) }).why, 'paused');
  assert.equal(mayRun({ ...base, idleWork: false, now: at(2) }).why, 'idle-work-off');
  assert.equal(inSleepWindow(at(1)), true); assert.equal(inSleepWindow(at(6)), false); assert.equal(inSleepWindow(at(0, 59)), false);
});

test('D7: the forbidden-change list is refused; only memory, note, pins and lessons may change', () => {
  for (const k of FORBIDDEN_CHANGES) assert.throws(() => assertAllowed(k), e => e.code === 'forbidden-change');
  for (const k of ALLOWED_CHANGES) assert.equal(assertAllowed(k), k);
  const w = world();
  assert.throws(() => w.svc.record({ kind: 'capability', memoryId: 'x' }), e => e.code === 'forbidden-change');
  assert.throws(() => w.svc.record({ kind: 'source-permission' }), e => e.code === 'forbidden-change');
});

test('planConsolidation: scripted, host text, grounding, duplicates, outdated and corrected, each memory in one step', () => {
  const m = (id, text, o = {}) => ({ id, text, kind: 'fact', source: 'tai-noticed', tier: 'noticed', createdAt: 100, reinforcedCount: 0, sourceRefs: ['session:s1'], category: 'about-you', subject: null, ...o });
  const memories = [
    m('scr', 'Ty mixes on the studio monitors at night.', { createdAt: 5000 }),
    m('host', 'Ty said: "Stretch your legs, you have been sitting an hour."'),
    m('inv', 'Ty might look at some new Genelec speakers.'),
    m('d1', 'Ty prefers Logic over Ableton for mixing.', { tier: 'known', reinforcedCount: 2 }),
    m('d2', 'Ty prefers Logic over Ableton for mixing work.'),
    m('o1', 'Ty is working on the album Harbour Lights.', { subject: 'album', category: 'project', createdAt: 10, source: 'tai-learned', tier: 'core' }),
    m('o2', 'Ty is now calling the album Night Ferry.', { subject: 'album', category: 'project', createdAt: 20, source: 'tai-learned', tier: 'core' }),
    m('bad', 'Ty drinks his coffee black.', { tier: 'known', source: 'owner', sourceRefs: [] }),
  ];
  const turns = [
    { turnId: 't1', sessionId: 's1', text: { prompt: 'I might look at some new speakers at some point.', response: '' } },
    { turnId: 't2', sessionId: 's1', text: { prompt: 'I mix on the studio monitors at night, and I prefer Logic over Ableton for mixing.', response: '' } },
    { turnId: 't3', sessionId: 's2', route: { host: { kind: 'reminder', whole: true } }, text: { prompt: '', response: 'Stretch your legs, you have been sitting an hour.' } },
    { turnId: 't4', sessionId: 's3', outcome: { ownerCorrection: true }, route: { contextManifest: { supplied: [{ id: 'bad', kind: 'memory' }] } }, text: { prompt: 'No, I take milk.', response: '' } },
  ];
  const steps = planConsolidation({ memories, turns, scriptedWindows: [{ id: 'w', startedAt: 4000, endedAt: 6000 }] });
  const by = Object.fromEntries(steps.map(s => [s.memoryId, s]));
  assert.equal(by.scr.kind, 'drop-scripted');
  assert.equal(by.host.kind, 'drop-host-text');
  assert.equal(by.inv.kind, 'reground', 'an invented name is not in his words');
  assert.equal(by.d2.kind, 'merge-duplicate'); assert.equal(by.d2.keptId, 'd1', 'the stronger one stays');
  assert.equal(by.o1.kind, 'supersede-outdated'); assert.equal(by.o1.keptId, 'o2', 'the later one on the same subject stays');
  assert.equal(by.bad.kind, 'demote-corrected'); assert.deepEqual(by.bad.turnIds, ['t4']);
  const ids = steps.flatMap(s => [s.memoryId, s.keptId, s.otherId].filter(Boolean));
  assert.equal(new Set(steps.map(s => s.memoryId)).size, steps.length);
  assert.ok(!steps.some(s => s.memoryId === 'd1' || s.memoryId === 'o2'), 'a kept memory is never also dropped'); assert.ok(ids.length);
  assert.deepEqual(hostTextsOf(turns), ['stretch your legs, you have been sitting an hour.']);
});

test('a pass applies consolidation, logs each change with its reason, and Undo puts the memory back exactly', async () => {
  const w = world();
  const keep = noticed(w.store, 'Ty prefers Logic over Ableton for mixing.');
  w.store.reinforce(keep.id, 'said-again', { by: 'noticer' }); w.store.reinforce(keep.id, 'said-again', { by: 'noticer' });   // now known, reinforced twice
  w.advance(1000);
  const dupe = owner(w.store, 'Ty prefers Logic to Ableton for mixing.', { source: 'imported' });
  const r = await w.svc.run();
  assert.equal(r.finished, true);
  const changes = w.svc.changeList();
  assert.equal(changes.length, 1); assert.equal(changes[0].memoryId, dupe.id); assert.equal(changes[0].keptId, keep.id);
  assert.match(changes[0].reason, /same as another memory/);
  assert.equal(w.store.get(dupe.id).deletedAt != null, true);
  const learned = w.store.learnedLog(10).find(e => e.memoryId === dupe.id && e.action === 'consolidated');
  assert.ok(learned && learned.before.includes('Logic'), 'the "TIA learned" log keeps what it said and why');
  assert.equal(w.svc.status().noteDue, true, 'the handover note is due a rewrite from the cleaned set');
  assert.equal(w.svc.unseen().length, 1);
  w.advance(1000);
  const u = w.svc.undo(changes[0].id);
  assert.equal(u.ok, true);
  const back = w.store.get(dupe.id);
  assert.equal(back.deletedAt, undefined); assert.equal(back.text, 'Ty prefers Logic to Ableton for mixing.'); assert.equal(back.source, 'imported');
  assert.ok(w.store.learnedLog(5).some(e => e.memoryId === dupe.id && e.action === 'restored'));
  assert.equal(w.svc.changeList()[0].undoneAt != null, true); assert.equal(w.svc.unseen().length, 0, 'an undone change is no longer waiting');
  assert.equal(w.svc.undo(changes[0].id).already, true);
});

test('Undo is refused when the memory changed since, so it never overwrites a newer edit', async () => {
  const turns = [{ turnId: 't', sessionId: 's', outcome: { reaskedWithin30s: true }, route: { contextManifest: { supplied: [{ id: 'later', kind: 'memory' }] } }, text: { prompt: 'what?' } }];
  const w2 = world({ turns });
  const k = owner(w2.store, 'Ty drinks his coffee black.', { source: 'imported' });
  turns[0].route.contextManifest.supplied[0].id = k.id;
  await w2.svc.run();
  const [c] = w2.svc.changeList();
  assert.equal(c.kind, 'memory-demote'); assert.equal(w2.store.get(k.id).tier, 'noticed');
  w2.advance(5000);
  w2.store.reinforce(k.id, 'said-again', { by: 'noticer' });   // Ty said it again after the pass
  assert.deepEqual(w2.svc.undo(c.id), { ok: false, code: 'changed-since' });
});

test('D1: an interruption mid-pass loses nothing; the pass resumes at the next step and finishes once', async () => {
  let calls = 0;
  const w = world({ clock: at(14), decide: async (_p, _i, _s, signal) => { calls++; if (calls === 1) { w.svc.conversationStarted(); if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' }); } return { values: { same_fact: false, contradicts: false } }; } });
  noticed(w.store, 'Ty is flying to Lisbon for a gig in March.', { category: 'date' });
  w.advance(10);
  noticed(w.store, 'Ty is flying to Porto for the gig in April instead.', { category: 'date' });   // AFM's band: a screen step
  w.advance(10);
  const dupeA = owner(w.store, 'Ty uses a Neumann microphone for vocals.', { source: 'imported' });
  w.advance(10);
  owner(w.store, 'Ty uses a Neumann microphone for his vocals.', { source: 'imported' });
  const first = await w.svc.run();
  assert.equal(first.yielded, 'conversation', 'a conversation start stops the pass at once');
  const st = w.svc.status();
  assert.equal(st.state, 'resumable'); assert.ok(st.open.done >= 1, 'the steps already done are kept');
  assert.equal(st.mayRunNow, false, 'in the day, not before a quiet stretch'); assert.equal(st.why, 'not-yet');
  w.advance(QUIET_MS);
  const second = await w.svc.run();
  assert.equal(second.finished, true); assert.equal(second.passId, first.passId, 'the same pass, resumed');
  assert.equal(w.svc.changeList().filter(c => c.memoryId === dupeA.id || c.keptId === dupeA.id).length, 1, 'the duplicate was merged once, not twice');
  const third = await w.svc.run();
  assert.equal(third.ran, false); assert.equal(third.why, 'ran-recently');
  assert.equal(calls, 2, 'the interrupted screen was asked again on resume, once');
});

test('D1: no run in a conversation or under critical pressure; Pause and Idle work off keep it stopped', async () => {
  const w = world({ live: true });
  owner(w.store, 'Ty uses a Neumann microphone for vocals.', { source: 'imported' });
  assert.equal((await w.svc.run()).why, 'conversation');
  w.state.live = false; w.state.critical = true;
  assert.equal((await w.svc.run()).why, 'memory-critical');
  w.state.critical = false; w.state.idleWork = false;
  assert.equal((await w.svc.run({ scheduled: false })).why, 'idle-work-off', 'even "Run sleep now" respects Idle work off');
  w.state.idleWork = true;
  const out = [];
  const post = async (path, body) => { const { EventEmitter } = await import('node:events'); const r = Object.assign(new EventEmitter(), { method: 'POST', headers: { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' } }); const done = w.svc.handle(new URL(`http://127.0.0.1${path}`), r, (code, b) => out.push({ code, b })); r.emit('data', Buffer.from(JSON.stringify(body))); r.emit('end'); await done; return out.at(-1); };
  assert.equal((await post('/tai/sleep/pause', { paused: true })).b.paused, true);
  assert.equal((await w.svc.run()).why, 'paused');
  w.advance(24 * 3_600_000);
  assert.equal((await w.svc.run()).why, 'paused', 'stays stopped until Ty turns it back on');
  await post('/tai/sleep/pause', { paused: false });
  assert.equal((await w.svc.run()).finished, true);
});

test('screen-pair: AFM judges the same fact (merged) and a contradiction (the newer stays; never over a core memory)', async () => {
  const judged = [];
  const w = world({ decide: async (prompt) => { judged.push(prompt); return { values: prompt.includes('Lisbon') ? { same_fact: false, contradicts: true } : { same_fact: false, contradicts: false } }; } });
  const older = noticed(w.store, 'Ty is flying to Lisbon for a gig in March.', { category: 'date' });
  w.advance(1000);
  const newer = noticed(w.store, 'Ty is flying to Porto for the gig in April instead.', { category: 'date' });
  await w.svc.run();
  assert.equal(judged.length, 1, 'one typed judgement for the one pair in the band');
  const c = w.svc.changeList().find(x => x.step === 'screen-pair');
  assert.ok(c); assert.equal(c.memoryId, older.id); assert.equal(c.keptId, newer.id); assert.match(c.reason, /Contradicted/);
  // A core memory is never retired for a noticed one that contradicts it.
  const v = world({ decide: async () => ({ values: { same_fact: false, contradicts: true } }) });
  const core = owner(v.store, 'Ty is flying to Lisbon for a gig in March.', { category: 'date' });
  v.advance(1000);
  noticed(v.store, 'Ty is flying to Porto for the gig in April instead.', { category: 'date' });
  await v.svc.run();
  assert.equal(v.store.get(core.id).deletedAt, undefined); assert.equal(v.svc.changeList().length, 0);
});
