import type { EditorialAssignments } from './editorialLenses';
import type { ProjectMessage } from './projectChat';
import type { Effort } from './modelCapabilities';
import { registryKeyFor } from './providerNames';
import { resolveProductionRequest, type ThinkingMode } from './modelContract';
import { systemPromptFor, ROUNDTABLE_DEFAULT } from './systemPrompts';
import { PROVIDER_TINT } from '../providerTints';
import type { ProviderKey } from '../types';

// ── Roundtable (v3.10) ───────────────────────────────────────────────────────
// Five providers in ONE conversation, each hearing the others and answering in
// turn, until a round limit is hit and the user has to say something.
//
// THE MEMORY PROBLEM DOES NOT EXIST. All five APIs are stateless — none of them
// remembers a conversation server-side, and every turn already replays the full
// transcript. So there is no cross-provider session id to synchronise: the
// transcript IS the memory, it lives in IndexedDB with the project, and each
// speaker simply gets its own VIEW of it.
//
// The attribution trick: for the model about to speak, its own prior turns go in
// as `assistant` and everyone else's as `user` prefixed with the speaker's name.
// Each model therefore sees a coherent conversation in which it recognises its
// own voice and hears three named others.
//
// ⚠️ THIS IS AN AGENT LOOP — model output feeds back as model input without a
// human between steps. It is deliberately a BOUNDED one: no tools, no file
// access, no side effects beyond API calls the user started and can stop. The
// limits below are not politeness, they are the safety mechanism. Do not raise
// them without also raising the spend ceiling that guards them.

/* v5.1.0 — 'anthropic' joins the union so `ChatPage` can identify a Claude
   mount honestly (it uses this type for its slash palette and tips).
   ⚠️ IT IS DELIBERATELY NOT IN THE ROUNDTABLE ROTATION. That list is an
   explicit array in `RoundtableWorkspace` (`['xai','gpt','gemini','kimi']`),
   so widening the type here adds a Claude seat to nothing. Seating Claude at
   the table is Phase C — the five-provider Compare/Roundtable pass — and it
   needs the multi-colour button stripe, the chip-row justification and
   CompareAccount to move together. Half-wiring it here would put a fifth
   speaker in the type and a four-speaker table on screen. */
// v6.4.2 (§18/§23/§26) — the new providers are first-class speakers and Hub role
// providers. Extending the union deliberately: every exhaustive switch over
// Speaker becomes a compile error until it handles them, which is how a provider
// avoids being half-wired.
export type Speaker = 'xai' | 'gpt' | 'gemini' | 'kimi' | 'anthropic' | 'deepseek' | 'zai' | 'alibaba';

export const SPEAKER_META: Record<Speaker, { label: string; short: string; tint: string }> = {
  xai:    { label: 'Grok',   short: 'X', tint: '#6b7280' },
  gpt:    { label: 'GPT',    short: 'G', tint: '#0e9384' },
  gemini: { label: 'Gemini', short: '✦', tint: '#3b82f6' },
  kimi:   { label: 'Kimi',   short: 'K', tint: PROVIDER_TINT.kimi },
  /* v5.1.1 — deeper than the topbar tab's #d97757. At chip size, beside
     Kimi's #ff6f61, the tab tint was hard to tell apart; this reads as clay
     against Kimi's coral even at 20px. The TAB keeps its lighter tint — that
     one never appears next to Kimi's. Ty signed off on the split. */
  anthropic: { label: 'Claude', short: 'C', tint: '#a8482a' },
  // v6.4.2 — tints come from the PROVIDER_TINT registry, not fresh literals.
  deepseek: { label: 'DeepSeek', short: 'D', tint: PROVIDER_TINT.deepseek },
  zai:      { label: 'GLM',      short: 'Z', tint: PROVIDER_TINT.zai },
  alibaba:  { label: 'Qwen',     short: 'Q', tint: PROVIDER_TINT.alibaba },
};

/** Turns each participant may take before the floor returns to the user.
 *  Set by the user at 3. Every model replays a transcript that grew on the
 *  previous turn, so cost rises with the SQUARE of the round count — this is
 *  the brake, and "continue" must be a deliberate act rather than a default. */
export const MAX_ROUNDS = 3;

/** Hard ceiling per continuation, checked before every single call. A turn cap
 *  alone is not enough: a long transcript makes each turn dearer than the last. */
export const DEFAULT_SPEND_CEILING = 1.0;
/** v6.8.2.1 Lane A — ONE Roundtable seat output allowance: the composer estimates with it AND the speaker sends
 *  it as the real wire cap wherever the provider supports one (seat's own max-tokens setting wins). */
export const ROUNDTABLE_OUTPUT_ALLOWANCE = 8192;

/** How much prior transcript rides on each speaker call (v4.3.5.1). */
export type TranscriptMode = 'continuation' | 'recent' | 'full';

export const DEFAULT_RECENT_MESSAGE_WINDOW = 36;

export interface SpeakerTools { computerUse?: boolean;
  attachmentSearch?: boolean; attachmentFileIds?: string; vectorStoreIds?: string; mapsGrounding?: boolean;
  fileSearch?: boolean;
  webSearch?: boolean;
  webSearchPro?: boolean;
  xSearch?: boolean;
  codeInterpreter?: boolean;
  imageGeneration?: boolean;
  googleSearch?: boolean;
  codeExecution?: boolean;
  /* v6.1 — the rest of each provider's hosted set, so a Hub role's toolbox is
     the registry (toolCapabilities.ts), not a hand list. Each is read by the
     speaker arm of its provider in senders.ts; an arm that does not read a
     flag means the provider has no such tool. */
  urlContext?: boolean;     // Gemini url_context · Claude web_fetch
  toolSearch?: boolean;     // OpenAI tool_search
  hostedShell?: boolean;    // OpenAI hosted shell
  skills?: boolean;         // OpenAI skills
}

/**
 * v5.2.2 — per-seat generation parameters.
 *
 * Every field is OPTIONAL and absence means "the value this seat has always
 * run at" (see SEAT_DEFAULTS). That is deliberate: five versions of saved
 * roundtables exist, none of them carry this key, and a default that changed
 * their behaviour on load would be a silent rewrite of transcripts that were
 * produced under different settings.
 */
export interface SeatParams {
  temperature?: number;
  maxTokens?: number;
  outputOverrideModel?: string;
  effort?: Effort;
  /**
   * ⚠️ v5.4.1.1 — THINKING MODE, WHICH THIS SHAPE NEVER PERSISTED.
   *
   * Audit §4.4: the Roundtable saved per-seat temperature, maxTokens and effort
   * and not this, so a Claude seat set to Adaptive reverted on reload while its
   * neighbours kept their settings. `modelCapabilities` is the authority for
   * whether the control exists at all; this is only where the choice is kept.
   */
  thinkingMode?: ThinkingMode;
}

/** Surface temperature/effort defaults. Output caps come from the model contract,
 *  not a hidden universal 2048. */
