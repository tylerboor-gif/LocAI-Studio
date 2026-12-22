// ── mac/macCommand.ts (v6.8.8.7 session 4, Gate H) — what a Mac command is, in one pure place ──
// Read by the on-device command read (router/commandRead.ts) and the deep brain's tools (turn/deepTools.ts: each Mac tool
// and on_this_mac); run by mac/commands.ts. No imports but timer-units.mjs (itself import-free), so the router can read it
// without loading the runner.
// v6.8.8.8 s3 (Gate C): a timer of any length he says (C1), something he names to play (C2), a page or a search in his
// browser (C3), and an event or a reminder drafted from his words (C5) join, each one command however it was asked for.
import { timerUnitOf } from '../../../../scripts/tai-native/timer-units.mjs';   // v6.8.8.10 s2 (B1): the one reading of a timer's unit
export const MEDIA_APPS = Object.freeze(['music', 'tv', 'spotify'] as const);
export const MEDIA_ACTIONS = Object.freeze(['play', 'pause', 'next', 'previous'] as const);
export type MediaApp = typeof MEDIA_APPS[number];
export type MediaAction = typeof MEDIA_ACTIONS[number];
/** C1: the units a timer's length is said in. */
export const TIMER_UNITS = Object.freeze(['seconds', 'minutes', 'hours'] as const);
export type TimerUnit = typeof TIMER_UNITS[number];
/** C2: the apps something he names can be played in (TV is not offered), and what it can be. */
export const PLAY_APPS = Object.freeze(['music', 'spotify'] as const);
export type PlayApp = typeof PLAY_APPS[number];
export const PLAY_KINDS = Object.freeze(['artist', 'album', 'song', 'playlist', 'unsure'] as const);
export type PlayKind = typeof PLAY_KINDS[number];
/** C3: open a web address, or search the web. */
export const BROWSER_ACTIONS = Object.freeze(['open', 'search'] as const);
export type BrowserAction = typeof BROWSER_ACTIONS[number];
export type MacCommand =
  | { kind: 'open_app'; name: string }
  | { kind: 'media'; app: MediaApp; action: MediaAction }
  /** C2: something he named to play, from his library (Music), or its search (Music when it is not there; Spotify). */
  | { kind: 'play'; app: PlayApp; what: string; whatIs: PlayKind }
  | { kind: 'shortcut'; name: string; input?: string | null }
  /* v6.8.8.7 s4 (C1, C5): the timer: set, cancel (by its label, or the only one), how long is left. v6.8.8.8 s3 (C1): one
     length in milliseconds, with the amount and unit he said it in (her line says it in his unit). */
  | { kind: 'set_timer'; ms: number; amount: number; unit: TimerUnit; label?: string | null }
  | { kind: 'cancel_timer'; label?: string | null }
  | { kind: 'time_left' }
  /** C3: a page or a search in his browser (null: his default). `engine`: the search engine he named, if any. */
  | { kind: 'browser'; browser: string | null; action: BrowserAction; target: string; engine: string | null }
  /** C5: an event or a reminder, drafted from his words (`said`) by the exact drafts, through the same approval as today. */
  /** v6.8.8.9 s6 (Gate E): `fields`, the title, day and time the brain read (senses/draftFields.ts checks each) */
  | { kind: 'add_event'; said: string; fields?: import('../senses/draftFields').DraftFields }
  | { kind: 'add_reminder'; said: string; fields?: import('../senses/draftFields').DraftFields }
  /** v6.8.8.8 s9 (H1): read the window in front, or the front window of the app he named (null: the one in front). The deep
   *  brain's only (the on-device read does not take it); its text is handed back to the deep brain to answer from. */
  | { kind: 'read_window'; app: string | null }
  /** v6.8.8.8 s9 (H2): type this text at the insertion point of the app he named (null: the one in front). */
  | { kind: 'type_text'; app: string | null; text: string }
  /** v6.8.8.8 s10 (H1): press a button or a menu item by its name (`control`; a menu item may be a path, "File › New") in the
   *  app he named (null: the one in front). The deep brain's only; consent by what the control does (hands-acts.mjs H4). */
  | { kind: 'press'; app: string | null; control: string };

