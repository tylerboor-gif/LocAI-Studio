// v6.8.6.3 Gate A §3.4 / §3.3 — the audit's hardening and the configure effect class. Fixture inputs and controlled
// executors only: no launcher, no model, no real calendar or Notes writes, $0.
//   A01  a chained queue per capability: three controlled executors (hold A, queue B and C, release A) never overlap;
//        policy/readiness are re-checked after the wait; a duplicate queued behind its original is stopped.
//   A03  every recordable action is journaled before it executes; three failed appends leave it durable, visible (turn
//        chip) and recoverable; recovery with restored storage records it once and never re-executes; a run left
//        "running" by a closed page is recorded as interrupted.
//   A04  unreadable or corrupt cloud settings fail closed (no cloud request); a saved choice is kept; Zero-egress refuses
//        every capability that would leave this Mac and stops cloud lanes under any prompt.
//   §3.3 configure: free, not recorded in TAI Activity, mic.choose reclassified.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, onCapabilityPhase2, setDuplicateGuard, capabilityQueueBusy, type Executor } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs, cloudBlockedReason } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { installCapabilityPhase2, duplicateKeyOf } from '../../src/utils/tai/capabilities/phase2';
import { pendingRecords, pendingSummary, recoverPendingActivity, resetPendingActivityForTests, INTERRUPTED_REASON } from '../../src/utils/tai/capabilities/pendingActivity';
import { recordingIssueFor, resetVerificationForTests } from '../../src/utils/tai/capabilities/verify';
import { recordsActivity, deriveApproval, EFFECT_POLICY } from '../../src/utils/tai/capabilities/policy';
import { declaredCapability } from '../../src/utils/tai/capabilities/declared';
import { withCloudLanes, createMacGptBrain, runCloudLane } from '../../src/utils/tai/brains/cloudLane';
import type { ActivityEntryInput } from '../../src/utils/tai/activity/client';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
let calendarReady = 'ready';
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], readiness: calendarReady, permission: { calendar: 'granted' } })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] },
  shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
const fresh = () => { resetDispatcherForTests(); resetShortcutPrefsForTests(); resetPendingActivityForTests(); resetVerificationForTests(); localStorage.removeItem('locai:tai:cloud-lanes:v1'); calendarReady = 'ready'; setDispatchInputsForTests(inputs); };
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const EVENT = { title: 'Dentist', start: '2026-11-05T09:00:00Z', end: '2026-11-05T10:00:00Z' };

/* ── A01 ── */
fresh();
await provesAsync({ claim: 'v6863.a01_dispatcher_queue', id: 'v6863.a01.three_waiters_max_concurrency_one', evidence: 'production-behavior', sourceRef: 'capabilities/dispatch.ts enterQueue (chained queue per capability id)' }, async () => {
  let active = 0, maxActive = 0; const order: string[] = []; const gates: Record<string, () => void> = {};
  const held = (name: string): Executor => async () => { active++; maxActive = Math.max(maxActive, active); order.push(`${name}-start`); await new Promise<void>(r => { gates[name] = r; }); order.push(`${name}-end`); active--; return { value: name }; };
  const run = (name: string) => dispatchCapability({ id: 'projects.files.list', args: { project: name }, requestedBy: 'owner-intent', exec: held(name) });
  const a = run('A'); await tick();
  const b = run('B'); const c = run('C'); await tick();
  assert.deepEqual(order, ['A-start'], 'B and C wait behind A');
  assert.equal(capabilityQueueBusy('projects.files.list'), true);
  gates.A(); await tick();
  assert.deepEqual(order, ['A-start', 'A-end', 'B-start'], 'when A finishes only B starts (before: B and C both woke and ran together)');
  gates.B(); await tick(); gates.C();
  const outs = await Promise.all([a, b, c]);
  assert.deepEqual(outs.map(o => o.status), ['ran', 'ran', 'ran']);
  assert.equal(maxActive, 1, 'maximum concurrency is exactly 1');
  assert.deepEqual(order, ['A-start', 'A-end', 'B-start', 'B-end', 'C-start', 'C-end'], 'arrival order');
  await tick(); assert.equal(capabilityQueueBusy('projects.files.list'), false, 'the queue empties');
});

