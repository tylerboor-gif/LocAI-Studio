// ── router/intents.ts (v6.8.5 M5) — the typed decision Apple's model makes for every turn ──
// Shared by the router, the Apple probe, the benchmark suites and the launcher's adaptation rules.
export const ROUTER_VERSION = 1;
export const INTENTS = Object.freeze([
  'small-talk', 'quick-fact', 'definition', 'math', 'unit-conversion', 'writing-help', 'summarize', 'advice', 'planning',
  'technical', 'music-studio', 'calendar', 'weather', 'news', 'locai-help', 'model-advice', 'memory', 'unknown',
] as const);
export type Intent = typeof INTENTS[number];
/** Intents Apple's model may answer directly by default. Adaptation and owner pins change this per intent. */
export const DEFAULT_FAST_SET: readonly Intent[] = Object.freeze(['small-talk', 'quick-fact', 'definition', 'math', 'unit-conversion', 'writing-help']);
export const REASONING_DEPTHS = Object.freeze(['light', 'moderate', 'deep'] as const);

/** The runtime schema sent to Apple's model (DynamicGenerationSchema): no fractional ordinals, no invented choices. */
export const ROUTER_SCHEMA = Object.freeze({
  name: 'TaiTurnRoute',
  fields: [
    { name: 'intent', kind: 'enum', choices: [...INTENTS], description: 'What the owner wants. Use unknown when unsure.' },
    { name: 'fast_lane_ok', kind: 'boolean', description: 'True only if a short, direct answer from a small on-device model is enough.' },
    { name: 'needs_fresh_information', kind: 'boolean', description: 'True if the answer depends on current events, today, prices, weather or live data.' },
    { name: 'reasoning_depth', kind: 'enum', choices: [...REASONING_DEPTHS], description: 'How much careful thought the answer needs.' },
    { name: 'needs_frontier', kind: 'boolean', description: 'True if only a frontier cloud model could answer well.' },
  ],
} as const);

export const ROUTER_INSTRUCTIONS = "You classify one message the owner said to TAI, LocAI's assistant. Return only the fields asked for. Do not answer the message. Choose intent \"unknown\" when unsure; never guess a different one.";

/* v6.8.7.3 Desk Lab rework (D11): while the Desk Lab runs and the owner lets TAI see the desk, the same decision gains
 * one field, and its instructions carry the desk's fact (senses/deskSense.ts deskFactLine). With the desk off the
 * schema and the instructions are exactly the ones above. */
export const DESK_LOOK_FIELD = Object.freeze({ name: 'needs_desk_look', kind: 'enum', choices: ['none', 'object', 'desk'],
  description: 'Does answering need a picture from the desk camera? object: the message is about the one object the owner is pointing at or holding. desk: it is about the things on the desk in general (which one, where, where to start, what is there). none: anything else, including questions the desk has nothing to do with.' } as const);
export const DESK_ROUTER_SCHEMA = Object.freeze({ name: ROUTER_SCHEMA.name, fields: [...ROUTER_SCHEMA.fields, DESK_LOOK_FIELD] } as const);
export const deskRouterInstructions = (factLine: string) => `${ROUTER_INSTRUCTIONS} ${factLine} Set needs_desk_look to "none" unless the message is about those objects or the desk.`;
/** The desk field of a typed decision: one of its three choices, or none for anything else. */
export function deskLookOf(values: unknown): 'none' | 'object' | 'desk' { const v = (values as Record<string, unknown> | null)?.needs_desk_look; return v === 'object' || v === 'desk' ? v : 'none'; }

export interface TypedRoute { intent: Intent; fast_lane_ok: boolean; needs_fresh_information: boolean; reasoning_depth: typeof REASONING_DEPTHS[number]; needs_frontier: boolean }

/** Strict validation of a typed decision. Apple's schema-constrained output should always pass; a fixture or a
 *  future model that does not is caught here, never trusted. */
export function validateTypedRoute(v: unknown): { ok: true; value: TypedRoute } | { ok: false; problems: string[] } {
  const problems: string[] = [], o = (v ?? {}) as Record<string, unknown>;
  if (!(INTENTS as readonly string[]).includes(String(o.intent))) problems.push(`intent "${String(o.intent)}" is not a choice`);
  for (const b of ['fast_lane_ok', 'needs_fresh_information', 'needs_frontier']) if (typeof o[b] !== 'boolean') problems.push(`${b} is not a boolean`);
  if (!(REASONING_DEPTHS as readonly string[]).includes(String(o.reasoning_depth))) problems.push(`reasoning_depth "${String(o.reasoning_depth)}" is not an ordinal level`);
  return problems.length ? { ok: false, problems } : { ok: true, value: o as unknown as TypedRoute };
}
