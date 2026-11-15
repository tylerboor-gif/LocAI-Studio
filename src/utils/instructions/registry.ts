// ── instructions/registry.ts (v6.8.5 M2) — every model-facing instruction, visible in settings ──
//
// Owner decision (constitution D18): every instruction a model receives is visible; load-bearing ones are read-only
// with a stated reason. This registry is the catalogue. TAI's persona parts, the owner's style overlay, the
// Governor's instructions and the router's instructions are migrated fully (their defaults are defined once and
// read back through here); every other site that sends model-facing text is inventoried read-only with its source.
//
// Edits are written to the store that actually feeds the model: persona parts → instructions/store, owner style →
// TAI behavior prefs, Governor questions → Decision Lab preferences (with a question-revision bump). A locked entry
// refuses every edit, and its readers ignore stored values anyway.
import { TAI_PERSONA, PERSONA_PARTS, PERSONA_EDITABLE, PERSONA_PART_LIMIT, renderPersona } from '../tai/persona';
import { DEFAULT_TAI_BEHAVIOR, TAI_BEHAVIOR_LIMIT } from '../tai/behaviorContract';
import { loadTaiBehavior, saveTaiBehavior } from '../tai/behaviorPrefs';
import { BRAIN_MANIFESTS, APPLE_COMPACTION_INSTRUCTIONS } from '../tai/brains/manifests';
import { ROUTER_INSTRUCTIONS, ROUTER_VERSION } from '../tai/router/intents';
import { APPLE_GOVERNOR_INSTRUCTIONS, GOVERNOR_QUESTION_INSTRUCTIONS, QWEN_GOVERNOR_INSTRUCTIONS } from '../governor/instructions';
import { getLabState, setGovernorQuestionInstruction } from '../governor/store';
import { getOverride, writeOverride } from './store';

export type InstructionArea = 'tai' | 'governor' | 'router' | 'inventory';
export interface InstructionEntry {
  id: string;
  title: string;
  area: InstructionArea;
  /** The shipped default (for inventory entries, a description of what the site sends). */
  template: string;
  /** What the model receives now. */
  effective: string;
  editable: boolean;
  lockedReason?: string;
  maxChars?: number;
  /** Version of the current text: 0 = shipped default, then +1 per saved edit where the store counts edits. */
  version: number;
  lastEdit: number | null;
  /** Source file(s), repository-relative. */
  source: string;
  /** Who receives it. */
  consumers: string;
}

const LOCK = {
  identity: 'Load-bearing: defines who TAI is for every brain. Changing it would make brains disagree about who is speaking.',
  truthfulness: 'Load-bearing: stops TAI claiming tools, actions or current facts he does not have.',
  conversation: 'Load-bearing: interruption and the "no narrating internal decisions" rule (owner decision D19).',
  boundaries: 'Mandatory LocAI permission, privacy and spending boundaries. Repeated after the owner style so style can never override them.',
  geminiTail: 'Appended by the launcher to whatever persona text arrives, so a Gemini Live session can never start without it.',
  governorContract: 'Load-bearing: the Governor must return this exact JSON shape; LocAI validates it and refuses anything else.',
};

const personaEntry = (key: keyof typeof PERSONA_PARTS, title: string, lockedReason?: string): InstructionEntry => {
  const id = PERSONA_PARTS[key], editable = PERSONA_EDITABLE.has(id), o = editable ? getOverride(id) : null;
  return { id, title, area: 'tai', template: TAI_PERSONA[key], effective: o?.text.trim() ? o.text : TAI_PERSONA[key], editable, ...(editable ? { maxChars: PERSONA_PART_LIMIT } : { lockedReason }),
    version: o?.version ?? 0, lastEdit: o?.editedAt ?? null, source: 'src/utils/tai/persona.ts', consumers: 'Every TAI brain (Qwen, Apple Intelligence, Grok, Gemini, Rehearsal)' };
};

