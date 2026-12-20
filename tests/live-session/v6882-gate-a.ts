// v6.8.8.2 Gate A (TypeScript): the page's view of `fm serve` (Native capabilities line, Health's "Private cloud today"),
// the usage note the "TAI Cloud" shortcut lane sends to the launcher, and which lane outcomes send it. Real modules; the
// launcher and the Shortcuts runner are stand-ins. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { pccServeLine, pccRouteLine, notePccShortcutCall, setPccServeTransportForTests, type PccServeStatus } from '../../src/utils/tai/brains/pccServe';
import { accountDetail, type PccAccount } from '../../src/utils/tai/brains/pccAccount';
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


/* v6.8.8.7 s2 (Gate A3): a made-up account, as the launcher's /tai/pcc/account sends it. */
const acct = (pcc: Record<string, unknown> = {}, pro: Record<string, unknown> = {}): PccAccount => {
  const route = (r: string, o: Record<string, unknown>) => ({ route: r, used: 0, answered: 0, refused: 0, notReached: 0, byKind: { conversation: 0, sleep: 0, checks: 0, overrides: 0, proving: 0 }, refusals: [], limit: { value: r === 'pcc' ? 140 : 50, basis: 'outside-estimate', at: null, from: 0 }, left: 0, limited: null, turnFirst: false, reserve: r === 'pcc' ? 77 : 28, ...o });
  return { at: 0, windowMs: 86_400_000, routes: { pcc: route('pcc', pcc), 'cloud-pro': route('cloud-pro', pro) }, checks: { used: 3, budget: 40, left: 37, sleepUsed: 1, sleepCap: 15, sleepLeft: 14 } } as unknown as PccAccount;
};

proves({ ...C, id: 'v6882.a.private_cloud_today_line', sourceRef: 'brains/pccAccount.ts accountDetail (replaced pccServe.ts privateCloudTodayLine, v6.8.8.7 s2)' }, () => {
  assert.ok(/not known/.test(accountDetail(null, null)), 'no account: not known');
  const now = 1_700_000_000_000;
  const plain = accountDetail(acct({ used: 3, answered: 2, byKind: { conversation: 3, sleep: 0, checks: 0 } }), null, now);
  assert.ok(plain.includes('2 answered: 3 in conversation'), plain);   // v6.8.8.7 s3 F1: the day is what Apple answered
  const refusedDay = accountDetail(acct({ used: 4, answered: 4, refused: 9, notReached: 2, byKind: { conversation: 3, sleep: 0, checks: 0, overrides: 1, proving: 0 } }), null, now);
  assert.ok(refusedDay.includes('4 answered: 3 in conversation, 0 in check-ups and probes, 0 while she slept, 1 you ran anyway; 9 refused; 2 never reached Apple (its Terminal window was not open)'), refusedDay);
  assert.ok(/outside estimate/.test(plain) && /about 140 fit/.test(plain), 'no learned limit: the estimate is said as one');
  const learned = accountDetail(acct({ used: 4, limit: { value: 90, basis: 'learned', at: now - 3_600_000, from: 4 } }), null, now);
  assert.ok(learned.includes('about 90 fit') && /learned on this Mac/.test(learned) && !/outside estimate\b.*about 90/.test(learned), learned);
  assert.ok(!/Apple's gauge/.test(plain), 'no gauge given: none is made up');
  assert.ok(accountDetail(acct(), 'running low', now).includes("Apple's gauge for apps, which does not count this route: running low"));
});

/* ── the shortcut lane's usage note ── */
interface Note { url: string; method: string | undefined; body: unknown }
const notes: Note[] = [];
// v6.8.8.9 s9 (S10): the capability list also reads fm serve's state (GET /launcher/tai/pcc/status, a read: nothing reaches
// Apple); the notes counted here are the usage posts, each a private-cloud call.
const recording = (async (url: string, init?: RequestInit) => { if (init?.method === 'POST') notes.push({ url: String(url), method: init?.method, body: JSON.parse(String(init?.body ?? 'null')) }); return new Response('{}', { status: 200 }); }) as unknown as typeof fetch;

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