/** v6.8.8.8 s4 (W3): every kind of Mac command, as a list a test can walk (each kind has a test from the command to the
 *  stand-in through the launcher's ledger; one without fails a completeness test). Held equal to the type above by the
 *  compiler, both ways. */
export const MAC_COMMAND_KINDS = Object.freeze(['open_app', 'media', 'play', 'shortcut', 'set_timer', 'cancel_timer', 'time_left', 'browser', 'add_event', 'add_reminder', 'read_window', 'type_text', 'press'] as const);
export type MacCommandKind = typeof MAC_COMMAND_KINDS[number];
type SameKinds<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const kindsAreTheType: SameKinds<MacCommandKind, MacCommand['kind']> = true;
void kindsAreTheType;

/** C1: a timer may run from 5 seconds to 24 hours. */
export const TIMER_MIN_MS = 5_000, TIMER_MAX_MS = 24 * 3_600_000;
const UNIT_MS: Readonly<Record<TimerUnit, number>> = Object.freeze({ seconds: 1000, minutes: 60_000, hours: 3_600_000 });
/** A number written in digits (a number, or a string that starts with one: "30", "1.5", "2 hours"), or null. Pure. */
export function amountOf(v: unknown): number | null {
  const m = /^\s*(\d+(?:\.\d+)?|\.\d+)/.exec(typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '');
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}
/** C1: a timer's length from the amount and unit he said (a unit LocAI does not hold reads as minutes), or null when it is
 *  not a number or out of range. Pure. */
export function timerLength(amount: unknown, unit: unknown): { ms: number; amount: number; unit: TimerUnit } | null {
  const n = amountOf(amount), u: TimerUnit = timerUnitOf(unit) ?? 'minutes';   // v6.8.8.10 s2 (B1): "second", "Seconds", "sec" are seconds
  if (n == null) return null;
  const ms = Math.round(n * UNIT_MS[u]);
  return ms >= TIMER_MIN_MS && ms <= TIMER_MAX_MS ? { ms, amount: n, unit: u } : null;
}
/** C1: a length in his unit, in words ("30 seconds", "1 minute", "1.5 hours"). Pure. */
export const lengthWords = (amount: number, unit: TimerUnit) => `${String(Math.round(amount * 100) / 100)} ${amount === 1 ? unit.slice(0, -1) : unit}`;
/* v6.8.8.8 s5 (F3). Cause (session 4's read): `decide`'s fields were all required, so "nothing named" had to be written as
   some word, and a name, a label or an engine took the word as one ("Playing “none”"). Fields he may not have named are now
   optional (commandRead.ts); a model can still write the stand-in itself, so a value that is only such a word is absent. This
   reads what a model wrote for "no value", never Ty's meaning. */
const STAND_IN = new Set(['none', 'null', 'nil', 'n/a', 'na', 'empty', 'nothing', 'undefined', '-']);
/** A value that is only a model's stand-in for "no value" (the whole value, any case and closing stop), as absent. Pure. */
export const absentValue = (s: string): boolean => STAND_IN.has(s.trim().toLowerCase().replace(/[.!]+$/, ''));
/** A timer's label: at most 40 characters on one line, or null. Pure. */
export const timerLabel = (v: unknown): string | null => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/\btimer$/i, '').trim().slice(0, 40) : ''; return s && !absentValue(s) ? s : null; };
/** C3, F3: the search engine he named, at most 40 characters on one line, or null. Pure. */
export const engineName = (v: unknown): string | null => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 40) : ''; return s && !absentValue(s) ? s : null; };
/** An app name as it may be sent to LocAI Senses: trimmed, one line, no path, at most 80 characters, else null. Pure. */
export function cleanAppName(v: unknown): string | null {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/\.app$/i, '') : '';
  return s && s.length <= 80 && !/[/\\\0]/.test(s) ? s : null;
}
/** C2: what he named to play, as it may be sent to LocAI Senses: one line, at most 120 characters, else null. Pure. */
export function playWhat(v: unknown): string | null {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  return s && !absentValue(s) ? s : null;
}

