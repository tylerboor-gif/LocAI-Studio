// ── mac/commands.ts (v6.8.8.7 session 4, Gate H) — her hands on the Mac: the one place a Mac command is run ──
// A command comes from one of two readers: the on-device command read (router/commandRead.ts, H5 and C5: one small typed
// call to Apple's on-device model beside the routing decision) or the deep brain's turn tools (turn/tools.ts, run by
// turn/deepTools.ts). Either way it runs here, through the governed dispatcher (capabilities/dispatch.ts): the ability's
// "Asks first" or "On her own" pill decides, Activity records it, and LocAI says what it did in its own marked line (never
// a model's words). It works with the private cloud at its limit. With Zero-egress on, a page or a search in his browser does
// not run (it sends his words out from there: capabilities/declared.ts), and something he names plays from his Music library only.
//   · open an app (H1): `mac.app.open`, LocAI Senses' `apps` module. She opens; she never quits, hides or closes.
//   · play, pause, next, previous in Music, TV or Spotify (H2): `mac.media.control`, LocAI Senses' `media` module.
//   · one of his approved shortcuts (H3): his existing Ask-first path (ownerShortcuts.ts askShortcutRun): every run is
//     confirmed with its exact input, as it always has been. No new approval path. v6.8.8.7 s5 (F8): one he lets run
//     freely (it only looks up or creates) runs at once (ownerShortcuts.ts askOrRunShortcut).
//   · v6.8.8.7 s5 (F6): up to two commands in one message, in his order (runMacCommands), said in one marked line.
// "Asks first": she asks in one line, and his next yes (the same reading the shortcuts use) runs exactly that, once.
// v6.8.8.8 s3 (Gate C): a timer of any length he says (C1: one length, said back in his unit); something he names to play
// in Music, from his library by Music's own scripting, else Music's search, and Spotify's search (C2: `mac.media.play`;
// never said to be playing unless it is); a page or a search in his browser (C3: `mac.browser.open`, http or https only);
// an event or a reminder drafted from his words through the same review as ever (C5). (C4, Ty 12-09): opening an app, media
// control, playing something named and a page or a search run "On her own" unless he set the pill himself.
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { TaiTurnRoute } from '../sessionProtocol';
import { dispatchCapability, dispatchSnapshot, confirmCapabilityRun, registerCapabilityExecutor, type RequestedBy } from '../capabilities/dispatch';
import { policyNeedsAsk } from '../capabilities/policy';
import { nativeInvoke } from '../nativeClient';
import { activityEvent } from '../activity/client';   // v6.8.8.9 s6 (M1b)
import { confirmsRun, declinesRun } from '../shortcutIntents';
import { askOrRunShortcut } from '../ownerShortcuts';

import { MEDIA_APPS, MEDIA_ACTIONS, PLAY_APPS, PLAY_KINDS, SEARCH_ENGINES, engineKey, cleanAppName, playWhat, lengthWords, type MacCommand, type MediaApp } from './macCommand';
import { setTimer, cancelTimer, timersNow, readTimers, leftLine } from '../standing/timers';
import { addEventFromWords } from '../senses/calendarIntent';
import { addReminderFromWords } from '../senses/reminderCreate';
import { PERSONA_RECORD } from '../personaRecord';
import { typeInApp, pressInApp, typingChoice, pressingChoice, HANDS_STEPS_REVIEW_TOOL, type HandsStepShown, type HandsTypingReady } from '../hands/appHands';
import { handsActConsent, handsControlCategory, handsPressConsent, HANDS_CURABLE_CODES, handsCureClause } from '../../../../scripts/tai-native/hands-acts.mjs';
import { requestToolApproval } from '../../toolApproval';
import { musicLibraryOn } from './musicLibrary';
import { MEDIA_CONTROL_PAGE_DEADLINE_MS, MEDIA_PLAY_PAGE_DEADLINE_MS, MEDIA_STATE_PAGE_DEADLINE_MS } from '../../../../scripts/tai-native/media-limits.mjs';
import { askHer, herOrLocai, type HerAsk, type HerOutcome } from './herWords';   // v6.8.8.9 s7 (Gate N)
import { replayRunning } from '../telemetry/replayGate';   // v6.8.8.9 s8 (0.3)
export { MEDIA_APPS, MEDIA_ACTIONS, cleanAppName, type MacCommand, type MediaApp, type MediaAction } from './macCommand';
export const APP_OPEN_CAPABILITY = 'mac.app.open', MEDIA_CAPABILITY = 'mac.media.control';
/** v6.8.8.8 s3 (C2, C3): play something he names; open a page or a search in his browser. */
export const MEDIA_PLAY_CAPABILITY = 'mac.media.play', BROWSER_CAPABILITY = 'mac.browser.open';
/** v6.8.8.7 s4 (C1): his timers, LocAI's own (effect configure: they change nothing outside LocAI). */
export const TIMER_SET_CAPABILITY = 'timer.set', TIMER_CANCEL_CAPABILITY = 'timer.cancel';
type ActCommand = Exclude<MacCommand, { kind: 'shortcut' } | { kind: 'time_left' } | { kind: 'add_event' } | { kind: 'add_reminder' } | { kind: 'read_window' } | { kind: 'type_text' } | { kind: 'press' }>;
/** v6.8.8.8 s10 (H1): the per-turn chain of Mac commands, in his order (it was two). */
export const MAC_CHAIN_MAX = 3;
const MEDIA_NAME: Record<MediaApp, string> = { music: 'Music', tv: 'TV', spotify: 'Spotify' };

/* ── C3: a page or a search, as a web address (pure) ── */
/** The search engines LocAI holds an address for (v6.8.8.8 s6, T3: moved to mac/macCommand.ts, where the browser command is
 *  made whole from what a brain sent). */
export { SEARCH_ENGINES } from './macCommand';
/** What a browser command opens: the web address and the words for her line; or why it is refused (only http and https
 *  addresses, never a file, script or other address). v6.8.8.8 s10Z (F5g): a search on an engine LocAI holds no address for
 *  is refused and she says which engines she can search; it no longer goes to Google in its place (Ty's replay of 12-14,
 *  h-p09: a search "on Spotify" went to Google). A search naming no engine uses Google, as before. Pure. */
