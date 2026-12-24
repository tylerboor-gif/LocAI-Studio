// ── capabilities/governorAdvice.ts (v6.8.8.9 session 9, Gate S9) — the Governor's model advice, a tool she may call ──
// [Ty, 12-18: the Governor's model advice returns, behind a switch, off by default, under Brains & Hub.] Session 7 (Q2) took
// it out of the conversation because a word match ("which … model") started it on any turn. It returns as a tool the deep
// brain may call (`model_advice`): the brain decides from what he asked, never a list of his words, and it is offered only
// while his switch (`retrieval.governor-advice`, off until he turns it on) is on. A call runs exactly as the advice ran
// before: the owner's Governor preferences choose the first pass, the evidence preview goes on its card
// (`tai_governor_advice`), the approved preview is frozen, and the answer is advisory: nothing is started, no Hub job, no
// provider call. The tool's place in the deep brain's list (turn/tools.ts) and its run (turn/deepTools.ts) are wired there.
import { dispatchCapability, type ApprovalAnswer } from './dispatch';
import { requestToolApproval } from '../../toolApproval';
import { loadShortcutPrefs } from '../shortcutPrefs';
import { seatedName } from '../localModels';
import type { TaiResponderContext } from '../responder';
import type { EvidenceContext } from '../../governor/evidence';

export const GOVERNOR_ADVICE_ID = 'retrieval.governor-advice';
export const GOVERNOR_ADVICE_CARD = 'tai_governor_advice';
export const GOVERNOR_ADVICE_TOOL_NAME = 'model_advice';
/** His switch: off until he turns it on (declared.ts `defaultOff`, read the way the resolver reads it). */
export const governorAdviceOn = (): boolean => (loadShortcutPrefs().capabilitiesOn ?? []).includes(GOVERNOR_ADVICE_ID) && !(loadShortcutPrefs().capabilitiesOff ?? []).includes(GOVERNOR_ADVICE_ID);

/** The tool, in the OpenAI function format the deep seat takes (turn/tools.ts's shape). */
export const GOVERNOR_ADVICE_TOOL = Object.freeze({
  type: 'function' as const,
  function: Object.freeze({
    name: GOVERNOR_ADVICE_TOOL_NAME,
    description: 'Ask LocAI\'s Governor which AI model or Hub worker would suit a task he describes, when he asks you to choose or compare models for it. LocAI shows him the evidence first and he approves it; the answer is advice only and starts nothing. Not for a general question about AI.',
    parameters: Object.freeze({ type: 'object' as const, properties: Object.freeze({
      task: Object.freeze({ type: 'string' as const, description: 'The task he wants a model for, in one sentence.' }),
      kind: Object.freeze({ type: 'string' as const, description: 'build when the task builds or changes code, otherwise other.' }),
    }), required: Object.freeze(['task']) }),
  }),
});
/** The deep brain's Governor tool: the one tool while his switch is on, none while it is off. */
export const governorAdviceTools = (on: boolean = governorAdviceOn()): ReadonlyArray<typeof GOVERNOR_ADVICE_TOOL> => (on ? [GOVERNOR_ADVICE_TOOL] : []);

export interface GovernorAdviceDeps {
  dispatch?: typeof dispatchCapability;
  ask?: typeof requestToolApproval;
  /** The Governor (src/utils/governor), loaded when a call runs. Tests pass a stand-in. */
  governor?: () => Promise<GovernorParts>;
}
interface GovernorParts {
  loadLab: typeof import('../../governor/store').loadLab; applePromotionOf: typeof import('../../governor/store').applePromotionOf; syncAppleCandidate: typeof import('../../governor/store').syncAppleCandidate;
  previewAudition: typeof import('../../governor/audition').previewAudition; runAudition: typeof import('../../governor/audition').runAudition;
  APPLE: { id: string }; QWEN: { id: string }; firstPassCandidate: typeof import('../../governor/protocol').firstPassCandidate; governorFirstPass: typeof import('../../governor/protocol').governorFirstPass;
  currentAppleBuild: () => Promise<string>;
}
const loadGovernor = async (): Promise<GovernorParts> => {
  const [store, audition, protocol, build] = await Promise.all([import('../../governor/store'), import('../../governor/audition'), import('../../governor/protocol'), import('../appleBuild')]);
  return { loadLab: store.loadLab, applePromotionOf: store.applePromotionOf, syncAppleCandidate: store.syncAppleCandidate, previewAudition: audition.previewAudition, runAudition: audition.runAudition,
    APPLE: protocol.APPLE, QWEN: protocol.QWEN, firstPassCandidate: protocol.firstPassCandidate, governorFirstPass: protocol.governorFirstPass, currentAppleBuild: build.currentAppleBuild };
};

