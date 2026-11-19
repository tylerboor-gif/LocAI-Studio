// ── hubPlanContract.ts (v6.6.6.1 §5) — THE PLANNER OUTPUT CONTRACT ──────────
//
// ⚠️ THE LIVE DEFECT THIS FILE EXISTS TO CLOSE.
// The owner's real `a - b` self-heal attempt failed during planning because the
// paid Lead response contained no usable JSON object. Two things were wrong,
// and only one of them was the parser:
//
//   1. recovery was thinner than it needed to be; and
//   2. `planJob` told the owner "The Lead's reply is kept — open Plan text"
//      while throwing it away. `text` was destructured inside the `try`, so a
//      failed extraction lost the response that had just been paid for.
//
// A planning turn costs real money. Losing its output is not a parse error, it
// is a refund the owner never gets. So: recover deterministically, validate
// against the schema the production planner actually consumes, and when it
// still fails, PRESERVE EVERYTHING — the raw reply, the cost receipt, the exact
// problem — and stop. The owner decides whether to buy another turn.
//
// NO HIDDEN PAID RETRY (§5.4). Nothing in this module or its callers retries a
// provider call. `Retry planning` is an owner action with a price on it.


export const HUB_PLAN_SCHEMA_VERSION = 'locai-hub-plan-1';

// ── §5.2 — structured output, only where the transport really carries it ───

/** Pinned Gemini text routes can request native JSON on this production
 * transport. Other providers remain on strict prompts plus deterministic
 * recovery until their exact request shape is wired and qualified. */
import { fencedBlocks, balancedObjects } from './hubStructuredProtocol';
import {normalizeTaskExecutionRequirements,normalizeTaskExecutionIntent,type TaskExecutionRequirements} from './executionEnvironment';
import { profileFor } from './modelProfile';
import { exactContractFor } from '../data/exactModelContracts';

export const HUB_TRANSPORT_STRUCTURED_FIELDS: readonly string[] = ['Gemini generationConfig.responseMimeType', 'Gemini generationConfig.responseJsonSchema', 'xAI response_format.json_schema / Responses text.format'];
/** Verified pinned generateContent text routes. Rolling aliases are excluded. */
export const GEMINI_PLANNING_JSON_MODELS = new Set([
  'gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.1-pro-preview',
]);

/** JSON Schema leaves optional Hub fields open to avoid erasing task meaning. */
const ACCEPTANCE_CRITERIA_SCHEMA={type:'array',minItems:1,maxItems:24,items:{type:'object',properties:{id:{type:'string'},statement:{type:'string'},evidenceKind:{type:'string',enum:['structural','behavioral','persistence','runtime','network','content','quality','other']},verification:{type:'string'},required:{type:'boolean'},mechanism:{type:'string',enum:['host-script','reviewer','owner']},ownerDisclosure:{type:'string'},covers:{type:'array',items:{type:'integer'}}},required:['id','statement','evidenceKind','verification','required','mechanism'],additionalProperties:false}} as const;
/** v6.8.7.5 Gate 4 — what the finished page asks the host for (hubCapabilitySheet.ts readHostAbilities). Optional. */
const HOST_ABILITIES_SCHEMA={type:'object',properties:{saveState:{type:'boolean'},models:{type:'array',items:{type:'string'}},webSearch:{type:'boolean'},readFiles:{type:'boolean'}},additionalProperties:false} as const;
export const HUB_PLAN_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    acceptanceCriteria:ACCEPTANCE_CRITERIA_SCHEMA,
    tasks: { type: 'array', items: {
      type: 'object',
      properties: {
        requiredOutputTokens:{type:'integer',minimum:1},outputRequirementBasis:{type:'string'},title: { type: 'string' }, detail: { type: 'string' }, role: { type: 'string' },
        dependsOn: { type: 'array', items: { type: 'string' } },
      },
      required: ['title', 'detail', 'role'],
      additionalProperties: true,
    } },
  },
  required: ['tasks','acceptanceCriteria'],
  additionalProperties: true,
} as const;

/** xAI's strict JSON Schema includes every task field the Hub actually reads.
 * Optional fields remain optional, so a qualified native response cannot erase
 * ticket mapping, verification, or hosted-tool requirements from the plan. */
