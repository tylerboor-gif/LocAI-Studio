// v6.8.8.2 Gate D (D1, D3, D7, D8): the sleep pass's scheduler, journal, consolidation and undo, on a real memory store in
// a temporary folder. No model (a scripted typed decide), no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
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
    m('quiet', 'Ty owns a red bicycle for weekend rides.', { tier: 'known', source: 'owner', sourceRefs: [] }),   // v6.8.8.6 D1: supplied to the corrected turn, never used by its reply
  ];
  const turns = [
    { turnId: 't1', sessionId: 's1', text: { prompt: 'I might look at some new speakers at some point.', response: '' } },
    { turnId: 't2', sessionId: 's1', text: { prompt: 'I mix on the studio monitors at night, and I prefer Logic over Ableton for mixing.', response: '' } },
    { turnId: 't3', sessionId: 's2', route: { host: { kind: 'reminder', whole: true } }, text: { prompt: '', response: 'Stretch your legs, you have been sitting an hour.' } },
    { turnId: 't4', sessionId: 's3', outcome: { ownerCorrection: true }, route: { contextManifest: { supplied: [{ id: 'bad', kind: 'memory' }, { id: 'quiet', kind: 'memory' }] } }, text: { prompt: 'No, I take milk.', response: 'You take your coffee black, so no milk in it.' } },
  ];
  const steps = planConsolidation({ memories, turns, scriptedWindows: [{ id: 'w', startedAt: 4000, endedAt: 6000 }] });
  const by = Object.fromEntries(steps.map(s => [s.memoryId, s]));
  assert.equal(by.scr.kind, 'drop-scripted');
  assert.equal(by.host.kind, 'drop-host-text');
  assert.equal(by.inv.kind, 'reground', 'an invented name is not in his words');
  assert.equal(by.d2.kind, 'merge-duplicate'); assert.equal(by.d2.keptId, 'd1', 'the stronger one stays');
  assert.equal(by.o1.kind, 'supersede-outdated'); assert.equal(by.o1.keptId, 'o2', 'the later one on the same subject stays');
  assert.equal(by.bad.kind, 'demote-corrected'); assert.deepEqual(by.bad.turnIds, ['t4']);
  assert.equal(by.quiet, undefined, 'v6.8.8.6 D1: a memory the corrected turn was given but the reply did not use is not blamed');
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
  const turns = [{ turnId: 't', sessionId: 's', outcome: { reaskedWithin30s: true }, route: { contextManifest: { supplied: [{ id: 'later', kind: 'memory' }] } }, text: { prompt: 'what?', response: 'You drink your coffee black.' } }];   // v6.8.8.6 D1: only a memory the reply used is blamed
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
  const seen = [];   // v6.8.8.11 s2 (Gate A): what status() says about the run while it runs
  const w = world({ clock: at(14), decide: async (_p, _i, _s, signal) => { calls++; await null; w.advance(5); seen.push(w.svc.status()); if (calls === 1) { w.svc.conversationStarted(); if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' }); } return { values: { same_fact: false, contradicts: false } }; } });
  noticed(w.store, 'Ty is flying to Lisbon for a gig in March.', { category: 'date' });
  w.advance(10);
  noticed(w.store, 'Ty is flying to Porto for the gig in April instead.', { category: 'date' });   // AFM's band: a screen step
  w.advance(10);
  const dupeA = owner(w.store, 'Ty uses a Neumann microphone for vocals.', { source: 'imported' });
  w.advance(10);
  owner(w.store, 'Ty uses a Neumann microphone for his vocals.', { source: 'imported' });
  assert.equal(w.svc.status().runningSince, null, 'not running: no start');
  const firstStart = w.now();
  const first = await w.svc.run();
  assert.equal(seen[0].state, 'running'); assert.equal(seen[0].runningSince, firstStart, 'while it runs: when this run began');
  assert.equal(w.svc.status().runningSince, null, 'null once it stopped');
  assert.equal(first.yielded, 'conversation', 'a conversation start stops the pass at once');
  const st = w.svc.status();
  assert.equal(st.state, 'resumable'); assert.ok(st.open.done >= 1, 'the steps already done are kept');
  assert.equal(st.mayRunNow, false, 'in the day, not before a quiet stretch'); assert.equal(st.why, 'not-yet');
  w.advance(QUIET_MS);
  const secondStart = w.now();
  const second = await w.svc.run();
  assert.equal(seen.at(-1).runningSince, secondStart, 'a resumed pass says when this run began, not when the plan was made');
  assert.equal(w.svc.status().runningSince, null);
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


// ───────── v6.8.8.2 Gate S (S3): the two brains, on a real memory store ─────────
function worldP({ clock = at(2), turns = [], decide = null, pcc = null } = {}) {
  let t = clock;
  const now = () => t, dir = tmp('sleep-dir-');
  const store = createMemoryStore({ dir: tmp('sleep-mem-'), now });
  const state = { live: false };
  const svc = createSleepService({ dir, memory: () => store, turns: () => turns, decide, now, autoTick: false, pcc, conversationLive: () => state.live, critical: () => false, idleWork: () => true });
  return { store, svc, dir, state, advance: (ms) => { t += ms; }, now };
}
const rowsOf = (w) => readFileSync(join(w.dir, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const SAME = async () => ({ values: { same_fact: true, contradicts: false } });
const pccWith = (reply, { ready = true, appleState = 'below-limit', plan = { allowed: true, why: null, line: 'test plan' } } = {}) => {
  const calls = [];
  return { calls, ready: () => ready, quota: async () => ({ appleState }), plan: async () => plan, chat: async ({ messages }) => { calls.push(messages); return { text: typeof reply === 'function' ? reply(messages) : reply, receipt: { ok: true, totalMs: 3 } }; } };
};
const LOGIC_A = 'Ty prefers Logic over Ableton for mixing.', LOGIC_B = 'Ty prefers Logic to Ableton for mixing.';
function dupes(w) {
  const keep = noticed(w.store, LOGIC_A);
  w.store.reinforce(keep.id, 'said-again', { by: 'noticer' }); w.store.reinforce(keep.id, 'said-again', { by: 'noticer' });
  w.advance(1000);
  const drop = owner(w.store, LOGIC_B, { source: 'imported' });
  return { keep, drop };
}
const MERGED = 'Ty prefers Logic over Ableton for his mixing.';

test('S3: the private cloud merges two duplicates into one better sentence, Apple on device judges it, and Undo puts the old words back', async () => {
  const pcc = pccWith((m) => (m[1].content.includes('handover note') ? '{"about": []}' : JSON.stringify({ merged: MERGED })));
  const w = worldP({ decide: SAME, pcc });
  const { keep, drop } = dupes(w);
  await w.svc.run();
  assert.equal(w.store.get(keep.id).text, MERGED);
  assert.ok(w.store.get(drop.id).deletedAt);
  const cs = w.svc.changeList();
  const rw = cs.find((c) => c.kind === 'memory-rewrite'), rt = cs.find((c) => c.kind === 'memory-retire');
  assert.ok(rw && rt); assert.deepEqual(rw.brains, { proposed: 'pcc', judged: 'afm' }); assert.equal(rw.memoryId, keep.id);
  const dream = rowsOf(w).find((r) => r.type === 'dream' && r.what === 'merge'); assert.equal(dream.verdict, 'kept');
  assert.equal(rowsOf(w).find((r) => r.type === 'finished').brains, 'on-device + private cloud');
  w.advance(1000);
  assert.equal(w.svc.undo(rw.id).ok, true);
  assert.equal(w.store.get(keep.id).text, LOGIC_A, 'Undo of a memory-rewrite restores the old text');
  assert.equal(w.svc.undo(rt.id).ok, true); assert.equal(w.store.get(drop.id).text, LOGIC_B);
});

test('S3: a merge with an invented name or number is rejected: the memory text stays, the duplicate retires plainly, the rejection is journalled', async () => {
  for (const bad of ['Ty prefers Logic over Ableton for mixing with Genelec monitors.', 'Ty prefers Logic over Ableton for mixing since 2019.']) {
    const w = worldP({ decide: SAME, pcc: pccWith((m) => (m[1].content.includes('handover note') ? '{"about": []}' : JSON.stringify({ merged: bad }))) });
    const { keep, drop } = dupes(w);
    await w.svc.run();
    assert.equal(w.store.get(keep.id).text, LOGIC_A, 'the stronger memory\'s own words');
    assert.ok(w.store.get(drop.id).deletedAt);
    const cs = w.svc.changeList();
    assert.equal(cs.some((c) => c.kind === 'memory-rewrite'), false);
    assert.deepEqual(cs.find((c) => c.kind === 'memory-retire').brains, { proposed: 'rules', judged: 'rules' });
    const d = rowsOf(w).find((r) => r.type === 'dream' && r.what === 'merge');
    assert.equal(d.verdict, 'rejected'); assert.equal(d.why, 'invented-specifics');
  }
});

test('S3: a merge Apple on device does not agree is the same fact as each original is not written', async () => {
  const w = worldP({ decide: async () => ({ values: { same_fact: false, contradicts: false } }), pcc: pccWith((m) => (m[1].content.includes('handover note') ? '{"about": []}' : JSON.stringify({ merged: MERGED }))) });
  const { keep } = dupes(w);
  await w.svc.run();
  assert.equal(w.store.get(keep.id).text, LOGIC_A);
  assert.equal(rowsOf(w).find((r) => r.type === 'dream' && r.what === 'merge').why, 'afm-disagrees');
});

test('S3: PCC unavailable: duplicates merge as before, the stronger memory keeps its own words, nothing calls the cloud', async () => {
  for (const pcc of [null, pccWith('{}', { ready: false }), pccWith('{}', { plan: { allowed: false, why: 'limited', line: 'at its limit' } })]) {
    const w = worldP({ decide: SAME, pcc });
    const { keep, drop } = dupes(w);
    await w.svc.run();
    assert.equal(w.store.get(keep.id).text, LOGIC_A); assert.ok(w.store.get(drop.id).deletedAt);
    assert.equal(rowsOf(w).filter((r) => r.type === 'pcc').length, 0);
    const b = rowsOf(w).find((r) => r.type === 'brains'); assert.equal(b.privateCloud, false); assert.match(b.line, /on-device only/);
    assert.equal(rowsOf(w).find((r) => r.type === 'finished').brains, 'on-device only');
    if (pcc) assert.equal(pcc.calls.length, 0, 'chat never called');
  }
});

test('S3: Apple unsure about a pair and the private cloud disagrees: no change, a dream row says disagree; when it agrees the pair is retired', async () => {
  const unsure = async () => ({ values: { same_fact: true, contradicts: true } });
  const w = worldP({ decide: unsure, pcc: pccWith('{"same_fact": false, "contradicts": false}') });
  const older = noticed(w.store, 'Ty is flying to Lisbon for a gig in March.', { category: 'date' });
  w.advance(1000);
  noticed(w.store, 'Ty is flying to Porto for the gig in April instead.', { category: 'date' });
  await w.svc.run();
  assert.equal(w.svc.changeList().length, 0); assert.equal(w.store.get(older.id).deletedAt, undefined);
  const d = rowsOf(w).find((r) => r.type === 'dream' && r.what === 'pair');
  assert.equal(d.verdict, 'disagree'); assert.equal(d.afm, 'unsure'); assert.equal(d.pcc, 'neither');
  assert.equal(rowsOf(w).filter((r) => r.type === 'pcc').length, 1);
  const y = worldP({ decide: unsure, pcc: pccWith('{"same_fact": false, "contradicts": true}') });
  const o2 = noticed(y.store, 'Ty is flying to Lisbon for a gig in March.', { category: 'date' });
  y.advance(1000);
  noticed(y.store, 'Ty is flying to Porto for the gig in April instead.', { category: 'date' });
  await y.svc.run();
  assert.equal(rowsOf(y).find((r) => r.type === 'dream' && r.what === 'pair').verdict, 'agree');
  assert.ok(y.store.get(o2.id).deletedAt, 'both brains say they contradict: the newer stays'); assert.deepEqual(y.svc.changeList().find((c) => c.step === 'screen-pair').brains, { proposed: 'pcc', judged: 'afm' });
  // without a second opinion (PCC down) an unsure pair changes nothing either
  const z = worldP({ decide: unsure, pcc: null });
  noticed(z.store, 'Ty is flying to Lisbon for a gig in March.', { category: 'date' }); z.advance(1000);
  noticed(z.store, 'Ty is flying to Porto for the gig in April instead.', { category: 'date' });
  await z.svc.run();
  assert.equal(z.svc.changeList().length, 0); assert.equal(rowsOf(z).find((r) => r.type === 'dream').verdict, 'no-second-opinion');
});

const ABOUT = JSON.stringify({ about: ['Ty prefers Logic over Ableton for mixing.', 'Ty mixes on the studio monitors at night.', 'Ty is working on the album Harbour Lights.', 'Ty owns 4 Genelec speakers.'] });
test('S3: the note is rewritten by the private cloud (invented lines dropped) only when the pass changed memory; Undo restores the previous note unless rewritten since', async () => {
  const pcc = pccWith((m) => (m[1].content.includes('handover note') ? ABOUT : JSON.stringify({ merged: MERGED })));
  const w = worldP({ decide: SAME, pcc });
  dupes(w);
  owner(w.store, 'Ty mixes on the studio monitors at night.', { source: 'imported', category: 'work' });
  owner(w.store, 'Ty is working on the album Harbour Lights.', { source: 'imported', category: 'project' });
  const before = { schema: 'locai-tai-handover/1', writtenAt: w.now() - 5000, by: 'template', sections: { about: [{ text: 'An old line.' }], inProgress: [], lately: [] } };
  w.store.handoverPut(before);
  await w.svc.run();
  const note = w.store.handoverGet();
  assert.equal(note.by, 'private-cloud'); assert.equal(note.sections.about.length, 3, 'the line with an invented number and name is dropped');
  assert.ok(!note.sections.about.some((l) => /Genelec/.test(l.text)));
  const nd = rowsOf(w).find((r) => r.type === 'dream' && r.what === 'note'); assert.equal(nd.verdict, 'kept'); assert.equal(nd.dropped, 1);
  const c = w.svc.changeList().find((x) => x.kind === 'note-rewrite');
  assert.ok(c); assert.deepEqual(c.brains, { proposed: 'pcc', judged: 'rules' }); assert.equal(w.svc.status().noteDue, false);
  assert.equal(w.svc.undo(c.id).ok, true);
  assert.equal(w.store.handoverGet().sections.about[0].text, 'An old line.', 'the previous note');
  // rewritten since: refused
  const w2 = worldP({ decide: SAME, pcc });
  dupes(w2); owner(w2.store, 'Ty mixes on the studio monitors at night.', { source: 'imported', category: 'work' }); owner(w2.store, 'Ty is working on the album Harbour Lights.', { source: 'imported', category: 'project' });
  await w2.svc.run();
  const c2 = w2.svc.changeList().find((x) => x.kind === 'note-rewrite');
  w2.advance(60_000);
  w2.store.handoverPut({ schema: 'locai-tai-handover/1', writtenAt: w2.now(), by: 'owner-edit', sections: { about: [{ text: 'Ty edited this.' }], inProgress: [], lately: [] } });
  assert.deepEqual(w2.svc.undo(c2.id), { ok: false, code: 'changed-since' });
  assert.equal(w2.store.handoverGet().sections.about[0].text, 'Ty edited this.');
});

test('S3: the note step does nothing when the pass changed no memory; with fewer than 3 grounded lines the page writer takes it (noteDue)', async () => {
  const pcc = pccWith(ABOUT);
  const quiet = worldP({ decide: SAME, pcc });
  owner(quiet.store, 'Ty uses a Neumann microphone for vocals.', { source: 'imported' });
  await quiet.svc.run();
  assert.equal(pcc.calls.length, 0); assert.equal(quiet.store.handoverGet(), null);
  const few = worldP({ decide: SAME, pcc: pccWith((m) => (m[1].content.includes('handover note') ? '{"about": ["Ty prefers Logic over Ableton for mixing."]}' : JSON.stringify({ merged: MERGED }))) });
  dupes(few);
  await few.svc.run();
  assert.equal(few.store.handoverGet(), null); assert.equal(few.svc.status().noteDue, true);
  assert.equal(rowsOf(few).find((r) => r.type === 'dream' && r.what === 'note').verdict, 'page-writer');
});

test('D1/S3: an interruption during a private-cloud step: finished steps are not repeated, the aborted one is redone on resume', async () => {
  let n = 0, w = null;
  const pcc = { ready: () => true, quota: async () => ({ appleState: 'below-limit' }), plan: async () => ({ allowed: true, why: null, line: 'test plan' }), calls: 0,
    chat: async ({ messages, signal }) => { pcc.calls++; if (messages[1].content.includes('handover note')) return { text: '{"about": []}', receipt: { ok: true } };
      if (++n === 1) { w.svc.conversationStarted(); if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' }); }
      return { text: JSON.stringify({ merged: MERGED }), receipt: { ok: true } }; } };
  w = worldP({ clock: at(14), decide: SAME, pcc });
  // a step that finishes first (re-grounding: the noticed memory is not in his words) and a merge that calls the cloud
  const turns = [{ turnId: 't', sessionId: 's1', text: { prompt: 'I prefer Logic over Ableton for mixing.', response: '' } }];
  w.svc = createSleepService({ dir: w.dir, memory: () => w.store, turns: () => turns, decide: SAME, now: w.now, autoTick: false, pcc, conversationLive: () => w.state.live, critical: () => false, idleWork: () => true });
  const inv = noticed(w.store, 'Ty might look at some new Genelec speakers.');
  const { keep, drop } = dupes(w);
  const first = await w.svc.run();
  assert.equal(first.yielded, 'conversation');
  const midDone = rowsOf(w).filter((r) => r.type === 'done').map((r) => r.stepId);
  assert.ok(midDone.some((s) => s.startsWith('reground')), 'the finished step is kept'); assert.ok(!midDone.some((s) => s.startsWith('merge-duplicate')), 'the aborted one is not marked done');
  w.advance(QUIET_MS);
  const second = await w.svc.run();
  assert.equal(second.finished, true); assert.equal(second.passId, first.passId);
  assert.equal(w.svc.changeList().filter((c) => c.memoryId === inv.id).length, 1, 'the finished step was not repeated');
  assert.equal(w.svc.changeList().filter((c) => c.kind === 'memory-rewrite').length, 1);
  assert.equal(w.store.get(keep.id).text, MERGED); assert.ok(w.store.get(drop.id).deletedAt);
  assert.equal(rowsOf(w).filter((r) => r.type === 'done' && r.stepId.startsWith('merge-duplicate')).length, 1);
  assert.equal(rowsOf(w).filter((r) => r.type === 'finished').length, 1);
});

test('S3: the cap of 15 private-cloud calls per night holds across passes (counted from the journal)', async () => {
  const pcc = pccWith(() => '{"merged": "' + MERGED + '"}');
  const w = worldP({ decide: SAME, pcc });
  const { appendFileSync } = await import('node:fs');
  appendFileSync(join(w.dir, 'journal.jsonl'), Array.from({ length: 15 }, () => JSON.stringify({ type: 'pcc', passId: 'x', at: w.now() - 1000, what: 'merge', ok: true })).join('\n') + '\n');
  const { keep } = dupes(w);
  await w.svc.run();
  assert.equal(pcc.calls.length, 0); assert.equal(w.store.get(keep.id).text, LOGIC_A);
  assert.equal(rowsOf(w).find((r) => r.type === 'brains').why, 'nightly-cap');
});

test('S3: a memory-rewrite undone is refused when the memory changed since (never overwrites a newer edit)', async () => {
  const w = worldP({ decide: SAME, pcc: pccWith((m) => (m[1].content.includes('handover note') ? '{"about": []}' : JSON.stringify({ merged: MERGED }))) });
  const { keep } = dupes(w);
  await w.svc.run();
  const rw = w.svc.changeList().find((c) => c.kind === 'memory-rewrite');
  w.advance(10_000);
  w.store.update(keep.id, { text: 'Ty prefers Logic and Ableton, edited.' }, { by: 'owner' });   // Ty edited it after the pass
  assert.deepEqual(w.svc.undo(rw.id), { ok: false, code: 'changed-since' });
  assert.equal(w.store.get(keep.id).text, 'Ty prefers Logic and Ableton, edited.');
});
