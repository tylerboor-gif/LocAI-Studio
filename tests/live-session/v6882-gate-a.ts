// v6.8.8.2 Gate A (TypeScript): the page's view of `fm serve` (Native capabilities line, Health's "Private cloud today"),
// the usage note the "TAI Cloud" shortcut lane sends to the launcher, and which lane outcomes send it. Real modules; the
// launcher and the Shortcuts runner are stand-ins. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { pccServeLine, pccRouteLine, privateCloudTodayLine, notePccShortcutCall, setPccServeTransportForTests, type PccServeStatus } from '../../src/utils/tai/brains/pccServe';
import { runCloudLane, resetCloudLaneReadinessForTests, CloudLaneError } from '../../src/utils/tai/brains/cloudLane';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { ShortcutRunError, LANE_SHORTCUTS, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.gate_a' as never, evidence: 'production-behavior' as const };

const status = (o: Partial<PccServeStatus> = {}): PccServeStatus => ({ state: 'ready', reason: null, fm: '/usr/bin/fm', flags: { port: true, host: true }, port: 8896, pid: 1, owned: true,
  startedAt: 1, readyAt: 2, upMs: 5 * 60_000, restarts: 0, lastExit: null, lastHealthAt: null, lastHealthOk: null, inFlight: 0, receipts: [], usage: null, ...o } as PccServeStatus);
const usage = (today: Partial<NonNullable<PccServeStatus['usage']>['today']> = {}, learned: Partial<NonNullable<PccServeStatus['usage']>['learned']> = {}): PccServeStatus['usage'] => ({
  today: { calls: 0, answered: 0, viaServe: 0, viaShortcut: 0, appleState: null, appleStateAt: null, lastChangedAt: null, resetAt: null, ...today },
  learned: { learnedFrom: 0, periods: 0, beforeApproaching: null, beforeReached: null, approachingSamples: 0, reachedSamples: 0, ...learned }, keptDays: 60 });

proves({ ...C, id: 'v6882.a.fm_serve_line_for_ready_missing_and_port_clash', sourceRef: 'brains/pccServe.ts pccServeLine' }, () => {
  const ready = pccServeLine(status());
  assert.ok(ready.includes('127.0.0.1:8896') && /up 5 min/.test(ready), ready);
  assert.ok(!/restarted/.test(ready), 'no restart count when there were none');
  assert.ok(/restarted 2/.test(pccServeLine(status({ restarts: 2 }))));
  assert.ok(/default port/.test(pccServeLine(status({ flags: { port: false, host: false }, port: 1976 }))), 'fm\'s own port is said');
  const missing = pccServeLine(status({ state: 'missing', port: null, reason: 'MISSING-REASON-FROM-LAUNCHER' }));
  assert.equal(missing, 'MISSING-REASON-FROM-LAUNCHER', 'the launcher\'s words, not ours');
  const clash = pccServeLine(status({ state: 'port-clash', port: null, reason: 'Port 8896 is already in use by something', lastExit: null }));
  assert.ok(clash.includes('Port 8896 is already in use'), clash);
  assert.ok(!clash.includes('127.0.0.1:8896'), 'a clash is not reported as running');
  assert.ok(/last exit 1/.test(pccServeLine(status({ state: 'failed', reason: 'fm serve failed', lastExit: { at: 1_700_000_000_000, code: 1, signal: null } }))));
});

proves({ ...C, id: 'v6884.b4.the_start_up_check_line_is_dropped_once_fm_serve_answers', sourceRef: 'brains/pccServe.ts pccRouteLine (v6.8.8.4 B4)' }, () => {
  const check = (o: Record<string, unknown> = {}) => ({ available: true, via: 'tty', checkedAt: 5, checking: false, tried: [], ...o }) as NonNullable<PccServeStatus['pccCheck']>;
  const ready = pccRouteLine(status({ state: 'ready', routeLine: 'Apple answers through fm serve.', pccCheck: check() }));
  assert.equal(ready, 'Apple answers through fm serve.', 'ready: the route line alone'); assert.ok(!/start-up check/.test(ready ?? ''));
  assert.equal(pccRouteLine(status({ state: 'ready', routeLine: null, pccCheck: check() })), null, 'ready and nothing else to say: no line');
  for (const state of ['starting', 'failed', 'missing', 'port-clash'] as const) assert.match(pccRouteLine(status({ state, routeLine: 'Route.', pccCheck: check() })) ?? '', /Route\. The start-up check answered\./, `${state}: the check's answer is still news`);
  assert.doesNotMatch(pccRouteLine(status({ state: 'failed', routeLine: 'Route.', pccCheck: check({ available: false }) })) ?? '', /answered/, 'a check that did not answer says nothing of the kind');
  // what did not work is still said once fm serve answers
  assert.match(pccRouteLine(status({ state: 'ready', routeLine: 'Route.', pccCheck: check({ tried: [{ route: 'tty', ok: false, httpStatus: null, code: 'automation-refused' }] }) })) ?? '', /Route\. Tried: LocAI's Terminal: macOS did not allow LocAI to control Terminal\./);
  assert.match(pccRouteLine(status({ state: 'ready', pccCheck: check({ checking: true }) })) ?? '', /^Checking Apple's private cloud/, 'a check under way is still said');
});

proves({ ...C, id: 'v6882.a.private_cloud_today_line', sourceRef: 'brains/pccServe.ts privateCloudTodayLine' }, () => {
  assert.ok(/not known/.test(privateCloudTodayLine(null)));
  assert.ok(/not known/.test(privateCloudTodayLine({ usage: null })));
  const now = 1_700_000_000_000;
  const plain = privateCloudTodayLine({ usage: usage({ calls: 3, answered: 2, appleState: 'approaching-limit', appleStateAt: now }) }, now);
  assert.ok(plain.includes('3 calls') && plain.includes('2 answered'), plain);
  assert.ok(plain.includes('Apple: running low'), plain);   // v6.8.8.4 B4: the one wording for Apple's state
  assert.ok(!/learned from/.test(plain), 'nothing learned yet: no learned line');
  assert.ok(/Apple has not changed its state on any day LocAI has counted/.test(plain), 'no learned limits: a plain sentence says why');
  assert.ok(!/not learned yet|below the limit|approaching the limit/.test(plain));
  assert.ok(/1 call(?!s)/.test(privateCloudTodayLine({ usage: usage({ calls: 1, answered: 1 }) }, now)));
  assert.ok(/not read yet/.test(privateCloudTodayLine({ usage: usage({ calls: 0 }) }, now)), 'no Apple state yet says so');
  const learned = privateCloudTodayLine({ usage: usage({ calls: 4, answered: 4, appleState: 'below-limit', appleStateAt: now }, { learnedFrom: 2, beforeApproaching: 7, beforeReached: 12 }) }, now);
  assert.ok(learned.includes('about 7 calls before') && learned.includes('about 12 before') && learned.includes('learned from 2 days'), learned);
  assert.ok(!/has not changed its state/.test(learned));
  assert.ok(learned.includes('Apple: plenty left'), learned);
});

/* ── the shortcut lane's usage note ── */
interface Note { url: string; method: string | undefined; body: unknown }
const notes: Note[] = [];
const recording = (async (url: string, init?: RequestInit) => { notes.push({ url: String(url), method: init?.method, body: JSON.parse(String(init?.body ?? 'null')) }); return new Response('{}', { status: 200 }); }) as unknown as typeof fetch;

proves({ ...C, id: 'v6882.a.shortcut_note_posts_via_shortcut_and_ok', sourceRef: 'brains/pccServe.ts notePccShortcutCall → /launcher/tai/pcc/usage' }, () => {
  notes.length = 0; setPccServeTransportForTests(recording);
  try {
    notePccShortcutCall(true); notePccShortcutCall(false);
    assert.equal(notes.length, 2);
    assert.ok(notes.every(n => n.url === '/launcher/tai/pcc/usage' && n.method === 'POST'));
    assert.deepEqual(notes.map(n => n.body), [{ via: 'shortcut', ok: true }, { via: 'shortcut', ok: false }]);
  } finally { setPccServeTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v6882.a.shortcut_note_swallows_a_failing_launcher', sourceRef: 'brains/pccServe.ts notePccShortcutCall (never throws)' }, async () => {
  let unhandled = 0; const onUnhandled = () => { unhandled++; };
  process.on('unhandledRejection', onUnhandled);
  setPccServeTransportForTests((async () => { throw new Error('launcher is down'); }) as unknown as typeof fetch);
  try {
    assert.doesNotThrow(() => notePccShortcutCall(true));
    await new Promise(r => setTimeout(r, 30));
    assert.equal(unhandled, 0, 'a rejected post is swallowed');
  } finally { process.off('unhandledRejection', onUnhandled); setPccServeTransportForTests(null); }
});

/* ── the cloud lane: which outcomes send the note ── */
const ANSWER = 'An answer from the private cloud. It has two sentences.';
type Mode = 'ok' | ShortcutRunResult['outcome'];
let mode: Mode = 'ok';
const res = (name: string, outcome: ShortcutRunResult['outcome'], extra: Partial<ShortcutRunResult> = {}): ShortcutRunResult => ({ name, outcome, text: null, exitCode: 0, ms: 40, outputBytes: 0, outputKind: 'empty', stderr: '', heartbeats: 0, killed: false, receipt: null, ...extra });
const fakeRun = (async (name: string) => {
  if (mode === 'ok') return res(name, 'ok', { text: ANSWER, outputKind: 'text', outputBytes: ANSWER.length });
  throw new ShortcutRunError(mode as never, `The shortcut did not finish (${mode}).`, res(name, mode));
}) as never;
const fakeList = (async () => ({ names: [LANE_SHORTCUTS['apple-cloud'], LANE_SHORTCUTS.macgpt], folderMissing: false, ms: 1 })) as never;
const deps = () => ({ run: fakeRun, list: fakeList, prefs: () => ({ ...CLOUD_PREF_DEFAULTS }), readinessTtlMs: 0, bridgeDelayMs: 10_000 });
const lane = async (which: 'apple-cloud' | 'macgpt', m: Mode) => {
  notes.length = 0; mode = m; resetCloudLaneReadinessForTests(); setPccServeTransportForTests(recording);
  try {
    const out = await runCloudLane(which, 'Why does parallel compression sound louder?', { turnIndex: 1 }, { trigger: 'explicit', deps: deps() }).then(v => ({ ok: true as const, v }), (e: unknown) => ({ ok: false as const, e }));
    return { ...out, notes: notes.map(n => n.body), urls: notes.map(n => n.url) };
  } finally { setPccServeTransportForTests(null); }
};

await provesAsync({ ...C, id: 'v6882.a.apple_cloud_success_posts_one_ok_note', sourceRef: 'cloudLane.ts runCloudLaneNow → notePccShortcutCall(true)' }, async () => {
  const r = await lane('apple-cloud', 'ok');
  assert.equal(r.ok, true); if (r.ok) assert.equal(r.v, ANSWER);
  assert.deepEqual(r.notes, [{ via: 'shortcut', ok: true }]);
  assert.deepEqual(r.urls, ['/launcher/tai/pcc/usage']);
});
await provesAsync({ ...C, id: 'v6882.a.apple_cloud_failure_after_the_shortcut_ran_posts_ok_false', sourceRef: 'cloudLane.ts runCloudLaneNow catch → SHORTCUT_REACHED_CLOUD' }, async () => {
  const r = await lane('apple-cloud', 'timed-out');
  assert.equal(r.ok, false); if (!r.ok) assert.ok(r.e instanceof CloudLaneError);
  assert.deepEqual(r.notes, [{ via: 'shortcut', ok: false }]);
});
await provesAsync({ ...C, id: 'v6882.a.a_shortcut_that_did_not_run_posts_nothing', sourceRef: 'cloudLane.ts runCloudLaneNow catch (unavailable never reached the cloud)' }, async () => {
  const r = await lane('apple-cloud', 'unavailable');
  assert.equal(r.ok, false);
  assert.deepEqual(r.notes, [], 'nothing left LocAI, so nothing is counted');
});
await provesAsync({ ...C, id: 'v6882.a.macgpt_posts_nothing', sourceRef: 'cloudLane.ts runCloudLaneNow (lane === apple-cloud only)' }, async () => {
  const ok = await lane('macgpt', 'ok');
  assert.equal(ok.ok, true); assert.deepEqual(ok.notes, []);
  const bad = await lane('macgpt', 'timed-out');
  assert.equal(bad.ok, false); assert.deepEqual(bad.notes, [], 'a MacGPT failure is not a private-cloud call either');
});

finishEvidenceSuite('v6.8.8.2 Gate A (TypeScript) — fm serve lines, Private cloud today, the shortcut lane\'s usage note · stand-in launcher and shortcut runner');