export const HUB_XAI_PLAN_SCHEMA = {
  type: 'object',
  properties: { goal: { type: 'string', minLength: 1 }, hostAbilities: HOST_ABILITIES_SCHEMA, acceptanceCriteria:ACCEPTANCE_CRITERIA_SCHEMA,tasks: { type: 'array', items: {
    type: 'object',
    properties: {
      requiredOutputTokens:{type:'integer',minimum:1},outputRequirementBasis:{type:'string'},title: { type: 'string' }, detail: { type: 'string' }, role: { type: 'string' },
      dependsOn: { type: 'array', items: { type: 'string' } },
      requiresAudio: { type: 'boolean' }, structuredOutput: { type: 'boolean' },
      ticketIds: { type: 'array', items: { type: 'string' } },
      claims: { type: 'array', items: { type: 'string' } },
      tools: { type: 'array', items: { type: 'string' } },
      recommendedTools: { type: 'array', items: { type: 'string' } },
      executionRequirements: {type:'object',properties:{shell:{type:'boolean'},python:{type:'boolean'},node:{type:'boolean'},filesystemRead:{type:'boolean'},filesystemWrite:{type:'boolean'},packageInstall:{type:'boolean'},persistentWorkspace:{type:'boolean'},artifactExport:{type:'boolean'},network:{type:'string',enum:['none','allowlist','provider-managed-ok']},mcp:{type:'boolean'}},additionalProperties:false},
      verify: { type: 'object', properties: {
        script: { type: 'string' }, projectFile: { type: 'string' }, contains: { type: 'string' },
        artifact: { type: 'string' }, interactiveWeb: { type: 'boolean' }, entry: { type: 'string' }, benchmark: { type: 'string' },
      }, additionalProperties: false },
    },
    required: ['title', 'detail', 'role'], additionalProperties: false,
  } } },
  required: ['tasks','acceptanceCriteria'], additionalProperties: false,
} as const;

export function canRequestNativePlanJson(provider: string, model: string): boolean {
  return (provider === 'gemini' && GEMINI_PLANNING_JSON_MODELS.has(model)
    && profileFor('gemini', model)?.tools.structuredOutput !== false)
    || (provider === 'xai' && model === 'grok-4.7' && exactContractFor('xai', model)?.structuredOutput === 'supported');
}

/** One exact-model planning contract; optional task fields remain available. */
export function xaiPlanResponseFormat(model: string): Record<string, unknown> | undefined {
  return canRequestNativePlanJson('xai', model) ? {
    type: 'json_schema', json_schema: { name: 'locai_hub_plan', strict: true, schema: HUB_XAI_PLAN_SCHEMA },
  } : undefined;
}

export interface StructuredOutputCapability {
  /** Whether the exact Hub transport can carry a provider-native schema. */
  native: boolean;
  /** How the planner must therefore ask for JSON. */
  strategy: 'native-schema' | 'strict-json-prompt';
  reason: string;
}

export function planStructuredOutputFor(provider: string, model: string): StructuredOutputCapability {
  if (canRequestNativePlanJson(provider, model)) {
    return {
      native: true,
      strategy: 'native-schema',
      reason: `The exact ${model} profile permits provider-native JSON schema output on Hub planning.`,
    };
  }
  return {
    native: false,
    strategy: 'strict-json-prompt',
    reason: 'This exact Hub planning route has no qualified native JSON response control. The planner asks for strict JSON and recovers it deterministically instead.',
  };
}

/** The instruction appended on every route, alongside native mode when present. */
export const STRICT_JSON_INSTRUCTION =
  /* v6.8.7.5 Gate 4 (instruction audit) — the reply rule reads as one sentence again; two unrelated notes had been
     spliced into the middle of it. */
  'Reply with ONE JSON object and nothing else. No prose before it, no prose after it, no commentary, '
  + 'no markdown fence, no trailing explanation. The first character of your reply must be "{" and the last must be "}". '
  + 'Declare executionRequirements only when this task needs hosted execution: shell/python/node/filesystemRead/filesystemWrite/packageInstall/artifactExport booleans and network none/allowlist/provider-managed-ok. Text-only, analysis, design, spec and CSS/file-authoring tasks omit it — LocAI native file tools write files without a hosted runtime. "The finished artifact must run offline / use no CDN" is an artifact acceptance requirement, never the network setting of the authoring task; native interactive-web entry/manifest/local-reference/JavaScript-parser/DOM checks omit executionRequirements, including on a separate Verify task. Use LocAI native verification in its detail. Only concrete hosted runtime commands need isolated execution. Add repair only after an observed defect, never an inevitable Verify and repair task. A packageInstall build needs network allowlist (bounded dependency retrieval), never none. Node/npm build tasks must explicitly require node, shell and packageInstall. '
  + 'Optional per-task recommendedTools lists capability/environment advice only (e.g. Hosted Shell, Node, package install); it never enables authority.';