fresh();
await provesAsync({ claim: 'v6863.a01_dispatcher_queue', id: 'v6863.a01.duplicate_queued_behind_original_is_stopped', evidence: 'production-behavior', sourceRef: 'dispatch.ts duplicate guard after the queue wait' }, async () => {
  // The guard sees the original once it has run (as the Activity Ledger lookup would). Both runs were approved up front.
  const created: string[] = []; let release: () => void = () => {};
  setDuplicateGuard((c, args) => created.includes(String(args.title)) ? { at: Date.now(), title: `“${args.title}”`, stillExists: true } : null);
  const exec: Executor = async (args) => { await new Promise<void>(r => { release = r; }); created.push(String(args.title)); return { value: { created: true } }; };
  const approve = async () => ({ approved: true });
  const a = dispatchCapability({ id: 'sense.calendar.create', args: EVENT, requestedBy: 'owner-intent', approve, exec });
  await tick();
  const b = dispatchCapability({ id: 'sense.calendar.create', args: EVENT, requestedBy: 'owner-intent', approve, exec });
  await tick(); release();
  const [ra, rb] = await Promise.all([a, b]);
  assert.equal(ra.status, 'ran');
  assert.equal(rb.status, 'duplicate', 'the duplicate check ran after the wait, so it saw the original');
  assert.deepEqual(created, ['Dentist'], 'one real create; no second write');
});

fresh();
await provesAsync({ claim: 'v6863.a01_dispatcher_queue', id: 'v6863.a01.recheck_after_wait_and_cancel_while_queued', evidence: 'production-behavior', sourceRef: 'dispatch.ts snapshotFor + refusalFor after the wait; abort while queued' }, async () => {
  let release: () => void = () => {};
  const a = dispatchCapability({ id: 'projects.files.list', args: { project: 'A' }, requestedBy: 'owner-intent', exec: async () => { await new Promise<void>(r => { release = r; }); return { value: 1 }; } });
  await tick();
  let bRan = false;
  const b = dispatchCapability({ id: 'projects.files.list', args: { project: 'B' }, requestedBy: 'owner-intent', exec: async () => { bRan = true; return { value: 2 }; } });
  const ctl = new AbortController(); let cRan = false;
  const c = dispatchCapability({ id: 'projects.files.list', args: { project: 'C' }, requestedBy: 'owner-intent', signal: ctl.signal, exec: async () => { cRan = true; return { value: 3 }; } });
  await tick();
  setCapabilitySwitch('projects.files.list', false);   // the owner switches it off while B and C wait
  ctl.abort();
  assert.equal((await c).status, 'cancelled', 'a cancelled waiter leaves at once');
  release();
  const rb = await b;
  assert.equal((await a).status, 'ran');
  assert.equal(rb.status, 'refused', 'B re-checked the switch after waiting'); assert.match(rb.reason, /switched off/);
  assert.equal(bRan, false); assert.equal(cRan, false);
});

