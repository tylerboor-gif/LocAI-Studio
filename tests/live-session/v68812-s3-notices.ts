// v6.8.8.12 session 3, Gate 0 (0.1; Ty 12-23): a run of notices for old Hub jobs, beside the Save dialog of a backup. Protects: what
// already waits when the saved jobs are read, or when the notice watcher starts, is listed and never announced; a job that newly
// waits gets one notice for all its reasons, and no second one until they are all answered; a genuinely new reason on an old job does
// notify and its click opens that job; a page that only lost the keyboard (a Save sheet) is still "here" for AWAY_AFTER_MS, a hidden
// one is away at once. Real job store and watchers, the launcher's notification gate as a stand-in, the clock driven. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import { activeNeeds, emitNeed, clearNeed, noticeIdOf, targetOfNotice, resetNeedsForTests, type Need, type NeedInput } from '../../src/utils/needsTy';
import { lineOfNeeds } from '../../src/utils/tai/standing/todayTruth';
import { watchHubNeeds } from '../../src/utils/hubNeeds';
import { ensureJobsLoaded, setJobs, flushJobs, jobsReady, newJob, __reloadJobsForTests, type HubJob, type HubTask } from '../../src/utils/hub';
import * as standing from '../../src/utils/tai/standing/client';
import { watchNeedsForNotices, watchAttention, forgetStandingPrefs, AWAY_AFTER_MS, type StandingHost } from '../../src/utils/tai/standing/live';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setNotifyActivityForTests } from '../../src/utils/tai/standing/notifyActivity';
import { operationsOf } from '../../scripts/tai-native/native-operations.mjs';
import { role } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const E = 'production-behavior' as const;
const C = { claim: undefined as never, evidence: E };

/* ── the page: whether it is shown, and whether it holds the keyboard ── */
let visibility = 'visible', focused = true;
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => focused });
const blur = () => { focused = false; window.dispatchEvent(new Event('blur')); };
const focus = () => { focused = true; window.dispatchEvent(new Event('focus')); };
const page = (v: 'visible' | 'hidden', f = v === 'visible') => { visibility = v; focused = f; };

const turns = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };
const json = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
const shown: Array<{ id: string; body: string }> = [];
function rig() {
  shown.length = 0;
  standing.setStandingTransportForTests((async (url: string) => (String(url).endsWith('/prefs') ? json({ seeApps: true, speakUp: 'important', quietHours: null }) : json({}))) as typeof fetch);
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const b = JSON.parse(String(init!.body)) as { module: string; op: string; args: { id: string; body: string } };
    const ok = operationsOf(b.module).includes(b.op);
    if (ok && b.op === 'show') shown.push({ id: b.args.id, body: b.args.body });
    return new Response(`${JSON.stringify(ok ? { t: 'result', result: { shown: true }, receipt: { callId: 'c' } } : { t: 'error', code: 'failed', message: 'no' })}\n`, { status: 200 });
  }) as typeof fetch);
  setNotifyActivityForTests({ append: async () => {}, note: async () => {}, verify: async () => {} });
  forgetStandingPrefs(); resetNeedsForTests();
}
const rigOff = () => { standing.setStandingTransportForTests(null); setNativeTransportForTests(null); setNotifyActivityForTests(null); resetNeedsForTests(); page('visible'); };
const host = (): StandingHost => ({ say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => {}, openNeed: () => {} });
const need = (job: string, reason: string, says: string, over: Partial<NeedInput> = {}): NeedInput => ({ id: `hub:${job}:${reason}`, kind: 'hub-decision', urgency: 'now', line: `“${job}” ${says}.`, says, target: { space: 'hub', view: 'hub', id: job }, ...over });

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small thing.', { output: 'job', reviewPolicy: 'final-output' } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, ...over };
}
const patch = (id: string, over: Partial<HubJob>) => setJobs(prev => prev.map(j => (j.id === id ? { ...j, ...over } : j)));
const question = (id: string) => [{ id, at: 1, kind: 'question', roleId: 'w', taskId: 'A', text: 'Which colour?', status: 'open' }] as never;

proves({ ...C, id: 'v68812.s3.notices.several_reasons_of_one_thing_read_as_one_line', sourceRef: 'standing/todayTruth.ts lineOfNeeds' }, () => {
  const n = (says: string | undefined, line = `“Atlas” ${says}.`) => ({ ...need('Atlas', 'x', says ?? ''), says, line, at: 1 }) as Need;
  const a = n('has a plan ready for your Go'), b = n('waits for your decision on its checks'), c = n('has a question for you');
  assert.equal(lineOfNeeds([]), '');
  assert.equal(lineOfNeeds([a]), a.line);
  assert.equal(lineOfNeeds([a, b]), '“Atlas” has a plan ready for your Go and waits for your decision on its checks.');
  assert.equal(lineOfNeeds([a, b, c]), '“Atlas” has a plan ready for your Go, waits for your decision on its checks and has a question for you.');
  assert.equal(lineOfNeeds([a, n(a.says), n(undefined, 'No words.')]), a.line, 'said once, and a reason without words adds none');
});

