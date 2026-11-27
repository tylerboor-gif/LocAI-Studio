// ── capabilities/phase2.ts (v6.8.6.2 Gates E/F) — after the reply: record, verify, remember ─────────────────────────
//
// One pipeline per dispatched action, run by the dispatcher's phase 2 (never before TIA speaks):
//   1. Activity Ledger: every create/send/delete that ran, every refusal of those (spend included), every duplicate stop.
//      Reads stay on the turn receipt only.
//   2. Verification (verify.ts) for actions that ran and declare a verifier; the turn's chip shows Checking… then the
//      outcome. An action without a verifier is recorded as "Unverified · no verifier" with no chip and no extra line
//      (D-14: a line about an unverifiable mic change or memory note would be noise, and the record stays honest).
//   3. One follow-up line, only when a verifiable outcome is not Verified.
//   4. A verified-outcome memory (source `tai-verified`), written ONLY here, only after `verified`, for create/send
//      capabilities the owner has not opted out of (never for read).
// Phase 2 survives the end of the session: it only needs the launcher. An action that happened is always recorded.
// The duplicate guard (dispatcher phase 1) is the Activity Ledger lookup: local, model-free, bounded.
import type { TaiCapability } from '../contracts';
import { onCapabilityPhase2, setDuplicateGuard, setPendingJournal, type Phase2Record } from './dispatch';
import { policyEffect, recordsActivity } from './policy';
import { verifyAfterAct, setVerificationChip, followUpLine, emitFollowUp, setRecordingIssue, clearRecordingIssue, type VerificationResult } from './verify';
import { pendingBegin, pendingEnd, pendingUnrecorded, pendingClear, pendingSummary, recoverPendingActivity, failureCode } from './pendingActivity';
import { putVerifiedMemory, verifiedMemoryOn } from './verifiedMemory';
import { activityAppend, activityEvent, activityDuplicate, activityEntry, activityList, type ActivityEntryInput } from '../activity/client';
import { normalizeText } from './verify';

/** The duplicate key of a run (the declared fields, normalized), or null when the capability has none. */
export function duplicateKeyOf(c: TaiCapability, args: Record<string, unknown>): string | null {
  if (!c.duplicateKey) return null;
  const parts = c.duplicateKey.fields.map(f => { const v = args[f]; return c.duplicateKey!.normalize === 'exact' ? String(v ?? '') : normalizeText(v); });
  if (parts.every(p => !p)) return null;
  let h = 2166136261; const text = parts.join('␟');
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `dk-${(h >>> 0).toString(16).padStart(8, '0')}-${text.length.toString(36)}`;
}

const brief = (args: Record<string, unknown>) => Object.entries(args).filter(([k]) => !['body', 'text', 'notes'].includes(k)).map(([k, v]) => `${k}: ${String(v).replace(/\s+/g, ' ').slice(0, 80)}`).join(' · ').slice(0, 300)
  + (['body', 'text'].some(k => typeof args[k] === 'string') ? `${Object.keys(args).length > 1 ? ' · ' : ''}text: ${String(args.body ?? args.text).length} characters` : '');

export function activityEntryFor(r: Phase2Record, key: string | null): ActivityEntryInput {
  const c = r.capability, eff = c.effect === 'unknown' ? 'unknown' : c.effect;
  const undoArgs = c.undo?.kind === 'capability' && r.result?.evidence?.eventId ? { eventId: String(r.result.evidence.eventId) } : null;
  return {
    id: r.activityId, createdAt: r.at, capabilityId: c.id, title: c.title, method: c.method, effect: eff as ActivityEntryInput['effect'], status: r.status, reason: r.error ?? r.reason,
    why: { turnId: r.request.turnId ?? null, sessionId: r.request.sessionId ?? null, paraphrase: (r.request.why ?? c.title).slice(0, 200), requestedBy: r.request.requestedBy, origin: r.request.origin ?? 'local' },
    where: { app: c.binding.app ?? null, shortcut: c.binding.shortcutName ?? null, module: c.binding.module ?? null },
    approval: r.approval ? { policy: r.approval.policy, by: r.approval.by, at: r.approval.at, what: brief(r.request.args ?? {}) } : null,
    inputs: brief(r.request.args ?? {}),
    verification: { spec: c.verification ? `${c.verification.postcheck.capabilityId} · ${c.verification.postcheck.expect.kind}` : null, channel: c.verification?.channel ?? null },
    duplicateKey: key,
    undo: c.undo ? { kind: c.undo.kind, capabilityId: c.undo.capabilityId ?? null, instructions: c.undo.instructions ?? null, args: undoArgs } : null,
    evidence: r.result?.evidence ? Object.fromEntries(Object.entries(r.result.evidence).filter(([k]) => !['text', 'events'].includes(k))) : null,
    money: null, globalLedgerRefs: [],
  };
}

