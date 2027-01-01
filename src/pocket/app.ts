// ── pocket/app.ts (v6.8.8.14 session 1) — what every screen of the phone is given ──
import { createContext, useContext } from 'react';
import type { PocketLink, PocketView } from './link';
import type { Talk, TalkState } from './talk';
import type { TiaBody, Altitude } from './tiaBody';
import type { PocketPrefs } from './prefs';
import type { PocketDevice } from './deviceKey';
import type { Sound } from './sound';
import type { FilmView, HomeLine } from './firstLight';

export type Screen = 'now' | 'talk' | 'thread' | 'today' | 'brains' | 'abilities' | 'phone' | 'checks' | 'yes' | /** v6.8.8.14 s2 */ 'generate' | 'interact' | 'gallery' | 'show' | /** v6.8.8.14 s3 */ 'files' | 'reviews' | 'review';
/** Where she sits on each screen. */
export const SITS: Record<Screen, Altitude> = { now: 'now', talk: 'talk', thread: 'thread', today: 'list', brains: 'list', abilities: 'list', phone: 'list', checks: 'list', yes: 'yes', generate: 'world', interact: 'world', gallery: 'world', show: 'show', files: 'list', reviews: 'list', review: 'list' };
/** The way back from each, by its button. */
export const BACK: Record<Screen, readonly [Screen, string]> = { now: ['now', 'TIA'], talk: ['now', 'TIA'], thread: ['now', 'TIA'], today: ['now', 'TIA'], brains: ['now', 'TIA'], abilities: ['brains', 'Brains'], phone: ['brains', 'Brains'], checks: ['phone', 'This iPhone'], yes: ['now', 'TIA'], generate: ['now', 'TIA'], interact: ['now', 'TIA'], gallery: ['generate', 'Generate'], show: ['now', 'TIA'], files: ['today', 'Today'], reviews: ['today', 'Today'], review: ['reviews', 'Results'] };
/** Screens that are opened from several places go back to the one they were opened from. */
export const FROM: Partial<Record<Screen, Partial<Record<Screen, string>>>> = { files: { today: 'Today', brains: 'Brains' }, reviews: { today: 'Today', brains: 'Brains' }, review: { now: 'TIA', today: 'Today', reviews: 'Results' }, yes: { now: 'TIA', today: 'Today' } };
export interface Pocket {
  view: PocketView; link: PocketLink; talk: Talk; talking: TalkState; device: PocketDevice;
  screen: Screen; go: (s: Screen, about?: string) => void; back: () => void; /** where `back` leads, in words */ backTo: string; /** what the `yes` or the `review` screen shows */ about: string | null;
  prefs: PocketPrefs; /** daylight, by iOS or by him */ day: boolean; setPrefs: (p: Partial<PocketPrefs>) => void; body: TiaBody | null; say: (line: string) => void;
  /** v6.9 s7 (0.2): details he put away for now, by `detailKey` */ away: readonly string[]; putAway: (key: string) => void;
  /** why he was sent to the keyboard */ dictate: string | null; setDictate: (why: string | null) => void;
  makeSound: () => Sound; /** the microphone check hears the voice's events while it runs */ borrowVoice: (f: Talk['voice'] | null) => void;
  /** v6.9 s4 (Gate B2): First Light has the screen and she says her line: it stands in the place of Now's own. */ welcome: FilmView['line'];
  /** Plays First Light again. Only inside a tap: iOS gives it its sound there and nowhere else. */ replay: () => void;
  /** Deletes this phone's key and everything of the app here. */ unpair: () => Promise<void>;
}
export const PocketContext = createContext<Pocket | null>(null);
export const usePocket = (): Pocket => { const p = useContext(PocketContext); if (!p) throw new Error('outside TIA'); return p; };

/* ── her line at the top, and the pill ── */
export const part = (now = new Date()): string => (now.getHours() < 5 ? 'Evening' : now.getHours() < 12 ? 'Morning' : now.getHours() < 18 ? 'Afternoon' : 'Evening');
export interface LineWords { pill: string; tone: 'ok' | 'wait' | 'shut'; why: string | null; removed?: boolean }
/** What the pill says of the line, and why there is none. */
export function lineWords(v: Pick<PocketView, 'line' | 'door' | 'brains' | 'home'>): LineWords {
  const why = v.line.why;
  if (v.line.state === 'ready') return { pill: `Home${v.brains ? ` · ${shortBrain(v.brains.chosen.name)}` : ''}`, tone: 'ok', why: null };
  if (why === 'revoked' || why === 'auth') return { pill: 'Not paired', tone: 'shut', why: 'Your Mac does not know this phone any more: it was removed there. Unpair here, then pair again.', removed: true };
  if (v.door === 'zero-egress' || why === 'zero-egress') return { pill: 'Blocked: Zero-egress', tone: 'shut', why: 'Zero-egress is on at your Mac, so nothing leaves it, this phone included. It can only be turned off at your Mac.' };
  if (v.door === 'off' || why === 'off') return { pill: 'Remote access is off', tone: 'shut', why: 'Remote access is turned off at your Mac. Turn it on there, in TIA › Settings › System & Remote.' };
  if (v.door === 'identity') return { pill: 'Not your tailnet', tone: 'shut', why: 'Your Mac did not see your Tailscale login. Open Tailscale on this phone and check who is signed in.' };
  if (why === 'replaced') return { pill: 'Open elsewhere', tone: 'wait', why: 'TIA is open in another page of this phone, and that one has the line.' };
  if (v.door === 'unreachable') return { pill: 'Reconnecting…', tone: 'wait', why: 'Your Mac does not answer. Is it awake, with LocAI running? Is Tailscale on, on this phone?' };
  return { pill: v.line.state === 'connecting' || v.line.state === 'off' ? 'Connecting…' : 'Reconnecting…', tone: 'wait', why: v.home ? 'The line to your Mac broke. It comes back by itself.' : null };
}
/** What First Light waits for: the line, or the door's own word that it stays shut. */
export const homeLine = (v: Pick<PocketView, 'line' | 'door' | 'brains' | 'home'>): HomeLine => (v.line.state === 'ready' ? 'ready' : lineWords(v).tone === 'shut' ? 'shut' : v.door === 'unreachable' ? 'away' : 'waiting');
export const shortBrain = (name: string): string => ({ 'Apple + Private Cloud': 'Private Cloud', 'Apple + Paid Cloud': 'Paid Cloud', 'Apple on-device': 'Apple' }[name] ?? name.replace(/ \+ Apple$/, '').replace(/^(Claude|GPT|Gemini|Grok|Qwen|Gemma)( .*)?$/, (all, a: string) => (all.length > 18 ? a : all)));
