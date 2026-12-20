// ── turn/sessionSettings.ts (v6.8.8.8 session 9A, E1) — what was on when a conversation started ──
// Ty, 12-13: he could not say afterwards which settings had been on. Each conversation's export carries the settings at its
// start (sessionEvidence.ts `settings`): each Mac-command kind's pill, "Typing in your apps", "Use my Music library's names",
// the never-touch list's count (and paused seeds), the Deep brain chosen, and the paid brain's card and its switches. Codes,
// booleans and counts only: no app name, no name from his library, no words.
import { ALL_READ_KINDS, commandKindsNow } from '../router/commandRead';
import { musicLibraryOn } from '../mac/musicLibrary';
import { handsSettingsSnapshot } from '../hands/appHands';
import { loadDeepBrainChoice } from '../brains/deepSeat';
import { paidChoice } from '../brains/paidChoice';
import { loadPaidSight } from '../brains/paidSight';
import { qwenToolsOn } from '../brains/localSeat';

/** The settings at a conversation's start, as codes and counts. */
export interface SettingsAtStart {
  /** Each Mac-command kind's pill: read on this Mac, or left to the deep brain. */ macCommands: Record<string, 'this-mac' | 'deep-brain'>;
  /** "Typing in your apps". */ typing: string;
  /** v6.8.8.8 s10 (H4): "Pressing in your apps". */ pressing: string;
  /** "Use my Music library's names". */ musicLibrary: boolean;
  /** "Apps she never touches": how many, and how many of the seeds he paused. */ neverTouch: number; pausedSeeds: number;
  /** The Deep brain chosen (Private cloud, Cloud Pro or Qwen). */ deepBrain: string;
  /** v6.8.8.9 s2 (0.1): the local seat's tools switch ("Qwen uses her tools (trial)"), beside the Deep brain. Named for the
   *  seat, not the model: a private-cloud conversation's export never names Qwen (v6884-a5). */ localTools: boolean;
  /** The "Apple + Paid Cloud" card chosen for this run, and "What the paid brain may see", switch by switch. */ paidChosen: boolean; paidMaySee: Record<string, boolean>;
}
/** What is on now (each part read on its own: one that cannot be read is left out, never guessed). */
export function settingsAtStart(): Partial<SettingsAtStart> {
  const out: Partial<SettingsAtStart> = {};
  const part = (f: () => void) => { try { f(); } catch { /* left out */ } };
  part(() => { const on = commandKindsNow(); out.macCommands = Object.fromEntries(ALL_READ_KINDS.map(k => [k, on.includes(k) ? 'this-mac' as const : 'deep-brain' as const])); });
  part(() => { const h = handsSettingsSnapshot(); out.typing = String(h.typing).slice(0, 12); out.pressing = String(h.pressing).slice(0, 12); out.neverTouch = h.neverTouch; out.pausedSeeds = h.pausedSeeds; });
  part(() => { out.musicLibrary = musicLibraryOn(); });
  part(() => { out.deepBrain = String(loadDeepBrainChoice()).slice(0, 16); });
  part(() => { out.localTools = qwenToolsOn(); });
  part(() => { out.paidChosen = !!paidChoice(); });
  part(() => { const s = loadPaidSight() as Record<string, unknown>; out.paidMaySee = Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v === 'boolean').map(([k, v]) => [k.slice(0, 24), v as boolean])); });
  return out;
}
