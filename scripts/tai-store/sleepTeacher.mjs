/** v6.8.8.8 session 8, Gate M — the teacher: her free brain learns from the paid one's answers [Ty, 12-12: "TIA stays
 *  local, private and free, but supported by the infrastructure, paid or free, of LocAI"].
 *
 *  M1 the pairs. A turn the paid brain answered is evidence when it is his own turn (sleep.mjs ownTurns: never a test run),
 *     carries no restricted source and nothing withheld, has text, ran no Mac command, is inside HABIT_WINDOW_DAYS, and the
 *     page kept, beside it on this Mac, the private cloud's request for that same turn as the deep seat would send it
 *     (brains/deepSeat.ts askPaid → teacher/teacher.ts: the private cloud's own responder, stopped at its engine seam).
 *     Gate M2's lessons (`askedFor: true`, Ty pressed "Teach her") are rows that carry their own free answer: the private
 *     cloud's own answer to a turn it missed, and the paid model's answer to it.
 *  M2 the free answer. Sleep asks the private cloud that request (her turn tools offered, none run): its text and the tool it
 *     called first are kept beside the turn's id. At most TEACHER_FREE_PER_NIGHT a night.
 *  M3 how they differ. Tools: LocAI compares the first tool each called (`toolDirection`); no model judges this. Words:
 *     Apple on device says, typed, whether the free answer differs in formatting, verbosity or proactive style and which way,
 *     or only in content, or not at all (DIFF_SCHEMA). A difference in content is never a habit.
 *  M4 the candidate and its proof. The same difference in HABIT_MIN_CONVERSATIONS conversations is a candidate through the
 *     habits' own path (sleepHabits.mjs habitCandidates; the draft; the about-check). Its proof (`referenceDreamTest`): the
 *     private cloud answers each source request with and without the habit; kept only when "with" is nearer the paid answer
 *     on most source turns and "without" is nearer on none. For a tool-order habit "nearer" is the first tool called, compared
 *     by LocAI; for words, Apple on device judges (REF_JUDGE_SCHEMA).
 *  Budget: every call here is a sleep private-cloud call (sleep.mjs pccAsk: the launcher's account and PCC_CALLS_PER_NIGHT),
 *     and the teacher's own calls in any PCC_NIGHT_MS are at most TEACHER_CALLS_PER_NIGHT: M2's free answers
 *     (TEACHER_FREE_PER_NIGHT) plus one habit's draft and its dream test (1 + 2 × TEACHER_DREAM_SOURCES). A candidate starts
 *     only when its whole test fits what is left.
 *  M5 one way only: a habit from this path is marked `source: 'reference'`; sleep.mjs routerExtras gives it to the private
 *     cloud's prompt only (`habits.pcc`), never to the paid brain's (`habits.deep`).
 *
 *  Pure helpers; sleep.mjs makes the calls and keeps the rows. */
import { HABIT_CATEGORIES, HABIT_DIRECTIONS, HABIT_FENCE, HABIT_MIN_CONVERSATIONS, HABIT_WINDOW_DAYS, HABIT_MAX_SOURCES, HABIT_TEXT_MAX } from './sleepHabits.mjs';

export const TEACHER_FREE_PER_NIGHT = 3;
export const TEACHER_HABITS_PER_PASS = 1;
export const TEACHER_DREAM_SOURCES = HABIT_MAX_SOURCES;
/** One habit's calls: its draft, then with and without for each source. */
export const TEACHER_CANDIDATE_CALLS = 1 + 2 * TEACHER_DREAM_SOURCES;
/** The teacher's private-cloud calls in any 24 hours: M2 + M4 (with dreamTest's with-and-without calls). */
export const TEACHER_CALLS_PER_NIGHT = TEACHER_FREE_PER_NIGHT + TEACHER_HABITS_PER_PASS * TEACHER_CANDIDATE_CALLS;
/** The rows kept on this Mac (the requests are large): the newest, within the window. */
export const TEACHER_ROWS_KEPT = 60;
export const TEACHER_ROW_MAX_BYTES = 600 * 1024;
/** The words-differences a reference habit may be (tool-order is LocAI's own comparison). */
export const DIFF_CATEGORIES = Object.freeze(HABIT_CATEGORIES.filter((c) => c !== 'tool-order' && c !== 'hand-back'));   // s8 (T4): hand-back is LocAI's count
const DAY = 86_400_000;
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const toolOf = (t) => (typeof t === 'string' && t.trim() ? t.trim().slice(0, 40) : null);

