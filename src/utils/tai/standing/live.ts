// ── standing/live.ts (v6.8.7.4 Gate 6, D6) — the standing layer while LocAI is open ──
//
// TaiAppHost starts this once. It runs the heartbeat (heartbeat.ts → beat.ts) with the real reads, and it is the one
// way TAI speaks up (speakUp.ts decides; this module waits, speaks, notes and notifies):
//   · the same turn rules as a reply: never over Ty or over TAI's own reply (it waits, as a finished job's delivery does,
//     and goes to the board if the moment never comes); never while taking minutes; Stop stops it (it is spoken through
//     the Say path, which Stop ends, and a line queued before a Stop is dropped);
//   · in a live conversation the line is said in it; otherwise through the Say path;
//   · everything not spoken goes to the board and a notification (never Mail text).
// v6.8.8.6 session 2 (Gate B2; notify-0 PASSED on Ty's Mac): the notification is native, from LocAI Senses (notify.show),
// so it is a real macOS notification, also when LocAI's page is in the background. The speak-up setting and quiet hours
// decide: Off or quiet hours shows none. notificationText's rule holds (never Mail text). The browser notification is the
// fallback only when LocAI Senses cannot be reached. Clicking a native one brings LocAI Senses forward, which has no
// window: it does not open Today in this build (the browser fallback still does).
// Gate B1: the ten-minute marks are scheduled by dueClock.ts from each calendar and reminders read.
// It runs only while LocAI is open and says so on Today.
import { dispatchCapability } from '../capabilities/dispatch';
import type { CalendarEvent } from '../senses/calendar';
import type { MailList, RemindersRead } from '../senses/readers';
import { jobsList, taiJobs } from '../jobs/client';
import { memoryList } from '../memory/client';
import { scribing } from '../scribe/scribeSession';
import { createHeartbeat, type BeatReason } from './heartbeat';
import { runBeat, type BeatSummary } from './beat';
import { mailCountOf } from './board';
import { decideSpeakUp, DUE_SOON_MIN, inQuiet, notificationText, speaksFor, type SpeakUpKind } from './speakUp';
import { afterReplay as replayOver } from '../telemetry/replayGate';
import { afterFirstLight } from '../../firstLight';
/** v6.9 s4: what she would say by herself waits out a replay, and First Light with her welcome in it. */
const afterReplay = (): Promise<void> => replayOver().then(() => afterFirstLight());
import { createDueClock, dueLine, dueNotice, notifyId, type NativeEvent } from './dueClock';
import { startTimers, chime, noteDueCountdown } from './timers';   // v6.8.8.7 s4 (Gate C)
import { gatherStartBrief, writeStartBrief, startBriefWanted, showStartBrief, deliveredBriefKeys, noteBriefDelivered, LAST_OPEN_KEY } from './startBrief';   // v6.8.8.7 s4 (Gate D1); s5 (B1-B4)
import { warmWalkDone } from '../warmWalk';   // v6.8.8.9 s5 (B2)
import { activityAppend } from '../activity/client';
import { triggersView, triggerNotices, consumeTriggerNotice } from '../triggers/client';
import { waitingLabel } from '../delivery/waiting';
import { recordNotify, recordWithdrawn } from './notifyActivity';
import { nativeInvoke } from '../nativeClient';
import { activeNeeds, noticeIdOf, subscribeNeeds, targetOfNotice, type Need, type NeedTarget } from '../../needsTy';   // v6.8.8.12 s1 (A3)
import { lineOfNeeds } from './todayTruth';
import { providerCompanyName } from '../../providerNames';   // v6.8.8.5 session 4 (Gate D): one name table for every provider
import { setIdleWorkAllowed, standingCount, boardNote, idleCheck, macReading, notifyClicksPoll, pageHostApps, setConversationLive, standingPrefsGet, standingStateGet, standingStatePatch, type StandingPrefs } from './client';

export interface StandingHost {
  /** Say one line through the Say path (sayAloud). Resolves to how it ended. */
  say(text: string, o: { id: string; name: string }): Promise<string>;
  /** Say one line in the live conversation (sayHostLine). */
  sayInConversation(text: string): Promise<boolean>;
  conversation(): { live: boolean; replyActive: boolean; ownerSpeaking: boolean };
  /** the time of Ty's last Stop (sayAloud's lastSayStopAt), so a line queued before it is never spoken */
  lastStopAt(): number | null;
  openToday(): void;
  /** v6.8.8.12 s1 (A3): opens the exact thing a notice was about (a Hub job, a booking's day, an automation's row). */
  openNeed?(target: NeedTarget): void;
  /** v6.8.8.7 s4 (D1): writes the start brief on this Mac (Apple on device, no tools); absent: LocAI's own wording. */
  composeBrief?(prompt: string): Promise<string>;
}
export const SPEAK_WAIT_MS = 1500, SPEAK_TRIES = 40;
/** How often the page asks the launcher for notification clicks (Gate N). */
export const CLICK_POLL_MS = 5000;
/** The start-up beat comes this long after LocAI opens (TAI appearing reads nothing from the launcher). */
export const STANDING_START_DELAY_MS = 30_000;

let lastSummary: BeatSummary | null = null;
const listeners = new Set<() => void>();
export const lastBeat = () => lastSummary;
/* v6.8.8.6 session 3 (Gate T): Today's "Check now" is one beat, as the timer would (heartbeat.ts beatNow). Null until the
   standing layer has started (its start-up beat comes STANDING_START_DELAY_MS after LocAI opens). */