export function browserTarget(cmd: Extract<MacCommand, { kind: 'browser' }>): { url: string; what: string; note: string | null } | { refused: string } {
  const target = cmd.target.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!target) return { refused: 'There was nothing to open or search for.' };
  if (cmd.action === 'search') {
    const named = cmd.engine?.trim() ? SEARCH_ENGINES[engineKey(cmd.engine)] ?? null : null;
    if (cmd.engine?.trim() && !named) return { refused: `I don't have an address for searching ${cmd.engine.trim()}; I can search ${[...new Set(Object.values(SEARCH_ENGINES).map(x => x.name))].join(', ')}` };
    const e = named ?? SEARCH_ENGINES.google!;
    return { url: `${e.url}${encodeURIComponent(target)}`, what: `${e.name} for “${target}”`, note: null };
  }
  const raw = /^[a-z][a-z0-9+.-]*:/i.test(target) ? target : `https://${target.replace(/^\/+/, '')}`;
  let u: URL;
  try { u = new URL(raw); } catch { return { refused: 'That is not a web address she can open.' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { refused: 'She opens web addresses (http or https) only, never a file or script address.' };
  if (!u.hostname || (!u.hostname.includes('.') && u.hostname !== 'localhost') || u.username || u.password) return { refused: 'That is not a web address she can open.' };
  return { url: u.toString(), what: `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`, note: null };
}

/* ── the two executors (the dispatcher runs them; nothing else does) ── */
registerCapabilityExecutor(APP_OPEN_CAPABILITY, async (args, { signal }) => {
  const name = cleanAppName(args.name);
  if (!name) throw new Error('Which app? Its name is needed.');
  const { result } = await nativeInvoke<{ opened: boolean; app?: string; ambiguous?: boolean; names?: string[] }>('senses', 'apps', 'open', { name }, { signal, deadlineMs: 15000 });
  return { value: result, evidence: { opened: result.opened === true, ...(result.app ? { app: result.app } : {}), ...(result.ambiguous ? { ambiguous: true } : {}) } };
});
registerCapabilityExecutor(MEDIA_CAPABILITY, async (args, { signal }) => {
  const app = String(args.app ?? ''), action = String(args.action ?? '');
  if (!(MEDIA_APPS as readonly string[]).includes(app) || !(MEDIA_ACTIONS as readonly string[]).includes(action)) throw new Error('She can play, pause, skip or go back in Music, TV or Spotify only.');
  const { result } = await nativeInvoke<{ done: boolean; state?: string }>('senses', 'media', 'control', { app, action }, { signal, deadlineMs: MEDIA_CONTROL_PAGE_DEADLINE_MS });
  return { value: result, evidence: { done: result.done === true, app, action, ...(result.state ? { state: result.state } : {}) } };
});

/* C2: something he named to play. Music plays it from his library by its own scripting (LocAI Senses' `media` module, op
   `play`); when it is not there, Senses opens Music's search for it. Spotify: its search. TV is not offered. */
registerCapabilityExecutor(MEDIA_PLAY_CAPABILITY, async (args, { signal, stays }) => {
  const app = String(args.app ?? ''), what = playWhat(args.what), kind = String(args.kind ?? 'unsure');
  if (!(PLAY_APPS as readonly string[]).includes(app) || !what || !(PLAY_KINDS as readonly string[]).includes(kind)) throw new Error('She can play something you name in Music or Spotify only.');
  // v6.8.8.8 s8 (X1): LocAI Senses ends Music's script at its own bound (media-limits.mjs), well inside this deadline, and
  // answers `timedOut` with Music's search opened; so a play that cannot start is said at once and never starts late.
  /* v6.8.8.8 s9A (C1, C3): with his Music library read (his pill), LocAI Senses plays the library's own spelling of the name
     (by the one rule; else the one name a letter or two off, by its length; else Music's search, as before) and says which
     (`name`, `matchedBy`). Without it, as before. */
  const library = app === 'music' && args.library === true;
  // v6.8.8.13 s1 (Gate 0.3): when nothing may leave this Mac (`stays`: Zero-egress on, or an automation he keeps on this Mac), what he
  // names is looked for in his library only; Spotify is a search and nothing else.
  if (stays && app === 'spotify') throw new Error(`${stays} In Spotify she can only look it up online.`);
  const { result } = await nativeInvoke<{ played: boolean; searched?: boolean; found?: boolean; timedOut?: boolean; notLookedUp?: boolean; title?: string; artist?: string; state?: string; cloudStatus?: string; name?: string; matchedBy?: string }>('senses', 'media', 'play', { app, what, kind, ...(library ? { library: true } : {}), ...(stays ? { search: false } : {}) }, { signal, deadlineMs: MEDIA_PLAY_PAGE_DEADLINE_MS });
  return { value: result, evidence: { played: result.played === true, searched: result.searched === true, found: result.found === true, app, ...(result.timedOut ? { timedOut: true } : {}), ...(result.state ? { state: result.state } : {}), ...(typeof result.matchedBy === 'string' ? { matchedBy: result.matchedBy.slice(0, 8) } : {}) } };
});
/* C3: a page or a search in his browser (LocAI Senses' `apps` module, op `openURL`: his default browser, or the one he
   named when it is on this Mac). Only an http or https address is ever sent. */
registerCapabilityExecutor(BROWSER_CAPABILITY, async (args, { signal }) => {
  const url = String(args.url ?? ''), browser = typeof args.browser === 'string' && args.browser.trim() ? args.browser.trim().slice(0, 80) : null;
  if (!/^https?:\/\//i.test(url)) throw new Error('She opens web addresses (http or https) only.');
  const { result } = await nativeInvoke<{ opened: boolean; browser?: string }>('senses', 'apps', 'openURL', { url, ...(browser ? { browser } : {}) }, { signal, deadlineMs: 15000 });
  return { value: result, evidence: { opened: result.opened === true, ...(result.browser ? { browser: result.browser } : {}) } };
});

registerCapabilityExecutor(TIMER_SET_CAPABILITY, async (args) => {
  // v6.8.8.8 s3 (C1): one length, in seconds (from the command's milliseconds; 5 seconds to 24 hours).
  const r = await setTimer(Number(args.seconds), typeof args.label === 'string' ? args.label : null);
  if (!r.ok) throw new Error(r.error);
  return { value: { timer: r.timer }, evidence: { seconds: Math.round((r.timer.endsAt - r.timer.setAt) / 1000), labelled: !!r.timer.label } };
});
registerCapabilityExecutor(TIMER_CANCEL_CAPABILITY, async (args) => {
  const r = await cancelTimer({ ...(typeof args.label === 'string' && args.label ? { label: args.label } : {}) });
  return { value: r, evidence: { cancelled: r.ok } };
});

/** The dispatcher's id and arguments for a command (a shortcut, "how long is left", an event and a reminder have their own
 *  paths), or why it cannot be sent. Pure. */
export function commandCall(cmd: ActCommand): { id: string; args: Record<string, unknown>; asked: string; what: string; refused?: string; note?: string | null } {
  if (cmd.kind === 'set_timer') { const w = lengthWords(cmd.amount, cmd.unit), t = cmd.label ? `a ${cmd.label} timer` : 'a timer'; return { id: TIMER_SET_CAPABILITY, args: { seconds: Math.round(cmd.ms / 1000), ...(cmd.label ? { label: cmd.label } : {}) }, asked: `Set ${t} for ${w}?`, what: `Set ${t} for ${w}` }; }
  if (cmd.kind === 'cancel_timer') return { id: TIMER_CANCEL_CAPABILITY, args: { ...(cmd.label ? { label: cmd.label } : {}) }, asked: `Cancel ${cmd.label ? `the ${cmd.label} timer` : 'the timer'}?`, what: `Cancel ${cmd.label ? `the ${cmd.label} timer` : 'the timer'}` };
  if (cmd.kind === 'open_app') return { id: APP_OPEN_CAPABILITY, args: { name: cmd.name }, asked: `Open ${cmd.name}?`, what: `Open ${cmd.name}` };
  if (cmd.kind === 'play') { const app = MEDIA_NAME[cmd.app]; return { id: MEDIA_PLAY_CAPABILITY, args: { app: cmd.app, what: cmd.what, kind: cmd.whatIs, ...(cmd.app === 'music' && musicLibraryOn() ? { library: true } : {}) }, asked: `Play “${cmd.what}” in ${app}?`, what: `Play “${cmd.what}” in ${app}` }; }
  if (cmd.kind === 'browser') {
    const t = browserTarget(cmd), where = cmd.browser ?? 'your browser';
    if ('refused' in t) return { id: BROWSER_CAPABILITY, args: {}, asked: '', what: cmd.action === 'search' ? `Search for “${cmd.target}”` : `Open ${cmd.target}`, refused: t.refused };
    const verb = cmd.action === 'search' ? 'Search' : 'Open';
    return { id: BROWSER_CAPABILITY, args: { url: t.url, ...(cmd.browser ? { browser: cmd.browser } : {}) }, asked: `${verb} ${t.what} in ${where}?`, what: `${verb} ${t.what} in ${where}`, note: t.note };
  }
  const app = MEDIA_NAME[cmd.app], verb = cmd.action === 'next' ? 'Skip to the next one' : cmd.action === 'previous' ? 'Go back to the previous one' : cmd.action === 'play' ? 'Play' : 'Pause';
  return { id: MEDIA_CAPABILITY, args: { app: cmd.app, action: cmd.action }, asked: `${verb} in ${app}?`, what: `${verb} in ${app}` };
}
/** T2: Music's own words (a track's cloud status) for a track it holds and can play: any other word is a reason it gave. */
const PLAYABLE_STATUS: ReadonlySet<string> = new Set(['', 'unknown', 'purchased', 'matched', 'uploaded', 'subscription', 'duplicate']);
/** T2: a command that ran and did not do what he asked: a named play Music did not start (it found it, or opened its search
 *  instead), a play press after which the app was not playing. Pure. */
export function notStarted(cmd: ActCommand, value: Record<string, unknown> | null): boolean {
  if (cmd.kind === 'play') return value?.played !== true;
  return cmd.kind === 'media' && cmd.action === 'play' && value?.done === false;
}
/** LocAI's line for what happened. Pure. */
export function doneLine(cmd: ActCommand, value: Record<string, unknown> | null): string {
  if (cmd.kind === 'set_timer') { const t = value?.timer as { label?: string } | undefined, w = lengthWords(cmd.amount, cmd.unit), label = t?.label ?? cmd.label; return label ? `${label[0]!.toUpperCase()}${label.slice(1)} timer set for ${w}.` : `Timer set for ${w}.`; }
  if (cmd.kind === 'cancel_timer') {
    const r = value as { ok?: boolean; timer?: { label?: string }; error?: string; timers?: Array<{ label?: string }> } | null;
    if (r?.ok) return r.timer?.label ? `Cancelled the ${r.timer.label} timer.` : 'Cancelled the timer.';
    const list = r?.timers ?? [];
    return list.length > 1 ? `Which one: ${list.map(t => t.label || 'the one without a name').join(', or ')}?` : 'No timer is running.';
  }
  if (cmd.kind === 'open_app') {
    if (value?.ambiguous && Array.isArray(value.names) && value.names.length) return `Which one: ${(value.names as string[]).slice(0, 4).join(', or ')}?`;
    return `${String(value?.app ?? cmd.name)} is open.`;
  }
  // C2: playing only when Music said it plays; otherwise its search was opened and she says she could not start it.
  // T2: "Playing …" only when Music is playing what it found; found and not started is said as that, with Music's own
  // word for the track when it gave one (its cloud status), and what he can do.
  if (cmd.kind === 'play') {
    // s9A (C3): the name LocAI Senses played or searched (the library's own spelling) is the one she says.
    const named = typeof value?.name === 'string' && value.name.trim() ? value.name.trim() : cmd.what;
    const app = MEDIA_NAME[cmd.app], title = typeof value?.title === 'string' && value.title ? value.title : named, by = typeof value?.artist === 'string' && value.artist ? ` by ${value.artist}` : '';
    if (value?.played === true) return `Playing “${title}”${by} in ${app}.`;
    if (value?.found === true) {
      const status = typeof value.cloudStatus === 'string' ? value.cloudStatus.trim().toLowerCase() : '';
      const reason = status && !PLAYABLE_STATUS.has(status) ? ` ${app} lists it as “${status}”; playing it in ${app} itself shows what it needs.` : '';
      return `${app} found “${title}”${by}, but it didn't start playing.${reason}`;
    }
    if (value?.notLookedUp === true) return value.timedOut === true ? `I couldn't start “${named}” in time, and with Zero-egress on I didn't open ${app}'s search.` : `I didn't find “${named}” in your ${app} library, and with Zero-egress on I didn't look it up online.`;
    // X1: out of time (a match not on this Mac, or the app not answering): said at once, with its search opened.
    if (value?.searched === true && value.timedOut === true) return `I couldn't start “${named}” myself in time, so I opened ${app}'s search for it.`;
    return value?.searched === true ? `I couldn't start “${named}” myself, so I opened ${app}'s search for it.` : `I couldn't start “${named}” in ${app}.`;
  }
  // C3: what she opened, and in which browser (she does not read the page back).
  if (cmd.kind === 'browser') {
    const t = browserTarget(cmd), where = typeof value?.browser === 'string' && value.browser ? value.browser : cmd.browser ?? 'your browser';
    if ('refused' in t) return t.refused;
    return `${cmd.action === 'search' ? `Searched ${t.what}` : `Opened ${t.what}`} in ${where}.${t.note ? ` ${t.note}` : ''}`;
  }
  const app = MEDIA_NAME[cmd.app];
  if (cmd.action === 'play' && value?.done === false) return value.timedOut === true ? `${app} didn't answer in time, so it didn't start playing.` : `${app} didn't start playing.`;   // T2, X1
  return cmd.action === 'play' ? `Playing in ${app}.` : cmd.action === 'pause' ? `Paused ${app}.` : cmd.action === 'next' ? `Next one in ${app}.` : `Back one in ${app}.`;
}

/** A pending "Asks first" question, bound to one conversation and one exact command; it lapses after two minutes. v6.8.8.7
 *  s5 (F6): with the commands still to run after it, in his order (each again by its own pill). */
const pending = new Map<string, { cmd: ActCommand; rest: MacCommand[]; expiresAt: number }>();
export const pendingMacCommand = (sessionId: string | undefined, now = Date.now()) => { const p = pending.get(sessionId ?? ''); return p && p.expiresAt > now ? p.cmd : null; };
export function resetMacCommandsForTests(): void { pending.clear(); }

export interface MacCommandDeps { /** v6.8.8.9 s8 (0.3): is a conversation replay running (telemetry/replayGate.ts) */ replay?: () => boolean; dispatch?: typeof dispatchCapability; snapshot?: typeof dispatchSnapshot; now?: () => number; askShortcut?: typeof askOrRunShortcut;
  /** C5: an event or a reminder from his words (senses/calendarIntent.ts, senses/reminderCreate.ts). */ addEvent?: typeof addEventFromWords; addReminder?: typeof addReminderFromWords;
  /** v6.8.8.8 s9 (H2): typing in an app (hands/appHands.ts typeInApp). */ typeIn?: typeof typeInApp;
  /** v6.8.8.8 s10 (H1, H5): pressing in an app (hands/appHands.ts pressInApp), and the one card of a turn's steps. */ pressIn?: typeof pressInApp; review?: typeof requestToolApproval }
/** s10 (H5): what a step knows of the chain it is in: an app opened earlier in it (no pre-card target, the bounded wait), his
 *  one yes on the steps card, and the step after it. */
interface Chain { afterOpen: boolean; approved: boolean; next: MacCommand | null }
export type Step = { cmd: MacCommand; line: string; outcome: string; /** v6.8.8.9 s5 (H1) */ hands?: HandsTypingReady; /** v6.8.8.9 s6 (H1): the app an open_app opened, by its own name */ openedApp?: string;
  /** s6 (M1): a play's numbers: how long the app took to start (when this play started it), found, the player's state, the wait for "playing" */ play?: { launchedMs: number; found: boolean; played: boolean; state: string; waitSeconds: number };
  /** s6 (H6): how long this step took (ms) */ ms?: number };
/** LocAI's own marked line (never given to a model as hers or his), for one command or two in his order. */
function say(context: TaiResponderContext, line: string, steps: readonly Step[], by: RequestedBy, notRun: MacCommand | null = null, /** s7 (N2) */ her: HerOutcome | null = null): string {
  const [first, then] = steps;
  const via = by === 'owner-intent' ? 'read on this Mac' : "the deep brain's tool";
  context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', whole: true }, macCommand: { kind: first!.cmd.kind, outcome: first!.outcome, by: by === 'owner-intent' ? 'command-read' : 'deep-brain',
      ...(then ? { then: { kind: then.cmd.kind, outcome: then.outcome } } : {}), ...(notRun ? { notRun: notRun.kind } : {}),
      // v6.8.8.8 s4 (X1): each step with its details and its own line: the next deep turn is given it as her earlier call.
      steps: steps.map(s => ({ cmd: s.cmd, line: s.line.slice(0, 300), outcome: s.outcome, ...(s.hands ? { hands: s.hands } : {}), ...(Number.isFinite(s.ms) ? { ms: s.ms } : {}), ...(s.play ? { play: s.play } : {}) })), ...(steps.find(s => s.hands)?.hands ? { hands: steps.find(s => s.hands)!.hands } : {}),
      /* v6.8.8.9 s6 (H6): where a command turn's time goes, from its own steps: each step's ms (steps[].ms) and their sum here;
         the hands' own wait for the window is in `hands.waitedMs`. */
      ...(steps.some(s => Number.isFinite(s.ms)) ? { ms: steps.reduce((n, s) => n + (Number.isFinite(s.ms) ? s.ms! : 0), 0) } : {}),
      /* v6.8.8.9 s7 (N2, N4): whose sentence was said (hers, or LocAI's with why), her time and the wait past the receipt; the
         receipt itself stays in steps[].line, shown under her sentence and never spoken. */
      ...(her && her.why !== 'not-asked' ? { said: her.said, ...(her.why ? { saidWhy: her.why.slice(0, 60) } : {}), ...(her.herMs != null ? { herMs: her.herMs } : {}), ...(her.waitedMs != null ? { herWaitMs: her.waitedMs } : {}), ...(her.herShared != null ? { herShared: her.herShared } : {}) } : {}) },
    reason: steps.length > 1 ? `${steps.length} Mac commands (${steps.map(x => x.cmd.kind).join(', then ')}), ${via}: LocAI ran each through the dispatcher in his order and said what happened.`
      : `A Mac command (${first!.cmd.kind}), ${via}: LocAI ran it through the dispatcher and said what happened.${notRun ? ` The next one (${notRun.kind}) was not run.` : ''}` } as TaiTurnRoute);
  context.onText?.(line);
  return line;
}

