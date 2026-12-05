// v6.8.8.6 session 2, Gate A5 — one launcher claim per action that changes something. Production dispatcher with fixture
// inputs and a fake launcher (one shared claim table, "two windows" = two dispatches with their own browser records).
// Old fault: the action record lived in one browser's storage, so a second browser or a cleared storage ran the action
// again, and a launcher that did not answer did not stop it. Now the claim is taken at the launcher before the action.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, type Executor } from '../../src/utils/tai/capabilities/dispatch';
import { resetActionRecordsForTests } from '../../src/utils/tai/capabilities/actionRecords';
import { registerActionClaimTransport, type ActionClaim, type ClaimReading, type ClaimTransport } from '../../src/utils/tai/capabilities/actionClaims';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import '../../src/utils/tai/senses/calendar';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6886.s2.gate_a_claims'] };
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('shortcuts', { operations: ['list', 'run'] })] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
const fresh = () => { registerActionClaimTransport(null); resetDispatcherForTests(); resetShortcutPrefsForTests(); resetActionRecordsForTests(); resetPendingActivityForTests(); setDispatchInputsForTests(inputs); };
/** Another window or browser: its own browser records, the same launcher. */
const otherWindow = () => { resetActionRecordsForTests(); };
const EVENT = { title: 'Dentist', start: '2026-11-20T15:00:00Z', end: '2026-11-20T16:00:00Z' };
const approve = async () => ({ approved: true, by: 'owner (card)' });
const create = (exec: Executor, actionId: string) => dispatchCapability({ id: 'sense.calendar.create', args: { ...EVENT }, requestedBy: 'owner-intent', approve, exec, actionId });

/** A fake launcher claim table, shared by every "window". `boot` decides whether an unfinished claim is still in progress. */
function fakeLauncher() {
  const table = new Map<string, ActionClaim & { boot: string }>();
  const log: string[] = [];
  let boot = 'boot-1', down = false;
  const view = (c: ActionClaim & { boot: string }): ActionClaim => ({ ...c, reading: (c.outcome ?? (c.boot === boot ? 'in-progress' : 'uncertain')) as ClaimReading });
  const t: ClaimTransport = {
    async claim(c) {
      log.push(`claim:${c.actionId}`); if (down) throw new Error('launcher not answering');
      const prior = table.get(c.actionId); if (prior) return { ok: false, existing: view(prior) };
      const rec = { actionId: c.actionId, capabilityId: c.capabilityId, title: c.title, paramsDigest: c.paramsDigest, claimedAt: 1_700_000_000_000, outcome: null, outcomeAt: null, detail: null, reading: 'in-progress' as ClaimReading, boot };
      table.set(c.actionId, rec); return { ok: true, ['claim' as const]: view(rec) };
    },
    async finish(id, outcome, detail) { log.push(`finish:${id}:${outcome}`); const c = table.get(id); if (!c || c.outcome) return !!c; c.outcome = outcome; c.outcomeAt = 1_700_000_001_000; c.detail = detail; return true; },
    async read(id) { log.push(`read:${id}`); const c = table.get(id); return c ? view(c) : null; },
  };
  return { t, table, log, restart: () => { boot = 'boot-2'; }, setDown: (v: boolean) => { down = v; } };
}

fresh();
await provesAsync({ ...C, id: 'v6886.s2a.second_window_same_action_does_not_execute', evidence: 'production-behavior', sourceRef: 'dispatch.ts claim before beginAction → launcher claims; actionClaims.claimSentence' }, async () => {
  const L = fakeLauncher(); registerActionClaimTransport(L.t);
  let ran = 0; const exec: Executor = async () => { ran++; return { value: { created: true } }; };
  const a = await create(exec, 'cal-dentist-1');
  assert.equal(a.status, 'ran'); assert.equal(ran, 1);
  otherWindow();   // a second browser: it has no record of the first one's action
  const b = await create(exec, 'cal-dentist-1');
  assert.equal(ran, 1, 'OLD: the second window had no browser record and ran the create again (two events); now the executor still ran once');
  assert.equal(b.status, 'duplicate', 'OLD: status was "ran"; now "duplicate"');
  assert.match(b.reason, /already done/, 'the sentence says it was already done and not done again');
  assert.equal(L.table.get('cal-dentist-1')!.outcome, 'completed', 'the first run\'s outcome was finished at the launcher');
});