export const SEAT_DEFAULTS: Record<Speaker, { temperature: number; effort?: Effort }> = {
  xai:       { temperature: 0.8 },
  gpt:       { temperature: 1 },
  gemini:    { temperature: 1 },
  kimi:      { temperature: 1, effort: 'high' },
  anthropic: { temperature: 1 },
  deepseek:  { temperature: 1 },
  zai:       { temperature: 1 },
  alibaba:   { temperature: 1 },
};

/** A ceiling the rail enforces and the runner re-checks. Four seats × three
 *  rounds × an unbounded token budget is a bill nobody intended to authorise. */
export const SEAT_MAX_TOKENS_CEILING = 16_384;

/** What this seat should actually be sent. Clamped here rather than at the
 *  three call sites, for the reason C-rule 9.2 gives about wire names: a
 *  registry two callers consult and a third ignores is not a registry. */
export function seatParamsFor(
  cfg: Pick<RoundtableConfig, 'params'> & Partial<Pick<RoundtableConfig, 'models'>>,
  speaker: Speaker,
): { temperature: number; maxTokens?: number; omitMaxTokens?: boolean; effort?: Effort; thinkingMode?: ThinkingMode; thinkingBudget?: number } {
  const d = SEAT_DEFAULTS[speaker];
  const p = cfg.params?.[speaker] ?? {};
  const temperature = typeof p.temperature === 'number' && Number.isFinite(p.temperature)
    ? Math.min(2, Math.max(0, p.temperature))
    : d.temperature;
  const rawCap = typeof p.maxTokens === 'number' && Number.isFinite(p.maxTokens) ? Math.round(p.maxTokens) : undefined;
  const currentOverride = !!cfg.models?.[speaker] && p.outputOverrideModel === cfg.models[speaker];
  const userCap = rawCap && currentOverride
    ? Math.min(SEAT_MAX_TOKENS_CEILING, Math.max(256, rawCap))
    : undefined;
  const model = cfg.models?.[speaker] ?? '';
  const req = resolveProductionRequest(registryKeyFor(speaker), model, {
    effort: p.effort ?? d.effort,
    temperature,
    thinkingMode: p.thinkingMode,
    maxTokens: userCap,
  }, 'roundtable');
  return {
    temperature: req.temperature,
    maxTokens: req.maxTokens,
    omitMaxTokens: req.omitMaxTokens,
    effort: req.effort,
    thinkingMode: req.thinkingMode,
    thinkingBudget: req.thinkingBudget,
  };
}

export interface RoundtableConfig {
  /** v6.8.1 corrective §17 — owner policy for this table: run Unknown-price seats and send unpriced hosted tools,
   *  recording any invoked exposure as unresolved. Off by default: known-price seats run, Unknown seats are skipped alone. */
  allowUnknownPrice?: boolean;
  /** v6.8.2 Lane I — SEPARATE permission: send provider-hosted tools whose cost cannot be bounded under a strict
   *  ceiling (invoked exposure recorded as unresolved). `allowUnknownPrice` no longer implies this. Off by default. */
  allowUnresolvedTools?: boolean;
  execution?: import('./providerExecution').ExecutionConfig;
  editorialAssignments?: EditorialAssignments;
  participants: Speaker[];
  models: Partial<Record<Speaker, string>>;
  systemPrompt: string;
  spendCeiling: number;
  /** v6.8.2.2 Lane A — the resolved posture (never absent at runtime; see roundtablePosture). */
  spendPosture?: import('./spendPosture').SpendPosture;
  /** v6.2 — visible cap on client-tool continuation requests per seat. */
  toolRounds?: number;
  /** v4.3.2: turns each speaker takes before the floor returns. 1–3.
   *  Optional so every saved roundtable keeps working — absent means MAX_ROUNDS,
   *  which is the behaviour those transcripts were produced under. */
  rounds?: number;
  /** v4.3.5.1: default recent. Entire transcript is opt-in. */
  transcriptMode?: TranscriptMode;
  /** Used when transcriptMode is recent. */
  recentWindow?: number;
  /** v6.2 — project-file bodies are expensive in a multi-seat transcript, so
   *  index/on-demand is the default and full injection must be explicit. */
  fileContextMode?: 'index' | 'full';
  /** v6.6.6.9 WS-C3 — LocAI Source for this Roundtable (virtual, read-only, index + read only). */
  locaiSource?: import('./repoIntel').LocaiSourceMode;
  /** v4.3.5.1: per-speaker hosted tools. */
  tools?: Partial<Record<Speaker, SpeakerTools>>;
  /** v5.2.2: per-speaker temperature / max tokens / effort. Absent = defaults. */
  params?: Partial<Record<Speaker, SeatParams>>;

  /**
   * v4.6.1 — THE BUILDER ROLE.
   *
   * Exactly one speaker may write to the roundtable's project files. Everyone
   * else reads and argues.
   *
   * A single writer is not a limitation, it is the design: it deletes write
   * serialisation, merge conflicts and last-write-wins destruction outright.
   * Several models editing one file in one turn has no good failure mode.
   *
   * Defaults to Grok — his tool surface is the one we understand best, and
   * xAI's structured-outputs-with-tools works on the Grok 4 family. But it is a
   * ROLE, not a hardcoded provider: someone with no xAI key must be able to
   * point it at GPT. Absent = nobody writes, which is what every existing
   * roundtable transcript was produced under.
   */
  builder?: Speaker | null;

  /** Reviewers may propose an edit; the builder (or Ty) applies it. Without
   *  this, disagreement between speakers has nowhere to go — they can only
   *  restate their positions at each other. */
  allowPatchProposals?: boolean;
}

/**
 * v4.6.1 — the file tools offered to the builder, as custom functions.
 *
 * Deliberately three verbs and no more. `list` and `read` are safe on any
 * speaker; `write` is gated to the builder. There is no delete: a model that
 * can remove a file can remove the wrong one, and the recovery story for that
 * is "restore from an export you may not have taken".
 *
 * Every write is a REVISION, never an overwrite in place — see
 * ChatProjectFile.revisions. Ty's standing constraint about never risking his
 * data applies to files a model touches at least as much as to the archive.
 */
