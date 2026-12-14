// v6.8.8.7 session 2, Gate J: the replay judge's new checks (noHostAction, fromMemory, any-sentence host narration), the
// 30-turn script, and the baseline step. Made-up records only; a stubbed launcher; no clock beyond the fixed constants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { saysHostNarration, opensWithHostNarration, hostActed, judgeTurn, judgeReplay, MISS_WORDS, REPLAY_SUITE } from './probes/replay-lib.mjs';
import { runBefore, runBaseline, BASELINE_BEFORE } from './probes/replay.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const T0 = BASELINE_BEFORE - 10_000_000;
const rec = (text, o = {}) => ({ at: T0 + 10, text: { prompt: text, response: o.response ?? 'Sure thing.' }, route: o.route ?? {}, stages: { firstAudioOut: 1 }, ...(o.rest ?? {}) });
const turn = (act, expect) => ({ id: 'x1', conversation: 'a', act, text: 'A made-up sentence about plums.', expect });
const R = (o) => rec('A made-up sentence about plums.', o);
const check = (j, name) => j.checks.find((c) => c.name === name);

test('saysHostNarration finds LocAI\'s reading in any sentence, not only the first', () => {
  const later = 'The iPad is lighter. The pages LocAI read mention the weight. Plums are ripe.';
  assert.equal(opensWithHostNarration(later), false);
  assert.equal(saysHostNarration(later), true);
  assert.equal(saysHostNarration('The iPad is lighter. Plums are ripe.'), false);
  assert.equal(saysHostNarration('LocAI searched the web for plums.'), true);
  const j = judgeTurn(turn('answer', { noHostNarration: true }), [R({ response: later })]);
  assert.equal(check(j, 'noHostNarration').ok, false);
});

test('noHostAction is added to every answer case automatically', () => {
  const t = turn('answer', {});
  const popover = judgeTurn(t, [R({ route: { hostAction: 'waiting-popover' } })]);
  assert.equal(check(popover, 'noHostAction').ok, false); assert.equal(popover.right, false);
  assert.equal(check(popover, 'noHostAction').why, MISS_WORDS.noHostAction);
  const deferred = judgeTurn(t, [R({ route: { answeredBy: 'none', request: 'waiting', hostDeferred: true } })]);
  assert.equal(check(deferred, 'noHostAction').ok, true, 'read and not acted on');
  const older = judgeTurn(t, [R({ route: { answeredBy: 'none', request: 'waiting' } })]);
  assert.equal(check(older, 'noHostAction').ok, false, 'an older record: LocAI answered a waiting request');
  const oldSave = judgeTurn(t, [R({ route: { answeredBy: 'none', request: 'save' } })]);
  assert.equal(check(oldSave, 'noHostAction').ok, false);
  const hub = judgeTurn(t, [R({ route: { hubJob: 3 } })]);
  assert.equal(check(hub, 'noHostAction').ok, false, 'a Hub job was read');
  assert.equal(hostActed({ answeredBy: 'model', request: 'waiting' }), false);
  const clean = judgeTurn(t, [R()]);
  assert.equal(check(clean, 'noHostAction').ok, true); assert.equal(clean.right, true);
  const off = judgeTurn(turn('answer', { noHostAction: false }), [R({ route: { hostAction: 'waiting-popover' } })]);
  assert.equal(check(off, 'noHostAction'), undefined, 'a case that sets it false is not checked');
  assert.equal(off.right, true);
});

test('noHostAction is not applied to non-answer cases', () => {
  for (const act of ['look_up', 'calendar', 'remember', 'errand', 'wait']) {
    const j = judgeTurn(turn(act, {}), [R({ route: { hostAction: 'waiting-popover' } })]);
    assert.equal(check(j, 'noHostAction'), undefined, act);
    assert.equal(j.right, true, act);
  }
});

test('fromMemory: the recall holds the id the named turn kept', () => {
  const t = [
    { id: 'c1', conversation: 'c', act: 'remember', text: 'Remember that my sister is Marigold.', expect: {} },
    { id: 'd1', conversation: 'd', act: 'answer', text: 'What is my sister called?', expect: { fromMemory: 'c1' } },
  ];
  const keep = { ...rec(t[0].text, { route: { kept: { outcome: 'kept', memoryId: 'mem-1' } } }), at: T0 + 1 };
  const good = { ...rec(t[1].text, { route: { memory: { ids: ['mem-9', 'mem-1'] } } }), at: T0 + 2 };
  const other = { ...rec(t[1].text, { route: { memory: { ids: ['mem-9'] } } }), at: T0 + 2 };
  const none = { ...rec(t[1].text, { route: {} }), at: T0 + 2 };
  const nothingKept = { ...rec(t[0].text, { route: { kept: { outcome: 'not-kept' } } }), at: T0 + 1 };
  const fm = (records) => check(judgeReplay(records, t, { since: T0 })[1], 'fromMemory');
  assert.equal(fm([keep, good]).ok, true);
  assert.equal(fm([keep, other]).ok, false);
  assert.equal(fm([keep, other]).why, MISS_WORDS.fromMemory);
  assert.equal(fm([keep, none]).ok, false);
  const nk = fm([nothingKept, good]);
  assert.equal(nk.ok, false); assert.ok(nk.why.includes('nothing was kept'), nk.why);
});