fresh();
await provesAsync({ ...C, id: 'v6886.s2a.an_unfinished_claim_reads_uncertain_and_is_never_run_again', evidence: 'production-behavior', sourceRef: 'dispatch.ts early claim read → claimSentence(uncertain)' }, async () => {
  const L = fakeLauncher(); registerActionClaimTransport(L.t);
  let ran = 0; const exec: Executor = async () => { ran++; return { value: 1 }; };
  // A window claimed it and the app stopped before an outcome was written.
  await L.t.claim({ actionId: 'cal-dentist-2', capabilityId: 'sense.calendar.create', title: 'Add to calendar', paramsDigest: 'p-x' });
  const same = await create(exec, 'cal-dentist-2');
  assert.equal(ran, 0, 'a claim in progress elsewhere: not run'); assert.equal(same.status, 'duplicate'); assert.match(same.reason, /already being done in another LocAI window/);
  L.restart();   // the launcher restarted: the claimer is gone
  otherWindow();
  const after = await create(exec, 'cal-dentist-2');
  assert.equal(ran, 0, 'OLD: a claim with no outcome could be run again after a restart; now it reads uncertain and is never run again by itself');
  assert.equal(after.status, 'duplicate'); assert.match(after.reason, /can't confirm whether .* happened/);
  assert.equal(L.table.get('cal-dentist-2')!.outcome, null, 'its outcome is not invented');
  const fresh3 = await create(exec, 'cal-dentist-3'); assert.equal(fresh3.status, 'ran'); assert.equal(ran, 1, 'only a new action id runs');
});

fresh();
await provesAsync({ ...C, id: 'v6886.s2a.a_launcher_that_does_not_answer_refuses_the_action', evidence: 'production-behavior', sourceRef: 'dispatch.ts claims.claim throws → refused' }, async () => {
  const L = fakeLauncher(); L.setDown(true); registerActionClaimTransport(L.t);
  let ran = 0;
  const out = await create(async () => { ran++; return { value: 1 }; }, 'cal-dentist-4');
  assert.equal(ran, 0, 'OLD: no claim was needed, so the action ran without anything the other windows could see; now no claim, no action');
  assert.equal(out.status, 'refused'); assert.match(out.reason, /couldn't claim .* before doing it, so I didn't do it\. Nothing was changed/);
});

fresh();
await provesAsync({ ...C, id: 'v6886.s2a.outcome_is_finished_at_the_launcher', evidence: 'production-behavior', sourceRef: 'dispatch.ts outcome() → claims.finish' }, async () => {
  const L = fakeLauncher(); registerActionClaimTransport(L.t);
  const ok = await create(async () => ({ value: 1 }), 'cal-ok');
  assert.equal(ok.status, 'ran'); await new Promise(r => setTimeout(r, 5));
  assert.equal(L.table.get('cal-ok')!.outcome, 'completed', 'OLD: the launcher never learned the outcome (an unfinished claim would read uncertain forever)');
  const bad = await create(async () => { throw new Error('Calendar refused the event.'); }, 'cal-bad');
  assert.equal(bad.status, 'failed'); await new Promise(r => setTimeout(r, 5));
  assert.equal(L.table.get('cal-bad')!.outcome, 'failed'); assert.equal(L.table.get('cal-bad')!.detail, 'Calendar refused the event.');
  assert.ok(L.log.indexOf('claim:cal-ok') < L.log.indexOf('finish:cal-ok:completed'), 'claimed first, finished after');
});

fresh();
await provesAsync({ ...C, id: 'v6886.s2a.no_transport_keeps_the_browser_record_alone', evidence: 'production-behavior', sourceRef: 'dispatch.ts: no transport registered → as before' }, async () => {
  let ran = 0; const exec: Executor = async () => { ran++; return { value: 1 }; };
  assert.equal((await create(exec, 'cal-plain')).status, 'ran');
  assert.equal((await create(exec, 'cal-plain')).status, 'duplicate', 'the browser record still stops a second run in the same browser');
  assert.equal(ran, 1);
});

registerActionClaimTransport(null);
finishEvidenceSuite('v6.8.8.6 session 2 Gate A5 — the launcher claim on an action that changes something · fixtures · $0');
