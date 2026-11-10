// v6.8.6 Gate A — TAI's Shortcuts runner. (1) The Foundation-only ShortcutsRunner.swift, compiled with the Swift
// toolchain and run against a fake `shortcuts` command (real processes: deadline, SIGTERM→SIGKILL, cancel, heartbeat
// cadence, busy, temp files, non-UTF-8). (2) The TypeScript adapter through the real launcher routes and the fixture
// broker's shortcuts twin: typed failures, heartbeats, watchdog, deadline, cancel, the one-waiting queue, the input
// bound, stderr redaction and approval enforced at execution. Linux simulation and fixture only; whether LocAI Senses
// reaches Private Cloud Compute is owner-Mac smoke (Gate S). $0: no provider, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readdirSync } from 'node:fs';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { runShortcutsSim } from '../../scripts/tai-native/shortcuts-sim.mjs';
import { plainTextFromRTF } from '../../scripts/tai-native/fixture-senses.mjs';
import { MODULE_MAX_DEADLINE_MS, MAX_DEADLINE_MS } from '../../scripts/tai-native/supervisor.mjs';
import { setNativeTransportForTests, nativeCapabilities } from '../../src/utils/tai/nativeClient';
import { runShortcut, listTaiShortcuts, cancelShortcut, openShortcut, confirmShortcutRun, ShortcutRunError, LANE_SHORTCUTS, SMOKE_MISSING_SHORTCUT, SHORTCUT_LIMITS } from '../../src/utils/tai/senses/shortcuts';
import { recordShortcutListing, setShortcutApproval, resetShortcutPrefsForTests, shortcutApproval } from '../../src/utils/tai/shortcutPrefs';
import { provesAsync, proves, provesRan, finishEvidenceSuite } from '../support/evidence';

