// ── scripts/tai-store/memoryTags.mjs (v6.8.8.11 s4, Gate A) — labels and links, the pure rules ──
//
// Each memory carries up to five short topic labels ("studio", "park-rdu"), written when it is saved, so finding it later is
// a lookup and not a guess. This file holds the rules and no database: how a label is written (normalizeLabels), the labels
// LocAI gives a memory nobody labelled (extractFallbackLabels), when two labels are the same topic said two ways
// (labelStem, synonymsOf) and when two memories belong together (linkStrength). memory.mjs keeps the rows.

export const LABELS_MAX = 5, LABEL_CHARS = 32, LABEL_MIN_CHARS = 2;
/** A memory has at most this many links, and LocAI adds at most this many of its own when a memory is saved. */
export const LINKS_MAX = 6, AUTO_LINKS_MAX = 3;
/** Two memories that share one label are linked only when their words are alike as well, by at least this (wordSimilarity). */
export const LINK_SIMILARITY = 0.34;

/** Grammar and her and his names: never a topic. */
const LABEL_STOP = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from', 'had', 'has', 'have', 'he', 'her', 'his', 'i', 'in', 'is', 'it', 'its', 'me', 'my', 'no', 'not', 'of', 'on', 'or', 'our', 'she', 'so', 'some', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'to', 'us', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who', 'why', 'how', 'will', 'with', 'you', 'your',
  'ty', 'tia', 'tai', 'owner', 'boss', 'none', 'null', 'other', 'misc', 'general', 'various']);
/** Words a sentence about him is built from, which name no topic: left out of the labels LocAI makes by itself. A label
 *  he or the model writes is not held to this list. */