/* ── what already waited ── */
await provesAsync({ ...C, id: 'v68812.s3.notices.jobs_waiting_at_the_first_read_are_listed_and_never_announced', sourceRef: 'utils/hubNeeds.ts watchHubNeeds (old) ← hub.jobsReady' }, async () => {
  await ensureJobsLoaded();
  const planned = job('Planned', { status: 'planned', tasks: [task('A')] });
  const both = job('Both', { status: 'planned', tasks: [task('A')], thread: question('q0') });
  setJobs([planned, both]); await flushJobs();
  rig(); page('hidden');
  const reading = __reloadJobsForTests();
  assert.equal(jobsReady(), false);
  const stopHub = watchHubNeeds(0), stopNotices = watchNeedsForNotices(host(), { afterMs: 0 });
  /* v6.8.8.13 s2: looked at on every turn until the read ends, however long that is. A fixed 20 turns raced it: on a busy Mac the jobs
     were already read by then, and the needs listed as they should be. */
  while (!jobsReady()) { assert.deepEqual(activeNeeds(), [], 'nothing is said before the jobs are read'); await new Promise(r => setImmediate(r)); }
  await reading;
  for (let i = 0; i < 20 && !activeNeeds().length; i++) await new Promise(r => setTimeout(r, 2));
  await turns();
  const ids = activeNeeds().map(n => n.id);
  assert.ok(ids.includes(`hub:${planned.id}:plan`), `listed: ${ids}`);
  assert.ok(activeNeeds().filter(n => n.target.id === both.id).length >= 1, 'the other one too');
  assert.ok(activeNeeds().every(n => n.old === true), 'all of them waited before');
  await new Promise(r => setTimeout(r, 5)); await turns();
  assert.deepEqual(shown, [], 'no notice, though LocAI is hidden');

  /* a later read keeps them old, and a genuinely new reason on one of them does notify */
  const before = activeNeeds().filter(n => n.target.id === planned.id).map(n => n.id);
  patch(planned.id, { thread: question('q1') });
  for (let i = 0; i < 40 && !shown.length; i++) await new Promise(r => setTimeout(r, 2));
  await turns();
  const its = activeNeeds().filter(n => n.target.id === planned.id), fresh = its.filter(n => !before.includes(n.id));
  assert.ok(fresh.length >= 1 && fresh.every(n => !n.old), `a new reason: ${its.map(n => n.id)}`);
  assert.equal(shown.length, 1, 'one notice for the job');
  assert.equal(shown[0]!.id, noticeIdOf(fresh[0]!));
  for (const n of its) assert.ok(shown[0]!.body.includes(n.says!), `${n.says} in ${shown[0]!.body}`);
  assert.equal(targetOfNotice(shown[0]!.id)!.id, planned.id, 'the click opens that job');
  resetNeedsForTests();
  assert.equal(targetOfNotice(shown[0]!.id)!.id, planned.id, 'also after a reload, when the list is empty');
  stopNotices(); stopHub(); rigOff();
});

await provesAsync({ ...C, id: 'v68812.s3.notices.a_job_that_newly_waits_gets_exactly_one', sourceRef: 'hubNeeds after the first read → watchNeedsForNotices' }, async () => {
  setJobs([]); rig(); page('hidden');
  const stopHub = watchHubNeeds(0), stopNotices = watchNeedsForNotices(host(), { afterMs: 0 });
  const j = job('Fresh', { status: 'planning', tasks: [task('A')] });
  setJobs([j]); await new Promise(r => setTimeout(r, 2)); await turns();
  assert.deepEqual(shown, []);
  patch(j.id, { status: 'planned' });
  for (let i = 0; i < 40 && !shown.length; i++) await new Promise(r => setTimeout(r, 2));
  await new Promise(r => setTimeout(r, 5)); await turns();
  assert.equal(shown.length, 1);
  assert.match(shown[0]!.body, /“Fresh” has a plan ready/);
  stopNotices(); stopHub(); setJobs([]); rigOff();
});

/* From here the clock is driven. */
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
const tick = async (ms: number) => { mock.timers.tick(ms); await turns(); };

await provesAsync({ ...C, id: 'v68812.s3.notices.what_waited_when_the_watcher_started_gives_none', sourceRef: 'standing/live.ts watchNeedsForNotices (seen)' }, async () => {
  rig(); page('hidden');
  emitNeed(need('j1', 'plan', 'has a plan ready for your Go'));
  emitNeed(need('j2', 'result', 'has a result ready', { kind: 'hub-finished' }));
  const off = watchNeedsForNotices(host(), { afterMs: 10 });
  await tick(100); await tick(AWAY_AFTER_MS * 2);
  assert.deepEqual(shown, []);
  off(); rigOff();
});

