// v6.8.8 Gate 0 — what v6.8.7.5 left behind, through the real modules: the job's short name (issue 62), a removed file
// leaves the brief (issue 43), TAI says nothing untrue while its own start is in flight (issue 61), the hub-tai probe's
// numbers (issues 66, 67), Mini TAI's badge after Ty accepts (issue 71), Gemini's retention line (issue 51), the Sonnet 5.5
// cache-read rate (issue 52), the open Hub job for the rail's spend chip (issue 33) and the screen-freeze count (plan
// item 17). $0 — no network, no model.
import { role, until, connections } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, subscribeJobs, deriveJobPhase, isJobRunning, isJobPlanning, isJobBusy, planRequestHeld, type HubEngineDeps, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { needsYou } from '../../src/utils/hubShell';
import { jobNameFrom, JOB_NAME_MAX, briefGoal } from '../../src/utils/hubBrief';
import { withoutAttached } from '../../src/utils/hubJobFiles';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { HUB_CAPABILITY_ID } from '../../src/utils/tai/capabilities/declared';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { saveHubLimits } from '../../src/utils/tai/controls/limits';
import { setTaiHubHost, startFromWords, taiHubView, taiHubJobs, resetTaiHubForTests } from '../../src/utils/tai/controls/taiHub';
import { syncTaiHub, hubRowId, resetHubBridgeForTests } from '../../src/utils/tai/controls/bridge';
import { noteTurnSpeed, hubSpeedRow, resetHubSpeedForTests } from '../../src/utils/tai/controls/speed';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { unseenJobs } from '../../src/utils/tai/jobs/client';
import { taiRow, buildRow } from '../../src/utils/hubProbeRows';
import { laneRetentionLine } from '../../src/utils/remoteLaneAdmission';
import { EXACT_MODEL_CONTRACTS } from '../../src/data/exactModelContracts';
import { claudeCacheReadMultiplier } from '../../src/utils/anthropic';
import { setOpenHubJob, getOpenHubJob, subscribeOpenHubJob } from '../../src/utils/hubOpenJob';
import { noteLongTask, longTasksBetween, watchLongTasks, resetLongTasksForTests } from '../../src/utils/perf/longTasks';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
type Run = Parameters<HubEngineDeps['runTurn']>[0];
const userOf = (a: Run) => { const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; return typeof first === 'string' ? first : Array.isArray(first) ? first.map((p: { text?: string }) => p.text ?? '').join('\n') : ''; };
const crew = () => [role('lead', 'kimi', 'kimi-k2.6', { kind: 'lead', name: 'Lead', canWrite: false }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
const PLAN = { tasks: [{ title: 'Write the note', detail: 'Write a short welcome note.', role: 'writer', dependsOn: [] }], acceptanceCriteria: [{ id: 'c1', statement: 'The note says hello.', evidenceKind: 'content', verification: 'Read the note.', required: true, mechanism: 'reviewer', covers: [1] }] };
const engine = {
  onSpend: () => {}, getConnections: () => connections,
  runTurn: async (a: Run) => {
    const user = userOf(a);
    const reply = /HOST CRITERIA/.test(user) ? JSON.stringify({ scripts: [] }) : /Produce a plan as JSON ONLY|PROTOCOL REPAIR/.test(user) ? JSON.stringify(PLAN) : 'done';
    (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
  },
} as unknown as HubEngineDeps;
const commands = hubCommands(engine);
const phaseOf = (j: HubJob) => deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });

/* ── issue 62: a short name on a word boundary ── */
proves({ claim: 'v688.gate0.short_job_name', id: 'v688.gate0.job_name_ends_on_a_word_and_is_short', evidence: 'production-behavior', sourceRef: 'hubBrief.jobNameFrom ← hubCommands.start' }, () => {
  const ask = 'Make me a small webpage that counts down to my next gig with a big timer and a reset button';
  const name = jobNameFrom(ask);
  assert.equal(name, 'Make me a small webpage that counts down…');
  assert.ok(name.length <= JOB_NAME_MAX + 1, 'the limit, plus the ellipsis');
  assert.ok(ask.startsWith(name.slice(0, -1)) && ask[name.length - 1] === ' ', 'cut where a word ends, never mid-word');
  assert.equal(jobNameFrom('Make a small page.'), 'Make a small page.', 'a name that fits is kept as said');
  assert.equal(jobNameFrom('Write the intro, then the outline, and the rest of the long document please'), 'Write the intro, then the outline, and…', 'a trailing comma is dropped before the ellipsis');
  assert.equal(jobNameFrom('\n  Two   spaces  \nsecond line'), 'Two spaces', 'the first line that has words, spaces tidied');
  assert.equal(jobNameFrom('x'.repeat(60)), `${'x'.repeat(40)}…`, 'one long word is cut at the limit');
});

/* ── issue 43: a file removed after planning leaves the brief and the goal ── */
await provesAsync({ claim: 'v688.gate0.removed_file_leaves_brief', id: 'v688.gate0.removed_file_leaves_the_brief_and_the_goal', evidence: 'production-behavior', sourceRef: 'hubCommands.start (brief.attached, goal) → hubCommands.removeAttachment → hubJobFiles.removeHeldFile' }, async () => {
  setJobs([]);
  const r = commands.start({ ask: 'Summarise these two notes.', roles: [], files: [{ name: 'alpha.txt', text: 'one', bytes: 3 }, { name: 'beta.txt', text: 'two', bytes: 3 }] });
  assert.ok(r.ok && r.jobId, r.reason);
  const id = r.jobId!;
  await until(() => (J(id).attachments ?? []).length === 2, 'the files are held');
  assert.match(J(id).goal, /alpha\.txt/); assert.match(J(id).goal, /beta\.txt/);
  const gone = await commands.removeAttachment(id, 'alpha.txt');
  assert.ok(gone.ok, gone.reason);
  assert.deepEqual((J(id).attachments ?? []).map(a => a.name), ['beta.txt']);
  assert.deepEqual(J(id).brief!.attached!.files!.map(f => f.name), ['beta.txt'], 'the brief no longer names it');
  assert.deepEqual([J(id).brief!.attached!.count, J(id).brief!.attached!.bytes], [1, 3]);
  assert.doesNotMatch(J(id).goal, /alpha\.txt/, 'nor does the goal (the thread\'s Brief, what the crew reads)');
  assert.equal(J(id).goal, briefGoal(J(id).brief!), 'only the attached-files sentence changed');
  await commands.removeAttachment(id, 'beta.txt');
  assert.equal(J(id).brief!.attached, undefined, 'with none left, the brief says nothing about files');
  assert.doesNotMatch(J(id).goal, /attached/);
  const recordWithoutNames = { count: 2, bytes: 6 };
  assert.equal(withoutAttached(recordWithoutNames, 'alpha.txt'), recordWithoutNames, 'a record with no names is left as it is');
  setJobs([]);
});

/* ── issue 61: nothing is "waiting on you" while TAI's own start is still in flight ── */
await provesAsync({ claim: 'v688.gate0.no_untrue_line_at_start', id: 'v688.gate0.start_in_flight_is_not_waiting_on_ty', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'taiHub executor op start (startInFlight) → hubCommands.start setJobs emit → bridge.syncTaiHub → taiHubView' }, async () => {
  resetDispatcherForTests(); resetShortcutPrefsForTests(); resetTaiHubForTests(); resetHubBridgeForTests(); setDispatchInputsForTests(inputs); setJobs([]);
  setTaiHubHost({ commands, jobs: getJobs, subscribe: subscribeJobs, crew: () => ({ roles: crew() }), view: job => ({ phase: phaseOf(job), needs: needsYou([job], phaseOf).map(n => n.kind) }) });
  setCapabilitySwitch(HUB_CAPABILITY_ID, true); saveHubLimits({ perJobUsd: 1, perDayUsd: 3 });
  const said: string[] = [], queue = createJobQueue();
  let seen: string[] = []; const older = new Set<string>();
  const deps = { queue, say: async (t: string) => { said.push(t); return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }) };
  /* The bridge's own pass, at the moment the Hub announces the new job (inside the start command, before it returns).
     Only the job of the iteration under way is read: the jobs of earlier iterations are in `older`. */
  const off = subscribeJobs(() => { for (const j of taiHubJobs()) if (!older.has(j.id)) seen.push(taiHubView(j).line); void syncTaiHub(deps); });
  /* The wait "the plan landed" timed out twice on the CI Mac (run 46950412028) and passed later. Cause, found by running this
     path 25 times (it failed here too, and at 271955e3 before Gate L): the wait read the transient status 'planned'. TAI
     presses Go about 7 ms after the plan, and the run pauses for a verification decision (status 'stopped') soon after; when
     the 10 ms poll is late (timer coalescing on a loaded Mac) it never sees 'planned'. The plan having landed is now read
     from the plan's own event, which stays. Each of RUNS iterations has its own job; the rest of the case runs on the last. */
  const RUNS = 25, landedMs: number[] = [];
  try {
    for (let n = 1; n <= RUNS; n++) {
      seen = [];
      const t0 = Date.now();
      const s = await startFromWords(`Write me a short welcome note for new members and save it as a file. ${n}`, { turnId: `t${n}`, sessionId: `s${n}` });
      assert.ok(s.jobId, `iteration ${n} of ${RUNS}: ${s.text}`);
      const id = s.jobId!;
      try { await until(() => (J(id).events ?? []).some(e => e.type === 'plan.ready') || !!J(id).planFailure, 'the plan landed'); }
      catch (e) {
        const last = (J(id).log ?? []).map(l => `[${l.kind} +${l.at - t0}] ${l.text.slice(0, 160)}`).join(' / ') + ` || ownerStoppedAt=${J(id).ownerStoppedAt} consentAt=${J(id).consentAt} running=${isJobRunning(id)} events=${JSON.stringify((J(id).events ?? []).map((e: any) => e.type + (e.reason ? ':' + e.reason : '')))}`;
        const full = (J(id).log ?? []).map(l => `+${l.at - t0}ms [${l.kind}] ${l.text}`).join(' // ');
        throw new Error(`the plan landed: timed out (${(e as Error).message}) in iteration ${n} of ${RUNS}, ${Date.now() - t0} ms after that iteration's start; status=${J(id).status}; planFailure=${JSON.stringify(J(id).planFailure ?? null)}; planRequestHeld=${planRequestHeld(id)}; controller: busy=${isJobBusy(id)} planning=${isJobPlanning(id)}; last 10 log lines: ${last || '(none)'}; ownerStoppedAt=${J(id).ownerStoppedAt ?? null}; consentAt=${J(id).consentAt ?? null}; isJobRunning=${isJobRunning(id)}; FULL log (${(J(id).log ?? []).length} lines, at relative to iteration start): ${full || '(none)'}`);
      }
      landedMs.push(Date.now() - t0);
      await syncTaiHub(deps);
      assert.ok(seen.includes('Starting it in the Hub.'), `iteration ${n} of ${RUNS}: the in-flight moment was read (saw: ${[...new Set(seen)].join(' | ')})`);
      await until(() => !!J(id).consentAt, `iteration ${n} of ${RUNS}: TAI pressed Go inside the limits`);
      await until(() => !isJobRunning(id), `iteration ${n} of ${RUNS}: the run ended`, 8000);
      if (n < RUNS) { older.add(id); continue; }
      assert.ok(seen.includes('The crew is starting.'), `the moment after TAI's Go, before the run shows, was read too (saw: ${[...new Set(seen)].join(' | ')})`);
      assert.ok(seen.every(l => !/needs setting up/.test(l)), `never "needs setting up" (saw: ${[...new Set(seen)].join(' | ')})`);
      assert.ok(said.every(l => !/needs setting up|waiting on you: the job/i.test(l)), `nothing untrue was said: ${JSON.stringify(said)}`);
      assert.equal(J(id).name, `Write me a short welcome note for new…`, 'and TAI\'s job carries the short name (issue 62)');
    }
  } finally { off(); }
  const sorted = [...landedMs].sort((x, y) => x - y);
  console.log(`v688-gate0 start-to-plan: ${landedMs.length} runs, min ${sorted[0]} ms, median ${sorted[Math.floor(sorted.length / 2)]} ms, max ${sorted[sorted.length - 1]} ms`);
  await until(() => getJobs().every(j => !isJobRunning(j.id) && !isJobPlanning(j.id)), 'settled', 8000);
  resetTaiHubForTests(); resetHubBridgeForTests(); setJobs([]);
});

