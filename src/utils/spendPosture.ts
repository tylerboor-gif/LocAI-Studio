/* ── v6.8.2.2 Lane A — ONE SPEND TARGET, ONE EXPLICITLY SELECTED ENFORCEMENT MODE ─────────────────────────────
   Owner direction (2026-10-09): "Spend should still be loud and in the user's face everywhere but … it should not be a
   barrier unless the user explicitly chooses for it to be."

   A spend posture answers exactly one question for an operation (a Roundtable continuation, a Hub job): does its
   dollar target ENFORCE (Hard Stop) or only ALERT (Advisory)? It is a financial control, never an execution-dependency
   graph:
     · Advisory   — every request is still metered, traced and receipted (accounting is always on); the target is a
                    comparison line for warnings, never a dispatch condition. Advisory is NOT Unknown-price approval,
                    grants no paid tool, and confers no file / network / credential / execution / role authority.
     · Hard Stop  — admit a request only when its worst DEFENSIBLE exposure fits the remaining headroom; refuse THAT
                    request before dispatch otherwise. A request whose maximum cannot be proven on the wire is refused
                    before sending rather than sent and then allowed to freeze the scope. LocAI stops NEW dispatches; it
                    never claims a remote invoice cannot exceed the target.

   Migration is never silent: a saved operation without a posture was historically hard and stays `legacy-hard` until the
   owner deliberately changes it. New conversational operations default to Advisory with a visible suggested target. */

export type SpendMode = 'advisory' | 'hard';
export type SpendPostureOrigin = 'new-default' | 'user-selection' | 'legacy-hard' | 'approved-plan';
export interface SpendPosture {
  schema: 1;
  mode: SpendMode;
  /** The one visible target. > 0 to alert (Advisory) or enforce (Hard Stop). */
  targetUsd: number;
  origin: SpendPostureOrigin;
  /** Set when the owner deliberately selected this posture (required for a user-selected Hard Stop). */
  confirmedAt?: number;
}

export const DEFAULT_ROUNDTABLE_TARGET_USD = 1;
export const DEFAULT_HUB_TARGET_USD = 2;

const finiteTarget = (n: unknown, fallback: number): number => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : fallback);

/** New conversational operations: Advisory with a visible suggested target, never a secret hard stop. */
export function newDefaultPosture(targetUsd: number): SpendPosture {
  return { schema: 1, mode: 'advisory', targetUsd: finiteTarget(targetUsd, 0), origin: 'new-default' };
}

/** A deliberate owner choice. Changing posture affects FUTURE dispatch only, never history. */
export function selectedPosture(mode: SpendMode, targetUsd: number, at = Date.now()): SpendPosture {
  return { schema: 1, mode, targetUsd: finiteTarget(targetUsd, 0), origin: 'user-selection', confirmedAt: at };
}

/** Is this persisted value a well-formed posture? Anything else is treated as absent (never as Advisory). */
export function isSpendPosture(value: unknown): value is SpendPosture {
  const v = value as Partial<SpendPosture> | undefined;
  return !!v && v.schema === 1 && (v.mode === 'advisory' || v.mode === 'hard') && typeof v.targetUsd === 'number' && Number.isFinite(v.targetUsd) && v.targetUsd >= 0
    && (v.mode !== 'hard' || v.origin !== 'user-selection' || (typeof v.confirmedAt === 'number' && Number.isFinite(v.confirmedAt)))
    && ['new-default', 'user-selection', 'legacy-hard', 'approved-plan'].includes(String(v.origin));
}

/**
 * Roundtable resolution. A saved table with no posture predates v6.8.2.2, when every `spendCeiling > 0` was a hard
 * broker veto: it resolves to `legacy-hard` at its saved ceiling, exactly as it ran — never silently relaxed.
 * `spendCeiling` is kept in sync as the visible target for older readers.
 */
