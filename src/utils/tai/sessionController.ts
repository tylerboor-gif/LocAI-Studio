import { abortable } from './abortable';
/**
 * v6.8.3 P0 — TAI SESSION CONTROLLER.
 *
 * Owns ONE conversation: the session record, which adapter is live, audio ownership,
 * interruption and adapter switching. It is deliberately independent of React and of Test Lab
 * so v6.9 can host the same controller on the Welcome surface without extraction.
 *
 * Authority stays with LocAI: the controller has no navigation, send, spend-admission or tool
 * callbacks. Hosts observe facts through `observe` (Test Lab forwards them to its event bus) and
 * decide everything consequential themselves.
 */
import { hasWords } from '../../../scripts/tai-native/has-words.mjs';   // v6.9 s6 (B3)
import { AudioCoordinator, type AudioOwnership } from './audioCoordinator';
import { geminiLiveConsentProblem } from './geminiLiveConsent';
import {
  newTaiSession, reduceTaiSession, quietEndLine, type TaiSessionEnded,
  type TaiSessionEvent, type TaiSessionMode, type TaiSessionV1, type TaiSpendBasisV1,
  hybridPaid, PAID_EGRESS,   // v6.8.8.7 s5 (U2)
  type TaiSessionErrorV1,
} from './sessionProtocol';
import type { TaiAdapterEvent, TaiVoiceAdapter } from './voiceAdapter';
import { REALTIME_TOOL_NAMES } from '../../../scripts/tai-native/realtime-tools.mjs';   // v6.8.8.10 s3 (Gate B)

export interface TaiPaidConsent {
  /** The exact published base rate the owner saw and accepted. Must match the adapter disclosure. */
  acknowledgedRatePerMinuteUsd?: number;
  /** Owner duration cap. Not a vendor-enforced ceiling; the controller stops the session when reached. */
  capMs: number;
  /** Tools the owner enabled: v6.8.8.10 s3, only realtime tools by name (realtime-tools.mjs), as his switches allow; else empty. */
  tools: string[];
  profileId?: string;
  profileRevision?: number;
  voiceId?: string | null;
  tier?: 'free' | 'paid';
  audioEgressConsent?: boolean;
  acknowledgedPrivacy?: string;
  pricingAsOf?: string;
  allowUnknownExposure?: boolean;
  budgetUsd?: number;
  budgetMode?: 'hard' | 'advisory';
  resume?: boolean;
}

/** v6.8.6.3 Gate S round 2 (CORR-03): what happened to an owner's typed turn. */
export type TaiTypedOutcome = { outcome: 'accepted'; turnId: string; done: Promise<void> } | { outcome: 'blocked'; reason: string };

export interface TaiTimers {
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (id: unknown) => void;
}

export interface TaiSessionControllerOptions {
  adapters: Partial<Record<TaiSessionMode, () => TaiVoiceAdapter>>;
  /** v6.8.8.8 s1 (B1): is the conversation replay running (the host passes telemetry/replayGate.ts replayRunning; the
   *  controller layer imports nothing of the host's)? A conversation started while it is carries the replay's mark. */
  replayMark?: () => boolean;
  /** Accepted (non-stale) events, after reduction. Presentation/observation only. */
  observe?: (event: TaiSessionEvent, session: TaiSessionV1) => void;
  /** Final connection facts; the host owns durable accounting. No audio or transcript. */
  onClosed?: (session: TaiSessionV1, connectedAt: number, consent: TaiPaidConsent | null) => void | Promise<void>;
  now?: () => number;
  newId?: (prefix: string) => string;
  timers?: TaiTimers;
  /** Spend meter cadence. */
  meterMs?: number;
  /** v6.8.6.3 Gate A (A04): the host's Zero-egress check. A sentence means a session that would leave this Mac (any
   *  adapter whose egress is not 'none') must not connect; null means it may. The controller itself reads no settings. */
  /** v6.8.8.10 s3 (Gate A3): told the session's egress, so a realtime cloud voice can be held to his standing switch. */
  egressBlocked?: (egress: string) => string | null;
}

const defaultTimers: TaiTimers = {
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
  clearInterval: id => globalThis.clearInterval(id as ReturnType<typeof setInterval>),
};

