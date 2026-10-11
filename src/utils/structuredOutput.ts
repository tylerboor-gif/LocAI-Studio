// ── Structured outputs (v4.5) ────────────────────────────────────────────────
//
// A "structured output" is you telling the model the SHAPE of the answer you
// want — a form to fill in rather than a paragraph to write — and the provider
// guaranteeing it comes back in that shape. Not "please reply in JSON" and
// hoping. Enforced.
//
// WHY THIS MODULE EXISTS. A schema is easy to write and easy to have rejected,
// and the rejections are unhelpful: a 400 that names the tool and nothing else.
// The rules below were compiled from xAI's own documentation on 12 Aug 2026
// (see docs/RESEARCH_providers_2026-08-15.md) and every one of them is a real
// 400 someone will otherwise hit:
//
//   · `additionalProperties` DEFAULTS TO FALSE and must be set true explicitly.
//   · Nullable is a TYPE ARRAY — {"type": ["string","null"]} — not a flag.
//   · `items` as an array is rejected. Use `prefixItems`.
//   · An empty `enum` or empty `anyOf` is rejected.
//   · A property schema of literal `true`/`false` is rejected.
//   · The root MUST be an object (or anyOf/oneOf where every branch is one).
//   · Regex is an ECMA-262 subset: no backreferences, no lookahead/lookbehind,
//     no word boundaries, no Unicode property escapes. `^`/`$` are implicit.
//   · Guaranteed ceilings: length 2,048 · items 256 · properties 64. Past
//     those, conformance degrades to "the model tries".
//
// buildSchema() cannot emit any of those mistakes. That is the point: the
// tutorial in Tips explains the rules, and this builder makes them unreachable.

import type { ProviderKey } from '../types';

export type FieldType = 'string' | 'number' | 'integer' | 'boolean' | 'enum' | 'string[]';

export interface SchemaField {
  /** Key in the returned object. Sanitised on the way in. */
  name: string;
  type: FieldType;
  /** Shown to the model. The single biggest lever on output quality. */
  description?: string;
  /** Absent from `required` when false — which is how a field becomes optional. */
  required: boolean;
  /** For 'enum': the permitted values. An empty list is a 400, so it is guarded. */
  options?: string[];
  /** Allows null in addition to the type. Emitted as a type array, not a flag. */
  nullable?: boolean;
}

export interface SchemaDraft {
  name: string;
  fields: SchemaField[];
}

/** Providers whose structured-output guarantee this app relies on. */
export const STRUCTURED_SUPPORT: Record<ProviderKey, boolean> = {
  xai: true,
  openai: true,
  gemini: true,
  /* ⚠️ v6.4.2 — THIS IS AN OPERATIONAL GATE, NOT A CAPABILITY CLAIM.
     `false` here means "LocAI does not offer the structured-output builder for
     this provider", which is not the same as "the provider cannot do it".
     Qwen3.8-Flash and GLM-5.3-Flash both document structured output through the
     OpenAI-compatible `response_format` this builder emits, so both are on.
     DeepSeek's Responses reference does not state it, so the control is off —
     but its Model Profile records `structuredOutput: 'unknown'`, and THAT is the
     value any capability display must read. See `capabilityState` in
     utils/modelProfile.ts and docs/V6_4_2_DISCREPANCIES D18. */
  alibaba: true,
  zai: true,
  deepseek: false,
  /* v5.1.0 — Anthropic shapes output through tool-use schemas rather than a
     `response_format` field. That is a real mechanism and it works, but it is
     NOT the one this app's structured-output builder emits, so claiming
     support here would produce a control that renders and then fails. Marked
     unsupported until the builder speaks tool-schema; same reasoning as Kimi's
     JSON mode below. */
  anthropic: false,
  // Kimi offers JSON mode, not schema-enforced outputs. Treated as unsupported
  // rather than half-supported: "it usually works" is not a guarantee, and
  // presenting it as one is exactly the confident-wrong-number failure.
  kimi: false,
};

const MAX_PROPERTIES = 64;      // guaranteed ceiling
const MAX_ENUM = 256;

/** Schema keys must be plain identifiers. Anything else gets normalised. */
export function safeKey(raw: string): string {
  const k = raw.trim().replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
  return k || 'field';
}

export interface SchemaProblem { level: 'error' | 'warning'; text: string; }

/**
 * Everything wrong with a draft, in the user's language rather than the
 * validator's. Errors would be rejected by the server; warnings would be
 * accepted but behave worse than expected.
 */
export function checkDraft(draft: SchemaDraft): SchemaProblem[] {
  const out: SchemaProblem[] = [];
  if (!draft.fields.length) {
    out.push({ level: 'error', text: 'Add at least one field — an empty shape has nothing to fill in.' });
  }
  if (draft.fields.length > MAX_PROPERTIES) {
    out.push({
      level: 'warning',
      text: `${draft.fields.length} fields. Past ${MAX_PROPERTIES} the guarantee weakens and the model starts approximating.`,
    });
  }
  const seen = new Set<string>();
  for (const f of draft.fields) {
    const key = safeKey(f.name);
    if (seen.has(key)) {
      out.push({ level: 'error', text: `Two fields are both called "${key}". Names have to be unique.` });
    }
    seen.add(key);
    if (f.type === 'enum') {
      const opts = (f.options ?? []).filter(Boolean);
      if (!opts.length) {
        out.push({ level: 'error', text: `"${key}" is a choice field with no choices in it. Add options or change the type.` });
      } else if (opts.length > MAX_ENUM) {
        out.push({ level: 'warning', text: `"${key}" has more than ${MAX_ENUM} options; only the first ${MAX_ENUM} are guaranteed.` });
      }
    }
    if (!f.description) {
      out.push({ level: 'warning', text: `"${key}" has no description. The model guesses what you meant — a sentence here is the cheapest quality win available.` });
    }
  }
  return out;
}

