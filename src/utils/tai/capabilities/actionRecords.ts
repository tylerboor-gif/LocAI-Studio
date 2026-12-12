// ── capabilities/actionRecords.ts (v6.8.6.6 Gate 2a, audit A03) — what TIA was approved to do, and what happened ──────
//
// The intent is written BEFORE a consequential action runs (create, send, delete, unknown: calendar, reminders, sends,
// Shortcuts runs), durably, in this browser's storage:
//   · what was approved (capability and title), the exact parameters (a digest plus the ledger's brief form), who or what
//     approved it and when, and when the attempt started.
//   · then the outcome: `completed`, `failed`, or `uncertain` (a timeout or anything else whose effect cannot be confirmed).
// Rules:
//   · No durable intent, no action: if the intent cannot be written, the action does not run.
//   · An attempt with no outcome written is UNCERTAIN wherever it is read (a crash, a lost tab, a failed outcome write).
//     The record is never rewritten after the fact; the reader's interpretation (`actionState`) makes it uncertain.
//   · Uncertain is never retried blindly: the same action id reads the existing record instead of executing again.
//   · Stable action ids: every approved action has one before it runs. A retry, a second tab or a restart that presents
//     the same id never executes twice; it gets the existing record back.
//   · A failed outcome write is loud: the dispatcher says so on the reply, and `actionRecordIssues` shows it.
// Recovery reads these records truthfully: nothing shows as done that was not confirmed.

import { sayDate } from '../dateWords';

const KEY = 'locai:tai:action-records:v1';
const MAX = 500;
/** One id per page load: an attempt from another page without an outcome is not still running. */
const PAGE = `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export type ActionOutcome = 'completed' | 'failed' | 'uncertain';
/** How a record reads now. `in-progress` only for an attempt this page is still running. */
export type ActionReading = ActionOutcome | 'in-progress';
export interface ActionRecord {
  actionId: string; activityId: string; capabilityId: string; title: string;
  /** SHA-like digest of the exact parameters, and their bounded brief form (no message bodies). */
  paramsDigest: string; params: string;
  approval: { by: string; at: number; policy: string } | null;
  attemptedAt: number; pageId: string; turnId: string | null;
  outcome: ActionOutcome | null; outcomeAt: number | null; detail: string | null;
  /** v6.8.8.8 s5 (Z2): withdrawn (when, and why): what it did was undone by LocAI (a replay's keep it withdrew). The record
   *  stays, marked, and is never offered to a model as something that stands. */
  withdrawnAt?: number | null; withdrawn?: string | null;
}
export class ActionIntentError extends Error { constructor(message: string) { super(message); this.name = 'ActionIntentError'; } }
export class DuplicateActionError extends Error { constructor(public readonly existing: ActionRecord) { super(`Action ${existing.actionId} already exists.`); this.name = 'DuplicateActionError'; } }

let revision = 0;
const listeners = new Set<() => void>();
const issues: Array<{ at: number; actionId: string; title: string; problem: string }> = [];
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* never breaks a record */ } } };
export const subscribeActionRecords = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const actionRecordsRevision = () => revision;
/** Outcome writes that failed this session (shown to the owner; never silent). */
export const actionRecordIssues = (): readonly { at: number; actionId: string; title: string; problem: string }[] => issues;

function read(): ActionRecord[] {
  const raw = globalThis.localStorage?.getItem(KEY);
  if (!raw) return [];
  const v = JSON.parse(raw);
  return Array.isArray(v) ? v.filter((r): r is ActionRecord => !!r && typeof r === 'object' && typeof r.actionId === 'string') : [];
}
function readSafe(): ActionRecord[] { try { return read(); } catch { return []; } }
/** Durable write or throw: there is no in-memory fallback for intents. */
function write(list: ActionRecord[]): void {
  if (!globalThis.localStorage) throw new Error('browser storage is unavailable');
  // Keep every unfinished record; drop the oldest finished ones beyond the bound.
  let bounded = list;
  if (list.length > MAX) { const open = list.filter(r => !r.outcome), done = list.filter(r => r.outcome); bounded = [...open, ...done.slice(-(MAX - open.length))]; }
  globalThis.localStorage.setItem(KEY, JSON.stringify(bounded));
  changed();
}

/** Stable digest of the exact parameters (key order independent). */
export function paramsDigest(args: Record<string, unknown>): string {
  const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map(k => [k, canon((v as Record<string, unknown>)[k])])) : v;
  const text = JSON.stringify(canon(args));
  let a = 2166136261, b = 5381;
  for (let i = 0; i < text.length; i++) { const ch = text.charCodeAt(i); a = Math.imul(a ^ ch, 16777619); b = (Math.imul(b, 33) + ch) | 0; }
  return `p-${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}-${text.length.toString(36)}`;
}

/** How a record reads: an attempt with no outcome is uncertain, unless this very page is still running it. */
export function actionState(r: ActionRecord, runningHere: (actionId: string) => boolean = id => running.has(id)): ActionReading {
  if (r.outcome) return r.outcome;
  return r.pageId === PAGE && runningHere(r.actionId) ? 'in-progress' : 'uncertain';
}
const running = new Set<string>();

export const findAction = (actionId: string): ActionRecord | null => readSafe().find(r => r.actionId === actionId) ?? null;
export const actionRecords = (): readonly ActionRecord[] => readSafe();

/**
 * Before execution. Throws DuplicateActionError when the id already has a record (any outcome, or none), and
 * ActionIntentError when the intent cannot be written durably. Never executes anything.
 */
export function beginAction(r: Omit<ActionRecord, 'pageId' | 'outcome' | 'outcomeAt' | 'detail'>): ActionRecord {
  let list: ActionRecord[];
  try { list = read(); } catch (e) { throw new ActionIntentError(`TIA's action records could not be read (${String((e as Error)?.message ?? e).slice(0, 80)}).`); }
  const existing = list.find(x => x.actionId === r.actionId);
  if (existing) throw new DuplicateActionError(existing);
  const rec: ActionRecord = { ...r, pageId: PAGE, outcome: null, outcomeAt: null, detail: null };
  try { write([...list, rec]); } catch (e) { throw new ActionIntentError(`TIA's action record could not be saved (${String((e as Error)?.message ?? e).slice(0, 80)}).`); }
  // Read back: another tab may have claimed the same id between our read and write (storage is per origin).
  const back = readSafe().filter(x => x.actionId === r.actionId);
  if (back.length !== 1 || back[0].activityId !== rec.activityId) {
    const other = back.find(x => x.activityId !== rec.activityId);
    try { write(readSafe().filter(x => !(x.actionId === r.actionId && x.activityId === rec.activityId))); } catch { /* leave it; it reads as uncertain, never as done */ }
    if (other) throw new DuplicateActionError(other);
    throw new ActionIntentError("TIA's action record could not be confirmed after saving.");
  }
  running.add(r.actionId);
  return rec;
}

