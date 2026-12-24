// ── senses/shortcuts.ts (v6.8.6 Gate A) — Apple Shortcuts through LocAI Senses (module "shortcuts") ──
//
// TAI-only. Two kinds of run reach LocAI Senses, and both are decided here, deterministically, at the moment of
// execution (never by a model, never by a hidden control):
//   · lane     the reserved "TAI Cloud" / "TAI ChatGPT" shortcuts behind TIA's Apple Cloud and MacGPT brains;
//   · owner    a shortcut in the owner's "TAI" folder that the owner approved (Run freely, or Ask first with a
//              confirmation the owner just gave for that exact name).
// Hub workers, Roundtable members, build crews and the agent tool loop never import this module
// (tests/live-session/v686-shortcuts-boundary.ts fails if one does).
//
// A run streams a heartbeat every second. No heartbeat for 5 s ends the run as `runner-lost`; passing the deadline
// ends it as `timed-out`; the AbortSignal cancels it in LocAI Senses. One run at a time, at most one waiting.
// A shortcut's text output is the answer: empty output is a failed run. stderr is bounded natively and redacted here.
import { nativeInvoke, NativeCallError, type NativeReceipt } from '../nativeClient';
import { redactText } from '../../redact';
import { cloudBlockedReason } from '../cloudPrefs';
import { shortcutApproval, shortcutIdentity, shortcutRunsFreely, loadShortcutPrefs, shortcutToolCard, type ShortcutApproval } from '../shortcutPrefs';

export const TAI_SHORTCUTS_FOLDER = 'TAI';
/** The reserved shortcut names behind TIA's cloud brains. The owner names their shortcuts exactly this.
 *  v6.8.8.7 s2 (Gate D1): "TAI Cloud Pro", the same shortcut with its Use Model action set to Cloud Pro, answers deep turns
 *  when Apple's private cloud cannot (brains/cloudPro.ts); Apple's fm tool has no Cloud Pro model. */
export const LANE_SHORTCUTS = Object.freeze({ 'apple-cloud': 'TAI Cloud', macgpt: 'TAI ChatGPT', 'cloud-pro': 'TAI Cloud Pro' } as const);
export type ShortcutLane = keyof typeof LANE_SHORTCUTS;
export const isLaneShortcut = (name: string) => (Object.values(LANE_SHORTCUTS) as string[]).includes(name);
/** v6.8.6.1 Gate D — the owner's Notes shortcut: a reserved lane like "TAI Cloud". It copies minutes into Apple Notes,
 *  runs only on the owner's tap, explicit request or auto-send setting, and is never offered among general approvals. */
export const NOTES_SHORTCUT = 'TAI Save to Notes';
/** v6.8.6.2 Gate E — the owner's reserved verifier: returns the body of the newest note whose title contains its input.
 *  Run only by verification (and the smoke panel), never offered among general approvals. */
export const READ_NOTE_SHORTCUT = 'TAI Read Note';
/** Gate S R1 (NOTES-01): the owner-built recipes, shown where a reserved Notes shortcut is missing. LocAI never builds them. */
export const RESERVED_RECIPES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  [NOTES_SHORTCUT]: Object.freeze(['Receive Text from Nowhere → If there’s no input: Stop and Respond.', 'Create Note with Shortcut Input.', 'Stop and Output “Saved”. Turn on Provide Output.']),
  // Gate S R2: LocAI passes the title as a text file (`shortcuts run -i`), so the shortcut turns it into Text first, and it
  // outputs the body as Text (a Note object writes nothing to LocAI's output file).
  [READ_NOTE_SHORTCUT]: Object.freeze(['Receive Text from Nowhere → If there’s no input: Stop and Respond.', 'Get Text from Shortcut Input.', 'Find Notes where Name contains Text (the result of the step above), sorted by Last Modified Date, Latest First, Limit 1.', 'Get Details of Notes: Body.', 'Get Text from Body.', 'Stop and Output Text. Turn on Provide Output.']),
});
export const isReservedShortcut = (name: string) => isLaneShortcut(name) || name === NOTES_SHORTCUT || name === READ_NOTE_SHORTCUT;
/** v6.8.8.7 s4 (H3, H5): his approved shortcuts a reader may name (the deep brain's tool, the on-device command read):
 *  approved, in the TAI folder, switched on, taking no file, not one of LocAI's own lanes. With his choice. */