/** Every other site that sends or carries model-facing text. Read-only: listed so nothing reaches a model unseen. */
export const INSTRUCTION_INVENTORY: ReadonlyArray<{ source: string; what: string }> = Object.freeze([
  { source: 'src/App.tsx', what: 'Chat surface: passes the Chat & Code system prompt (editable above, under Core system prompts) to each provider.' },
  { source: 'src/components/ProjectWorkspace.tsx', what: 'Projects: composes the project instruction plus attached-file context per turn (edited in the project).' },
  { source: 'src/components/QuickAsk.tsx', what: 'Quick Ask: "Answer briefly and directly. If you searched, cite. If you did not, do not pretend to."' },
  { source: 'src/components/RoundtableWorkspace.tsx', what: 'Roundtable: seats receive the roundtable prompt or the selected stance, plus roster facts per turn.' },
  { source: 'src/hooks/useStorage.ts', what: 'Saved prompt library: stores your saved system prompts in this browser.' },
  { source: 'src/pages/Account.tsx', what: 'Account: imports saved and system prompt collections (this card lives here).' },
  { source: 'src/pages/Compare.tsx', what: 'Compare: sends the same system prompt to each compared model.' },
  { source: 'src/types.ts', what: 'Built-in prompt presets you can pick (advisor, research assistant, software engineer and others).' },
  { source: 'src/utils/alibaba.ts', what: 'Alibaba transport: message types that carry the system prompt.' },
  { source: 'src/utils/api.ts', what: 'xAI transport: sends your system prompt, or "You are a helpful assistant." when none is set.' },
  { source: 'src/utils/artifactRuntimeHost.ts', what: 'Artifact runtime: system messages for model calls made by interactive artifacts.' },
  { source: 'src/utils/buildCrew.ts', what: 'Hub build crew: instructions for a replacement worker resuming an interrupted task.' },
  { source: 'src/utils/cacheWire.ts', what: 'Prompt caching: measures the system prefix so cache pricing applies correctly.' },
  { source: 'src/utils/collections.ts', what: 'Matches the instruction scan only because of a built-in collection flag (`system: true`); sends nothing to a model.' },
  { source: 'src/utils/compareGemini.ts', what: 'Compare (Gemini): maps the system prompt to Gemini systemInstruction.' },
  { source: 'src/utils/executionBinding.ts', what: 'Hosted execution binding: forwards a role\'s instructions to a provider-hosted run.' },
  { source: 'src/utils/failoverCost.ts', what: 'Failover cost preview: estimates the size of a Hub role brief (its system text) before a retry.' },
  { source: 'src/utils/gemini.ts', what: 'Gemini transport: maps the system prompt to systemInstruction.' },
  { source: 'src/utils/geminiInteractionsEngine.ts', what: 'Gemini Interactions engine: system instruction for agentic sessions.' },
  { source: 'src/utils/geminiTurn.ts', what: 'Gemini turn builder: system instruction per turn.' },
  { source: 'src/utils/hub.ts', what: 'Hub: lead, worker, reviewer and acceptance instructions for jobs (the lead brief is composed from the crew roster).' },
  { source: 'src/utils/openai.ts', what: 'OpenAI transport and built-in prompt presets (Advice, Research and others).' },
  { source: 'src/utils/projectChat.ts', what: 'Project chat: tells the model it is answering inside LocAI Studio, with the project files and instructions.' },
  { source: 'src/utils/projectModel.ts', what: 'Project model calls: the project base system text plus the attached-file manifest.' },
  { source: 'src/utils/providerExecution.ts', what: 'Provider execution: instructions for hosted code/shell execution environments.' },
  { source: 'src/utils/roundtable.ts', what: 'Roundtable defaults, stance texts, and the verdict-chair and producer instructions.' },
  { source: 'src/utils/runtimeDeps.ts', what: 'Artifact runtime model-call interface; carries system messages written elsewhere.' },
  { source: 'src/utils/senders.ts', what: 'Provider senders: attach the system prompt to every provider call.' },
  { source: 'src/utils/stars.ts', what: 'Matches the instruction scan only because of the Favorites collection flag (`system: true`); sends nothing to a model.' },
  { source: 'src/utils/systemPrompts.ts', what: 'Chat, Roundtable and Projects base prompts (editable above).' },
  { source: 'src/utils/workHandoff.ts', what: 'Work handoff: instructions for diagnosing GitHub tickets against prepared repository evidence.' },
  { source: 'src/utils/tai/capabilities/declared.ts', what: 'v6.8.6.2 TAI capabilities: each capability\'s owner-facing title and one-line description; for model-callable read capabilities the description (≤ 200 characters) is also the Apple model\'s tool description. Code-declared; the undo lines are owner-facing only.' },
  { source: 'src/utils/tai/capabilities/appleTools.ts', what: 'v6.8.6.2 Apple-model tools: the tool list (names, descriptions and argument descriptions from capabilities/declared.ts and the owner\'s shortcut tool cards) and the compact result text the model reads (≤ 1,500 characters). Typed refusals come from LocAI\'s dispatcher.' },
  { source: 'src/utils/tai/scribe/minutesBrains.ts', what: 'Scribe minutes delivery: registered, read-only Apple rolling-note instruction and local Qwen system role; optional Apple Cloud receives owner-enabled polish text.' },
  { source: 'src/utils/tai/scribe/minutesPipeline.ts', what: 'Scribe minutes: source-grounded rolling notes, final Qwen minutes and optional owner-enabled Cloud polish instructions; no invented owners or dates.' },
  { source: 'src/utils/tai/qwenResponder.ts', what: 'Qwen transport: sends the rendered TAI persona as the system message (persona entries above).' },
  { source: 'src/utils/governor/protocol.ts', what: 'Governor question set: sends each question\'s instruction (defaults and edits: Governor entries above) to every candidate.' },
  { source: 'src/utils/governor/qwen.ts', what: 'Qwen Governor adapter: sends the locked decision contract (Governor entry above) as Qwen\'s system message.' },
  { source: 'src/utils/governor/luna.ts', what: 'Luna (OpenAI Decisions): sends the Governor question instructions (Governor entries above).' },
  { source: 'src/utils/governor/laya.ts', what: 'Laya (retired): short question keys kept for historical auditions.' },
  { source: 'src/utils/governor/apple.ts', what: 'Apple Governor adapter: sends the locked Apple decision contract (Governor entry above), the question instructions and a runtime schema to Apple\'s on-device model.' },
  { source: 'src/utils/tai/senses/microbench.ts', what: 'Native capabilities compose test: one fixed instruction asking Apple\'s model a typed yes/no question about text Vision read.' },
  { source: 'src/utils/tai/memory/packer.ts', what: 'TAI memory: the header line that introduces recalled memories to each brain.' },
  { source: 'scripts/gemini-live-wire.mjs', what: 'Gemini Live setup: the rendered TAI persona plus the launcher boundary line (entries above).' },
  { source: 'src/utils/tai/hands/taskContext.ts', what: 'Bounded local-only projection of existing Hands task/action records. Owner facts, questions, revisions and uncertainty survive profile changes; task/page contents never confer authority. Derived replies carry the existing source restriction.' },
  { source: 'src/utils/tai/brains/appleBrain.ts', what: 'v6.8.7.1 Gate 4: hands the instructions it already opened the Apple session with (persona and working guidance, entries above) to the context packer for counting only; it writes no instruction of its own.' },
  { source: 'scripts/probe/probes/browse-fresh-answer.mjs', what: 'browse-b probe (owner Mac): one fixed instruction to answer a fixed, non-personal question only from quoted web passages, sent to Apple\'s model and to local Qwen to time their first words. No owner text.' },
  { source: 'src/utils/tai/workingMode.ts', what: 'Local TAI working guidance, independent of communication style. Auto/owner preference affects instructions only; current capabilities and approvals still govern every action.' },
  { source: 'scripts/tai-native/Senses/AppleWorkingProfiles.swift', what: 'Native SDK27 host working profile: changes task guidance without resetting the session or adding tools, permissions or egress. Tool-bearing/permissive sessions retain the existing bridge with prompt guidance.' },
  { source: 'scripts/tai-native/Senses/HandsInterpretation.swift', what: 'Native inspection profile: one selected-window image and bounded AX/OCR projection as untrusted data; no tools, retained conversation or action authority. Local AFM only.' },
  { source: 'scripts/probe/probes/hands-native-contention.mjs', what: 'Owner-approved one capture of the verified local dummy window during owner-started Desk Lab and bounded synthetic embedding. One fixed AFM question; camera pixels are never model input. Posts scalar overlap/pressure metrics and owner grade only.' },
  { source: 'scripts/probe/probes/afm-working-profiles.mjs', what: 'Two fixed local profile-transition turns in one native session. Scores actual working-state answers separately from metadata; no tools, speech, capture or private history.' },
  { source: 'scripts/probe/probes/hands-local-model-eval.mjs', what: 'Owner-run local AFM/Qwen evaluation: identical fixed synthetic task/fee/control/uncertainty cases, no tools, speech, capture, personal data or external route. Counts and timings only.' },
  { source: 'scripts/probe/probes/afm-native-context.mjs', what: 'Owner-run local AFM context probe: fixed arithmetic prompt, no speech or personal content; model reply scored separately from native component accounting. No tools, capture, or external route.' },
  { source: 'scripts/probe/probes/onit-typed-output.mjs', what: 'Owner-Mac onit-0 probe (v6.8.7.4 D0): the check-up\'s own router instruction and five fixed dataset messages, sent to an already-running local Qwen in the old wording and the new, to tell whether one identical answer came from the check-up or the model. Answers are counted and compared in the probe and dropped. Local only.' },
  { source: 'scripts/probe/probes/ready-voice-overlap.mjs', what: 'Owner-Mac ready-a probe (v6.8.6.6 Gate 1a step 3): one fixed neutral instruction and one fixed harmless prompt to an already-running local Qwen, only to keep it generating while Pocket speaks; the reply is read and dropped. Local only.' },
  { source: 'scripts/probe/probes/knowing-responsiveness.mjs', what: 'Owner-Mac responsiveness probe: fixed synthetic Qwen system instruction and neutral benchmark prompts, sent only to the already-running local model while measuring background contention. Replies are discarded; no personal content or provider route.' },
  { source: 'scripts/tai-native/guardrail-diff.mjs', what: 'Owner-Mac guardrail differential (v6.8.5.2): one fixed neutral instruction and fixed harmless prompts sent to Apple (Default and Permissive) and an already-running Qwen; local only.' },
]);