// ── §5.3 — deterministic recovery ──────────────────────────────────────────

export type PlanRecoveryMethod =
  | 'direct'        // the whole reply was the object
  | 'fenced'        // inside a ```json fence
  | 'embedded'      // one balanced object among prose
  | 'unwrapped'     // a harmless wrapper such as {"plan": {...}}
  | 'salvaged'      // a bare "tasks": [...] with prose around it
  | 'near-json';    // trailing commas only, outside quoted values

/** Remove JSON trailing commas without changing any quoted value or task. */
export function normalizeNearPlanJson(input: string): string {
  let quoted = false, escaped = false, out = '';
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      out += c;
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
    } else if (c === '"') { quoted = true; out += c; }
    else if (c === ',' && /^\s*[}\]]/.test(input.slice(i + 1))) { /* harmless trailing comma */ }
    else out += c;
  }
  return out;
}

export type PlanRecovery =
  | { ok: true; value: Record<string, unknown>; method: PlanRecoveryMethod }
  | { ok: false; reason: string };

/* v6.8 §4.1 — fence and balanced-object scanning come from the ONE shared
   Hub structured boundary; this file keeps only the plan-specific unwrap,
   near-JSON and salvage steps that were qualified before it existed. */

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Wrappers that are transport noise rather than meaning. */
const HARMLESS_WRAPPERS = ['plan', 'result', 'output', 'response', 'data', 'json'];

function unwrap(value: Record<string, unknown>): Record<string, unknown> {
  let current = value;
  for (let depth = 0; depth < 4; depth++) {
    if (Array.isArray(current.tasks)) return current;
    const keys = Object.keys(current);
    const wrapper = keys.length === 1 && HARMLESS_WRAPPERS.includes(keys[0]) ? keys[0] : undefined;
    if (!wrapper) return current;
    const inner = current[wrapper];
    if (Array.isArray(inner)) return { tasks: inner };
    if (!isObject(inner)) return current;
    current = inner;
  }
  return current;
}

/**
 * §5.3 — recover a plan object from a reply, deterministically.
 *
 * ⚠️ IT NEVER INVENTS. Every branch below extracts text that the model actually
 * wrote. There is no branch that manufactures a task, infers one from prose, or
 * supplies a default plan, because a plan LocAI made up and attributed to a
 * paid Lead turn would be a lie with a receipt attached.
 */