export class TaiSessionController {
  private session: TaiSessionV1;
  private adapter: TaiVoiceAdapter | null = null;
  private abort: AbortController | null = null;
  private mic: AudioOwnership | null = null;
  private playback: AudioOwnership | null = null;
  private meter: unknown = null;
  private connectedAt: number | null = null;
  private consent: TaiPaidConsent | null = null;
  private readonly listeners = new Set<() => void>();
  readonly audio = new AudioCoordinator();
  private readonly now: () => number;
  private readonly newId: (prefix: string) => string;
  private readonly timers: TaiTimers;
  private epochSeq = 0;
  private stopRevision = 0;
  /** Serializes start/stop so a rapid Apple↔Grok switch can never overlap two live adapters. */
  private queue: Promise<unknown> = Promise.resolve();
  /** v6.8.7.4 D1.7: a newer typed turn or Desk Lab event waiting for the reply that is speaking to finish (at most one). */
  private waiting: { epoch: number; run: () => void; drop: () => void } | null = null;

  constructor(private readonly opts: TaiSessionControllerOptions) {
    this.now = opts.now ?? (() => Date.now());
    this.newId = opts.newId ?? (p => `${p}-${this.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    this.timers = opts.timers ?? defaultTimers;
    this.session = newTaiSession({ sessionId: this.newId('tai'), mode: 'text', at: this.now(), replay: this.opts.replayMark?.() === true });
  }

  /* ── observable store (useSyncExternalStore-compatible) ── */
  getSnapshot = (): TaiSessionV1 => this.session;
  /** v6.8.5.3 Gate C — the style the live local session uses from its next turn. */
  private liveBehavior: import('./behaviorPrefs').TaiBehaviorPrefs | undefined;
  /**
   * v6.8.5.3 Gate C — the owner changed TIA's communication style. A live LOCAL session (no egress) uses it from the
   * next turn: same TIA, same session, no reconnect. A paid/Live realtime session cannot update its instructions safely,
   * so the change is PENDING for the next explicitly approved session — never a silent reconnect, bill or "applied".
   * With nothing live, the next explicit start uses it. Returns what happened.
   */
  applyBehavior(prefs: import('./behaviorPrefs').TaiBehaviorPrefs): 'next-turn' | 'pending-next-session' | 'next-start' {
    const live = !['idle', 'stopped', 'error'].includes(this.session.state) && !!this.adapter;
    if (!live) return 'next-start';
    if (this.adapter!.disclosure.egress !== 'none') {
      this.session = { ...this.session, behaviorPendingHash: prefs.hash === this.session.behaviorHash ? undefined : prefs.hash };
      this.listeners.forEach(fn => fn()); return 'pending-next-session';
    }
    this.liveBehavior = prefs;
    this.session = { ...this.session, behaviorHash: prefs.hash, behaviorPendingHash: undefined };
    this.listeners.forEach(fn => fn()); return 'next-turn';
  }
  /** v6.8.8.14 s3 (0.2): the microphone is open, or was asked for and is still opening. */
  get microphoneAsked(): boolean { return !!this.mic; }
  /** v6.8.8.14 s3 (0.2): the thing an ended conversation's error was about works again: the line goes, the conversation stays ended. */
  clearError(errorAt: number): boolean { return this.dispatch({ type: 'error.cleared', epoch: this.session.epoch, at: this.now(), errorAt }); }
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  get currentAdapter(): TaiVoiceAdapter | null { return this.adapter; }
  modes(): TaiSessionMode[] { return Object.keys(this.opts.adapters) as TaiSessionMode[]; }
  adapterFor(mode: TaiSessionMode): TaiVoiceAdapter | null { return this.opts.adapters[mode]?.() ?? null; }

  private dispatch(event: TaiSessionEvent) {
    const next = reduceTaiSession(this.session, event);
    if (next === this.session) return false;
    this.session = next;
    try { this.opts.observe?.(event, next); } catch { /* an observer can never break the conversation */ }
    this.listeners.forEach(fn => fn());
    return true;
  }

  private sinkFor(epoch: number, mode: TaiSessionMode) {
    return {
      emit: (e: TaiAdapterEvent) => {
        if (epoch !== this.session.epoch || !this.adapter) return; // stale or torn-down adapter: discarded before reduction
        const event = { ...e, epoch, ...(e.type==='response.started'&&!e.speechSource ? {speechSource: mode==='qwen-text'?'none':mode==='qwen-local'?'apple-native':mode==='xai-realtime'?'xai-native':mode==='openai-live'?'openai-native':mode.startsWith('gemini-live-')?'google-native':undefined} : {}) } as TaiSessionEvent;
        /* v6.9 session 6 (B3): a spoken turn has a word in it, whichever voice heard it. "." for a breath is taken off the screen, and nobody is asked about it. */
        if (event.type === 'user.final' && event.source !== 'typed' && !event.revision && !hasWords(event.text)) { this.dispatch({ type: 'user.partial-withdrawn', epoch, at: event.at, turnId: event.turnId }); return; }
        /* Playback ownership follows real playback facts. */
        if (event.type === 'playback.started') {
          try { this.playback = this.audio.acquire('playback', mode, epoch); }
          catch (err) { this.dispatch({ type: 'error', epoch, at: this.now(), reason: String((err as Error).message), retryable: true }); void this.stop('Audio ownership failed'); return; }
        }
        const accepted = this.dispatch(event);
        if (accepted && this.session.state==='error' && ['qwen-local','qwen-text','apple-local','gemini-live-free','gemini-live-paid','openai-live'].includes(mode)) void this.stop('Adapter connection ended');
        if (event.type === 'playback.ended' || event.type === 'response.cancelled' || event.type === 'response.text-only') { this.audio.release(this.playback); this.playback = null; }
        if (this.waiting && !this.isSpeaking()) this.runWaiting();   // v6.8.7.4 D1.7: the reply finished speaking
        if (event.type === 'session.connected' && accepted) this.startMeter(epoch, event.at);
        if (event.type === 'mic.stopped' && event.reason !== 'switch') { this.audio.release(this.mic); this.mic = null; }
        // v6.8.8.6 session 5B R1: listening ended after the quiet stretch (she has said so): the conversation ends here, as
        // a stop does, so its record is kept whole; the stage shows why.
        if (event.type === 'mic.stopped' && event.reason === 'idle' && accepted) {
          const idleSec = event.idleSec ?? 300;
          void this.stop('ended after a quiet stretch', { at: event.at, why: 'quiet', idleSec, line: quietEndLine(idleSec) });
        }
        /* Natural barge-in: the owner started speaking while TIA is audible. One place decides it. */
        if (event.type === 'user.speech-started' && this.adapter?.capabilities.bargeIn === 'natural' && this.session.activeResponseId)
          void this.interrupt('user-speech');
      },
    };
  }

  /** Start (or switch to) a mode. Paid modes require explicit consent matching the disclosed rate. */
  start(mode: TaiSessionMode, opts: { voiceId?: string | null; consent?: TaiPaidConsent; behavior?: import('./behaviorPrefs').TaiBehaviorPrefs;
    /** v6.8.6.3 Gate S round 2 (CORR-03): false starts the session for typed conversation only: the adapter connects (its
     *  brain and voice), but the microphone is neither acquired nor started. Default true (unchanged). */
    capture?: boolean } = {}): Promise<TaiSessionV1> {
    const requestedRevision = this.stopRevision;
    const run = async () => {
      if (requestedRevision !== this.stopRevision) return this.session;
      const factory = this.opts.adapters[mode];
      if (mode !== 'text' && !factory) throw new Error(`No ${mode} adapter is installed`);
      const adapter = factory?.() ?? null;
      if (adapter) {
        const d = adapter.disclosure;
        // v6.8.6.3 Gate A (A04): Zero-egress means nothing leaves this Mac, so a cloud voice session does not connect.
        const egressBlocked = d.egress !== 'none' ? this.opts.egressBlocked?.(d.egress) ?? null : null;
        if (egressBlocked) throw new Error(egressBlocked);
        const gemini = d.egress === 'google-live';
        if (gemini) {
          // v6.8.4.1 R3 — one tier-aware contract: Free needs privacy/egress/duration; only Paid needs financial authority.
          const problem = geminiLiveConsentProblem(opts.consent, { profileId: d.profileId, profileRevision: d.profileRevision, tier: d.tier, privacy: d.privacy, rateAsOf: d.rateAsOf }, opts.voiceId ?? null);
          if (problem) throw new Error(`${problem} Review the Gemini Live session approval before connecting.`);
        }
        const paid = !gemini && (d.costClass === 'paid' || (d.ratePerMinuteUsd ?? 0) > 0 || d.egress === 'xai-realtime' || d.egress === 'openai-live');
        if (paid) {
          const c = opts.consent;
          if (!c) throw new Error('This voice session is billed by the provider. Review the cost disclosure and consent before connecting.');
          if (adapter.disclosure.ratePerMinuteUsd == null || c.acknowledgedRatePerMinuteUsd !== adapter.disclosure.ratePerMinuteUsd)
            throw new Error('The consented rate does not match the current disclosure; review it again.');
          if (!(c.capMs > 0) || !Number.isFinite(c.capMs)) throw new Error('A finite session duration cap is required.');
          // v6.8.8.10 s3 (Gate B): only her realtime tools, by name, as his switches put them in the consent (realtime-tools.mjs)
          if (c.tools.some(t => !(REALTIME_TOOL_NAMES as readonly string[]).includes(t))) throw new Error('A provider tool LocAI never offers was named; nothing was enabled.');
        }
        if (!gemini && d.egress !== 'none' && !paid) throw new Error('External session cost is Unknown; no connection is authorized.');
      }
      await this.stopNow('switch');
      if (requestedRevision !== this.stopRevision) { adapter?.dispose(); return this.session; }
      const epoch = ++this.epochSeq;
      this.session = newTaiSession({ sessionId: this.newId('tai'), mode, at: this.now(), epoch, voice: { adapter: mode, id: opts.voiceId ?? null, label: null }, replay: this.opts.replayMark?.() === true });
      this.session.behaviorHash = opts.behavior?.hash;
      this.liveBehavior = opts.behavior;
      if (adapter?.disclosure.egress === 'google-live') this.session.billing = { provider:'gemini',profileId:adapter.disclosure.profileId!,tier:adapter.disclosure.tier ?? 'unknown',costClass:adapter.disclosure.costClass ?? 'unknown',modality:'tokens',entitlement:'unverified',pricingAsOf:adapter.disclosure.rateAsOf };
      this.consent = opts.consent ?? null;
      this.listeners.forEach(fn => fn());
      if (!adapter) return this.session; // text mode: typed conversation only
      this.adapter = adapter;
      this.abort = new AbortController();
      // v6.8.8.7 s5 (U2): the hybrid with a paid model selected: the audio stays here and its deep turns go to that provider.
      const paidNow = mode === 'qwen-apple' && adapter.disclosure.egress === 'none' ? hybridPaid() : null;
      this.dispatch({ type: 'session.requested', epoch, mode, at: this.now(), egress: paidNow ? PAID_EGRESS[paidNow.provider] : adapter.disclosure.egress });
      if (this.consent) this.dispatch({ type: 'spend.updated', epoch, at: this.now(), spend: this.spendBasis(0) });
      const signal = this.abort.signal;
      try {
        const capture = adapter.capabilities.capture && opts.capture !== false;
        if (capture) this.mic = this.audio.acquire('microphone', mode, epoch);
        await abortable(adapter.connect({ sink: this.sinkFor(epoch, mode), voiceId: opts.voiceId ?? null, behavior: opts.behavior, signal,
          getBehavior: () => epoch === this.session.epoch ? this.liveBehavior : opts.behavior,
          sessionId: this.session.sessionId, consent: this.consent ?? undefined,
          getConversation: () => epoch === this.session.epoch ? this.session.turns : [] }), signal);
        if (epoch !== this.session.epoch || this.abort?.signal.aborted) return this.session; // superseded/cancelled while connecting
        if (capture) await abortable(adapter.startCapture(), signal);
      } catch (err) {
        if (epoch === this.session.epoch && !signal.aborted) {
          this.dispatch({ type: 'error', epoch, at: this.now(), reason: (err as Error)?.message ?? String(err), retryable: (err as { retryable?: boolean })?.retryable ?? true, hint: 'Typed conversation still works. Nothing falls back to a paid service.', ...(typeof (err as { code?: unknown })?.code === 'string' ? { code: (err as { code: string }).code } : {}), ...((err as { localStart?: unknown })?.localStart ? { localStart: (err as { localStart: NonNullable<TaiSessionErrorV1['localStart']> }).localStart } : {}) });
          await this.teardown('connect failed');
        } else if (epoch === this.session.epoch && this.adapter === adapter) {
          await this.teardown('startup cancelled');
        }
      }
      return this.session;
    };
    const task = this.queue.then(run, run);
    this.queue = task.catch(() => undefined);
    return task;
  }

  /** v6.8.6.3 Gate S round 2 (CORR-03): an owner's typed turn, with an explicit outcome. `accepted` means the turn was
   *  recorded AND handed to a live responder (its reply is `done`); `blocked` means nothing was sent, with the reason, so the
   *  composer keeps the draft. Same authority as `say`: never navigates, never starts a session itself. */
  /** v6.8.6.3 Stage 3 F0.2: the caller binds its origin to THIS turn id (`bind`, before any responder sees the turn;
   *  `release` when the responder finished), so the dispatcher attributes the turn's actions to it and to nothing else.
   *  `from` is the transcript's owner-chosen words ("from iPhone"). The controller itself imports nothing for this. */
  async submitTyped(text: string, opts: { from?: string; bind?: (turnId: string) => void; release?: (turnId: string) => void; /** v6.9 s6 (B2): said into his iPhone; and the turn of his that he went on from */ spoken?: true; goesOn?: string } = {}): Promise<TaiTypedOutcome> {
    const trimmed = text.trim();
    if (!trimmed) return { outcome: 'blocked', reason: 'Nothing to send.' };
    const s = this.session;
    if (!this.adapter || s.mode === 'text') return { outcome: 'blocked', reason: 'No TIA conversation is running, so nothing would answer.' };
    if (this.adapter.capabilities.responder === 'none') return { outcome: 'blocked', reason: 'This session has no responder.' };
    if (['idle', 'stopped', 'error', 'requesting-permission', 'connecting', 'recovering'].includes(s.state)) return { outcome: 'blocked', reason: s.state === 'error' ? `The session stopped: ${s.error?.reason ?? 'an error'}.` : `The session is ${s.state}; try again in a moment.` };
    /* v6.9 session 6 (B2). Cause (Ty's iPhone, 12-30): the rest of a sentence he had paused in came as a turn of its own: the answer to the first half was stopped as if he had pressed Stop
       (`interrupt-control`), and "January 14th." was answered alone. While nothing else was said since, it is the same turn, longer, as LocAI Voice's own revisions are at the
       Mac (`lateRevision: 'joined'`): what she had begun is taken back, and the whole sentence is answered once. */
    if (opts.goesOn && s.turns.filter(t => t.role === 'user').at(-1)?.id === opts.goesOn) return this.sendLonger(opts.goesOn, trimmed, opts, s.epoch);
    // v6.8.7.4 D1.7: a reply already speaking is not cut off by a newer typed turn: the turn waits its turn (Ty's Stop and
    // talking over it still stop the reply, and Stop drops the waiting turn too). One still thinking is replaced as before.
    const turnId = this.newId('typed');
    opts.bind?.(turnId);
    return this.sendTyped(turnId, trimmed, opts, s.epoch);
  }
  /** How often each turn was sent: an answer that was taken back does not end what the next one is still doing for the same turn. */
  private readonly sent = new Map<string, number>();
  private async sendLonger(turnId: string, trimmed: string, opts: { bind?: (turnId: string) => void; release?: (turnId: string) => void }, epochAtSubmit: number): Promise<TaiTypedOutcome> {
    const run = this.runOf(turnId);
    opts.bind?.(turnId);
    const reply = this.session.activeResponseId, adapter = this.adapter;
    if (!adapter) { opts.release?.(turnId); return { outcome: 'blocked', reason: 'The session ended.' }; }
    if (reply) {
      this.audio.release(this.playback); this.playback = null;
      await adapter.interrupt(reply);
      this.dispatch({ type: 'response.cancelled', epoch: epochAtSubmit, at: this.now(), responseId: reply, remote: false });   // an adapter that said so already changes nothing
    }
    if (this.adapter !== adapter || this.session.epoch !== epochAtSubmit) { opts.release?.(turnId); return { outcome: 'blocked', reason: 'The session ended.' }; }
    this.dispatch({ type: 'user.final', epoch: epochAtSubmit, at: this.now(), turnId, text: trimmed, source: 'typed', revision: true, voiceTiming: { closedOn: 'settled', lateRevision: 'joined' } });
    return { outcome: 'accepted', turnId, done: this.answer(adapter, turnId, trimmed, run, opts.release) };
  }
  private runOf(turnId: string): number { const n = (this.sent.get(turnId) ?? 0) + 1; this.sent.delete(turnId); this.sent.set(turnId, n); while (this.sent.size > 100) this.sent.delete(this.sent.keys().next().value!); return n; }
  private answer(adapter: TaiVoiceAdapter, turnId: string, text: string, run: number, release?: (turnId: string) => void): Promise<void> {
    const epoch = this.session.epoch;
    return adapter.sendText(turnId, text).finally(() => { if (this.sent.get(turnId) === run) release?.(turnId); }).then(() => undefined, (err) => {
      // A responder that refuses the turn outright (e.g. it lost its context) is reported, never silently dropped.
      if (epoch === this.session.epoch) this.dispatch({ type: 'error', epoch, at: this.now(), reason: (err as Error)?.message ?? String(err), retryable: true, hint: 'Your typed turn was recorded; send it again once TIA is ready.' });
    });
  }
  private async sendTyped(turnId: string, trimmed: string, opts: { from?: string; spoken?: true; release?: (turnId: string) => void }, epochAtSubmit: number): Promise<TaiTypedOutcome> {
    if (this.isSpeaking()) {
      let finished: () => void = () => {};
      const done = new Promise<void>(r => { finished = r; });
      this.wait(epochAtSubmit, () => { void this.sendTyped(turnId, trimmed, opts, epochAtSubmit).then(out => out.outcome === 'accepted' ? out.done : undefined).finally(finished); }, () => { opts.release?.(turnId); finished(); });
      return { outcome: 'accepted', turnId, done };
    }
    if (this.session.activeResponseId && this.session.epoch === epochAtSubmit) await this.interrupt('stop-control', true);
    const adapter = this.adapter, epoch = this.session.epoch;
    if (!adapter || epoch !== epochAtSubmit) { opts.release?.(turnId); return { outcome: 'blocked', reason: 'The session ended.' }; }
    if (!this.dispatch({ type: 'user.typed', epoch, at: this.now(), turnId, text: trimmed, ...(opts.from ? { from: opts.from } : {}), ...(opts.spoken ? { spoken: true as const } : {}) })) { opts.release?.(turnId); return { outcome: 'blocked', reason: 'The session did not take the turn.' }; }
    return { outcome: 'accepted', turnId, done: this.answer(adapter, turnId, trimmed, this.runOf(turnId), opts.release) };
  }

  /**
   * v6.8.7.1.3 (Ty): a conversation started by typing (`capture: false`) switches to voice in the same session: the
   * microphone is acquired and the adapter starts listening, exactly as a voice start does after connecting. Nothing
   * else changes (same brain, same turns, same approvals). Refused, with the reason, when there is no live session, the
   * adapter cannot capture, or the microphone is already on.
   */
  async startCapture(): Promise<{ started: boolean; reason?: string }> {
    const adapter = this.adapter, s = this.session, epoch = s.epoch;
    if (!adapter || s.mode === 'text' || ['idle', 'stopped', 'error', 'requesting-permission', 'connecting', 'recovering'].includes(s.state)) return { started: false, reason: 'No TIA conversation is running.' };
    if (!adapter.capabilities.capture) return { started: false, reason: 'This option has no microphone.' };
    if (this.mic || s.captureActive) return { started: false, reason: 'The microphone is already on.' };
    try {
      this.mic = this.audio.acquire('microphone', s.mode, epoch);
      await adapter.startCapture();
      return { started: true };
    } catch (err) {
      if (epoch === this.session.epoch) { this.audio.release(this.mic); this.mic = null; }
      return { started: false, reason: String((err as Error)?.message ?? err) };
    }
  }

  /** Record a typed user turn and hand it to the live responder, if any. Never navigates or sends to LocAI. */
  async say(text: string): Promise<string | null> {
    const trimmed = text.trim();
    if (!trimmed) return null;
    if (this.isSpeaking()) {   // v6.8.7.4 D1.7: waits for the reply that is speaking, as a typed turn does
      const epoch = this.session.epoch;
      return new Promise<string | null>(resolve => this.wait(epoch, () => { void this.say(trimmed).then(resolve, () => resolve(null)); }, () => resolve(null)));
    }
    if (this.session.activeResponseId) await this.interrupt('stop-control', true);
    const turnId = this.newId('typed');
    if (!this.dispatch({ type: 'user.typed', epoch: this.session.epoch, at: this.now(), turnId, text: trimmed })) return null;
    if (this.adapter && this.adapter.capabilities.responder !== 'none') await this.adapter.sendText(turnId, trimmed);
    return turnId;
  }

  /** v6.8.7.4 D1.7: TIA's reply has played its first sound and is still going (thinking is not speaking). */
  private isSpeaking(): boolean {
    const id = this.session.activeResponseId;
    if (!id) return false;
    const a = this.session.turns.find(t => t.role === 'assistant' && t.responseId === id);
    return !!a && a.role === 'assistant' && (a.delivery === 'playing' || a.playbackStartedAt != null);
  }
  /** Keep one turn waiting for the speaking reply to finish; a later one replaces it (the earlier is dropped, said by `drop`).
   *  (A stop cause noted for it by the caller lapses on its own: telemetry/turnTimings.ts keeps one for two seconds.) */
  private wait(epoch: number, run: () => void, drop: () => void) {
    const before = this.waiting;
    this.waiting = { epoch, run, drop };
    try { before?.drop(); } catch { /* a dropped turn never breaks the conversation */ }
  }
  private runWaiting() {
    const w = this.waiting; this.waiting = null;
    if (!w) return;
    if (w.epoch !== this.session.epoch || !this.adapter || ['idle', 'stopped', 'error'].includes(this.session.state)) { w.drop(); return; }
    // After the current event is reduced and observed: the finished reply's own receipt goes first.
    queueMicrotask(() => { if (w.epoch === this.session.epoch && this.adapter) w.run(); else w.drop(); });
  }
  /** Stop, an interruption and the end of the conversation drop the waiting turn (house rule 3). */
  private dropWaiting() { const w = this.waiting; this.waiting = null; try { w?.drop(); } catch { /* never breaks a stop */ } }

  /** Idempotent interruption. Stops audible output first, then cancels remotely where supported. `replacing`: a newer
   *  turn is taking over a reply that has not spoken yet (internal); anything else also drops a waiting turn. */
  async interrupt(cause: 'user-speech' | 'stop-control' | 'keyword' = 'stop-control', replacing = false): Promise<boolean> {
    if (!replacing) this.dropWaiting();
    const id = this.session.activeResponseId;
    if (!id) return false;
    this.dispatch({ type: 'interruption.detected', epoch: this.session.epoch, at: this.now(), cause });
    this.audio.release(this.playback); this.playback = null;
    await this.adapter?.interrupt(id);
    return true;
  }

  /** Stop the conversation: capture, playback, transport, meter. Always safe. */
  stop(reason = 'stopped by owner', ended?: TaiSessionEnded): Promise<void> {
    // Abort setup/generation now; serialized cleanup must not wait out a model load.
    this.stopRevision++;
    this.abort?.abort();
    this.dropWaiting();   // v6.8.7.4 D1.7: nothing queued resumes behind Ty's back
    const run = () => this.stopNow(reason, ended);
    const task = this.queue.then(run, run);
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async stopNow(reason: string, ended?: TaiSessionEnded) {
    if (!this.adapter) {
      if (this.session.state !== 'stopped' && this.session.turns.length) this.dispatch({ type: 'session.stopped', epoch: this.session.epoch, at: this.now(), reason, ...(ended ? { ended } : {}) });
      return;
    }
    await this.teardown(reason, ended);
  }

  private async teardown(reason: string, ended?: TaiSessionEnded) {
    const adapter = this.adapter, epoch = this.session.epoch;
    this.dropWaiting();
    this.stopMeter(true); // final derived tick while the adapter's disclosure is still known
    this.adapter = null;
    this.abort?.abort(); this.abort = null;
    try { await adapter?.stop(reason); } catch { /* stop must always complete cleanup */ }
    try { adapter?.dispose(); } catch { /* ditto */ }
    this.audio.releaseOwner(this.session.mode, epoch);
    this.mic = null; this.playback = null;
    this.dispatch({ type: 'session.stopped', epoch, at: this.now(), reason, ...(ended ? { ended } : {}) });
    if (this.connectedAt != null) {
      try { await this.opts.onClosed?.(this.session, this.connectedAt, this.consent); } catch { /* accounting cannot prevent cleanup */ }
    }
    this.connectedAt = null; this.consent = null;
  }

  /* ── spend meter: a DERIVED elapsed-time estimate for metered adapters; never a settled invoice ── */
  private spendBasis(elapsedMs: number): TaiSpendBasisV1 {
    const d = this.adapter?.disclosure;
    if (d?.egress === 'google-live') return { ...this.session.spend, kind:'gemini-live-tokens',elapsedMs,ratePerMinuteUsd:null,estimateUsd:null,confidence:'unknown',
      source:'Provider usage observations are recorded separately; entitlement and final invoice completeness are unverified. Duration is a resource cap, not token billing.',asOf:d.rateAsOf,capMs:this.consent?.capMs??null,toolsEnabled:[...(this.consent?.tools ?? [])],toolChargesUsd:0 };
    const rate = d?.ratePerMinuteUsd ?? null;
    if (!d || !rate) return { ...this.session.spend, kind: 'local-zero', elapsedMs, estimateUsd: 0, confidence: 'local-zero', source: 'On-device speech; no provider request', ratePerMinuteUsd: null };
    const own = this.adapter?.meter?.(elapsedMs) ?? null;   // v6.8.8.13 s5 (B2)
    return {
      kind: d.egress === 'openai-live' ? 'openai-live-minute' : 'xai-realtime-minute', ratePerMinuteUsd: rate, elapsedMs,
      estimateUsd: own ? own.estimateUsd : Math.round(((rate * elapsedMs) / 60000) * 1e6) / 1e6,
      confidence: 'derived', toolsEnabled: [...(this.consent?.tools ?? [])], toolChargesUsd: own ? own.toolChargesUsd : this.consent?.tools.length ? null : 0,
      source: own ? `${d.rateSource ?? 'published rate'} × billable seconds since the session was made (15 at least), plus its tool model's tokens (derived; not an invoice)` : `${d.rateSource ?? 'published rate'} × session elapsed time since connect (provider may bill silence; not an invoice)`,
      asOf: d.rateAsOf, capMs: this.consent?.capMs ?? null,
    };
  }