export function instructionEntries(): InstructionEntry[] {
  const behavior = loadTaiBehavior();
  const prefs = (() => { try { return getLabState().preferences; } catch { return null; } })();
  const entries: InstructionEntry[] = [
    personaEntry('identity', 'TAI · identity', LOCK.identity),
    personaEntry('personality', 'TAI · personality'),
    personaEntry('truthfulness', 'TAI · truthfulness and tools', LOCK.truthfulness),
    personaEntry('conversation', 'TAI · conversation rules', LOCK.conversation),
    personaEntry('spokenStyle', 'TAI · spoken style (voice brains)'),
    personaEntry('boundaries', 'TAI · mandatory boundaries', LOCK.boundaries),
    personaEntry('compactBoundaries', 'TAI · mandatory boundaries, compact (Apple Intelligence)', LOCK.boundaries),
    { id: 'tai.owner-style', title: 'TAI · your style overlay', area: 'tai', template: DEFAULT_TAI_BEHAVIOR, effective: behavior.text, editable: true, maxChars: TAI_BEHAVIOR_LIMIT,
      version: behavior.text === DEFAULT_TAI_BEHAVIOR ? 0 : 1, lastEdit: null, source: 'src/utils/tai/behaviorPrefs.ts', consumers: 'Every TAI brain, from its next session (also editable in Test Lab → Voice & Behavior)' },
    { id: 'tai.gemini.launcher-tail', title: 'TAI · Gemini Live launcher line', area: 'tai', template: 'Tools and unauthorized actions remain disabled.', effective: 'Tools and unauthorized actions remain disabled.', editable: false, lockedReason: LOCK.geminiTail,
      version: 0, lastEdit: null, source: 'scripts/gemini-live-wire.mjs', consumers: 'Gemini Live sessions' },
    { id: 'governor.qwen.contract', title: 'Governor · Qwen decision contract', area: 'governor', template: QWEN_GOVERNOR_INSTRUCTIONS, effective: QWEN_GOVERNOR_INSTRUCTIONS, editable: false, lockedReason: LOCK.governorContract,
      version: 0, lastEdit: null, source: 'src/utils/governor/instructions.ts', consumers: 'Qwen as Governor candidate (Decision Lab)' },
    { id: 'governor.apple.contract', title: 'Governor · Apple on-device decision contract', area: 'governor', template: APPLE_GOVERNOR_INSTRUCTIONS, effective: APPLE_GOVERNOR_INSTRUCTIONS, editable: false, lockedReason: LOCK.governorContract,
      version: 0, lastEdit: null, source: 'src/utils/governor/instructions.ts', consumers: "Apple's on-device model as Governor candidate (Decision Lab; shadow and first pass after promotion)" },
    ...Object.entries(GOVERNOR_QUESTION_INSTRUCTIONS).map(([qid, text]): InstructionEntry => {
      const edited = prefs?.questionInstructions?.[qid];
      return { id: `governor.question.${qid}`, title: `Governor question · ${qid}`, area: 'governor', template: text, effective: edited?.trim() ? edited : text, editable: true, maxChars: 600,
        version: edited ? (prefs?.questionRevision ?? 1) : 0, lastEdit: null, source: 'src/utils/governor/instructions.ts', consumers: 'Every Governor candidate (Luna, Qwen; Apple from M8). Edits start a new question revision; also editable in Decision Lab.' };
    }),
    { id: 'router.keyword-fallback', title: 'Router · keyword rules (fallback tier)', area: 'router', template: 'Deterministic keyword rules (weather, model advice) in qwenConductor.ts. Code, not text sent to a model; shown so the routing tier is visible.', effective: 'Deterministic keyword rules (weather, model advice) in qwenConductor.ts.', editable: false,
      lockedReason: 'Deterministic code, not an instruction a model reads. From M5 it runs only when Apple Intelligence is unavailable, and is labelled as the fallback tier.', version: 0, lastEdit: null, source: 'src/utils/tai/qwenConductor.ts', consumers: 'TAI routing (Qwen modes)' },
    { id: 'router.apple-typed', title: 'Router · Apple typed decision', area: 'router', template: ROUTER_INSTRUCTIONS, effective: ROUTER_INSTRUCTIONS, editable: false,
      lockedReason: `Versioned with the typed schema (router v${ROUTER_VERSION}); benchmark results and adaptation evidence are only comparable while it stays fixed. A change ships as a new router version.`, version: ROUTER_VERSION, lastEdit: null, source: 'src/utils/tai/router/intents.ts', consumers: 'TAI routing in Qwen + Apple Intelligence; Routing benchmarks; Apple probe' },
    { id: 'apple.compaction', title: 'Apple Intelligence · conversation compaction', area: 'router', template: APPLE_COMPACTION_INSTRUCTIONS, effective: APPLE_COMPACTION_INSTRUCTIONS, editable: false,
      lockedReason: 'An assist, not a persona: it only shortens older turns for Qwen. Fixed so the compaction benchmark stays comparable.', version: 1, lastEdit: null, source: 'src/utils/tai/brains/manifests.ts', consumers: 'Qwen + Apple Intelligence (long conversations), via appleBrain.ts' },
    ...INSTRUCTION_INVENTORY.map((x): InstructionEntry => ({ id: `inventory.${x.source}`, title: x.source, area: 'inventory', template: x.what, effective: x.what, editable: false,
      lockedReason: 'Listed for visibility. Editable prompts for these surfaces are the Core system prompts above, the project instruction, or the stance picker.', version: 0, lastEdit: null, source: x.source, consumers: 'See source' })),
  ];
  return entries;
}