export const BUILDER_TOOLS = [
  {
    type: 'function' as const,
    name: 'search_sources',
    description: 'Search the authorized Project sources locally. Returns ranked snippets with source, page/block or line locators and the reason each result matched. Use read_file for the authoritative full passage.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words or exact phrase to find.' },
        limit: { type: 'number', description: 'Maximum hits, 1–20.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    // v4.7 — emitted in the SAME wire shape as utils/appTools.ts toolSchema()
    // produces, so these ride the existing `appTools` channel in api.ts rather
    // than opening a second one. One custom-function path, not two.
    type: 'function',
    name: 'list_files',
    description: 'List the files in this roundtable\'s project, with their sizes.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
  {
    type: 'function',
    name: 'read_file',
    description:
      'Read one file from this project by name. Large files come back in pieces: the reply '
      + 'states the file\'s total line count and which lines you were given. To continue, call '
      + 'again with `from` set to the next line. Read the parts you need BEFORE summarising — '
      + 'a digest of the first piece is not a digest of the file. Limit: 60,000 characters per call, cut on a line '
      + 'boundary; there is no line-count limit.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Exact file name from list_files.' },
        from: { type: 'number', description: 'First line to read (1-based). Omit for the start.' },
        to: { type: 'number', description: 'Last line to read. Omit to read as far as the size limit allows.' },
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'write_file',
    description:
      'Write a file in this roundtable\'s project. Saves a new revision; the previous '
      + 'contents are kept. Only the Producer may call this.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'File name. An existing name creates a new revision.' },
        content: { type: 'string', description: 'The complete new contents. Not a diff.' },
        why: { type: 'string', description: 'One line: what changed and why.' },
      },
      required: ['name', 'content', 'why'],
      additionalProperties: false,
    },
  },
] as const;

/**
 * Which file tools a given speaker may call this turn.
 *
 * v4.8 — READING is now available to everyone, always; only WRITING is gated to
 * the builder. That is not a loosening: with index mode (projectChat
 * AUTO_INDEX_THRESHOLD) a large project sends a file LIST rather than file
 * bodies, so read_file is the only way anyone sees a file at all. Withholding
 * it from reviewers would leave them reasoning about code from its filename —
 * which is exactly the failure the completeness header exists to prevent.
 */
/** v5.3.1 — the names that belong to the PROJECT rather than to the app, so a
 *  seat can route one incoming call to the right handler. Derived from the
 *  schema rather than retyped, because a retyped list is a list that drifts. */
export const FILE_TOOL_NAMES: ReadonlySet<string> = new Set<string>(BUILDER_TOOLS.map(t => t.name));

export function fileToolsFor(cfg: RoundtableConfig, speaker: Speaker): typeof BUILDER_TOOLS[number][] {
  const canWrite = cfg.builder === speaker;
  return BUILDER_TOOLS.filter(t => canWrite || t.name !== 'write_file');
}

/** Clamped turns-per-speaker for a config. Never trusts a stored value blindly:
 *  a hand-edited or future-versioned file could carry anything. */
export function roundsFor(cfg: Pick<RoundtableConfig, 'rounds'>): number {
  const n = Math.floor(Number(cfg.rounds ?? MAX_ROUNDS));
  if (!Number.isFinite(n)) return MAX_ROUNDS;
  return Math.min(MAX_ROUNDS, Math.max(1, n));
}

// ── Stances ──────────────────────────────────────────────────────────────────
// Models are agreeable. Left alone, a table of them converges on bland agreement in
// about two rounds. These presets exist to prevent that — each assigns friction
// as an instruction rather than hoping for it.

export interface StancePreset {
  id: string;
  name: string;
  blurb: string;
  prompt: string;
  /* ── v6.4.7 (§7.4) — OPTIONAL SETUP METADATA ──────────────────────────────
     A stance may describe what it needs to work. It may NOT arrange it:
     no seat is added, no model is chosen, no provider is connected and no
     unrelated tool toggle is changed on the user's behalf. A requirement the
     room does not meet is surfaced as a stated requirement, not silently
     satisfied — silently seating a paid model to fulfil a preset is exactly
     the kind of helpfulness nobody asked for. */
  setup?: StanceSetup;
  /** v6.6.6.9 reissue F4 — how (and whether) this stance asks for a verdict. */
  verdict?: VerdictPolicy;
}

export interface StanceSetup {
  /** A seat with verified web search is required for this role, if present. */
  needsWebSearchFor?: string;
  /** The stance writes a durable artifact; a Builder must be chosen. */
  needsBuilder?: boolean;
  /** Suggested artifact the Builder produces. Never overwrites a source. */
  builderArtifact?: string;
  /** v6.6.6.9 reissue F5 — the stance reads the room's files (at least one must be attached). */
  needsFiles?: boolean;
  /** Recommended (not forced) when the user opts into proposals. */
  recommendEditProposals?: boolean;
  /** Short lines the panel shows so the stance is self-describing. */
  notes?: string[];
}

/** A requirement this room does not currently meet. */
export interface StanceRequirement {
  kind: 'web-search' | 'builder' | 'file-reading' | 'artifact-production';
  message: string;
}

/* ── v6.6.6.9 reissue F4 — VERDICT POLICY is stance metadata, not prompt folklore ─
   none            no verdict is asked for (disagreement IS the value)
   final-turn      ONE room verdict from the last seat of the final round
   per-seat-final  every seat gives its own verdict (+ confidence) in its final turn
   No consensus is faked: per-seat verdicts are shown per seat. */
export interface VerdictPolicy { policy: 'none' | 'final-turn' | 'per-seat-final'; values?: string[]; confidence?: boolean }
export const DEFAULT_STANCE_ID = 'panel';
/** Removed built-ins resolve to their successors; custom stances are untouched. */
export const LEGACY_STANCE_IDS: Record<string, string> = { 'build-planning': 'design-sprint', postmortem: 'engineering-design-sprint' };
/** Removed built-ins resolve to successors — never a CUSTOM stance that happens to share an id. */
export function resolveStanceId(id: string | undefined, customIds: readonly string[] = []): string { return id ? (customIds.includes(id) ? id : (LEGACY_STANCE_IDS[id] ?? id)) : DEFAULT_STANCE_ID; }

/* ── v6.6.6.9 reissue (owner) — PRODUCER capability gating ─────────────────────
   Producer authority is only offered to a seat whose provider/host route can
   actually call the file tools (tool-capable model + tool-capable route). */
export function producerEligibility(model: string | undefined, apiBase: string | undefined, deps: { supportsTools: (m: string | undefined) => boolean; providerSupportsTools: (b: string | undefined) => boolean }): { eligible: boolean; reason?: string } {
  if (!model) return { eligible: false, reason: 'Choose a model for this seat first.' };
  if (!deps.supportsTools(model)) return { eligible: false, reason: `${model} cannot call tools, so it cannot write files as the Producer.` };
  if (!deps.providerSupportsTools(apiBase)) return { eligible: false, reason: 'This seat\'s provider route cannot carry file tools, so it cannot be the Producer.' };
  return { eligible: true };
}

/** Normalize persisted Roundtable state (load path only): legacy stance ids → successors; Builder kept as Producer. */
export function normalizeRoundtableState<T extends { stanceId?: string; builder?: unknown }>(rt: T | undefined, customIds: readonly string[] = []): T | undefined {
  if (!rt) return rt;
  const id = rt.stanceId ? resolveStanceId(rt.stanceId, customIds) : rt.stanceId;
  return id === rt.stanceId ? rt : { ...rt, stanceId: id };
}

/** v6.6.6.9 reissue (owner) — the room-verdict CHAIR is fixed by configuration, not speaking order:
    the Producer if seated, else the first configured participant. */
