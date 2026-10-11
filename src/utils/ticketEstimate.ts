// ── ticketEstimate.ts (v6.6.5.1 §12/§13/§14) — SAY WHAT IT WILL COST FIRST ──
//
// Diagnosis spends real money. Before it runs, the owner should be able to see
// which model will run, roughly how much input it will carry, what that costs,
// which evidence goes with it, what stays local, which tools are on, and the
// ceiling it cannot exceed.
//
// THREE RULES THIS FILE KEEPS.
//
// 1. Nothing here calls a provider. Opening the preview is free, and a preview
//    that costs money to look at is not a preview.
// 2. An estimate is labelled an estimate. Token counts are computed locally and
//    are approximate; they are never presented as billing-authoritative, and
//    `basis` says which method produced them so the label can be honest.
// 3. Evidence is what the owner SELECTED. Diagnosis may read a chosen Prepared
//    Repository, chosen Project or Roundtable files and chosen attachments. It
//    does not roam the filesystem because Diagnose was pressed.

export type EstimateBasis = 'tokenizer' | 'heuristic';

export interface DiagnosisEvidence {
  /** A Prepared Repository the owner chose, read-only. */
  repoRootId?: string;
  repoLabel?: string;
  /** Files the owner selected, by name. */
  projectFiles: string[];
  roundtableFiles: string[];
  /** Attachments that WILL be sent. */
  attachmentsSent: Array<{ name: string; bytes: number; isImage?: boolean }>;
  /** Attachments kept locally and deliberately NOT sent. */
  attachmentsLocalOnly: Array<{ name: string; bytes: number }>;
}

export interface DiagnosisPolicy {
  /** §13 — a low ceiling on tool round trips, so diagnosis cannot wander. */
  maxToolRounds: number;
  /** §13 — a low spend ceiling, configurable, never a hard-coded constant. */
  spendCeilingUsd: number;
  /** Off by default: recursive memory archaeology is the expensive failure. */
  memory: boolean;
  /** Off by default: diagnosis rarely needs to execute code. */
  codeInterpreter: boolean;
  /** On only when the ticket actually needs the web. */
  webSearch: boolean;
  /** Stop before spending when the evidence the ticket names is missing. */
  stopWhenEvidenceMissing: boolean;
}

/**
 * §13 — the default diagnosis policy. Deliberately NOT inherited from whatever
 * the owner left switched on in a Chat conversation: chat tool state is a
 * preference for conversation, not an execution budget for an automated job.
 */
export const DEFAULT_DIAGNOSIS_POLICY: DiagnosisPolicy = {
  maxToolRounds: 2,
  spendCeilingUsd: 0.05,
  memory: false,
  codeInterpreter: false,
  webSearch: false,
  stopWhenEvidenceMissing: true,
};

export interface TicketEstimateInput {
  provider: string;
  model: string;
  title: string;
  description: string;
  evidence: DiagnosisEvidence;
  policy: DiagnosisPolicy;
  /** [inputPerM, outputPerM] where LocAI knows the price; null when it does not. */
  rate: [number, number] | null;
  /** Characters of evidence text that will actually be sent, if known. */
  evidenceChars?: number;
}

export interface TicketEstimate {
  provider: string;
  model: string;
  inputTokens: number;
  basis: EstimateBasis;
  /** Base request cost, or null when LocAI has no price for this model. */
  baseUsd: number | null;
  imagesIncluded: number;
  repoEvidence: boolean;
  filesInScope: number;
  localOnlyAttachments: number;
  toolsEnabled: string[];
  ceilingUsd: number;
  /** One line, already written for a person. */
  line: string;
  /** Present when the run should not start. */
  blocked?: string;
}

/**
 * Local token estimate.
 *
 * ⚠️ This is a HEURISTIC, and the return value says so. Roughly four characters
 * per token holds well enough for English prose to size a request, and badly
 * for dense code or CJK. It exists to answer "is this a cent or a dollar",
 * never to reconcile a bill. When LocAI grows a real tokenizer for a model,
 * feed it here and switch `basis` to `'tokenizer'` — the label is the contract.
 */
export function estimateTokens(text: string): { tokens: number; basis: EstimateBasis } {
  const chars = text.length;
  return { tokens: Math.max(1, Math.ceil(chars / 4)), basis: 'heuristic' };
}

/** An image costs tokens too; a flat per-image allowance beats pretending it is free. */
const IMAGE_TOKEN_ALLOWANCE = 800;

