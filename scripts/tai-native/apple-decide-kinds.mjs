// v6.8.8.7 session 5 (F2): the one list of field kinds LocAI Senses' `decide` accepts (scripts/tai-native/Senses/
// AppleModelModule.swift, case "decide": a field of any other kind fails the whole call as `invalid`). Every schema LocAI
// sends to `decide` is held to it by test, and the stand-ins (the fixture broker, the probe tests' launchers) refuse what
// Senses refuses through `decideSchemaProblem`. A number is asked as a string and parsed by LocAI.

/** The kinds Senses accepts. */
export const APPLE_DECIDE_KINDS = Object.freeze(['enum', 'boolean', 'string']);
/** At most this many fields in one schema. */
export const APPLE_DECIDE_MAX_FIELDS = 16;

/** Why Senses would refuse this schema, in its own words, or null when it would take it. Pure. */
export function decideSchemaProblem(schema) {
  if (!schema || typeof schema.name !== 'string' || !Array.isArray(schema.fields) || !schema.fields.length || schema.fields.length > APPLE_DECIDE_MAX_FIELDS) return 'decide needs a prompt and a schema {name, fields[1–16]}.';
  if (schema.fields.some((f) => !f || typeof f.name !== 'string' || !APPLE_DECIDE_KINDS.includes(f.kind) || (f.kind === 'enum' && !(Array.isArray(f.choices) && f.choices.length)))) return 'Every schema field needs a name and kind; enums need choices.';
  return null;
}
