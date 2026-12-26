// v6.8.8.12 session 1, A3: "Needs Ty" is one list (utils/needsTy.ts). The bus; what the Hub puts there through its real job store
// (hubNeeds.ts); an action waiting on its card (the real dispatcher); bookings and automations' held actions through the real clients
// on scripted transports; one notice while he is not looking, and a click that opens the exact thing; and the Hub's screen keeping an
// open request made before its jobs are read. The native stand-in takes its operations from the launcher's own list. $0.
import '../support/setup';
import { cancelAllApprovals, cancelApprovalsFor, getPendingApprovals, requestToolApproval, settleApproval } from '../../src/utils/toolApproval';
import { strict as assert } from 'node:assert';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { emitNeed, clearNeed, syncNeeds, activeNeeds, subscribeNeeds, noticeIdOf, targetOfNotice, resetNeedsForTests, type NeedInput } from '../../src/utils/needsTy';
import { watchHubNeeds } from '../../src/utils/hubNeeds';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { setOpenHubJob, getOpenHubJob } from '../../src/utils/hubOpenJob';
import { requestOpenHubJob, peekOpenHubJobRequest } from '../../src/utils/tai/controls/seam';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, type ApprovalAnswer } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import * as standing from '../../src/utils/tai/standing/client';
import * as triggers from '../../src/utils/tai/triggers/client';
import { watchNeedsForNotices, startStanding, forgetStandingPrefs, type StandingHost } from '../../src/utils/tai/standing/live';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setNotifyActivityForTests } from '../../src/utils/tai/standing/notifyActivity';
import { BOOKING_STATES } from '../../scripts/tai-standing/booking.mjs';
import { operationsOf } from '../../scripts/tai-native/native-operations.mjs';
import { heldEngine, role, until, connections } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const E = 'production-behavior' as const;
const need = (id: string, over: Partial<NeedInput> = {}): NeedInput => ({ id, kind: 'hub-decision', urgency: 'now', line: `${id} waits.`, target: { space: 'hub', view: 'hub', id }, ...over });
const ids = () => activeNeeds().map(n => n.id);
const turns = async (n = 5) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)); };

proves({ claim: undefined as never, id: 'v68812.a3.the_list_says_each_thing_once_in_order', evidence: E, sourceRef: 'utils/needsTy.ts' }, () => {
  resetNeedsForTests();
  let told = 0; const offBad = subscribeNeeds(() => { throw new Error('a bad reader'); }); const off = subscribeNeeds(() => { told++; });
  const empty = activeNeeds();
  emitNeed(need('a', { urgency: 'soon', at: 1 }));
  const one = activeNeeds();
  assert.notEqual(one, empty); assert.equal(told, 1, 'a reader that throws stops nobody');
  emitNeed(need('a', { urgency: 'soon' })); clearNeed('nothing'); syncNeeds('hub:', []);
  assert.equal(activeNeeds(), one, 'the same list until something changes'); assert.equal(told, 1, 'said twice is once');
  emitNeed(need('b', { at: 3 })); emitNeed(need('c', { at: 2 })); emitNeed(need('d', { urgency: 'soon', at: 0 }));
  assert.deepEqual(ids(), ['c', 'b', 'd', 'a'], '"now" before "soon", then the one that has waited longest');
  emitNeed(need('a', { urgency: 'soon', line: 'New words.' }));
  assert.deepEqual([activeNeeds().at(-1)!.line, activeNeeds().at(-1)!.at], ['New words.', 1], 'new words replace the old; it keeps when it began');
  resetNeedsForTests();
  emitNeed(need('hub:j1:plan')); emitNeed(need('booking:b1', { kind: 'booking' }));
  syncNeeds('hub:', [need('hub:j2:plan')]);
  assert.deepEqual(ids().sort(), ['booking:b1', 'hub:j2:plan'], 'a source clears only its own');
  clearNeed('hub:j2:plan'); assert.deepEqual(ids(), ['booking:b1']);
  off(); offBad(); resetNeedsForTests();
});