/** M1b: an uncertain play's real outcome, from the player (read once, 3 s after; nothing is started or pressed). Never throws. */
export async function closeUncertainPlay(cmd: Extract<MacCommand, { kind: 'play' }>, activityId: string, deps: { invoke?: typeof nativeInvoke; event?: typeof activityEvent; wait?: (ms: number) => Promise<void> } = {}): Promise<'verified' | 'failed' | null> {
  try {
    await (deps.wait ?? (ms => new Promise<void>(r => setTimeout(r, ms))))(3000);
    const { result } = await (deps.invoke ?? nativeInvoke)<{ running?: boolean; state?: string; title?: string; artist?: string }>('senses', 'media', 'state', { app: cmd.app }, { deadlineMs: MEDIA_STATE_PAGE_DEADLINE_MS });
    const fold = (x: unknown) => String(x ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), what = fold(cmd.what);
    const playing = result.running === true && result.state === 'playing' && !!what && [result.title, result.artist].some(x => fold(x).includes(what) || (!!fold(x) && what.includes(fold(x))));
    const outcome = playing ? 'verified' as const : 'failed' as const;
    await (deps.event ?? activityEvent)(activityId, 'verification', { outcome, reason: playing ? `${MEDIA_NAME[cmd.app]} was playing it when LocAI read the player afterwards.` : result.running ? `${MEDIA_NAME[cmd.app]} was ${result.state || 'not playing'} when LocAI read the player afterwards: it did not start.` : `${MEDIA_NAME[cmd.app]} was not running when LocAI read the player afterwards: it did not start.`, basis: 'deterministic' });
    return outcome;
  } catch { return null; }
}
/** v6.9.1 s1 (Gate C): the player in use now (`playing`, or `paused` for a resume), for a word said alone ("Pause.") or a player he did not
 *  name: read from Music and Spotify themselves (and TV when `last` was TV), bounded; `last`, the one LocAI last used here, decides
 *  between two. `read`: whether any player could be asked at all. Nothing is started or pressed, and no model is asked. Never throws. */
