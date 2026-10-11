/**
 * v6.8.0 Lane A §4.1–4.7 — THE ONE HUB MODEL-STRUCTURE BOUNDARY.
 *
 * Every Hub model turn that must return machine-readable protocol data
 * (initial planning, intent revision, the source-blind verifier, and the
 * reviewer/closing verdicts adjacent to them) crosses this boundary:
 *
 *   provider reply
 *     → provider-native JSON mode where the exact adapter already supports it
 *     → bounded normalization (this file)
 *     → strict schema validation (the stage's own validator)
 *     → deterministic host binding (e.g. host-owned criterion identity)
 *     → at most ONE bounded repair turn
 *     → atomic commit OR one truthful failure
 *
 * ⚠️ NORMALIZATION NEVER INVENTS. It removes presentation/transport noise that
 * is unambiguous — surrounding whitespace, one Markdown fence, harmless prose
 * around exactly one payload. It never adds braces, never picks between two
 * competing payloads, never rewrites values, and never supplies IDs,
 * permissions or spend. Anything it cannot recover unambiguously is a
 * validation failure the stage may spend its single repair on.
 *
 * Before v6.8 the source-blind verifier parsed its reply with an anchored
 * `^```…```$` regex: a correctly fenced payload followed by one trailing
 * sentence reached JSON.parse with the fence intact and killed planning with
 * "Unexpected token '`'". That is the owner-smoke Failure B this file closes.
 */

export type StructuredNormalization = 'raw' | 'fenced' | 'embedded';
export type StructuredFailurePhase = 'empty' | 'oversize' | 'no-json' | 'ambiguous' | 'malformed';

export type StructuredParse =
  | { ok: true; value: Record<string, unknown>; normalization: StructuredNormalization }
  | { ok: false; phase: StructuredFailurePhase; reason: string };