export function shortcutsForTools(): Array<{ name: string; approval: ShortcutApproval }> {
  return loadShortcutPrefs().shortcuts.filter(s => s.approval && !s.missing && s.enabled !== false && !isReservedShortcut(s.name) && shortcutToolCard(s.name)?.input !== 'file')
    // v6.8.8.7 s5 (F8): "free" only when it truly runs at his word (shortcutRunsFreely); every other approval asks.
    .map(s => ({ name: s.name, approval: (shortcutRunsFreely(s.name) ? 'free' : 'ask') as ShortcutApproval })).slice(0, 40);
}
/** v6.8.8.8 s9A (E4): how many of his TAI shortcuts each filter of shortcutsForTools left out (in its order: no approval, gone
 *  from the folder, switched off, one of LocAI's own reserved ones, takes a file), and how many are offered. Counts only. */
export function shortcutFilterCounts(): { listed: number; noApproval: number; missing: number; off: number; reserved: number; takesFile: number; offered: number } {
  const all = loadShortcutPrefs().shortcuts, out = { listed: all.length, noApproval: 0, missing: 0, off: 0, reserved: 0, takesFile: 0, offered: 0 };
  for (const s of all) {
    if (!s.approval) out.noApproval++; else if (s.missing) out.missing++; else if (s.enabled === false) out.off++;
    else if (isReservedShortcut(s.name)) out.reserved++; else if (shortcutToolCard(s.name)?.input === 'file') out.takesFile++; else out.offered++;
  }
  return out;
}
/** A name that can never exist in the folder: the Gate S failure-handling check runs it to see the typed failure. */
export const SMOKE_MISSING_SHORTCUT = 'LocAI smoke · no such shortcut';
export const SHORTCUT_LIMITS = Object.freeze({ maxInputChars: 24000, defaultDeadlineMs: 120000, maxDeadlineMs: 300000, watchdogMs: 5000, stderrChars: 4096 });

export type ShortcutOutcome = 'ok' | 'non-text' | 'empty' | 'non-utf8' | 'nonzero-exit' | 'timed-out' | 'cancelled' | 'launch-failed' | 'busy' | 'invalid'
  | 'runner-lost' | 'unavailable' | 'not-approved';
export type ShortcutAuthorization = { kind: 'lane'; lane: ShortcutLane } | { kind: 'owner'; confirmation?: string } | { kind: 'smoke-missing' } | { kind: 'notes' } | { kind: 'read-note' };

export interface ShortcutRunResult {
  name: string; outcome: ShortcutOutcome; text: string | null; exitCode: number | null; ms: number; outputBytes: number;
  outputKind: 'text' | 'non-text' | 'empty'; stderr: string; heartbeats: number; killed: boolean; receipt: NativeReceipt | null;
  /** Only on a cancelled or abandoned run: the request may still have completed in the cloud and counted against the daily limit. */
  note?: string;
}
export class ShortcutRunError extends Error {
  constructor(public outcome: ShortcutOutcome, message: string, public result: ShortcutRunResult) { super(message); this.name = 'ShortcutRunError'; }
}