export const PLAYER_READ_MS = 700;
export interface PlayerInUse { app: MediaApp | null; read: boolean }
export async function playerInUse(state: 'playing' | 'paused', o: { last?: MediaApp | null; invoke?: typeof nativeInvoke } = {}): Promise<PlayerInUse> {
  const apps = [...new Set<MediaApp>([...(o.last ? [o.last] : []), 'music', 'spotify'])];
  const said = await Promise.all(apps.map(async app => {
    try { const { result } = await (o.invoke ?? nativeInvoke)<{ running?: boolean; state?: string }>('senses', 'media', 'state', { app }, { deadlineMs: PLAYER_READ_MS }); return result.running === true && result.state === state; } catch { return null; }
  }));
  return { app: apps.find((_, i) => said[i] === true) ?? null, read: said.some(x => x !== null) };
}
/** One command: run it, or say it asks first when its pill says so (`outcome: 'asked'`). Its line is returned, not said. */
async function step(cmd: MacCommand, context: TaiResponderContext, by: RequestedBy, deps: MacCommandDeps, confirmation?: string, chain: Chain = { afterOpen: false, approved: false, next: null }): Promise<Step> {
  if (cmd.kind === 'shortcut') {
    // F8: one he lets run freely runs now; any other asks on its own Ask-first path.
    const r = await (deps.askShortcut ?? askOrRunShortcut)(cmd.name, cmd.input ?? null, context);
    return { cmd, line: r.line, outcome: r.ran ? 'done' : 'asked' };
  }
  // C1: how long is left: a read of LocAI's own timers, said at once.
  if (cmd.kind === 'time_left') { await readTimers().catch(() => null); return { cmd, line: leftLine(timersNow(), (deps.now ?? Date.now)()), outcome: 'done' }; }
  /* v6.8.8.8 s3 (C5): an event or a reminder: the exact draft from his words, through its own review card (its pill stays
     as it is); done only when it was written. */
  if (cmd.kind === 'add_event' || cmd.kind === 'add_reminder') {
    const r = await (cmd.kind === 'add_event' ? (deps.addEvent ?? addEventFromWords) : (deps.addReminder ?? addReminderFromWords))(cmd.said, context, cmd.fields ? { fields: cmd.fields } : {});   // s6 (E1)
    return { cmd, line: r.text, outcome: r.made ? 'done' : 'not-done' };
  }
  /* v6.8.8.8 s9 (H2): typing in an app: its own consent (hands-acts.mjs: his pill "Typing in your apps", a card with exactly
     the text and the app when it asks first), its own lease in LocAI Senses, and the field read back (hands/appHands.ts). */
  /* v6.8.8.8 s9A (B6): typing right after she opened the app in the same sentence waits, bounded, for its window and text
     area (hands/appHands.ts `afterOpen`). */
  /* s10 (H5): `afterOpen` holds for every step after a done open_app in the same chain (not only the next one), and his one
     yes on the steps card stands for the step's own card (a send or a delete keeps its own). */
  const ids = { turnId: context.currentTurnId, sessionId: context.sessionId, signal: context.signal, ...(chain.afterOpen ? { afterOpen: true } : {}), ...(chain.approved ? { approved: true } : {}) };
  if (cmd.kind === 'type_text') { const r = await (deps.typeIn ?? typeInApp)(cmd.app, cmd.text, ids); return { cmd, line: r.line, outcome: r.outcome === 'done' ? 'done' : r.outcome === 'uncertain' ? 'uncertain' : 'not-done', ...(r.ready ? { hands: r.ready } : {}) }; }
  // s10 (H1, H2): a button or a menu item pressed by name; typing after it waits (bounded) for the new text area.
  if (cmd.kind === 'press') { const r = await (deps.pressIn ?? pressInApp)(cmd.app, cmd.control, { ...ids, ...(chain.next?.kind === 'type_text' ? { thenType: true } : {}) }); return { cmd, line: r.line, outcome: r.outcome === 'done' ? 'done' : r.outcome === 'uncertain' ? 'uncertain' : 'not-done' }; }
  // H1: a window is read for the deep brain to answer from (turn/deepTools.ts); it is never run as a command here.
  if (cmd.kind === 'read_window') return { cmd, line: '', outcome: 'not-run' };
  const call = commandCall(cmd);
  // C3: an address she may not open is said, and nothing is sent.
  if (call.refused) return { cmd, line: `${call.what} didn't happen: ${call.refused.replace(/\.$/, '')}.`, outcome: 'refused' };
  // s10 (H5): his yes on the steps card is his yes to this step (it was shown there, exactly).
  if (!confirmation && chain.approved) confirmation = confirmCapabilityRun(call.id, call.args);
  if (!confirmation) {
    const c = (await (deps.snapshot ?? dispatchSnapshot)(call.id).catch(() => null))?.entries.find(e => e.id === call.id);
    if (c && c.readiness === 'ready' && c.enabled && policyNeedsAsk(c.approval.policy)) return { cmd, line: `${call.asked} Say yes, or no.`, outcome: 'asked' };
  }
  const run = await (deps.dispatch ?? dispatchCapability)<Record<string, unknown>>({ id: call.id, args: call.args, requestedBy: by, turnId: context.currentTurnId, sessionId: context.sessionId, signal: context.signal, why: call.what,
    ...(confirmation ? { confirmation } : {}) });
  /* v6.8.8.9 s6 (M1b). Cause (seven plays in Activity as "Needs your look": "Its check was due, and no outcome was recorded
     within two minutes"): a play is written "uncertain" when its turn was stopped or interrupted while it ran (the turn's
     signal: his Stop, a newer turn of his, the conversation ending first) or its page deadline passed, and nothing read what
     the player then did. It is closed now with its real outcome: the player is read (media.state, read only) a moment after,
     and the entry gets its outcome, played or not, with what the player said. */
  if (run.status === 'uncertain' && cmd.kind === 'play') void closeUncertainPlay(cmd, run.activityId);
  if (context.signal?.aborted) throw new DOMException('Stopped', 'AbortError');
  // T2: it ran, and it is done only when what he asked for happened (a play that did not start is not done).
  if (run.status === 'ran') { const value = run.result?.value ?? null, app = cmd.kind === 'open_app' && typeof (value as { app?: unknown } | null)?.app === 'string' ? (value as { app: string }).app : null;
    const v = (value ?? {}) as { launchedMs?: unknown; found?: unknown; played?: unknown; state?: unknown; playingWaitSeconds?: unknown; playSent?: unknown };
    const play = cmd.kind === 'play' ? { launchedMs: Number.isFinite(v.launchedMs) ? Math.round(v.launchedMs as number) : -1, found: v.found === true || v.played === true, played: v.played === true, state: typeof v.state === 'string' ? v.state.slice(0, 20) : '', waitSeconds: Number.isFinite(v.playingWaitSeconds) ? v.playingWaitSeconds as number : -1, /* s7 (H4): plays sent */ sent: Number.isInteger(v.playSent) ? v.playSent as number : 1 } : null;
    return { cmd, line: doneLine(cmd, value), outcome: notStarted(cmd, value) ? 'not-done' : 'done', ...(app ? { openedApp: app.slice(0, 80) } : {}), ...(play ? { play } : {}) }; }
  const why = run.status === 'failed' ? String((run.error as Error | undefined)?.message ?? run.reason) : run.reason;
  /* v6.8.8.8 s4 (R4): nothing by that name on this Mac (LocAI Senses' `not-found`: no app, no browser by the name the
     read gave) is a lack of a match, not a refusal: `no-match`, so the read's turn can go on to the deep brain. */
  const noMatch = run.status === 'failed' && (run.error as { code?: unknown } | undefined)?.code === 'not-found';
  return { cmd, line: `${call.what} didn't happen: ${why.replace(/\.$/, '')}.`, outcome: noMatch ? 'no-match' : run.status };
}