await provesAsync({ ...C, id: 'v68812.s3.notices.one_per_job_for_all_its_reasons_until_all_are_answered', sourceRef: 'standing/live.ts say() / told' }, async () => {
  rig(); page('hidden');
  const off = watchNeedsForNotices(host(), { afterMs: 10 });
  emitNeed(need('j', 'grant', 'needs its permission again'));
  emitNeed(need('j', 'decision', 'waits for your decision'));
  await tick(9); assert.deepEqual(shown, []);
  await tick(1);
  assert.deepEqual(shown, [{ id: 'need-hub:j:grant', body: '“j” needs its permission again and waits for your decision.' }]);
  emitNeed(need('j', 'question', 'has a question for you'));
  await tick(1000);
  assert.equal(shown.length, 1, 'a second reason while the first is unanswered says nothing');
  clearNeed('hub:j:grant'); await tick(1000);
  assert.equal(shown.length, 1, 'one of the two answered: what he was told of still waits');
  clearNeed('hub:j:decision'); clearNeed('hub:j:question'); await tick(100);
  assert.equal(shown.length, 1);
  emitNeed(need('j', 'question', 'has a question for you')); await tick(10);
  assert.equal(shown.length, 2, 'all answered, then needed again');
  assert.equal(shown[1]!.body, '“j” has a question for you.');
  /* "until that is answered": a reason that came meanwhile is said once what he was told of is answered */
  emitNeed(need('j', 'plan', 'has a plan ready for your Go')); await tick(100); assert.equal(shown.length, 2);
  clearNeed('hub:j:question'); await tick(10);
  assert.deepEqual(shown[2], { id: 'need-hub:j:plan', body: '“j” has a plan ready for your Go.' });
  assert.equal(shown.length, 3);
  /* an old waiting job with a new reason: the new one leads and names the click */
  emitNeed(need('o', 'plan', 'has a plan ready for your Go', { old: true }));
  await tick(100); assert.equal(shown.length, 3, 'old alone');
  emitNeed(need('o', 'stop', 'has stopped')); await tick(10);
  assert.deepEqual(shown[3], { id: 'need-hub:o:stop', body: '“o” has stopped and has a plan ready for your Go.' });
  assert.equal(targetOfNotice(shown[3]!.id)!.id, 'o');
  off(); rigOff();
});

proves({ ...C, id: 'v68812.s3.notices.away_only_after_the_whole_grace_time_without_a_break', sourceRef: 'standing/live.ts watchAttention' }, () => {
  let now = 500;
  page('visible');
  const a = watchAttention({ awayMs: 5_000, now: () => now });
  assert.equal(a.where(), 'here');
  blur(); assert.deepEqual(a.where(), { settlesInMs: 5_001 });
  now += 3_000; assert.deepEqual(a.where(), { settlesInMs: 2_001 });
  now += 2_000; assert.deepEqual(a.where(), { settlesInMs: 1 }, 'at exactly awayMs it is not yet away');
  now += 1; assert.equal(a.where(), 'away');
  focus(); assert.equal(a.where(), 'here');
  blur(); now += 4_000; focus(); blur(); now += 4_000;
  assert.deepEqual(a.where(), { settlesInMs: 1_001 }, 'a focus between resets the count');
  focus(); page('hidden'); assert.equal(a.where(), 'away', 'hidden is away at once');
  a.stop();
  page('visible');
  const b = watchAttention({ now: () => now });
  blur(); assert.deepEqual(b.where(), { settlesInMs: AWAY_AFTER_MS + 1 }); b.stop(); page('visible');
});

await provesAsync({ ...C, id: 'v68812.s3.notices.a_save_dialog_is_not_leaving_locai', sourceRef: 'standing/live.ts watchNeedsForNotices ← watchAttention' }, async () => {
  rig(); page('visible');
  const off = watchNeedsForNotices(host(), { afterMs: 10, awayMs: 5_000 });
  /* the sheet takes the keyboard, then gives it back */
  blur(); emitNeed(need('s', 'plan', 'has a plan ready for your Go'));
  await tick(10); await tick(2_000); assert.deepEqual(shown, []);
  focus(); await tick(10_000);
  assert.deepEqual(shown, [], 'he was there: nothing');
  blur(); await tick(20_000); assert.deepEqual(shown, [], 'and it stays silent after that');
  focus();
  /* still unfocused past the grace time: one */
  blur(); emitNeed(need('t', 'plan', 'has a plan ready for your Go'));
  await tick(4_900); assert.deepEqual(shown, []);
  await tick(200); assert.equal(shown.length, 1);
  await tick(20_000); assert.equal(shown.length, 1);
  focus();
  /* hidden: at once */
  page('hidden'); emitNeed(need('u', 'plan', 'has a plan ready for your Go'));
  await tick(10); assert.equal(shown.length, 2);
  off(); rigOff();
});

mock.timers.reset();
finishEvidenceSuite('v6.8.8.12 s3 Gate 0 · one notice per job, none for what waited or for a Save dialog · $0');