export interface Phase2Deps {
  /** Does the earlier run's result still exist? (true / false / null = could not tell). */
  stillExists?: (c: TaiCapability, activityId: string) => Promise<boolean | null>;
  /** Gate S R2: remove the verified memories about an event TIA created once that event is deleted (ids removed). */
  forgetEvent?: (eventId: string) => Promise<string[]>;
  append?: typeof activityAppend; event?: typeof activityEvent; duplicate?: typeof activityDuplicate;
  remember?: typeof putVerifiedMemory; sleep?: (ms: number) => Promise<void>;
  /** v6.8.6.3 A03: run the background recovery sweep (production default: yes when no other deps are given). */
  recoverySweep?: boolean;
}

/** The production existence check: an event TIA created (its undo target) is looked up through LocAI Senses' record of
 *  what it created. Other capabilities: unknown (null), so the guard asks as before.
 *  v6.8.6.2 Gate S R3 (CORR-02): LocAI Senses forgets an id once TIA itself deletes that event, so its answer for a
 *  deleted smoke event was "not ours" → unknown, and the guard asked forever. Now: LocAI Senses saying it exists → true;
 *  saying it is gone → false; "not ours" → false only when the Activity Ledger holds a delete of that same event id that
 *  ran and was confirmed (deleted, or already gone); anything else (no id, no answer, timeout) stays null: fail closed. */
export interface ExistenceDeps { entry?: typeof activityEntry; list?: typeof activityList; status?: (ids: string[]) => Promise<{ events: Array<{ eventId: string; ours: boolean; exists?: boolean }> }> }
export async function calendarEventStillExists(c: TaiCapability, activityId: string, deps: ExistenceDeps = {}): Promise<boolean | null> {
  if (c.id !== 'sense.calendar.create') return null;
  const entry = await (deps.entry ?? activityEntry)(activityId).catch(() => null);
  const eventId = entry?.undo?.args?.eventId;
  if (typeof eventId !== 'string' || !eventId) return null;
  const status = deps.status ?? (async (ids: string[]) => (await import('../senses/calendar')).createdEventStatus(ids, { deadlineMs: 2000 }));
  const row = (await status([eventId]).catch(() => null))?.events?.[0];
  if (!row) return null;
  if (row.ours) return row.exists === true;
  const deletes = await (deps.list ?? activityList)({ limit: 500, effect: 'delete' }).catch(() => null);
  const deletedByTai = deletes?.some(e => e.capabilityId === 'sense.calendar.delete-created' && e.status === 'ran' && e.evidence?.eventId === eventId && (e.evidence?.deleted === true || e.evidence?.alreadyGone === true));
  return deletedByTai ? false : null;
}

/** Production: delete the `tai-verified` memories that cite this event id (the delete itself was verified by LocAI Senses). */
export async function forgetVerifiedEventMemories(eventId: string): Promise<string[]> {
  const { memoryList, memoryRemove } = await import('../memory/client');
  const hits = (await memoryList({ limit: 500 })).filter(m => m.source === 'tai-verified' && (m.sourceRefs ?? []).includes(`eventId:${eventId.slice(0, 80)}`));
  const removed: string[] = [];
  for (const m of hits) if (await memoryRemove(m.id).catch(() => false)) removed.push(m.id);
  return removed;
}

/** Gate S R3 (CORR-03): verified memories written by earlier builds about events that are now confirmed gone (a TAI
 *  delete that ran, or LocAI Senses reporting TIA's event no longer exists) are removed; unknown ones are kept (and are
 *  never recalled on calendar turns). Owner memories and every other memory are untouched. */