/* ── issue 71: Ty's own acceptance does not leave a "1" on Mini TAI ── */
proves({ claim: 'v688.gate0.badge_clears_on_accept', id: 'v688.gate0.accepted_hub_row_is_seen', evidence: 'production-behavior', sourceRef: 'jobs/queue.ts mirror → jobs/client.ts unseenJobs (TaiJobsBadge)' }, () => {
  const queue = createJobQueue();
  const row = (state: 'running' | 'waiting-on-you' | 'done') => queue.mirror({ id: hubRowId('j1'), kind: 'hub', title: 'Hub job: Coin flip', state, progress: state, createdAt: 1, hub: { jobId: 'j1' } }, () => {});
  row('running'); assert.equal(unseenJobs(queue), 0);
  row('waiting-on-you'); assert.equal(unseenJobs(queue), 1, 'a result waiting for Ty counts');
  row('done'); assert.equal(unseenJobs(queue), 0, 'once Ty accepted it in the Hub the badge clears');
  row('done'); assert.equal(unseenJobs(queue), 0);
});

/* ── issues 66 and 67: the hub-tai probe's numbers ── */
proves({ claim: 'v688.gate0.probe_numbers', id: 'v688.gate0.one_reply_per_sentence_and_the_plan_estimate_alone', evidence: 'production-behavior', sourceRef: 'controls/speed.ts noteTurnSpeed; hubProbeRows.taiRow estimateCents' }, () => {
  resetHubSpeedForTests();
  const turn = (end: number, sound: number) => ({ mode: 'qwen-apple', stages: { speechEnd: end, firstAudioOut: sound }, waits: [{ name: 'routing-decision', ms: 2306, phase: 'before-routing' as const }] }) as never;
  assert.equal(noteTurnSpeed(turn(10_000, 17_400), true), true, 'the reply to Ty\'s sentence');
  assert.equal(noteTurnSpeed(turn(10_000, 60_000), true), false, 'a job update later, recorded against the same end of speech, is not a reply');
  assert.equal(noteTurnSpeed(turn(10_000, 92_000), true), false);
  assert.deepEqual([hubSpeedRow().soundOnTurns, hubSpeedRow().soundOnMedianMs], [1, 7400]);
  assert.equal(noteTurnSpeed(turn(120_000, 123_000), true), true, 'his next sentence counts');
  resetHubSpeedForTests();
  const job = { tai: { startedAt: 1 }, totalUsd: 0.162, thread: [], brief: undefined, tasks: [] } as unknown as HubJob;
  const row = taiRow(job, { hubOn: true, perJobUsd: 2, perDayUsd: 3, todayUsd: 0.162, refusedWhileOff: 0, phase: 'accepted', estimateUsd: 0.27,
    stats: { startedSwitchOn: true, startedLimitsSet: true, relayed: 0, carried: 0, spoken: 0, fromFact: 0, goByTai: 1, carriedIds: [] } });
  assert.equal(row.estimateCents, 27, 'the plan\'s estimate, not the estimate plus what the job had already cost (43)');
  assert.equal(row.estimateInsidePerJob, true);
});