/** Hard size bound for one protocol reply. A plan is small; a reply larger than this is not a protocol payload. */
export const STRUCTURED_REPLY_MAX_CHARS = 200_000;
/** How much of a failing reply is retained on the job for diagnosis. */
export const PROTOCOL_RAW_KEEP = 24_000;
/** How much of the failing reply is handed back to the model for its one repair. */
export const PROTOCOL_REPAIR_ECHO = 12_000;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Every fenced block in order. Accepts ```json, ```jsonc and bare ``` fences.
 * A fence that is never closed is NOT returned here (a truncated reply is not
 * an unambiguous payload); the embedded-object pass may still find a complete
 * object inside it.
 */
export function fencedBlocks(text: string): string[] {
  const out: string[] = [];
  const re = /```[ \t]*(?:json|jsonc|JSON)?[ \t]*\r?\n?([\s\S]*?)\r?\n?[ \t]*```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(m[1]);
  return out;
}

/**
 * Every TOP-LEVEL balanced `{…}` span, respecting JSON double-quoted strings
 * and escapes. Single quotes are deliberately NOT string delimiters: they are
 * not JSON, and treating an apostrophe in surrounding prose ("Here's the
 * plan") as an opening quote used to hide the payload entirely.
 */
export function balancedObjects(text: string): string[] {
  const out: string[] = [];
  let depth = 0, start = -1, inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === '\\') { i++; continue; }
      if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { if (depth > 0) inStr = true; continue; }
    if (c === '{') { if (depth === 0) start = i; depth++; continue; }
    if (c === '}' && depth > 0) {
      depth--;
      if (depth === 0 && start >= 0) { out.push(text.slice(start, i + 1)); start = -1; }
    }
  }
  return out;
}

function tryObject(candidate: string): { value?: Record<string, unknown>; error?: string } {
  try {
    const parsed: unknown = JSON.parse(candidate);
    return isObject(parsed) ? { value: parsed } : { error: 'the payload is JSON but not an object' };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** Distinct by canonical serialization: the same payload repeated is not a competing payload. */
function distinct(values: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const seen = new Map<string, Record<string, unknown>>();
  for (const v of values) seen.set(JSON.stringify(v), v);
  return [...seen.values()];
}

/**
 * Recover exactly one JSON object from a model reply, or explain precisely why not.
 *
 * `accept` narrows which parsed objects count as THIS stage's payload (e.g. "has a
 * scripts array"). It is used only to tell the payload apart from incidental JSON
 * in prose; it never edits a value.
 */
export function normalizeStructuredJson(
  text: string,
  opts: { maxChars?: number; accept?: (value: Record<string, unknown>) => boolean } = {},
): StructuredParse {
  const max = opts.maxChars ?? STRUCTURED_REPLY_MAX_CHARS;
  const accept = opts.accept ?? (() => true);
  const source = String(text ?? '').trim();
  if (!source) return { ok: false, phase: 'empty', reason: 'The reply was empty.' };
  if (source.length > max) return { ok: false, phase: 'oversize', reason: `The reply exceeds the bounded ${max.toLocaleString()}-character protocol envelope.` };

  // 1 — the whole reply.
  const whole = tryObject(source);
  if (whole.value && accept(whole.value)) return { ok: true, value: whole.value, normalization: 'raw' };

  // 2 — fenced payloads. One distinct accepted payload is unambiguous; more is a choice LocAI will not make.
  const fenced = distinct(fencedBlocks(source).map(b => tryObject(b.trim()).value).filter((v): v is Record<string, unknown> => !!v && accept(v)));
  if (fenced.length === 1) return { ok: true, value: fenced[0], normalization: 'fenced' };
  if (fenced.length > 1) return { ok: false, phase: 'ambiguous', reason: `The reply contained ${fenced.length} different fenced JSON payloads; LocAI will not choose between them.` };

  // 3 — exactly one accepted top-level object surrounded by prose.
  const embedded = distinct(balancedObjects(source).map(o => tryObject(o).value).filter((v): v is Record<string, unknown> => !!v && accept(v)));
  if (embedded.length === 1) return { ok: true, value: embedded[0], normalization: 'embedded' };
  if (embedded.length > 1) return { ok: false, phase: 'ambiguous', reason: `The reply contained ${embedded.length} different JSON objects; LocAI will not choose between them.` };

  // Nothing acceptable. Say whether it was malformed JSON or no JSON at all — the fixes differ.
  if (whole.value) return { ok: false, phase: 'malformed', reason: 'The reply was a JSON object, but not the expected protocol payload.' };
  if (source.includes('{')) {
    const firstError = tryObject(fencedBlocks(source)[0]?.trim() ?? balancedObjects(source)[0] ?? source).error ?? whole.error;
    return { ok: false, phase: 'malformed', reason: `The reply contained JSON-like text that is not valid JSON${firstError ? ` (${firstError.slice(0, 160)})` : ''}.` };
  }
  return { ok: false, phase: 'no-json', reason: 'The reply contained no JSON object.' };
}

/** Throwing convenience for callers whose stage-level catch already owns the failure path. */
export function parseStructuredObject(text: string, accept?: (value: Record<string, unknown>) => boolean): { value: Record<string, unknown>; normalization: StructuredNormalization } {
  const r = normalizeStructuredJson(text, { accept });
  if (!r.ok) throw new StructuredProtocolError('normalize', r.reason);
  return { value: r.value, normalization: r.normalization };
}

// ── Stage failures ──────────────────────────────────────────────────────────

/** Where in the boundary a protocol reply was rejected. */
export type ProtocolPhase = 'normalize' | 'schema' | 'binding';

/** A protocol-level rejection (as opposed to transport, abort, or authority failures). */
export class StructuredProtocolError extends Error {
  constructor(readonly phase: ProtocolPhase, message: string) {
    super(message);
    this.name = 'StructuredProtocolError';
  }
}

export const isProtocolError = (e: unknown): e is StructuredProtocolError => e instanceof StructuredProtocolError;

/** Wrap a stage validator so its throws are classified as schema/binding failures. */
export function asProtocolPhase<T>(phase: ProtocolPhase, fn: () => T): T {
  try { return fn(); }
  catch (e) {
    if (isProtocolError(e)) throw e;
    throw new StructuredProtocolError(phase, e instanceof Error ? e.message : String(e));
  }
}

// ── Diagnostics: the reply that actually failed is preserved ───────────────

export type ProtocolStage = 'plan' | 'revision' | 'verifier';

/**
 * One paid protocol turn, success or failure. Persisted on the job as soon as
 * the turn returns, so a later throw cannot lose it, and exported by Hub
 * diagnostics (metadata always; the response body only on content opt-in,
 * through the same `redactDeep` boundary as every other field).
 */
export interface HubProtocolAttempt {
  id: string;
  at: number;
  stage: ProtocolStage;
  attempt: 'initial' | 'repair';
  provider: string;
  model: string;
  roleId: string;
  usd: number;
  economicRequestIds?: string[];
  providerRequestIds?: string[];
  /** `accepted` when the reply passed every phase it reached. */
  outcome: 'accepted' | 'rejected';
  phase?: ProtocolPhase;
  normalization?: StructuredNormalization | string;
  error?: string;
  /** Whether this rejected reply was followed by the stage's one repair turn. */
  repairAttempted?: boolean;
  repairResult?: 'accepted' | 'rejected' | 'not-attempted';
  /** v6.8 — verifier turns: the frozen host-criterion order contract the prompt was built from. */
  verifierOrder?: { count: number; fingerprint: string };
  rawChars: number;
  rawResponse: string;
}

export const PROTOCOL_ATTEMPTS_KEEP = 24;

export function protocolAttemptRecord(a: Omit<HubProtocolAttempt, 'id' | 'at' | 'rawChars' | 'rawResponse'> & { raw: string }): HubProtocolAttempt {
  const { raw, ...rest } = a;
  return {
    ...rest,
    id: `pa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    at: Date.now(),
    rawChars: raw.length,
    rawResponse: raw.length > PROTOCOL_RAW_KEEP ? `${raw.slice(0, PROTOCOL_RAW_KEEP)}\n…[${(raw.length - PROTOCOL_RAW_KEEP).toLocaleString()} characters not retained]` : raw,
  };
}

