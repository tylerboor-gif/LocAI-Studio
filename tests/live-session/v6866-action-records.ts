// v6.8.6.6 Gate 2a (audit A03) — TAI remembers what he did. Intent first, durably, before any consequential action; then
// completed / failed / uncertain. No durable intent, no action. An attempt with no outcome reads as uncertain wherever it
// is read. One stable action id never executes twice: a retry, a second tab or a restart reads the existing record.
// Production dispatcher with fixture inputs; no launcher, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, onCapabilityPhase2, type Executor } from '../../src/utils/tai/capabilities/dispatch';
import { actionRecordIssues, actionRecords, actionState, findAction, resetActionRecordsForTests, simulateReloadForTests } from '../../src/utils/tai/capabilities/actionRecords';
import { INTERRUPTED_REASON, pendingBegin, recoverPendingActivity, resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import type { ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import '../../src/utils/tai/senses/calendar';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6866.action_records'] };
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('shortcuts', { operations: ['list', 'run'] })] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
const fresh = () => { resetDispatcherForTests(); resetShortcutPrefsForTests(); resetActionRecordsForTests(); resetPendingActivityForTests(); setDispatchInputsForTests(inputs); };
const EVENT = { title: 'Chicago parking', start: '2026-11-20T15:00:00Z', end: '2026-11-20T16:00:00Z' };
const approve = async () => ({ approved: true, by: 'owner (card)' });
const create = (exec: Executor, actionId?: string) => dispatchCapability({ id: 'sense.calendar.create', args: { ...EVENT }, requestedBy: 'owner-intent', approve, exec, ...(actionId ? { actionId } : {}) });

fresh();
await provesAsync({ ...C, id: 'v6866.g2a.intent_written_before_the_action_then_its_outcome', evidence: 'production-behavior', sourceRef: 'dispatch.ts beginAction → exec → finishAction' }, async () => {
  let seenDuringExec: ReturnType<typeof findAction> = null;
  const out = await create(async () => { seenDuringExec = findAction('approved-1'); return { value: { created: true } }; }, 'approved-1');
  assert.equal(out.status, 'ran'); assert.equal(out.actionId, 'approved-1'); assert.equal(out.outcomeRecorded, true);
  assert.ok(seenDuringExec, 'the intent existed while the action was running');
  const during = seenDuringExec!;
  assert.equal(during.outcome, null); assert.equal(during.capabilityId, 'sense.calendar.create'); assert.equal(during.approval?.by, 'owner (card)');
  assert.match(during.params, /title: Chicago parking/); assert.match(during.paramsDigest, /^p-[0-9a-f]{16}-/);
  const after = findAction('approved-1')!;
  assert.equal(after.outcome, 'completed'); assert.equal(actionState(after), 'completed');
  // A failure is recorded as failed.
  const failed = await create(async () => { throw new Error('Calendar refused the event.'); }, 'approved-2');
  assert.equal(failed.status, 'failed'); assert.equal(findAction('approved-2')!.outcome, 'failed'); assert.equal(findAction('approved-2')!.detail, 'Calendar refused the event.');
});

fresh();
await provesAsync({ ...C, id: 'v6866.g2a.failed_intent_write_blocks_the_action', evidence: 'production-behavior', sourceRef: 'actionRecords.beginAction (no in-memory fallback) → dispatch refuses' }, async () => {
  const store = globalThis.localStorage as Storage, real = store.setItem.bind(store);
  let ran = 0;
  store.setItem = (k: string, v: string) => { if (k === 'locai:tai:action-records:v1') throw new Error('QuotaExceededError'); real(k, v); };
  try {
    const out = await create(async () => { ran++; return { value: 1 }; }, 'approved-3');
    assert.equal(out.status, 'refused'); assert.equal(ran, 0, 'no durable intent, no action');
    assert.match(out.reason, /couldn't save a record of .* before doing it, so I didn't do it\. Nothing was changed\./);
  } finally { store.setItem = real; }
  assert.equal(findAction('approved-3'), null);
});

fresh();
await provesAsync({ ...C, id: 'v6866.g2a.failed_outcome_write_is_loud_and_reads_uncertain', evidence: 'production-behavior', sourceRef: 'dispatch.ts finishAction false → reason + actionRecordIssues; actionState' }, async () => {
  const store = globalThis.localStorage as Storage, real = store.setItem.bind(store);
  let writes = 0;
  store.setItem = (k: string, v: string) => { if (k === 'locai:tai:action-records:v1' && ++writes > 1) throw new Error('disk full'); real(k, v); };
  let out;
  try { out = await create(async () => ({ value: { created: true } }), 'approved-4'); } finally { store.setItem = real; }
  assert.equal(out!.status, 'ran'); assert.equal(out!.outcomeRecorded, false);
  assert.match(out!.reason, /couldn't record the outcome, so it shows as uncertain/, 'Ty is told right away');
  assert.equal(actionRecordIssues()[0]?.actionId, 'approved-4');
  simulateReloadForTests();
  assert.equal(actionState(findAction('approved-4')!), 'uncertain', 'never claimed as done after the fact');
});

fresh();
await provesAsync({ ...C, id: 'v6866.g2a.timeout_is_uncertain_and_never_retried_blindly', evidence: 'production-behavior', sourceRef: 'dispatch.ts isUncertainError → uncertain; same id → existing record' }, async () => {
  let ran = 0;
  const timeout: Executor = async () => { ran++; throw Object.assign(new Error('LocAI Senses: no reply in time'), { code: 'timeout' }); };
  const out = await create(timeout, 'approved-5');
  assert.equal(out.status, 'uncertain'); assert.match(out.reason, /can't confirm whether .* happened \(it timed out\)\. I won't retry it/);
  assert.equal(findAction('approved-5')!.outcome, 'uncertain');
  const retry = await create(async () => { ran++; return { value: 1 }; }, 'approved-5');
  assert.equal(retry.status, 'duplicate'); assert.equal(ran, 1, 'the uncertain action is not run again'); assert.match(retry.reason, /can't confirm whether .* happened/);
});

fresh();
await provesAsync({ ...C, id: 'v6866.g2a.crash_between_action_and_outcome_reads_uncertain_and_recovery_is_truthful', evidence: 'production-behavior', sourceRef: 'actionRecords.actionState (no outcome, other page) + pendingActivity.recoverPendingActivity' }, async () => {
  // The action ran, then the page died before the outcome was written: simulated by an executor that never returns.
  let release!: () => void;
  const stuck = create(() => new Promise(r => { release = () => r({ value: 1 }); }), 'approved-6');
  await new Promise(r => setTimeout(r, 10));
  assert.equal(actionState(findAction('approved-6')!), 'in-progress', 'this page is still running it');
  simulateReloadForTests();   // LocAI restarted: no page is running it any more
  assert.equal(actionState(findAction('approved-6')!), 'uncertain', 'no outcome was written: uncertain, not done');
  // Recovery after the restart records it as uncertain in TAI Activity; nothing shows as done.
  const appended: ActivityEntryInput[] = [];
  pendingBegin({ id: 'act-crash', capabilityId: 'sense.calendar.create', title: 'Add an event', method: 'native', effect: 'create', status: 'ran', reason: 'started' } as ActivityEntryInput, null);
  const list = JSON.parse(globalThis.localStorage.getItem('locai:tai:activity-pending:v1')!); list[0].pageId = 'page-before'; globalThis.localStorage.setItem('locai:tai:activity-pending:v1', JSON.stringify(list));
  await recoverPendingActivity(async e => { appended.push(e); });
  assert.equal(appended[0].status, 'uncertain'); assert.equal(appended[0].reason, INTERRUPTED_REASON);
  // The restart presented the same id again (a reload of the approval): it is read, not executed.
  let again = 0;
  const retry = await create(async () => { again++; return { value: 1 }; }, 'approved-6');
  assert.equal(retry.status, 'duplicate'); assert.equal(again, 0);
  release(); await stuck;
});

fresh();
await provesAsync({ ...C, id: 'v6866.g2a.same_action_id_from_two_tabs_executes_once', evidence: 'production-behavior', sourceRef: 'actionRecords.beginAction claim + read-back; dispatch early findAction' }, async () => {
  let ran = 0;
  const slow: Executor = async () => { ran++; await new Promise(r => setTimeout(r, 20)); return { value: 1 }; };
  // Tab A and tab B present the same approved action at the same moment (shared browser storage).
  const [a, b] = await Promise.all([create(slow, 'approved-7'), create(slow, 'approved-7')]);
  assert.equal(ran, 1, 'executed exactly once');
  assert.deepEqual([a.status, b.status].sort(), ['duplicate', 'ran']);
  assert.match((a.status === 'duplicate' ? a : b).reason, /already running|already done/);
  // After a restart, the same id still reads the record.
  simulateReloadForTests();
  const c = await create(slow, 'approved-7');
  assert.equal(c.status, 'duplicate'); assert.equal(ran, 1); assert.match(c.reason, /already done/);
  assert.equal(actionRecords().filter(r => r.actionId === 'approved-7').length, 1, 'one record for the action');
});

fresh();
await provesAsync({ ...C, id: 'v6866.g2a.reads_are_not_journaled_and_phase2_records_uncertain', evidence: 'production-behavior', sourceRef: 'dispatch.ts consequential only; phase2 record status' }, async () => {
  const statuses: string[] = []; onCapabilityPhase2(r => { statuses.push(r.status); });
  await dispatchCapability({ id: 'projects.files.list', args: { project: 'Meetings' }, requestedBy: 'owner-intent', exec: async () => ({ value: [] }) });
  assert.equal(actionRecords().length, 0, 'a read is not an action record');
  const out = await create(async () => { throw Object.assign(new Error('deadline exceeded'), { name: 'TimeoutError' }); }, 'approved-8');
  await out.pendingVerification;
  assert.ok(statuses.includes('uncertain'), 'TAI Activity receives the uncertain outcome');
});

finishEvidenceSuite();