export function recoverPlanJson(text: string): PlanRecovery {
  const source = (text ?? '').trim();
  if (!source) return { ok: false, reason: 'The Lead returned an empty reply.' };

  const attempt = (candidate: string, method: PlanRecoveryMethod): PlanRecovery | null => {
    let parsed: unknown;
    try { parsed = JSON.parse(candidate); } catch { return null; }
    /* `unwrapped` is reported whenever the tasks were not already at the top
       level of what parsed — a bare array, or a wrapper key. The method travels
       into the failure record, so it has to describe what actually happened
       rather than which branch found the text. */
    if (Array.isArray(parsed)) return { ok: true, value: { tasks: parsed }, method: 'unwrapped' };
    if (!isObject(parsed)) return null;
    const value = unwrap(parsed);
    const wasWrapped = value !== parsed;
    return { ok: true, value, method: wasWrapped ? 'unwrapped' : method };
  };

  // 1 — the whole reply.
  const direct = attempt(source, 'direct');
  if (direct && Array.isArray(direct.ok && direct.value.tasks)) return direct;

  /* v6.8 §4.2 — a reply that carries TWO different plans is not recovered by
     picking one. One distinct plan payload is unambiguous; more is a protocol
     failure the stage may spend its single bounded repair on. */
  const single = (candidates: string[], method: PlanRecoveryMethod): PlanRecovery | null => {
    const found = new Map<string, PlanRecovery & { ok: true }>();
    for (const c of candidates) {
      const r = attempt(c.trim(), method);
      if (r && r.ok && Array.isArray(r.value.tasks)) found.set(JSON.stringify(r.value), r);
    }
    if (found.size > 1) return { ok: false, reason: `The reply contained ${found.size} different plan payloads; LocAI will not choose between them.` };
    return found.size === 1 ? [...found.values()][0] : null;
  };

  // 2 — fenced blocks.
  const fenced = single(fencedBlocks(source), 'fenced');
  if (fenced) return fenced;

  // 3 — exactly one embedded balanced plan object among prose.
  const objects = balancedObjects(source);
  const embedded = single(objects, 'embedded');
  if (embedded) return embedded;

  // Deterministic zero-cost near-JSON recovery. Trailing commas do not carry
  // task meaning; require a real parsed tasks array after normalization.
  for (const candidate of [source, ...fencedBlocks(source), ...objects]) {
    const normalized = normalizeNearPlanJson(candidate);
    if (normalized !== candidate) {
      const r = attempt(normalized, 'near-json');
      if (r && r.ok && Array.isArray(r.value.tasks)) return r;
    }
  }

  // 4 — a bare `"tasks": [...]` with prose around it.
  const bare = /"tasks"\s*:\s*(\[[\s\S]*?\])\s*[},]/.exec(source);
  if (bare) {
    try {
      const tasks = JSON.parse(bare[1]);
      if (Array.isArray(tasks)) return { ok: true, value: { tasks }, method: 'salvaged' };
    } catch { /* fall through */ }
  }

  // 5 — a top-level array of task-shaped objects.
  const arrayMatch = /^\s*(\[[\s\S]*\])\s*$/.exec(source);
  if (arrayMatch) {
    const r = attempt(arrayMatch[1], 'unwrapped');
    if (r && r.ok && Array.isArray(r.value.tasks)) return r;
  }

  /* Something parsed, but it carried no tasks. That is a DIFFERENT failure from
     "no JSON at all" and the owner is told which, because the fixes differ. */
  if (direct?.ok || objects.some(o => attempt(o, 'embedded')?.ok)) {
    return { ok: false, reason: 'The Lead returned a JSON object, but it contained no `tasks` array.' };
  }
  return { ok: false, reason: 'The reply contained no JSON object.' };
}

/** Back-compat shim for callers that only want the object or a throw. */
export function extractPlanJson(text: string): { tasks?: Array<Record<string, unknown>> } {
  const r = recoverPlanJson(text);
  if (!r.ok) throw new Error(r.reason.replace(/^The reply/, 'the reply'));
  return r.value as { tasks?: Array<Record<string, unknown>> };
}

// ── §5.4 — validation against the production Hub plan schema ───────────────

export interface ValidatedPlanTask {
  title: string;
  detail: string;
  /** The role the task will ACTUALLY run as, after normalization. */
  role?: string;
  /**
   * ⚠️ v6.6.6.1 — WHAT THE LEAD ACTUALLY ASKED FOR.
   *
   * Set only when the Lead named a role that is not on this crew and LocAI
   * substituted the Lead. It is preserved structurally, not just mentioned in a
   * log line, because the owner must be able to see that the assignment on the
   * board is LocAI's rewrite rather than the model's request. A substitution
   * that leaves no trace makes an unsupported role look like the Lead was what
   * the model wanted all along.
   */
  requestedRole?: string;
  roleSubstituted?: boolean;
  dependsOn: string[];
  /** v6.6.6.1 §6 — release claim ids this task is declared to address. */
  claims?: string[];
  verify?: unknown;
  requiresAudio?: boolean;
  /** Work Queue Self-Heal scope served by this task. */
  ticketIds?: string[];
  /** v6.6.6.4 Gate F — provider-hosted tools this task depends on (e.g. webSearch). */
  tools?: string[];
  recommendedTools?: string[];
  executionRequirements?: TaskExecutionRequirements;
  /** v6.6.6.4 Gate F — the task needs provider-native structured output. */
  structuredOutput?: boolean;
  requiredOutputTokens?:number;
  outputRequirementBasis?:string;
}

/** §6 / role normalization — one durable record per substituted assignment. */
export interface RoleSubstitution {
  taskTitle: string;
  requestedRole: string;
  assignedRole: string;
  reason: string;
}