// ── The one bounded repair ──────────────────────────────────────────────────

/**
 * The repair turn's user message. It carries ONLY: the stage's original
 * protocol expectation, the exact validation error, and the model's own
 * rejected reply (bounded). No application state beyond what the stage's
 * expectation already contains.
 */
export function protocolRepairPrompt(a: { stage: ProtocolStage; expectation: string; error: string; previous: string }): string {
  const prev = a.previous.length > PROTOCOL_REPAIR_ECHO ? `${a.previous.slice(0, PROTOCOL_REPAIR_ECHO)}\n…[truncated]` : a.previous;
  return [
    `PROTOCOL REPAIR — your previous ${a.stage === 'verifier' ? 'verifier' : 'planning'} reply could not be accepted by LocAI.`,
    `Validation error: ${a.error}`,
    'Return the corrected COMPLETE payload as ONE JSON object and nothing else: no Markdown fence, no prose before or after it.',
    'Keep the meaning of your previous reply; change only what is needed to satisfy the protocol below.',
    '',
    'PROTOCOL EXPECTATION:',
    a.expectation,
    '',
    'YOUR PREVIOUS REPLY:',
    prev,
  ].join('\n');
}

/** Owner-facing one-liner for a rejected protocol turn. */
export function describeProtocolFailure(stage: ProtocolStage, phase: ProtocolPhase | 'transport', error: string): string {
  const who = stage === 'verifier' ? 'The source-blind verifier' : stage === 'revision' ? 'The Lead (plan revision)' : 'The Lead';
  const what = phase === 'normalize' ? 'returned a reply LocAI could not read as one JSON payload'
    : phase === 'schema' ? 'returned JSON that does not match the protocol'
      : phase === 'binding' ? 'returned verifier scripts that could not be bound to the approved criteria'
        : 'did not complete the turn';
  return `${who} ${what}: ${error}`;
}
