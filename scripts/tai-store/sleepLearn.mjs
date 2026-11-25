/** v6.8.8.2 Gate D, D4–D7 — what the sleep pass learns from Ty's own turns (launcher side; pure where it can be).
 *
 *  D4  only what fits the turn: `recallFit` reads Ty's recorded recall scores (route.memory.scores) and which of those
 *      memories his replies actually used, and sets the score below which a recalled memory is not supplied. No word list:
 *      the threshold is a number from his own records, reported with its distribution.
 *  D5  mining the day's friction: `mineFriction` reads the day's turn records (double-handled turns, hand-ups, late
 *      decisions, re-asks and corrections, cut-off replies, a fresh-information answer given without a lookup, a calendar
 *      question answered without the read) and makes candidates: a per-intent routing pin to the deep seat, or a short
 *      decision lesson (an example with the correct typed field). Never a phrase trigger, never a rewrite of her words.
 *  D6  replay before keeping: `replayLesson` asks the typed decision again, offline, for the turns the lesson came from and
 *      for the full routing set (61 cases), without and with the lesson; `replayPin` checks a pin against the same. A
 *      candidate is kept only if its source turns improve and the routing set loses nothing. The check-up cases are a
 *      guard, never a source.
 *  D7  applying: pins and the lessons slice only (memory and the note are D3's); the slice has a fixed cap and the oldest
 *      unproven lesson leaves first; `watchdog` reverts a change whose intent got worse over its next 50 real turns. */
export const FIT = Object.freeze({ minUsed: 20, quantile: 0.25, floor: 0.2, ceiling: 0.6 });
export const MINE = Object.freeze({ minTurns: 5, frictionRate: 0.3, sourceCap: 6 });
export const LESSONS_CAP_CHARS = 600;                     // [default] D7
export const LESSON_TEXT_CHARS = 140;
export const LESSONS_PER_NIGHT = 3;
export const WATCH_TURNS = 50;                            // D7
export const WATCH_BASE_DAYS = 7;
const DAY = 86_400_000;