/** v6.8.8.7 s5 (F6): up to two commands, in his order, each through the dispatcher with its own pill, said in one marked
 *  line. A command that asks first stops there: his yes runs it, then the rest (each by its own pill again). One that did
 *  not happen stops the rest (the next is recorded as not run). `confirmation` is his yes to the first. Never throws but
 *  for Stop. */
export async function runMacCommands(cmds: readonly MacCommand[], context: TaiResponderContext, by: RequestedBy = 'owner-intent', deps: MacCommandDeps = {}, confirmation?: string): Promise<string> {
  const asking = askHerFor(cmds, context, deps, confirmation);   // s7 (N3): beside the act
  const { steps, notRun } = await runSteps(cmds, context, by, deps, confirmation);
  return sayHersOrLocai(context, steps, by, notRun, await asking);
}
/* ── v6.8.8.9 s7 (Gate N): she says what she did in her own words (mac/herWords.ts) ─────────────────────────────────────── */
/** Kinds whose line is itself the information he asked for (how long is left, what a window says): LocAI's line stands. */
const SAID_BY_LOCAI: ReadonlySet<string> = new Set(['time_left', 'read_window']);
/** What LocAI is doing, as the steps card shows it, for her one sentence. Pure. */
export function doingWhat(cmds: readonly MacCommand[]): string {
  return cmds.map(c => { const s = stepShown(c); return s.act === 'type' ? `Type “${s.text}” in ${s.app}.` : s.act === 'press' ? `Press ${s.control} in ${s.app}.` : s.act === 'open' ? `Open ${s.app}.` : `${s.what}.`; }).join(' ');
}
/** N3: her sentence is asked as soon as the commands are known, when a brain phrases this turn and LocAI's line is not the
 *  information itself. */