export function roundtablePosture(rt: { spendCeiling?: number; spendPosture?: unknown } | undefined): SpendPosture {
  if (rt && isSpendPosture(rt.spendPosture)) return rt.spendPosture;
  /* No persisted posture — with or without a saved config object — means the table predates v6.8.2.2 (every v6.8.2.2
     creation site stamps an explicit posture). It ran under a hard $ ceiling, so it stays hard until the owner changes it. */
  return { schema: 1, mode: 'hard', targetUsd: finiteTarget(rt?.spendCeiling, DEFAULT_ROUNDTABLE_TARGET_USD), origin: 'legacy-hard' };
}

/** The ONE canonical decision every surface consults: does this operation's target block dispatch? */
export function postureEnforces(p: SpendPosture | undefined): boolean {
  return !!p && p.mode === 'hard' && p.targetUsd > 0;
}

/** Owner-facing copy (frozen in the v6.8.2.2 contract). */
export function postureCopy(p: SpendPosture): { label: string; summary: string; inherited?: string } {
  const t = `$${p.targetUsd.toFixed(2)}`;
  if (p.mode === 'advisory') return { label: 'Advisory', summary: `Warn me at ${t}; continue authorized work. Charges may exceed the target.` };
  return {
    label: p.origin === 'legacy-hard' ? 'Hard Stop (inherited)' : 'Hard Stop',
    summary: `Prevent new requests that cannot fit the ${t} target under verified provider limits. Active or unknown external charges may still settle later.`,
    ...(p.origin === 'legacy-hard' ? { inherited: 'This table was saved before v6.8.2.2, when every ceiling was a hard stop. It keeps that behavior until you change it; a change applies to future requests only.' } : {}),
  };
}

/** Canonical economics projection (plan §2.2). Unknown is never folded into $0, and headroom is not an account balance. */
export interface SpendSummary {
  knownUsd: number; reportedUsd: number; derivedUsd: number; otherKnownUsd: number; reservedUsd: number; boundedUnresolvedUsd: number; boundedUnresolvedCount: number;
  unknownCount: number; unknownRequests: Array<{ requestId: string; provider: string; model: string; stage: string; basis: string }>;
  targetUsd: number; mode: SpendMode; crossed: boolean;
  /** Hard only: target − known − reserved − bounded unresolved (never negative). Advisory: undefined. */
  hardHeadroomUsd?: number;
}
export function spendSummary(p: SpendPosture, snapshot: { settledKnownUsd: number; activeReservationUsd: number; boundedExposureUsd: number; requests?: Array<{knownUsd:number;confidence?:string}>; exposures: Array<{ amountUsd: number | null; requestId: string; provider: string; model: string; stage: string; basis: string }> } | undefined): SpendSummary {
  const knownUsd = snapshot?.settledKnownUsd ?? 0, reservedUsd = snapshot?.activeReservationUsd ?? 0, boundedUnresolvedUsd = snapshot?.boundedExposureUsd ?? 0;
  const unknown = (snapshot?.exposures ?? []).filter(e => e.amountUsd == null);
  return {
    knownUsd, reportedUsd: (snapshot?.requests ?? []).filter(r=>r.confidence==='actual').reduce((n,r)=>n+r.knownUsd,0), derivedUsd: (snapshot?.requests ?? []).filter(r=>r.confidence==='derived').reduce((n,r)=>n+r.knownUsd,0), otherKnownUsd: Math.max(0,knownUsd-(snapshot?.requests ?? []).filter(r=>['actual','derived'].includes(r.confidence ?? '')).reduce((n,r)=>n+r.knownUsd,0)), reservedUsd, boundedUnresolvedUsd, boundedUnresolvedCount: (snapshot?.exposures ?? []).filter(e=>e.amountUsd!=null && e.amountUsd>0).length, unknownCount: unknown.length,
    unknownRequests: unknown.map(e => ({ requestId: e.requestId, provider: e.provider, model: e.model, stage: e.stage, basis: e.basis })),
    targetUsd: p.targetUsd, mode: p.mode, crossed: p.targetUsd > 0 && knownUsd >= p.targetUsd - 1e-9,
    ...(p.mode === 'hard' ? { hardHeadroomUsd: Math.max(0, p.targetUsd - knownUsd - reservedUsd - boundedUnresolvedUsd) } : {}),
  };
}