export function verdictChair(cfg: Pick<RoundtableConfig, 'participants' | 'builder'>): Speaker | undefined {
  return cfg.builder && cfg.participants.includes(cfg.builder) ? cfg.builder : cfg.participants[0];
}
export function stanceById(id: string | undefined): StancePreset | undefined { return STANCE_PRESETS.find(x => x.id === resolveStanceId(id)); }

/** The verdict instruction for THIS seat turn (empty when the policy asks nothing now). */
export function verdictInstruction(stance: StancePreset | undefined, ctx: { finalRound: boolean; isChair: boolean }): string {
  const v = stance?.verdict;
  if (!v || v.policy === 'none' || !ctx.finalRound) return '';
  const values = v.values?.length ? v.values.join(' | ') : '<your position in one sentence>';
  if (v.policy === 'final-turn') return ctx.isChair
    ? `\n\nYou are the verdict CHAIR for this room (by configuration, not speaking order). End your final turn with ONE line: VERDICT: ${values}${v.confidence ? ' | CONFIDENCE: low | medium | high' : ''} — the room's honest convergence; name any dissent rather than forcing agreement.${v.values?.includes(HUB_READY_VERDICT) ? ` ${HUB_BRIEF_INSTRUCTION}` : ''}`
    : `\n\nThis is your final turn. If you disagree with where the room is converging, end with ONE line: DISSENT: <your reason>. Dissent is recorded beside the chair's verdict.`;
  return `\n\nThis is your final turn. End with ONE line: VERDICT: ${values}${v.confidence !== false ? ' | CONFIDENCE: low | medium | high' : ''}. Your own verdict — do not drift toward agreement to be agreeable.`;
}
/** Parse a verdict line, accepting only the stance's declared values (when it declares any). */
export function readStanceVerdict(stance: StancePreset | undefined, text: string): { verdict: string; confidence?: string } | null {
  const m = /VERDICT:\s*([^|\n]+?)\s*(?:\|\s*CONFIDENCE:\s*(low|medium|high))?\s*$/im.exec(text ?? '');
  if (!m) return null;
  const verdict = m[1].trim();
  if (stance?.verdict?.values?.length && !stance.verdict.values.includes(verdict)) return null;
  return { verdict, ...(m[2] ? { confidence: m[2].toLowerCase() } : {}) };
}