const NOT_TOPIC = new Set(['about', 'above', 'across', 'added', 'after', 'again', 'ago', 'agreed', 'all', 'almost', 'along', 'already', 'also', 'always', 'another', 'any', 'anything', 'around', 'asked', 'away', 'back', 'been', 'before', 'being', 'below', 'best', 'better', 'between', 'big', 'both', 'bought', 'bring', 'build', 'building', 'built', 'came', 'can', 'chose', 'come', 'committed', 'compared', 'corrected', 'could', 'currently', 'decided', 'did', 'does', 'doing', 'done', 'down', 'during', 'each', 'early', 'easy', 'either', 'else', 'enough', 'even', 'every', 'everything', 'fact', 'feel', 'few', 'find', 'finish', 'finished', 'finishing', 'first', 'found', 'gave', 'get', 'gets', 'getting', 'give', 'goes', 'going', 'good', 'got', 'great', 'happy', 'hard', 'hates', 'help', 'here', 'high', 'instead', 'into', 'just', 'keep', 'keeps', 'kept', 'kind', 'know', 'knows', 'known', 'last', 'later', 'left', 'less', 'let', 'like', 'liked', 'likes', 'little', 'live', 'long', 'look', 'looking', 'looks', 'lot', 'low', 'loves', 'made', 'make', 'makes', 'making', 'many', 'may', 'maybe', 'mentioned', 'might', 'mine', 'more', 'most', 'moved', 'moving', 'much', 'must', 'myself', 'name', 'named', 'near', 'need', 'needs', 'never', 'new', 'next', 'nice', 'note', 'nothing', 'now', 'off', 'often', 'okay', 'old', 'once', 'one', 'only', 'onto', 'open', 'out', 'over', 'own', 'part', 'people', 'person', 'planned', 'planning', 'plans', 'point', 'prefer', 'preference', 'preferred', 'prefers', 'preferring', 'probably', 'put', 'puts', 'quite', 'rather', 'ready', 'really', 'right', 'said', 'same', 'saved', 'say', 'says', 'see', 'seen', 'set', 'sets', 'settled', 'several', 'shall', 'should', 'side', 'since', 'small', 'something', 'sometimes', 'soon', 'sort', 'sorted', 'start', 'started', 'starting', 'still', 'stuff', 'such', 'sure', 'take', 'takes', 'talk', 'talked', 'talking', 'discuss', 'discussed', 'spoke', 'decide', 'remember', 'earlier', 'previous', 'recent', 'session', 'tell', 'than', 'thing', 'things', 'think', 'thinks', 'through', 'time', 'times', 'today', 'together', 'told', 'tomorrow', 'tonight', 'too', 'took', 'toward', 'tried', 'try', 'trying', 'turn', 'two', 'three', 'under', 'until', 'use', 'used', 'uses', 'using', 'usually', 'very', 'want', 'wanted', 'wants', 'way', 'week', 'weeks', 'day', 'days', 'month', 'months', 'year', 'years', 'well', 'went', 'while', 'whole', 'within', 'without', 'work', 'worked', 'working', 'works', 'would', 'yes', 'yesterday', 'yet', 'gb', 'mb', 'tb', 'am', 'pm', 'conversation', 'conversations', 'chat', 'summary', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec']);
/** The store's own filing words (noticer.mjs categories): how a memory is filed, never what it is about. */
const FILING = new Set(['about-you', 'preference', 'project', 'decision', 'commitment', 'date', 'other-person', 'small-talk', 'one-off-question', 'one-off-request', 'passing-remark', 'other']);

/** One label as it is stored: lower case, no #, words joined by single hyphens, grammar and names off its ends. '' when
 *  nothing is left. Pure. */
export function normalizeLabel(raw) {
  if (typeof raw !== 'string') return '';
  const parts = raw.normalize('NFKC').toLowerCase().replace(/['’]s\b/g, '').replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  while (parts.length && LABEL_STOP.has(parts[0])) parts.shift();
  while (parts.length && LABEL_STOP.has(parts.at(-1))) parts.pop();
  let out = parts.join('-');
  if (out.length > LABEL_CHARS) { const cut = out.slice(0, LABEL_CHARS + 1), at = cut.lastIndexOf('-'); out = at >= LABEL_MIN_CHARS ? cut.slice(0, at) : out.slice(0, LABEL_CHARS); }
  return out.length >= LABEL_MIN_CHARS && !/^\d+$/.test(out) ? out : '';
}
/** A list of labels (or one comma-separated string, as a model gives them) as they are stored: each once, at most five. Pure. */
export function normalizeLabels(input) {
  const list = Array.isArray(input) ? input : typeof input === 'string' ? input.split(/[,;\n]|\s(?=#)/) : [];
  return [...new Set(list.map(normalizeLabel).filter(Boolean))].slice(0, LABELS_MAX);
}

/** A word's form for comparing, singular and plural alike ("monitors", "studies", "shelves", "movies" and "movie"). A key,
 *  never shown. Pure. */
export function singular(w) {
  if (w.length <= 3 || /(?:ss|us|is)$/.test(w)) return w;
  if (/ie$/.test(w)) return `${w.slice(0, -2)}y`;
  if (/fe$/.test(w)) return w.slice(0, -1);
  if (/ies$/.test(w) && w.length > 4) return `${w.slice(0, -3)}y`;
  if (/ves$/.test(w)) return `${w.slice(0, -3)}f`;
  if (/(?:s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
  return w.replace(/s$/, '');
}
/** What two spellings of one topic have in common: "Mac-Books", "macbook" and "mac-book" give the same stem. Pure. */
export const labelStem = (label) => String(label).split('-').map(singular).join('');
/** A list of labels as topics, each once. Pure. */
export const stemsOf = (labels) => [...new Set((labels ?? []).map(labelStem))];

/**
 * Labels for a memory nobody labelled: two to four topic words from its subject, then its own words (names and words with
 * a digit first, then the ones said most). `content`: the words Apple's tagger called nouns, names or adjectives, when it
 * has read the memory; then only those count. Pure.
 */
export function extractFallbackLabels({ text = '', subject = null, category = null, kind = null } = {}, { content = null } = {}) {
  const tagged = content?.length ? new Set(content.map(w => singular(String(w).toLowerCase()))) : null;
  const score = new Map(); let at = 0;
  // A name of several words is one topic ("Logic Pro", "Mackie Thump Pro"): words with a capital that stand together. A title
  // capitalises every word, so in the subject a word counts as part of a name only when the text has that name.
  const NAME = /\p{Lu}[\p{L}\p{N}'’-]*(?: \p{Lu}[\p{L}\p{N}'’-]*){1,3}/u, WORD = /[\p{L}\p{N}][\p{L}\p{N}.'’-]*[\p{L}\p{N}]/u;
  const plain = (w) => !w || NOT_TOPIC.has(w) || LABEL_STOP.has(w);
  const nameOf = (raw) => { const ws = raw.split(' ').filter(w => !plain(normalizeLabel(w))); return normalizeLabel(ws.join(' ')); };
  const names = [...String(text).matchAll(new RegExp(NAME, 'gu'))].map(m => nameOf(m[0])).filter(n => n.includes('-'));
  const read = (s, weight, opens) => {
    for (const m of String(s ?? '').matchAll(weight === 1 ? new RegExp(`${NAME.source}|${WORD.source}`, 'gu') : new RegExp(WORD, 'gu'))) {
      const raw = m[0], one = raw.includes(' ') ? nameOf(raw) : normalizeLabel(raw);
      const w = weight === 1 ? one : names.find(n => n.split('-').includes(one)) ?? one;
      if (plain(w) || w.length < 3 || /^[\d-]+$/.test(w) || (weight === 1 && /^[^-]*(?:ing|ly)$/.test(w) && !tagged)) continue;
      if (weight === 1 && tagged && !w.split('-').some(p => tagged.has(singular(p)))) continue;
      const first = opens && !/[\p{L}\p{N}]/u.test(String(s).slice(0, m.index)), named = raw.includes(' ') || (/^\p{Lu}/u.test(raw) && !first);
      const key = labelStem(w), x = score.get(key) ?? { w, n: 0, at: at++ };
      x.n += weight + (weight === 1 && (named || /\d/.test(raw)) ? 1.5 : 0); score.set(key, x);
    }
  };
  read(subject, kind === 'episode' ? 3 : 4, false);
  read(text, 1, true);
  const out = [...score.values()].sort((a, b) => b.n - a.n || a.at - b.at).slice(0, 4).map(x => x.w);
  if (category && !FILING.has(category) && out.length < 4) out.push(category);
  return normalizeLabels(out);
}

/** Labels that are one topic written two ways, each with the spelling to keep: one he chose himself first, then the one
 *  used most, then the shorter. `rows`: { labels, labelsLocked }. Returns old label → kept label, changed ones only. Pure. */
export function synonymsOf(rows) {
  const groups = new Map();
  for (const r of rows) for (const l of r.labels ?? []) {
    const g = groups.get(labelStem(l)) ?? groups.set(labelStem(l), new Map()).get(labelStem(l)), x = g.get(l) ?? { n: 0, his: 0 };
    x.n++; if (r.labelsLocked) x.his++; g.set(l, x);
  }
  const out = new Map();
  for (const g of groups.values()) {
    if (g.size < 2) continue;
    const keep = [...g.entries()].sort(([a, x], [b, y]) => y.his - x.his || y.n - x.n || a.length - b.length || (a < b ? -1 : 1))[0][0];
    for (const l of g.keys()) if (l !== keep) out.set(l, keep);
  }
  return out;
}

/** How strongly two memories ({ text, stems }) belong together, or 0 when they do not: two shared topics, or one and
 *  alike words. Pure. */
export function linkStrength(a, b, similarity) {
  const shared = a.stems.filter(s => b.stems.includes(s)).length;
  if (!shared) return 0;
  const sim = similarity(a.text, b.text);
  return shared >= 2 || sim >= LINK_SIMILARITY ? shared + sim : 0;
}

/** Which of a memory's labels a question names: every word of the label is among the question's words (or its joined form
 *  is, "macbook" for mac-book). `words`: the question's content words. Pure. */
export function labelsNamed(labels, words) {
  const said = new Set(words.flatMap(w => String(w).toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter(Boolean).map(singular));
  if (!said.size) return [];
  return (labels ?? []).filter(l => said.has(labelStem(l)) || l.split('-').every(p => said.has(singular(p))));
}

/** The words of a question that could name a topic: "what did we talk about last time?" has none. Pure. */
export const topicWords = (words) => words.filter(w => { const n = normalizeLabel(String(w)); return n && !NOT_TOPIC.has(n); });
/** An FTS5 query that finds any of these words (each quoted, so nothing he says is read as FTS5's own syntax), or null.
 *  FTS5's stemmer takes "one" and "ones" to "on" and "use" to "us", which are in half of all sentences, so words of that
 *  shape are left to the store's own word check. Pure. */
export function ftsQuery(words) {
  const any = [...new Set(words.flatMap(w => String(w).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []))].filter(w => w.length > 1 && !/^..es?$/.test(w)).slice(0, 24);
  return any.length ? any.map(w => `"${w}"`).join(' OR ') : null;
}