proves({ claim: undefined as never, id: 'v68812.a3.a_notice_id_finds_its_thing_also_after_a_reload', evidence: E, sourceRef: 'utils/needsTy.ts noticeIdOf / targetOfNotice' }, () => {
  resetNeedsForTests();
  emitNeed(need('booking:b1', { kind: 'booking', target: { space: 'hub', view: 'tai-today', id: 'b1' } }));
  assert.deepEqual(targetOfNotice(noticeIdOf({ id: 'booking:b1' })), { space: 'hub', view: 'tai-today', id: 'b1' });
  resetNeedsForTests();
  assert.deepEqual(targetOfNotice('need-hub:job_ab12_cd:plan'), { space: 'hub', view: 'hub', id: 'job_ab12_cd' });
  for (const other of ['need-booking:b1', 'need-approval:act-1', 'speakup-model:x', 'hub:job_1:plan', 'cal:e1']) assert.equal(targetOfNotice(other), null, other);
});

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small thing.', { output: 'job', reviewPolicy: 'final-output' } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, ...over };
}
const patch = (id: string, over: Partial<HubJob>) => setJobs(prev => prev.map(j => (j.id === id ? { ...j, ...over } : j)));
/* watchHubNeeds(0) reads again on the next timer turn after a change */
const looked = () => turns();
const working = (name: string, over: Partial<HubJob> = {}) => job(name, { status: 'planning', tasks: [task('A')], ...over });

await provesAsync({ claim: undefined as never, id: 'v68812.a3.the_hub_says_what_waits_and_takes_it_back_when_answered', evidence: E, sourceRef: 'utils/hubNeeds.ts watchHubNeeds ← hub.subscribeJobs ← hubShell.needsYou' }, async () => {
  resetNeedsForTests();
  const asked = job('Asked', { status: 'running', consentAt: 1, tasks: [task('A', { status: 'doing' })], thread: [{ id: 'q1', at: 1, kind: 'question', roleId: 'w', taskId: 'A', text: 'Which colour?', status: 'open' }] as never });
  const plan = job('Planned', { status: 'planned', tasks: [task('A')] });
  const result = job('Result', { status: 'done', consentAt: 1, tasks: [task('A', { status: 'done' })], finalReview: { artifactIds: ['a1'], at: 1 } as never });
  setJobs([asked, plan, result]);
  const stop = watchHubNeeds(0);
  const by = () => Object.fromEntries(activeNeeds().map(n => [n.id, [n.kind, n.urgency, n.line, n.target.id]]));
  assert.deepEqual(by()[`hub:${asked.id}:question`], ['hub-decision', 'now', '“Asked” has a question for you.', asked.id]);
  assert.deepEqual(by()[`hub:${plan.id}:plan`], ['hub-decision', 'now', '“Planned” has a plan ready for your Go.', plan.id]);
  assert.deepEqual(by()[`hub:${result.id}:result`], ['hub-finished', 'soon', '“Result” has a result ready for your review.', result.id]);
  assert.equal(activeNeeds().length, 3);
  patch(asked.id, { thread: [] }); patch(plan.id, { status: 'planning' }); patch(result.id, { finalReview: undefined });
  await until(() => !activeNeeds().some(n => /:(question|plan|result)$/.test(n.id)), 'all three were answered');
  assert.ok(!ids().includes(`hub:${result.id}:finished`), 'one he judged is not announced as finished');
  stop();
  assert.deepEqual(ids(), [], 'the watcher leaving takes the Hub\'s needs with it');
});