  private startMeter(epoch: number, connectedAt: number) {
    if (this.connectedAt != null) return; // duplicate connected facts cannot restart billing
    this.connectedAt = connectedAt;
    if (!this.adapter?.disclosure.ratePerMinuteUsd && this.adapter?.disclosure.egress !== 'google-live') { this.dispatch({ type: 'spend.updated', epoch, at: this.now(), spend: this.spendBasis(0) }); return; }
    this.meter = this.timers.setInterval(() => this.tickMeter(epoch), this.opts.meterMs ?? 1000);
  }

  /** Exposed for deterministic tests; production calls it from the interval. */
  tickMeter(epoch = this.session.epoch, allowCapStop = true) {
    if (epoch !== this.session.epoch || this.connectedAt == null) return;
    const elapsed = this.now() - this.connectedAt;
    this.dispatch({ type: 'spend.updated', epoch, at: this.now(), spend: this.spendBasis(elapsed) });
    if (allowCapStop && this.consent && elapsed >= this.consent.capMs) void this.stop('duration cap reached');
  }

  private stopMeter(finalTick: boolean) {
    if (this.meter != null) { this.timers.clearInterval(this.meter); this.meter = null; }
    if (finalTick && this.connectedAt != null) this.tickMeter(this.session.epoch, false);
  }
}