/* ── v6.8.8.9 session 8, Gate T: the teacher for the brain on this Mac ──
   T1 a row has a `student`: `pcc` (the private cloud, as before) or `local` (the model on this Mac in his seat). At night the
      local student's requests are asked of the local model on this Mac (sleep.mjs localAsk): no private-cloud call, at most
      LOCAL_TEACHER_PER_NIGHT, outside TEACHER_CALLS_PER_NIGHT.
   T3, T4, T5 a row says who gave the reference (`by`): the paid brain, the private cloud, a realtime brain, a reply he starred
      (`favorite`), or one of his lessons. A row the page kept from a turn of the private cloud, a realtime conversation or a
      star carries its own reference and is its own evidence (the page applied M1's rules); a paid row is joined to his paid
      turn as before.
   T7 every row is a `locai-tai-example/1` example, shaped for training later: the request's messages and tools, the
      reference's text and first tool, who said it, favorite or not, the conversation's id. On this Mac only; bounded in rows
      and bytes, favorites exempt; deleted with its conversation; nothing reads it for training in this build. */
export const EXAMPLE_SCHEMA = 'locai-tai-example/1';
export const TEACHER_STUDENTS = Object.freeze(['pcc', 'local']);
export const EXAMPLE_BY = Object.freeze(['paid', 'pcc', 'realtime', 'favorite', 'lesson']);
/** T1: the local student's asks of the model on this Mac in any 24 hours (its free answers and its dream tests). */
export const LOCAL_TEACHER_PER_NIGHT = 12;
/** T7: the bytes the kept examples may hold (favorites are not counted against it and are never trimmed). */
export const EXAMPLES_MAX_BYTES = 24 * 1024 * 1024;
const studentOf = (x) => (x === 'local' ? 'local' : 'pcc');
/** A row's key: one example per turn and student. Pure. */
export const exampleKey = (row) => `${studentOf(row?.student)}|${row?.askedTurnId ?? ''}`;

/* v6.8.8.10 s1 (A4, Ty 12-19: her replies he starred teach her tone). The newest of his starred replies (at most
   STYLE_EXAMPLES_MAX, at most STYLE_EXAMPLES_CHARS in all), each its reply's text only, oldest first so the list reads the
   same until a star is added or removed. A restricted source is never kept as an example (teacherRow), so never read here. */