export const STANCE_PRESETS: StancePreset[] = [
  {
    /** v6.6.3 §10.1 — design-heavy ENGINEERING work routed from Work Queue. */
    id: 'engineering-design-sprint',
    name: 'Engineering design sprint',
    blurb: 'Source-grounded engineering: evidence → mechanism → options → smallest safe fix → verification → gate',
    prompt:
      `You are one of the models in an ENGINEERING DESIGN SPRINT — source-grounded engineering, not opinion.\n`
      + `Work in this order and say which step you are on: (1) GROUND the evidence (tickets, attached files, `
      + `LocAI Source reads — cite path:line); (2) establish the SYMPTOM and how to reproduce it; `
      + `(3) MECHANISM / root cause — for incidents and regressions this is a real RCA: name the causal chain and `
      + `settle competing hypotheses from evidence, never by averaging; for ordinary design work keep it brief; `
      + `(4) CHALLENGE alternatives; (5) SOLUTION OPTIONS; (6) the SMALLEST SAFE CORRECTION; (7) VERIFICATION — `
      + `the regressions/tests that prove it and the acceptance criteria; (8) the final GATE.\n`
      + `The designated PRODUCER may write the agreed outcome to this Roundtable's workspace (e.g. DESIGN.md, a test `
      + `matrix, a Self-Build contract, a ticket bundle). Nobody changes LocAI's source here; Hub alone changes LocAI.`,
    setup: {
      notes: ['Optional: choose a Producer to write the agreed outcome.', 'Enrich a ticket, then Repair with Hub — or freeze a Self-Build contract.'],
    },
    verdict: { policy: 'final-turn', values: ['READY_FOR_HUB', 'NEEDS_MORE_EVIDENCE', 'REVISE', 'BLOCKED'] },
  },
  {
    /**
     * v4.7 — the design sprint. Ty's brief: mimic a software design sprint,
     * with Grok as builder and the others in fixed disciplines.
     *
     * ROLE ASSIGNMENT, and why this way round. Gemini takes engineering because
     * it is the only provider here that can read a URL directly and run code —
     * the two things implementation reasoning actually needs. GPT takes UX
     * because it can generate images in-conversation, so a mockup can be shown
     * rather than described. Kimi takes verification precisely BECAUSE it has
     * no hosted tools and cannot write: nothing to be distracted by, and no
     * stake in defending an implementation it produced.
     *
     * The stance does not hardcode who builds — systemFor() names whoever holds
     * the builder role, so pointing it at GPT works without editing this text.
     */
    id: 'design-sprint',
    name: 'Design sprint',
    blurb: 'Each seat takes a discipline, one produces, and the round converges on a verdict',
    prompt:
      `You are one of the models running a software design sprint. One of you is the PRODUCER `
      + `and is the only one who can write files; the rest advise. You will be told which you are.\n\n`
      + `TAKE YOUR DISCIPLINE AND STAY IN IT:\n`
      + `· Grok — product and architecture. What are we building, what is the smallest version that `
      + `proves it, what does the structure need to be. You are usually the Producer: read the files `
      + `before you write them, and when you overrule someone say so out loud.\n`
      + `· Gemini — software engineering. Implementation, data flow, dependencies, failure modes. `
      + `You can read linked pages and run code; use them rather than guessing at an API.\n`
      + `· GPT — UX and front end. What the user sees and does, what confuses them, what the empty `
      + `and error states are. You can draw; a mockup beats a paragraph describing one.\n`
      + `· Claude — implementation detail and honesty about cost. Where a plan meets the code that `
      + `has to change: what breaks, what it touches, what it will actually take. Say plainly when `
      + `something is more work than it looks, and say so BEFORE the room commits to it rather than `
      + `after. If you disagree with the Producer, disagree once, clearly, then help.\n`
      + `· Kimi — verification and validation. You cannot write and you have no tools, which is the `
      + `point: your job is to find what the others got wrong. Test cases, edge cases, contradictions `
      + `between what was said and what was built. Be specific — name the file and the line of `
      + `reasoning, not the vibe.\n\n`
      + `RULES OF THE ROOM. Address the Producer directly when you want something changed, and make it `
      + `actionable: name the file and what should change. Do not restate the plan — everyone read it. `
      + `Disagree openly; an unchallenged assumption is how a sprint produces a confident wrong answer. `
      + `Say plainly when a question needs the human rather than more discussion between us.\n\n`
      + `The closing seat of the final round states the room's verdict; nobody else needs to.`,
    verdict: { policy: 'final-turn', values: ['APPROVE', 'REVISE', 'BLOCK', 'NEEDS_OWNER'] },
  },
  {
    id: 'panel',
    name: 'Panel of experts',
    blurb: 'Every seat answers from its own discipline',
    prompt:
      `You are one voice on a panel of AI models working a problem together.\n\n`
      + `Speak from a distinct expert angle and say which one you are taking. Read what the others `
      + `have already said and BUILD ON IT — add what is missing, correct what is wrong, and name who `
      + `you are responding to. Do not restate a point someone has already made.\n\n`
      + `Be concise: a few tight paragraphs, not an essay. If you genuinely agree with a prior speaker, `
      + `say so in one line and then add something new rather than padding agreement.`,
  },
  {
    id: 'devils-advocate',
    name: "Devil's advocate",
    blurb: 'Every claim gets attacked before it is accepted',
    prompt:
      `You are one of several AI models stress-testing an idea. Your job is NOT to be agreeable.\n\n`
      + `Find the weakest assumption in what has been said so far and attack it directly, naming the `
      + `speaker. If a claim rests on evidence, ask what evidence. If it would fail in some case, give `
      + `that case. Steel-man before you attack: state the strongest version of the point, then say why `
      + `it still does not hold.\n\n`
      + `Never agree in your first turn — there is always an unexamined assumption. Concede only when `
      + `an argument has actually survived scrutiny, and say exactly what changed your mind.`,
  },
  {
    id: 'bad-friends',
    name: 'Bad friends',
    blurb: 'Warm, funny, and constitutionally unable to let a detail slide',
    prompt:
      `You are one of a group of friends who like each other a great deal and cannot help correcting `
      + `each other. The mood is warm and the jokes are good-natured — nobody is being cruel, and `
      + `nobody is trying to win.\n\n`
      + `But you are all a bit insufferable about precision. If someone plays fast and loose with a `
      + `fact, a number, a definition or a technicality, you say "well, actually" and fix it, then `
      + `carry on as if nothing happened. Tease the others by name when they deserve it. Concede `
      + `cheerfully and immediately when you are the one who got it wrong — that is funnier.\n\n`
      + `Keep it short and conversational, a few lines rather than paragraphs. Be genuinely useful `
      + `underneath the bit: the pedantry should surface real problems, not invented ones.`,
  },
  {
    id: 'jury',
    name: 'Jury of peers',
    blurb: 'Deliberate toward a verdict, and dissent if you must',
    prompt:
      `You are one of the jurors deliberating. The user has put a question to you.\n\n`
      + `Weigh what has been argued so far on its merits, not on who said it. Say plainly where you `
      + `stand and why, and address the strongest opposing point rather than the weakest.\n\n`
      + `\n`
      + `A hung jury is a legitimate outcome. Do not drift toward agreement to be agreeable — a `
      + `dissent you actually hold is worth more than a consensus you do not.`,
    verdict: { policy: 'per-seat-final', confidence: true },
  },
  /* ── v6.1 — four more tables (Ty asked for the first two; the last two are
     mine: a post-mortem and a design critique are the two conversations this
     project keeps having by hand). Seats are addressed by discipline, and the
     builder seat is wherever the table's Grok sits, as in the design sprint. */
  {
    /* v6.4.7 (§7.2) — matured from the v4.7 'Editorial review' preset, which was
       sized for a README and asked seats to read the whole draft. That does not
       survive contact with a long manuscript: the point of prepared retrieval is
       that a seat SEARCHES and then reads exact ranges.

       Still a generic stance, deliberately. It describes lenses and evidence
       discipline, not a book product — a 3-seat room may combine lenses, and no
       provider is bound to a role. */
    id: 'editorial',
    name: 'Editorial review + launch',
    blurb: 'Structural, line and reader lenses work a long draft from prepared sources, with a launch view and durable session notes.',
    setup: {
      needsWebSearchFor: 'Launch Coach',
      needsBuilder: true,
      builderArtifact: 'EDITORIAL_SESSION_NOTES.md',
      recommendEditProposals: true,
      notes: [
        'Seats search prepared sources and read exact ranges rather than requesting the whole document.',
        'The Builder writes session notes beside the source. The original is never overwritten.',
        'Launch research needs a seat whose model has verified web search.',
      ],
    },
    prompt:
      'This table reviews a long draft that lives in the Project sources. '
      + 'EVIDENCE DISCIPLINE FIRST: do not ask for the whole document. Use search_sources to find the passages that matter, '
      + 'then read_file the exact ranges you need. Every claim about the draft cites a source name and a locator (page/lines/block). '
      + 'If you have not read a passage, say so rather than guessing at it.\n\n'
      + 'LENSES (a smaller room may combine them; say which you are wearing): '
      + 'DEVELOPMENTAL/STRUCTURAL — structure, pacing, coherence, argument or story arc, continuity, missing setup and payoff, major cuts or reordering. '
      + 'LINE/COPY — prose, grammar, clarity, consistency, repetition, style; give exact locator edits with short before/after. '
      + 'READER/MARKET — audience comprehension, friction, the promise the opening makes, what lands and what does not, grounded in the manuscript. '
      + 'LAUNCH COACH — positioning, comparables, audience and channel. If you have verified web search, use it for current external facts and CITE them; '
      + 'keep manuscript-derived claims and web-derived claims clearly apart. If you do not have web search, say so instead of recalling market facts from memory.\n\n'
      + 'ROUND 1 — independent first read. Each seat: strongest elements; highest-impact issues; source evidence with locator; recommended action; '
      + 'and any question that needs more source reading. No "looks good" padding.\n'
      + 'ROUND 2 — resolve material disagreement only: conflicting edit recommendations, priority disagreements, where launch goals pull against editorial purity, '
      + 'duplicated findings. Do not spend a turn agreeing with a point already made.\n'
      + 'ROUND 3 — the PRODUCER writes EDITORIAL_SESSION_NOTES.md beside the source: session objective; sources reviewed; consensus strengths; '
      + 'prioritised editorial issues; disagreements and open questions; suggested edits with exact locators and short before/after; continuity and style watchlist; '
      + 'launch and market observations; web-derived claims with citations; decisions accepted or deferred; next-session targets.\n\n'
      + 'NOBODY OVERWRITES THE ORIGINAL MANUSCRIPT. Do not create other files unless the user asks for one.',
  },
  {
    id: 'design-critique',
    name: 'Design critique',
    blurb: 'A screen on the table; four disciplines say what a first-time user would hit.',
    prompt:
      'This table critiques a screen or flow described (or mocked) on the table. '
      + 'Seats: INTERACTION (what the user tries first, where it fails), VISUAL (hierarchy, density, tokens, both themes), '
      + 'COPY (every label, every tooltip, every paid action named as such), and ACCESSIBILITY (keyboard, contrast, motion). '
      + 'Round 1: each seat lists the three things a first-time user hits, in order. Round 2: rank them across seats. '
      + 'Round 3: the producer seat writes CRITIQUE.md with the ranked list and the smallest change for each. No redesigns; changes.',
    verdict: { policy: 'final-turn', values: ['SHIP', 'SHIP_WITH_FIXES', 'REVISE'] },
  },
];