/* ── A03 ── */
const entryOk = (calls: ActivityEntryInput[]) => async (e: ActivityEntryInput) => { calls.push(e); return { ...e } as never; };
fresh();
await provesAsync({ claim: 'v6863.a03_activity_guarantee', id: 'v6863.a03.three_failed_appends_then_recovery_records_once_without_reexecution', evidence: 'production-behavior', sourceRef: 'phase2.ts + pendingActivity.ts (journal before exec, unrecorded chip, recovery)' }, async () => {
  let storageDown = true, executed = 0; const appended: ActivityEntryInput[] = [];
  const append = async (e: ActivityEntryInput) => { if (storageDown) throw new Error('database is locked'); appended.push(e); return e as never; };
  const off = installCapabilityPhase2({ append, event: async () => ({}) as never, duplicate: async () => null, sleep: async () => {}, stillExists: undefined, remember: async () => null, recoverySweep: false });
  let seenInJournalDuringExec = false;
  const out = await dispatchCapability({ id: 'sense.calendar.create', args: EVENT, requestedBy: 'owner-intent', turnId: 'turn-1', approve: async () => ({ approved: true }),
    exec: async () => { executed++; seenInJournalDuringExec = pendingRecords().some(r => r.state === 'running' && r.entry.capabilityId === 'sense.calendar.create'); return { value: { created: true }, evidence: { eventId: 'ev-1' } }; } });
  assert.equal(out.status, 'ran'); assert.equal(seenInJournalDuringExec, true, 'the pending record was written BEFORE the action executed');
  await out.pendingVerification;
  assert.equal(appended.length, 0, 'three appends failed');
  const left = pendingRecords();
  assert.equal(left.length, 1); assert.equal(left[0].state, 'unrecorded'); assert.equal(left[0].entry.status, 'ran'); assert.match(left[0].lastError ?? '', /locked/);
  assert.equal(pendingSummary().unrecorded, 1, 'TAI Activity shows the banner count');
  assert.ok(recordingIssueFor('turn-1'), 'the turn shows “Not recorded yet” (never silent)');
  storageDown = false;
  const ids = await recoverPendingActivity(append);
  assert.deepEqual(ids, [out.activityId]); assert.equal(appended.length, 1); assert.equal(appended[0].id, out.activityId); assert.equal(appended[0].status, 'ran');
  assert.equal(executed, 1, 'recovery recorded it; the action was not executed again');
  assert.equal(pendingRecords().length, 0); assert.equal(pendingSummary().unrecorded, 0);
  assert.deepEqual(await recoverPendingActivity(append), [], 'a second recovery has nothing to do');
  off();
});

fresh();
await provesAsync({ claim: 'v6863.a03_activity_guarantee', id: 'v6863.a03.success_clears_and_interrupted_and_already_exists', evidence: 'production-behavior', sourceRef: 'pendingActivity.ts recoverPendingActivity' }, async () => {
  const appended: ActivityEntryInput[] = [];
  const off = installCapabilityPhase2({ append: entryOk(appended), event: async () => ({}) as never, duplicate: async () => null, sleep: async () => {}, stillExists: undefined, remember: async () => null, recoverySweep: false });
  const out = await dispatchCapability({ id: 'sense.calendar.create', args: EVENT, requestedBy: 'owner-intent', approve: async () => ({ approved: true }), exec: async () => ({ value: { created: true } }) });
  await out.pendingVerification;
  assert.equal(appended.length, 1); assert.equal(pendingRecords().length, 0, 'a recorded action leaves nothing pending');
  off();
  // A page closed mid-action: its record is RUNNING with another page id. Recovery records it as interrupted.
  const stale = { activityId: 'act-old-run-1', state: 'running', pageId: 'page-earlier', at: Date.now() - 60000, turnId: null, title: 'Save to Apple Notes', attempts: 0, lastError: null,
    entry: { ...appended[0], id: 'act-old-run-1', capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', status: 'ran' } };
  const already = { ...stale, activityId: 'act-old-done-2', state: 'ended', entry: { ...stale.entry, id: 'act-old-done-2', status: 'ran' } };
  localStorage.setItem('locai:tai:activity-pending:v1', JSON.stringify([stale, already]));
  const got: ActivityEntryInput[] = [];
  const ids = await recoverPendingActivity(async e => { if (e.id === 'act-old-done-2') throw new Error('That activity entry already exists; entries are never edited.'); got.push(e); return e as never; });
  assert.deepEqual(ids.sort(), ['act-old-done-2', 'act-old-run-1']);
  assert.equal(got.length, 1); assert.equal(got[0].status, 'uncertain', 'v6.8.6.6 Gate 2a: an unfinished attempt is recorded as uncertain'); assert.equal(got[0].reason, INTERRUPTED_REASON);
  assert.equal(pendingRecords().length, 0, '"already exists" counts as recorded');
});

/* ── A04 ── */
fresh();
await provesAsync({ claim: 'v6863.a04_cloud_fail_closed', id: 'v6863.a04.unreadable_settings_fail_closed_saved_choice_kept', evidence: 'production-behavior', sourceRef: 'cloudPrefs.ts loadCloudPrefs' }, async () => {
  assert.deepEqual(loadCloudPrefs(), { ...CLOUD_PREF_DEFAULTS }, 'never saved → the defaults');
  saveCloudPrefs({ appleCloud: false });
  assert.equal(loadCloudPrefs().appleCloud, false, 'an intentional saved choice is kept'); assert.equal(loadCloudPrefs().unreadable, undefined);
  for (const bad of ['{not json', '"text"', '[1,2]', JSON.stringify({ appleCloud: 'yes', autoEscalate: true, macgptShare: false })]) {
    localStorage.setItem('locai:tai:cloud-lanes:v1', bad);
    const p = loadCloudPrefs();
    assert.equal(p.appleCloud, false, `corrupt (${bad.slice(0, 12)}) → Apple Cloud off`); assert.equal(p.autoEscalate, false); assert.ok(p.unreadable);
    assert.ok(cloudBlockedReason(p));
  }
  const real = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); }, removeItem() {} } });
  try { const p = loadCloudPrefs(); assert.equal(p.appleCloud, false); assert.match(p.unreadable ?? '', /could not read/); }
  finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: real }); }
  localStorage.setItem('locai:tai:cloud-lanes:v1', '{bad');
  saveCloudPrefs({ appleCloud: true, autoEscalate: true });
  assert.equal(loadCloudPrefs().unreadable, undefined, 'saving a choice resolves the unreadable state');
});