await provesAsync({ claim: undefined as never, id: 'v68812.a3.a_job_that_ends_by_itself_is_announced_until_he_opens_it', evidence: E, sourceRef: 'utils/hubNeeds.ts finished' }, async () => {
  resetNeedsForTests(); setOpenHubJob(null);
  const mine = working('Mine'), hers = working('Hers', { tai: { at: 1 } as never }), old = job('Old', { status: 'done', consentAt: 1, tasks: [task('A', { status: 'done' })] });
  const rejected = working('Rejected'), watched = working('Watched');
  setJobs([mine, hers, old, rejected, watched]);
  const stop = watchHubNeeds(0);
  setOpenHubJob(watched.id); await looked();
  for (const j of [mine, hers, watched]) patch(j.id, { status: 'done' });
  patch(rejected.id, { status: 'done', objectiveDisposition: 'rejected' });
  await until(() => ids().includes(`hub:${mine.id}:finished`), 'his job ended');
  await looked();
  assert.deepEqual(ids(), [`hub:${mine.id}:finished`], 'not hers, not one already done at start, not one rejected, not the one he has open');
  assert.deepEqual([activeNeeds()[0]!.kind, activeNeeds()[0]!.line], ['hub-finished', '“Mine” is finished.']);
  setOpenHubJob(mine.id);
  await until(() => !ids().length, 'opened');
  setOpenHubJob(null); await looked();
  assert.deepEqual(ids(), [], 'opened once is enough');
  stop();
});

const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: operationsOf(id), readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { permission: { calendar: 'granted' } })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });

// v6.9 s1 (rule 19): the card itself says that it waits (toolApproval.ts), under its own id, whoever raised it; the dispatcher says nothing of its own.
await provesAsync({ claim: undefined as never, id: 'v68812.a3.an_action_on_its_card_needs_him_until_the_wait_ends', evidence: E, sourceRef: 'toolApproval.ts requestToolApproval, settleApproval, cancelApprovalsFor, cancelAllApprovals; capabilities/dispatch.ts' }, async () => {
  resetNeedsForTests();
  const ends: Array<[string, (a: { id: string; stop: AbortController }) => void, string]> = [
    ['yes', a => settleApproval(a.id, { approved: true, args: {} }), 'ran'],
    ['no', a => settleApproval(a.id, { approved: false, args: {} }), 'declined'],
    ['its chat closing', () => cancelApprovalsFor('tai-local'), 'declined'],
    ['everything closing', () => cancelAllApprovals(), 'declined'],
    ['Stop', a => a.stop.abort(), 'cancelled'],
  ];
  for (const [what, end, status] of ends) {
    resetDispatcherForTests(); setDispatchInputsForTests(inputs);
    const stop = new AbortController();
    const run = dispatchCapability({ id: 'sense.calendar.create', args: { title: `Lunch ${what}`, start: '2026-11-05T12:00:00Z', end: '2026-11-05T13:00:00Z' }, requestedBy: 'owner-intent', signal: stop.signal,
      approve: async () => ({ approved: (await requestToolApproval({ name: 'tai_new_event', args: {}, provider: 'tai-local', providerLabel: 'TIA · your calendar', signal: stop.signal })).approved }), exec: async () => ({ value: { created: true } }) })
      .then(o => o.status, () => 'threw');
    await until(() => getPendingApprovals().length === 1, `the card for ${what}`);
    const card = getPendingApprovals()[0]!, [n] = activeNeeds();
    assert.deepEqual(ids(), [`approval:${card.id}`], `${what}: once, under the card's own id`);
    assert.deepEqual([n!.kind, n!.urgency, n!.target.view, n!.at], ['approval', 'now', 'tai-companion', card.at]);
    assert.equal(n!.line, 'TIA · your calendar: “new event” waits for your yes.');
    end({ id: card.id, stop });
    assert.equal(await run, status, what);
    assert.deepEqual(ids(), [], `cleared after ${what}`);
  }
  resetDispatcherForTests(); setDispatchInputsForTests(null);
  // Another chat's card waits for him too; it is answered in that chat, not on her page.
  const other = requestToolApproval({ name: 'generate_image', args: {}, provider: 'gpt', providerLabel: 'GPT' });
  assert.deepEqual(activeNeeds().map(n => [n.line, n.target.view]), [['GPT: “generate image” waits for your yes.', '']]);
  cancelApprovalsFor('gpt'); assert.equal((await other).approved, false); assert.deepEqual(ids(), []);
});