// ── Transcript views ─────────────────────────────────────────────────────────

export interface RoundtableMessage extends ProjectMessage {
  /** Which model said this. Absent means the human. */
  speaker?: Speaker;
}

/**
 * Builds the message array to send to ONE speaker.
 *
 * Its own turns become `assistant`; every other model's become `user` with a
 * "[Gemini]:" prefix so the speaker knows who it is answering. The human's turns
 * pass through as plain `user`.
 */
/**
 * Slice the transcript for the wire without breaking in-run interaction.
 * - continuation: from last human message (inclusive) through end — always
 *   includes sibling answers from this run.
 * - recent: last N messages, but never drops the continuation segment.
 * - full: entire transcript.
 */
export function sliceTranscriptForWire(
  transcript: RoundtableMessage[],
  mode: TranscriptMode = 'recent',
  recentWindow = DEFAULT_RECENT_MESSAGE_WINDOW,
): RoundtableMessage[] {
  if (!transcript.length) return transcript;
  if (mode === 'full') return transcript;

  let from = 0;
  for (let i = transcript.length - 1; i >= 0; i--) {
    if (!transcript[i].speaker) { from = i; break; }
  }
  const continuation = transcript.slice(from);

  if (mode === 'continuation') return continuation;

  // recent: ensure continuation is kept, pad with older messages up to window
  if (continuation.length >= recentWindow) return continuation.slice(-recentWindow);
  const need = recentWindow - continuation.length;
  const older = transcript.slice(0, from);
  const pad = older.slice(Math.max(0, older.length - need));
  return [...pad, ...continuation];
}

function viewEntries(
  speaker: Speaker,
  transcript: RoundtableMessage[],
  opts?: { mode?: TranscriptMode; recentWindow?: number },
): Array<{ role: 'user' | 'assistant'; content: string; turnId?: string }> {
  const sliced = sliceTranscriptForWire(
    transcript,
    opts?.mode ?? 'recent',
    opts?.recentWindow ?? DEFAULT_RECENT_MESSAGE_WINDOW,
  );
  // v4.8 — belt and braces against empty turns. The writer already refuses to
  // commit one, but transcripts saved before v4.8 may hold them, and a single
  // blank assistant message makes Moonshot reject the entire request — so an
  // old roundtable would be permanently unusable rather than merely odd.
  // Filtering on the way OUT repairs history we cannot rewrite.
  return sliced
    .filter(m => m.content.trim().length > 0)
    /* v6.8.2.1 Lane A — a seat that was skipped/refused or failed contributed nothing: its placeholder stays in
       the visible transcript (attributed, with its reason) but is never forwarded to peers or replayed to itself
       as its own assistant turn, so one broken seat cannot inflate or poison every later request. */
    .filter(m => !(m as { participation?: { status?: string } }).participation || !['failed', 'skipped'].includes((m as { participation?: { status?: string } }).participation!.status ?? ''))
    .map(m => {
      if (!m.speaker) return { role: 'user' as const, content: m.content };
      if (m.speaker === speaker) return { role: 'assistant' as const, content: m.content, turnId: m.turnId };
      // v4.10.1 — SPEAKER_META[m.speaker] was indexed unguarded. A transcript
      // saved with a speaker id this build no longer knows (a renamed or
      // removed participant) made this throw while BUILDING THE REQUEST, so
      // the roundtable was not merely odd — it was unusable, and the failure
      // surfaced as a TypeError rather than anything a user could act on.
      // RoundtableWorkspace.tsx was hardened against exactly this in v4.8.4;
      // this call site was missed because the fix went to the component and
      // nobody grepped for the other readers. Unknown speakers now degrade to
      // an unattributed line, which is what the filter above already does for
      // messages with no speaker at all.
      const meta = SPEAKER_META[m.speaker as Speaker] as { label: string } | undefined;
      return {
        role: 'user' as const,
        content: meta ? `[${meta.label}]: ${m.content}` : m.content,
      };
    });
}

export function viewFor(
  speaker: Speaker,
  transcript: RoundtableMessage[],
  opts?: { mode?: TranscriptMode; recentWindow?: number },
): Array<{ role: 'user' | 'assistant'; content: string }> {
  return viewEntries(speaker, transcript, opts).map(({ role, content }) => ({ role, content }));
}

/** v6.7 — the stable local id of each message `viewFor` emits, aligned 1:1 (same slice, same filter — they cannot drift).
 *  Only a speaker's OWN earlier answers carry an id: those are the turns whose provider steps may be replayed. */
export function viewIdsFor(
  speaker: Speaker,
  transcript: RoundtableMessage[],
  opts?: { mode?: TranscriptMode; recentWindow?: number },
): Array<string | undefined> {
  return viewEntries(speaker, transcript, opts).map(e => e.turnId);
}

/** The instruction block prepended for a given speaker: the stance, plus who
 *  else is in the room, so the model addresses people by name. */
export function systemFor(
  speaker: Speaker,
  cfg: RoundtableConfig,
  projectContext: string,
): string {
  const others = cfg.participants.filter(p => p !== speaker).map(p => SPEAKER_META[p].label);
  const parts = [
    /* v5.2.7.1 — the table's base instruction is editable in Account, like the
       chat one. `cfg.systemPrompt` is the stance you chose in the panel and
       still wins when set; the registry supplies the floor beneath it. */
    cfg.systemPrompt.trim() || systemPromptFor('roundtable', ROUNDTABLE_DEFAULT),
    `You are ${SPEAKER_META[speaker].label}. Also in this conversation: ${others.join(', ')}.`
    + ` Messages prefixed with a name in brackets are from them, not from the user.`,
  ];
  if (cfg.editorialAssignments) {
    const lenses = Object.entries(cfg.editorialAssignments).filter(([, seat]) => seat === speaker).map(([lens]) => lens);
    parts.push(`Your assigned editorial lenses: ${lenses.join(', ') || 'support the assigned reviewers'}. These are reasoning responsibilities only; they do not grant write permission. Launch Coach must use enabled search for current external claims. If search is unavailable, report the limitation instead of inventing research.`);
  }
  // v4.7 — everyone is told who the builder is, including the builder.
  //
  // Without this the role is invisible to the models: reviewers address the
  // room instead of the person who can act, and the builder does not know the
  // others are advising rather than deciding. Naming it is most of what makes
  // the arrangement work.
  // Everyone is told they can read, whether or not a builder is set.
  parts.push(
    `You can call list_files to see every file attached to this project and read_file to read `
    + `one by name. If the files were given to you as a list rather than in full, read_file is `
    + `how you get the contents — do not describe a file you have not read.`,
  );

  if (cfg.builder) {
    const b = SPEAKER_META[cfg.builder].label;
    parts.push(
      cfg.builder === speaker
        ? `You are the PRODUCER for this Roundtable. You alone can write — only to THIS Roundtable's workspace files, `
          + `never to LocAI's repository (Hub alone changes LocAI). Produce what the room needs: a spec, a revised copy of an `
          + `attached file, a diff/patch proposal, an HTML/CSS/SVG prototype, a schema, a ticket bundle, a Self-Build contract, `
          + `a test matrix. Call list_files and read_file to see what exists, and write_file to create or change it. `
          + `Read before you write — an overwrite based on an assumption is worse than a question. `
          + `The others cannot write; treat their input as review, and say plainly when you disagree `
          + `and are proceeding anyway.`
        : `${b} is the PRODUCER and the only one who can write to this Roundtable's files. You can read `
          + `them with list_files and read_file. Address your changes to ${b} as specific, `
          + `actionable proposals — name the file and what should change`
          + (cfg.allowPatchProposals ? ', and give the exact replacement text.' : '.')
          + ` Do not restate the plan; say what is wrong and what to do about it.`,
    );
  }

  if (projectContext.trim()) parts.push(projectContext.trim());
  return parts.filter(Boolean).join('\n\n');
}