const localBrain = (): TaiResponder & { calls: number } => { const b = { source: 'qwen-local' as const, label: 'local', streaming: false, model: { requested: 'x', resolved: 'x' }, calls: 0, async respond() { b.calls++; return 'local answer'; } }; return b as never; };
fresh();
await provesAsync({ claim: 'v6863.a04_cloud_fail_closed', id: 'v6863.a04.no_cloud_request_when_disabled_and_storage_fails', evidence: 'production-behavior', sourceRef: 'cloudLane.ts withCloudLanes/createMacGptBrain + dispatch.ts refusalFor' }, async () => {
  let shortcutRuns = 0;
  const run = (async () => { shortcutRuns++; return { outcome: 'ok', text: 'cloud answer', ms: 1, outputKind: 'text', outputBytes: 12 }; }) as never;
  const list = async () => ({ names: ['TAI Cloud', 'TAI ChatGPT'], folderMissing: false });
  saveCloudPrefs({ appleCloud: false });                        // cloud disabled by the owner …
  localStorage.setItem('locai:tai:cloud-lanes:v1', '{corrupt'); // … then storage fails
  const deps = { run, list: list as never };
  const brain = localBrain();
  const wrapped = withCloudLanes(brain, deps);
  for (const prompt of ['think harder about the meaning of life', 'ask ChatGPT what time it is in Tokyo', 'Use Apple Cloud for this one', 'hello']) {
    const out = await wrapped.respond(prompt, { cloudAuto: undefined } as never);
    assert.equal(out, 'local answer', prompt);
  }
  const macgpt = createMacGptBrain({ fallback: brain, deps });
  assert.match(await macgpt.respond('what is the weather on Mars', {} as never), /MacGPT is off/);
  await assert.rejects(runCloudLane('apple-cloud', 'direct call', {} as never, { trigger: 'explicit', deps }), /switched off|can’t run/);   // the dispatcher backstop refuses (never a request)
  assert.equal(shortcutRuns, 0, 'zero cloud requests');
});