export interface PlanValidation {
  ok: boolean;
  /** Present when ok. */
  tasks?: ValidatedPlanTask[];
  /** Intent revision response carries the complete revised goal. */
  goal?: string;
  /** Blocking schema violations, as sentences. */
  problems: string[];
  /** Non-blocking corrections the owner must see before approving. */
  warnings: string[];
  /** Structured role substitutions, for diagnostics and evidence. */
  roleSubstitutions: RoleSubstitution[];
}

/** The production ceiling: a plan bigger than this is a runaway, not a plan. */
export const MAX_PLAN_TASKS = 40;

/**
 * §5.4 — validate BEFORE the state transition.
 *
 * The schema here is not aspirational: it is exactly what `planJob` goes on to
 * consume. A plan that passes this cannot produce a job whose tasks have no
 * titles or whose board is empty, which is what "the Lead returned no tasks"
 * used to mean in practice — a `planned` job with nothing on it.
 */
/** v6.8.3.1 C-03 — "Verify and repair X" / "Validate & fix X" → "Verify X" / "Validate X". */
export function neutralVerificationTitle(title: string): string {
  return title.replace(/\b(verify|verification|validate|validation|check|test)\s*(?:and|&|\+|\/)\s*(?:repair|fix)(?:es|s)?\b\s*/i, (_m, v: string) => `${v[0].toUpperCase()}${v.slice(1).toLowerCase()} `).replace(/\s+$/, '').replace(/\s{2,}/g, ' ');
}