const json = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;

await provesAsync({ claim: undefined as never, id: 'v68812.a3.a_booking_waits_in_each_waiting_state_and_the_answer_settles_it', evidence: E, sourceRef: 'standing/client.ts noted() ← standing/needs.ts bookingNeed; states from scripts/tai-standing/booking.mjs' }, async () => {
  resetNeedsForTests();
  const waiting = ['asking', 'step', 'needs', 'sign-in', 'changed', 'payment'];
  let state = 'reserved';
  const booking = (s = state, id = 'b1') => ({ id, state: s, site: 'parkrdu', siteName: '' });
  standing.setStandingTransportForTests((async (url: string) => json(String(url).includes('/bookings') ? { bookings: [booking()] } : { ok: true, booking: booking() })) as typeof fetch);
  try {
    for (const s of BOOKING_STATES as readonly string[]) {
      state = s; await standing.bookingGet('b1');
      assert.deepEqual(ids(), waiting.includes(s) ? ['booking:b1'] : [], s);
      if (waiting.includes(s)) {
        assert.match(activeNeeds()[0]!.line, /^The booking at ParkRDU /);
        assert.deepEqual(activeNeeds()[0]!.target, { space: 'hub', view: 'tai-today', id: 'b1' });
      }
    }
    for (const s of waiting) {
      state = s; await standing.bookingsList(); assert.deepEqual(ids(), ['booking:b1'], `list: ${s}`);
      state = 'reserved'; await standing.bookingYes('b1', 'd'); assert.deepEqual(ids(), [], `answered: ${s}`);
    }
    state = 'asking'; await standing.bookingStart({ errandId: 'e', in: 'x', out: 'y' }); assert.deepEqual(ids(), ['booking:b1']);
    state = 'stopped'; await standing.bookingStop('b1'); assert.deepEqual(ids(), []);
    emitNeed(need('booking:gone', { kind: 'booking' })); state = 'asking'; await standing.bookingsList();
    assert.deepEqual(ids(), ['booking:b1'], 'the list is all of them');
  } finally { standing.setStandingTransportForTests(null); }
});

await provesAsync({ claim: undefined as never, id: 'v68812.a3.an_automations_held_action_waits_until_answered_or_expired', evidence: E, sourceRef: 'triggers/client.ts triggersView / claim / resolve ← standing/needs.ts' }, async () => {
  resetNeedsForTests();
  const NOW = 1_000_000;
  const p = (id: string, over: Record<string, unknown> = {}) => ({ id, name: 'Morning', title: 'Make a reminder', at: 5, status: 'waiting', expiresAt: NOW + 1, ...over });
  let pending = [p('p1'), p('p2'), p('old', { expiresAt: NOW }), p('done', { status: 'approved' })];
  triggers.setTriggersTransportForTests((async (url: string) => json(String(url).endsWith('/triggers') ? { triggers: [], runs: [], pending, loadError: null, now: NOW } : { ok: true, pending: p('p1') })) as typeof fetch);
  try {
    await triggers.triggersView();
    assert.deepEqual(ids().sort(), ['trigger:p1', 'trigger:p2'], 'waiting and not expired');
    assert.deepEqual([activeNeeds()[0]!.line, activeNeeds()[0]!.kind, activeNeeds()[0]!.urgency, activeNeeds()[0]!.at], ['Morning: Make a reminder waits for your approval.', 'trigger', 'soon', 5]);
    await triggers.claimTriggerPending('p1', 'approved'); assert.deepEqual(ids(), ['trigger:p2']);
    await triggers.resolveTriggerPending('p2', 'declined'); assert.deepEqual(ids(), []);
    pending = [p('p3')]; await triggers.triggersView(); assert.deepEqual(ids(), ['trigger:p3']);
    pending = [p('p3', { expiresAt: NOW - 1 })]; await triggers.triggersView(); assert.deepEqual(ids(), [], 'expired');
  } finally { triggers.setTriggersTransportForTests(null); }
});

