// ── objects/objectIntents.ts (v6.8.7.3 D8) — what Ty says about the objects he keeps ──
// Deterministic, one place. "Remember…" always means a memory (D2): anything that starts with it is never an object
// intent. "Keep" and "save" always mean the object; the memory side skips them (noticer.mjs mirrors `isObjectPhrase`).
//
//   keep    "keep this object", "save this object"                      → always
//           "keep ⟨name⟩", "save the ⟨name⟩"                              → when ⟨name⟩ is a replica on the stage
//           "keep", "save", "keep this", "save it"                        → only while a replica is expanded
//   recall  "show me my ⟨name⟩", "bring back my ⟨name⟩",
//           "show me the ⟨name⟩ I kept"                                   → { query, explicit }; `explicit` when the words
//           say it was kept or ask to bring it back. Otherwise the caller confirms with a find (a kept object matches)
//           before treating "show me my …" as a recall, since "show me my calendar" belongs to Show Me.
//   forget  "forget this object", "delete this object"                  → the one on the stage

export type ObjectIntent =
  | { kind: 'keep'; target: 'this' }
  | { kind: 'keep'; target: 'named'; name: string }
  | { kind: 'recall'; query: string; explicit: boolean }
  | { kind: 'forget'; target: 'this' };

export interface ObjectIntentContext {
  /** A replica is expanded on the stage: bare "save" / "keep" (and "keep this", "save it") mean it. */
  replicaExpanded?: boolean;
  /** Names TIA gave the replicas now on the stage: "keep ⟨name⟩" matches one of these. */
  stageNames?: readonly string[];
}

/** Lower case, plain quotes, no wake word / politeness / trailing punctuation. */
export function normalizeObjectText(raw: string): string {
  let t = String(raw ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/[.!?,;:\s]+$/, '');
  for (let i = 0; i < 3; i++) t = t.replace(/^(?:(?:hey|ok|okay)\s+)?tai[,.!\s]+/, '').replace(/^(?:ok|okay|alright|right)[,.!\s]+/, '').replace(/^(?:please|can you|could you|would you)\s+/, '');
  t = t.replace(/[,\s]+(?:please|for me|for later)$/, '').replace(/[.!?,;:\s]+$/, '');
  return t.trim();
}

const REMEMBER = /^(?:remember|don't forget|do not forget|dont forget|note)\b/;
/** "Remember…" (or "don't forget…", "note…"): always a memory, never an object. */
export const isRememberPhrase = (raw: string) => REMEMBER.test(normalizeObjectText(raw));

/** "Keep"/"save" idioms that are not about an object ("keep in mind…", "keep going", "save me a seat"). */
const NOT_AN_OBJECT = /^(?:keep|save)\s+(?:in mind|track|an eye|going|on|up|it up|quiet|calm|in touch|away|out|still|me|us|warm|it together|at it|doing|trying|working|telling|asking|reminding|thinking|that in mind|this in mind|it in mind|it short|it simple|it down|time|money|energy|face)\b/;
const KEEP_THIS = /^(?:keep|save)\s+(?:this|that|the|my)\s+(?:object|replica)$/;
const KEEP_BARE = /^(?:keep|save)(?:\s+(?:this|that|it|this one|that one|him|her))?$/;
const KEEP_NAMED = /^(?:keep|save)\s+(?:my\s+|the\s+|this\s+|that\s+)?(.{2,80})$/;
const RECALL = /^(?:show me|bring back|bring up|get back|show)\s+(?:my|the)\s+(.{2,80}?)(\s+(?:that\s+|which\s+)?i\s+(?:kept|saved))?$/;
const FORGET = /^(?:forget|delete|remove|discard)\s+(?:this|that|the)\s+(?:object|replica|kept object)$/;

const FILLER = new Set(['my', 'the', 'a', 'an', 'this', 'that', 'one', 'object', 'please']);
const stem = (w: string) => (w.length > 3 ? w.replace(/ies$/, 'y').replace(/(es|s)$/, '') : w);
const tokens = (s: string) => (s.toLowerCase().replace(/'/g, '').match(/[a-z0-9]+/g) ?? []).filter(w => !FILLER.has(w)).map(stem);
/** The stage name "keep ⟨words⟩" refers to: every spoken word is in that name. The fullest match wins. */
export function stageNameFor(words: string, stageNames: readonly string[] = []): string | null {
  const q = tokens(words);
  if (!q.length) return null;
  let best: { name: string; extra: number } | null = null;
  for (const name of stageNames) {
    const n = new Set(tokens(name));
    if (!q.every(w => n.has(w))) continue;
    const extra = n.size - q.length;
    if (!best || extra < best.extra) best = { name, extra };
  }
  return best?.name ?? null;
}

/** What Ty's words ask of a kept object, or null (then they are for something else: a memory, Show Me, chat). */
export function objectIntentOf(raw: string, ctx: ObjectIntentContext = {}): ObjectIntent | null {
  const t = normalizeObjectText(raw);
  if (!t || t.length > 160 || REMEMBER.test(t)) return null;
  if (KEEP_THIS.test(t)) return { kind: 'keep', target: 'this' };
  if (FORGET.test(t)) return { kind: 'forget', target: 'this' };
  if (KEEP_BARE.test(t)) return ctx.replicaExpanded ? { kind: 'keep', target: 'this' } : null;
  if (/^(?:keep|save)\b/.test(t)) {
    if (NOT_AN_OBJECT.test(t)) return null;
    const m = KEEP_NAMED.exec(t);
    const name = m ? stageNameFor(m[1]!, ctx.stageNames) : null;
    return name ? { kind: 'keep', target: 'named', name } : null;
  }
  const r = RECALL.exec(t);
  if (r) {
    const query = r[1]!.trim();
    if (!tokens(query).length) return null;
    return { kind: 'recall', query, explicit: Boolean(r[2]) || /^(?:bring back|get back)\b/.test(t) };
  }
  return null;
}

/**
 * Context-free: words the memory side must skip because they are about an object, now or once a replica is on the
 * stage. Every keep/save phrase (bar the idioms above), every recall and every forget phrase; never "remember…".
 * scripts/tai-store/noticer.mjs keeps a mirror of this rule (tests hold the two together).
 */
export function isObjectPhrase(raw: string): boolean {
  const t = normalizeObjectText(raw);
  if (!t || REMEMBER.test(t)) return false;
  if (objectIntentOf(t, { replicaExpanded: true })) return true;
  return /^(?:keep|save)\b/.test(t) && !NOT_AN_OBJECT.test(t);
}