export function estimateTicket(input: TicketEstimateInput): TicketEstimate {
  const { evidence, policy } = input;
  /* §12 — the body AND the selected evidence, not merely the title. Estimating
     from the title alone is how a preview reads "$0.00" for a request that
     carries a repository. */
  const bodyChars = `${input.title}\n${input.description}`.length + (input.evidenceChars ?? 0);
  const { tokens: textTokens, basis } = estimateTokens(' '.repeat(bodyChars));
  const images = evidence.attachmentsSent.filter(a => a.isImage).length;
  const inputTokens = textTokens + images * IMAGE_TOKEN_ALLOWANCE;

  const baseUsd = input.rate ? (inputTokens / 1_000_000) * input.rate[0] : null;

  const toolsEnabled = [
    policy.webSearch ? 'web search' : '',
    policy.codeInterpreter ? 'code interpreter' : '',
    policy.memory ? 'memory' : '',
  ].filter(Boolean);

  const filesInScope = evidence.projectFiles.length + evidence.roundtableFiles.length;
  const repoEvidence = !!evidence.repoRootId;

  /* §14 — stop before spending when the ticket names evidence that is not
     there. A diagnosis with nothing to read produces an expensive guess. */
  let blocked: string | undefined;
  if (policy.stopWhenEvidenceMissing && !repoEvidence && !filesInScope && !evidence.attachmentsSent.length) {
    blocked = 'No repository, files or attachments are selected, so there is nothing for the diagnosis to read. '
      + 'Attach evidence or choose a Prepared Repository first — running now would spend money on a guess.';
  }

  const costPart = baseUsd === null
    ? 'cost unknown for this model'
    : `est. ${baseUsd < 0.01 ? '<$0.01' : `$${baseUsd.toFixed(2)}`} base`;
  const line = [
    `${input.model}`,
    `~${inputTokens >= 1000 ? `${(inputTokens / 1000).toFixed(1)}k` : inputTokens} input tokens (estimated)`,
    costPart,
    images ? `${images} image${images === 1 ? '' : 's'} included` : '',
    repoEvidence ? 'repo evidence on' : 'repo evidence off',
    filesInScope ? `${filesInScope} file${filesInScope === 1 ? '' : 's'} in scope` : '',
    evidence.attachmentsLocalOnly.length ? `${evidence.attachmentsLocalOnly.length} kept local` : '',
    toolsEnabled.length ? toolsEnabled.join(' + ') : 'no extra tools',
    `max $${policy.spendCeilingUsd.toFixed(2)}`,
  ].filter(Boolean).join(' · ');

  return {
    provider: input.provider, model: input.model,
    inputTokens, basis, baseUsd,
    imagesIncluded: images,
    repoEvidence,
    filesInScope,
    localOnlyAttachments: evidence.attachmentsLocalOnly.length,
    toolsEnabled,
    ceilingUsd: policy.spendCeilingUsd,
    line,
    ...(blocked ? { blocked } : {}),
  };
}

/**
 * §13 — LocAI may RECOMMEND a cheaper diagnosis model, and must never silently
 * substitute one. The recommendation is returned for display; the caller keeps
 * whatever the owner chose unless the owner takes it.
 */
export function cheaperDiagnosisSuggestion(
  chosen: { provider: string; model: string; inputPerM: number | null },
  candidates: Array<{ provider: string; model: string; inputPerM: number | null }>,
): { provider: string; model: string; saving: string } | null {
  if (chosen.inputPerM === null) return null;
  const cheaper = candidates
    .filter(c => c.inputPerM !== null && c.inputPerM < chosen.inputPerM!)
    .sort((a, b) => (a.inputPerM ?? 0) - (b.inputPerM ?? 0))[0];
  if (!cheaper) return null;
  const ratio = chosen.inputPerM > 0 ? Math.round((1 - (cheaper.inputPerM ?? 0) / chosen.inputPerM) * 100) : 0;
  return {
    provider: cheaper.provider, model: cheaper.model,
    saving: ratio > 0 ? `about ${ratio}% cheaper per input token` : 'cheaper per input token',
  };
}

export function diagnosisModelsFor(space: string): Array<{ id: string; label: string }> {
  if (space === 'xai') return [
    { id: 'grok-4.6', label: 'Grok 4.6' },
    { id: 'grok-4.5', label: 'Grok 4.5' },
    { id: 'grok-4.3', label: 'Grok 4.3' },
    { id: 'grok-4.20', label: 'Grok 4.20' },
    { id: 'grok-build-0.1', label: 'Grok Build' },
  ];
  if (space === 'gpt') return [
    { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna' },
    { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
    { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' },
    { id: 'gpt-5.5', label: 'GPT-5.5' },
  ];
  if (space === 'gemini') return [{ id: 'gemini-3-flash', label: 'Gemini 3 Flash' }, { id: 'gemini-3-pro', label: 'Gemini 3 Pro' }];
  if (space === 'claude') return [{ id: 'claude-opus-4-6', label: 'Claude Opus 4.6' }, { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' }];
  if (space === 'kimi') return [{ id: 'kimi-k3', label: 'Kimi K3' }, { id: 'kimi-k2.6', label: 'Kimi K2.6' }];
  if (space === 'deepseek') return [{ id: 'deepseek-chat', label: 'DeepSeek Chat' }, { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner' }];
  if (space === 'zai') return [{ id: 'glm-5.3-flash', label: 'GLM-5.3-Flash' }, { id: 'glm-5.3', label: 'GLM-5.3' }];
  if (space === 'alibaba') return [{ id: 'qwen3.8-flash', label: 'Qwen3.8 Flash' }, { id: 'qwen3-max', label: 'Qwen3 Max' }];
  return [];
}