export async function askHerFor(cmds: readonly MacCommand[], context: TaiResponderContext, deps: MacCommandDeps = {}, confirmation?: string): Promise<HerAsk | null> {
  if (!context.phraseDone || !cmds.length || cmds.some(c => SAID_BY_LOCAI.has(c.kind))) return null;
  /* A first command whose pill is "Asks first" ends the turn with LocAI's question, not an act: she is not asked (the Gate N
     tests found one request made and dropped there). Read as the run reads it (the dispatcher's snapshot). */
  const first = cmds[0]!;
  if (!confirmation && !['shortcut', 'time_left', 'add_event', 'add_reminder', 'read_window', 'type_text', 'press'].includes(first.kind)) {
    const call = commandCall(first as ActCommand);
    const c = (await (deps.snapshot ?? dispatchSnapshot)(call.id).catch(() => null))?.entries.find(e => e.id === call.id);
    if (c && c.readiness === 'ready' && c.enabled && policyNeedsAsk(c.approval.policy)) return null;
  }
  return askHer(context.phraseDone.phrase, doingWhat(cmds), context.signal);
}
/** N2, N5: her sentence when every step was done and it passes the check against the receipt, else LocAI's line. */
export async function sayHersOrLocai(context: TaiResponderContext, steps: readonly Step[], by: RequestedBy, notRun: MacCommand | null, ask: HerAsk | null, asked: string = context.phraseDone?.asked ?? ''): Promise<string> {
  const her = await herOrLocai(ask, [...steps.map(x => x.outcome), ...(notRun ? ['not-run'] : [])], steps.map(x => x.line).join(' '), asked);
  return say(context, her.line, steps, by, notRun, her);
}
/* v6.8.8.8 s4 (R4). Cause (Ty's 12-11: "Open Chrome and Google Projectors." read as open_app "Chrome and Google Projectors";
   "There is no app named …" and the turn ended there): a command the on-device read named that LocAI cannot carry out for
   lack of a match ended the turn with LocAI's line. Now, in the one place the read's commands are run, such a command is
   not said: what ran before it is said as ever, and the turn goes on to the deep brain, told what was tried, whatever
   candidate read it. */
/** The read's commands: run, and said; or, when one could not be done for lack of a match, `tried` for the deep brain (and
 *  what ran before it, already said, in `said`). Never throws but for Stop. */