let beatNowFn: (() => Promise<void>) | null = null;
/** One beat now, as the timer would. False when the standing layer is not running yet (nothing was checked). */
export async function checkNow(): Promise<boolean> { if (!beatNowFn) return false; await beatNowFn(); return true; }
export const canCheckNow = () => beatNowFn != null;
export const subscribeBeat = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const announce = () => { for (const f of listeners) { try { f(); } catch { /* a reader never breaks the beat */ } } };

let prefsCache: { p: StandingPrefs; at: number } | null = null;
const prefs = async () => { if (prefsCache && Date.now() - prefsCache.at < 30_000) return prefsCache.p; const p = await standingPrefsGet().catch(() => ({ seeApps: true, speakUp: 'important' as const, quietHours: null })); prefsCache = { p: p as StandingPrefs, at: Date.now() }; return prefsCache.p; };
export function forgetStandingPrefs() { prefsCache = null; }

/** Show one line as a native notification now, or at a time. True when macOS accepted it. */
export async function nativeNotify(id: string, body: string, atIso?: string): Promise<boolean> {
  const { result } = await nativeInvoke<{ shown?: boolean; scheduled?: boolean }>('senses', 'notify', 'show', { id: notifyId(id), body: body.slice(0, 200), ...(atIso ? { at: atIso } : {}) }, { deadlineMs: 8000 });
  return result.shown === true || result.scheduled === true;
}
export async function nativeNotifyCancel(id: string): Promise<void> { await nativeInvoke('senses', 'notify', 'cancel', { id: notifyId(id) }, { deadlineMs: 8000 }); }
/** v6.8.8.6 session 3 (Gate N): TIA's notifications still waiting in macOS (ids and times; never the text). Null when
 *  Senses could not say (an older Senses without `pending`, or not running). */
export async function nativeNotifyPending(): Promise<{ id: string; at?: string | null }[] | null> {
  const { result } = await nativeInvoke<{ items?: { id: string; at?: string | null }[] }>('senses', 'notify', 'pending', {}, { deadlineMs: 8000 });
  return Array.isArray(result.items) ? result.items : null;
}
/** The ten-minute mark's words for TIA Activity: why a backup notification was scheduled. */
export const DUE_BACKUP_WHY = 'The ten-minute mark, as a backup in case LocAI was closed or asleep.';
/** A due-clock backup, scheduled or withdrawn, as its TIA Activity row. */
export function recordNativeEvent(e: NativeEvent, now = Date.now()): Promise<unknown> {
  return e.kind === 'scheduled'
    ? recordNotify({ id: e.mark.id, body: dueNotice(e.mark), why: DUE_BACKUP_WHY, at: now, showAt: e.showAt, path: 'native', ok: e.ok })
    : e.showAt != null ? recordWithdrawn(e.id, e.showAt, e.why) : Promise.resolve();
}
/** Whether a notification may be shown at this time: the speak-up setting is not Off and the time is outside quiet hours. */
export const notificationsAllowed = (p: Pick<StandingPrefs, 'speakUp' | 'quietHours'>, at: Date) => p.speakUp !== 'off' && !inQuiet(p.quietHours ?? null, at);

/** A click on one of her notices: the thing it was about, when the notice was about one (needsTy.ts); Today otherwise. */
function openNotice(host: StandingHost, id: string | undefined): void { const t = id ? targetOfNotice(id) : null; if (t && host.openNeed) host.openNeed(t); else host.openToday(); }
async function notify(text: string, host: StandingHost, key: string, why: string, kind?: SpeakUpKind, noticeId?: string): Promise<void> {
  if (kind !== 'timer' && !notificationsAllowed(await prefs(), new Date())) { standingCount('notificationsHeld'); return; }   // C3: a timer he set is never held
  const id = notifyId(noticeId ?? `speakup-${key}`);
  if (await nativeNotify(id, text).catch(() => false)) { standingCount('notificationsShown'); void recordNotify({ id, body: text, why, at: Date.now(), path: 'native', ok: true }); return; }
  if (browserNotify(text, host, id)) void recordNotify({ id, body: text, why, at: Date.now(), path: 'browser', ok: true });
}
const shownInBrowser = new Map<string, Notification>();
/** v6.9 s5 (B4): takes a notice back once what it said is no longer true, wherever it was shown. */
async function withdrawNotice(noticeId: string): Promise<void> {
  const id = notifyId(noticeId), n = shownInBrowser.get(id);
  if (n) { shownInBrowser.delete(id); try { n.close(); } catch { /* already gone */ } return; }
  await nativeNotifyCancel(id).catch(() => undefined);
}
function browserNotify(text: string, host: StandingHost, id?: string): boolean {
  try {
    const N = (globalThis as { Notification?: typeof Notification }).Notification;
    if (!N || N.permission !== 'granted') return false;
    const n = new N('TIA', { body: text }); standingCount('notificationsShown');
    if (id) { shownInBrowser.set(id, n); while (shownInBrowser.size > 50) shownInBrowser.delete(shownInBrowser.keys().next().value!); }
    n.onclick = () => { standingCount('notificationsOpened'); try { window.focus(); } catch { /* not focusable */ } openNotice(host, id); n.close(); };
    return true;
  } catch { return false; /* notifications are best effort */ }
}

/* v6.8.8.12 s1 (A3) — a Hub job that needs Ty, or one he started that finished, while he is not looking at LocAI: one notice,
   under the same setting and quiet hours as every other of hers, and a click on it opens that job. Cause: a job's "Needs you"
   was a pill inside the Hub and a mark on its tab, so a plan could wait for his Go for an hour behind another window. A job
   TIA started is hers to say (controls/bridge.ts), and what needs him while he is on the page is in front of him already. */
