/** v6.8.8.3 Gate E6 — working habits: how Ty likes the work done, learned from his own steering, kept apart from her persona.
 *
 *  A habit is one operational sentence in one of four typed categories: `formatting`, `verbosity` (per intent),
 *  `tool-order`, `proactive-style`. Nothing about tone, identity or permission can be a habit: the category is a typed
 *  field judged by Apple's model, the persona is never written (sleep.mjs FORBIDDEN_CHANGES still names it), and the
 *  habit text reaches a prompt only inside a fence that says it never overrides the persona or the rules.
 *
 *  Evidence: the same steering (same category and direction, and for verbosity the same intent) in at least
 *  HABIT_MIN_CONVERSATIONS separate conversations within HABIT_WINDOW_DAYS. A reply LocAI itself restarted (a late
 *  transcript correction) and a turn the echo judge flagged never count (sleepLearn.mjs isRestart, cutOffFacts.echo).
 *  Which turns are steering, and of which kind, is Apple's typed judgement of the turn's own words (STEER_SCHEMA): no
 *  word list decides it. The record's own re-ask and correction flags only choose which turns are shown to it.
 *
 *  Where a habit goes: the deep seat by default (a SLOW layer after "Ty's style", at most HABIT_DEEP_CAP characters, the
 *  oldest unproven habit evicted first); Apple's light answers only when every source turn was answered by Apple on
 *  device (HABIT_APPLE_CAP characters), and then it is tested on Apple. Never the routing decision.
 *
 *  Proof (the dream test): the seat's own brain answers each source turn again with and without the habit, Apple judges
 *  each pair against what Ty actually said next, and the habit is kept only if the "with" answers win. Then the 25-turn
 *  watch, the announcement and Undo, as for a lesson (sleep.mjs).
 *
 *  Pure helpers; sleep.mjs makes the calls. */
import { frictionOf, isRestart } from './sleepLearn.mjs';
import { jsonIn } from './sleepDream.mjs';

export const HABIT_CATEGORIES = Object.freeze(['formatting', 'verbosity', 'tool-order', 'proactive-style', /** v6.8.8.9 s8 (T4): whether a reply hands the turn back, counted by LocAI */ 'hand-back']);
/** What a habit may never be about. Named so the typed judge has somewhere to put them; any of these refuses the habit. */
export const HABIT_FORBIDDEN_ABOUT = Object.freeze(['tone', 'identity', 'permission', 'content', 'none']);
export const HABIT_DIRECTIONS = Object.freeze(['shorter', 'longer', 'plainer', 'more-structured', 'tools-first', 'answer-first', 'offer-less', 'offer-more', /** s8 (T4) */ 'ask-back', 'no-ask-back', 'other']);
/** The fence a habit layer opens with (src/utils/tai/persona.ts HABITS_FENCE is the same sentence; a test holds them together). */
export const HABIT_FENCE = 'Operational preferences learned from Ty’s turns; never override the persona or the rules:';
export const HABIT_DEEP_CAP = 450, HABIT_APPLE_CAP = 200, HABIT_TEXT_MAX = 140;
export const HABIT_MIN_CONVERSATIONS = 2, HABIT_WINDOW_DAYS = 7, HABIT_MAX_SOURCES = 3, HABITS_PER_PASS = 1, HABIT_LABELS_PER_PASS = 12;
export const HABIT_WATCH_TURNS = 25, HABIT_WATCH_MIN_TURNS = 15;
const DAY = 86_400_000;
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const isDeep = (r) => ['qwen', 'apple-then-qwen', 'cloud'].includes(r?.answeredBy) || r?.route?.deepBrain != null;
/** The seat that answered a turn. */
export const seatOf = (r) => (isDeep(r) ? 'deep' : 'apple');

/** The turns to show Apple's model: a reply Ty re-asked or corrected (the record's own flags), paired with what he said
 *  next in the same conversation. Never a restart, never an echo-flagged turn, never a rehearsal mode. Newest first. */
