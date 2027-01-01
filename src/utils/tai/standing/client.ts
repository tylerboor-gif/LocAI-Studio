// ── standing/client.ts (v6.8.7.4 Gates 5 and 6) — the page's side of TAI's standing layer ──
// Short calls to the launcher's `/tai/standing/*` routes (scripts/tai-standing/service.mjs). None holds a connection open.
// Everything stays on this Mac.
import { noteBooking, noteBookings, noteErrand, noteErrands } from './needs';

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setStandingTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); governorCache = null; }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

async function call<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetchImpl(`/launcher/tai/standing/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: HEADERS, ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...(signal ? { signal } : {}) });
  const out = await r.json().catch(() => ({}));
  // v6.8.8.6 session 5B: a route that answers a number as its code (the errand store's 409) is read as http-<status>, so
  // the errand's stale-write retry (errand.ts store) sees `http-409` as it expects.
  const code = (out as { code?: unknown })?.code;
  if (!r.ok) throw Object.assign(new Error(String((out as { error?: string })?.error ?? `TAI standing HTTP ${r.status}`)), { code: typeof code === 'string' ? code : `http-${r.status}`, body: out });
  return out as T;
}

export type SpeakUp = 'off' | 'important' | 'chatty';
export interface StandingPrefs { seeApps: boolean; speakUp: SpeakUp; quietHours?: { start: string; end: string } | null; /** v6.8.8.7 s4 (D2): he chose them (his times, or off); else the default 10 pm to 8 am stands */ quietSet?: boolean; idleWork?: boolean; /** v6.8.8.6 session 6 (H5): sites (https origins) her browser keeps him signed in to; off unless he turns one on. */ keepSignedIn?: string[] }
export const standingPrefsGet = () => call<StandingPrefs>('prefs');
export const standingPrefsSave = (patch: Partial<StandingPrefs>) => call<StandingPrefs>('prefs', patch);

export interface MacApp { name?: string; bytes?: number; percent?: number; processes: number; ours: boolean; protected: boolean; /** v6.8.8.6 2B: LocAI's page runs in it */ host?: boolean }
export interface MacReading {
  at: number; ms: number; seeApps: boolean; memoryPressure: string; thermalState: string; lowPowerMode: boolean | null;
  totalMemBytes: number | null; availableMemBytes: number | null; swapUsedBytes: number | null; swapTotalBytes: number | null; freeDiskBytes: number | null;
  power: { source: 'ac' | 'battery' | 'unknown'; batteryPercent: number | null; charging: boolean | null };
  appsCounted: number; topByMemory: MacApp[]; topByCpu: MacApp[]; appsHidden?: string; text?: string;
}
export const macReading = (signal?: AbortSignal, hostApps: readonly string[] = pageHostApps()) =>
  call<MacReading>(`mac${hostApps.length ? `?${hostApps.map(h => `host=${encodeURIComponent(h)}`).join('&')}` : ''}`, undefined, signal);
const CHROMIUM_FAMILY = ['Google Chrome', 'Chromium', 'Arc', 'Brave Browser', 'Microsoft Edge', 'Opera', 'Vivaldi', 'Google Chrome Canary'] as const;
/** v6.8.8.6 2B (Gate A2 item 6): the Mac app LocAI's own page runs in, by its app name in macSense's reading, so it is
 *  never offered for quitting. From the browser's own brand list (userAgentData), else its user agent. A Chromium browser
 *  that does not name itself (Arc reports only "Chromium") protects the whole family: never offer to quit the page's host.
 *  Unknown: none. Pure. */
export function pageHostApps(nav: { userAgent?: string; userAgentData?: { brands?: ReadonlyArray<{ brand: string }> } } | undefined = typeof navigator === 'undefined' ? undefined : navigator as never): string[] {
  if (!nav) return [];
  const brands = (nav.userAgentData?.brands ?? []).map(b => b.brand), ua = nav.userAgent ?? '';
  const named = [brands.includes('Google Chrome') && 'Google Chrome', brands.includes('Microsoft Edge') && 'Microsoft Edge', brands.includes('Brave') && 'Brave Browser', brands.includes('Opera') && 'Opera', brands.includes('Vivaldi') && 'Vivaldi'].filter((x): x is string => !!x);
  if (named.length) return named;
  if (brands.includes('Chromium') || /\bChrome\/|\bChromium\//.test(ua)) return [...CHROMIUM_FAMILY];
  if (/\bFirefox\//.test(ua)) return ['Firefox'];
  if (/\bSafari\//.test(ua) && /\bVersion\//.test(ua)) return ['Safari', 'Safari Technology Preview'];
  return [];
}

export interface GovernorState { level: 'normal' | 'warning' | 'critical' | 'unknown'; since: number; readAt: number | null; acts: Record<string, number> }
export const governorState = (fresh = false) => call<GovernorState>(`governor${fresh ? '?fresh=1' : ''}`);

/* The jobs queue asks synchronously whether TIA's own heavy work may start (jobs/queue.ts `mayStartIdle`). The answer is
   the governor's level as last read here; a read older than 15 s is refreshed in the background (the queue looks again). */
let governorCache: { level: GovernorState['level']; at: number } | null = null, governorReading = false;
export function governorAllowsIdle(now = Date.now(), kind: 'idle' | 'apple' = 'idle'): boolean {
  if ((!governorCache || now - governorCache.at > 15_000) && !governorReading) {
    governorReading = true;
    void governorState().then(s => { governorCache = { level: s.level, at: Date.now() }; }, () => { governorCache = { level: 'unknown', at: Date.now() }; }).finally(() => { governorReading = false; });
  }
  const l = governorCache?.level ?? 'unknown';
  return kind === 'apple' ? l !== 'critical' : l === 'normal' || l === 'unknown';
}

export type QuitAsk = { ok: true; approvalId: string; app: string; expiresAt: number } | { ok: false; code: 'which-app' | 'not-running' | 'protected' | 'apps-hidden'; app?: string; candidates?: string[] };
export const quitAsk = (app: string) => call<QuitAsk>('quit/ask', { app }).catch((e: { code?: string }) => (e?.code === 'apps-hidden' ? { ok: false, code: 'apps-hidden' } as QuitAsk : Promise.reject(e)));
export const quitConfirm = (approvalId: string, app: string) => call<{ ok: boolean; code?: string; app?: string; quit?: boolean; stillOpen?: boolean }>('quit/confirm', { approvalId, app });
export const quitDecline = (approvalId: string) => call<{ ok: boolean }>('quit/decline', { approvalId });

/* ── Gate 6: the standing state (kept on this Mac by the launcher), the board, and the launcher's half of "idle" ── */
/** v6.8.8.6 session 2 (Gate A1): a closed loop carries how it ended; `unknown` when the job is gone and nobody recorded it. */
export type LoopOutcome = 'done' | 'failed' | 'cancelled' | 'unknown' | /** v6.8.8.6 2B: it came from a fact, not something owed */ 'not-owed';
export interface OpenLoop { id: string; what: string; owner: 'tai' | 'ty'; due: number | null; from: 'job' | 'noticed' | 'minutes' | 'unfinished-job'; ref: string | null; state: 'open' | 'closed'; outcome?: LoopOutcome; createdAt: number; closedAt?: number; closedBy?: 'ty' | 'tia' }
export interface BoardNote { id: string; at: number; kind: 'since' | 'spoke' | 'notice' | 'governor' | 'mail' | 'suggestion'; text: string; why?: string }
export interface StandingState { counts?: Record<string, number>; heartbeat: { lastBeatAt: number | null; lastReason: 'start-up' | 'wake' | 'timer' | null; beats: number; gapMs?: number | null }; mailMarker: string | null; mailMarkers?: Record<string, string>; loops: OpenLoop[]; dismissals: Record<string, number[]>; board: BoardNote[]; todaySeenAt?: number | null }
export const standingStateGet = () => call<StandingState>('state');
/** `loops` are merged by id at the launcher (never a swap of the list); `dropLoops` names closed loops whose source is gone.
 *  `todaySeenAt`: when Ty last opened Today (kept by the launcher; v6.8.8.6 session 2 Gate A8). */
export type StandingPatch = Partial<Pick<StandingState, 'heartbeat' | 'mailMarker' | 'mailMarkers' | 'loops' | 'dismissals' | 'todaySeenAt'>> & { dropLoops?: string[] };
/** v6.9 S1 (Gate B): a page that shows his list hears when a loop is closed or an offer put away here, so no surface waits for the next beat. */
const stateListeners = new Set<() => void>();
export function subscribeStanding(f: () => void): () => void { stateListeners.add(f); return () => { stateListeners.delete(f); }; }
export const standingStatePatch = (p: StandingPatch) => call<StandingState>('state', p).then(r => { if (p.loops || p.dismissals) for (const f of [...stateListeners]) { try { f(); } catch { /* a listener never breaks a save */ } } return r; });
export const boardNote = (n: Omit<BoardNote, 'id' | 'at'> & { at?: number }) => call<BoardNote>('board', n);
export interface IdleCheck { ok: boolean; macIdleMs: number | null; pressure: string; power: { source: string; batteryPercent: number | null }; why?: string }
/** `apple`: work on Apple's on-device model (the handover note), which the governor holds only under critical pressure. */
export type IdleKind = 'idle' | 'apple';
export const idleCheck = (kind: IdleKind = 'idle') => call<IdleCheck>(kind === 'apple' ? 'idle?kind=apple' : 'idle');
/** The kind of TIA's own heavy work a job is (v6.8.7.4, the close, Ty's answer 5): the handover note runs on Apple's
 *  on-device model; everything else of hers (Qwen's work, the brief) is `idle`. */
export const idleKindOf = (jobKind: string): IdleKind => (jobKind === 'handover-note' ? 'apple' : 'idle');

/* Heavy idle work (the handover note, memory noticing, building the brief, re-warming) runs only with no conversation,
   the Mac idle two minutes, memory pressure normal, and on power or above 30% battery. The page knows the first; the
   launcher the rest (`idle`). The jobs queue asks synchronously: the launcher's answer as last read here (15 s). */
let conversationLive = false;
export function setConversationLive(on: boolean): void { conversationLive = on; }
const idleCache: Partial<Record<IdleKind, { ok: boolean; at: number }>> = {}; const idleReading: Partial<Record<IdleKind, boolean>> = {};
/** "Idle work" in What TIA may do without asking: off, TIA's own heavy work never starts by itself. */
let idleWorkOn = true;
export function setIdleWorkAllowed(on: boolean): void { idleWorkOn = on; }
export function heavyIdleAllowed(now = Date.now(), kind: IdleKind = 'idle'): boolean {
  if (conversationLive || !idleWorkOn) return false;
  const c = idleCache[kind];
  if ((!c || now - c.at > 15_000) && !idleReading[kind]) {
    idleReading[kind] = true;
    void idleCheck(kind).then(r => { idleCache[kind] = { ok: r.ok, at: Date.now() }; }, () => { idleCache[kind] = { ok: governorAllowsIdle(Date.now(), kind), at: Date.now() }; }).finally(() => { idleReading[kind] = false; });
  }
  const cur = idleCache[kind];
  return cur ? cur.ok : governorAllowsIdle(now, kind);
}
export function resetStandingClientForTests(): void { conversationLive = false; idleWorkOn = true; for (const k of ['idle', 'apple'] as const) { delete idleCache[k]; delete idleReading[k]; } governorCache = null; governorReading = false; }

/** Add one to a standing counter (counts only; the probe reads them). Never fails a caller. */
/** v6.8.8.6 session 3 (Gate N): notification clicks the launcher kept for this page (each returned once). The browsers
 *  named are the ones this page runs in, so the launcher can bring the right one forward on the next click. */
export const notifyClicksPoll = (hosts: readonly string[]) => call<{ clicks: { id: string; at: number }[] }>(`notify/clicks${hosts.length ? `?${hosts.map(h => `host=${encodeURIComponent(h)}`).join('&')}` : ''}`);
export const standingCount = (name: string) => { void call('count', { name }).catch(() => undefined); };

/* v6.8.8.6 session 5A (Gate F1): an errand, one task she carries for Ty, kept by the launcher (scripts/tai-standing/
   errands.mjs) so it survives a restart. The fields he confirmed or that she found and showed him, the evidence each came
   from (with the source's own id), what is still missing and what she tried. Nothing here leaves the Mac. */
export type ErrandField = 'destination' | 'leaves' | 'returns';
export type EvidenceSource = 'calendar' | 'mail' | 'shelf' | 'spotlight' | 'ty';
export type ErrandState = 'finding' | 'asking' | 'ready' | 'closed';
export interface ErrandFieldValue { value: string; /** YYYY-MM-DD for a date field */ day?: string; from: EvidenceSource; evidenceId?: string; confirmed: boolean; at: number }
export interface ErrandEvidence { id: string; source: EvidenceSource; title: string; when: string; detail: string; at: number }
export interface ErrandTried { at: number; what: string; source?: EvidenceSource; outcome: 'found' | 'nothing' | 'unavailable' | 'not-approved' | 'failed' | 'asked'; detail: string }
export interface ErrandRevision { at: number; field: ErrandField; from: string; to: string }
export interface Errand {
  id: string; goal: string; kind: 'trip' | 'other'; place: string; state: ErrandState;
  outcome?: 'cancelled' | 'done' | 'not-owed'; closedAt?: number; closedBy?: 'ty' | 'tia';
  fields: Partial<Record<ErrandField, ErrandFieldValue>>; missing: ErrandField[];
  evidence: ErrandEvidence[]; tried: ErrandTried[]; revisions: ErrandRevision[];
  createdAt: number; updatedAt: number; rev: number; sessionId: string;
  /** v6.8.8.6 session 5B (G1): he asked her to book something for the trip (read by Apple from his request), and the plate
   *  he gave for it. A ready errand with `wanted` goes on to the practice site. */
  /** v6.8.8.6 session 6: `site` where to book, `lot` the lot he confirmed (H8), `inTime`/`outTime` HH:MM he gave. */
  booking?: { wanted: boolean; vehicle?: string; site?: BookingSite; lot?: string; inTime?: string; outTime?: string };
  /** v6.9 session 6 (A3): what she last asked him about it and he has not answered (errands/errand.ts). */
  question?: ErrandQuestion;
}
/** `errand`: a detail of the errand itself; the rest are a booking's stop: a step he says yes to, details it needs, his signing in, his payment. `digest`: the exact
 *  step she read; `sessionId`: the conversation she asked in. */
export interface ErrandQuestion { kind: 'errand' | 'yes' | 'values' | 'signed-in' | 'paid'; line: string; at: number; turnId: string; sessionId: string; bookingId?: string; digest?: string; needs: string[] }
/** A page that shows errands (Today) hears when one is saved or closed here. */
const errandListeners = new Set<() => void>();
export function subscribeErrands(f: () => void): () => void { errandListeners.add(f); return () => { errandListeners.delete(f); }; }
const changed = <T>(p: Promise<T>) => p.then(r => { for (const f of [...errandListeners]) { try { f(); } catch { /* a listener never breaks a save */ } } return r; });
export const errandsList = () => call<{ errands: Errand[] }>('errands').then(r => { noteErrands(r?.errands); return r; });   // v6.9 S1 (Gate B): one that waits for him is a need
export const errandGet = (id: string) => call<{ errand: Errand | null }>(`errand?id=${encodeURIComponent(id)}`);
/** Saves one record; `baseRev` is the revision it was read at (a stale write is refused with code http-409). */
export const errandSave = (errand: Errand, baseRev?: number) => changed(call<{ ok: true; errand: Errand }>('errand', { errand, ...(baseRev != null ? { baseRev } : {}) }).then(r => { noteErrand(r?.errand); return r; }));
/** v6.9 s6 (A3): keeps what she asked about an errand with it, or (null) says that nothing is asked any more. */
export const errandAsk = (id: string, question: ErrandQuestion | null) => call<{ ok: true; errand: Errand }>('errand/question', { id, question });
export const errandClose = (id: string, outcome: 'cancelled' | 'done' | 'not-owed' = 'cancelled', by: 'ty' | 'tia' = 'ty') => changed(call<{ ok: true; errand: Errand }>('errand/close', { id, outcome, by }).then(r => { noteErrand(r?.errand); return r; }));

/* v6.8.8.6 session 5B (G1–G4): an errand's booking on the practice site this Mac serves (scripts/tai-standing/booking.mjs).
   One booking id per errand; his yes names the digest of the exact terms, the one control and the page he was shown; a
   press with no answer in time is uncertain until a later read of the page confirms or denies it; never a second press. */
/** v6.8.8.6 session 6: `step` an ask-first step (a commit press that is not payment, or his values to type); `needs` a value
 *  he has not given; `sign-in` the site wants him signed in (he does it himself, in her window). */
export type BookingState = 'asking' | 'step' | 'needs' | 'sign-in' | 'changed' | 'payment' | 'uncertain' | 'reserved' | 'not-reserved' | 'stopped' | 'failed';
export type BookingSite = 'practice' | 'parkrdu';
/** A value he gives for a `needs` stop (the launcher checks each by its kind). */
export type BookingNeed = 'inTime' | 'outTime' | 'lot' | 'plate' | 'name' | 'email' | 'phone';
/** A value she will type on his yes, shown on the step card first (H4). */
export interface BookingFill { label: string; key: string; value: string; select?: boolean }
export type TermKey = 'lot' | 'in' | 'out' | 'vehicle' | 'price' | 'fees' | 'total' | 'cancelling';
export const TERM_KEYS: readonly TermKey[] = Object.freeze(['lot', 'in', 'out', 'vehicle', 'price', 'fees', 'total', 'cancelling']);
export interface Booking {
  id: string; errandId: string; scenario: string; state: BookingState;
  /** Session 6: the site, its name, its origin; the step's why and the values she will type; what she still needs. */
  site?: BookingSite; siteName?: string; origin?: string; purpose?: string; fills?: BookingFill[]; needs?: BookingNeed[]; lotPicked?: string;
  values?: { in?: string; out?: string; inTime?: string; outTime?: string; lot?: string };
  presses?: Array<{ at: number; control: { role: string; name: string }; page: string; final?: boolean }>; finalPressAt?: number; paidAt?: number;
  email?: { from: string; subject: string; date: string; matchedAt: number };
  terms: Record<TermKey, string>; digest: string; control: { role: string; name: string; context?: string } | null; page: string;
  /** `changed`: the terms he said yes to, and which ones differ now. */ was?: Record<TermKey, string>; changed?: TermKey[];
  pressedAt?: number; approvedDigest?: string; confirmation?: string; confirmedBy?: 'page' | 'later-read'; checkedAt?: number;
  code?: string; /** v6.9 s5: the button whose press failed when the page may have taken it */ unsure?: string | null; attempts: number; createdAt: number; updatedAt: number; askedAt?: number;
}
/** `already` (session 6B, E2): booking/start found this errand's booking on that site already reserved or pressed; it is as it was. */
type BookingAnswer = { ok: boolean; booking: Booking; already?: boolean };
/* v6.8.8.12 s1 (A3): each read and each answer says whether the booking waits for him (standing/needs.ts). */
const noted = <T extends { booking: Booking | null }>(p: Promise<T>) => p.then(r => { noteBooking(r?.booking); return r; });
export const bookingsList = () => call<{ bookings: Booking[] }>('bookings').then(r => { noteBookings(r?.bookings); return r; });
export const bookingGet = (id: string) => noted(call<{ booking: Booking | null }>(`booking?id=${encodeURIComponent(id)}`));
export const bookingStart = (a: { errandId: string; in: string; out: string; site?: BookingSite; plate?: string; lot?: string; inTime?: string; outTime?: string; goal?: string; scenario?: string }) => changed(noted(call<BookingAnswer>('booking/start', a)));
/** Session 6: values he gave for a `needs` stop; he signed in himself (go on); he paid himself; the confirmation email matched. */
export const bookingProvide = (id: string, values: Partial<Record<BookingNeed, string>>) => changed(noted(call<BookingAnswer>('booking/provide', { id, values })));
export const bookingGoOn = (id: string) => changed(noted(call<BookingAnswer>('booking/go-on', { id })));
export const bookingPaid = (id: string) => changed(noted(call<BookingAnswer>('booking/paid', { id })));
export const bookingEmail = (id: string, email: { from: string; subject: string; date: string }) => changed(noted(call<BookingAnswer>('booking/email', { id, email })));
/** His yes, bound to the digest of the terms he was shown (or read aloud). A yes for other terms is refused (409). */
export const bookingYes = (id: string, digest: string) => changed(noted(call<BookingAnswer>('booking/yes', { id, digest })));
/** v6.9 s5: his yes came from a paired phone, where it presses nothing: the booking's step, as the launcher holds it, comes up there for Face ID. `why`: it
 *  did not (`not-here`: that phone cannot approve one yet; `not-waiting`: there is no step to approve now, and `booking` is how it stands;
 *  `closed`: her window with it is gone; `under-way`: a yes to it is being carried out). */
export const bookingOnPhone = (id: string, device: string) => call<{ ok: boolean; why?: 'not-here' | 'not-waiting' | 'closed' | 'under-way'; booking?: Booking | null }>('booking/phone', { id, device });
/** v6.9 s5: a step was done from his phone: read how the booking stands, and everything here that shows one follows. */
export const bookingLook = (id: string) => changed(bookingGet(id));
export const bookingCheck = (id: string) => changed(noted(call<BookingAnswer>('booking/check', { id })));
export const bookingStop = (id: string) => changed(noted(call<BookingAnswer>('booking/stop', { id })));
/** v6.9 s7 (0.3): the booking being opened for this errand on this site, which has told nobody its name yet. */
export const bookingStopFor = (errandId: string, site: BookingSite) => changed(noted(call<BookingAnswer>('booking/stop', { errandId, site })));
export const bookingShow = (id: string) => call<BookingAnswer>('booking/show', { id });