export async function runReadCommands(cmds: readonly MacCommand[], context: TaiResponderContext, deps: MacCommandDeps = {}): Promise<{ said: string; tried: string | null }> {
  const asking = askHerFor(cmds, context, deps);   // s7 (N3, N6): the seat's phraser, beside the act
  const { steps, notRun } = await runSteps(cmds, context, 'owner-intent', deps);
  const ask = await asking;
  /* v6.8.8.9 s6 (H2): a typing refusal she can cure is handed to the deep brain, as a command with no match is: what ran
     before it is said, and the deep brain makes its round with her tools. */
  const cure = curableStep(steps);
  if (cure || steps.some(s => s.outcome === 'no-match')) ask?.stop();   // N5: not done: her words are not used
  if (cure) {
    const done = steps.filter(s => s !== cure), said = done.length ? say(context, done.map(x => x.line).join(' '), done, 'owner-intent', null) : '';
    return { said, tried: cureLine(steps, cure) };
  }
  const miss = steps.find(s => s.outcome === 'no-match');
  if (!miss) return { said: await sayHersOrLocai(context, steps, 'owner-intent', notRun, ask), tried: null };
  const done = steps.filter(s => s !== miss);
  const said = done.length ? say(context, done.map(x => x.line).join(' '), done, 'owner-intent', null) : '';
  return { said, tried: `On this Mac, LocAI tried what ${PERSONA_RECORD.boss.name} asked and could not: ${miss.line} Nothing was done for it.${notRun ? ' The next thing he asked was not done either.' : ''} Do what he asked with your tools if you can; otherwise say what you need.` };
}
/** s10 (H5): a step as the steps card shows it: the act, its exact app, control or text. Pure. */
export function stepShown(cmd: MacCommand): HandsStepShown {
  if (cmd.kind === 'type_text') return { act: 'type', app: cmd.app, text: cmd.text };
  if (cmd.kind === 'press') return { act: 'press', app: cmd.app, control: cmd.control };
  if (cmd.kind === 'open_app') return { act: 'open', app: cmd.name };
  const what = cmd.kind === 'shortcut' ? `Run ${cmd.name}` : cmd.kind === 'time_left' ? 'Say how long is left' : cmd.kind === 'add_event' ? 'Add an event (its own card)' : cmd.kind === 'add_reminder' ? 'Add a reminder (its own card)' : cmd.kind === 'read_window' ? 'Read the window' : commandCall(cmd).what;
  return { act: 'other', app: null, what };
}
/** s10 (H5): whether a turn's steps are shown once on one card first: more than one step, at least one of them her hands in an
 *  app (typing or pressing) whose pill is "Ask first". A send or a delete is not why: it keeps its own card. Pure but for the pills. */
export function needsStepsCard(list: readonly MacCommand[], typing = typingChoice(), pressing = pressingChoice()): boolean {
  if (list.length < 2) return false;
  return list.some(c => (c.kind === 'type_text' && handsActConsent('type', typing) === 'ask') || (c.kind === 'press' && handsPressConsent(handsControlCategory(c.control), pressing) === 'ask'));
}
/* v6.8.8.9 s8 (0.3). Cause (Ty's replay of 12-18 under Qwen, "As she is": c1 "I need you to remember that my sister's name is
   Marigold." was read on this Mac as a reminder and made in his real Reminders, "Made "Marigold" in Reminders, with no due
   date."): the replay sealed his calendar reads, his memory and his errands, and nothing sealed a command that writes on
   his Mac. While a replay runs, a turn whose commands include one that writes (an event, a reminder, typing, pressing) runs
   none of them and shows no card: each is read and drafted as in a conversation, and the row says what would have run. */
export const REPLAY_UNWRITTEN: ReadonlySet<MacCommand['kind']> = new Set(['add_event', 'add_reminder', 'type_text', 'press'] as MacCommand['kind'][]);
/** 0.3: what a command would have done, in LocAI's words (a replay's row). Pure. */
export function wouldRunWords(cmd: MacCommand): string {
  const q = (x: string, n = 80) => `“${x.replace(/\s+/g, ' ').trim().slice(0, n)}”`;
  switch (cmd.kind) {
    case 'add_event': return `an event from ${q(cmd.said)}`;
    case 'add_reminder': return `a reminder from ${q(cmd.said)}`;
    case 'type_text': return `typing ${q(cmd.text)}${cmd.app ? ` in ${cmd.app}` : ''}`;
    case 'press': return `pressing ${q(cmd.control)}${cmd.app ? ` in ${cmd.app}` : ''}`;
    default: return cmd.kind;
  }
}
export const REPLAY_NOT_RUN = 'replay-not-run';
/** 0.3: LocAI's line for a replay's commands that were not run. Pure. */
export const replayNotRunLine = (cmds: readonly MacCommand[]) => `Nothing is written on this Mac during a replay. This would have run: ${cmds.map(wouldRunWords).join('; then ')}.`;
async function runSteps(cmds: readonly MacCommand[], context: TaiResponderContext, by: RequestedBy, deps: MacCommandDeps, confirmation?: string, seed: { openedApp?: string | null } = {}): Promise<{ steps: Step[]; notRun: MacCommand | null }> {
  const list = cmds.slice(0, MAC_CHAIN_MAX), steps: Step[] = [], now = deps.now ?? Date.now;
  if ((deps.replay ?? replayRunning)() && list.some(c => REPLAY_UNWRITTEN.has(c.kind))) {
    // One step carries the line that names every command (a later one is never said apart from it).
    return { steps: [{ cmd: list[0]!, line: replayNotRunLine(list), outcome: REPLAY_NOT_RUN }], notRun: null };
  }
  let notRun: MacCommand | null = null, approved = false;
  /* s10 (H5) [Ty, 12-13: each multi-step task shown once as its steps before starting]: on "Ask first", one card lists every
     step in his order with its exact app, control or text; one Approve runs them in turn. */
  if (!confirmation && needsStepsCard(list)) {
    // s6 (H1): the card shows a type or press with no app in the app opened before it (the name he asked).
    const shown = list.map((c, i) => { const o = list.slice(0, i).reverse().find(x => x.kind === 'open_app') as Extract<MacCommand, { kind: 'open_app' }> | undefined; return o && (c.kind === 'type_text' || c.kind === 'press') && !c.app ? { ...c, app: o.name } : c; });
    const args = { steps: shown.map(stepShown) };
    const s = AbortSignal.any([...(context.signal ? [context.signal] : []), AbortSignal.timeout(120_000)]);
    const a = await (deps.review ?? requestToolApproval)({ name: HANDS_STEPS_REVIEW_TOOL, args, provider: 'tai-local', providerLabel: `${PERSONA_RECORD.writtenName} · ${list.length} steps on this Mac`, signal: s });
    if (context.signal?.aborted) throw new DOMException('Stopped', 'AbortError');
    if (!a.approved || JSON.stringify(a.args) !== JSON.stringify(args)) {
      const line = s.aborted ? 'Nothing was done: no one approved the steps in time.' : "Okay, I didn't do any of it.";
      return { steps: [{ cmd: list[0]!, line, outcome: 'declined' }], notRun: list[1] ?? null };
    }
    approved = true;
  }
  /* v6.8.8.9 s6 (H1). Cause (tai-mxt5exkj-v3qpqu: "Open TextEdit … and type …": the type named no app and went to Finder,
     "Finder has no document open"): the chain kept only that an app was opened, not which. A type or press with no app,
     after a done open_app in the same turn, goes to the app that open opened (the name its result gave, else the one asked). */
  let opened = !!seed.openedApp, openedApp: string | null = seed.openedApp ?? null;   // s6 (H2): a cure round continues the turn's chain
  for (let i = 0; i < list.length; i++) {
    const next = list[i + 1] ?? null, given = list[i]!;
    const cmd: MacCommand = openedApp && (given.kind === 'type_text' || given.kind === 'press') && !given.app ? { ...given, app: openedApp } : given;
    const t0 = now();
    const ran: Step = await step(cmd, context, by, deps, i === 0 ? confirmation : undefined, { afterOpen: opened, approved, next });
    const s: Step = { ...ran, ms: Math.max(0, now() - t0) };
    steps.push(s);
    if (s.cmd.kind === 'open_app' && s.outcome === 'done') { opened = true; openedApp = s.openedApp ?? s.cmd.name; }
    if (s.outcome === 'asked') {
      // A Mac ability waits for his yes with what follows it; a shortcut's question is its own (the rest is not run).
      if (s.cmd.kind !== 'shortcut') pending.set(context.sessionId ?? '', { cmd: s.cmd as ActCommand, rest: list.slice(i + 1), expiresAt: now() + 120_000 });
      else notRun = next;
      break;
    }
    if (s.outcome !== 'done') { notRun = next; break; }
  }
  return { steps, notRun };
}
/* v6.8.8.9 s6 (H2): the steps run without being said, so the deep brain can be handed a refusal she can cure before anything
   is said; then said once (sayMacSteps). */
