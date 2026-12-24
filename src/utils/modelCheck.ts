// ── modelCheck.ts (v6.8.7.5 Gate 10 item 1) — new models, checked everywhere ──────────────────────────────────────────────
//
// Before: OpenAI's model list was read only on entering the GPT space or Compare; Gemini, Kimi, Claude and xAI were read
// at launch (and on a key change); nothing re-checked during a long session unless Ty ran the Model Sweep by hand.
// Now: every provider that has a key is checked shortly after launch and then every MODEL_CHECK_INTERVAL_MS (4 hours),
// whichever space is open. Each check is the provider's own free model-list call, which records what it saw through the
// existing recordRawCatalog path (modelDiscovery.ts). Nothing here decides support or changes a picker.
//
// A provider whose list was already read in the last MODEL_CHECK_FRESH_MS (10 minutes) is skipped, so the launch check
// does not repeat the key-change fetches App already makes at launch. Every successful list read, from any caller,
// marks its provider checked (recordRawCatalog calls noteCatalogChecked), so "last checked" is the real last read.
import type { Provider } from './modelCapabilities';
import { zeroEgressBlocks } from './tai/cloudPrefs';

/** How often every keyed provider's model list is read again while LocAI runs. */
export const MODEL_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
/** A list read this recently is not read again by the scheduled check. */
export const MODEL_CHECK_FRESH_MS = 10 * 60 * 1000;
/** The launch check waits this long so the launch-time key fetches land first and are not repeated. */
export const MODEL_CHECK_LAUNCH_DELAY_MS = 15 * 1000;

/* v6.8.8.5 session 4 (Gate D): `noList` is a check that was answered but found no model list at the address LocAI reads
   (Z.ai's list endpoint is unverified). Cause: recorded as an error it would read as a failure every four hours; it is an
   answer, so it is kept as a successful check with the reason, and the next run comes at the ordinary interval. */
export interface ProviderCheck { at: number; ok: boolean; error?: string; noList?: string }
export interface ModelCheckState { providers: Partial<Record<Provider, ProviderCheck>> }
/** A provider answered, but has no model list at the address LocAI reads. */
export interface ModelCheckNoList { noList: string }
/** One provider's check: resolves to an error message when the list could not be read, `{ noList }` when the provider has
 *  no list to read, nothing when it was read. */
export type ModelCheckJob = () => Promise<string | undefined | void | ModelCheckNoList>;
export type ModelCheckJobs = Partial<Record<Provider, ModelCheckJob>>;

const KEY = 'locai.modelCheck.v1';
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(fn => { try { fn(); } catch { /* a listener never stops the others */ } });

export function modelCheckState(): ModelCheckState {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v && typeof v === 'object' && v.providers && typeof v.providers === 'object' ? v : { providers: {} }; }
  catch { return { providers: {} }; }
}
function save(s: ModelCheckState) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } notify(); }
function mark(provider: Provider, check: ProviderCheck) { const s = modelCheckState(); s.providers[provider] = check; save(s); }

/** A provider's model list was read (called from recordRawCatalog). */
export function noteCatalogChecked(provider: Provider, at = Date.now()): void { mark(provider, { at, ok: true }); }

/** The last time any provider's model list was read successfully, or null if never. */
export function lastModelCheckAt(s: ModelCheckState = modelCheckState()): number | null {
  const ok = Object.values(s.providers).filter((c): c is ProviderCheck => !!c?.ok && !c.noList).map(c => c.at);
  return ok.length ? Math.max(...ok) : null;
}
/** Providers whose most recent check failed, with the reason. */
export function failedModelChecks(s: ModelCheckState = modelCheckState()): Array<{ provider: Provider; error: string; at: number }> {
  return (Object.entries(s.providers) as Array<[Provider, ProviderCheck | undefined]>).filter(([, c]) => c && !c.ok).map(([provider, c]) => ({ provider, error: c!.error ?? 'failed', at: c!.at }));
}
/** v6.8.8.5 session 4 (Gate D): providers whose last check found no model list to read, with what they answered. */
export function unlistedModelChecks(s: ModelCheckState = modelCheckState()): Array<{ provider: Provider; reason: string; at: number }> {
  return (Object.entries(s.providers) as Array<[Provider, ProviderCheck | undefined]>).filter(([, c]) => c?.ok && c.noList).map(([provider, c]) => ({ provider, reason: c!.noList!, at: c!.at }));
}
export function subscribeModelCheck(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

let running = false;
/**
 * Run one check: each provider with a job (App supplies jobs only for providers with a key) that was not read in the last
 * `freshMs`. Jobs run side by side; one failing never stops another. Returns the providers it asked.
 */
export async function runModelCheck(jobs: ModelCheckJobs, opts: { now?: () => number; freshMs?: number } = {}): Promise<Provider[]> {
  if (running || zeroEgressBlocks()) return [];   // v6.8.8.13 s1 (Gate 0.3): not asked, so not a failed check; the last answer stands
  running = true;
  const now = opts.now ?? Date.now, freshMs = opts.freshMs ?? MODEL_CHECK_FRESH_MS;
  try {
    const state = modelCheckState();
    const due = (Object.entries(jobs) as Array<[Provider, ModelCheckJob | undefined]>)
      .filter(([p, job]) => job && !(state.providers[p]?.ok && now() - state.providers[p]!.at < freshMs));
    await Promise.all(due.map(async ([p, job]) => {
      try {
        const error = await job!();
        if (error && typeof error === 'object') mark(p, { at: now(), ok: true, noList: String(error.noList).slice(0, 200) });
        else if (error) mark(p, { at: now(), ok: false, error: String(error).slice(0, 200) });
        else mark(p, { at: now(), ok: true });   // recordRawCatalog usually marked it already; this keeps the time even when the list was empty
      } catch (e) { mark(p, { at: now(), ok: false, error: String((e as Error)?.message ?? e).slice(0, 200) }); }
    }));
    return due.map(([p]) => p);
  } finally { running = false; }
}

/**
 * Check shortly after launch, then every `intervalMs`, whichever space is open. `getJobs` is read at each run, so a key
 * added or removed later is honoured. Returns a stop function.
 */
export function startModelChecks(getJobs: () => ModelCheckJobs, opts: { intervalMs?: number; launchDelayMs?: number; timers?: { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout; setInterval: typeof setInterval; clearInterval: typeof clearInterval } } = {}): () => void {
  // Wrappers, not the bare globals: a browser throws "Illegal invocation" when window.setTimeout is called as a member of another object.
  const t = opts.timers ?? {
    setTimeout: ((fn: () => void, ms?: number) => globalThis.setTimeout(fn, ms)) as typeof setTimeout,
    clearTimeout: ((id?: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(id)) as typeof clearTimeout,
    setInterval: ((fn: () => void, ms?: number) => globalThis.setInterval(fn, ms)) as typeof setInterval,
    clearInterval: ((id?: ReturnType<typeof setInterval>) => globalThis.clearInterval(id)) as typeof clearInterval,
  };
  const run = () => { void runModelCheck(getJobs()); };
  const first = t.setTimeout(run, opts.launchDelayMs ?? MODEL_CHECK_LAUNCH_DELAY_MS);
  const every = t.setInterval(run, opts.intervalMs ?? MODEL_CHECK_INTERVAL_MS);
  return () => { t.clearTimeout(first); t.clearInterval(every); };
}