export const STYLE_EXAMPLES_MAX = 3, STYLE_EXAMPLES_CHARS = 600;
/** A4: his starred replies' texts, for the local seat's slow layer. Pure. */
export function styleExamples(rows, { max = STYLE_EXAMPLES_MAX, maxChars = STYLE_EXAMPLES_CHARS } = {}) {
  const seen = new Set(), picked = [];
  for (const r of [...(rows ?? [])].filter(r => r?.favorite === true && r.kind !== 'forget').sort((a, b) => (b.keptAt ?? 0) - (a.keptAt ?? 0))) {
    const text = clean(r.reference?.text).replace(/\s+/g, ' ').trim();
    if (!text || seen.has(r.askedTurnId)) continue;
    seen.add(r.askedTurnId); picked.push({ text, keptAt: r.keptAt ?? 0 });
    if (picked.length >= max) break;
  }
  const out = []; let left = maxChars;
  for (const p of picked) { if (left < 40) break; const t = p.text.length > left ? `${p.text.slice(0, left - 1).trimEnd()}…` : p.text; out.push({ text: t, keptAt: p.keptAt }); left -= t.length; }
  return out.sort((a, b) => a.keptAt - b.keptAt).map(x => x.text);
}
/** A row the page sent, as kept: or null when it is not one. Pure. */
export function teacherRow(body, now) {
  const b = body ?? {}, request = b.request ?? null;
  const askedTurnId = typeof b.askedTurnId === 'string' && b.askedTurnId ? b.askedTurnId.slice(0, 120) : null;
  if (!askedTurnId || !request || !Array.isArray(request.messages) || !request.messages.length) return null;
  if (b.restricted === true) return null;   // T7: never a restricted source
  const ref = b.reference ?? {}, model = typeof b.model === 'string' && b.model ? b.model.slice(0, 80) : null;
  if (!clean(ref.text) && !toolOf(ref.tool)) return null;
  const by = EXAMPLE_BY.includes(b.by) ? b.by : b.askedFor === true ? 'lesson' : 'paid';
  const row = { schema: EXAMPLE_SCHEMA, student: studentOf(b.student), by, favorite: b.favorite === true, askedTurnId, sessionId: typeof b.sessionId === 'string' ? b.sessionId.slice(0, 120) : null, at: Number.isFinite(b.at) ? b.at : now, keptAt: now,
    intent: typeof b.intent === 'string' ? b.intent.slice(0, 40) : 'unknown', model, askedFor: b.askedFor === true,
    reference: { text: String(ref.text ?? '').slice(0, 4000), tool: toolOf(ref.tool) },
    request: { messages: request.messages, ...(Array.isArray(request.tools) && request.tools.length ? { tools: request.tools } : {}) },
    ...(b.askedFor === true && b.free ? { free: { text: String(b.free.text ?? '').slice(0, 4000), tool: toolOf(b.free.tool), at: now, by: 'turn' } } : {}),
    ...(b.askedFor === true && Number.isFinite(b.costUsd) ? { costUsd: b.costUsd } : {}) };
  return JSON.stringify(row).length <= TEACHER_ROW_MAX_BYTES ? row : null;
}
/** T5, T7: the rows kept after a new one: every favorite, then the newest others while they fit TEACHER_ROWS_KEPT and
 *  EXAMPLES_MAX_BYTES. `rows` newest first. Pure. */
export function examplesKept(rows, { maxRows = TEACHER_ROWS_KEPT, maxBytes = EXAMPLES_MAX_BYTES } = {}) {
  const keep = new Set(); let n = 0, bytes = 0;
  for (const r of rows ?? []) {
    const k = exampleKey(r);
    if (r?.favorite) { keep.add(k); continue; }
    const size = JSON.stringify(r).length;
    if (n >= maxRows || bytes + size > maxBytes) continue;
    keep.add(k); n++; bytes += size;
  }
  return keep;
}
/** T8: one line's numbers for a student: examples kept by who gave them. Pure. */
export function examplesCount(rows, student) {
  const mine = (rows ?? []).filter((r) => studentOf(r?.student) === student);
  const by = Object.fromEntries(EXAMPLE_BY.map((k) => [k, 0]));
  for (const r of mine) { if (r.favorite) by.favorite++; else by[EXAMPLE_BY.includes(r.by) ? r.by : 'paid']++; }
  return { total: mine.length, ...by };
}
/* T4: two differences LocAI counts itself, no model and no word list: how many sentences, and whether a reply hands the turn
   back (ends on a question). */