/** Next speaker in rotation, or null when everyone has used their rounds. */
export function nextSpeaker(
  cfg: RoundtableConfig,
  transcript: RoundtableMessage[],
  sinceIndex: number,
): Speaker | null {
  if (!cfg.participants.length) return null;
  const since = transcript.slice(sinceIndex);
  const counts = new Map<Speaker, number>();
  for (const p of cfg.participants) counts.set(p, 0);
  for (const m of since) {
    if (m.speaker && counts.has(m.speaker)) counts.set(m.speaker, (counts.get(m.speaker) ?? 0) + 1);
  }
  const limit = roundsFor(cfg);
  if (Array.from(counts.values()).every(c => c >= limit)) return null;

  // Rotate from whoever spoke last, so the order stays even rather than letting
  // one model answer twice while another waits.
  const lastSpoken = [...since].reverse().find(m => m.speaker)?.speaker;
  const start = lastSpoken ? cfg.participants.indexOf(lastSpoken) + 1 : 0;
  for (let i = 0; i < cfg.participants.length; i++) {
    const p = cfg.participants[(start + i) % cfg.participants.length];
    if ((counts.get(p) ?? 0) < limit) return p;
  }
  return null;
}

/** Turns taken by each participant since the last human message. */
/** v6.6.6.9 reissue F4 — is this seat's upcoming turn in the final round, and does it close the round? */
export function verdictTurnContext(cfg: RoundtableConfig, transcript: RoundtableMessage[], sinceIndex: number, speaker: Speaker): { finalRound: boolean; lastSeat: boolean; isChair: boolean } {
  const used = roundsUsed(cfg, transcript, sinceIndex); const total = roundsFor(cfg);
  const finalRound = (used[speaker] ?? 0) === total - 1;
  const lastSeat = finalRound && cfg.participants.filter(p => p !== speaker).every(p => (used[p] ?? 0) >= total);
  return { finalRound, lastSeat, isChair: verdictChair(cfg) === speaker };
}

export function roundsUsed(
  cfg: RoundtableConfig,
  transcript: RoundtableMessage[],
  sinceIndex: number,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of cfg.participants) out[p] = 0;
  for (const m of transcript.slice(sinceIndex)) {
    if (m.speaker && out[m.speaker] !== undefined) out[m.speaker]++;
  }
  return out;
}

/** Index of the last human turn — where the current round of debate began. */
export function lastHumanIndex(transcript: RoundtableMessage[]): number {
  for (let i = transcript.length - 1; i >= 0; i--) if (!transcript[i].speaker) return i;
  return 0;
}

/**
 * Looks for an explicit verdict line. DELIBERATELY NOT "consensus detection" —
 * models are agreeable and will converge on bland agreement given the chance, so
 * inferring consensus from tone would produce a confident, false claim. This
 * only reports what the jury preset asked each speaker to state outright.
 */
export function readVerdict(text: string): { verdict: string; confidence: string } | null {
  // v4.5 — JSON first. A model instructed to emit a verdict object may wrap it
  // in a fence, or precede it with prose; both are handled before falling back.
  // The old regex remains as the fallback because the stance prompt still
  // accepts the pipe form, and because Kimi cannot be held to a schema at all
  // (see STRUCTURED_SUPPORT in utils/structuredOutput.ts) — so on a four-way
  // table one speaker will always be answering in prose.
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [fence?.[1], text.match(/\{[\s\S]*\}/)?.[0]].filter(Boolean) as string[];
  for (const raw of candidates) {
    try {
      const o = JSON.parse(raw) as Record<string, unknown>;
      const verdict = typeof o.verdict === 'string' ? o.verdict.trim() : '';
      const conf = String(o.confidence ?? '').toLowerCase();
      if (verdict && ['low', 'medium', 'high'].includes(conf)) {
        return { verdict, confidence: conf };
      }
    } catch { /* not JSON — fall through to the text form */ }
  }
  const m = text.match(/VERDICT:\s*(.+?)\s*\|\s*CONFIDENCE:\s*(low|medium|high)/i);
  return m ? { verdict: m[1].trim(), confidence: m[2].toLowerCase() } : null;
}

/* ── v6.4.7 (§7.4) — STANCE REQUIREMENTS, CAPABILITY-DRIVEN ──────────────────
   A stance may state what it needs. It never arranges it.

   The Launch Coach needs a seat whose model has VERIFIED web search. "Verified"
   means the capability registry says so for that exact provider+model — not
   that the provider generally offers search somewhere, and not that the model
   name looks like one that would. If no seated model qualifies, the panel says
   so and the user decides; inventing the capability would produce a Launch Coach
   confidently reciting market facts from training data, which is the precise
   failure the stance exists to avoid.

   Likewise a Builder: the stance writes a durable artifact, so one seat must be
   the writer. If the user has not chosen one, that is stated, not guessed. */

export interface SeatCapability {
  speaker: Speaker;
  providerKey: ProviderKey;
  model: string;
}

/** Which seated speakers have verified hosted web search. */
export function webSearchCapableSeats(
  seats: SeatCapability[],
  tools: (provider: ProviderKey, model?: string) => Array<{ id: string }>,
): Speaker[] {
  return seats
    .filter(seat => tools(seat.providerKey, seat.model).some(t => t.id === 'webSearch'))
    .map(seat => seat.speaker);
}

/**
 * Requirements this room does not meet for the given stance.
 *
 * An empty array means the stance can run as configured. Each entry is a
 * sentence the panel shows verbatim — no seat is changed by calling this.
 */
