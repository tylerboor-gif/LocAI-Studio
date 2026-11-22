import { pauseBrowserTaskForOwner } from '../browser/browserTask';
import { stopTripPreparationReads, type TripDraft } from './tripPreparation';
import { stopNativeExecution, nativeExecutionBusy, nativeExecutionPresence, dismissNativeExecution } from './nativeExecution';
import type { HandsPresence } from '../../../components/tai/taiModel';
import { emitHandsEvent } from './events';
// Host-controlled rehearsal for Hands. This module has no native executor or network transport.
// Consequential attempts use the existing durable action records; task context uses existing strict IDB.
import type { ParkingSurface, SurfaceProof } from './surface';
import { idbGetStrict, idbPutStrict } from '../../idb';
import { handsActivityId, recordHandsActivity } from './activity';
import { beginAction, finishAction, findAction, paramsDigest } from '../capabilities/actionRecords';

export interface ParkingTerms {
  site: string; airport: string; lot: string; arrival: string; departure: string; timezone: string;
  vehicle: string; options: string[]; amountMinor: number; feesMinor: number; currency: string; materialTerms: string;
}
export type PilotScenario = 'standard' | 'owner-handoff' | 'lost-confirmation';
export type { HandsPresence } from '../../../components/tai/taiModel';
export type PilotRecordKind = 'started' | 'intent' | 'result' | 'reconciled' | 'mail' | 'paused' | 'step' | 'observed' | 'proposed' | 'approved' | 'dispatch' | 'denied';
export type PilotPage = 'search' | 'results' | 'options' | 'login' | 'captcha' | 'payment' | 'confirmation';
export interface PilotObservation { id: string; at: number; revision: number; window: string; page: PilotPage; terms: ParkingTerms; surface?: SurfaceProof; tags: Array<{ id: number; action: 'press' | 'type' | 'select' | 'scroll'; secure?: boolean }> }
export interface HandsTask {
  tripPreparation?: TripDraft;
  activity?: HandsPresence; started?: boolean; page?: PilotPage; scenario?: PilotScenario; terms?: ParkingTerms; activityBackfilled?: boolean; receiptId?: string | null;
  schema: 1; id: string; goal: string; revision: number; phase: 'planning' | 'paused' | 'ready' | 'executing' | 'confirmed' | 'uncertain';
  profile: 'conversation' | 'inspection' | 'planning' | 'execution' | 'verification';
  constraints: string[]; observation: PilotObservation | null;
  proposal: { revision: number; terms: ParkingTerms; digest: string; observation: string } | null;
  approval: { revision: number; exact: string; at: number } | null;
  actionId: string | null; confirmation: string | null; detail: string;
  mail: 'pending' | 'matched' | 'wrong-account' | 'unavailable';
}
export const FIXTURE_WINDOW = 'locai-hands-fake-parking';
export const DUMMY_PARKING: ParkingTerms = {
  site: 'Local fake parking site (no network)', airport: 'RDU', lot: 'Dummy covered lot',
  arrival: '2027-01-12T08:00', departure: '2027-01-15T18:00', timezone: 'America/New_York',
  vehicle: 'DEMO-123 · dummy vehicle', options: ['covered'], amountMinor: 7200, feesMinor: 500, currency: 'USD', materialTerms: 'Dummy refundable reservation; no charge or real booking.',
};
const copy = <T,>(v: T): T => structuredClone(v);
const exact = (v: ParkingTerms) => JSON.stringify(v);
const hosts = new Set<HandsPilot>();
const presenceListeners = new Set<() => void>();
export const subscribeHandsPresence = (fn: () => void) => { presenceListeners.add(fn); return () => { presenceListeners.delete(fn); }; };
export const handsPresence = () => [...hosts].map(h => h.snapshot()).find(t => t?.started) ?? null;
let leasedTask: string | null = null;
export function pauseHandsForOwnerAction() { stopTripPreparationReads(); stopNativeExecution(); for (const h of hosts) h.pause('Paused by your gesture. Resume the simulation in TAI Activity.'); }
/** Owner utterances revise host facts only; they cannot approve or dispatch a step. */
export async function applyHandsOwnerUtterance(text: string) {
  const words = text.trim().replace(/^(?:hey\s+)?tai[,\s]+/i, '').replace(/[.!?]+$/, '').trim();
  if (/^(?:hold on|stop|pause|wait)(?: please)?$/i.test(words)) { pauseHandsForOwnerAction(); pauseBrowserTaskForOwner(/^stop/i.test(words) ? 'stopped' : 'paused'); return; }
  const change = words.match(/^(?:actually[,\s]*)?(?:I (?:need|want)|make it|switch to|change to) (covered|uncovered|open)(?: parking)?(?: only| instead)?$/i);
  if (!change) return;
  if (nativeExecutionPresence() && nativeExecutionPresence()!.state !== 'confirmed') { stopNativeExecution(); return; }
  const covered = change[1].toLowerCase() === 'covered';
  for (const host of hosts) {
    const task = host.snapshot();
    if (!task?.started || task.phase === 'confirmed') continue;
    host.pause('Requirement changed. Resume explicitly after reviewing the new constraint.');
    if (task.phase === 'executing' || task.phase === 'uncertain') continue;
    try { await host.changeCovered(covered); host.pause('Requirement saved. Resume from a fresh view and approve the revised proposal.'); }
    catch { host.pause('The requirement could not be saved. Review the task before resuming.'); }
  }
}
export interface PilotDeps {
  read: () => Promise<string | undefined>; write: (value: string) => Promise<void>; now: () => number;
  execute: (actionId: string, terms: ParkingTerms, signal: AbortSignal) => Promise<{ id: string; terms: ParkingTerms }>;
  record?: (kind: PilotRecordKind, task: HandsTask) => Promise<string | void>;
  observeOutcome?: (actionId: string) => Promise<{ id: string; terms: ParkingTerms } | null>;
}
const KEY = 'tai:hands:rehearsal-task:v1';