/** The sentences of a reply (ends of sentence by punctuation). Pure. */
export const sentenceCount = (t) => clean(t).split(/(?<=[.!?])\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
/** Whether a reply ends on a question. Pure. */
export const handsBack = (t) => /\?["”’)]*$/.test(clean(t));
/** The counted difference between her answer and the reference, or null: `hand-back` when one ends on a question and the
 *  other does not; else `verbosity` when their sentence counts differ by two or more and by half or more. Pure. */
export function countedDifference(free, reference) {
  const f = clean(free), r = clean(reference);
  if (!f || !r) return null;
  const fb = handsBack(f), rb = handsBack(r);
  if (fb !== rb) return { category: 'hand-back', direction: rb ? 'ask-back' : 'no-ask-back' };
  const a = sentenceCount(f), b = sentenceCount(r);
  if (Math.abs(a - b) >= 2 && Math.abs(a - b) >= Math.max(a, b) / 2) return { category: 'verbosity', direction: b < a ? 'shorter' : 'longer', counted: true };
  return null;
}

/** M1: whether a paid turn's record qualifies (his own turn is the caller's filter: sleep.mjs ownTurns). Pure. */
export function paidTurnQualifies(r, { now = Date.now() } = {}) {
  const route = r?.route ?? null;
  if (!route || route.deepBrain !== 'paid' || typeof route.paidModel !== 'string' || !route.paidModel) return false;
  if (r.replay === true || (Array.isArray(r.restricted) && r.restricted.length)) return false;
  if (route.paidWithheld || (Array.isArray(route.paidSent?.withheld) && route.paidSent.withheld.length)) return false;
  if (route.macCommand) return false;
  if (!clean(r.text?.prompt) || !clean(r.text?.response)) return false;
  return (r.at ?? 0) >= now - HABIT_WINDOW_DAYS * DAY;
}

/** M1 (and M2's lessons, N4): the pairs this pass may learn from: each kept row joined to his own qualifying paid turn by
 *  the turn it answered, plus Ty's own lessons (`askedFor`, which carry their own free answer). Newest first. Pure. */
export function teacherPairs(records, rows, { now = Date.now() } = {}) {
  const byAsked = new Map();
  for (const r of records ?? []) if (r?.askedTurnId && paidTurnQualifies(r, { now })) byAsked.set(r.askedTurnId, r);
  const out = [];
  for (const row of rows ?? []) {
    if (!row || (row.at ?? 0) < now - HABIT_WINDOW_DAYS * DAY) continue;
    if (row.askedFor) { out.push({ ...pairOf(row), askedFor: true }); continue; }
    // T3, T4, T5: a reference the page kept from the private cloud, a realtime brain or his star is its own evidence.
    if (row.by && row.by !== 'paid' && row.by !== 'lesson') { out.push(pairOf(row)); continue; }
    const r = byAsked.get(row.askedTurnId);
    if (!r) continue;
    out.push({ ...pairOf(row), turnId: r.turnId, sessionId: r.sessionId ?? row.sessionId, at: r.at ?? row.at, intent: typeof r.route?.intent === 'string' ? r.route.intent : row.intent, model: r.route.paidModel });
  }
  // T5: a starred reply is first in line at night, then the newest.
  return out.sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0) || b.at - a.at);
}
const pairOf = (row) => ({ turnId: row.askedTurnId, askedTurnId: row.askedTurnId, sessionId: row.sessionId ?? row.askedTurnId, at: row.at ?? 0, intent: row.intent ?? 'unknown', seat: 'deep', student: studentOf(row.student), by: row.by ?? 'paid', favorite: row.favorite === true,
  model: row.model, asked: lastUserText(row.request), reference: row.reference, free: row.free ?? null, request: row.request });
/** His words this turn: the last user message's own words (after LocAI's labelled blocks). Pure. */
export function lastUserText(request) {
  const m = [...(request?.messages ?? [])].reverse().find((x) => x?.role === 'user');
  const t = typeof m?.content === 'string' ? m.content : '';
  const i = t.lastIndexOf('\n\n');
  return clean(i >= 0 ? t.slice(i + 2) : t).slice(0, 400);
}

/** M3 (a): the first tool each called, compared by LocAI: the direction the free brain should move, `differs` when both
 *  called different tools (a matter of content, never a habit), or null when they agree. Pure. */
export function toolDirection(paidTool, freeTool) {
  const p = toolOf(paidTool), f = toolOf(freeTool);
  if (p === f) return null;
  if (p && !f) return 'tools-first';
  if (!p && f) return 'answer-first';
  return 'differs';
}

