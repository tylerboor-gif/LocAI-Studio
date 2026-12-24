// ── controls/taiIntake.ts (v6.8.8.5 session 3, Gate C2) — TIA starts a model's intake the way the card does ──
//
// Cause (GATE_C map, C2(b)): when Ty asked TIA for a Hub job about a new model, she sent only his spoken words as the ask:
// no brief file, no acceptance lines, no repository (so not a job on LocAI's code), no `integrates`. The card's
// "Integrate N with the Hub" sends modelIntake.integrationJob: the ask naming the model, its acceptance lines, and the
// brief file with every confirmed fact and "Every parameter, by group". Now a Hub start whose words name a model LocAI
// detected and has not wired in (analyst/live.detectedModelIn: the Hub's own detected names, no phrase list) is that
// model's intake, built by the same integrationJob and started as the box starts it (LocAI's code, `integrates`, the
// files): one path, whoever asks. A model that is not ready to wire in is not started: she says what is left, in the
// card's own words (modelIntake.readinessMissing), and, when its facts were never gathered, starts gathering them.
import type { BriefJobRequest } from '../../hubBrief';
import { modelNamedIn } from '../../modelNames';

export type IntakeAsk =
  | { kind: 'brief'; brief: BriefJobRequest; label: string }
  | { kind: 'say'; text: string }
  | null;

/** What a Hub start's words mean for a detected model: its intake brief, a sentence (not ready, already wired, not a
 *  Squad model), or null when the words name no detected model. */
export async function intakeFromWords(words: string): Promise<IntakeAsk> {
  const { packetFor, pendingDiscoveries } = await import('../../modelDiscovery');
  const d = modelNamedIn(words, pendingDiscoveries());
  if (!d) return null;
  const intake = await import('../../modelIntake');
  const { requestPacketRun } = await import('../analyst/runs');
  const label = d.facts?.displayName || d.model;
  const m = { provider: d.provider, model: d.model, firstSeenAt: d.firstSeenAt, ...(d.facts ? { facts: d.facts } : {}) };
  if (intake.intakeKind(m) !== 'chat') return { kind: 'say', text: `${label} is not a chat model, so the Hub does not wire it into the Squad. It stays on Hub › Squad › New models.` };
  const stage = intake.intakeStage(m);
  if (stage >= 4) return { kind: 'say', text: `${label} is already wired in.` };
  if (stage < 3) {
    const missing = intake.readinessMissing(m);
    const gathered = !!packetFor(d.provider, d.model) && Object.values(packetFor(d.provider, d.model)!.facts).some(f => f.by === 'tia');
    if (!gathered) void requestPacketRun(d as never).catch(() => undefined);
    const left = missing.length ? `still unknown: ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ` and ${missing.length - 6} more` : ''}` : 'it is not marked ready to wire in';
    return { kind: 'say', text: `${label} isn’t ready to wire in yet: ${left}. ${gathered ? 'Its facts are on its card in Hub › Squad › New models; confirm them there and mark it ready, then ask me again.' : 'I’ve started gathering its facts; they show on its card in Hub › Squad › New models. Confirm them there and mark it ready, then ask me again.'}` };
  }
  return { kind: 'brief', brief: intake.integrationJob({ ...m, label }), label };
}
