// ── scripts/tai-native/apple-tool-limits.mjs (v6.8.8.8 session 4, Gate R, rule 22) — Apple's tool route's limits, written once ──
// LocAI Senses takes tools for Apple's on-device model only within AppleToolCalls.swift's limits (AppleToolLimits,
// appleToolDecls): at most 8 tools, each a unique snake_case name and a description of 1 to 200 characters, at most 8
// arguments of kind string, enum (with choices) or boolean; at most 4 calls a turn; each result at most 1,500 characters;
// a per-call deadline of 500 ms to 30 s (10 s by default). Anything malformed is refused whole, never trimmed. The app
// (src/utils/tai/capabilities/appleTools.ts) and the stand-in (fixture-broker.mjs) read this file; a test holds it equal to
// the Swift constants, as apple-decide-kinds.mjs is held to decide's kinds.

export const APPLE_TOOL_LIMITS = Object.freeze({ maxTools: 8, maxDescriptionChars: 200, maxFields: 8, maxResultChars: 1500, maxCallsPerTurn: 4, defaultDeadlineMs: 10_000, minDeadlineMs: 500, maxDeadlineMs: 30_000 });
/** The argument kinds a tool may have. */
export const APPLE_TOOL_FIELD_KINDS = Object.freeze(['string', 'enum', 'boolean']);

/** A tool or argument name as Swift takes it: lowercase ASCII letters first, then lowercase letters, digits and _, at
 *  most 64. Pure. */
export const appleToolNameOk = (s) => typeof s === 'string' && s.length <= 64 && /^[a-z][a-z0-9_]*$/.test(s);

/** Why LocAI Senses would refuse these tool declarations, in its own words, or null (none, or all well formed). Pure. */
export function appleToolDeclsProblem(raw) {
  if (raw == null) return null;
  if (!Array.isArray(raw)) return 'tools must be a list.';
  if (raw.length > APPLE_TOOL_LIMITS.maxTools) return `At most ${APPLE_TOOL_LIMITS.maxTools} tools.`;
  const seen = new Set();
  for (const t of raw) {
    if (!t || typeof t !== 'object' || !appleToolNameOk(t.name) || seen.has(t.name)) return 'Every tool needs a unique snake_case name.';
    if (typeof t.description !== 'string' || !t.description || [...t.description].length > APPLE_TOOL_LIMITS.maxDescriptionChars) return `Tool ${t.name}: a description of 1–${APPLE_TOOL_LIMITS.maxDescriptionChars} characters.`;
    const fields = t.fields ?? [];
    if (!Array.isArray(fields)) return `Tool ${t.name}: every argument needs a name and kind.`;
    if (fields.length > APPLE_TOOL_LIMITS.maxFields) return `Tool ${t.name}: at most ${APPLE_TOOL_LIMITS.maxFields} arguments.`;
    for (const f of fields) {
      if (!f || typeof f !== 'object' || !appleToolNameOk(f.name) || !APPLE_TOOL_FIELD_KINDS.includes(f.kind)) return `Tool ${t.name}: every argument needs a name and kind.`;
      if (f.kind === 'enum' && !(Array.isArray(f.choices) && f.choices.length)) return `Tool ${t.name}: enum argument ${f.name} needs choices.`;
    }
    seen.add(t.name);
  }
  return null;
}
