// ── controls/seam.ts (v6.8.7.5 Gate 8) — the thin seam between TAI and the Hub ──
//
// TAI's brain, its jobs board and its settings pages must not pull the Hub's engine in with them (the Hub is one of the
// two widest modules in the build). They read this file, which holds types and registrations and imports nothing.
// The app registers the real things once (hubHostApp.ts); without them TAI behaves exactly as before this gate.

/** What the routing decision is told about the Hub, and which of TIA's Hub jobs it lists (by number). */
export interface HubFact { fact: string; jobs: boolean; listed: string[];
  /** v6.8.8 U2 (item 2a): whether the Hub is in play for a turn: its switch is on, or a job TIA started is still alive.
   *  False: no turn waits for the Hub's reading (with the switch off and nothing alive, the only thing that reading
   *  could produce is a refusal), and the decision is asked without the Hub's fields. Absent: in play. */
  inPlay?: boolean }
/** The Hub fields of the turn's routing decision (router/intents.ts hubFieldsOf). */
export interface HubDecision { workSize?: 'reply' | 'job'; hubRequest?: 'none' | 'report' | 'answer' | 'stop' | 'decide'; hubJob?: number | null }
export interface HubTurnContext { origin?: string; currentTurnId?: string; sessionId?: string; signal?: AbortSignal }
/** What the brain asks of the Hub on a turn (hubTurn.ts). */
export interface HubSense {
  /** Null without the Hub's engine: the decision is asked exactly as before. */
  fact(): HubFact | null;
  /** A turn Ty made here at the Mac (not a paired device's, not a trigger's). Only such a turn can be a Hub turn, so only
   *  for such a turn does the brain take the routing decision before anyone answers. */
  mine(context: HubTurnContext): boolean;
  /** Act on the decision. Null: not a Hub turn; answer as usual. */
  run(decision: HubDecision, text: string, context: HubTurnContext, fact: HubFact): Promise<string | null>;
}
let sense: HubSense | null = null;
export function setHubSense(s: HubSense | null): () => void { sense = s; return () => { if (sense === s) sense = null; }; }
export const hubSense = (): HubSense | null => sense;

/** What a Hub row on Today can do: open the job in the Hub, or stop it (through the Hub's own Stop). */
/** `clear` (v6.9 S1, Gate B): off the list of what waits for him, in one press. A job that has run is archived (kept whole, in the Hub's archive); one that
 *  cannot be is only left off the list, until what it waits for changes. `archives`: which of the two it would be. */
export interface HubRowActions { open(jobId: string): void; stop(jobId: string): { ok: boolean; text: string }; archives?(jobId: string): boolean; clear?(jobId: string): { ok: boolean; text: string } }
let rowActions: HubRowActions | null = null;
export function setHubRowActions(a: HubRowActions | null): () => void { rowActions = a; return () => { if (rowActions === a) rowActions = null; }; }
export const hubRowActions = (): HubRowActions | null => rowActions;

/** v6.8.8.12 s1 (A1): what TIA's idle clean-up look may read of the Hub's jobs (analyst/live.ts): ids, names, states and dates, and
 *  the files a stopped code job's pack names. Read only. Null without the Hub's engine: there is no history to read. */
export interface HubJobRead { id: string; name: string; goal: string; status: string; createdAt: number; updatedAt: number; finishedAt?: number; archived?: boolean }
export interface HubHistory { jobs(): Promise<HubJobRead[]>; packTouches(jobId: string): Promise<string[] | null> }
let history: HubHistory | null = null;
export function setHubHistory(h: HubHistory | null): () => void { history = h; return () => { if (history === h) history = null; }; }
export const hubHistory = (): HubHistory | null => history;

/** "Open in the Hub" from Today: the Hub's screen takes the request and selects that job (one hook in HubWorkspace). */
let pendingOpen: string | null = null;
const openListeners = new Set<() => void>();
export function requestOpenHubJob(jobId: string): void { pendingOpen = jobId; for (const f of [...openListeners]) f(); }
export function takeOpenHubJobRequest(): string | null { const id = pendingOpen; pendingOpen = null; return id; }
/** The request without taking it: the Hub looks first, so one made before its jobs are read is kept until they are. */
export const peekOpenHubJobRequest = (): string | null => pendingOpen;
export const subscribeOpenHubJob = (f: () => void) => { openListeners.add(f); return () => { openListeners.delete(f); }; };

/** How TIA says a line about a Hub job between turns: registered by TAI's host (its voice and whether anyone is
 *  speaking). Without it the row on Today carries the line. */
export interface HubVoice { say(text: string): Promise<boolean>; conversation(): { live: boolean; replyActive: boolean; ownerSpeaking: boolean } }
let voice: HubVoice | null = null;
export function setHubVoice(v: HubVoice | null): () => void { voice = v; return () => { if (voice === v) voice = null; }; }
export const hubVoice = (): HubVoice | null => voice;

/** v6.8.8.13 s4 (Gate B2): what TIA Link asks of the Hub's own page: its result cards, his answer to one, and a finished page to look at.
 *  Registered with the rest (hostApp.ts); without the Hub's engine there is none. */
export interface HubLinkDesk {
  /** v6.8.8.14 Z.1: null while the Hub's saved jobs have not been read, which is not the same as none. `load` reads them. */
  cards(): import('../../hubReviewCard').ReviewCard[] | null; load?(): Promise<void>; subscribe(f: () => void): () => void;
  verdict(a: { jobId: string; artifactId: string; revision: number; contentHash: string; action: string; note?: string; remote?: boolean }): Promise<{ ok: boolean; code?: string; reason?: string }>;
  /** The page itself; with `file`, one of the result's own files as its bytes (v6.8.8.14 s3, A2). */
  open(a: { jobId: string; artifactId: string; revision: number; contentHash: string; file?: string }): Promise<{ html: string; title: string } | { base64: string; name: string } | { reason: string; code?: 'stale' | 'not-found' }>;
}
let desk: HubLinkDesk | null = null;
const deskListeners = new Set<() => void>();
export function setHubLinkDesk(d: HubLinkDesk | null): () => void { desk = d; for (const f of [...deskListeners]) f(); return () => { if (desk === d) { desk = null; for (const f of [...deskListeners]) f(); } }; }
export const hubLinkDesk = (): HubLinkDesk | null => desk;
export const subscribeHubLinkDesk = (f: () => void) => { deskListeners.add(f); return () => { deskListeners.delete(f); }; };