export const runMacSteps = (cmds: readonly MacCommand[], context: TaiResponderContext, by: RequestedBy = 'conductor', deps: MacCommandDeps = {}, seed: { openedApp?: string | null } = {}) => runSteps(cmds, context, by, deps, undefined, seed);
export const sayMacSteps = (context: TaiResponderContext, steps: readonly Step[], by: RequestedBy, notRun: MacCommand | null = null, line: string = steps.map(x => x.line).join(' ')) => say(context, line, steps, by, notRun);
/** H2: the step a curable readiness code stopped (the last one, not done), or null. Pure. */
export function curableStep(steps: readonly Step[]): Step | null {
  const last = steps.at(-1);
  return last && last.outcome !== 'done' && last.hands && (HANDS_CURABLE_CODES as readonly string[]).includes(last.hands.ready) ? last : null;
}
/** H2: the app a stopped step was in (its own app, else the one opened before it). Pure. */
export const appOfStep = (steps: readonly Step[], s: Step): string | null => ('app' in s.cmd && typeof s.cmd.app === 'string' && s.cmd.app) || [...steps].reverse().find(x => x.openedApp)?.openedApp || null;
/** H2: what the brain that made the call is told, in one plain clause, for its one more round. Pure. */
export const cureLine = (steps: readonly Step[], s: Step): string =>
  `On this Mac, LocAI ran your calls: ${handsCureClause(s.hands!.ready, appOfStep(steps, s))} You may make one more round of calls to finish what ${PERSONA_RECORD.boss.name} asked (for example press a menu item, then type); your words in that round are not said. If you cannot, make no call.`;
const doneWords = (s: Step): string => s.cmd.kind === 'open_app' ? `opened ${s.openedApp ?? s.cmd.name}` : s.cmd.kind === 'press' ? `pressed “${s.cmd.control}”` : s.cmd.kind === 'type_text' ? `typed in ${s.cmd.app ?? 'the app'}` : s.line.replace(/[.!?]+$/, '');
const triedWords = (s: Step): string => s.cmd.kind === 'type_text' ? 'type there' : s.cmd.kind === 'press' ? `press “${s.cmd.control}”` : s.cmd.kind === 'open_app' ? `open ${s.cmd.name}` : 'do it';
/** H2: LocAI's line when her round did not finish it: what she did, and what stopped her, from the steps' own records; it
 *  never tells him to do it himself. Pure. */
export function triedLine(steps: readonly Step[]): string {
  const done = steps.filter(x => x.outcome === 'done'), stop = [...steps].reverse().find(x => x.outcome !== 'done');
  if (!stop) return steps.map(x => x.line).join(' ');
  const did = done.map(doneWords), list = did.length > 1 ? `${did.slice(0, -1).join(', ')} and ${did.at(-1)}` : did[0];
  return `${list ? `I ${list}, but I` : 'I'} could not ${triedWords(stop)}: ${stop.line.replace(/^\s+/, '')}`;
}
/** Run one Mac command, or ask first when its pill says so; returns LocAI's line (already said). Never throws but for Stop. */
export const runMacCommand = (cmd: MacCommand, context: TaiResponderContext, by: RequestedBy = 'owner-intent', deps: MacCommandDeps = {}, confirmation?: string): Promise<string> =>
  runMacCommands([cmd], context, by, deps, confirmation);

/** His answer to her "Asks first" question: yes runs exactly that command once (then the rest, in order); no says so;
 *  anything else goes on. */
export function withMacCommands<T extends TaiResponder>(responder: T, deps: MacCommandDeps = {}): T {
  const wrapped = Object.create(responder) as T;
  const now = deps.now ?? Date.now;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const key = context.sessionId ?? '', ask = pending.get(key);
    if (ask) {
      pending.delete(key);
      if (ask.expiresAt > now()) {
        const call = commandCall(ask.cmd);
        if (confirmsRun(text)) return runMacCommands([ask.cmd, ...ask.rest], context, 'owner-intent', deps, confirmCapabilityRun(call.id, call.args));
        if (declinesRun(text)) return say(context, `Okay, I won't.`, [{ cmd: ask.cmd, line: `Okay, I won't.`, outcome: 'declined' }], 'owner-intent', ask.rest[0] ?? null);
      }
    }
    return responder.respond(text, context);
  };
  return wrapped;
}
