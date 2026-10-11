// ── practicalActions.ts (v6.6.5 §25) — THE TRUST LADDER, AS DATA ────────────
//
//   Research → Prepare → Preview exact action → Ask permission → Execute narrow
//   action → Earn broader trust over time
//
// v6.6.5 builds the contract, not the automation. Every action in this file can
// reach `preview-ready` and `permission-required`; NOTHING here executes, and
// there is deliberately no execute function to call. `approve()` records that
// the owner said yes and stops. A later release adds narrow executors behind
// that approval — and will have to pass the same preview, because the preview
// is what the owner actually consented to.
//
// WHAT A PREVIEW MUST ANSWER, before anyone is asked to approve anything:
//   - what exactly will happen, in a sentence a person can check;
//   - which external service it happens at;
//   - the parameters that matter;
//   - what it will cost, if anything;
//   - what data leaves LocAI.
//
// An action missing any of those cannot be presented for permission. That is
// enforced in `readyForPermission`, not left to the caller to remember.

export type PracticalActionState =
  | 'suggested'
  | 'prepared'
  | 'preview-ready'
  | 'permission-required'
  | 'approved'
  | 'executed'
  | 'failed'
  | 'cancelled';

export interface ActionPreview {
  /** "Book one night at the Talbott, 14 June" — checkable by a person. */
  summary: string;
  /** The external service this touches. Named, never "the provider". */
  destination: string;
  /** The parameters that decide what happens. */
  parameters: Array<{ label: string; value: string }>;
  /** What it will cost. Omitted only when genuinely free. */
  expectedCharge?: { amount: number; currency: string; note?: string };
  /** §35 — exactly what leaves LocAI. One line per item, no dumps. */
  egress: string[];
}

export interface PracticalAction {
  id: string;
  conversationId: string;
  kind: string;
  state: PracticalActionState;
  createdAt: number;
  updatedAt: number;
  preview?: ActionPreview;
  /** Why it is where it is: shown to the owner, never a bare code. */
  note?: string;
  approvedAt?: number;
  approvedBy?: 'owner';
}

const id = () => `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

/** A model proposed something. Nothing is committed and nothing is charged. */
export function suggestAction(conversationId: string, kind: string, note?: string): PracticalAction {
  const now = Date.now();
  return { id: id(), conversationId, kind, state: 'suggested', createdAt: now, updatedAt: now, note };
}

/** Details gathered, still no external contact. */
export function prepareAction(action: PracticalAction, note?: string): PracticalAction {
  return { ...action, state: 'prepared', note: note ?? action.note, updatedAt: Date.now() };
}

/** Attach the preview. A complete preview moves it to `preview-ready`. */
export function attachPreview(action: PracticalAction, preview: ActionPreview): PracticalAction {
  const missing = previewGaps(preview);
  return {
    ...action,
    preview,
    state: missing.length ? 'prepared' : 'preview-ready',
    note: missing.length ? `Preview incomplete: ${missing.join('; ')}.` : action.note,
    updatedAt: Date.now(),
  };
}

/** What a preview still lacks. Empty means it can be shown for permission. */
export function previewGaps(preview: ActionPreview | undefined): string[] {
  if (!preview) return ['no preview'];
  const gaps: string[] = [];
  if (!preview.summary?.trim()) gaps.push('it does not say what will happen');
  if (!preview.destination?.trim()) gaps.push('it does not name the service');
  if (!preview.parameters?.length) gaps.push('it lists no parameters');
  if (!preview.egress?.length) gaps.push('it does not say what data leaves LocAI');
  return gaps;
}

/**
 * The gate. An action may be put to the owner only when its preview answers
 * every question above — otherwise they would be approving a description, not
 * an action.
 */
export function readyForPermission(action: PracticalAction): { ok: boolean; reason?: string } {
  const gaps = previewGaps(action.preview);
  if (gaps.length) return { ok: false, reason: `This cannot be approved yet: ${gaps.join('; ')}.` };
  if (action.state === 'executed' || action.state === 'cancelled') {
    return { ok: false, reason: 'This action is already settled.' };
  }
  return { ok: true };
}

export function requestPermission(action: PracticalAction): PracticalAction {
  const gate = readyForPermission(action);
  if (!gate.ok) return { ...action, note: gate.reason, updatedAt: Date.now() };
  return { ...action, state: 'permission-required', updatedAt: Date.now() };
}

/**
 * The owner said yes — to THIS preview. Approval records consent; it does not
 * perform anything, and v6.6.5 ships no executor at all.
 */
export function approve(action: PracticalAction): { ok: boolean; action: PracticalAction; error?: string } {
  if (action.state !== 'permission-required') {
    return { ok: false, action, error: 'Only an action awaiting permission can be approved.' };
  }
  const gate = readyForPermission(action);
  if (!gate.ok) return { ok: false, action, error: gate.reason };
  return {
    ok: true,
    action: { ...action, state: 'approved', approvedAt: Date.now(), approvedBy: 'owner', updatedAt: Date.now() },
  };
}

export function cancel(action: PracticalAction, note = 'Cancelled by the owner.'): PracticalAction {
  return { ...action, state: 'cancelled', note, updatedAt: Date.now() };
}

/**
 * v6.6.5 executes nothing. This exists so the refusal is a fact of the module
 * rather than an absence a future caller could mistake for an oversight.
 */
export function execute(action: PracticalAction): { ok: false; error: string; action: PracticalAction } {
  return {
    ok: false,
    action,
    error: 'LocAI does not perform external actions in v6.6.5. This action is prepared and approved; carrying it out is still yours to do.',
  };
}

/** Actions that must never be automated on the owner's behalf in this release. */
export const HIGH_AUTHORITY_KINDS = ['booking', 'purchase', 'payment', 'send-email', 'send-message', 'delete', 'calendar-write'];
export function isHighAuthority(kind: string): boolean {
  return HIGH_AUTHORITY_KINDS.some(k => kind === k || kind.startsWith(`${k}:`));
}