/* ── notices ── */
class FakeNotification { static permission = 'granted'; static made: FakeNotification[] = []; onclick: (() => void) | null = null; constructor(_t: string, readonly o: { body: string }) { FakeNotification.made.push(this); } close() { /* test */ } }
const g = globalThis as { Notification?: unknown }; g.Notification = FakeNotification;
const shown: Array<{ id: string; body: string }> = [];
function rig(o: { speakUp?: string; quietHours?: unknown; native?: boolean; clicks?: () => string[] } = {}) {
  shown.length = 0; FakeNotification.made.length = 0;
  standing.setStandingTransportForTests((async (url: string) => {
    const path = String(url).replace('/launcher/tai/standing/', '');
    if (path === 'prefs') return json({ seeApps: true, speakUp: o.speakUp ?? 'important', quietHours: o.quietHours ?? null });
    if (path.startsWith('notify/clicks')) return json({ clicks: (o.clicks?.() ?? []).map(id => ({ id, at: 1 })) });
    return json({});
  }) as typeof fetch);
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const b = JSON.parse(String(init!.body)) as { module: string; op: string; args: { id: string; body: string } };
    /* a stand-in obeys the real gate: an operation the launcher's list does not have is refused */
    const ok = o.native !== false && operationsOf(b.module).includes(b.op);
    if (ok && b.op === 'show') shown.push({ id: b.args.id, body: b.args.body });
    return new Response(`${JSON.stringify(ok ? { t: 'result', result: { shown: true }, receipt: { callId: 'c' } } : { t: 'error', code: 'failed', message: 'no' })}\n`, { status: 200 });
  }) as typeof fetch);
  setNotifyActivityForTests({ append: async () => {}, note: async () => {}, verify: async () => {} });
  forgetStandingPrefs(); resetNeedsForTests();
}
const rigOff = () => { standing.setStandingTransportForTests(null); setNativeTransportForTests(null); setNotifyActivityForTests(null); };
const opened: string[] = [];
const host = (): StandingHost => ({ say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null,
  openToday: () => { opened.push('today'); }, openNeed: t => { opened.push(`${t.view}:${t.id}`); } });
const hubNeed = (jobId: string, kind = 'plan') => need(`hub:${jobId}:${kind}`, { line: `“${jobId}” waits.`, target: { space: 'hub', view: 'hub', id: jobId } });