export async function reconcileCalendarMemories(deps: ExistenceDeps & { memories?: () => Promise<Array<{ id: string; source: string; sourceRefs?: string[] }>>; remove?: (id: string) => Promise<boolean> } = {}): Promise<{ checked: number; removed: string[] }> {
  const { memoryList, memoryRemove } = await import('../memory/client');
  const all = await (deps.memories ?? (() => memoryList({ limit: 500 })))().catch(() => []);
  const cal = all.filter(m => m.source === 'tai-verified' && (m.sourceRefs ?? []).some(r => r.startsWith('eventId:')));
  if (!cal.length) return { checked: 0, removed: [] };
  const deletes = await (deps.list ?? activityList)({ limit: 500, effect: 'delete' }).catch(() => [] as Awaited<ReturnType<typeof activityList>>);
  const status = deps.status ?? (async (ids: string[]) => (await import('../senses/calendar')).createdEventStatus(ids, { deadlineMs: 4000 }));
  const ids = [...new Set(cal.map(m => m.sourceRefs!.find(r => r.startsWith('eventId:'))!.slice(8)))];
  const rows = await status(ids).then(r => r.events, () => [] as Array<{ eventId: string; ours: boolean; exists?: boolean }>);
  const gone = (id: string) => rows.some(r => r.eventId === id && r.ours && r.exists === false)
    || deletes.some(e => e.capabilityId === 'sense.calendar.delete-created' && e.status === 'ran' && e.evidence?.eventId === id && (e.evidence?.deleted === true || e.evidence?.alreadyGone === true));
  const removed: string[] = [];
  for (const m of cal) if (gone(m.sourceRefs!.find(r => r.startsWith('eventId:'))!.slice(8)) && await (deps.remove ?? memoryRemove)(m.id).catch(() => false)) removed.push(m.id);
  return { checked: cal.length, removed };
}