/** No real browser/OS actions: the only execution binding is the explicit local fake site. */
export class HandsPilot {
  private surface: ParkingSurface | null = null;
  private automatic = false;
  private task: HandsTask | null = null;
  private listeners = new Set<() => void>();
  private epoch = 0;
  private leaseToken = crypto.randomUUID();
  private cancel = new AbortController();
  private writes: Promise<void> = Promise.resolve();
  constructor(private deps: PilotDeps, private requireSurface = false) {}
  bindSurface(surface: ParkingSurface) { if (this.surface && this.surface !== surface && this.task?.started) this.pause('Browsing source reopened. Resume to capture fresh targets.'); this.surface = surface; const t = this.task; if (t) { surface.reset(t.page ?? 'search', t.terms ?? DUMMY_PARKING, t.scenario ?? 'standard'); if (t.phase === 'confirmed' && t.confirmation) surface.confirm(t.confirmation); } }
  private presence(activity: HandsPresence) { this.publish({ ...this.need(), activity }); }
  private clearTarget() { this.surface?.clear(); }
  invalidateTarget(reason = 'Visible layout changed. Resume to observe again.') { if (this.task?.started && this.task.phase !== 'confirmed') this.pause(reason); else this.clearTarget(); }
  snapshot = () => this.task;
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private publish(next: HandsTask) { this.task = next; for (const fn of this.listeners) fn(); for (const fn of presenceListeners) fn(); }
  private save() {
    const value = JSON.stringify(this.task);
    const write = this.writes.then(() => this.deps.write(value));
    this.writes = write.catch(() => undefined);
    return write;
  }
  async open() {
    hosts.add(this);
    const raw = await this.deps.read();
    if (raw) {
      const t = JSON.parse(raw) as HandsTask;
      if (t.schema !== 1 || typeof t.id !== 'string' || !Number.isSafeInteger(t.revision)) throw new Error('Stored Hands task is invalid. No action enabled.');
      const pending = t.phase === 'executing' || t.phase === 'uncertain';
      this.publish({ ...t, started: t.started ?? !!(t.actionId || t.proposal), page: t.page ?? (t.confirmation ? 'confirmation' : t.proposal ? 'payment' : 'search'), terms: t.terms ?? t.proposal?.terms ?? t.observation?.terms ?? copy(DUMMY_PARKING), phase: pending ? 'uncertain' : t.phase === 'confirmed' ? 'confirmed' : 'paused', profile: 'conversation', activity: pending ? 'uncertain' : t.phase === 'confirmed' ? 'completed' : 'paused/stopped', observation: null, approval: null,
        detail: pending ? 'An attempt may have happened before restart. Check its outcome; automatic retry is blocked.' : t.phase === 'confirmed' ? 'Simulation confirmation restored. Nothing was submitted again.' : 'Simulation restored and paused. Resume when you are ready.' });
    } else this.publish({ schema: 1, started: false, page: 'search', scenario: 'standard', terms: copy(DUMMY_PARKING), id: crypto.randomUUID(), goal: 'Rehearse covered RDU parking with dummy data', revision: 1, phase: 'planning', profile: 'planning', constraints: ['covered'], observation: null, proposal: null, approval: null, actionId: null, confirmation: null, detail: 'Fake site only. Nothing can reach parkrdu.com or make a charge.', mail: 'pending' });
    await this.save();
    if (this.task?.started) void emitHandsEvent('restored', this.task.id, { uncertain: this.task.phase === 'uncertain', confirmed: this.task.phase === 'confirmed' });
  }
  pause(reason = 'Paused. No queued action will resume automatically.') {
    this.clearTarget(); this.epoch++; this.cancel.abort(); this.cancel = new AbortController();
    if (leasedTask === this.leaseToken) leasedTask = null;
    if (!this.task) return;
    if (this.task.phase === 'confirmed') return;
    this.publish({ ...this.task, activity: this.task.phase === 'executing' || this.task.phase === 'uncertain' ? 'uncertain' : reason.includes('takeover') ? 'owner takeover' : 'paused/stopped', phase: this.task.phase === 'executing' || this.task.phase === 'uncertain' ? 'uncertain' : 'paused', profile: 'conversation', observation: null, approval: null, detail: reason });
    if (this.task.phase === 'paused') void this.record('paused').catch(() => undefined);
    void this.save().catch(() => { if (this.task) this.publish({ ...this.task, detail: 'Paused, but recovery state could not be saved. No action enabled.' }); });
  }
  async revise(goal: string, covered: boolean) {
    this.pause('Requirement changed. Previous approval and observation are invalid.');
    const t = this.need();
    if (t.phase === 'uncertain') throw new Error('Reconcile the uncertain attempt before changing or retrying it.');
    this.publish({ ...t, goal: goal.slice(0, 500), constraints: covered ? ['covered'] : [], revision: t.revision + 1, phase: 'planning', profile: 'planning', proposal: null, approval: null, observation: null, actionId: null, confirmation: null, mail: 'pending' });
    await this.save();
  }
  private async record(kind: PilotRecordKind) {
    const t = this.need(), epoch = this.epoch;
    const id = await this.deps.record?.(kind, copy(t));
    void emitHandsEvent(kind, t.id, { revision: t.revision, observed: !!t.observation?.surface, observationAt: t.observation?.at ?? 0, uncertain: t.phase === 'uncertain', confirmed: t.phase === 'confirmed', commitment: kind === 'dispatch' && t.phase === 'executing' });
    if (kind !== 'intent' && typeof id === 'string' && epoch === this.epoch && this.task?.revision === t.revision) {
      this.publish({ ...this.task, receiptId: id }); await this.save();
    }
  }
  private need() { if (!this.task) throw new Error('Open the rehearsal first.'); return this.task; }
  async saveTripPreparation(draft: TripDraft) {
    const t = this.need();
    if (t.phase === 'executing' || t.phase === 'uncertain') throw new Error('Reconcile the pending simulation before changing its task facts.');
    this.pause('Trip facts changed. Resume from a fresh observation before any simulation action.');
    this.publish({ ...this.need(), tripPreparation: copy(draft), revision: t.revision + 1,
      observation: null, proposal: null, approval: null, profile: 'planning', detail: 'Trip draft saved on this Mac for review. The rehearsal continues to use dummy data.' });
    await this.save();
  }
  async noteActivityBackfilled() { this.publish({ ...this.need(), activityBackfilled: true }); await this.save(); }
  async startSimulation(scenario: PilotScenario, covered: boolean) {
    if (nativeExecutionBusy()) throw new Error('Stop the native rehearsal before starting another task.');
    dismissNativeExecution();
    const epoch = this.epoch + 1;
    await this.revise('Practice RDU parking with dummy trip details', covered);
    this.unchanged(epoch);
    const terms = { ...copy(DUMMY_PARKING), lot: covered ? 'Dummy covered lot' : 'Dummy uncovered lot', options: covered ? ['covered'] : [] };
    if (this.requireSurface && !this.surface) throw new Error('Visible simulation surface unavailable. Nothing enabled.');
    this.surface?.reset('search', terms, scenario);
    this.publish({ ...this.need(), id: crypto.randomUUID(), activity: 'preparing', started: true, page: 'search', scenario, terms, detail: 'Simulation started. Check the dummy trip, then find parking.' });
    await this.save(); this.unchanged(epoch); await this.record('started');
  }
  private unchanged(epoch: number) { if (epoch !== this.epoch) throw new Error('Paused or stopped. Resume explicitly before continuing.'); }
  async continueSimulation(ownerHandoff = false) {
    const t = this.need(), epoch = this.epoch, page = t.page ?? 'search';
    if (!t.started || t.phase !== 'planning') throw new Error('Start or explicitly resume the simulation first.');
    if ((page === 'login' || page === 'captcha') && !ownerHandoff) throw new Error('This step needs your handoff.');
    const next: Partial<Record<PilotPage, PilotPage>> = { search: 'results', results: 'options', options: t.scenario === 'owner-handoff' ? 'login' : 'payment', login: 'captcha', captcha: 'payment' };
    if (!next[page]) throw new Error('Review the proposal before making a simulated booking.');
    if (this.surface) {
      this.presence('observing'); const observed = await this.inspect(page, t.terms ?? DUMMY_PARKING); this.unchanged(epoch);
      await this.record('observed'); this.unchanged(epoch);
      this.presence('planning'); await this.record('proposed'); this.unchanged(epoch);
      await this.waitVisible(epoch); this.validateTag(observed.id, 1, 'press', ownerHandoff);
      this.presence('acting'); this.surface.advance(observed.surface!); await this.record('dispatch'); this.unchanged(epoch);
    }
    await this.inspect(next[page]!, t.terms ?? DUMMY_PARKING); this.unchanged(epoch);
    if (next[page] === 'payment') { await this.propose(); this.unchanged(epoch); }
    const detail = next[page] === 'login' ? 'Your turn: complete the simulated sign-in. TIA never types a password.' : next[page] === 'captcha' ? 'Your turn: complete the simulated CAPTCHA. TIA will not solve it.' : next[page] === 'payment' ? 'Review the exact dummy booking details. Only your approval can submit.' : next[page] === 'results' ? 'Dummy parking found. Choose the lot to continue.' : 'Check the parking option, then review the booking.';
    this.publish({ ...this.need(), activity: next[page] === 'payment' ? 'awaiting owner approval' : next[page] === 'login' || next[page] === 'captcha' ? 'owner takeover' : 'verifying', detail }); await this.save(); await this.record('step');
  }
  private async waitVisible(epoch: number) { await new Promise(r => setTimeout(r, 450)); this.unchanged(epoch); }
  /** Bounded host loop over the local site's observed controls; Start grants no commitment approval. */
  async demonstrate(ownerHandoff = false) {
    if (this.automatic) return;
    this.automatic = true;
    const epoch = this.epoch;
    try {
      for (let i = 0; i < 5; i++) {
        this.unchanged(epoch); const t = this.need();
        if (t.phase !== 'planning' || t.page === 'payment' || t.page === 'confirmation') return;
        if ((t.page === 'login' || t.page === 'captcha') && !ownerHandoff) return;
        await this.continueSimulation(ownerHandoff); ownerHandoff = false;
      }
    } catch (e) { if (epoch === this.epoch) { this.pause('Observation or execution failed. Resume explicitly.'); this.presence('failed'); await this.record('denied'); } throw e; }
    finally { this.automatic = false; }
  }
  async resumeSimulation() {
    const t = this.need(), epoch = this.epoch;
    if (t.phase !== 'paused') throw new Error('This simulation is not paused.');
    await this.inspect(t.page ?? 'search', t.terms ?? t.proposal?.terms ?? DUMMY_PARKING); this.unchanged(epoch);
    await this.resume(); this.unchanged(epoch);
    if (this.need().page === 'payment') { await this.propose(); this.unchanged(epoch); }
    this.presence(this.need().page === 'payment' ? 'awaiting owner approval' : 'planning'); await this.record('step');
  }
  async approveSimulation(shown: ParkingTerms) {
    const t = this.need(), epoch = this.epoch;
    if (!t.started || t.phase !== 'planning' || !t.proposal || t.page !== 'payment') throw new Error('Review the current simulation proposal first.');
    // Refresh on the explicit approval click, then compare with the exact terms
    // the owner saw. Keep the existing 30-second dispatch freshness bound.
    await this.inspect('payment', t.terms ?? DUMMY_PARKING); this.unchanged(epoch);
    await this.propose(); this.unchanged(epoch);
    await this.approve(shown); this.unchanged(epoch);
    await this.record('approved'); this.unchanged(epoch); await this.submit();
  }
  async changeCovered(covered: boolean) {
    const epoch = this.epoch + 1;
    await this.revise(covered ? 'Practice covered RDU parking' : 'Practice RDU parking', covered); this.unchanged(epoch);
    const t = this.need(), terms = { ...(t.terms ?? copy(DUMMY_PARKING)), lot: covered ? 'Dummy covered lot' : 'Dummy uncovered lot', options: covered ? ['covered'] : [] };
    this.surface?.reset('options', terms, t.scenario ?? 'standard');
    await this.inspect('options', terms); this.unchanged(epoch); await this.record('step');
  }
  async changePrice() {
    if (this.need().phase === 'uncertain' || this.need().phase === 'confirmed') throw new Error('Start a new simulation after checking the current outcome.');
    this.pause('The dummy price changed. Resume to review and approve the updated total.');
    const t = this.need();
    this.publish({ ...t, terms: { ...(t.terms ?? copy(DUMMY_PARKING)), amountMinor: 7900 } }); this.surface?.reset(t.page ?? 'payment', this.need().terms!, t.scenario ?? 'standard'); await this.save();
  }
  async inspect(page: PilotPage, terms: ParkingTerms, window = FIXTURE_WINDOW) {
    const t = this.need();
    if (t.phase === 'executing') { this.pause('Page changed during execution. Reconcile the attempted action.'); throw new Error('Owner takeover during execution.'); }
    const epoch = this.epoch;
    this.publish({ ...t, observation: null, approval: null, proposal: t.phase === 'uncertain' ? t.proposal : null });
    await this.save(); this.unchanged(epoch);
    if (window !== FIXTURE_WINDOW) throw new Error('Only the local fake window is allowlisted.');
    if (JSON.stringify(terms).length > 1200 || !['site', 'airport', 'lot', 'arrival', 'departure', 'timezone', 'vehicle', 'currency', 'materialTerms'].every(key => typeof terms[key as keyof ParkingTerms] === 'string' && String(terms[key as keyof ParkingTerms]).trim()) || !Array.isArray(terms.options) || terms.options.length > 10 || !terms.options.every(o => typeof o === 'string') || !/^[A-Z]{3}$/.test(terms.currency)) throw new Error('Incomplete or oversized parking terms.');
    try { new Intl.DateTimeFormat('en', { timeZone: terms.timezone }); } catch { throw new Error('Invalid parking timezone.'); }
    if (!Number.isSafeInteger(terms.amountMinor) || terms.amountMinor < 0 || !Number.isSafeInteger(terms.feesMinor) || terms.feesMinor < 0 || terms.feesMinor > terms.amountMinor || !terms.timezone || !terms.materialTerms) throw new Error('Incomplete price, fees, timezone or material terms.');
    if (Date.parse(terms.departure) <= Date.parse(terms.arrival) || !Number.isFinite(Date.parse(terms.arrival)) || !Number.isFinite(Date.parse(terms.departure))) throw new Error('Invalid parking dates.');
    const changed = t.proposal && exact(t.proposal.terms) !== exact(terms);
    const surface = this.surface?.observe(page, terms);
    if (this.requireSurface && !surface) throw new Error('Visible simulation surface unavailable.');
    const observation: PilotObservation = { id: crypto.randomUUID(), at: this.deps.now(), revision: t.revision, window, page, terms: copy(terms), ...(surface ? { surface } : {}), tags: [{ id: 1, action: 'press', secure: page === 'login' || page === 'captcha' }] };
    this.publish({ ...t, profile: 'inspection', page, terms: copy(terms), observation, approval: null, proposal: t.phase === 'uncertain' ? t.proposal : null,
      detail: page === 'login' || page === 'captcha' ? 'Owner handoff required. No password, card or CAPTCHA automation.' : changed ? 'Terms changed. A new proposal and exact approval are required.' : 'Fresh read-only observation of the local fake page.' });
    await this.save(); return copy(observation);
  }
  private observation() {
    const t = this.need(), o = t.observation;
    if (!o || o.window !== FIXTURE_WINDOW || o.revision !== t.revision || this.deps.now() - o.at > 30000 || o.at > this.deps.now()) throw new Error('Observation is stale or mismatched. Inspect again.');
    if (o.surface) this.surface?.validate(o.surface);
    if (this.requireSurface && !this.surface) throw new Error('Visible surface unavailable.');
    return o;
  }
  validateTag(observationId: string, tag: number, action: 'press' | 'type' | 'select' | 'scroll', ownerHandoff = false) {
    const o = this.observation();
    if (o.id !== observationId) throw new Error('Tag belongs to an obsolete observation.');
    const control = o.tags.find(c => c.id === tag && c.action === action);
    if (!control || (control.secure && !ownerHandoff)) throw new Error('Control is unavailable or owner-handled.');
  }
  async propose() {
    const t = this.need(), o = this.observation();
    if (o.page === 'login' || o.page === 'captcha') throw new Error('Owner handoff is required for sign-in or CAPTCHA.');
    if (t.phase === 'paused') throw new Error('Explicit resume is required before preparing a proposal.');
    if (t.phase === 'uncertain' || t.phase === 'confirmed' || t.phase === 'executing') throw new Error('Existing attempt must be reconciled; no new submission.');
    if (o.page !== 'payment') throw new Error('A complete fake payment proposal is not visible.');
    if (t.constraints.includes('covered') && !o.terms.options.includes('covered')) throw new Error('The selected lot conflicts with covered parking.');
    this.publish({ ...t, profile: 'planning', proposal: { revision: t.revision, terms: copy(o.terms), digest: paramsDigest(o.terms as unknown as Record<string, unknown>), observation: o.id }, approval: null, detail: 'Review every exact term before approving the simulation.' });
    await this.save();
  }
  async approve(terms: ParkingTerms) {
    const t = this.need(), o = this.observation(), p = t.proposal;
    if (t.phase !== 'planning' && t.phase !== 'ready') throw new Error('Task is not eligible for approval.');
    if (!p || p.revision !== t.revision || exact(p.terms) !== exact(terms) || exact(o.terms) !== exact(terms)) throw new Error('Approval does not match the current exact proposal.');
    this.publish({ ...t, phase: 'ready', profile: 'execution', approval: { revision: t.revision, exact: exact(terms), at: this.deps.now() }, detail: 'Exact simulation terms approved. No real payment authorized.' });
    await this.save();
  }
  async resume() {
    const t = this.need(); this.observation();
    if (t.phase !== 'paused') throw new Error('Only a paused, unattempted task can resume.');
    this.publish({ ...t, phase: 'planning', profile: 'planning', approval: null, proposal: null, detail: 'Resumed from a fresh observation; review and approve again.' }); await this.save();
  }
  async submit(beforeDispatch?: () => Promise<void>) {
    const t = this.need(), p = t.proposal;
    const epoch = this.epoch, signal = this.cancel.signal;
    const check = () => {
      const current = this.need(), o = this.observation();
      if (epoch !== this.epoch || signal.aborted || current.phase !== 'ready' || current.revision !== t.revision) throw new Error('Paused, stopped or revised before dispatch.');
      if (!p || p.observation !== o.id || !current.approval || current.approval.revision !== current.revision || current.approval.exact !== exact(p.terms) || exact(o.terms) !== exact(p.terms) || o.page !== 'payment') throw new Error('Exact approval or payment observation is missing.');
      this.validateTag(o.id, 1, 'press');
    };
    check();
    if (leasedTask && leasedTask !== this.leaseToken) throw new Error('Another rehearsal task owns the window.');
    leasedTask = this.leaseToken;
    let id: string | null = null;
    try {
      if (beforeDispatch) await beforeDispatch(); check();
      id = `hands-fixture:${t.id}:${t.revision}:${p!.digest}`;
      if (findAction(id)) throw new Error('An attempt already exists. Inspect its outcome; no duplicate submission.');
      this.publish({ ...this.need(), activity: 'acting', phase: 'executing', profile: 'execution', actionId: id, detail: 'Attempting one local simulated submission.' });
      await this.save();
      if (signal.aborted || epoch !== this.epoch) throw new Error('Stopped before dispatch.');
      await this.record('intent');
      if (signal.aborted || epoch !== this.epoch) throw new Error('Stopped before dispatch.');
      beginAction({ actionId: id, activityId: handsActivityId(id), capabilityId: 'hands.fixture.commit', title: 'Local parking simulation', paramsDigest: p!.digest, params: `${p!.terms.airport} · ${p!.terms.lot} · ${p!.terms.amountMinor} ${p!.terms.currency} minor units · fake only`, approval: { by: 'owner', at: t.approval!.at, policy: 'exact fixture proposal only' }, attemptedAt: this.deps.now(), turnId: null });
      if (t.observation?.surface) this.surface!.validate(t.observation.surface);
      if (t.observation?.surface) this.surface!.advance(t.observation.surface);
      await this.record('dispatch');
      if (signal.aborted || epoch !== this.epoch) throw new Error('Stopped before dispatch.');
      this.presence('verifying');
      const result = await this.deps.execute(id, copy(p!.terms), signal);
      if (signal.aborted || epoch !== this.epoch || !result.id || exact(result.terms) !== exact(p!.terms)) throw new Error('Attempt outcome cannot be confirmed against approved details.');
      this.surface?.confirm(result.id);
      if (!finishAction(id, 'completed', 'Simulated confirmation observed; no real booking.')) throw new Error('Outcome record write failed.');
      this.publish({ ...this.need(), activity: 'completed', phase: 'confirmed', page: 'confirmation', profile: 'verification', confirmation: result.id, approval: null, observation: null, detail: 'Fake confirmation and approved booking details match. Email pending; do not submit again.' });
      await this.save(); await this.record('result');
    } catch (e) {
      const attempted = id && findAction(id);
      if (attempted && !attempted.outcome) finishAction(id!, 'uncertain', 'The simulated effect may have happened. Inspect before any retry.');
      if (attempted) { this.publish({ ...this.need(), activity: 'uncertain', phase: 'uncertain', profile: 'verification', approval: null, observation: null, detail: 'Outcome uncertain. A repeated submission is blocked until reconciled.' }); await this.save(); await this.record('result'); }
      else if (this.task?.phase === 'executing') { this.publish({ ...this.task, phase: 'paused', approval: null, detail: 'No durable action intent; nothing dispatched.' }); await this.save(); }
      throw e;
    } finally { if (leasedTask === this.leaseToken) leasedTask = null; }
  }
  async verifyMail(account: 'correct' | 'wrong' | 'unavailable', reference: string | null) {
    const t = this.need();
    if (t.phase !== 'confirmed' || !t.confirmation) throw new Error('Check the booking outcome before matching email.');
    const mail = account === 'wrong' ? 'wrong-account' : account === 'unavailable' ? 'unavailable' : reference && reference === t.confirmation ? 'matched' : 'pending';
    this.publish({ ...t, profile: 'verification', mail, detail: mail === 'matched' ? 'Fake page and correct-account email reference match.' : 'Confirmation page stands; email is pending or unavailable. No repeat booking.' }); await this.save(); await this.record('mail');
  }
  async reconcile() {
    const t = this.need(), epoch = this.epoch;
    if (t.phase !== 'uncertain' || !t.actionId || !t.proposal || !this.deps.observeOutcome) throw new Error('No uncertain attempt can be inspected.');
    this.presence('verifying');
    const observed = await this.deps.observeOutcome(t.actionId);
    if (epoch !== this.epoch) throw new Error('Inspection interrupted. No action resumed.');
    if (!observed?.id || exact(observed.terms) !== exact(t.proposal.terms)) throw new Error('No matching confirmation observed. Remain uncertain; do not retry.');
    this.surface?.reset('confirmation', observed.terms, t.scenario ?? 'standard'); this.surface?.confirm(observed.id);
    // The original uncertain action receipt remains immutable. This is a later read,
    // never a second attempt or an invented successful execution receipt.
    this.publish({ ...this.need(), activity: 'completed', phase: 'confirmed', page: 'confirmation', profile: 'verification', confirmation: observed.id, approval: null, observation: null, mail: 'pending', detail: 'Later fake-site inspection matched the approved terms. Original attempt remains recorded as uncertain; no second submission.' });
    await this.save(); await this.record('reconciled');
  }
  dispose() { this.pause('Simulation paused when you left TAI Activity. Resume when you return.'); hosts.delete(this); for (const fn of presenceListeners) fn(); }
}