/* ── v6.8.8.8 s6 (T3): one browser command, made whole by LocAI from what a brain sent ──
   Cause (Ty's conversation of 12-11 on the private cloud): a browser he named and a search in it, said as one sentence,
   came back as two calls (open the browser as an app, then the search in it), and the search's words kept the engine's
   name he used as his verb, with no engine given. Session 5's H6 said so in the tools' words and the private cloud did not
   follow it. LocAI now makes the command from what was sent, for every brain (turn/deepTools.ts for a deep brain's calls,
   router/commandRead.ts for the on-device read's): opening an app that is one of his browsers, with a page or a search that
   names no other browser, is one browser command in that browser; a search whose words begin with the name of an engine
   LocAI can search with, when none was given, has that engine, and the name leaves the words. The engines are the ones
   LocAI holds an address for; his browsers are the ones LocAI Senses lists on his Mac. Neither reads his meaning. */
/** The search engines LocAI holds an address for, by a key made from the name he says (letters and digits only). */
export const SEARCH_ENGINES: Readonly<Record<string, { name: string; url: string }>> = Object.freeze({
  google: { name: 'Google', url: 'https://www.google.com/search?q=' }, bing: { name: 'Bing', url: 'https://www.bing.com/search?q=' },
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' }, yahoo: { name: 'Yahoo', url: 'https://search.yahoo.com/search?p=' },
  brave: { name: 'Brave Search', url: 'https://search.brave.com/search?q=' }, ecosia: { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=' },
  // v6.8.8.8 s7B (F2a): YouTube's results page, so every brain can search it ("go to YouTube and play <song>").
  youtube: { name: 'YouTube', url: 'https://www.youtube.com/results?search_query=' },
});
/** An engine's key from the name said (letters and digits, a closing "search" dropped). Pure. */
export const engineKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/search$/, '');
/** T3: a search whose words begin with an engine's name (its first one to three words, as said), when no engine was given:
 *  that engine, and the words without it. Anything else is returned as it was. Pure. */
export function withEngineFromWords(cmd: MacCommand): MacCommand {
  if (cmd.kind !== 'browser' || cmd.action !== 'search' || cmd.engine) return cmd;
  const words = cmd.target.replace(/\s+/g, ' ').trim().split(' ');
  if (SEARCH_ENGINES[engineKey(words.join(' '))]) return cmd;   // the words are only an engine's name: nothing to take out
  for (let n = Math.min(3, words.length - 1); n >= 1; n--) {
    const key = engineKey(words.slice(0, n).join(' '));
    if (key && SEARCH_ENGINES[key]) return { ...cmd, engine: SEARCH_ENGINES[key]!.name, target: words.slice(n).join(' ') };
  }
  return cmd;
}
const nameWords = (s: string) => s.toLowerCase().replace(/\.app$/, '').split(/[^a-z0-9]+/).filter(Boolean);
/** T3: the one browser of his an app name names (all its words are the browser's words: "Chrome" is "Google Chrome"), or
 *  null when none or more than one does. Pure. */
export function browserOfName(name: string, browsers: readonly string[]): string | null {
  const w = nameWords(name);
  if (!w.length) return null;
  const hits = browsers.filter(b => { const bw = nameWords(b); return w.every(x => bw.includes(x)); });
  return hits.length === 1 ? hits[0]! : null;
}
/** T3: a turn's commands made whole: each search's engine from its words, then an app that is one of his browsers and a page
 *  or a search naming no other browser joined as one browser command in that browser. `joined`: the index (in `cmds`) of
 *  the opening it took in, or null. Pure. */