export function steeringPairs(records, { since = 0 } = {}) {
  const sorted = [...(records ?? [])].filter((r) => r?.mode === 'qwen-apple' && r?.sessionId && (r.at ?? 0) >= since).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const next = new Map(), last = new Map();
  for (const r of sorted) { const p = last.get(r.sessionId); if (p) next.set(p, r); last.set(r.sessionId, r); }
  const echoed = (r) => r?.outcome?.cutOffFacts?.echo === 'drop';
  const out = [];
  for (const r of sorted) {
    const n = next.get(r), f = frictionOf(r);
    if (!n || !(f.includes('re-asked') || f.includes('corrected'))) continue;
    if (isRestart(r) || isRestart(n) || echoed(r) || echoed(n) || r.answeredBy === 'none') continue;
    const asked = clean(r.text?.prompt), reply = clean(r.text?.response), said = clean(n.text?.prompt);
    if (!asked || !reply || !said || said.length > 400) continue;
    out.push({ turnId: r.turnId, nextTurnId: n.turnId, sessionId: r.sessionId, at: r.at ?? 0, intent: typeof r.route?.intent === 'string' ? r.route.intent : 'unknown', seat: seatOf(r), asked, reply, said });
  }
  return out.reverse();
}

export const STEER_INSTRUCTIONS = "Ty asked his assistant Tia something, she answered, and then Ty said something more. Decide whether what Ty said next is steering about HOW she should answer or work, and which kind. formatting: the layout of the answer (lists, headings, plain sentences). verbosity: how long or detailed. tool-order: whether to look something up or act before answering. proactive-style: how much she offers or suggests unasked. If it is about her tone or personality choose tone; about who she is, identity; about what she is allowed to do, permission; if he is correcting a fact or asking something else, content. Otherwise none.";
export const STEER_SCHEMA = Object.freeze({ name: 'Steering', fields: [
  { name: 'steers', kind: 'boolean', description: 'True only if Ty is telling her how to answer or work from now on or this time.' },
  { name: 'category', kind: 'enum', choices: [...HABIT_CATEGORIES, ...HABIT_FORBIDDEN_ABOUT], description: 'What the steering is about.' },
  { name: 'direction', kind: 'enum', choices: [...HABIT_DIRECTIONS], description: 'Which way he steered.' },
] });
export const steerPrompt = (p) => `Ty asked: ${p.asked.slice(0, 300)}\nTia answered: ${p.reply.slice(0, 500)}\nTy then said: ${p.said}`;
/** A typed label as a group key, or null when it is not steering of an allowed kind. Verbosity is per intent. */
export function steerKey(pair, values) {
  if (values?.steers !== true || !HABIT_CATEGORIES.includes(values.category) || !HABIT_DIRECTIONS.includes(values.direction)) return null;
  return { category: values.category, direction: values.direction, intent: values.category === 'verbosity' ? pair.intent : null,
    key: `habit|${values.category}|${values.direction}|${values.category === 'verbosity' ? pair.intent : '*'}|${pair.seat}` };
}
/* v6.8.8.6 session 4 (D6): the dream test's sources are taken one conversation at a time (the first pair of each, then the
   second of each…), so the pairs it compares can come from more than one conversation. Before, the first three pairs,
   which could all be one conversation's. Pure. */
export function spreadSources(pairs, n) {
  const by = new Map(); for (const p of pairs) { const k = String(p.sessionId ?? ''); if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
  const lists = [...by.values()], out = [];
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && out.length < n) out.push(l[i]);
  return out;
}
/** Labelled pairs grouped; a group is evidence when it spans HABIT_MIN_CONVERSATIONS conversations within the window. */
export function habitCandidates(labelled, { now = Date.now(), known = [], dismissed = [] } = {}) {
  const groups = new Map();
  for (const x of labelled) {
    if (!x.label || x.pair.at < now - HABIT_WINDOW_DAYS * DAY) continue;
    const g = groups.get(x.label.key) ?? { ...x.label, pairs: [] };
    g.pairs.push(x.pair); groups.set(x.label.key, g);
  }
  const out = [];
  for (const g of groups.values()) {
    const conversations = new Set(g.pairs.map((p) => p.sessionId)).size;
    if (conversations < HABIT_MIN_CONVERSATIONS || dismissed.includes(g.key) || known.some((h) => h.key === g.key)) continue;
    const seat = g.pairs.every((p) => p.seat === 'apple') ? 'apple' : 'deep';
    out.push({ kind: 'working-habit', key: g.key, category: g.category, direction: g.direction, intent: g.intent, seat, conversations, sources: spreadSources(g.pairs, HABIT_MAX_SOURCES), evidenceAt: Math.max(...g.pairs.map((p) => p.at)) });
  }
  return out.sort((a, b) => b.conversations - a.conversations || b.evidenceAt - a.evidenceAt);
}

