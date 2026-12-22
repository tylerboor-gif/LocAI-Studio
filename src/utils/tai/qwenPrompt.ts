// ── qwenPrompt.ts (v6.8.7.4 D2) — Qwen's system message, as text (no transport) ───────────────────────────────────────
// The stable layers a TAI turn sends as its one system message (qwenResponder.ts sends them; the warm-up primes them), and
// the check-up comparison of the old and new layouts. Import-light: the owner's probe bundles it in node with plain esbuild
// (persona.ts qwenCheckupInstructions loads it lazily), so nothing here may pull a browser-only or Vite-only module.
import { learnedNow } from './telemetry/client';
import { personaFor, splitCapabilityFacts, PERSONA_PART_LIMIT, PERSONA_PARTS } from './persona';
import { BRAIN_MANIFESTS } from './brains/manifests';
import type { BrainManifest, CapabilityFact } from './contracts';
import { loadTaiBehavior, loadTaiProfile, loadTaiCustomStyle, DEFAULT_TAI_BEHAVIOR } from './behaviorPrefs';
import { currentCapabilitySnapshot } from './capabilities/dispatch';
import { fullCapabilityFacts } from './capabilities/capabilityList';
import type { CapabilitySnapshot } from './capabilities/resolve';
import { legacyQwenSystem, LEGACY_STYLE, LEGACY_DEFAULT_STYLE, LEGACY_PERSONALITY } from './legacyQwenPrompt';
import { getOverride } from '../instructions/store';

export interface QwenPromptInputs { brain?: BrainManifest; behaviorText?: string; capabilityFacts?: readonly CapabilityFact[]; handoverNote?: string; systemPrompt?: string; /** E6: overrides the learned habits (tests, the check-up). */ habits?: string;
  /** v6.8.8.10 s1 (A4): his starred replies as examples of tone, in the slow layer (the caller passes them for the local seat only). */ examples?: readonly string[];
  /** v6.8.8.11 s4 (B2): the Briefing Card's text. */ briefing?: string }
/** The system message's two stable layers exactly as a turn sends them (a fixed `systemPrompt`, e.g. the Governor
 *  contract, is sent as it is: no persona, no note). */
export function qwenSystemLayers(i: QwenPromptInputs): { fixed: string; slow: string; text: string } {
  if (i.systemPrompt !== undefined) return { fixed: i.systemPrompt, slow: '', text: i.systemPrompt };
  // v6.8.8.3 Gate E6: the deep seat's proven working habits (a SLOW layer after Ty's style), as of the last rules read.
  const p = personaFor(i.brain ?? BRAIN_MANIFESTS.qwen, i.behaviorText, splitCapabilityFacts(i.capabilityFacts ?? []).fixed, i.handoverNote, i.habits ?? learnedNow().habits?.deep ?? undefined, i.examples, i.briefing);
  return { fixed: p.fixed, slow: p.slow, text: p.text };
}
/** v6.8.7.4 D2: the exact fixed + slow system prefix a TAI turn sends (what the warm-up primes). */
export const qwenSystemPrefix = (i: QwenPromptInputs): string => qwenSystemLayers(i).text;
/** v6.8.7.4 D2 — the check-up comparison (owner's probe): Qwen's real system text for the owner's current settings, in the
 *  layout before Gate 2 ('old': frozen in legacyQwenPrompt.ts; working line first, untrimmed rules, live capability
 *  sentences, a fixed neutral date line) or after it ('new': the fixed + slow prefix, exactly what the warm-up primes).
 *  Never used by a turn. Same inputs for both: the capability snapshot (default: LocAI's current one) and the mode. */
export function qwenCheckupInstructions(layout: 'old' | 'new', i: { snapshot?: CapabilitySnapshot | null; brain?: BrainManifest } = {}): string {
  const snapshot = i.snapshot !== undefined ? i.snapshot : (() => { try { return currentCapabilitySnapshot(); } catch { return null; } })();
  const brain = i.brain ?? BRAIN_MANIFESTS.qwen;
  if (layout === 'new') return qwenSystemPrefix({ brain, behaviorText: loadTaiBehavior().text, capabilityFacts: snapshot ? fullCapabilityFacts(snapshot) : [] });
  const profile = loadTaiProfile(), custom = profile === 'custom' ? loadTaiCustomStyle() : '';
  const overlay = profile === 'custom' ? (custom === DEFAULT_TAI_BEHAVIOR ? LEGACY_DEFAULT_STYLE : custom) : LEGACY_STYLE[profile];
  const o = getOverride(PERSONA_PARTS.personality);
  return legacyQwenSystem({ snapshot, overlay, personality: o?.text.trim() ? o.text.slice(0, PERSONA_PART_LIMIT) : LEGACY_PERSONALITY, typed: brain.speech === 'none' });
}