/* M3 (b): Apple on device, typed. */
export const DIFF_INSTRUCTIONS = "You compare two answers to the same question from Ty: Tia's answer and a reference answer. Say whether Tia's answer differs from the reference in how it is written, and how Tia's would have to change to be like the reference. formatting: the layout (lists, headings, plain sentences). verbosity: how long or detailed. proactive-style: how much it offers or suggests unasked. If they differ only in facts or in what they say, choose content. If they do not really differ, choose none.";
export const DIFF_SCHEMA = Object.freeze({ name: 'AnswerDifference', fields: [
  { name: 'differs', kind: 'enum', choices: ['style', 'content', 'none'], description: 'How Tia\'s answer differs from the reference.' },
  { name: 'category', kind: 'enum', choices: [...DIFF_CATEGORIES, 'none'], description: 'Which part of the writing differs, when it is style.' },
  { name: 'direction', kind: 'enum', choices: [...HABIT_DIRECTIONS], description: "Which way Tia's answer would change to be like the reference." },
] });
export const diffPrompt = (p, free) => `Ty asked: ${clean(p.asked).slice(0, 300)}\nTia's answer: ${clean(free).slice(0, 900)}\nReference answer: ${clean(p.reference?.text).slice(0, 900)}`;

/** A pair's label as a habit group key (sleepHabits.mjs habitCandidates groups by `key`), or null: nothing to learn (they
 *  agree, or they differ in content). `toolDir` is toolDirection's; `values` Apple's typed difference. Pure. */
export function referenceLabel(pair, { toolDir = null, values = null, counted = null } = {}) {
  // T2: a habit is kept per student: the local student's keys are its own (the private cloud's keys are as before).
  const st = studentOf(pair?.student) === 'local' ? '|local' : '';
  if (toolDir === 'tools-first' || toolDir === 'answer-first') return { category: 'tool-order', direction: toolDir, intent: null, source: 'reference', key: `habit|tool-order|${toolDir}|*|deep|reference${st}` };
  if (toolDir === 'differs') return null;
  // T4: a difference LocAI counted (hand-back, or verbosity by sentences) comes before Apple's reading of the words.
  if (counted?.category && HABIT_DIRECTIONS.includes(counted.direction)) { const intent = counted.category === 'verbosity' ? pair.intent ?? 'unknown' : null;
    return { category: counted.category, direction: counted.direction, intent, source: 'reference', counted: true, key: `habit|${counted.category}|${counted.direction}|${intent ?? '*'}|deep|reference${st}` }; }
  if (values?.differs !== 'style' || !DIFF_CATEGORIES.includes(values.category) || !HABIT_DIRECTIONS.includes(values.direction) || values.direction === 'other') return null;
  const intent = values.category === 'verbosity' ? pair.intent ?? 'unknown' : null;
  return { category: values.category, direction: values.direction, intent, source: 'reference', key: `habit|${values.category}|${values.direction}|${intent ?? '*'}|deep|reference${st}` };
}

/* M4: the draft (the private cloud, else Apple on device), checked by the habits' own about-check in sleep.mjs. */
const SYSTEM = 'You help an assistant called Tia learn how her owner, Ty, likes the work done. Use only what you are given. Reply with JSON only.';
export function referenceHabitMessages(c) {
  const shown = c.sources.map((p, i) => `${i + 1}. Ty asked: ${clean(p.asked).slice(0, 160)}\n   Tia: ${clean(p.free?.text).slice(0, 220) || `(called ${p.free?.tool ?? 'no tool'})`}\n   Reference: ${clean(p.reference?.text).slice(0, 220) || `(called ${p.reference?.tool ?? 'no tool'})`}`).join('\n');
  const what = c.category === 'tool-order' ? (c.direction === 'tools-first' ? 'the reference used a tool first where Tia answered at once' : 'the reference answered at once where Tia used a tool first')
    : c.category === 'hand-back' ? (c.direction === 'ask-back' ? 'the reference ended by asking Ty something back where Tia did not' : 'the reference ended without a question where Tia asked one')   // s8 (T4)
    : `the reference's ${c.category} differed (${c.direction})`;
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: `In separate conversations ${what}:\n${shown}\nWrite ONE short instruction to Tia, at most ${HABIT_TEXT_MAX} characters, that makes her answers like the reference's in this one way. It must be only about ${c.category}. Say nothing about facts, her tone, her personality, who she is or what she is allowed to do.\nReply as {"habit": "…"}.` }];
}

