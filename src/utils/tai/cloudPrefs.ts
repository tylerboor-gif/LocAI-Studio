/** v6.8.6 Gate B — the owner's settings for TAI's two Shortcuts cloud lanes, kept locally. Choices only, never content.
 *  Apple Cloud: on by default, auto-escalation on by default. MacGPT: "Share memory and what TAI has seen with MacGPT"
 *  OFF by default (MacGPT is a third party: OpenAI via Apple's ChatGPT integration). Read at each turn, so a change applies
 *  from the owner's next turn. Storage failures degrade to the defaults, never throw. */
export interface CloudPrefs { appleCloud: boolean; autoEscalate: boolean; macgptShare: boolean }
export const CLOUD_PREF_DEFAULTS: Readonly<CloudPrefs> = Object.freeze({ appleCloud: true, autoEscalate: true, macgptShare: false });

const KEY = 'locai:tai:cloud-lanes:v1';
const listeners = new Set<() => void>();
let revision = 0;

export function loadCloudPrefs(): CloudPrefs {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null') as Partial<CloudPrefs> | null;
    if (!v || typeof v !== 'object') return { ...CLOUD_PREF_DEFAULTS };
    const pick = (k: keyof CloudPrefs) => (typeof v[k] === 'boolean' ? v[k] as boolean : CLOUD_PREF_DEFAULTS[k]);
    return { appleCloud: pick('appleCloud'), autoEscalate: pick('autoEscalate'), macgptShare: pick('macgptShare') };
  } catch { return { ...CLOUD_PREF_DEFAULTS }; }
}
export function saveCloudPrefs(change: Partial<CloudPrefs>): CloudPrefs {
  const next = { ...loadCloudPrefs(), ...change };
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: defaults next time */ }
  revision++;
  for (const f of listeners) f();
  return next;
}
export const subscribeCloudPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const cloudPrefsRevision = () => revision;
