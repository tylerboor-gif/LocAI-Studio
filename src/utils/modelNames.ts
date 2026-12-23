// ── modelNames.ts (v6.8.8.12 session 1, A1) — which model a few words name ──
//
// The matching alone: the caller hands over the list of models (modelDiscovery.ts pendingDiscoveries), and nothing is
// imported here. Cause: TIA's web lookup and her Hub intake reached this through analyst/live.ts, which also gathers facts
// and reads job history, so asking "does this sentence name a new model?" brought the Hub's engine into her mind's bundle.

/** What a name is matched against: a model's id, and its display name where one is known. */
export interface NamedModel { model: string; facts?: { displayName?: string } }

/** Letters and digits only, in lower case: "GPT-6.2 Sol" and "gpt 6.2 sol" are one name. */
export const squash = (t: string): string => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');

const shown = (d: NamedModel): string => d.facts?.displayName || d.model;

/** Which model Ty meant, by name: an exact id or display name first, then one containing his words. */
export function resolveModelName<M extends NamedModel>(name: string, list: readonly M[]): { model: M } | { choices: string[] } {
  const q = squash(name);
  if (q.length < 2) return { choices: list.map(shown).slice(0, 8) };
  const exact = list.filter(d => squash(d.model) === q || squash(d.facts?.displayName ?? '') === q);
  if (exact.length === 1) return { model: exact[0]! };
  const near = (exact.length ? exact : list.filter(d => squash(d.model).includes(q) || squash(d.facts?.displayName ?? '').includes(q)));
  if (!near.length) { const said = modelNamedIn(name, list); if (said) return { model: said }; }
  return near.length === 1 ? { model: near[0]! } : { choices: (near.length ? near : list).map(shown).slice(0, 8) };
}

/* v6.8.8.12 s1 (A4): people say "Opus 5.6" and "Astra 6.3", not "Claude Opus 5.6" and "GPT-6.3 Astra". A name also counts when its
   own words are all there without the maker's, in any order: its version (which must have a point, so "4 neon lights" names
   nothing) and at least one word of four letters or more. */
const MAKERS = new Set(['claude', 'gemini', 'gpt', 'anthropic', 'openai', 'google']);
const wordsOf = (t: string): string[] => String(t ?? '').toLowerCase().replace(/(\d)-(?=\d)/g, '$1.').split(/[^a-z0-9.]+/).map(w => w.replace(/^\.+|\.+$/g, '')).filter(Boolean);
function shortNameIn(words: ReadonlySet<string>, name: string): boolean {
  const own = wordsOf(name).filter(w => !MAKERS.has(w));
  return own.some(w => /^\d+\.\d+$/.test(w)) && own.some(w => /^[a-z]{4,}$/.test(w)) && own.every(w => words.has(w));
}

/** v6.8.8.1 B7: the one model of the list that a message names (its id or its display name, compared without case, spaces or
 *  punctuation, at least 4 characters), or null when none or more than one is named. */
export function modelNamedIn<M extends NamedModel>(text: string, list: readonly M[]): M | null {
  const t = squash(text), words = new Set(wordsOf(text));
  const hits = list.filter(d => [d.model, d.facts?.displayName ?? ''].some(n => { const s = squash(n); return s.length >= 4 && (t.includes(s) || shortNameIn(words, n)); }));
  return hits.length === 1 ? hits[0]! : null;
}
