// ── scripts/tai-store/briefing.mjs (v6.8.8.11 s4, Gates A3 and B2) — the Briefing Card, a table of contents of what she knows ──
//
// Three short parts every deep brain has in front of it from the first word: what is always true about Ty (the memories he
// pinned, then the ones he told her), the topics she has notes on (one line a label, with how many), and the last
// conversations by title and date. It is a table of contents and not the contents: the details come from recall, or from
// recall_past when she asks.
//
//   · Built from the live memories each time it is read, so a memory he deletes is off the card at once. Only what he
//     pinned or edited on the card itself is kept (`owner` lines, in the store's settings), word for word, through every
//     rewrite and every sleep pass.
//   · Only what the handover note may carry goes in (explicit-screen.mjs noteEligible): nothing about health, money or other
//     people, nothing from Mail or from a conversation that read a private source, no test run, no action record.
//   · The page renders it for each brain within its budget (src/utils/tai/memory/briefingCard.ts).
import { createHash } from 'node:crypto';
import { noteEligible } from './explicit-screen.mjs';
import { labelStem } from './memoryTags.mjs';

export const BRIEFING_SCHEMA = 'locai-tai-briefing/1';
export const BRIEFING_SECTIONS = Object.freeze(['core', 'topics', 'threads']);
export const CORE_MAX = 4, TOPICS_MAX = 6, THREADS_MAX = 3;
const OWNER_LINES_MAX = 12, LINE_CHARS = 300;

const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => { const t = tidy(s); if (t.length <= n) return t; const w = t.slice(0, n - 1); return `${w.slice(0, Math.max(w.lastIndexOf(' '), Math.floor(n * 0.6))).replace(/[,;:.\s]+$/, '')}…`; };
const title = (m) => cut(m.subject || (/^(.{12,}?[.!?:])\s/.exec(tidy(m.text))?.[1]?.replace(/[.:]$/, '') ?? m.text), 60);

/** His own lines as the store keeps them: only pinned or edited ones, bounded, each with the key of what it stands for
 *  (`memory:<id>`, `topic:<label>`) or its own. Pure. */
export function ownerLines(sections) {
  const out = {};
  for (const k of BRIEFING_SECTIONS) {
    const lines = Array.isArray(sections?.[k]) ? sections[k] : [];
    out[k] = lines.filter(l => l && (l.pinned === true || l.edited === true) && tidy(l.text)).slice(0, OWNER_LINES_MAX).map(l => {
      const text = tidy(l.text).slice(0, LINE_CHARS);
      return { key: typeof l.key === 'string' && /^(?:memory|topic|line):[^\s]{1,80}$/.test(l.key) ? l.key : `line:${createHash('sha256').update(text).digest('hex').slice(0, 12)}`, text,
        ...(l.pinned === true ? { pinned: true } : {}), ...(l.edited === true ? { edited: true } : {}), ...(Number.isFinite(l.at) ? { at: Math.floor(l.at) } : {}), ...(typeof l.source === 'string' ? { source: l.source.slice(0, 20) } : {}) };
    });
  }
  return out;
}

/** The card now. `memories`: live rows (memory.mjs list, test runs marked). `owner`: his kept lines. Pure. */
export function buildBriefing(memories, owner = {}) {
  const kept = ownerLines(owner), ok = memories.filter(noteEligible), facts = ok.filter(m => m.kind !== 'episode'), chats = ok.filter(m => m.kind === 'episode');
  const taken = new Set(BRIEFING_SECTIONS.flatMap(k => kept[k].map(l => l.key)));
  const free = (key) => !taken.has(key);
  const newest = (a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1);

  const pinned = ok.filter(m => m.pinnedToBriefing).sort(newest), told = facts.filter(m => m.tier === 'core' && !m.pinnedToBriefing).sort(newest);
  const core = [...pinned.map(m => ({ m, pinned: true })), ...told.map(m => ({ m }))].filter(x => free(`memory:${x.m.id}`))
    .slice(0, Math.max(pinned.length, CORE_MAX - kept.core.length)).map(({ m, pinned }) => ({ key: `memory:${m.id}`, text: tidy(m.text), source: m.source, memoryId: m.id, ...(m.kind === 'episode' ? { at: m.createdAt } : {}), ...(pinned ? { pinnedMemory: true } : {}) }));

  const topic = new Map();
  for (const m of ok) for (const l of m.labels ?? []) { const k = labelStem(l), t = topic.get(k) ?? { names: new Map(), notes: [], chats: [] }; t.names.set(l, (t.names.get(l) ?? 0) + 1); (m.kind === 'episode' ? t.chats : t.notes).push(m); topic.set(k, t); }
  const topics = [...topic.values()].map(t => {
    const label = [...t.names].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0], all = [...t.notes.sort(newest), ...t.chats.sort(newest)], said = new Set([labelStem(label)]), gist = [];
    // What it is about: the notes' own titles first (the conversations are listed below), or a note's other topics when it has no
    // title. Never its words: his "my desk" under her heading would read as hers (handoverNote.ts F15).
    for (const m of all) { const g = cut(m.subject || (m.labels ?? []).filter(l => labelStem(l) !== labelStem(label)).slice(0, 2).join(', '), 36); if (!g) continue; const key = labelStem(g.toLowerCase().replace(/\s+/g, '-')); if (said.has(key)) continue; said.add(key); gist.push(g); if (gist.length === 2) break; }
    return { key: `topic:${label}`, label, notes: t.notes.length, chats: t.chats.length, gist: gist.join(', '), last: Math.max(...all.map(m => m.createdAt)) };
  }).sort((a, b) => (b.notes + b.chats) - (a.notes + a.chats) || b.last - a.last || (a.label < b.label ? -1 : 1)).filter(t => free(t.key))
    .slice(0, Math.max(0, TOPICS_MAX - kept.topics.length)).map(({ last: _last, ...t }) => ({ ...t, text: `#${t.label} (${[t.notes ? `${t.notes} note${t.notes === 1 ? '' : 's'}` : '', t.chats ? `${t.chats} chat${t.chats === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')})${t.gist ? `: ${t.gist}` : ''}` }));

  const threads = chats.sort(newest).filter(m => free(`memory:${m.id}`)).slice(0, Math.max(0, THREADS_MAX - kept.threads.length))
    .map(m => ({ key: `memory:${m.id}`, text: title(m), at: m.createdAt, labels: (m.labels ?? []).slice(0, 3), memoryId: m.id }));

  const sections = { core: [...kept.core, ...core], topics: [...kept.topics, ...topics], threads: [...kept.threads, ...threads] };
  return { schema: BRIEFING_SCHEMA, rev: createHash('sha256').update(JSON.stringify(sections)).digest('hex').slice(0, 12), sections };
}