export const NEED_NOTICE_AFTER_MS = 2_000;
/** v6.8.8.12 s3 (0.1) — is he looking at LocAI? Hidden (another tab, minimized, covered): no, at once. In front but without the
 *  keyboard: only after AWAY_AFTER_MS without a break, because macOS's own Save dialog, a permission sheet or the menu bar takes
 *  the focus from a page he is still on. Until then the answer is how long to wait before asking again. */
export const AWAY_AFTER_MS = 5_000;
export type Attention = 'here' | 'away' | { settlesInMs: number };
export function watchAttention(o: { awayMs?: number; now?: () => number } = {}): { where: () => Attention; stop: () => void } {
  const doc = typeof document !== 'undefined' ? document : null, win = typeof window !== 'undefined' ? window : null, now = o.now ?? Date.now, awayMs = o.awayMs ?? AWAY_AFTER_MS;
  let since: number | null = null;
  const focused = () => { try { return !doc || doc.hasFocus(); } catch { return true; } };
  const note = () => { if (focused()) since = null; else since ??= now(); };
  const back = () => { since = null; };
  win?.addEventListener('blur', note); win?.addEventListener('focus', back);
  return {
    where: () => {
      if (doc?.visibilityState === 'hidden') return 'away';
      note();
      if (since === null) return 'here';
      const left = awayMs - (now() - since);
      return left < 0 ? 'away' : { settlesInMs: left + 1 };
    },
    stop: () => { win?.removeEventListener('blur', note); win?.removeEventListener('focus', back); },
  };
}
/** v6.8.8.12 s3 (0.1): ONE notice per job, saying all its reasons, and none for what already waited when this started or when the
 *  saved jobs were read (`old`). A job he was told of says nothing more until that is answered. */
export function watchNeedsForNotices(host: StandingHost, o: { afterMs?: number; looking?: () => boolean; awayMs?: number; hers?: (jobId: string) => boolean } = {}): () => void {
  const attention = watchAttention({ awayMs: o.awayMs }), where = (): Attention => (o.looking ? (o.looking() ? 'here' : 'away') : attention.where());
  /* `seen`: he saw it on the page, or it was there before. `told`: a notice was shown for it. */
  const hubNeeds = () => activeNeeds().filter(n => n.kind === 'hub-decision' || n.kind === 'hub-finished');
  const seen = new Set<string>(hubNeeds().map(n => n.id)), told = new Set<string>(), waiting = new Map<string, ReturnType<typeof setTimeout>>();
  const ofJob = (job: string) => hubNeeds().filter(n => n.target.id === job);
  const isNews = (its: readonly Need[]) => its.some(n => !n.old && !seen.has(n.id)) && !its.some(n => told.has(n.id));
  const say = (job: string) => {
    waiting.delete(job);
    const its = ofJob(job);
    if (!isNews(its)) return;
    const at = where();
    if (typeof at === 'object') { waiting.set(job, setTimeout(() => say(job), at.settlesInMs)); return; }
    for (const n of its) (at === 'here' ? seen : told).add(n.id);
    if (at === 'away') { const lead = its.find(n => !n.old && !seen.has(n.id)) ?? its[0]; void notify(lineOfNeeds([lead, ...its.filter(n => n !== lead)]), host, `hub:${job}`, 'A Hub job needs you while LocAI is not in front of you.', undefined, noticeIdOf(lead)); }
  };
  const look = () => {
    const hub = hubNeeds(), now = new Set(hub.map(n => n.id)), jobs = new Set(hub.map(n => n.target.id));
    for (const [job, t] of waiting) if (!jobs.has(job)) { clearTimeout(t); waiting.delete(job); }
    for (const known of [seen, told]) for (const id of known) if (!now.has(id)) known.delete(id);   // answered: the same job may need him again later
    for (const job of jobs) if (!waiting.has(job) && !o.hers?.(job) && isNews(ofJob(job))) waiting.set(job, setTimeout(() => say(job), o.afterMs ?? NEED_NOTICE_AFTER_MS));
  };
  const off = subscribeNeeds(look);
  look();
  return () => { off(); attention.stop(); for (const t of waiting.values()) clearTimeout(t); waiting.clear(); };
}

/* v6.9 session 5 (Gate B4) — a card that waits for his yes, while he is not looking at LocAI: one Mac notice. Cause: the lookout above
   reads the Hub's needs alone, so a card of hers told his iPhone (scripts/remote/link-push.mjs) and nothing on the Mac he was
   working on, and ended unanswered. As on the iPhone: once a card, after a moment in which he may answer it at once, and not while
   LocAI is in front of him; there it waits until he looks away with the card still up. Her setting and quiet hours decide, as for
   every notice of hers. Answered, declined or run out, the notice is taken back. */