const PCC_PROMPT = 'Reply with exactly: PCC test complete.';
let invokes = 0, cancels = 0;
async function launcher(behave = '') {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1', ...(behave ? { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave } : {}) } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: string, init?: RequestInit) => { if (String(input).endsWith('/tai/native/invoke') && /"module":"shortcuts","op":"run"/.test(String(init?.body ?? ''))) invokes++; if (/"module":"shortcuts","op":"cancel"/.test(String(init?.body ?? ''))) cancels++; return fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init); }) as typeof fetch);
  return { tai, close: async () => { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
async function failure(p: Promise<unknown>): Promise<ShortcutRunError> { try { await p; } catch (e) { if (e instanceof ShortcutRunError) return e; throw e; } throw new Error('expected a typed shortcut failure'); }
const cloud = { kind: 'lane', lane: 'apple-cloud' } as const;
const leftovers = async (tai: Awaited<ReturnType<typeof launcher>>['tai']) => readdirSync(await tai.native.supervisor.exchangeDir()).filter((f: string) => f.startsWith('sc-'));

/* ── (1) the Swift runner, really compiled and run ── */
const sim = runShortcutsSim();
provesRan({ claim: ['v686.shortcuts_runner'], id: 'v686.a.shortcuts_runner_sim', evidence: 'artifact', sourceRef: `shortcuts-sim (${sim.compiler}): ShortcutsRunner.swift unchanged + tests/support/shortcuts-runner/scenarios.swift against fixture-shortcuts.mjs`, detail: 'Linux simulation: real child processes and signals; not Apple’s shortcuts tool; not the owner Mac' }, sim.ran, sim.reason, () => {
  const rows = sim.rows as Array<{ scenario: string; correct: boolean; leftovers: string[] }>;
  assert.equal(rows.length, 22);
  for (const r of rows) { assert.equal(r.correct, true, r.scenario); assert.deepEqual(r.leftovers, [], `${r.scenario} left temp files`); }
});

proves({ claim: ['v686.shortcuts_runner'], id: 'v686.a.launcher_deadline_cap_is_per_module', evidence: 'production-behavior', sourceRef: 'supervisor.mjs MODULE_MAX_DEADLINE_MS' }, () => {
  assert.equal(MAX_DEADLINE_MS, 120000, 'every other module keeps 120 s');
  assert.ok(MODULE_MAX_DEADLINE_MS.shortcuts >= SHORTCUT_LIMITS.maxDeadlineMs + 5000, 'a 300 s run plus the runner’s report fits');
});

/* ── (2) the adapter through the launcher and the shortcuts twin ── */
resetShortcutPrefsForTests();
let L = await launcher('cloud-slow,shortcuts-hb-fast');
try {
  await provesAsync({ claim: ['v686.shortcuts_runner'], id: 'v686.a.manifest_and_listing', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'listTaiShortcuts → /tai/native/invoke → supervisor → fixture shortcuts twin → fixture-shortcuts.mjs list' }, async () => {
    const caps = await nativeCapabilities(true);
    const m = caps.apps.senses.modules.find(x => x.id === 'shortcuts');
    assert.ok(m, 'LocAI Senses lists the shortcuts module');
    assert.deepEqual(m!.operations, ['list', 'run', 'cancel', 'open']);
    const l = await listTaiShortcuts();
    assert.equal(l.folderMissing, false);
    for (const n of Object.values(LANE_SHORTCUTS)) assert.ok(l.names.includes(n), n);
    assert.ok((await listTaiShortcuts({ all: true })).names.includes('Other Shortcut'));
    assert.deepEqual(await openShortcut(), { opened: true, how: 'create-url', fixture: true } as never);
  });

  await provesAsync({ claim: ['v686.shortcuts_runner'], id: 'v686.a.lane_run_answers_with_heartbeats', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runShortcut(lane) → nativeInvoke onChunk heartbeat → twin child process' }, async () => {
    const beats: number[] = [];
    const r = await runShortcut(LANE_SHORTCUTS['apple-cloud'], PCC_PROMPT, { auth: cloud, onHeartbeat: ms => beats.push(ms) });
    assert.equal(r.outcome, 'ok'); assert.equal(r.text, 'PCC test complete.'); assert.equal(r.outputKind, 'text');
    assert.ok(beats.length >= 3, `heartbeats arrive while it runs (${beats.length})`);
    assert.ok(beats.every((b, i) => i === 0 || b > beats[i - 1]), 'elapsed time only increases');
    assert.equal(r.heartbeats, beats.length);
    assert.equal(r.receipt?.resultClass, 'ok');
    assert.deepEqual(await leftovers(L.tai), []);
  });

  await provesAsync({ claim: ['v686.shortcuts_runner'], id: 'v686.a.typed_failures', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runShortcut → twin: nonzero exit (missing shortcut), input bound before any native call' }, async () => {
    const missing = await failure(runShortcut(SMOKE_MISSING_SHORTCUT, null, { auth: { kind: 'smoke-missing' } }));
    assert.equal(missing.outcome, 'nonzero-exit'); assert.match(missing.result.stderr, /Couldn’t find shortcut/); assert.match(missing.message, /exit 1/);
    const before = invokes;
    const big = await failure(runShortcut(LANE_SHORTCUTS['apple-cloud'], 'x'.repeat(SHORTCUT_LIMITS.maxInputChars + 1), { auth: cloud }));
    assert.equal(big.outcome, 'invalid'); assert.equal(invokes, before, 'refused before reaching LocAI Senses');
  });

  await provesAsync({ claim: ['v686.shortcut_approval'], id: 'v686.a.approval_enforced_at_execution', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runShortcut → runRefusal (shortcutPrefs) before nativeInvoke' }, async () => {
    const before = invokes;
    recordShortcutListing(['Summarize Clipboard', 'Morning Brief', 'sim-stderr-flood'], false);
    assert.equal((await failure(runShortcut('Summarize Clipboard', null, { auth: { kind: 'owner' } }))).outcome, 'not-approved', 'discovered ≠ approved');
    assert.equal((await failure(runShortcut('Not In Folder', null, { auth: { kind: 'owner' } }))).outcome, 'not-approved');
    assert.equal((await failure(runShortcut('Morning Brief', null, { auth: cloud }))).outcome, 'not-approved', 'a lane runs only its reserved name');
    assert.equal((await failure(runShortcut(LANE_SHORTCUTS.macgpt, null, { auth: { kind: 'owner' } }))).outcome, 'not-approved', 'lane shortcuts are brains, not tools');
    setShortcutApproval('Morning Brief', 'ask');
    assert.match((await failure(runShortcut('Morning Brief', null, { auth: { kind: 'owner' } }))).message, /confirm this exact run/);
    assert.equal(invokes, before, 'no refused run reached LocAI Senses');
    const token = confirmShortcutRun('Morning Brief', Date.now(), 'hi');
    assert.equal((await failure(runShortcut('Morning Brief', 'hi', { auth: { kind: 'owner', confirmation: confirmShortcutRun('Summarize Clipboard', Date.now(), 'hi') } }))).outcome, 'not-approved', 'a confirmation is bound to one name');
    // v6.8.6.6 Gate 4b: bound to the exact input too.
    assert.match((await failure(runShortcut('Morning Brief', 'something else', { auth: { kind: 'owner', confirmation: confirmShortcutRun('Morning Brief', Date.now(), 'hi') } }))).message, /not the input you confirmed/);
    assert.equal((await runShortcut('Morning Brief', 'hi', { auth: { kind: 'owner', confirmation: token } })).outcome, 'ok');
    assert.equal((await failure(runShortcut('Morning Brief', 'hi', { auth: { kind: 'owner', confirmation: token } }))).outcome, 'not-approved', 'single use');
    // v6.8.6.6 Gate 4b: an older "Run freely" is no standing consent: macOS can't tell LocAI when a shortcut was edited.
    setShortcutApproval('Summarize Clipboard', 'free');
    assert.equal((await failure(runShortcut('Summarize Clipboard', 'abc', { auth: { kind: 'owner' } }))).outcome, 'not-approved', 'no run without confirming it');
    assert.match((await runShortcut('Summarize Clipboard', 'abc', { auth: { kind: 'owner', confirmation: confirmShortcutRun('Summarize Clipboard', Date.now(), 'abc') } })).text ?? '', /Fixture output from Summarize Clipboard/);
    // A different shortcut under the same name (a new identifier): the approval does not carry over.
    recordShortcutListing(['Summarize Clipboard', 'Morning Brief', 'sim-stderr-flood'], false, Date.now(), undefined, { 'Summarize Clipboard': '11111111-1111-4111-8111-111111111111' });
    const stale = confirmShortcutRun('Summarize Clipboard', Date.now(), 'abc');
    recordShortcutListing(['Summarize Clipboard', 'Morning Brief', 'sim-stderr-flood'], false, Date.now(), undefined, { 'Summarize Clipboard': '22222222-2222-4222-8222-222222222222' });
    assert.equal(shortcutApproval('Summarize Clipboard'), null, 'replaced: approval cleared');
    assert.equal((await failure(runShortcut('Summarize Clipboard', 'abc', { auth: { kind: 'owner', confirmation: stale } }))).outcome, 'not-approved');
    recordShortcutListing(['Morning Brief'], false);
    assert.equal((await failure(runShortcut('Summarize Clipboard', null, { auth: { kind: 'owner' } }))).outcome, 'not-approved', 'a Missing shortcut does not run');
  });

  await provesAsync({ claim: ['v686.shortcuts_runner'], id: 'v686.a.stderr_bounded_and_redacted', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'twin stderr bound (4 KB) → runShortcut redactText' }, async () => {
    recordShortcutListing(['sim-stderr-flood'], false); setShortcutApproval('sim-stderr-flood', 'ask');
    const e = await failure(runShortcut('sim-stderr-flood', null, { auth: { kind: 'owner', confirmation: confirmShortcutRun('sim-stderr-flood') } }));
    assert.equal(e.outcome, 'nonzero-exit');
    assert.ok(e.result.stderr.length <= SHORTCUT_LIMITS.stderrChars + 1);
    assert.doesNotMatch(e.result.stderr, /sk-fixture-secret/); assert.match(e.result.stderr, /\[redacted\]/);
  });
} finally { await L.close(); }

L = await launcher('cloud-hang,shortcuts-hb-fast');
try {
  await provesAsync({ claim: ['v686.shortcuts_runner'], id: 'v686.a.deadline_cancel_and_queue', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runShortcut deadline/AbortSignal → launcher cancel → twin SIGTERM; queue of one waiting' }, async () => {
    const t = await failure(runShortcut(LANE_SHORTCUTS['apple-cloud'], 'x', { auth: cloud, deadlineMs: 1000 }));
    assert.equal(t.outcome, 'timed-out'); assert.match(t.message, /longer than 1 s/);
    const ac = new AbortController();
    const first = runShortcut(LANE_SHORTCUTS['apple-cloud'], 'a', { auth: cloud, signal: ac.signal });
    const second = runShortcut(LANE_SHORTCUTS['apple-cloud'], 'b', { auth: cloud, deadlineMs: 1000 });
    const third = await failure(runShortcut(LANE_SHORTCUTS['apple-cloud'], 'c', { auth: cloud }));
    assert.equal(third.outcome, 'busy', 'at most one waiting request');
    setTimeout(() => ac.abort(), 300);
    const c = await failure(first);
    assert.equal(c.outcome, 'cancelled'); assert.match(c.result.note ?? '', /daily limit/);
    assert.equal((await failure(second)).outcome, 'timed-out', 'the waiting request ran after the cancel');
    assert.equal(await cancelShortcut(), false, 'nothing left running');
    assert.ok(cancels >= 1, 'an AbortSignal calls the cancel operation');
    await new Promise(r => setTimeout(r, 200));
    assert.deepEqual(await leftovers(L.tai), [], 'temp files removed on cancel and deadline');
  });
} finally { await L.close(); }

L = await launcher('shortcuts-no-folder');
try {
  await provesAsync({ claim: ['v686.shortcuts_runner'], id: 'v686.a.folder_missing_is_a_state', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'listTaiShortcuts → twin list --folders' }, async () => {
    const l = await listTaiShortcuts();
    assert.deepEqual(l.names, []); assert.equal(l.folderMissing, true);
    const caps = await nativeCapabilities(false, true);
    assert.equal(caps.apps.senses.modules.find(x => x.id === 'shortcuts')?.readiness, 'folder-missing');
  });
} finally { await L.close(); }

/* ── watchdog: LocAI Senses goes silent mid-run ── */
await provesAsync({ claim: ['v686.shortcuts_runner'], id: 'v686.a.watchdog_runner_lost', evidence: ['production-behavior'], sourceRef: 'runShortcut watchdog over a stalled NDJSON stream (scripted transport)' }, async () => {
  let aborted = false;
  let cancelled = 0;
  setNativeTransportForTests((async (_i: string, init?: RequestInit) => {
    if (/"op":"cancel"/.test(String(init?.body ?? ''))) { cancelled++; return new Response(JSON.stringify({ t: 'result', result: { cancelled: true }, receipt: null }) + '\n', { status: 200 }); }
    init?.signal?.addEventListener('abort', () => { aborted = true; });
    const body = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(JSON.stringify({ t: 'stream', seq: 1, chunk: { type: 'heartbeat', elapsedMs: 1000 } }) + '\n')); init?.signal?.addEventListener('abort', () => c.error(Object.assign(new Error('aborted'), { name: 'AbortError' }))); } });
    return new Response(body, { status: 200 });
  }) as typeof fetch);
  try {
    const t0 = Date.now(), beats: number[] = [];
    const e = await failure(runShortcut(LANE_SHORTCUTS['apple-cloud'], 'x', { auth: cloud, watchdogMs: 300, onHeartbeat: ms => beats.push(ms) }));
    assert.equal(e.outcome, 'runner-lost'); assert.ok(aborted, 'the call is cancelled, not left running'); assert.equal(cancelled, 1, 'and LocAI Senses is told to stop it');
    assert.deepEqual(beats, [1000]); assert.ok(Date.now() - t0 < 2000);
    assert.match(e.message, /stopped reporting/);
  } finally { setNativeTransportForTests(null); }
});