export function validateHubPlan(
  value: unknown,
  opts: { roleIds: string[]; leadRoleId?: string; allowedTicketIds?: string[]; revision?: boolean },
): PlanValidation {
  const problems: string[] = [];
  const warnings: string[] = [];

  if (!isObject(value)) {
    return { ok: false, problems: ['The recovered plan is not a JSON object.'], warnings, roleSubstitutions: [] };
  }
  const goal = typeof value.goal === 'string' ? value.goal.trim() : undefined;
  if (opts.revision && !goal) problems.push('A revised plan must include its complete revised goal.');
  if (opts.revision && (!Array.isArray(value.acceptanceCriteria) || !value.acceptanceCriteria.length)) problems.push('A revised plan must include the complete acceptance criteria.');
  const raw = value.tasks;
  if (!Array.isArray(raw)) {
    return { ok: false, problems: ['The plan has no `tasks` array.'], warnings, roleSubstitutions: [] };
  }
  if (!raw.length) {
    return { ok: false, problems: ['The plan contains no tasks, so there is nothing to approve or run.'], warnings, roleSubstitutions: [] };
  }
  if (raw.length > MAX_PLAN_TASKS) {
    problems.push(`The plan contains ${raw.length} tasks; the production ceiling is ${MAX_PLAN_TASKS}.`);
  }

  const known = new Set(opts.roleIds);
  const tasks: ValidatedPlanTask[] = [];
  const roleSubstitutions: RoleSubstitution[] = [];
  raw.forEach((entry, i) => {
    const where = `task ${i + 1}`;
    if (!isObject(entry)) { problems.push(`${where} is not an object.`); return; }
    const title = typeof entry.title === 'string' ? entry.title.trim() : '';
    if (!title) { problems.push(`${where} has no title, so nothing on the board would name it.`); return; }
    if (entry.detail !== undefined && typeof entry.detail !== 'string') {
      problems.push(`${where} ("${title}") has a non-text detail.`);
      return;
    }
    const role = typeof entry.role === 'string' ? entry.role : undefined;
    const substituted = !!role && !known.has(role);
    if (substituted) {
      /* ⚠️ NOT A SILENT DEFAULT. The pre-v6.6.6.1 planner quietly reassigned an
         unknown role to the Lead and said nothing, so a plan the owner approved
         was not the plan the Lead wrote. It still falls back — refusing the
         whole turn over one bad role id would waste a paid response — but the
         substitution is RECORDED: the requested id survives on the task, a
         structured record goes to plan diagnostics, and the board says so
         before approval. LocAI may rewrite an unsupported assignment; it may
         never make that rewrite look like the model's own request. */
      roleSubstitutions.push({
        taskTitle: title,
        requestedRole: role!,
        assignedRole: opts.leadRoleId ?? '(lead)',
        reason: 'The Lead assigned this task to a role that is not on this crew.',
      });
      warnings.push(`${where} ("${title}") was assigned by the Lead to role "${role}", which is not on this crew. LocAI substituted the Lead; approve only if that is the assignment you want.`);
    }
    if(entry.requiredOutputTokens!==undefined&&(!Number.isSafeInteger(entry.requiredOutputTokens)||Number(entry.requiredOutputTokens)<1||typeof entry.outputRequirementBasis!=='string'||!entry.outputRequirementBasis.trim()||entry.outputRequirementBasis.length>1000))problems.push(`${where}: requiredOutputTokens needs a positive integer and justified outputRequirementBasis.`);
    const dependsOn = Array.isArray(entry.dependsOn)
      ? entry.dependsOn.filter((d): d is string => typeof d === 'string')
      : [];
    if (entry.dependsOn !== undefined && !Array.isArray(entry.dependsOn)) {
      warnings.push(`${where} ("${title}") declared dependsOn as something other than a list; it was ignored.`);
    }
    const claims = Array.isArray(entry.claims)
      ? [...new Set(entry.claims.filter((c): c is string => typeof c === 'string' && !!c.trim()).map(c => c.trim()))]
      : undefined;
    if (entry.claims !== undefined && !Array.isArray(entry.claims)) {
      warnings.push(`${where} ("${title}") declared claims as something other than a list; it was ignored.`);
    }
    const ticketIds = Array.isArray(entry.ticketIds)
      ? [...new Set(entry.ticketIds.filter((id): id is string => typeof id === 'string' && !!id.trim()).map(id => id.trim()))]
      : undefined;
    if (entry.ticketIds !== undefined && !Array.isArray(entry.ticketIds)) {
      problems.push(`${where} ("${title}") declared ticketIds as something other than a list.`);
    }
    if (opts.allowedTicketIds?.length) {
      if (!ticketIds?.length) problems.push(`${where} ("${title}") is Self-Heal work but maps to no selected ticket.`);
      const outside = (ticketIds ?? []).filter(id => !opts.allowedTicketIds!.includes(id));
      if (outside.length) problems.push(`${where} ("${title}") expands outside the Repair Bundle: ${outside.join(', ')}.`);
    }
    /* v6.8.3.1 C-03 — an unrun task never presumes a defect: "Verify and repair …" is planned as neutral verification;
       a targeted, accurately named repair is spawned only AFTER an observed failure (hubRepair). Self-Heal plans,
       whose repairs target observed tickets, keep their titles. */
    const plannedTitle = opts.allowedTicketIds?.length ? title : neutralVerificationTitle(title);
    if (plannedTitle !== title) warnings.push(`${where} ("${title}") presumed a defect before any check ran; planned as "${plannedTitle}". Repair is added only after an observed failure.`);
    tasks.push({
      title: plannedTitle.slice(0, 120),
      detail: typeof entry.detail === 'string' ? entry.detail : '',
      role: substituted ? opts.leadRoleId : (role ?? opts.leadRoleId),
      ...(substituted ? { requestedRole: role, roleSubstituted: true } : {}),
      dependsOn,
      ...(claims?.length ? { claims } : {}),
      ...(entry.requiredOutputTokens!==undefined?{requiredOutputTokens:Number(entry.requiredOutputTokens),outputRequirementBasis:String(entry.outputRequirementBasis)}:{}),
      verify: entry.verify,
      requiresAudio: entry.requiresAudio === true ? true : undefined,
      ...(ticketIds?.length ? { ticketIds } : {}),
      ...(Array.isArray(entry.tools) && entry.tools.some((x: unknown) => typeof x === 'string') ? { tools: [...new Set((entry.tools as unknown[]).filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim()))] } : {}),
      ...(Array.isArray(entry.recommendedTools)?{recommendedTools:[...new Set(entry.recommendedTools.filter((x):x is string=>typeof x==='string'&&x.length<120))]}:{}),
      ...(()=>{ /* v6.7.9.2 §3.2/§3.3 — deterministic semantic execution-intent normalization before approval; every change is a visible Plan correction. */
        const raw=normalizeTaskExecutionRequirements(entry.executionRequirements);if(!raw)return {};
        const n=normalizeTaskExecutionIntent({title:typeof entry.title==='string'?entry.title:undefined,detail:typeof entry.detail==='string'?entry.detail:undefined,requiredTools:Array.isArray(entry.tools)?entry.tools.filter((x:unknown):x is string=>typeof x==='string'):undefined,executionRequirements:raw});
        if(n.correction)warnings.push(n.correction);
        return n.requirements?{executionRequirements:n.requirements}:{};})(),
      ...(entry.structuredOutput === true ? { structuredOutput: true } : {}),
    });
  });

  if (opts.allowedTicketIds?.length) {
    const covered = new Set(tasks.flatMap(task => task.ticketIds ?? []));
    const omitted = opts.allowedTicketIds.filter(id => !covered.has(id));
    if (omitted.length) problems.push(`Self-Heal plan omits selected ticket${omitted.length === 1 ? '' : 's'}: ${omitted.join(', ')}. Every Repair Bundle ticket needs mapped work.`);
  }

  if (!tasks.length && !problems.length) {
    problems.push('No task in the plan survived validation.');
  }
  return { ok: problems.length === 0, tasks: problems.length ? undefined : tasks, goal, problems, warnings, roleSubstitutions };
}