/** The iPhone's own moment (link-push.mjs ALERT_TIMES.settleMs), and how often a card in front of him is looked at again. */
export const APPROVAL_NOTICE_AFTER_MS = 4_000, APPROVAL_LOOK_EVERY_MS = 2_000;
export function watchApprovalsForNotices(host: StandingHost, o: { afterMs?: number; everyMs?: number; awayMs?: number; looking?: () => boolean } = {}): () => void {
  const attention = watchAttention({ awayMs: o.awayMs }), where = (): Attention => (o.looking ? (o.looking() ? 'here' : 'away') : attention.where());
  const waiting = new Map<string, ReturnType<typeof setTimeout>>(), told = new Map<string, string>();   // a need's id → its timer; its notice
  const card = (id: string) => activeNeeds().find(n => n.id === id && n.kind === 'approval');
  const again = (id: string, ms: number) => { waiting.set(id, setTimeout(() => say(id), ms)); };
  const say = (id: string) => {
    waiting.delete(id);
    const n = card(id), at = where();
    if (!n) return;
    if (at !== 'away') { again(id, at === 'here' ? o.everyMs ?? APPROVAL_LOOK_EVERY_MS : at.settlesInMs); return; }
    const notice = noticeIdOf(n);
    told.set(id, notice);
    const body = n.line.length <= 200 ? n.line : `${n.line.slice(0, 170).trimEnd()}… waits for your yes.`;
    void notify(body, host, id, 'A card waits for your yes while LocAI is not in front of you.', undefined, notice).then(() => { if (!card(id)) void withdrawNotice(notice); });   // answered while it was being shown
  };
  const look = () => {
    const now = activeNeeds().filter(n => n.kind === 'approval');
    for (const [id, t] of waiting) if (!now.some(n => n.id === id)) { clearTimeout(t); waiting.delete(id); }
    for (const [id, notice] of told) if (!now.some(n => n.id === id)) { told.delete(id); void withdrawNotice(notice); }
    for (const n of now) if (!waiting.has(n.id) && !told.has(n.id)) again(n.id, o.afterMs ?? APPROVAL_NOTICE_AFTER_MS);
  };
  const off = subscribeNeeds(look), win = typeof window !== 'undefined' ? window : null;
  /** The page goes, and its cards with it: a notice of one would say that it still waits. */
  const takeBack = () => { for (const notice of told.values()) void withdrawNotice(notice); told.clear(); };
  win?.addEventListener('pagehide', takeBack);
  look();
  return () => { off(); attention.stop(); win?.removeEventListener('pagehide', takeBack); takeBack(); for (const t of waiting.values()) clearTimeout(t); waiting.clear(); };
}

/** Offer one line to speak up. Returns what happened: spoken, board, or dropped (Stop). */
export async function speakUp(host: StandingHost, text: string, kind: SpeakUpKind, o: { dueInMin?: number; key: string; fromMail?: boolean; mailCount?: number } , wait = (ms: number) => new Promise(r => setTimeout(r, ms))): Promise<'spoken' | 'board' | 'dropped'> {
  await afterReplay();   // v6.8.8.7 s5 (U3): never into a replay; delivered after it (a Stop that ended the replay does not drop it)
  const asked = Date.now();
  const p = await prefs();
  let atMac = true;
  if (kind === 'job-finished') { const i = await idleCheck().catch(() => null); atMac = i?.macIdleMs != null ? i.macIdleMs < 120_000 : false; }
  for (let tries = 0; ; tries++) {
    const stop = host.lastStopAt();
    if (stop != null && stop >= asked) { standingCount('droppedByStop'); return 'dropped'; }   // Stop after it was asked: never spoken (house rule 3)
    const c = host.conversation();
    const d = decideSpeakUp({ setting: p.speakUp, kind, quiet: p.quietHours ?? null, at: new Date(), scribing: scribing(), replyActive: c.live && c.replyActive, ownerSpeaking: c.live && c.ownerSpeaking, atMac, dueInMin: o.dueInMin, fromMail: o.fromMail });
    if (d.act === 'wait' && tries < SPEAK_TRIES) { await wait(SPEAK_WAIT_MS); continue; }
    if (d.act === 'speak') {
      const ok = c.live ? await host.sayInConversation(text).catch(() => false) : (await host.say(text, { id: `speakup-${o.key}`.slice(0, 80), name: 'TIA' }).catch(() => 'unavailable')) === 'spoken';
      if (ok) { standingCount('spoke'); await boardNote({ kind: 'notice', text, why: `TIA said this: ${d.why}` }).catch(() => undefined); return 'spoken'; }
    }
    // A Mail line is boarded by the beat itself as a count ("3 new emails since 2:14 pm"); here only the notification, count-only.
    if (!o.fromMail) await boardNote({ kind: 'notice', text, why: d.act === 'speak' ? 'could not be spoken' : d.why }).catch(() => undefined);
    standingCount('boarded'); await notify(notificationText(text, !!o.fromMail, o.mailCount), host, o.key, d.act === 'speak' ? `${d.why}; it could not be said aloud` : d.why, kind);
    return 'board';
  }
}