/** What a call came to. `said`: LocAI's own advisory answer, to say as it is; `note`: a line for the brain (nothing ran). */
export type GovernorAdviceOutcome = { ran: true; said: string } | { ran: false; note: string };
export const GOVERNOR_OFF_NOTE = 'The Governor\'s model advice is off in Abilities › Automations & Retention › Advanced. Say so; do not recommend a model.';

/** One `model_advice` call: the Governor's first pass on his task, behind its evidence card. Never throws for a refusal or a
 *  decline; a run that fails rejects with its error, as before. */
export async function runGovernorAdvice(i: { task: string; kind?: string; context: TaiResponderContext; getEvidenceContext: () => EvidenceContext; deps?: GovernorAdviceDeps }): Promise<GovernorAdviceOutcome> {
  const d = i.deps ?? {}, context = i.context, signal = context.signal ?? new AbortController().signal;
  const dispatch = d.dispatch ?? dispatchCapability, askCard = d.ask ?? requestToolApproval;
  if (!governorAdviceOn()) return { ran: false, note: GOVERNOR_OFF_NOTE };
  const task = String(i.task ?? '').trim().slice(0, 500);
  if (!task) return { ran: false, note: 'No task was given to the Governor. Ask him what the model is for.' };
  const g = await (d.governor ?? loadGovernor)();
  const ask = (args: Record<string, unknown>) => askCard({ name: GOVERNOR_ADVICE_CARD, args, provider: 'tai-local', providerLabel: `TIA · ${seatedName()} on this Mac · read only / $0 model charge`, signal });
  const scope = `Test Lab / turn ${context.currentTurnId ?? context.turnIndex}`;
  const build = i.kind === 'build';
  const lab = await g.loadLab(), at = Date.now();
  const labCase = { id: `tai-advice-${crypto.randomUUID()}`, title: task.slice(0, 120), summary: task, source: 'what-if' as const, taskType: build ? 'artifact_build' as const : 'unknown' as const,
    requiresWrite: build, createdAt: at, evidenceAsOf: at, origin: 'test-lab' as const, sourceRefs: [] };
  // v6.8.5 M8: the first pass by the owner's Governor preferences; Apple only after its promotion reaches default first pass.
  const pass = g.governorFirstPass(lab.preferences.policy), stage = g.applePromotionOf(lab).stage, chosen = g.firstPassCandidate(lab.preferences.policy, stage);
  if (chosen === 'rules-only') return { ran: false, note: 'Ty set the Governor to rules only: describe the eligible options from LocAI\'s evidence without recommending one.' };
  if (chosen === 'luna') return { ran: false, note: 'Ty prefers Luna for the first pass. A Luna audition is paid and needs its own approval in Decision Lab; say so and do not recommend a model.' };
  if (chosen === 'gemini-decision') return { ran: false, note: 'Ty prefers Gemini Decision 2 for the first pass. Its audition is paid and needs its own approval in Decision Lab; say so and do not recommend a model.' };
  if (stage !== 'advisory') await g.syncAppleCandidate(await g.currentAppleBuild()).catch(() => false);   // Apple previews name the build that runs them
  const preview = g.previewAudition([labCase], i.getEvidenceContext(), chosen);
  const params = { scope, previewId: preview.id, eligibleModels: preview.results[0]!.snapshot.eligibleModels.map(m => m.id), evidence: preview.results[0]!.projection?.payload };
  const run = await dispatch<string>({ id: GOVERNOR_ADVICE_ID, args: params, requestedBy: 'conductor', turnId: context.currentTurnId, signal, callerAlwaysAsks: true,
    approve: async (_c: unknown, args: Record<string, unknown>): Promise<ApprovalAnswer> => { const a = await ask(args); return { approved: a.approved, args: a.args, by: 'owner (approval card)' }; },
    exec: async (approvedArgs) => {
      // The approved preview is frozen: editable approval data never replaces its authority or its choices.
      if (JSON.stringify(approvedArgs) !== JSON.stringify(params)) throw new Error('Governor preview changed; request a new recommendation.');
      let audition = await g.runAudition(chosen === g.APPLE.id ? { ...preview, role: 'first-pass' } : preview, { signal }); let r = audition.results[0]!;
      if (chosen === g.APPLE.id && (r.status !== 'completed' || r.answers.some(a => a.refused))) {
        // Apple was unsure or could not answer: the owner's "when unsure" preference decides, never a silent switch.
        if (pass.whenUnsure !== 'escalate-qwen') {
          const unsure = r.status !== 'completed' ? (r.error ?? 'it could not answer') : `it abstained on ${r.answers.filter(a => a.refused).map(a => a.questionId).join(', ')}`;
          context.onEvidence?.([`${scope} · Governor ${r.snapshot.id} · Apple first pass unsure · $0 provider charge`], r);
          return { value: `Apple Intelligence (first pass) was not sure: ${unsure}. ${pass.whenUnsure === 'escalate-luna' || pass.whenUnsure === 'escalate-gemini-decision' ? `A ${pass.whenUnsure === 'escalate-luna' ? 'Luna' : 'Gemini Decision 2'} audition is paid and needs its own approval in Decision Lab.` : 'Ask me to try Qwen, or open Decision Lab to audition another candidate.'} Advisory only; nothing was started.` };
        }
        const escalation = g.previewAudition([labCase], i.getEvidenceContext(), g.QWEN.id);
        const ok = await ask({ scope, previewId: escalation.id, eligibleModels: escalation.results[0]!.snapshot.eligibleModels.map(m => m.id), evidence: escalation.results[0]!.projection?.payload });
        if (!ok.approved) return { value: 'Apple was unsure and you declined sending the evidence to Qwen. Nothing was started.' };
        audition = await g.runAudition({ ...escalation, role: 'escalation', shadowOf: audition.id }, { signal }); r = audition.results[0]!;
      }
      if (r.status !== 'completed' || !r.explanation) throw new Error(r.error ?? 'The Governor could not produce a valid recommendation. No dispatch occurred.');
      // Shadow: Apple decides the same case beside Qwen, recorded in Decision Lab, acting on nothing (local, $0).
      if (chosen === g.QWEN.id && (stage === 'shadow' || stage === 'default-first-pass')) {
        try { const shadow = g.previewAudition([labCase], i.getEvidenceContext(), g.APPLE.id); void g.runAudition({ ...shadow, role: 'shadow', shadowOf: audition.id }, {}).catch(() => undefined); } catch { /* a shadow never affects the answer */ }
      }
      context.onEvidence?.([`${scope} · Governor ${r.snapshot.id} · ${r.evidenceRefs?.join(', ')} · $0 provider charge`], r);
      return { value: `${r.explanation}\nAdvisory only. ${r.answers.map(a => `${a.questionId}: ${a.refused ? 'abstained' : a.value}`).join('; ')}. No Hub execution or provider call was started.` };
    } });
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (run.status === 'ran') return { ran: true, said: run.result!.value };
  if (run.status === 'failed') throw run.error;
  if (run.status === 'refused') return { ran: false, note: `${run.reason} Do not recommend a model.` };
  return { ran: false, note: 'Ty declined the Governor evidence preview. Do not invent available models or pricing; ask for clarification or an approved audition.' };
}
