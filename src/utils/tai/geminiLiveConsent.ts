/**
 * v6.8.4.1 R3 — ONE tier-aware Gemini Live consent contract, shared by the controller, the adapter and the token minter.
 *
 * Free and Paid ask for different things because they risk different things:
 *  · Both: exact profile/revision/voice, explicit audio egress under the disclosed privacy terms, a duration cap, tools off
 *    (v6.8.8.10 s3: or only the realtime tools his switches allow, by name).
 *  · Paid only: financial authority — an explicit Advisory posture for Unknown/unbounded token billing and a positive
 *    alert target (never a ceiling). Hard Stop cannot admit an unbounded Live bill.
 *  · Free: no dollar authority is requested or implied. Eligible Free model input/output is $0; LocAI cannot verify the
 *    project's entitlement, so the broker still meters the session under a system Free-tier record with Unknown
 *    confidence (never shown as a free invoice), and there is no Free-to-Paid fallback.
 *
 * Before R3 all three call sites demanded the Paid financial fields for Free too, gating a $0-rate session on spend approval.
 */
import type { TaiPaidConsent } from './sessionController';
import { REALTIME_TOOL_NAMES } from '../../../scripts/tai-native/realtime-tools.mjs';   // v6.8.8.10 s3 (Gate B)

export const GEMINI_LIVE_MAX_CAP_MS = 5 * 60_000;

export interface GeminiLiveConsentSubject {
  profileId?: string;
  profileRevision?: number;
  tier?: 'free' | 'paid' | string;
  privacy?: string;
  rateAsOf?: string | null;
}

/** Returns null when the consent exactly authorizes this subject, otherwise a short reason. */
export function geminiLiveConsentProblem(c: TaiPaidConsent | null | undefined, subject: GeminiLiveConsentSubject, voiceId?: string | null): string | null {
  if (!c) return 'No Gemini Live approval was given.';
  if (c.tier !== 'free' && c.tier !== 'paid') return 'Approval names no Gemini Live tier.';
  if (c.profileId !== subject.profileId || c.tier !== subject.tier) return 'Approval is for a different Gemini Live profile.';
  if (subject.profileRevision !== undefined && c.profileRevision !== subject.profileRevision) return 'The profile changed after approval.';
  if (voiceId !== undefined && (c.voiceId ?? null) !== (voiceId ?? null)) return 'The voice changed after approval.';
  if (c.audioEgressConsent !== true) return 'Audio egress to Google was not approved.';
  if (subject.privacy !== undefined && c.acknowledgedPrivacy !== subject.privacy) return 'The privacy terms changed after approval.';
  if (subject.rateAsOf !== undefined && c.pricingAsOf !== (subject.rateAsOf ?? undefined)) return 'Published pricing changed after approval.';
  /* v6.8.8.10 s3 (Gate B): her tools, named from the one list (realtime-tools.mjs), only when his Tools in cloud voice sessions switch (and, for a
     picture, the one picture policy) put them in the consent; the adapter declares no more than these, and the wire refuses any other name. */
  if (c.tools.some(t => !(REALTIME_TOOL_NAMES as readonly string[]).includes(t))) return 'A tool LocAI never offers a realtime voice was named.';
  if (!Number.isFinite(c.capMs) || c.capMs <= 0 || c.capMs > GEMINI_LIVE_MAX_CAP_MS) return 'A duration of 1–5 minutes is required.';
  if (c.tier === 'paid') {
    if (c.allowUnknownExposure !== true || c.budgetMode !== 'advisory') return 'Paid Live token billing is unbounded; approve the Advisory posture. Hard Stop cannot admit it.';
    if (!Number.isFinite(c.budgetUsd) || c.budgetUsd! <= 0) return 'Paid Live needs a positive Advisory alert target (not a ceiling).';
  }
  return null;
}
