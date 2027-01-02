/** v6.8.6 Gate B — the owner's settings for TAI's two Shortcuts cloud lanes, kept locally. Choices only, never content.
 *  Apple Cloud: on by default, auto-escalation on by default. MacGPT: "Share memory and what TIA has seen with MacGPT"
 *  OFF by default (MacGPT is a third party: OpenAI via Apple's ChatGPT integration). Read at each turn, so a change applies
 *  from the owner's next turn.
 *
 *  v6.8.6.3 Gate A (audit A04) — fail closed:
 *   - never saved      → the defaults above (the owner has made no choice yet);
 *   - saved and valid  → exactly the owner's saved choices;
 *   - unreadable or corrupt (storage throws, not JSON, not an object, a field of the wrong type) → read as Zero-egress ON:
 *     nothing leaves this Mac (`unreadable` says why) until the owner saves a choice again. A plain banner says so.
 *  Zero-egress (`zeroEgress`, off by default): one switch; on, nothing LocAI does leaves this Mac. v6.8.8.13 s1 (Gate 0.3):
 *  the reading is one rule for the page and the launcher (scripts/zero-egress.mjs), and it is kept at the network itself
 *  (egressDoor.ts here, each outbound route in the launcher), under every check made earlier. Cause: a damaged record used
 *  to read as Zero-egress OFF here, so every reader that asked for the switch alone let requests out. */
import { macPrefsAttached, subscribeTaiPrefs, taiPrefGet, taiPrefSet } from './prefsStore';
import { CLOUD_PREFS_KEY, ZERO_EGRESS_ON, readCloudRecord, zeroEgressLine, ZERO_EGRESS_UNREADABLE } from '../../../scripts/zero-egress.mjs';
export interface CloudPrefs { appleCloud: boolean; autoEscalate: boolean; macgptShare: boolean; zeroEgress: boolean;
  /** v6.9 s4 (Gate 0): Apple cloud was turned off with its own switch, not because a model on this Mac was picked (which sets
   *  `appleCloud` off too). While it stands, a phone's pick of a cloud brain is refused; only the Mac clears it. */
  appleCloudOffBySwitch: boolean }
export interface CloudPrefsRead extends CloudPrefs {
  /** Set when the stored settings could not be read; every cloud lane is then off until the owner saves a choice. */
  unreadable?: string;
}
export const CLOUD_PREF_DEFAULTS: Readonly<CloudPrefs> = Object.freeze({ appleCloud: true, autoEscalate: true, macgptShare: false, zeroEgress: false, appleCloudOffBySwitch: false });
const FAIL_CLOSED: Readonly<CloudPrefs> = Object.freeze({ appleCloud: false, autoEscalate: false, macgptShare: false, zeroEgress: true, appleCloudOffBySwitch: true });

const KEY = CLOUD_PREFS_KEY;
const listeners = new Set<() => void>();
let revision = 0;

/* Test-only safety seam: focused cloud-policy tests substitute a damaged or explicit in-memory record. Nothing is written
   to browser storage while isolated; clearing it restores the stored record untouched. */
let isolation: { raw?: string | null; prefs?: Partial<CloudPrefs> } | null = null;
export function setCloudPrefsIsolation(o: { raw?: string | null; prefs?: Partial<CloudPrefs> } | null): void {
  isolation = o ? { ...o } : null;
  revision++;
  for (const f of listeners) f();
}
export const cloudPrefsIsolated = () => isolation != null;

/* v6.9 s4 (Gate 0): a replay he starts for the private cloud uses it although its switch is off (insights/runSeat.ts). The record keeps
   the switch's off all the while, so a phone is still refused, and a window closed in the middle leaves Apple cloud off: only this
   page reads the lane as on, and only until the run ends. */
let lent = false;
export function lendAppleCloud(on: boolean): void { if (lent === on) return; lent = on; revision++; for (const f of [...listeners]) f(); }

export function loadCloudPrefs(): CloudPrefsRead {
  const read = readStored();
  return isolation?.prefs ? { ...read, ...isolation.prefs } : read;
}
function readStored(): CloudPrefsRead {
  let raw: string | null;
  try { raw = isolation && 'raw' in isolation ? isolation.raw ?? null : macPrefsAttached() || globalThis.localStorage ? taiPrefGet(KEY) : null; }
  catch (e) { return { ...FAIL_CLOSED, unreadable: `LocAI could not read TIA’s cloud settings (${String((e as Error)?.message ?? e).slice(0, 80)}).` }; }
  const r = readCloudRecord(raw);
  if (r.state === 'missing') return { ...CLOUD_PREF_DEFAULTS };
  if (r.state === 'damaged') return { ...FAIL_CLOSED, unreadable: `TIA’s saved cloud settings are damaged (${r.why}).` };
  const o = r.value;
  const pick = (k: keyof CloudPrefs) => (typeof o[k] === 'boolean' ? o[k] as boolean : CLOUD_PREF_DEFAULTS[k]);
  const off = pick('appleCloudOffBySwitch');
  return { appleCloud: pick('appleCloud') && (!off || lent), autoEscalate: pick('autoEscalate'), macgptShare: pick('macgptShare'), zeroEgress: pick('zeroEgress'), appleCloudOffBySwitch: off };
}

/** Why nothing may leave this Mac right now, or null. Settings that cannot be read are named as that, not as his choice. */
export function cloudBlockedReason(p: CloudPrefsRead = loadCloudPrefs()): string | null {
  if (p.unreadable) return `${p.unreadable} Nothing leaves this Mac until you check them in Abilities.`;
  if (p.zeroEgress) return ZERO_EGRESS_ON;
  return null;
}
/** The same in one line that says where to change it, for a request stopped outside TIA (egressDoor.ts, inferenceBroker.ts). */
export function zeroEgressBlocks(): string | null {
  const p = loadCloudPrefs();
  return p.unreadable ? zeroEgressLine(ZERO_EGRESS_UNREADABLE) : p.zeroEgress ? zeroEgressLine(ZERO_EGRESS_ON) : null;
}
/** v6.8.8.13 s1: Zero-egress is on because he turned it on: not because the settings are damaged. What follows from his choice
 *  (paidSight.ts turning it off with a source he turns on) never follows from damage. */
export const zeroEgressChosen = (p: CloudPrefsRead = loadCloudPrefs()): boolean => p.zeroEgress && !p.unreadable;

/** Saving is the owner's choice: it also resolves an unreadable state (the saved record becomes the truth). */
export function saveCloudPrefs(change: Partial<CloudPrefs>): CloudPrefs {
  const { unreadable: _u, ...current } = loadCloudPrefs();
  const next: CloudPrefs = { ...current, ...change };
  if (isolation) { isolation = { ...isolation, raw: JSON.stringify(next), prefs: undefined }; }   // never the owner's storage while isolated
  else try { taiPrefSet(KEY, JSON.stringify(next)); } catch { /* storage refused: the next read reports it */ }
  revision++;
  for (const f of listeners) f();
  return next;
}
/** v6.9 s4 (Gate 0): the Apple cloud switch itself, wherever it stands on the Mac. Off is recorded as off by the switch; on clears it. */
export const setAppleCloudSwitch = (on: boolean): CloudPrefs => saveCloudPrefs({ appleCloud: on, appleCloudOffBySwitch: !on });
export const subscribeCloudPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const cloudPrefsRevision = () => revision;
/** Changed in another LocAI window (prefsStore.ts): this one's readers hear of it as of a change made here. */
subscribeTaiPrefs((key, elsewhere) => { if (elsewhere && key === KEY) { revision++; for (const f of [...listeners]) f(); } });
