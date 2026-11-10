// Host-controlled rehearsal for Hands. This module has no native executor or network transport.
// Consequential attempts use the existing durable action records; task context uses existing strict IDB.
import { idbGetStrict, idbPutStrict } from '../../idb';
import { beginAction, finishAction, findAction, paramsDigest } from '../capabilities/actionRecords';

export interface ParkingTerms {
  site: string; airport: string; lot: string; arrival: string; departure: string; timezone: string;
  vehicle: string; options: string[]; amountMinor: number; feesMinor: number; currency: string; materialTerms: string;
}
export type PilotPage = 'search' | 'results' | 'options' | 'login' | 'captcha' | 'payment' | 'confirmation';
export interface PilotObservation { id: string; at: number; revision: number; window: string; page: PilotPage; terms: ParkingTerms; tags: Array<{ id: number; action: 'press' | 'type' | 'select' | 'scroll'; secure?: boolean }> }
export interface HandsTask {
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
let leasedTask: string | null = null;
export function pauseHandsForOwnerAction() { for (const h of hosts) h.pause('Owner gesture changed the workspace. Inspect again before resuming.'); }
export interface PilotDeps {
  read: () => Promise<string | undefined>; write: (value: string) => Promise<void>; now: () => number;
  execute: (actionId: string, terms: ParkingTerms, signal: AbortSignal) => Promise<{ id: string; terms: ParkingTerms }>;
  observeOutcome?: (actionId: string) => Promise<{ id: string; terms: ParkingTerms } | null>;
}
const KEY = 'tai:hands:rehearsal-task:v1';

/** No real browser/OS actions: the only execution binding is the explicit local fake site. */
export class HandsPilot {
  private task: HandsTask | null = null;
  private listeners = new Set<() => void>();
  private epoch = 0;
  private leaseToken = crypto.randomUUID();
  private cancel = new AbortController();
  private writes: Promise<void> = Promise.resolve();
  constructor(private deps: PilotDeps) {}
  snapshot = () => this.task;
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private publish(next: HandsTask) { this.task = next; for (const fn of this.listeners) fn(); }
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
      this.publish({ ...t, phase: pending ? 'uncertain' : t.phase === 'confirmed' ? 'confirmed' : 'paused', profile: 'conversation', observation: null, approval: null,
        detail: pending ? 'An attempt may have happened before restart. Check it; automatic retry is blocked.' : 'Task restored. Inspect the fake page and explicitly resume.' });
    } else this.publish({ schema: 1, id: crypto.randomUUID(), goal: 'Rehearse covered RDU parking with dummy data', revision: 1, phase: 'planning', profile: 'planning', constraints: ['covered'], observation: null, proposal: null, approval: null, actionId: null, confirmation: null, detail: 'Fake site only. Nothing can reach parkrdu.com or make a charge.', mail: 'pending' });
    await this.save();
  }
  pause(reason = 'Paused. No queued action will resume automatically.') {
    this.epoch++; this.cancel.abort(); this.cancel = new AbortController();
    if (leasedTask === this.leaseToken) leasedTask = null;
    if (!this.task) return;
    this.publish({ ...this.task, phase: this.task.phase === 'executing' ? 'uncertain' : this.task.phase === 'confirmed' ? 'confirmed' : this.task.phase === 'uncertain' ? 'uncertain' : 'paused', profile: 'conversation', observation: null, approval: null, detail: reason });
    void this.save().catch(() => { if (this.task) this.publish({ ...this.task, detail: 'Paused, but recovery state could not be saved. No action enabled.' }); });
  }
  async revise(goal: string, covered: boolean) {
    this.pause('Requirement changed. Previous approval and observation are invalid.');
    const t = this.need();
    if (t.phase === 'uncertain') throw new Error('Reconcile the uncertain attempt before changing or retrying it.');
    this.publish({ ...t, goal: goal.slice(0, 500), constraints: covered ? ['covered'] : [], revision: t.revision + 1, phase: 'planning', profile: 'planning', proposal: null, approval: null, observation: null, actionId: null, confirmation: null, mail: 'pending' });
    await this.save();
  }
  private need() { if (!this.task) throw new Error('Open the rehearsal first.'); return this.task; }
  async inspect(page: PilotPage, terms: ParkingTerms, window = FIXTURE_WINDOW) {
    const t = this.need();
    if (t.phase === 'executing') { this.pause('Page changed during execution. Reconcile the attempted action.'); throw new Error('Owner takeover during execution.'); }
    if (window !== FIXTURE_WINDOW) throw new Error('Only the local fake window is allowlisted.');
    if (!Number.isSafeInteger(terms.amountMinor) || terms.amountMinor < 0 || !Number.isSafeInteger(terms.feesMinor) || terms.feesMinor < 0 || terms.feesMinor > terms.amountMinor || !terms.timezone || !terms.materialTerms) throw new Error('Incomplete price, fees, timezone or material terms.');
    if (Date.parse(terms.departure) <= Date.parse(terms.arrival) || !Number.isFinite(Date.parse(terms.arrival))) throw new Error('Invalid parking dates.');
    const changed = t.proposal && exact(t.proposal.terms) !== exact(terms);
    const observation: PilotObservation = { id: crypto.randomUUID(), at: this.deps.now(), revision: t.revision, window, page, terms: copy(terms), tags: [{ id: 1, action: 'press', secure: page === 'login' || page === 'captcha' }] };
    this.publish({ ...t, profile: 'inspection', observation, approval: null, proposal: t.phase === 'uncertain' ? t.proposal : null,
      detail: page === 'login' || page === 'captcha' ? 'Owner handoff required. No password, card or CAPTCHA automation.' : changed ? 'Terms changed. A new proposal and exact approval are required.' : 'Fresh read-only observation of the local fake page.' });
    await this.save(); return copy(observation);
  }
  private observation() {
    const t = this.need(), o = t.observation;
    if (!o || o.window !== FIXTURE_WINDOW || o.revision !== t.revision || this.deps.now() - o.at > 30000 || o.at > this.deps.now()) throw new Error('Observation is stale or mismatched. Inspect again.');
    return o;
  }
  validateTag(observationId: string, tag: number, action: 'press' | 'type' | 'select' | 'scroll') {
    const o = this.observation();
    if (o.id !== observationId) throw new Error('Tag belongs to an obsolete observation.');
    const control = o.tags.find(c => c.id === tag && c.action === action);
    if (!control || control.secure) throw new Error('Control is unavailable or owner-handled.');
  }
  async propose() {
    const t = this.need(), o = this.observation();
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
      this.publish({ ...this.need(), phase: 'executing', profile: 'execution', actionId: id, detail: 'Attempting one local simulated submission.' });
      await this.save();
      if (signal.aborted || epoch !== this.epoch) throw new Error('Stopped before dispatch.');
      beginAction({ actionId: id, activityId: id, capabilityId: 'hands.fixture.commit', title: 'Local parking simulation', paramsDigest: p!.digest, params: `${p!.terms.airport} · ${p!.terms.lot} · ${p!.terms.amountMinor} ${p!.terms.currency} minor units · fake only`, approval: { by: 'owner', at: t.approval!.at, policy: 'exact fixture proposal only' }, attemptedAt: this.deps.now(), turnId: null });
      const result = await this.deps.execute(id, copy(p!.terms), signal);
      if (signal.aborted || epoch !== this.epoch || !result.id || exact(result.terms) !== exact(p!.terms)) throw new Error('Attempt outcome cannot be confirmed against approved details.');
      if (!finishAction(id, 'completed', 'Simulated confirmation observed; no real booking.')) throw new Error('Outcome record write failed.');
      this.publish({ ...this.need(), phase: 'confirmed', profile: 'verification', confirmation: result.id, approval: null, observation: null, detail: 'Fake confirmation and approved booking details match. Email pending; do not submit again.' });
      await this.save();
    } catch (e) {
      const attempted = id && findAction(id);
      if (attempted && !attempted.outcome) finishAction(id!, 'uncertain', 'The simulated effect may have happened. Inspect before any retry.');
      if (attempted) { this.publish({ ...this.need(), phase: 'uncertain', profile: 'verification', approval: null, observation: null, detail: 'Outcome uncertain. A repeated submission is blocked until reconciled.' }); await this.save(); }
      else if (this.task?.phase === 'executing') { this.publish({ ...this.task, phase: 'paused', approval: null, detail: 'No durable action intent; nothing dispatched.' }); await this.save(); }
      throw e;
    } finally { if (leasedTask === this.leaseToken) leasedTask = null; }
  }
  async verifyMail(account: 'correct' | 'wrong' | 'unavailable', reference: string | null) {
    const t = this.need();
    const mail = account === 'wrong' ? 'wrong-account' : account === 'unavailable' ? 'unavailable' : reference && reference === t.confirmation ? 'matched' : 'pending';
    this.publish({ ...t, profile: 'verification', mail, detail: mail === 'matched' ? 'Fake page and correct-account email reference match.' : 'Confirmation page stands; email is pending or unavailable. No repeat booking.' }); await this.save();
  }
  async reconcile() {
    const t = this.need(), epoch = this.epoch;
    if (t.phase !== 'uncertain' || !t.actionId || !t.proposal || !this.deps.observeOutcome) throw new Error('No uncertain attempt can be inspected.');
    const observed = await this.deps.observeOutcome(t.actionId);
    if (epoch !== this.epoch) throw new Error('Inspection interrupted. No action resumed.');
    if (!observed?.id || exact(observed.terms) !== exact(t.proposal.terms)) throw new Error('No matching confirmation observed. Remain uncertain; do not retry.');
    // The original uncertain action receipt remains immutable. This is a later read,
    // never a second attempt or an invented successful execution receipt.
    this.publish({ ...this.need(), phase: 'confirmed', profile: 'verification', confirmation: observed.id, approval: null, observation: null, mail: 'pending', detail: 'Later fake-site inspection matched the approved terms. Original attempt remains recorded as uncertain; no second submission.' });
    await this.save();
  }
  dispose() { this.pause('Rehearsal page left. Explicit resume and fresh inspection required.'); hosts.delete(this); }
}

export function createParkingRehearsal() {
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
  const pilot = new HandsPilot({ now: Date.now,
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
      if (failure === 'timeout-after-submit') throw new Error('Simulated timeout after the fake site accepted it.');
      return booking;
    },
    observeOutcome: async actionId => (await readSite()).find(row => row.actionId === actionId) ?? null,
  });
  return { pilot, attempts: () => attemptCount, setFailure: (value: typeof failure) => { failure = value; } };
}
