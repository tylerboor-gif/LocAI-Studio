// ── capabilities/policy.ts (v6.8.6.2 Gate A) — effect-class approval policy, table-driven ────────────────────────────
//
// What an action does to the world decides how it is approved. This file is DATA plus one pure function, so tuning the
// policy after real use is a data change, not a rewrite (§4.2.1). It derives a policy; the dispatcher enforces it at
// execution (hiding a control is not enforcement).
//
//   read     auto when the capability's own consent is in place; otherwise its existing approval card (or refused)
//   configure changes LocAI's own settings only (TAI's mic, voice, switches): free; not recorded in TAI Activity, not
//            verified, no chip (v6.8.6.3 Gate A, §3.3)
//   create   the owner's choice for that capability (free / ask); a capability declares its default
//   send     always-ask, per run, no remembered consent
//   delete   always-ask, per run, no remembered consent
//   spend    refused ("Spending arrives in a later build"), except the Hub inside the owner's two limits (v6.8.7.5
//            Gate 8): the limits are the owner's standing approval for exactly that, and the dispatcher re-checks
//            the cost of each run against them
//   unknown  a legacy shortcut without a tool card: treated as send (asks every time) until the owner completes the card
//
// An owner approval can only make a policy STRICTER than this table, never looser.
import type { ApprovalPolicy, CapabilityEffect, TaiCapability } from '../contracts';
import { sendsOut } from '../../../../scripts/zero-egress.mjs';

export const SPEND_REFUSAL = 'Spending arrives in a later build.';

/** Stricter is larger. 'auto' and 'free' both run without asking; 'auto' is consent-based, 'free' is the owner's choice. */
export const POLICY_RANK: Readonly<Record<ApprovalPolicy, number>> = Object.freeze({ auto: 0, free: 1, ask: 2, 'always-ask': 3, refused: 4 });

export interface EffectRule {
  /** How the base policy is chosen. */
  base: 'consent' | 'owner-choice' | ApprovalPolicy;
  /** Shown with the policy (plain words). */
  note: string;
  /** May a "remember this choice" exist for this effect? Never for send, delete, spend. */
  rememberable: boolean;
}

export const EFFECT_POLICY: Readonly<Record<CapabilityEffect, EffectRule>> = Object.freeze({
  read:   { base: 'consent', note: 'Looks something up. Runs on its own once its consent is in place.', rememberable: true },
  configure: { base: 'free', note: 'Changes LocAI’s own settings only. Runs freely; not recorded in TIA Activity.', rememberable: true },
  create: { base: 'owner-choice', note: 'Creates something. Runs freely or asks first, as you choose.', rememberable: true },
  send:   { base: 'always-ask', note: 'Sends something to someone. Asks every time.', rememberable: false },
  delete: { base: 'always-ask', note: 'Deletes something. Asks every time.', rememberable: false },
  spend:  { base: 'refused', note: SPEND_REFUSAL, rememberable: false },
  // v6.8.7.1 D1: asks once per task and site origin (the launcher's browser-interact approval is bound to both and ends
  // with the task); recorded in TAI Activity; never remembered across tasks. Commit steps never reach it (commitRules.ts).
  interact: { base: 'ask', note: 'Types or presses on one web page for one task. Asks once per task and site; never remembered.', rememberable: false },
});

/** The effect the policy uses: an unknown effect (a shortcut with no tool card) is treated as send. */
export const policyEffect = (effect: CapabilityEffect | 'unknown'): CapabilityEffect => effect === 'unknown' ? 'send' : effect;

