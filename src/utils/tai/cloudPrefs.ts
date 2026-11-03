/** v6.8.6 Gate B — the owner's settings for TAI's two Shortcuts cloud lanes, kept locally. Choices only, never content.
 *  Apple Cloud: on by default, auto-escalation on by default. MacGPT: "Share memory and what TAI has seen with MacGPT"
 *  OFF by default (MacGPT is a third party: OpenAI via Apple's ChatGPT integration). Read at each turn, so a change applies
 *  from the owner's next turn.
 *
 *  v6.8.6.3 Gate A (audit A04) — fail closed:
 *   - never saved      → the defaults above (the owner has made no choice yet);
 *   - saved and valid  → exactly the owner's saved choices;
 *   - unreadable or corrupt (storage throws, not JSON, not an object, a field of the wrong type) → NO cloud lane runs
 *     (`unreadable` says why) until the owner saves a choice again. A plain banner says so.
 *  Zero-egress (`zeroEgress`, off by default): one switch that guarantees no cloud lane runs and nothing TAI does leaves
 *  this Mac (the dispatcher refuses every capability whose residency is not this Mac). */
export interface CloudPrefs { appleCloud: boolean; autoEscalate: boolean; macgptShare: boolean; zeroEgress: boolean }
export interface CloudPrefsRead extends CloudPrefs {
  /** Set when the stored settings could not be read; every cloud lane is then off until the owner saves a choice. */
  unreadable?: string;
}
export const CLOUD_PREF_DEFAULTS: Readonly<CloudPrefs> = Object.freeze({ appleCloud: true, autoEscalate: true, macgptShare: false, zeroEgress: false });
const FAIL_CLOSED: Readonly<CloudPrefs> = Object.freeze({ appleCloud: false, autoEscalate: false, macgptShare: false, zeroEgress: false });

const KEY = 'locai:tai:cloud-lanes:v1';
const FIELDS: readonly (keyof CloudPrefs)[] = ['appleCloud', 'autoEscalate', 'macgptShare', 'zeroEgress'];
const listeners = new Set<() => void>();
let revision = 0;

/* ── TEMPORARY v6.8.6.3 Gate S round 2 (CORR-06): isolated settings for the smoke runner. Round 1's A2.3 damaged the
   owner's real stored settings during a live turn; now the runner substitutes an in-memory record (`raw`, read exactly as
   the stored one would be, so a damaged record still fails closed through the same parser) and/or explicit values
   (`prefs`) for one check. Nothing is written to the owner's storage while isolated; clearing it restores the stored
   record untouched. Removed with the smoke panel at Gate H. ── */
let isolation: { raw?: string | null; prefs?: Partial<CloudPrefs> } | null = null;
export function setCloudPrefsIsolation(o: { raw?: string | null; prefs?: Partial<CloudPrefs> } | null): void {
  isolation = o ? { ...o } : null;
  revision++;
  for (const f of listeners) f();
}
export const cloudPrefsIsolated = () => isolation != null;

export function loadCloudPrefs(): CloudPrefsRead {
  const read = readStored();
  return isolation?.prefs ? { ...read, ...isolation.prefs } : read;
}
function readStored(): CloudPrefsRead {
  let raw: string | null;
  try { raw = isolation && 'raw' in isolation ? isolation.raw ?? null : globalThis.localStorage ? globalThis.localStorage.getItem(KEY) : null; }
  catch (e) { return { ...FAIL_CLOSED, unreadable: `LocAI could not read TAI’s cloud settings (${String((e as Error)?.message ?? e).slice(0, 80)}).` }; }
  if (raw == null) return { ...CLOUD_PREF_DEFAULTS };
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return { ...FAIL_CLOSED, unreadable: 'TAI’s saved cloud settings are damaged (not readable as settings).' }; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...FAIL_CLOSED, unreadable: 'TAI’s saved cloud settings are damaged (not a settings record).' };
  const o = v as Record<string, unknown>;
  const wrong = FIELDS.filter(k => k in o && typeof o[k] !== 'boolean');
  if (wrong.length) return { ...FAIL_CLOSED, unreadable: `TAI’s saved cloud settings are damaged (${wrong.join(', ')}).` };
  const pick = (k: keyof CloudPrefs) => (typeof o[k] === 'boolean' ? o[k] as boolean : CLOUD_PREF_DEFAULTS[k]);
  return { appleCloud: pick('appleCloud'), autoEscalate: pick('autoEscalate'), macgptShare: pick('macgptShare'), zeroEgress: pick('zeroEgress') };
}

/** Why no cloud lane may run right now, or null. Zero-egress first (the owner's explicit guarantee). */
export function cloudBlockedReason(p: CloudPrefsRead = loadCloudPrefs()): string | null {
  if (p.zeroEgress) return 'Zero-egress is on, so nothing leaves this Mac.';
  if (p.unreadable) return `${p.unreadable} No cloud lane runs until you check them in What TAI can do.`;
  return null;
}

/** Saving is the owner's choice: it also resolves an unreadable state (the saved record becomes the truth). */
export function saveCloudPrefs(change: Partial<CloudPrefs>): CloudPrefs {
  const { unreadable: _u, ...current } = loadCloudPrefs();
  const next: CloudPrefs = { ...current, ...change };
  if (isolation) { isolation = { ...isolation, raw: JSON.stringify(next), prefs: undefined }; }   // never the owner's storage while isolated
  else try { globalThis.localStorage?.setItem(KEY, JSON.stringify(next)); } catch { /* storage refused: the next read reports it */ }
  revision++;
  for (const f of listeners) f();
  return next;
}
export const subscribeCloudPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const cloudPrefsRevision = () => revision;