fresh();
await provesAsync({ claim: 'v6863.a04_cloud_fail_closed', id: 'v6863.a04.zero_egress_no_cloud_lane_under_any_prompt', evidence: 'production-behavior', sourceRef: 'cloudPrefs.zeroEgress → dispatch.ts refusalFor (residency) + withCloudLanes' }, async () => {
  let shortcutRuns = 0;
  const deps = { run: (async () => { shortcutRuns++; return { outcome: 'ok', text: 'cloud', ms: 1, outputKind: 'text', outputBytes: 5 }; }) as never, list: (async () => ({ names: ['TAI Cloud', 'TAI ChatGPT'], folderMissing: false })) as never };
  saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS, zeroEgress: true });
  assert.equal(loadCloudPrefs().appleCloud, true, 'the other cloud choices are kept for later');
  const wrapped = withCloudLanes(localBrain(), deps);
  for (const prompt of ['think harder: prove the Riemann hypothesis', 'ask ChatGPT', 'escalate this to the cloud', 'use apple cloud and chatgpt together']) {
    assert.equal(await wrapped.respond(prompt, { cloudAuto: undefined } as never), 'local answer', prompt);
  }
  for (const id of ['cloud.apple-cloud', 'cloud.macgpt', 'retrieval.weather']) {
    const out = await dispatchCapability({ id, requestedBy: 'owner-intent', exec: async () => { shortcutRuns++; return { value: 'x' }; }, approve: async () => ({ approved: true }), readinessCheckedByBinding: true });
    assert.equal(out.status, 'refused', id); assert.match(out.reason, /Zero-egress is on/);
  }
  const local = await dispatchCapability({ id: 'projects.files.list', args: { project: 'Meetings' }, requestedBy: 'owner-intent', exec: async () => ({ value: [] }) });
  assert.equal(local.status, 'ran', 'capabilities on this Mac are unaffected');
  assert.equal(shortcutRuns, 0, 'zero cloud or network requests');
});

/* ── §3.3 configure ── */
fresh();
await provesAsync({ claim: 'v6863.configure_effect', id: 'v6863.configure.free_not_recorded_mic_reclassified', evidence: 'production-behavior', sourceRef: 'policy.ts EFFECT_POLICY.configure, recordsActivity; declared.ts mic.choose' }, async () => {
  assert.equal(declaredCapability('mic.choose')!.effect, 'configure');
  assert.equal(deriveApproval({ effect: 'configure' }).policy, 'free');
  assert.equal(recordsActivity('configure'), false); assert.equal(recordsActivity('read'), false); assert.equal(recordsActivity('create'), true); assert.equal(recordsActivity('unknown'), true);
  assert.ok(EFFECT_POLICY.configure.note.includes('not recorded'));
  const appended: ActivityEntryInput[] = []; let phase2Calls = 0;
  const off = installCapabilityPhase2({ append: entryOk(appended), event: async () => ({}) as never, duplicate: async () => null, sleep: async () => {}, stillExists: undefined, remember: async () => null, recoverySweep: false });
  onCapabilityPhase2(() => { phase2Calls++; });
  const out = await dispatchCapability({ id: 'mic.choose', args: { uid: 'yeti' }, requestedBy: 'owner-intent', exec: async () => ({ value: 'Using the Yeti.' }) });
  assert.equal(out.status, 'ran', 'free: no approval asked');
  await out.pendingVerification;
  assert.equal(appended.length, 0, 'not recorded in TAI Activity'); assert.equal(pendingRecords().length, 0, 'not journaled');
  assert.ok(phase2Calls <= 1);
  assert.equal(duplicateKeyOf(declaredCapability('mic.choose') as never, {}), null);
  off();
});

finishEvidenceSuite('v6.8.6.3 Gate A hardening (A01 queue, A03 activity guarantee, A04 fail-closed cloud and Zero-egress, configure class)');