await provesAsync({ claim: undefined as never, id: 'v68812.a3.one_notice_only_while_he_is_not_looking_and_none_when_off_quiet_or_hers', evidence: E, sourceRef: 'standing/live.ts watchNeedsForNotices → notify' }, async () => {
  let looking = true;
  const watch = () => watchNeedsForNotices(host(), { afterMs: 0, looking: () => looking, hers: id => id === 'job_hers' });
  rig(); let off = watch();
  emitNeed(hubNeed('job_1')); await turns(); assert.deepEqual(shown, [], 'he is looking');
  looking = false; emitNeed(hubNeed('job_2')); await until(() => shown.length === 1, 'the notice');
  assert.deepEqual(shown[0], { id: 'need-hub:job_2:plan', body: '“job_2” waits.' });
  emitNeed(hubNeed('job_hers')); emitNeed(need('booking:b', { kind: 'booking' })); emitNeed(need('approval:a', { kind: 'approval' }));
  emitNeed({ ...hubNeed('job_2'), line: 'Other words.' }); await turns(10);
  assert.equal(shown.length, 1, 'once each; not one she started; only the Hub\'s');
  clearNeed('hub:job_2:plan'); emitNeed(hubNeed('job_2')); await until(() => shown.length === 2, 'answered, then needed again');
  clearNeed('hub:job_2:plan'); emitNeed(hubNeed('job_3')); clearNeed('hub:job_3:plan'); await turns(10);
  assert.equal(shown.length, 2, 'answered before the wait ran out: nothing');
  off(); rigOff();

  const at = (min: number) => { const d = new Date(Date.now() + min * 60_000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  for (const held of [{ speakUp: 'off' }, { quietHours: { start: at(-120), end: at(120) } }]) {
    rig(held); off = watch(); emitNeed(hubNeed('job_4')); await turns(20);
    assert.deepEqual([shown, FakeNotification.made], [[], []], JSON.stringify(held));
    off(); rigOff();
  }
});

await provesAsync({ claim: undefined as never, id: 'v68812.a3.a_click_opens_the_exact_job_and_any_other_click_opens_today', evidence: E, sourceRef: 'standing/live.ts browserNotify onclick; startStanding pollClicks → openNotice → host.openNeed' }, async () => {
  opened.length = 0;
  rig({ native: false }); let off = watchNeedsForNotices(host(), { afterMs: 0, looking: () => false });
  emitNeed(hubNeed('job_9')); await until(() => FakeNotification.made.length === 1, 'the browser notice');
  FakeNotification.made[0]!.onclick!();
  assert.deepEqual(opened, ['hub:job_9']);
  off(); rigOff();
  /* the launcher's kept clicks: the last one, also from a notice older than this page (nothing in the list) */
  for (const [clicks, want] of [[['need-hub:job_7:result'], 'hub:job_7'], [['need-hub:job_7:result', 'cal:e1'], 'today'], [['speakup-model:x'], 'today'], [['need-approval:act-1'], 'today']] as const) {
    opened.length = 0; let left: string[] = [...clicks];
    rig({ clicks: () => left.splice(0) });
    const stop = startStanding(host(), { startDelayMs: 3_600_000, briefDelayMs: 3_600_000 });
    await until(() => opened.length === 1, `a click on ${clicks.join()}`);
    assert.deepEqual(opened, [want], clicks.join());
    stop(); rigOff();
  }
});

await provesAsync({ claim: undefined as never, id: 'v68812.a3.the_hub_keeps_an_open_request_made_before_its_jobs_are_read', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace take() ← controls/seam peekOpenHubJobRequest' }, async () => {
  setJobs([]); setOpenHubJob(null);
  const first = job('First job', { status: 'planned', tasks: [task('A')] }), wanted = job('Wanted job', { status: 'done', consentAt: 1, tasks: [task('A', { status: 'done' })] });
  requestOpenHubJob(wanted.id);
  const el = document.createElement('div'), rail = document.createElement('aside'); document.body.append(el, rail);
  const root = createRoot(el);
  await act(async () => root.render(createElement(HubWorkspace, { engine: heldEngine().deps, catalogs: { anthropic: [{ id: 'claude-sonnet-5-5' }] }, connections, settingsRailEl: rail, active: true } as never)));
  try {
    assert.equal(peekOpenHubJobRequest(), wanted.id, 'no jobs yet: kept');
    await act(async () => { setJobs([first, wanted]); });
    await act(async () => { await turns(); });
    assert.equal(peekOpenHubJobRequest(), null, 'taken');
    assert.equal(getOpenHubJob(), wanted.id, `the asked-for job is open (jobs: ${getJobs().map(j => j.name)})`);
    await act(async () => { requestOpenHubJob('job_that_is_gone'); await turns(); });
    assert.equal(peekOpenHubJobRequest(), null); assert.equal(getOpenHubJob(), wanted.id);
  } finally { await act(async () => root.unmount()); el.remove(); rail.remove(); }
});

finishEvidenceSuite('v6.8.8.12 s1 A3 · what needs Ty, said once, with the place to open · $0');