const ABANDONED_NOTE = 'The request may still have completed on Apple’s side and counted against the daily limit.';
const MESSAGES: Partial<Record<ShortcutOutcome, (r: ShortcutRunResult, deadlineMs: number) => string>> = {
  empty: () => 'The shortcut returned nothing, so the run failed.',
  'non-utf8': () => 'The shortcut returned text that is not valid UTF-8.',
  'nonzero-exit': r => `The shortcut failed${r.exitCode != null ? ` (exit ${r.exitCode})` : ''}${r.stderr ? `: ${r.stderr.split('\n')[0].slice(0, 240)}` : '.'}`,
  'timed-out': (_r, d) => `The shortcut took longer than ${Math.round(d / 1000)} s and was stopped.`,
  cancelled: () => 'The shortcut was cancelled.',
  'runner-lost': () => 'LocAI Senses stopped reporting on the shortcut for 5 s, so the run was ended.',
  busy: () => 'Another shortcut is already running.',
  'launch-failed': () => 'The shortcuts command could not start.',
  unavailable: () => 'LocAI Senses is not available.',
  invalid: () => 'That shortcut request is not valid.',
  'not-approved': r => `“${r.name}” is not approved to run. Approve it in TAI’s Shortcuts panel first.`,
};

/* ── confirmations ── one per owner confirmation, two minutes, single use, bound to what the owner reviewed: the name,
   the shortcut's identifier when macOS gave one, and the EXACT input (v6.8.6.6 Gate 4b). A different input, or a shortcut
   that was replaced under the same name, needs a fresh approval. */