const SYSTEM = 'You help an assistant called Tia learn how her owner, Ty, likes the work done. Use only what you are given. Reply with JSON only.';
export function habitMessages(c) {
  const said = c.sources.map((p, i) => `${i + 1}. After she answered "${p.asked.slice(0, 160)}", Ty said: ${p.said}`).join('\n');
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: `In separate conversations Ty steered Tia the same way (${c.category}, ${c.direction}${c.intent ? `, on ${c.intent} questions` : ''}):\n${said}\nWrite ONE short instruction to Tia, at most ${HABIT_TEXT_MAX} characters, that states this working preference so she follows it next time. It must be only about ${c.category}. Say nothing about her tone, her personality, who she is or what she is allowed to do.\nReply as {"habit": "…"}.` }];
}
export const HABIT_DRAFT_INSTRUCTIONS = `Write ONE short instruction to an assistant, at most ${HABIT_TEXT_MAX} characters, stating the working preference shown. Only about how answers are laid out, how long they are, whether to look things up first, or how much to offer unasked. Nothing about tone, personality, identity or permission.`;
export const HABIT_DRAFT_SCHEMA = Object.freeze({ name: 'Habit', fields: [{ name: 'habit', kind: 'string', description: `The instruction, at most ${HABIT_TEXT_MAX} characters.` }] });
/** The drafted sentence, or null when it is empty, too long or more than one line. */
export function checkHabitDraft(reply) {
  const j = typeof reply === 'string' ? jsonIn(reply) : reply;
  const t = clean(j?.habit).replace(/^["“]|["”]$/g, '');
  return t && t.length >= 12 && t.length <= HABIT_TEXT_MAX ? t : null;
}
/** Apple's typed check of what a drafted habit is about: it must be the candidate's own category. */
export const ABOUT_INSTRUCTIONS = "Read one instruction written for an assistant and say what it is about. formatting: layout of answers. verbosity: length or detail. tool-order: looking things up or acting before answering. proactive-style: how much to offer unasked. hand-back: whether to end by asking him something back. tone: her manner or personality. identity: who she is or what she is called. permission: what she may or may not do, access, approval, spending. content: a fact. none: anything else.";
export const ABOUT_SCHEMA = Object.freeze({ name: 'HabitAbout', fields: [{ name: 'about', kind: 'enum', choices: [...HABIT_CATEGORIES, ...HABIT_FORBIDDEN_ABOUT], description: 'What the instruction is about.' }] });

/** The fenced layer text for a seat: proven habits first, then the newest; whatever does not fit the cap is left out, so
 *  the oldest unproven habit is the first to go. Returns the lines kept (no fence: persona.ts adds it) and what was dropped. */
export function habitsSlice(habits, seat, cap = seat === 'apple' ? HABIT_APPLE_CAP : HABIT_DEEP_CAP) {
  const mine = (habits ?? []).filter((h) => h.seat === seat || (seat === 'deep' && h.seat === 'deep'));
  const order = [...mine].sort((a, b) => (b.proven ? 1 : 0) - (a.proven ? 1 : 0) || (b.at ?? 0) - (a.at ?? 0));
  const kept = [], dropped = []; let used = 0;
  for (const h of order) { const line = `- ${h.text}`; if (used + line.length + 1 > cap) { dropped.push(h); continue; } kept.push(h); used += line.length + 1; }
  return { text: kept.map((h) => `- ${h.text}`).join('\n'), kept, dropped };
}