/* ── issue 51: the Gemini retention line promises no delete Google does not offer ── */
proves({ claim: 'v688.gate0.gemini_words', id: 'v688.gate0.gemini_line_promises_no_interaction_delete', evidence: 'production-behavior', sourceRef: 'remoteLaneAdmission.laneRetentionLine (consent sheet retention)' }, () => {
  const line = laneRetentionLine('gemini-antigravity');
  assert.doesNotMatch(line, /deletes the stored interactions/, 'no promise to delete a stored interaction');
  assert.match(line, /LocAI deletes the agent environment when it retires it\./);
  assert.match(line, /lists no delete for a stored interaction, so LocAI cannot promise to delete those/);
  assert.match(laneRetentionLine('openai-shell'), /LocAI deletes each stored response once it has the result/, 'the other lanes are unchanged');
});

/* ── issue 52: Claude Sonnet 5.5 cache reads at $0.10 per million ── */
proves({ claim: 'v688.gate0.sonnet55_cache_read', id: 'v688.gate0.sonnet_5_5_cache_read_is_ten_cents', evidence: 'production-behavior', sourceRef: 'exactModelContracts claude-sonnet-5-5 pricing.cachedInput; anthropic.claudeCacheReadMultiplier' }, () => {
  const c = EXACT_MODEL_CONTRACTS.find(x => x.model === 'claude-sonnet-5-5')!.pricing;
  assert.equal(c.cachedInput, 0.10, 'Anthropic pricing table, read 2026-11-19');
  assert.equal(claudeCacheReadMultiplier('claude-sonnet-5-5'), 0.05);
  assert.equal(claudeCacheReadMultiplier('claude-sonnet-5'), 0.1, 'Sonnet 5 stays at $0.20 on $2');
  assert.equal(claudeCacheReadMultiplier('claude-opus-5-5'), 0.05);
});