/* v6.8.8.8 s5 (Z2). Cause (12-11: "I remember what you asked me to keep on Wednesday, December 9, and Thursday, December
   10 … but I don't know the facts"): a keep runs as `memory.remember` and leaves this record; a replay withdrew the
   memory it kept, and the record stayed, dated, and the memory pack offered it to the model (memory/withMemory.ts
   recordedActionLines). A record whose effect LocAI itself undid is now marked withdrawn, never deleted (the audit stays),
   and the pack leaves it out. */
/** Mark the finished records that match as withdrawn; returns how many were. A record still open is never marked. */
export function withdrawActions(match: (r: ActionRecord) => boolean, why: string, at: number = Date.now()): number {
  try {
    const list = read();
    let n = 0;
    const next = list.map(r => { if (r.withdrawnAt || !r.outcome || !match(r)) return r; n++; return { ...r, withdrawnAt: at, withdrawn: why.slice(0, 200) }; });
    if (n) write(next);
    return n;
  } catch { return 0; }
}

/** After execution. Returns false (and records an issue) when the outcome could not be written: the attempt then reads
 *  as uncertain, which is the truth as far as LocAI can prove it. */
export function finishAction(actionId: string, outcome: ActionOutcome, detail: string | null): boolean {
  running.delete(actionId);
  try {
    const list = read();
    const i = list.findIndex(x => x.actionId === actionId);
    if (i < 0) throw new Error('its intent record is missing');
    if (list[i].outcome) return true;   // never rewritten after the fact
    list[i] = { ...list[i], outcome, outcomeAt: Date.now(), detail: detail ? detail.slice(0, 300) : null };
    write(list);
    return true;
  } catch (e) {
    const title = readSafe().find(x => x.actionId === actionId)?.title ?? actionId;
    issues.unshift({ at: Date.now(), actionId, title, problem: `The outcome (${outcome}) could not be recorded: ${String((e as Error)?.message ?? e).slice(0, 120)}` });
    issues.length = Math.min(issues.length, 20);
    changed();
    return false;
  }
}

/** Is this error a timeout (the action may or may not have happened)? */
export function isUncertainError(e: unknown): boolean {
  const err = e as { name?: string; code?: string; message?: string } | null;
  return !!err && (err.name === 'TimeoutError' || err.code === 'timeout' || err.code === 'deadline' || /\b(?:timed? ?out|deadline (?:exceeded|passed)|no reply in time)\b/i.test(String(err.message ?? '')));
}

/** The sentence TIA says for a record that already exists (a retry, another tab, after a restart). */
export function existingActionSentence(r: ActionRecord): string {
  const s = actionState(r);
  if (s === 'completed') return `${r.title} was already done (${sayDate(r.outcomeAt ?? r.attemptedAt, { time: true })}). I didn't do it again.`;
  if (s === 'failed') return `${r.title} already ran once and failed${r.detail ? `: ${r.detail}` : '.'} Ask me again if you want a new attempt.`;
  if (s === 'in-progress') return `${r.title} is already running. I didn't start it twice.`;
  return `I can't confirm whether ${r.title} happened${r.detail ? ` (${r.detail})` : ''}, so I didn't try again. Check it first, then tell me what to do.`;
}

/** Tests only. */
export function resetActionRecordsForTests(): void { running.clear(); issues.length = 0; try { globalThis.localStorage?.removeItem(KEY); } catch { /* none */ } changed(); }
/** Tests: forget which attempts this page is running (as a reload would). */
export function simulateReloadForTests(): void { running.clear(); try { const list = read().map(r => ({ ...r, pageId: r.outcome ? r.pageId : `${r.pageId}-before` })); globalThis.localStorage?.setItem(KEY, JSON.stringify(list)); } catch { /* none */ } changed(); }