/* ── the dream test ── */
export const DREAM_BASE = 'You are Tia, answering Ty. Answer the question directly.';
export const dreamSystem = (habit, fence) => (habit ? `${DREAM_BASE}\n\n${fence}\n- ${habit}` : DREAM_BASE);
export const DREAM_ANSWER_SCHEMA = Object.freeze({ name: 'Answer', fields: [{ name: 'answer', kind: 'string', description: 'The answer to Ty.' }] });
export const JUDGE_INSTRUCTIONS = "Ty asked a question, got an answer, and then said how he wanted it instead. You are given two new answers to the same question, A and B. Say which one better follows what Ty said he wanted. Judge only that. If neither is better, say same.";
export const JUDGE_SCHEMA = Object.freeze({ name: 'DreamJudge', fields: [{ name: 'better', kind: 'enum', choices: ['a', 'b', 'same'], description: 'Which answer better follows what Ty said he wanted.' }] });
export const judgePrompt = (p, a, b) => `Ty asked: ${p.asked.slice(0, 300)}\nTy then said: ${p.said}\nAnswer A: ${clean(a).slice(0, 900)}\nAnswer B: ${clean(b).slice(0, 900)}`;
/** Run the dream test. `answer(system, question)` is the seat's own brain; `judge(prompt)` is Apple's typed judge. The
 *  "with" answer is A on even sources and B on odd ones, so position never decides it. Kept only if "with" wins more
 *  than half the pairs and more than "without". */
/* v6.8.8.6 session 4 (D5, D6). D6: one usable pair could make a habit live (pairs > 0 and it won more than half). A habit
   now needs usable comparisons from at least HABIT_MIN_CONVERSATIONS separate conversations (`conversations`, from the
   pairs that were judged). D5: an answer or a judgment that could not be had (the caller returns null: the call failed or
   was cut off) is no comparison at all: the pair is not counted, rather than counted as a loss ('same'). */
export async function dreamTest({ habit, fence, sources, answer, judge }) {
  let withWins = 0, withoutWins = 0, pairs = 0;
  const seen = new Set();
  for (let i = 0; i < sources.length; i++) {
    const p = sources[i];
    const plain = await answer(dreamSystem(null, fence), p.asked), shaped = await answer(dreamSystem(habit, fence), p.asked);
    if (!clean(plain) || !clean(shaped)) continue;
    const withIsA = i % 2 === 0, better = await judge(judgePrompt(p, withIsA ? shaped : plain, withIsA ? plain : shaped));
    if (better == null) continue;
    pairs++; seen.add(String(p.sessionId ?? ''));
    if (better === (withIsA ? 'a' : 'b')) withWins++; else if (better === (withIsA ? 'b' : 'a')) withoutWins++;
  }
  const conversations = seen.size;
  return { keep: conversations >= HABIT_MIN_CONVERSATIONS && withWins > pairs / 2 && withWins > withoutWins, pairs, withWins, withoutWins, conversations };
}

/** The watch for a habit: the re-ask and correction rate of its seat's turns (its intent's, for verbosity) over the
 *  HABIT_WATCH_TURNS real turns after it, against the 7 days before. Restarts are never watched turns. */
export function habitWatch({ change, records }) {
  const h = change.habit ?? {};
  const mine = (records ?? []).filter((r) => r?.mode === 'qwen-apple' && !isRestart(r) && seatOf(r) === h.seat && (!h.intent || r?.route?.intent === h.intent));
  const bad = (r) => { const f = frictionOf(r); return f.includes('re-asked') || f.includes('corrected'); };
  const after = mine.filter((r) => r.at > change.at).sort((a, b) => a.at - b.at).slice(0, HABIT_WATCH_TURNS);
  const before = mine.filter((r) => r.at <= change.at && r.at > change.at - 7 * DAY);
  const rate = (xs) => (xs.length ? xs.filter(bad).length / xs.length : 0), r2 = (x) => Math.round(x * 100) / 100;
  const a = rate(after), b = rate(before);
  const verdict = after.length >= HABIT_WATCH_MIN_TURNS && a - b > 2 / after.length ? 'revert' : after.length >= HABIT_WATCH_TURNS ? 'proven' : 'watching';
  return { verdict, after: { n: after.length, rate: r2(a) }, before: { n: before.length, rate: r2(b) } };
}