/** The real reads, through the ordinary capability path (switches and consents decide). */
const isoDay = (t: number, add = 0) => { const d = new Date(t); d.setDate(d.getDate() + add); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ran = async <T,>(id: string, args: Record<string, unknown>, why: string): Promise<T | null> => {
  const r = await dispatchCapability<T>({ id, requestedBy: 'system', args, why });
  return r.status === 'ran' ? (r.result!.value as T) : null;
};

/** v6.8.8.7 s4 (D1): the start brief comes this long after LocAI opens (the page settles; what is waiting is known). */
export const START_BRIEF_DELAY_MS = 12_000;
let startBriefDone = false;
/** v6.8.8.9 s5 (B4): one row in TIA Activity per start of LocAI: said, shown or nothing to say, and why. */
export type StartBriefOutcome = 'spoken' | 'shown' | 'none';
async function recordBriefRow(outcome: StartBriefOutcome, why: string, items: number, at: number): Promise<void> {
  const title = outcome === 'spoken' ? 'The start brief was said' : outcome === 'shown' ? 'The start brief was shown' : 'The start brief had nothing to say';
  await activityAppend({ id: `act-start-brief-${at}`, createdAt: at, capabilityId: 'tia.start-brief', title, method: 'locai', effect: 'read', status: 'ran', reason: why,
    why: { turnId: null, sessionId: null, paraphrase: 'LocAI started.', requestedBy: 'system', origin: 'local' }, where: { app: null, shortcut: null, module: null }, approval: null,
    inputs: `${items} item${items === 1 ? '' : 's'}`, verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [], evidence: { outcome, items } }, AbortSignal.timeout(3000)).catch(() => undefined);
}
/** D1: once per start of LocAI, only when something is undelivered: gathered by the host, written on device, said through
 *  the Say path (never in a conversation's transcript). D2: in quiet hours, while a conversation is live, or when it was not
 *  heard whole (Stop, her voice not ready), it is shown on Today, the Companion page and Mini TIA until he closes it.
 *  v6.8.8.9 s5 (B1 to B4): its list is what is undelivered since he last looked; it waits for LocAI's warm walk (her voice
 *  loaded) before it is said; each item is delivered (a notice consumed, a run or reminder kept as told, a model marked said)
 *  only when the brief was heard, or shown and closed; one row in TIA Activity says what happened. */
export async function runStartBrief(host: StandingHost, md: Pick<typeof import('../../modelDiscovery'), 'freshDiscoveries'>, now = Date.now(),
  o: { ready?: () => Promise<unknown> } = {}): Promise<StartBriefOutcome> {
  if (startBriefDone) return 'none';
  startBriefDone = true;
  const lastOpen = readLastOpen();
  keepLastOpen();
  const { facts, modelKeys, items } = await gatherStartBrief({
    now: () => now, lastOpenAt: () => lastOpen,
    lastLookedAt: async () => { const v = (await standingStateGet()).todaySeenAt; return typeof v === 'number' && v > 0 ? v : null; },
    notices: async () => (await triggerNotices('next')).map(n => ({ id: n.id, triggerId: n.triggerId, name: n.name, at: n.at, ...(n.kind ? { kind: n.kind } : {}) })),
    missedRuns: async () => (await triggersView()).runs.filter(r => r.status === 'missed').map(r => ({ id: r.id, triggerId: r.triggerId, name: r.name, scheduledFor: r.scheduledFor, finishedAt: r.finishedAt })),
    remindersDue: async (from, to) => ((await ran<RemindersRead>('sense.reminders.read', { scope: 'overdue' }, 'The start brief: reminders that came due since you last looked'))?.items ?? [])
      .filter(i => i.due && !i.allDay && Date.parse(i.due) >= from && Date.parse(i.due) <= to).map(i => ({ title: i.title, due: String(i.due) })),
    finishedJobs: async since => ((await standingStateGet()).loops ?? []).filter(l => l.state === 'closed' && l.outcome !== 'not-owed' && (l.closedAt ?? 0) > since).length,
    deliveredKeys: () => deliveredBriefKeys(),
    calendarToday: async () => (await ran<{ events: CalendarEvent[] }>('sense.calendar.read', { start: isoDay(now), end: isoDay(now) }, 'The start brief: what is next today'))?.events ?? null,
    waiting: () => waitingLabel(),
    newModels: () => md.freshDiscoveries().filter(d => d.modelClass === 'chat' && !modelSaid(d.provider, d.model)).map(d => ({ name: d.facts?.displayName || d.model, key: `${d.provider}:${d.model}` })),
  });
  if (!startBriefWanted(facts)) { await recordBriefRow('none', 'Nothing was missed since you last looked.', 0, now); return 'none'; }
  const { text } = await writeStartBrief(facts, host.composeBrief);
  if (!text) { await recordBriefRow('none', 'Nothing could be written for it.', items.length, now); return 'none'; }
  await afterReplay();   // U3: the brief waits out a replay
  await (o.ready ?? warmWalkDone)();   // B2: her voice is loaded before the brief is said
  await afterFirstLight({ gate: true });   // v6.9 s4: he may have entered First Light meanwhile, or be about to
  const deliver = (basis: 'spoken' | 'text-shown') => {
    for (const i of items) if (i.noticeId) void consumeTriggerNotice(i.noticeId, basis).catch(() => undefined);
    noteBriefDelivered(items.flatMap(i => [...(i.noticeId ? [] : [i.key]), ...(i.alsoKeys ?? [])]));
    for (const k of modelKeys) { const [provider, ...rest] = k.split(':'); markModelSaid(provider!, rest.join(':')); }
  };
  const p = await prefs(), c = host.conversation();
  // quiet hours at the moment it would be said (after the wait for her voice), not when LocAI started
  const quiet = inQuiet(p.quietHours ?? null, new Date(Date.now())), live = c.live;
  const outcome = quiet || live ? null : await host.say(text, { id: 'start-brief', name: 'TIA' }).catch(() => 'unavailable' as const);
  /* v6.8.8.10 s5 (Z0.5): at most once. A brief her voice took but whose end LocAI Voice did not report (`unconfirmed`) was
     said: it is not shown again as a card (it was, after up to 60 s, on Ty's 12-21 start). */
  const unconfirmed = outcome === 'unconfirmed', said = outcome === 'spoken' || unconfirmed;
  if (said) deliver('spoken');
  else showStartBrief(text, now, { onClose: () => deliver('text-shown'), holds: items.flatMap(i => (i.noticeId ? [i.noticeId] : [])) });
  const why = unconfirmed ? 'It was sent to her voice; LocAI Voice did not report its end, so it was not shown again.' : said ? 'It was said in her voice.' : quiet ? 'It was your quiet time, so it was shown, not said.' : live ? 'A conversation was going, so it was shown, not said.'
    : outcome === 'stopped' ? 'You stopped it, so it was shown until you close it.' : `Her voice could not say it (${outcome ?? 'unavailable'}), so it was shown.`;
  await recordBriefRow(said ? 'spoken' : 'shown', why, items.length, now);
  standingCount(said ? 'startBriefSpoken' : 'startBriefShown');
  return said ? 'spoken' : 'shown';
}
const readLastOpen = (): number | null => { try { const v = Number(localStorage.getItem(LAST_OPEN_KEY)); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; } };
let lastOpenTimer: ReturnType<typeof setInterval> | null = null;
function keepLastOpen(): void {
  const write = () => { try { localStorage.setItem(LAST_OPEN_KEY, String(Date.now())); } catch { /* storage unavailable */ } };
  write(); if (lastOpenTimer) return;
  lastOpenTimer = setInterval(write, 60_000); (lastOpenTimer as { unref?: () => void }).unref?.();
}
export function resetStartBriefForTests(): void { startBriefDone = false; if (lastOpenTimer) clearInterval(lastOpenTimer); lastOpenTimer = null; showStartBrief(null); }

/* v6.8.8.13 s3 (Gate A2): `windowless`: TIA Home, with no LocAI window open. The beat, his timers and her speaking up run as they do in a
   window. What belongs to one does not: the start brief (he has not opened LocAI), the lookout for a Hub job (the Hub is a window's), and
   the poll for a click on a notice, which tells the launcher that a window is open to show it (with none, the launcher opens one). */
export function startStanding(host: StandingHost, o: { startDelayMs?: number; /** tests only */ briefDelayMs?: number; windowless?: boolean } = {}): () => void {
  const announced = new Set<string>();
  // B1: the ten-minute marks. Offered once (the key is shared with the beat); the native backup is withdrawn when the
  // page handles the mark itself.
  const clock = createDueClock({
    now: () => Date.now(),
    setTimer: (f, ms) => { const t = setTimeout(f, ms); (t as { unref?: () => void }).unref?.(); return t; },
    clearTimer: h => clearTimeout(h as ReturnType<typeof setTimeout>),
    offer: async m => { if (announced.has(m.key)) return; announced.add(m.key); standingCount('dueMarksOffered'); noteDueCountdown(m); /* C2: the same pill as a timer */ await speakUp(host, dueLine(m, Date.now()), 'due-soon', { dueInMin: Math.min(DUE_SOON_MIN, (m.dueAt - Date.now()) / 60_000), key: m.key }   /* a timer a millisecond early is still at the mark */); },
    nativeAllowed: async at => notificationsAllowed(await prefs(), new Date(at)),
    showNative: (id, body, atIso) => nativeNotify(id, body, atIso),
    cancelNative: id => nativeNotifyCancel(id),
    listNative: () => nativeNotifyPending(),
    onNative: e => { void recordNativeEvent(e); },
  });
  let idleSince: number | null = null;
  const beat = async (reason: BeatReason, since: number | null) => {
    const now = Date.now();
    standingCount(reason === 'start-up' ? 'beatsStartUp' : reason === 'wake' ? 'beatsWake' : 'beatsTimer');
    const comingBack = reason === 'wake' || reason === 'start-up';
    let remindersOnce: Promise<RemindersRead | null> | null = null;
    const remindersToday = () => (remindersOnce ??= ran<RemindersRead>('sense.reminders.read', { scope: 'today' }, 'The heartbeat: reminders due today'));
    lastSummary = await runBeat(reason, since, now, {
      state: () => standingStateGet(),
      mac: () => macReading().catch(() => null),
      calendar: async () => (await ran<{ events: CalendarEvent[] }>('sense.calendar.read', { start: isoDay(now), end: isoDay(now) }, 'The heartbeat: what is next today'))?.events ?? null,
      remindersDueToday: async () => (await remindersToday())?.counts.today ?? null,
      remindersToday: async () => { const r = await remindersToday(); return r ? { count: r.counts.today, items: r.items } : null; },
      mailSince: async (sinceIso, markers) => {
        const sinceByAccount = Object.entries(markers).map(([id, at]) => `${id}@${at}`).join(',');
        const m = await ran<MailList>('sense.mail.read', { mode: 'recent', since: sinceIso, ...(sinceByAccount ? { sinceByAccount } : {}) }, 'The heartbeat: how many new emails (a count only)');
        return m ? mailCountOf(m, sinceIso, markers) : null;   // headers are dropped here: only counts and dates leave this function
      },
      jobs: () => taiJobs.jobs(),
      jobHistory: () => jobsList({ limit: 200 }),
      noticed: async () => (await memoryList({ limit: 200 })).filter(m => m.category === 'commitment' && !m.deletedAt).map(m => ({ id: m.id, text: m.text, createdAt: Date.parse(String(m.createdAt)) || now, owed: m.owed ?? null })),   // 2B: owed decides
    }, {
      patch: p => standingStatePatch(p),
      note: n => boardNote(n),
      speakUp: (text, kind, o) => speakUp(host, text, kind, o ?? { key: String(now) }),
      schedule: (source, marks) => clock.sync(source, marks),
    }, { announced, comingBack });
    announce();
    // v6.8.8 Gate A: a timer beat may look for clean-up proposals (analyst/downtime.ts decides: at most every 6 hours,
    // no conversation live, idle work allowed, the Mac idle, GitHub connected). Read only; it starts nothing.
    if (reason === 'timer') void import('../analyst/live').then(m => m.cleanupOnBeat(reason)).then(() => announce(), () => undefined);
    // v6.8.8.2 Gate D: after the sleep pass changed memories, the handover note is rewritten from the cleaned set.
    if (reason === 'timer') void import('../sleep/client').then(m => { void m.shareHubLessons().catch(() => undefined); return m.noteAfterSleep(); }).catch(() => undefined);   // Gate E: the Hub's job lessons reach the night
  };
  const hb = createHeartbeat({ load: async () => (await standingStateGet()).heartbeat, save: s => standingStatePatch({ heartbeat: s }), beat });
  let started = false;
  // Gate T: "Check now" before the start-up beat starts the heartbeat (its start is that first beat); after, one timer beat.
  beatNowFn = async () => { if (!started) { started = true; clearTimeout(startTimer); await hb.start(); } else await hb.beatNow('timer'); };
  // TAI appearing reads nothing from the launcher (round 2): the standing layer's first read, the start-up beat, comes
  // STANDING_START_DELAY_MS after LocAI opens, once the page has settled. The idle-work switch is read then too.
  const startTimer = setTimeout(() => {
    void standingPrefsGet().then(p => setIdleWorkAllowed(p.idleWork !== false), () => undefined);
    if (!started) { started = true; void hb.start(); }
  }, o.startDelayMs ?? STANDING_START_DELAY_MS);
  (startTimer as { unref?: () => void }).unref?.();
  // C3 (the close): a page coming back into view or getting focus (after the Mac wakes) looks at the clock at once.
  const nudge = () => { try { if (typeof document === 'undefined' || document.visibilityState !== 'hidden') hb.nudge(); } catch { /* best effort */ } };
  const doc = typeof document !== 'undefined' ? document : null, win = typeof window !== 'undefined' ? window : null;
  doc?.addEventListener('visibilitychange', nudge); win?.addEventListener('focus', nudge); win?.addEventListener('pageshow', nudge);
  // A job Ty asked for that finishes outside a conversation is offered to speak up (Important: only when he is at the Mac).
  // v6.8.8 Gate T corrective (item 3; Ty, 11-22, correcting Gate T's item 7): the line spoken after TAI memory › Rewrite
  // now is wanted. What was wrong was the voice (Apple's fallback), which is fixed where the line is said
  // (TaiAppHost.tsx sayInHerVoice); the silence Gate T added for jobs started from a settings button is undone.
  const said = new Set<string>();
  const offJobs = taiJobs.subscribe(() => {
    const c = host.conversation();
    setConversationLive(c.live);
    for (const j of taiJobs.jobs()) if (speaksUpAboutJob(j, c.live) && !said.has(j.id)) {
      said.add(j.id);
      void speakUp(host, `About ${j.title.slice(0, 60)}: ${j.result.slice(0, 200)}`, 'job-finished', { key: `job:${j.id}` });
    }
  });
  /* v6.8.8.5 session 3 (Gate C2): she notices new models and says so. Cause: the top-bar pill was the only sign; her
     standing layer never read model discovery (GATE_C map, C2(a)). A chat model a provider lists that LocAI has not wired
     in or dismissed is offered to speak up once (Important and Chatty), the board and a notification carrying it
     otherwise; the line says where it is and what she can do. Said once per model, across reloads. */
  /* v6.8.8.5 session 4 (Gate D): a model is marked said only once her line was delivered. Cause: it was marked before
     speakUp ran, so a line Stop dropped was never offered again. 'spoken' and 'board' both count as delivered (speakUp's
     contract: 'board' means the line was put on the board with a notification); 'dropped' (Stop) leaves it unsaid, so it
     is offered at the next look. `offering` holds a model while its line is in flight, so a discovery change during the
     wait does not offer it twice. */
  let offModels = () => {};
  const offering = new Set<string>();
  if (!o.windowless) void import('../../modelDiscovery').then(md => {
    const look = () => {
      for (const d of md.freshDiscoveries()) {
        const id = `${d.provider}:${d.model}`;
        if (d.modelClass !== 'chat' || modelSaid(d.provider, d.model) || offering.has(id)) continue;
        offering.add(id);
        void speakUp(host, newModelLine(d.facts?.displayName || d.model, d.provider), 'new-model', { key: `model:${id}` })
          .then(outcome => { if (outcome !== 'dropped') markModelSaid(d.provider, d.model); })
          .catch(() => undefined)
          .finally(() => { offering.delete(id); });
      }
    };
    /* v6.8.8.7 s4 (D1): at LocAI's start the new-model line folds into the brief (once per start, only when something was
       missed); after it, a model listed later is said on its own as before. */
    void new Promise(r => { const t = setTimeout(r, o.briefDelayMs ?? START_BRIEF_DELAY_MS); (t as { unref?: () => void }).unref?.(); })
      .then(() => runStartBrief(host, md)).catch(() => undefined)
      .finally(() => { look(); offModels = md.subscribeDiscoveries(look); });
  }).catch(() => undefined);
  /* v6.8.8.6 session 3 (Gate N): a click on one of her notifications opens Today. Senses tells the launcher (a broker
     event); the launcher brings this page's browser forward and keeps the click; the page collects it here, every
     CLICK_POLL_MS and at once when it comes into view or gets focus, and opens Today. The poll also tells the launcher
     this page is open (with no page open, the launcher opens LocAI at Today itself: ?open=tia-today). */
  let polling = false;
  const pollClicks = () => {
    if (polling) return; polling = true;
    void notifyClicksPoll(pageHostApps()).then(r => { if (r?.clicks?.length) openNotice(host, r.clicks.at(-1)!.id); }).catch(() => undefined).finally(() => { polling = false; });
  };
  const clicks = o.windowless ? undefined : setInterval(pollClicks, CLICK_POLL_MS);
  (clicks as { unref?: () => void } | undefined)?.unref?.();
  if (!o.windowless) { doc?.addEventListener('visibilitychange', pollClicks); win?.addEventListener('focus', pollClicks); pollClicks(); }
  // v6.8.8.7 s4 (C1, C3): his timers ring here at zero: a short sound, her line as something he set (it waits for him or
  // her to finish, as a Say does; quiet hours do not silence it); the native notification is the backup.
  const offTimers = startTimers({ chime, speak: (text, key) => speakUp(host, text, 'timer', { key }) });
  const offNeeds = o.windowless ? () => {} : watchNeedsForNotices(host, { hers: id => taiJobs.jobs().some(j => j.hub?.jobId === id) });
  const offCards = o.windowless ? () => {} : watchApprovalsForNotices(host);   // v6.9 s5 (B4)
  const live = setInterval(() => { const c = host.conversation(); setConversationLive(c.live); idleSince = c.live ? null : idleSince ?? Date.now(); }, 5000);
  (live as { unref?: () => void }).unref?.();
  return () => { beatNowFn = null; clearTimeout(startTimer); hb.stop(); clock.stop(); offTimers(); offNeeds(); offCards(); offJobs(); offModels(); clearInterval(live); clearInterval(clicks); doc?.removeEventListener('visibilitychange', nudge); win?.removeEventListener('focus', nudge); win?.removeEventListener('pageshow', nudge); doc?.removeEventListener('visibilitychange', pollClicks); win?.removeEventListener('focus', pollClicks); };
}

/** v6.8.8.5 session 3 (Gate C2): what she says when a provider lists a new chat model. */
export function newModelLine(name: string, provider: string): string {
  return `${providerCompanyName(provider)} listed a new model, ${name}. It is on Hub › Squad › New models. Ask me to gather its facts, or to integrate it with the Hub once it is ready.`;
}
const SAID_KEY = 'locai.tai.newModelsSaid.v1';
const saidModels = (): string[] => { try { const v = JSON.parse(localStorage.getItem(SAID_KEY) ?? '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
const saidHere = new Set<string>();
export const modelSaid = (provider: string, model: string) => saidHere.has(`${provider}:${model}`) || saidModels().includes(`${provider}:${model}`);
export function markModelSaid(provider: string, model: string): void { saidHere.add(`${provider}:${model}`); try { localStorage.setItem(SAID_KEY, JSON.stringify([...new Set([...saidModels(), `${provider}:${model}`])].slice(-200))); } catch { /* storage unavailable */ } }

/** Whether a finished job is one TIA speaks up about when no conversation is live: a job Ty asked for in conversation that
 *  outlived its turn and has a result ("Rewrite now" in TAI memory is one: Ty, 11-22). */
export const speaksUpAboutJob = (j: Readonly<import('../jobs/queue').Job>, live: boolean): j is Readonly<import('../jobs/queue').Job> & { result: string } =>
  j.origin === 'conversation' && j.state === 'done' && !j.inTurn && !j.turnOnly && !live && !!j.result;

/** v6.8.7.4 (R3, the close): Ty's own Say automation is one of the speaking-up cases ("a reminder or Say that Ty set"),
 *  so it is counted like every other line TAI speaks up with: `spoke` and a board note "TIA said this: you set it" (Ty's 11-22 ruling; "TAI said this:" before) when it
 *  was spoken, `droppedByStop` when a Stop dropped it. Before, it went straight to the voice and the heartbeat's counters
 *  never saw it (Ty's onit-b-heartbeat run: spoken, never counted). `outcome` is how the say ended. */
export async function countSaid(text: string, outcome: string, deps: { count?: (name: string) => unknown; note?: (n: { kind: 'notice'; text: string; why: string }) => Promise<unknown> } = {}): Promise<void> {
  const count = deps.count ?? standingCount, note = deps.note ?? boardNote;
  if (outcome === 'spoken') { count('spoke'); await Promise.resolve(note({ kind: 'notice', text: text.slice(0, 240), why: `TIA said this: ${speaksFor({ setting: 'important', kind: 'set-by-ty', atMac: true })}` })).catch(() => undefined); }
  else if (outcome === 'stopped') count('droppedByStop');
}
/** A Say automation Ty set: spoken through the same turn rules (never over Ty or TAI's reply: it waits; a Stop after it
 *  was due drops it; never while taking minutes). The speak-up setting does not silence Ty's own Say (his instruction). */
export async function sayWhenQuiet<R>(host: Pick<StandingHost, 'conversation' | 'lastStopAt'>, say: () => Promise<R>, stopped: () => R, held: () => R, wait = (ms: number) => new Promise(r => setTimeout(r, ms))): Promise<R> {
  await afterReplay();   // U3: a Say waits out a replay
  const asked = Date.now();
  for (let tries = 0; tries < SPEAK_TRIES; tries++) {
    const c = host.conversation();
    if (!(c.live && (c.replyActive || c.ownerSpeaking))) break;
    await wait(SPEAK_WAIT_MS);
  }
  const stop = host.lastStopAt();
  if (stop != null && stop >= asked) return stopped();
  if (scribing()) return held();
  return say();
}

/* Suggestions: one tap. Each uses a capability that already exists. */
export interface SuggestionHost { submitTyped(text: string): unknown }
let suggestionHost: SuggestionHost | null = null;
export function registerSuggestionHost(h: SuggestionHost | null) { suggestionHost = h; }
export async function acceptSuggestion(s: import('./board').Suggestion): Promise<boolean> {
  const { rerunJob } = await import('../jobs/client');
  const { closeLoop } = await import('./board');
  standingCount('suggestionsAccepted');
  if (s.action.kind === 'quit-app') { suggestionHost?.submitTyped(`Quit ${s.action.app}`); return !!suggestionHost; }   // TAI still asks for a yes
  if (s.action.kind === 'rerun-job') return rerunJob(s.action.jobId);
  const loopId = s.action.loopId;
  const st = await standingStateGet(); await standingStatePatch({ loops: closeLoop(st.loops, loopId, Date.now()).filter(l => l.id === loopId) }); standingCount('loopsClosed'); return true;
}
export async function dismissSuggestionKind(kind: string): Promise<void> {
  const { dismissSuggestion } = await import('./board');
  standingCount('suggestionsDismissed');
  const st = await standingStateGet(); await standingStatePatch({ dismissals: dismissSuggestion(st.dismissals, kind, Date.now()) });
}