export interface PolicyInput {
  effect: CapabilityEffect | 'unknown';
  /** read: is the capability's own consent in place (e.g. calendar armed and granted, folders chosen, lane switched on)? */
  consentInPlace?: boolean;
  /** read: the existing approval card that asks when consent is not standing (e.g. the conductor's tool card). */
  existingCard?: string;
  /** create: the owner's choice, or the capability's declared default. */
  ownerChoice?: 'free' | 'ask' | null;
  /** create: the capability's declared default when the owner has not chosen. */
  defaultChoice?: 'free' | 'ask';
  /** An owner approval that may only tighten the result (e.g. a shortcut set to Ask first, a card kept for parity). */
  ownerStricter?: ApprovalPolicy | null;
  /** Where the owner's choice came from, for the source line. */
  choiceSource?: string;
  /** spend (v6.8.7.5 Gate 8, the Hub only): the owner set both dollar limits for this capability. Absent or false:
   *  refused, as every spend is. */
  ownerSpendLimits?: boolean;
}

export interface DerivedApproval { policy: ApprovalPolicy; source: string }

const stricter = (a: DerivedApproval, b: ApprovalPolicy | null | undefined, why: string): DerivedApproval =>
  b && POLICY_RANK[b] > POLICY_RANK[a.policy] ? { policy: b, source: `${a.source}; tightened by ${why}` } : a;

/** Deterministic derivation (tested): table → base policy → owner tightening only. */
export function deriveApproval(input: PolicyInput): DerivedApproval {
  const effect = policyEffect(input.effect);
  const rule = EFFECT_POLICY[effect];
  let out: DerivedApproval;
  if (rule.base === 'consent') {
    out = input.consentInPlace ? { policy: 'auto', source: 'read · its consent is in place' }
      : input.existingCard ? { policy: 'ask', source: `read · ${input.existingCard}` }
      : { policy: 'refused', source: 'read · its consent is not in place' };
  } else if (rule.base === 'owner-choice') {
    const choice = input.ownerChoice ?? input.defaultChoice ?? 'ask';
    out = { policy: choice, source: `create · ${input.ownerChoice ? (input.choiceSource ?? 'your choice') : 'declared default'}` };
  } else if (effect === 'spend' && input.ownerSpendLimits === true) {
    out = { policy: 'auto', source: 'spend · only inside the per-job and per-day limits you set' };
  } else if (effect === 'spend' && input.ownerSpendLimits === false) {
    out = { policy: 'refused', source: 'spend · set a per-job and a per-day limit in Abilities › Automations & Retention first' };
  } else {
    out = { policy: rule.base, source: input.effect === 'unknown' ? 'unknown effect · treated as send until its tool details are filled in' : `${effect} · ${rule.note}` };
  }
  return stricter(out, input.ownerStricter, input.choiceSource ?? 'your setting');
}

/** Is a run of this effect recorded in TAI's Activity Ledger? Reads stay on the turn receipt; configure changes only
 *  LocAI's own settings and is not recorded (a settings history is a later owner decision). */
export const recordsActivity = (effect: CapabilityEffect | 'unknown'): boolean => { const e = policyEffect(effect); return e !== 'read' && e !== 'configure'; };

/** Does this policy, at execution, need the owner's yes for this run? */
export const policyNeedsAsk = (p: ApprovalPolicy) => p === 'ask' || p === 'always-ask';
export const policyRuns = (p: ApprovalPolicy) => p !== 'refused';

/** v6.8.8.13 s2 (Gate 0.2): does running this ability, with these arguments, send something off this Mac? One answer for
 *  Zero-egress, for an automation he keeps on this Mac, for the launcher's check of that automation and for its builder.
 *  Cause: each asked in its own words, and the automation's looked at where an ability runs only, so a page opened in his
 *  browser (an ability that runs here and sends the address out: `egress`) went ahead. An address is judged by the launcher's
 *  own rule (scripts/zero-egress.mjs), so a page this Mac serves is not "out"; an address not given counts as out. Pure. */
export function leavesMac(c: Pick<TaiCapability, 'residency' | 'method' | 'egress' | 'binding'>, args?: Record<string, unknown>): boolean {
  if (c.residency !== 'this-mac' || c.method === 'cloud-lane') return true;
  const { module, op } = c.binding;
  return module === 'apps' && op === 'openURL' ? sendsOut(module, op, args) : !!c.egress;
}