/** The request with the habit's line in its fence (the system message), as the deep seat would send it with that habit
 *  layer. Pure. */
export function withHabit(request, habit, fence = HABIT_FENCE) {
  const messages = (request?.messages ?? []).map((m) => ({ ...m }));
  const line = `- ${habit}`;
  const sys = messages.find((m) => m.role === 'system' && typeof m.content === 'string');
  if (!sys) messages.unshift({ role: 'system', content: `${fence}\n${line}` });
  else sys.content = sys.content.includes(fence) ? sys.content.replace(fence, `${fence}\n${line}`) : `${sys.content}\n\n${fence}\n${line}`;
  return { ...request, messages };
}

export const REF_JUDGE_INSTRUCTIONS = 'You are given a reference answer and two other answers, A and B, to the same question. Say which of A and B is nearer the reference in how it is written: its layout, its length and how much it offers unasked. Do not judge facts. If neither is nearer, say same.';
export const REF_JUDGE_SCHEMA = Object.freeze({ name: 'NearerReference', fields: [{ name: 'nearer', kind: 'enum', choices: ['a', 'b', 'same'], description: 'Which answer is nearer the reference in how it is written.' }] });
export const refJudgePrompt = (p, a, b) => `Ty asked: ${clean(p.asked).slice(0, 300)}\nReference: ${clean(p.reference?.text).slice(0, 900)}\nAnswer A: ${clean(a).slice(0, 900)}\nAnswer B: ${clean(b).slice(0, 900)}`;

/** M4: the proof against the reference. `answer(request)` is the private cloud ({text, tool} or null when it could not be
 *  had); `judge(prompt)` Apple's typed judge ('a' | 'b' | 'same', or null). Tool-order is compared by LocAI. "With" is A on
 *  even sources and B on odd ones. Kept only when "with" is nearer on more than half the compared pairs, "without" is
 *  nearer on none, and the pairs come from at least HABIT_MIN_CONVERSATIONS conversations. */
export async function referenceDreamTest({ habit, category, sources, answer, judge, fence = HABIT_FENCE }) {
  let withWins = 0, withoutWins = 0, pairs = 0;
  const seen = new Set();
  for (let i = 0; i < sources.length; i++) {
    const p = sources[i];
    const plain = await answer(p.request), shaped = await answer(withHabit(p.request, habit, fence));
    if (!plain || !shaped) continue;
    let better = null;
    if (category === 'tool-order') {
      const want = toolOf(p.reference?.tool), w = toolOf(shaped.tool) === want, wo = toolOf(plain.tool) === want;
      better = w === wo ? 'same' : w ? 'with' : 'without';
    } else {
      if (!clean(plain.text) || !clean(shaped.text)) continue;
      const withIsA = i % 2 === 0, v = await judge(refJudgePrompt(p, withIsA ? shaped.text : plain.text, withIsA ? plain.text : shaped.text));
      if (v == null) continue;
      better = v === 'same' ? 'same' : (v === 'a') === withIsA ? 'with' : 'without';
    }
    pairs++; seen.add(String(p.sessionId ?? ''));
    if (better === 'with') withWins++; else if (better === 'without') withoutWins++;
  }
  const conversations = seen.size;
  return { keep: conversations >= HABIT_MIN_CONVERSATIONS && withWins > pairs / 2 && withoutWins === 0, pairs, withWins, withoutWins, conversations };
}

/** The teacher's calls left in this window, and whether one candidate's whole test fits. Pure. */
export function teacherBudget(used) {
  const left = Math.max(0, TEACHER_CALLS_PER_NIGHT - (used ?? 0));
  return { left, candidateFits: left >= TEACHER_CANDIDATE_CALLS };
}