function fieldSchema(f: SchemaField): Record<string, unknown> {
  const base: Record<string, unknown> = {};
  if (f.description) base.description = f.description;

  if (f.type === 'enum') {
    const opts = (f.options ?? []).filter(Boolean).slice(0, MAX_ENUM);
    // An empty enum is a hard 400, so it degrades to a plain string instead of
    // emitting something the server will refuse.
    if (!opts.length) return { ...base, type: f.nullable ? ['string', 'null'] : 'string' };
    return { ...base, type: f.nullable ? ['string', 'null'] : 'string', enum: opts };
  }

  if (f.type === 'string[]') {
    // `items` must be a SCHEMA. `items` as an array is rejected outright.
    return { ...base, type: f.nullable ? ['array', 'null'] : 'array', items: { type: 'string' } };
  }

  const t = f.type === 'integer' ? 'integer' : f.type;
  return { ...base, type: f.nullable ? [t, 'null'] : t };
}

/**
 * Emit a valid schema. By construction this cannot produce any of the
 * documented rejection cases — the root is always an object,
 * `additionalProperties` is always stated, nullable is always a type array, and
 * arrays always carry an `items` schema.
 */
export function buildSchema(draft: SchemaDraft): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const f of draft.fields.slice(0, MAX_PROPERTIES)) {
    const key = safeKey(f.name);
    properties[key] = fieldSchema(f);
    if (f.required) required.push(key);
  }
  return {
    type: 'object',
    properties,
    required,
    // Stated explicitly. It defaults to false, and relying on a default that
    // surprises people is how this goes wrong quietly.
    additionalProperties: false,
  };
}

/** The `response_format` block, ready to drop into a request. */
export function responseFormat(draft: SchemaDraft): Record<string, unknown> {
  return {
    type: 'json_schema',
    json_schema: {
      name: safeKey(draft.name || 'response'),
      strict: true,
      schema: buildSchema(draft),
    },
  };
}

/** Pretty-printed, for the preview pane and for pasting into a prompt. */
export function schemaPreview(draft: SchemaDraft): string {
  return JSON.stringify(responseFormat(draft), null, 2);
}

/**
 * A plain-language instruction describing the same shape, for the composer.
 *
 * This is the fallback that makes the feature useful on Kimi and on any
 * provider where the schema cannot be enforced: the shape is stated in words
 * instead. Honest about the difference — words are a request, a schema is a
 * guarantee — and the Tips panel says so.
 */
export function promptFor(draft: SchemaDraft): string {
  const lines = draft.fields.map(f => {
    const key = safeKey(f.name);
    const opts = f.type === 'enum' && f.options?.length ? ` (one of: ${f.options.join(', ')})` : '';
    const arr = f.type === 'string[]' ? ' (a list of short strings)' : '';
    const opt = f.required ? '' : ' — optional';
    return `- ${key}: ${f.description || f.type}${opts}${arr}${opt}`;
  });
  return [
    'Reply with a single JSON object and nothing else — no preamble, no explanation, no markdown fences.',
    'It must contain exactly these keys:',
    ...lines,
  ].join('\n');
}

/** Templates. Starting from a working example beats starting from blank. */
export const SCHEMA_TEMPLATES: Array<{ id: string; label: string; hint: string; draft: SchemaDraft }> = [
  {
    id: 'verdict',
    label: 'Verdict',
    hint: 'A position plus how sure it is. What the Roundtable jury uses.',
    draft: {
      name: 'verdict',
      fields: [
        { name: 'verdict', type: 'string', required: true, description: 'Your position, in one sentence.' },
        { name: 'confidence', type: 'enum', required: true, options: ['low', 'medium', 'high'], description: 'How sure you are.' },
        { name: 'reasoning', type: 'string', required: true, description: 'Why, in two or three sentences.' },
      ],
    },
  },
  {
    id: 'extract',
    label: 'Pull out facts',
    hint: 'Turn a messy document into tidy fields.',
    draft: {
      name: 'extraction',
      fields: [
        { name: 'title', type: 'string', required: true, description: 'The document title.' },
        { name: 'date', type: 'string', required: false, nullable: true, description: 'Date in YYYY-MM-DD, or null if there is not one.' },
        { name: 'people', type: 'string[]', required: true, description: 'Every person named.' },
        { name: 'summary', type: 'string', required: true, description: 'Two sentences, plain language.' },
      ],
    },
  },
  {
    id: 'rank',
    label: 'Score something',
    hint: 'A number, a label and a reason — good for comparisons.',
    draft: {
      name: 'score',
      fields: [
        { name: 'score', type: 'integer', required: true, description: 'A whole number from 1 to 10.' },
        { name: 'label', type: 'enum', required: true, options: ['poor', 'fair', 'good', 'excellent'], description: 'The band that score falls in.' },
        { name: 'reason', type: 'string', required: true, description: 'One sentence saying why.' },
      ],
    },
  },
];

export function emptyDraft(): SchemaDraft {
  return {
    name: 'response',
    fields: [{ name: 'answer', type: 'string', required: true, description: '' }],
  };
}