/* ── issue 33: the rail's spend chip reads the open job (a store of one id) ── */
proves({ claim: 'v688.gate0.rail_spend_open_job', id: 'v688.gate0.open_hub_job_store', evidence: 'production-behavior', sourceRef: 'hubOpenJob.setOpenHubJob / getOpenHubJob / subscribeOpenHubJob' }, () => {
  let told = 0; const off = subscribeOpenHubJob(() => { told++; });
  setOpenHubJob('a'); setOpenHubJob('a'); setOpenHubJob('b'); setOpenHubJob(null);
  off();
  assert.equal(told, 3, 'told only when the open job changes');
  assert.equal(getOpenHubJob(), null);
});

/* ── plan item 17: screen freezes during a job, counted and never judged ── */
proves({ claim: 'v688.gate0.screen_freezes', id: 'v688.gate0.long_tasks_counted_in_the_job_window', evidence: 'production-behavior', sourceRef: 'perf/longTasks.ts → hubProbeRows.buildRow / taiRow (longTasks, longTaskWorstMs)' }, () => {
  resetLongTasksForTests();
  assert.equal(longTasksBetween(0, Date.now()), null, 'nothing measured is not "no freezes"');
  let cb: ((l: { getEntries(): unknown[] }) => void) | null = null; const observed: string[] = [];
  class FakeObserver { static supportedEntryTypes = ['longtask', 'long-animation-frame']; constructor(f: (l: { getEntries(): unknown[] }) => void) { cb = f; } observe(o: { type: string }) { observed.push(o.type); } disconnect() {} }
  watchLongTasks({ PerformanceObserver: FakeObserver, performance: { timeOrigin: 1_000_000 } });
  /* v6.8.8 Gate 0b (item 4): the same observer also takes Long Animation Frames, for what was running; the counts below
     are still the browser's own Long Tasks. */
  assert.deepEqual(observed, ['longtask', 'long-animation-frame'], 'the browser\'s own Long Tasks (and, for attribution only, Long Animation Frames)');
  cb!({ getEntries: () => [{ startTime: 100, duration: 49 }, { startTime: 200, duration: 120 }, { startTime: 5_000, duration: 659 }, { startTime: 90_000, duration: 300 }] });
  assert.deepEqual(longTasksBetween(1_000_000, 1_010_000), { count: 2, worstMs: 659 }, 'work under 50 ms is not a long task; only the window counts');
  noteLongTask({ startTime: 0, duration: Number.NaN }, 0);
  const job = { id: 'j', tasks: [], roles: [], events: [], thread: [] } as unknown as HubJob;
  const b = buildRow(job, null, null, false, longTasksBetween(1_000_000, 1_010_000));
  assert.deepEqual([b.longTasks, b.longTaskWorstMs], [2, 659]);
  const t = taiRow(null, { hubOn: false, perJobUsd: null, perDayUsd: null, todayUsd: 0, refusedWhileOff: 0, phase: '', estimateUsd: null, stats: { startedSwitchOn: false, startedLimitsSet: false, relayed: 0, carried: 0, spoken: 0, fromFact: 0, goByTai: 0, carriedIds: [] } });
  assert.deepEqual([t.longTasks, t.longTaskWorstMs], [0, 0], 'no job: zero, as the other counts');
  assert.ok(Object.values(b).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers and flags only');
  resetLongTasksForTests();
});

finishEvidenceSuite('v6.8.8 Gate 0 · short job names, a removed file leaves the brief, nothing untrue at start, the probe\'s numbers, the badge, Gemini words, the Sonnet 5.5 cache rate, the open job, screen freezes · $0');