let installed: (() => void) | null = null;
/** Install the phase-2 pipeline and the duplicate guard (the TAI host does this once; tests pass fixtures). */
export function installCapabilityPhase2(deps: Phase2Deps = {}): () => void {
  installed?.();
  const check = 'stillExists' in deps ? deps.stillExists : calendarEventStillExists;
  const append = deps.append ?? activityAppend, event = deps.event ?? activityEvent, duplicate = deps.duplicate ?? activityDuplicate, remember = deps.remember ?? putVerifiedMemory;
  setDuplicateGuard(async (c, args) => {
    const key = duplicateKeyOf(c, args);
    if (!key || !c.duplicateKey) return null;
    const m = await Promise.race([duplicate(c.id, key, c.duplicateKey.windowMs).catch(() => null), new Promise<null>(r => setTimeout(() => r(null), 300))]);   // bounded: never holds TIA's reply
    if (!m) return null;
    // Gate S R1 (CAL-01): history is not existence. For an action with a recorded undo target (an event TIA created), the
    // earlier one is checked; if it is gone (the owner deleted it in Calendar), this is not a duplicate. When the check
    // cannot run, the guard still asks (never silently recreates).
    const stillExists = check ? await Promise.race([check(c, m.id).catch(() => null), new Promise<null>(r => setTimeout(() => r(null), 2000))]) : null;
    if (stillExists === false) return null;
    return { at: m.at, title: `“${String(args.title ?? m.title).slice(0, 80)}”`, stillExists };
  });
  // A03: the dispatcher journals every recordable action before it executes and completes the record when it ends.
  setPendingJournal({
    begin: (r) => pendingBegin(activityEntryFor(r, duplicateKeyOf(r.capability, r.request.args ?? {})), r.request.turnId ?? null),
    complete: (r) => pendingEnd(activityEntryFor(r, duplicateKeyOf(r.capability, r.request.args ?? {})), r.request.turnId ?? null),
  });
  const off = onCapabilityPhase2(async (r) => {
    const c = r.capability, effect = policyEffect(c.effect);
    if (!recordsActivity(c.effect)) return;   // reads: turn receipt only; configure: LocAI's own settings, not recorded
    const key = duplicateKeyOf(c, r.request.args ?? {});
    const entry = activityEntryFor(r, key);
    let recorded = false, lastError = '', lastCode = 'unknown';
    for (let i = 0; i < 3 && !recorded; i++) {
      try { await append(entry); recorded = true; }
      catch (e) {
        // "Already exists" means an earlier attempt landed (its answer was lost): that is recorded.
        if (/already exists/i.test(String((e as Error)?.message ?? e))) { recorded = true; break; }
        lastError = String((e as Error)?.message ?? e); lastCode = failureCode(e);
        if (i < 2) await (deps.sleep ?? (ms => new Promise(res => setTimeout(res, ms))))(500 * (i + 1));
      }
    }
    const turnId = r.request.turnId ?? null;
    if (recorded) pendingClear(r.activityId);
    else {
      // Never silent: kept durably for recovery, a chip on the turn, a banner in TAI Activity.
      pendingUnrecorded(entry, turnId, lastError || 'TIA Activity did not answer.', lastError ? lastCode : 'no-answer');
      if (turnId) setRecordingIssue({ turnId, activityId: r.activityId, title: c.title, reason: `Not in TIA Activity yet: ${(lastError || 'TIA Activity did not answer').slice(0, 160)}. LocAI kept it on this Mac and will add it.` });
    }
    // A failed act is already said in TIA's reply; its chip says Failed (no second line).
    if (r.status === 'failed' && turnId && c.verification) setVerificationChip({ turnId, activityId: r.activityId, capabilityId: c.id, title: c.title, state: 'failed', reason: r.error ?? r.reason, retrying: false, followUp: null });
    // Gate S R2: an event TIA created was deleted (or was already gone): its verified memory no longer describes the
    // calendar, so it is removed, and the delete's Activity entry says so (the create entry stays as the audit trail).
    if (r.status === 'ran' && c.id === 'sense.calendar.delete-created' && (r.result?.evidence?.deleted || r.result?.evidence?.alreadyGone)) {
      const eventId = String(r.request.args?.eventId ?? '');
      const removed = eventId ? await (deps.forgetEvent ?? forgetVerifiedEventMemories)(eventId).catch(() => [] as string[]) : [];
      if (removed.length && recorded) await event(r.activityId, 'note', { text: `Removed ${removed.length} verified memory of this event, because it was deleted.` }).catch(() => undefined);
    }
    if (r.status !== 'ran') return;   // refusals, declines, duplicate stops and failures: recorded; nothing to verify
    const chip = (state: VerificationResult['outcome'] | 'checking', reason: string, retrying = false, followUp: string | null = null) => {
      if (turnId && c.verification) setVerificationChip({ turnId, activityId: r.activityId, capabilityId: c.id, title: c.title, state, reason, retrying, followUp });
    };
    chip('checking', 'Checking…');
    const result = await verifyAfterAct(r, { sleep: deps.sleep, onAttempt: a => { if (a.outcome === 'unverified' && a.reason.includes('checking again')) chip('checking', a.reason, true); } });
    if (recorded) await event(r.activityId, 'verification', { outcome: result.outcome, reason: result.reason, evidenceRefs: result.evidenceRefs, attempt: result.attempts, basis: result.basis === 'none' ? 'deterministic' : result.basis }).catch(() => undefined);
    const line = c.verification ? followUpLine(c, result.outcome) : null;
    chip(result.outcome, result.reason, false, line);
    if (line) emitFollowUp({ turnId, sessionId: r.request.sessionId ?? null, activityId: r.activityId, text: line, outcome: result.outcome });
    if (result.outcome === 'verified' && (effect === 'create' || effect === 'send') && verifiedMemoryOn(c.id) && recorded) {
      const m = await remember(r, result).catch(() => null);
      if (m) await event(r.activityId, 'note', { text: 'Remembered as a verified outcome.', memoryId: m.id }).catch(() => undefined);
    }
  });
  // Once per host start, in the background: earlier builds' memories of events now confirmed gone (CORR-03).
  const production = Object.keys(deps).length === 0;
  const sweep = production ? setTimeout(() => void reconcileCalendarMemories().catch(() => undefined), 5000) : null;
  // A03 recovery: at host start, then every minute while anything is still unrecorded. Records, never re-runs.
  let recovering = false;
  const recover = async () => {
    if (recovering) return; recovering = true;
    try { await recoverPendingActivity(append, rec => clearRecordingIssue(rec.activityId)); } catch { /* retried on the next tick */ } finally { recovering = false; }
  };
  const runSweep = deps.recoverySweep ?? production;
  const firstRecovery = runSweep ? setTimeout(() => void recover(), 3000) : null;
  const recoveryTick = runSweep ? setInterval(() => { if (pendingSummary().unrecorded > 0) void recover(); }, 60000) : null;
  installed = () => { off(); if (sweep) clearTimeout(sweep); if (firstRecovery) clearTimeout(firstRecovery); if (recoveryTick) clearInterval(recoveryTick); setDuplicateGuard(null); setPendingJournal(null); installed = null; };
  return installed;
}