/* Owner-Mac round 2 (2026-10-27): on macOS 26.5.2 the lane shortcuts' "Use Model" answer came back as RTF and LocAI
   passed the markup on. The runner (Swift, A22) and its twin now return the words; this checks the twin end to end. */
await provesAsync({ claim: ['v686.shortcuts_runner', 'v686.apple_cloud_lane'], id: 'v686.a.rtf_answer_is_plain_text', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runShortcut → launcher → twin classifyShortcutOutput/plainTextFromRTF (mirrors ShortcutsRunner.swift)' }, async () => {
  const mac = String.raw`{\rtf1\ansi\ansicpg1252\cocoartf2870
\cocoatextscaling0\cocoaplatform0{\fonttbl\f0\fswiss\fcharset0 Helvetica;}
{\colortbl;\red255\green255\blue255;}
{\*\expandedcolortbl;;}
\pard\tx560\tx1120\tx1680\pardirnatural\partightenfactor0

\f0\fs24 \cf0 PCC test complete.}`;
  assert.equal(plainTextFromRTF(mac), 'PCC test complete.');
  assert.equal(plainTextFromRTF(String.raw`{\rtf1{\fonttbl\f0 X;}Caf\'e9 \u8217?s \{ok\}\par two\tab three}`), 'Café ’s {ok}\ntwo\tthree', 'same rules as the Swift runner (A22)');
  const L = await launcher('cloud-rtf');
  try {
    const r = await runShortcut(LANE_SHORTCUTS['apple-cloud'], PCC_PROMPT, { auth: cloud });
    assert.equal(r.text, 'PCC test complete.'); assert.equal(r.outputKind, 'text');
  } finally { await L.close(); }
});

finishEvidenceSuite('v6.8.6 Gate A Shortcuts runner — Linux simulation and fixture twin, not owner-Mac smoke');