/** Read-only recovery projection; never starts a task or reuses an old observation/approval. */
export async function readHandsTaskForContext(): Promise<HandsTask | null> {
  const live = handsPresence(); if (live) return copy(live);
  const raw = await idbGetStrict(KEY); if (typeof raw !== 'string') return null;
  const task = JSON.parse(raw) as HandsTask;
  if (task.schema !== 1 || typeof task.id !== 'string' || !Number.isSafeInteger(task.revision)) throw new Error('Stored task state is unavailable.');
  return { ...task, observation: null, approval: null, phase: task.phase === 'confirmed' ? 'confirmed' : task.phase === 'executing' || task.phase === 'uncertain' ? 'uncertain' : 'paused',
    detail: task.phase === 'confirmed' ? task.detail : 'Recovered task; fresh inspection and explicit owner resume are required.' };
}
export function createParkingRehearsal(requireSurface = false) {
  let attemptCount = 0;
  let failure: 'none' | 'timeout-after-submit' = 'none';
  const siteKey = 'tai:hands:fake-site:v1';
  type FakeBooking = { actionId: string; id: string; terms: ParkingTerms };
  const readSite = async (): Promise<FakeBooking[]> => {
    const raw = await idbGetStrict(siteKey);
    const rows = typeof raw === 'string' ? JSON.parse(raw) : [];
    if (!Array.isArray(rows)) throw new Error('Fake site unavailable. No submission enabled.');
    return rows;
  };
  const pilot: HandsPilot = new HandsPilot({ now: Date.now, record: recordHandsActivity,
    read: async () => { const value = await idbGetStrict(KEY); return typeof value === 'string' ? value : undefined; },
    write: value => idbPutStrict(KEY, value),
    execute: async (actionId, terms, signal) => {
      if (signal.aborted) throw new Error('Stopped before simulated submission.');
      const rows = await readSite();
      if (rows.some(row => row.actionId === actionId)) throw new Error('Fake site already holds this attempt. Inspect it; no retry.');
      if (signal.aborted) throw new Error('Stopped before simulated submission.');
      attemptCount++;
      const booking = { actionId, id: `FAKE-RDU-${crypto.randomUUID().slice(0, 8)}`, terms };
      await idbPutStrict(siteKey, JSON.stringify([...rows.slice(-29), booking]));
      if (failure === 'timeout-after-submit' || pilot.snapshot()?.scenario === 'lost-confirmation') throw new Error('Simulated timeout after the fake site accepted it.');
      return booking;
    },
    observeOutcome: async actionId => (await readSite()).find(row => row.actionId === actionId) ?? null,
  }, requireSurface);
  return { pilot, attempts: () => attemptCount, setFailure: (value: typeof failure) => { failure = value; } };
}