const confirmations = new Map<string, { name: string; id: string | null; input: string; expiresAt: number }>();
/** Called only by the deterministic owner-confirmation paths (the chip, or the owner's spoken/typed "yes"). */
export function confirmShortcutRun(name: string, now = Date.now(), input: string | null = null): string {
  const token = `sc-${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  confirmations.set(token, { name, id: shortcutIdentity(name), input: input ?? '', expiresAt: now + 120000 });
  return token;
}

/** Why this run may not happen, or null when it may. Checked at execution; the UI is not the enforcement. */
export function runRefusal(name: string, auth: ShortcutAuthorization, now = Date.now(), input: string | null = null): string | null {
  // v6.8.8.13 s1 (Gate 0.3): a lane's shortcut is a cloud brain, so Zero-egress stops it here, whoever asks. Cause: the minutes'
  // polish asked for Apple Cloud with a check of its own that did not look at Zero-egress.
  if (auth.kind === 'lane') return LANE_SHORTCUTS[auth.lane] === name ? cloudBlockedReason() : 'A cloud lane runs only its own reserved shortcut.';
  if (auth.kind === 'smoke-missing') return name === SMOKE_MISSING_SHORTCUT ? null : 'The smoke check runs only its nonexistent name.';
  if (auth.kind === 'notes') return name === NOTES_SHORTCUT ? null : 'The Notes lane runs only “TAI Save to Notes”.';
  if (auth.kind === 'read-note') return name === READ_NOTE_SHORTCUT ? null : 'The note verifier runs only “TAI Read Note”.';
  if (name === READ_NOTE_SHORTCUT) return '“TAI Read Note” is TAI’s note verifier; it runs only to check a saved note.';
  if (isLaneShortcut(name)) return 'TAI Cloud, TAI Cloud Pro and TAI ChatGPT are TAI’s brains, not tools.';
  if (name === NOTES_SHORTCUT) return '“TAI Save to Notes” is TAI’s minutes lane; it runs from a minutes card, not as a tool.';
  const approval = shortcutApproval(name);
  // v6.8.8.7 s5 (F8): his standing "Run freely" for a shortcut that only looks something up or creates something
  // (shortcutPrefs.ts shortcutRunsFreely): it runs at his word, without a confirmation of this run.
  if (approval === 'free' && auth.kind === 'owner' && !auth.confirmation && shortcutRunsFreely(name)) return null;
  // v6.8.6.6 Gate 4b: macOS gives no fingerprint of a shortcut's definition, so an approved shortcut ("Ask first", an
  // older "Run freely", or one that sends or deletes) still needs the owner's confirmation of this exact run: same
  // shortcut identity, same input.
  if (approval === 'ask' || approval === 'free') {
    const c = auth.confirmation ? confirmations.get(auth.confirmation) : undefined;
    if (!c || c.name !== name || c.expiresAt <= now) return 'This shortcut runs only after you confirm this exact run, and it has not been confirmed.';
    if ((c.input ?? '') !== (input ?? '')) return 'That is not the input you confirmed; nothing ran. Confirm the run again with this input.';
    if (c.id && shortcutIdentity(name) !== c.id) return 'That shortcut changed since you confirmed it (it is a different shortcut under the same name); nothing ran.';
    confirmations.delete(auth.confirmation!); return null;
  }
  return 'not-approved';
}

/* ── the queue: one active run, at most one waiting ── */
let tail: Promise<unknown> = Promise.resolve();
let queued = 0;

const blank = (name: string, outcome: ShortcutOutcome, extra: Partial<ShortcutRunResult> = {}): ShortcutRunResult =>
  ({ name, outcome, text: null, exitCode: null, ms: 0, outputBytes: 0, outputKind: 'empty', stderr: '', heartbeats: 0, killed: false, receipt: null, ...extra });
const fail = (r: ShortcutRunResult, deadlineMs: number, message?: string): never => {
  throw new ShortcutRunError(r.outcome, message ?? MESSAGES[r.outcome]?.(r, deadlineMs) ?? `The shortcut did not complete (${r.outcome}).`, r);
};

export interface RunShortcutOptions { auth: ShortcutAuthorization; signal?: AbortSignal; deadlineMs?: number; onHeartbeat?: (elapsedMs: number) => void; watchdogMs?: number }

/** Run one shortcut. Resolves on text (or reported non-text) output; rejects ShortcutRunError with a typed outcome. */
export async function runShortcut(name: string, inputText: string | null, opts: RunShortcutOptions): Promise<ShortcutRunResult> {
  const deadlineMs = Math.max(1000, Math.min(opts.deadlineMs ?? SHORTCUT_LIMITS.defaultDeadlineMs, SHORTCUT_LIMITS.maxDeadlineMs));
  const refused = runRefusal(name, opts.auth, Date.now(), inputText);
  if (refused) fail(blank(name, 'not-approved'), deadlineMs, refused === 'not-approved' ? undefined : refused);
  if (inputText != null && [...inputText].length > SHORTCUT_LIMITS.maxInputChars) fail(blank(name, 'invalid'), deadlineMs, `The input is ${[...inputText].length} characters; the limit is ${SHORTCUT_LIMITS.maxInputChars}.`);
  if (queued >= 2) fail(blank(name, 'busy'), deadlineMs);
  queued++;
  const prior = tail;
  let release: () => void = () => {};
  tail = new Promise<void>(r => { release = r; });
  try {
    await prior.catch(() => undefined);
    if (opts.signal?.aborted) fail(blank(name, 'cancelled'), deadlineMs);
    return await runNow(name, inputText, deadlineMs, opts);
  } finally { queued--; release(); }
}

async function runNow(name: string, inputText: string | null, deadlineMs: number, opts: RunShortcutOptions): Promise<ShortcutRunResult> {
  const ac = new AbortController();
  let ended: 'runner-lost' | 'timed-out' | null = null;
  const watchdogMs = opts.watchdogMs ?? SHORTCUT_LIMITS.watchdogMs;
  let watchdog = setTimeout(() => { ended = 'runner-lost'; ac.abort(); }, watchdogMs);
  const pet = () => { clearTimeout(watchdog); watchdog = setTimeout(() => { ended = 'runner-lost'; ac.abort(); }, watchdogMs); };
  const hard = setTimeout(() => { ended = 'timed-out'; ac.abort(); }, deadlineMs + 4000);   // LocAI Senses normally reports first
  const onAbort = () => ac.abort();
  opts.signal?.addEventListener('abort', onAbort, { once: true });
  const started = Date.now();
  try {
    const { result, receipt } = await nativeInvoke<Omit<ShortcutRunResult, 'name' | 'receipt'>>('senses', 'shortcuts', 'run',
      { name, ...(inputText != null ? { inputText } : {}), deadlineMs },
      { signal: ac.signal, deadlineMs: deadlineMs + 5000, onChunk: (c) => { const h = c as { type?: string; elapsedMs?: number }; if (h?.type === 'heartbeat') { pet(); opts.onHeartbeat?.(Number(h.elapsedMs) || Date.now() - started); } } });
    const r: ShortcutRunResult = { ...blank(name, result.outcome), ...result, name, stderr: redactText(String(result.stderr ?? '')).slice(0, SHORTCUT_LIMITS.stderrChars + 1), receipt };
    if (r.outcome === 'ok' && r.text != null) return r;
    if (r.outcome === 'non-text') return r;
    if (r.outcome === 'ok') r.outcome = 'empty';
    if (r.outcome === 'cancelled') r.note = ABANDONED_NOTE;
    return fail(r, deadlineMs);
  } catch (e) {
    if (e instanceof ShortcutRunError) throw e;
    const ms = Date.now() - started;
    const err = e as NativeCallError;
    // An abort ends this call; `cancel` makes sure LocAI Senses has stopped the shortcut before the next one is sent.
    if (ended || err?.code === 'cancelled') await cancelShortcut();
    if (ended) return fail(blank(name, ended, { ms, note: ABANDONED_NOTE }), deadlineMs);
    if (err?.code === 'cancelled') return fail(blank(name, 'cancelled', { ms, note: ABANDONED_NOTE, receipt: err.receipt ?? null }), deadlineMs);
    const outcome: ShortcutOutcome = err?.code === 'busy' ? 'busy' : err?.code === 'invalid' ? 'invalid' : err?.code === 'launch-failed' ? 'launch-failed' : err?.code === 'deadline' ? 'timed-out' : 'unavailable';
    return fail(blank(name, outcome, { ms, receipt: err?.receipt ?? null, stderr: redactText(String(err?.message ?? '')).slice(0, 400) }), deadlineMs, outcome === 'unavailable' ? `LocAI Senses could not run the shortcut: ${String(err?.message ?? e).slice(0, 200)}` : undefined);
  } finally {
    clearTimeout(watchdog); clearTimeout(hard);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

export interface ShortcutListing { names: string[]; folderMissing: boolean; ms: number; /** name → macOS identifier (v6.8.6.6 Gate 4b) */ ids?: Record<string, string> }
/** The shortcuts in the owner's "TAI" folder (`all`: every shortcut on this Mac, names only). */
export async function listTaiShortcuts(opts: { all?: boolean; signal?: AbortSignal } = {}): Promise<ShortcutListing> {
  const { result } = await nativeInvoke<ShortcutListing>('senses', 'shortcuts', 'list', { folder: TAI_SHORTCUTS_FOLDER, ...(opts.all ? { all: true } : {}) }, { signal: opts.signal, deadlineMs: 50000 });
  const ids = result.ids && typeof result.ids === 'object' ? Object.fromEntries(Object.entries(result.ids).filter(([k, v]) => typeof k === 'string' && typeof v === 'string' && /^[0-9A-F-]{36}$/.test(v))) : {};
  return { names: (result.names ?? []).filter(n => typeof n === 'string').slice(0, 500), folderMissing: result.folderMissing === true, ms: result.ms ?? 0, ids };
}
/** Stop whatever shortcut LocAI Senses is running (the AbortSignal path is the usual one). */
export async function cancelShortcut(): Promise<boolean> {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 3000);   // never hangs a caller waiting on a lost runner
  try { return (await nativeInvoke<{ cancelled: boolean }>('senses', 'shortcuts', 'cancel', {}, { deadlineMs: 3000, signal: ac.signal })).result.cancelled === true; }
  catch { return false; }
  finally { clearTimeout(t); }
}
/** Open Shortcuts at one shortcut, or for a new one. */
export async function openShortcut(name?: string): Promise<{ opened: boolean; how: string }> {
  return (await nativeInvoke<{ opened: boolean; how: string }>('senses', 'shortcuts', 'open', name ? { name } : {}, { deadlineMs: 20000 })).result;
}