export type InstructionWrite = { ok: true } | { ok: false; reason: string };

/** Save an owner edit. Locked entries and over-limit text are refused; nothing is written. */
export async function setInstruction(id: string, text: string): Promise<InstructionWrite> {
  const entry = instructionEntries().find(e => e.id === id);
  if (!entry) return { ok: false, reason: 'Unknown instruction.' };
  if (!entry.editable) return { ok: false, reason: `Locked: ${entry.lockedReason}` };
  if (entry.maxChars && text.length > entry.maxChars) return { ok: false, reason: `Too long: ${text.length} of ${entry.maxChars} characters.` };
  if (id === 'tai.owner-style') { saveTaiBehavior(text); return { ok: true }; }
  if (id.startsWith('governor.question.')) { await setGovernorQuestionInstruction(id.slice('governor.question.'.length), text); return { ok: true }; }
  if (PERSONA_EDITABLE.has(id)) { writeOverride(id, text.trim() ? text : null); return { ok: true }; }
  return { ok: false, reason: 'No writer for this instruction.' };
}
export const resetInstruction = (id: string) => setInstruction(id, id === 'tai.owner-style' ? DEFAULT_TAI_BEHAVIOR : '');

/** The full rendered persona per brain, for the settings preview. */
export const personaPreviews = () => Object.values(BRAIN_MANIFESTS).map(b => renderPersona(b.persona, { brain: b }));