// ── the durable failure record ─────────────────────────────────────────────

export interface PlanAttemptFailure {
  at: number;
  /** Where it broke. Each needs a different fix and they are never merged.
   *  v6.8 adds the acceptance/verifier protocol stages and the turn itself. */
  stage: 'no-json' | 'schema-invalid' | 'acceptance-invalid' | 'verifier-invalid' | 'turn-failed';
  /** Exact problems, as sentences the owner can act on. */
  problems: string[];
  warnings?: string[];
  roleSubstitutions?: RoleSubstitution[];
  /** ⚠️ THE PAID REPLY. Kept verbatim so the turn can be repaired by hand.
   *  For a verifier failure this is the Lead's plan; the verifier's own reply is `verifierResponse`. */
  rawResponse: string;
  rawChars: number;
  /** v6.8 §4.7 — the source-blind verifier reply that actually failed (bounded). */
  verifierResponse?: string;
  /** The receipt. What the failed planning attempt actually cost (every turn in it). */
  usd: number;
  provider: string;
  model: string;
  roleId: string;
  /** How far recovery got, when it got anywhere. */
  recoveryMethod?: PlanRecoveryMethod;
  strategy: StructuredOutputCapability['strategy'];
  /** What buying another turn would cost, so `Retry planning` is priced. */
  retryEstimate: { low: number; high: number };
  /** v6.8 §4.4 — the stage's single bounded repair turn. */
  repair?: { attempted: boolean; result: 'accepted' | 'rejected' | 'not-attempted'; firstProblems?: string[] };
  /** v6.8 §4.8 — whether a real Retry planning action exists for this failure, and if not, why. */
  retryable?: boolean;
  nonRetryableReason?: string;
  /** v6.8 §4.8 — a failed intent revision retries the SAME revision, not a fresh plan. */
  revisionInstruction?: string;
}

/** v6.8 §4.8 — missing `retryable` (records written before 6.8) means retryable, as the old UI assumed. */
export const planFailureRetryable = (f: PlanAttemptFailure): boolean => f.retryable !== false;

/** One sentence for the log and the board. */
export function describePlanFailure(f: PlanAttemptFailure): string {
  const head = f.stage === 'no-json'
    ? 'Planning failed: the Lead\'s reply contained no usable plan JSON.'
    : f.stage === 'schema-invalid'
      ? 'Planning failed: the Lead\'s reply was JSON, but it does not match the plan schema.'
      : f.stage === 'acceptance-invalid'
        ? 'Planning failed: the Lead\'s acceptance criteria do not match the Acceptance Contract schema.'
        : f.stage === 'verifier-invalid'
          ? 'Planning failed: the source-blind verifier\'s scripts could not be bound to the host-script criteria.'
          : 'Planning failed: a planning turn did not complete.';
  const repair = f.repair?.attempted ? ` One bounded repair turn was ${f.repair.result === 'accepted' ? 'accepted' : 'also rejected'}.` : '';
  const retry = planFailureRetryable(f) ? ' Nothing further was retried automatically; Retry planning is available.' : ` Retry is not available: ${f.nonRetryableReason ?? 'this failure cannot be retried as-is.'}`;
  return `${head} ${f.problems[0] ?? ''} The reply is kept in full (${f.rawChars.toLocaleString()} characters) `
    + `and the attempt cost $${f.usd.toFixed(4)}.${repair}${retry}`;
}