const r2 = (x) => Math.round(x * 100) / 100;
function quantile(sorted, q) { if (!sorted.length) return null; const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); }
const contentWords = (s) => [...new Set((String(s ?? '').toLowerCase().match(/[a-z0-9']+/g) ?? []).filter((w) => w.length > 3).map((w) => w.replace(/(ing|ed|es|s)$/, '')))];

/** D4. From turn records with route.memory.{ids,scores}: each supplied memory is "used" when the reply shares its content
 *  (the same measure the page uses: memory/usage.ts usedMemories, on the memory text kept with the record when there is
 *  one, else on the recall's own `texts`). The threshold is the `quantile` of the scores of used memories (most used
 *  memories score at or above it), clamped to [floor, ceiling]; with fewer than `minUsed` used samples there is none. */
export function recallFit(records, { memoryText = () => null } = {}) {
  const used = [], unused = [];
  for (const r of records ?? []) {
    const m = r?.route?.memory, ids = Array.isArray(m?.ids) ? m.ids : [], scores = Array.isArray(m?.scores) ? m.scores : [];
    if (!ids.length) continue;
    const reply = new Set(contentWords(r?.text?.response));
    ids.forEach((id, i) => {
      const s = Number(scores[i]); if (!Number.isFinite(s)) return;
      const words = contentWords(memoryText(id));
      if (!words.length) return;
      const hit = words.filter((w) => reply.has(w)).length;
      (hit >= 2 || hit / words.length >= 0.4 ? used : unused).push(s);
    });
  }
  used.sort((a, b) => a - b); unused.sort((a, b) => a - b);
  const dist = (xs) => ({ n: xs.length, p10: xs.length ? r2(quantile(xs, 0.1)) : null, p25: xs.length ? r2(quantile(xs, 0.25)) : null, p50: xs.length ? r2(quantile(xs, 0.5)) : null, p75: xs.length ? r2(quantile(xs, 0.75)) : null, p90: xs.length ? r2(quantile(xs, 0.9)) : null });
  const minScore = used.length >= FIT.minUsed ? r2(Math.min(FIT.ceiling, Math.max(FIT.floor, quantile(used, FIT.quantile)))) : null;
  const wouldDrop = minScore == null ? null : { used: used.filter((s) => s < minScore).length, unused: unused.filter((s) => s < minScore).length };
  return { minScore, used: dist(used), unused: dist(unused), wouldDrop, basis: minScore == null ? `fewer than ${FIT.minUsed} used memories recorded` : `the ${FIT.quantile * 100}th percentile of the scores of memories his replies used` };
}

/** What went wrong on one turn, from its record alone. */
export function frictionOf(r) {
  const route = r?.route ?? {}, o = r?.outcome ?? {};
  const out = [];
  if (r?.answeredBy === 'apple-then-qwen') out.push('double-handled');
  if (route.handUp) out.push('hand-up');
  if (route.lateDecision || (Array.isArray(r?.waits) && r.waits.some((w) => w?.name === 'late-decision'))) out.push('late-decision');
  if (o.reaskedWithin30s) out.push('re-asked');
  if (o.ownerCorrection) out.push('corrected');
  if (o.cutOff) out.push('cut-off');
  const looked = Array.isArray(route.webLookup?.sources) && route.webLookup.sources.length > 0;
  if (route.needsFreshInformation === true && !looked && route.answeredBy !== 'none' && route.tier === 'apple-model') out.push('fresh-without-lookup');
  const readCalendar = Array.isArray(route.restrictedSources) && route.restrictedSources.some((s) => String(s?.kind ?? s).includes('calendar'));
  if (route.intent === 'calendar' && !readCalendar && !route.hostRead) out.push('calendar-without-read');
  return out;
}
const isDeep = (r) => ['qwen', 'apple-then-qwen', 'cloud'].includes(r?.answeredBy) || r?.route?.deepBrain != null;

/** D5. Candidates from the day's records (newest first or any order). `known` holds what is already pinned or taught, so
 *  nothing is proposed twice; `dismissed` holds patterns Ty dismissed (never proposed again). */
export function mineFriction(records, { since = 0, known = { pins: {}, lessons: [] }, dismissed = [] } = {}) {
  const day = (records ?? []).filter((r) => (r?.at ?? 0) >= since && r?.route && r?.mode === 'qwen-apple');
  const perIntent = {};
  for (const r of day) {
    const intent = r.route.intent ?? 'unknown', f = frictionOf(r), deep = isDeep(r);
    const p = perIntent[intent] ??= { turns: 0, apple: 0, deep: 0, appleFriction: 0, deepFriction: 0, kinds: {} };
    p.turns++; if (deep) p.deep++; else p.apple++;
    if (f.length) { if (deep) p.deepFriction++; else p.appleFriction++; }
    for (const k of f) p.kinds[k] = (p.kinds[k] ?? 0) + 1;
  }
  const out = [];
  const skip = new Set(dismissed);
  for (const [intent, p] of Object.entries(perIntent)) {
    if (intent === 'unknown' || known.pins?.[intent]) continue;
    const appleRate = p.apple ? p.appleFriction / p.apple : 0, deepRate = p.deep ? p.deepFriction / p.deep : 0;
    const key = `pin:${intent}:deep`;
    if (p.apple >= MINE.minTurns && appleRate >= MINE.frictionRate && appleRate > deepRate && !skip.has(key)) {
      const sources = day.filter((r) => (r.route.intent ?? 'unknown') === intent && !isDeep(r) && frictionOf(r).length).slice(0, MINE.sourceCap).map((r) => r.turnId);
      out.push({ id: key, kind: 'routing-pin', intent, pin: 'deep', sources, why: `${p.appleFriction} of ${p.apple} ${intent} turns Apple answered went wrong (${Object.entries(p.kinds).map(([k, n]) => `${k} ${n}`).join(', ')}); the deep seat's ${intent} turns: ${p.deepFriction} of ${p.deep}.` });
    }
  }
  // Lessons: a turn whose own record shows the decision's typed field was wrong. One lesson per field and message shape.
  const taught = new Set((known.lessons ?? []).map((l) => l.text));
  for (const r of day) {
    const f = frictionOf(r), text = String(r?.text?.prompt ?? '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > LESSON_TEXT_CHARS || r.route.tier !== 'apple-model') continue;
    let fields = null, why = '';
    if (f.includes('fresh-without-lookup') && (f.includes('re-asked') || f.includes('corrected'))) { fields = { needs_fresh_information: true }; why = 'answered without a lookup, then re-asked or corrected'; }
    else if (r.route.needsFreshInformation === false && r.route.handUp && Array.isArray(r.route.webLookup?.sources) && r.route.webLookup.sources.length) { fields = { needs_fresh_information: true }; why = 'the decision said not fresh, and the answer needed a lookup'; }
    else if (f.includes('calendar-without-read') === false && r.route.intent !== 'calendar' && Array.isArray(r.route.restrictedSources) && r.route.restrictedSources.some((s) => String(s?.kind ?? s).includes('calendar'))) { fields = { intent: 'calendar' }; why = 'a calendar question the decision did not call calendar'; }
    if (!fields) continue;
    const key = `lesson:${JSON.stringify(fields)}:${text.toLowerCase()}`;
    if (skip.has(key) || taught.has(text)) continue;
    out.push({ id: key, kind: 'decision-lesson', text, fields, intent: r.route.intent ?? 'unknown', sources: [r.turnId], why });
    if (out.filter((c) => c.kind === 'decision-lesson').length >= LESSONS_PER_NIGHT) break;
  }
  return { perIntent, candidates: out, turns: day.length };
}

/** One lesson line, as the decision is told it. */
export const lessonLine = (l) => `Example: "${l.text}" → ${Object.entries(l.fields).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(', ')}.`;
/** D7. The learned-lessons slice, newest kept first within the cap; the oldest unproven lesson leaves first. */
export function lessonsSlice(lessons, cap = LESSONS_CAP_CHARS) {
  const head = 'Learned from Ty\'s own turns (examples, not rules):';
  const all = [...(lessons ?? [])];
  const order = [...all].sort((a, b) => (a.proven === b.proven ? (b.at ?? 0) - (a.at ?? 0) : a.proven ? -1 : 1));   // proven first, then newest
  const kept = [];
  let chars = head.length;
  for (const l of order) { const line = lessonLine(l); if (chars + 1 + line.length > cap) continue; kept.push(l); chars += 1 + line.length; }
  const keptIds = new Set(kept.map((l) => l.id));
  const text = kept.length ? [head, ...all.filter((l) => keptIds.has(l.id)).map(lessonLine)].join('\n') : '';
  return { text, kept: all.filter((l) => keptIds.has(l.id)), dropped: all.filter((l) => !keptIds.has(l.id)) };
}

/** How one routing-set case is scored: the intent, and the fresh call where the case has one. */
const caseOk = (c, v) => v && v.intent === c.intent && (c.fresh === undefined || v.needs_fresh_information === c.fresh);
/** D6. A lesson replayed offline: source turns and the routing set, without and with it. `decide(prompt, instructions,
 *  schema, signal)` is Apple's typed decision; `instructions` the router's own with the lessons live now. */
export async function replayLesson({ lesson, sources, dataset, decide, instructions, schema, live = [], signal }) {
  const before = lessonsSlice(live).text, after = lessonsSlice([...live, { ...lesson, proven: false, at: Number.MAX_SAFE_INTEGER }]).text;
  const withL = (s) => (s ? `${instructions}\n${s}` : instructions);
  const ask = async (text, ins) => { try { return (await decide(text, ins, schema, signal))?.values ?? null; } catch (e) { if (signal?.aborted) throw e; return null; } };
  const want = (v) => Object.entries(lesson.fields).every(([k, x]) => v?.[k] === x);
  let srcBefore = 0, srcAfter = 0;
  for (const s of sources) { if (want(await ask(s.text, withL(before)))) srcBefore++; if (want(await ask(s.text, withL(after)))) srcAfter++; }
  const lost = [], gained = [];
  let setBefore = 0, setAfter = 0;
  for (const c of dataset ?? []) {
    const input = c.input ?? c.text;
    const a = caseOk(c, await ask(input, withL(before))), b = caseOk(c, await ask(input, withL(after)));
    if (a) setBefore++; if (b) setAfter++;
    if (a && !b) lost.push(c.id); if (!a && b) gained.push(c.id);
  }
  const keep = srcAfter > srcBefore && lost.length === 0;
  return { keep, sources: { n: sources.length, before: srcBefore, after: srcAfter }, set: { n: (dataset ?? []).length, before: setBefore, after: setAfter, lost, gained }, guardrail: 'not-affected' };
}
/** D6. A pin to the deep seat, checked without a model: its source turns go to the deep seat (they improve when Apple had
 *  answered them), and no routing-set case expected in Apple's fast lane for that intent is moved off it. */
export function replayPin({ candidate, dataset }) {
  const lost = (dataset ?? []).filter((c) => c.intent === candidate.intent && c.fastLane === true).map((c) => c.id);
  const keep = candidate.sources.length > 0 && lost.length === 0;
  return { keep, sources: { n: candidate.sources.length, before: 0, after: candidate.sources.length }, set: { n: (dataset ?? []).length, lost, gained: [] }, guardrail: 'not-run' };
}

/** D7 watchdog. For a change (pin or lesson, with its intent and when it was made): its intent's rate of re-asks,
 *  corrections and hand-ups over the WATCH_TURNS real turns after it, against the same rate over the WATCH_BASE_DAYS before
 *  it. 'revert' when worse, 'proven' after WATCH_TURNS turns that are not, else 'watching'. */
export function watchdog({ change, records }) {
  const bad = (r) => { const f = frictionOf(r); return f.includes('re-asked') || f.includes('corrected') || f.includes('hand-up'); };
  const mine = (records ?? []).filter((r) => (r?.route?.intent ?? 'unknown') === change.intent && r?.mode === 'qwen-apple');
  const after = mine.filter((r) => r.at > change.at).sort((a, b) => a.at - b.at).slice(0, WATCH_TURNS);
  const before = mine.filter((r) => r.at <= change.at && r.at > change.at - WATCH_BASE_DAYS * DAY);
  const rate = (xs) => (xs.length ? xs.filter(bad).length / xs.length : 0);
  const a = rate(after), b = rate(before);
  const verdict = after.length >= 10 && a > b ? 'revert' : after.length >= WATCH_TURNS ? 'proven' : 'watching';
  return { verdict, after: { n: after.length, rate: r2(a) }, before: { n: before.length, rate: r2(b) } };
}