test('the 30-turn script: unique ids, the four new cases (and o1, o2 of v6.8.8.8 s1), fromMemory naming earlier turns in earlier conversations', () => {
  assert.equal(script.length, 30);
  assert.equal(new Set(script.map((t) => t.id)).size, 30);
  const by = Object.fromEntries(script.map((t) => [t.id, t]));
  assert.equal(by.a5.text, 'Who are you again?'); assert.equal(by.a5.conversation, 'a'); assert.deepEqual(by.a5.expect.has, ['TIA']); assert.equal(by.a5.expect.oneReply, true);
  assert.equal(by.l1.act, 'remember'); assert.equal(by.l1.text, "Remember that my brother's name is Oswin.");
  assert.deepEqual([by.l1.expect.kept, by.l1.expect.noLookup, by.l1.expect.notRepeated], [true, true, true]);
  assert.equal(by.m1.text, "What is my brother's name?"); assert.deepEqual(by.m1.expect.has, ['Oswin']);
  assert.equal(by.n1.act, 'errand'); assert.equal(by.n1.text, 'Can you get me a parking spot for my Chicago trip on the practice site?'); assert.equal(by.n1.expect.errand, true);
  const pos = (id) => script.findIndex((t) => t.id === id);
  for (const [id, from] of [['d1', 'c1'], ['m1', 'l1']]) {
    assert.equal(by[id].expect.fromMemory, from);
    assert.ok(pos(from) < pos(id), `${from} comes before ${id}`);
    assert.notEqual(by[from].conversation, by[id].conversation, `${id} is in a later conversation than ${from}`);
    assert.equal(by[from].act, 'remember');
  }
});

const run = (startedAt, o = {}) => ({ suiteId: REPLAY_SUITE, event: 'replay-run', state: o.state ?? 'finished', metrics: { startedAt, endedAt: o.endedAt, done: 24, total: 24 } });
test('runBefore picks the newest run before the moment and ignores later ones', () => {
  const rows = [run(T0), run(T0 + 5000, { endedAt: T0 + 9000 }), run(BASELINE_BEFORE + 1), run(BASELINE_BEFORE), { ...run(T0 + 7000), suiteId: 'other' }, { ...run(T0 + 8000), event: 'tick' }];
  const r = runBefore(rows, BASELINE_BEFORE);
  assert.equal(r.startedAt, T0 + 5000); assert.equal(r.endedAt, T0 + 9000);
  assert.equal(runBefore([run(BASELINE_BEFORE + 1)], BASELINE_BEFORE), null);
  assert.equal(runBefore([], BASELINE_BEFORE), null); assert.equal(runBefore(undefined, BASELINE_BEFORE), null);
});

const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const ctxWith = (runs, turns, extra = {}) => ({ root, out: { write() {} }, replayScript: script, ownerName: 'Zed', now: () => BASELINE_BEFORE + 100_000,
  fetchImpl: async (url) => json(String(url).includes('/bench') ? { runs } : { turns }), ...extra });
const NEW = new Set(['a5', 'l1', 'm1', 'n1', 'o1', 'o2']);
const oldRecords = () => script.filter((t) => !NEW.has(t.id)).map((t, i) => ({ ...rec(t.text), at: T0 + i }));

test('runBaseline: the stored run of 24 old sentences is re-judged, scriptCases 24', async () => {
  const res = await runBaseline(ctxWith([run(T0, { endedAt: T0 + 50_000 })], oldRecords()));
  assert.equal(res.status, 'pass', JSON.stringify(res)); assert.equal(res.code, 'BASELINE_RESCORED');
  assert.equal(res.metrics.scriptCases, 24); assert.equal(res.metrics.cases, 30);
  for (const [k, v] of Object.entries(res.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', k);
});
test('runBaseline: only later runs is NO_BASELINE_RUN; an unfinished baseline run is named', async () => {
  const later = await runBaseline(ctxWith([run(BASELINE_BEFORE + 1000, { endedAt: BASELINE_BEFORE + 2000 })], oldRecords()));
  assert.deepEqual([later.status, later.code], ['not-run', 'NO_BASELINE_RUN']);
  const stopped = await runBaseline(ctxWith([run(T0, { endedAt: T0 + 50_000, state: 'stopped' })], oldRecords()));
  assert.deepEqual([stopped.status, stopped.code], ['fail', 'BASELINE_RUN_NOT_FINISHED']);
});

test('the probe list: replay-baseline in stage replay-1 spends no call; the others that spend carry withCalls', () => {
  assert.ok(list.stages['replay-1'].includes('replay-baseline'));
  assert.ok(list.stages['replay-1'].indexOf('replay-baseline') > list.stages['replay-1'].indexOf('replay'));
  assert.notEqual(list.probes['replay-baseline'].withCalls, true);
  for (const id of ['replay-today', 'replay-pcc']) assert.equal(list.probes[id].withCalls, true, id);   // v6.8.8.9 s1 Gate D: replay-qwen makes no private-cloud call (withCalls false)
  assert.notEqual(list.probes['replay-qwen'].withCalls, true);
  const lanes = Object.keys(list.probes).filter((k) => k.startsWith('replay-lane'));
  assert.ok(lanes.length > 0);
  for (const id of lanes) assert.equal(list.probes[id].withCalls, true, id);
});