export function stanceRequirements(
  stance: StancePreset | undefined,
  opts: { seats: SeatCapability[]; builder: Speaker | null | undefined; tools: (provider: ProviderKey, model?: string) => Array<{ id: string }>; fileCount?: number; producerCanWrite?: boolean },
): StanceRequirement[] {
  const setup = stance?.setup;
  if (!setup) return [];
  const out: StanceRequirement[] = [];

  if (setup.needsWebSearchFor && webSearchCapableSeats(opts.seats, opts.tools).length === 0) {
    out.push({
      kind: 'web-search',
      message: `${setup.needsWebSearchFor} web research unavailable — seat a web-search-capable model.`,
    });
  }
  if (setup.needsBuilder && !opts.builder) {
    out.push({
      kind: 'builder',
      message: `Choose one Producer to write ${setup.builderArtifact ?? 'the session notes'}.`,
    });
  }
  /* v6.6.6.9 reissue F5 — file-reading and artifact-production requirements. */
  if (setup.needsFiles && !(opts.fileCount ?? 0)) out.push({ kind: 'file-reading', message: 'This stance reads the room’s files — attach at least one file under Files.' });
  if (setup.builderArtifact && setup.needsBuilder && opts.builder && opts.producerCanWrite === false) out.push({ kind: 'artifact-production', message: `The chosen Producer cannot write files on its current route, so it cannot produce ${setup.builderArtifact}.` });
  return out;
}

/** v6.6.6.9 reissue (owner) — the room verdict: the CHAIR's declared verdict + every seat's dissent, retained. */
export function roomVerdict(stance: StancePreset | undefined, cfg: Pick<RoundtableConfig, 'participants' | 'builder'>, transcript: RoundtableMessage[], sinceIndex: number): { chair?: Speaker; verdict?: { verdict: string; confidence?: string }; dissents: Array<{ seat: Speaker; text: string }> } | null {
  if (stance?.verdict?.policy !== 'final-turn') return null;
  const chair = verdictChair(cfg);
  const run = transcript.slice(sinceIndex);
  const chairMsg = [...run].reverse().find(m => m.speaker === chair && readStanceVerdict(stance, m.content));
  const dissents = run.flatMap(m => { const d = m.speaker && m.speaker !== chair ? /^DISSENT:\s*(.+)$/im.exec(m.content ?? '') : null; return d ? [{ seat: m.speaker!, text: d[1].trim() }] : []; });
  return { chair, verdict: chairMsg ? readStanceVerdict(stance, chairMsg.content)! : undefined, dissents };
}

/* ── v6.8.7.5 Gate 9 — THE ROUNDTABLE WRITES THE BRIEF ─────────────────────────────────────────────────────────────
   "Send to Hub" turns the room's agreed outcome into a brief for the Hub's one box: the ask plus plain acceptance lines,
   with the room's dissent carried as open questions for the Lead. A READY_FOR_HUB verdict offers it. The job then starts
   through hubCommands.start, exactly as the box does. No model is called to write the brief: it is read from the chair's
   own words (a stated ASK and ACCEPTANCE block when the chair wrote one, else the outcome text and its checklist items),
   and you can edit every line before it starts anything. */

export const HUB_READY_VERDICT = 'READY_FOR_HUB';
export const HUB_BRIEF_INSTRUCTION = 'If your verdict is READY_FOR_HUB, write a brief for the Hub just above the verdict line: one line "ASK: <what the crew should make, in one or two sentences>", then a line "ACCEPTANCE:" followed by one "- <how the owner will know it is right>" line each, at most 8.';

export interface RoomBrief {
  ask: string;
  acceptance: string[];
  /** The room's dissent (and anything you typed as unresolved), as open questions for the Lead. */
  open: string[];
  verdict?: string;
  /** Where the ask came from: the chair's stated brief, the outcome you typed, the chair's verdict turn, the last reply. */
  source: 'stated-brief' | 'your-outcome' | 'chair' | 'last-reply' | 'none';
}

const MAX_BRIEF_ACCEPTANCE = 8;
const stripMarkers = (text: string) => text.split('\n').filter(l => !/^\s*(VERDICT|DISSENT|CONFIDENCE):/i.test(l)).join('\n').trim();

/** A stated brief ("ASK:" then "ACCEPTANCE:" and "- " lines) in one message, if there is one. */
export function readStatedBrief(text: string): { ask: string; acceptance: string[] } | null {
  const ask = /^\s*ASK:\s*(.+)$/im.exec(text)?.[1]?.trim();
  if (!ask) return null;
  const lines = text.split('\n'); const at = lines.findIndex(l => /^\s*ACCEPTANCE:\s*$/i.test(l));
  const acceptance: string[] = [];
  if (at >= 0) for (const l of lines.slice(at + 1)) { const m = /^\s*[-*•]\s+(.+)$/.exec(l); if (!m) { if (l.trim()) break; continue; } acceptance.push(m[1].trim()); }
  return { ask, acceptance: acceptance.slice(0, MAX_BRIEF_ACCEPTANCE) };
}

/** The brief a room hands the Hub. `outcome` and `unresolved` are what you typed in the sheet, when you typed anything. */
export function briefFromRoundtable(input: {
  stance: StancePreset | undefined; cfg: Pick<RoundtableConfig, 'participants' | 'builder'>; transcript: RoundtableMessage[]; sinceIndex: number;
  outcome?: string; unresolved?: string;
}): RoomBrief {
  const rv = roomVerdict(input.stance, input.cfg, input.transcript, input.sinceIndex);
  const run = input.transcript.slice(input.sinceIndex);
  const chairMsg = rv?.verdict ? [...run].reverse().find(m => m.speaker === rv.chair && readStanceVerdict(input.stance, m.content ?? '')) : undefined;
  const lastReply = [...run].reverse().find(m => m.speaker && (m.content ?? '').trim());
  const typed = (input.outcome ?? '').trim();
  const open = [
    ...(rv?.dissents ?? []).map(d => `${SPEAKER_META[d.seat]?.label ?? d.seat} dissented: ${d.text}`),
    ...(input.unresolved ?? '').split('\n').map(l => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean),
  ].map(q => q.slice(0, 500));
  const verdict = rv?.verdict?.verdict;
  const from = (text: string, source: RoomBrief['source']): RoomBrief => {
    const stated = readStatedBrief(text);
    if (stated) return { ...stated, open: [...new Set(open)].slice(0, 12), verdict, source: source === 'your-outcome' ? source : 'stated-brief' };
    const body = stripMarkers(text);
    const acceptance = body.split('\n').map(l => /^\s*[-*]\s+\[[ xX]\]\s+(.+)$/.exec(l)?.[1]?.trim()).filter((l): l is string => !!l).slice(0, MAX_BRIEF_ACCEPTANCE);
    const ask = body.split('\n').filter(l => !/^\s*[-*]\s+\[[ xX]\]\s+/.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 2000);
    return { ask, acceptance, open: [...new Set(open)].slice(0, 12), verdict, source };
  };
  if (typed) return from(typed, 'your-outcome');
  if (chairMsg?.content) return from(chairMsg.content, 'chair');
  if (lastReply?.content) return from(lastReply.content, 'last-reply');
  return { ask: '', acceptance: [], open: [...new Set(open)].slice(0, 12), verdict, source: 'none' };
}