export function wholeBrowserCommands(cmds: readonly MacCommand[], browsers: readonly string[]): { cmds: MacCommand[]; joined: number | null } {
  const list = cmds.map(withEngineFromWords);
  const bi = list.findIndex(c => c.kind === 'browser');
  const ai = list.findIndex(c => c.kind === 'open_app' && !!browserOfName(c.name, browsers));
  if (bi < 0 || ai < 0) return { cmds: list, joined: null };
  const b = list[bi] as Extract<MacCommand, { kind: 'browser' }>, app = browserOfName((list[ai] as Extract<MacCommand, { kind: 'open_app' }>).name, browsers)!;
  if (b.browser && browserOfName(b.browser, browsers) !== app) return { cmds: list, joined: null };
  return { cmds: list.flatMap((c, i) => (i === ai ? [] : i === bi ? [{ ...b, browser: app }] : [c])), joined: ai };
}

/* v6.8.8.8 s4 (X1): a command as the tool call a deep brain would have made for it, so what LocAI did on an earlier turn is
   given to the next deep turn as her own earlier call with its result (qwenResponder.ts history), not as a sentence. The
   inverse of turn/deepTools.ts macCommandOf: written as the tool this request offers (the full list's own tool, else the
   short list's on_this_mac; a shortcut as run_shortcut), or null when the request offers neither (then the plain line). */
const ON_THIS_MAC_KIND: Readonly<Partial<Record<MacCommand['kind'], string>>> = Object.freeze({ open_app: 'open_app', media: 'media', play: 'media', set_timer: 'set_timer', cancel_timer: 'cancel_timer', time_left: 'time_left', browser: 'browser', add_event: 'add_event', add_reminder: 'add_reminder', read_window: 'read_window', type_text: 'type_text', press: 'press' });
const OWN_TOOL: Readonly<Record<MacCommand['kind'], string>> = Object.freeze({ open_app: 'open_app', media: 'control_media', play: 'control_media', shortcut: 'run_shortcut', set_timer: 'set_timer', cancel_timer: 'cancel_timer', time_left: 'time_left', browser: 'open_in_browser', add_event: 'add_event', add_reminder: 'add_reminder', read_window: 'read_window', type_text: 'type_in_app', press: 'press_in_app' });
/** The tool call for a command, by the tools this request offers, or null. Pure. */
export function commandToolCall(cmd: MacCommand, offered: ReadonlySet<string>): { name: string; args: Record<string, unknown> } | null {
  const args: Record<string, unknown> =
    cmd.kind === 'open_app' ? { name: cmd.name }
    : cmd.kind === 'media' ? { app: cmd.app, action: cmd.action }
    : cmd.kind === 'play' ? { app: cmd.app, action: 'play', what: cmd.what, what_is: cmd.whatIs }
    : cmd.kind === 'shortcut' ? { name: cmd.name, ...(cmd.input ? { input: cmd.input } : {}) }
    : cmd.kind === 'set_timer' ? { amount: cmd.amount, unit: cmd.unit, ...(cmd.label ? { label: cmd.label } : {}) }
    : cmd.kind === 'cancel_timer' ? { ...(cmd.label ? { label: cmd.label } : {}) }
    : cmd.kind === 'browser' ? { action: cmd.action, target: cmd.target, ...(cmd.browser ? { browser: cmd.browser } : {}), ...(cmd.engine ? { engine: cmd.engine } : {}) }
    : cmd.kind === 'read_window' ? { ...(cmd.app ? { app: cmd.app } : {}) }
    : cmd.kind === 'type_text' ? { ...(cmd.app ? { app: cmd.app } : {}), text: cmd.text }
    : cmd.kind === 'press' ? { ...(cmd.app ? { app: cmd.app } : {}), control: cmd.control }
    : {};
  const own = OWN_TOOL[cmd.kind];
  if (offered.has(own)) return { name: own, args };
  const kind = ON_THIS_MAC_KIND[cmd.kind];
  if (kind && offered.has('on_this_mac')) return { name: 'on_this_mac', args: { kind, ...args } };   // v6.8.8.8 s5 (H7): what_is included
  return null;
}
