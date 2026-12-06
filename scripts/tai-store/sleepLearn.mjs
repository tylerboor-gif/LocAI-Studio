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
import { memoryWords, replyUsed } from './memoryUse.mjs';
/** D4: a check that could not run (its call threw; not an abort). */
export const UNAVAILABLE = Symbol('unavailable');
// v6.8.8.2 Gate S (S2b, Ty): minUsed 20 → 10, so the fit warms up on one person's traffic instead of waiting weeks.
export const FIT = Object.freeze({ minUsed: 10, quantile: 0.25, floor: 0.2, ceiling: 0.6 });
export const MINE = Object.freeze({ minTurns: 5, frictionRate: 0.3, sourceCap: 6 });
export const LESSONS_CAP_CHARS = 600;                     // [default] D7
export const LESSON_TEXT_CHARS = 140;
export const LESSONS_PER_NIGHT = 3;
export const WATCH_TURNS = 25;                            // D7; v6.8.8.2 S2b (Ty): 50 → 25, a realistic per-intent sample to call a change proven
/** S2b: the fewest turns after a change before the watchdog may revert it. */
export const WATCH_MIN_TURNS = 15;
export const WATCH_BASE_DAYS = 7;
const DAY = 86_400_000;
/* v6.8.8.2 Gate S (S1). Cause (Ty's Mac, 11-25 13:54 to 11-26 09:55: six passes, 0 changes; state.json lastMined
   `turns: 0, candidates: 0`): each pass mined only "since the last pass" (at most a 4-hour slice), so the evening's
   friction was mined once, under the bars, and the next pass overwrote the count. The pass now mines a rolling seven days,
   and remembers every candidate it tried with its replay verdict (`tried`): one already pinned, taught, dismissed or tried
   is skipped unless turns of new evidence arrived after it was tried. */
export const MINE_WINDOW_DAYS = 7;

const r2 = (x) => Math.round(x * 100) / 100;
function quantile(sorted, q) { if (!sorted.length) return null; const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); }

/** D4. From turn records with route.memory.{ids,scores}: each supplied memory is "used" when the reply shares its content
 *  (the same measure the page uses: memory/usage.ts usedMemories, on the memory text kept with the record when there is
 *  one, else on the recall's own `texts`). The threshold is the `quantile` of the scores of used memories (most used
 *  memories score at or above it), clamped to [floor, ceiling]; with fewer than `minUsed` used samples there is none. */
export function recallFit(records, { memoryText = () => null } = {}) {
  const used = [], unused = [];
  for (const r of records ?? []) {
    const m = r?.route?.memory, ids = Array.isArray(m?.ids) ? m.ids : [], scores = Array.isArray(m?.scores) ? m.scores : [];
    if (!ids.length) continue;
    // v6.8.8.6 session 4 (D1): the one measure (memoryUse.mjs), the same function the page uses.
    const reply = new Set(memoryWords(r?.text?.response));
    ids.forEach((id, i) => {
      const s = Number(scores[i]); if (!Number.isFinite(s)) return;
      const text = memoryText(id);
      if (!memoryWords(text).length) return;
      (replyUsed(reply, text) ? used : unused).push(s);
    });
  }
  used.sort((a, b) => a - b); unused.sort((a, b) => a - b);
  const dist = (xs) => ({ n: xs.length, p10: xs.length ? r2(quantile(xs, 0.1)) : null, p25: xs.length ? r2(quantile(xs, 0.25)) : null, p50: xs.length ? r2(quantile(xs, 0.5)) : null, p75: xs.length ? r2(quantile(xs, 0.75)) : null, p90: xs.length ? r2(quantile(xs, 0.9)) : null });
  const minScore = used.length >= FIT.minUsed ? r2(Math.min(FIT.ceiling, Math.max(FIT.floor, quantile(used, FIT.quantile)))) : null;
  const wouldDrop = minScore == null ? null : { used: used.filter((s) => s < minScore).length, unused: unused.filter((s) => s < minScore).length };
  return { minScore, used: dist(used), unused: dist(unused), wouldDrop, basis: minScore == null ? `fewer than ${FIT.minUsed} used memories recorded` : `the ${FIT.quantile * 100}th percentile of the scores of memories his replies used` };
}

/* v6.8.8.2 Gate S (S2). The friction sleep can see, read from the turn's own record (Gate F's F6 fields), never from
   words. `prev` is the record before it in the same conversation (an offer is made on one turn and answered on the next).
   Older records do not carry F6's fields; what they already carry is used where it says the same thing (`derived` below),
   and SIGNALS_NEW_ONLY names the signals only new records show. */
export const SIGNALS = Object.freeze(['double-handled', 'hand-up', 'late-decision', 're-asked', 'corrected', 'cut-off', 'fresh-without-lookup', 'calendar-without-read',
  'offer-accepted-not-done', 'lookup-query-off-subject', 'followup-other-topic', 'deep-declined-without-lookup', 'repeated-own-line', 'guardrail-refusal', 'tool-missed-files', 'tool-missed-mail']);
/** Signals only records made from Gate F on can show (their facts were not recorded before). */
export const SIGNALS_NEW_ONLY = Object.freeze(['offer-accepted-not-done', 'lookup-query-off-subject']);
/** What sleep can do about each signal: a routing pin (the per-intent rates), a decision lesson (the correct typed fields),
 *  a memory fix (consolidation), or nothing in its reach ("seen, nothing sleep can change": counted, never dropped). */
export const REMEDY = Object.freeze({
  'double-handled': 'pin', 'hand-up': 'pin', 'late-decision': 'pin', 're-asked': 'pin', corrected: 'pin', 'cut-off': 'pin', 'guardrail-refusal': 'pin',
  'fresh-without-lookup': 'lesson', 'calendar-without-read': 'lesson', 'followup-other-topic': 'lesson', 'deep-declined-without-lookup': 'lesson', 'offer-accepted-not-done': 'lesson',
  'lookup-query-off-subject': 'none', 'repeated-own-line': 'none', 'tool-missed-files': 'none', 'tool-missed-mail': 'none',
});
const sameLine = (a, b) => { const n = (x) => String(x ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/[.!?…\s]+$/, '').trim(); return !!n(a) && n(a) === n(b); };
const looked = (route) => Array.isArray(route?.webLookup?.sources) && route.webLookup.sources.length > 0;
const toolMissed = (r, kind) => (Array.isArray(r?.apple?.tools) ? r.apple.tools : []).some((t) => String(t?.capability ?? '').includes(kind) && !['ok', 'repeat'].includes(String(t?.outcome)));
/** v6.8.8.3 Gate E3.2. A cut-off is friction only when Ty really cut her off: he barged in or pressed Stop while her reply
 *  was audibly playing, and the echo judge did not drop the words that did it. g0-cutoffs measured 19 in a week: no
 *  barge-in, no Stop, and 12 a late transcript correction restarting her reply. A restart (the late revision restarted
 *  or joined the turn, or this is the reply it replaced) is LocAI correcting its own hearing: not friction, never
 *  learned from, never evidence for a pin or a habit. A cut-off with no recorded facts (before v6.8.8.3 Gate 0) is not
 *  evidence either. Each cut-off counts once, because both records a restart leaves are excluded. From the record's
 *  own fields only. */
export function cutOffEvidence(r) {
  const o = r?.outcome ?? {}, f = o.cutOffFacts;
  if (o.cutOff !== true || !f) return false;
  if (o.lateRevision === 'restarted' || o.lateRevision === 'joined' || o.unheardReason === 'late-revision') return false;
  if (f.echo === 'drop' || f.playing !== true) return false;
  return o.endedBy === 'barge-in' || o.endedBy === 'interrupt-control';
}
/** A restart: her reply was cut by LocAI's own late transcript correction. Never evidence of anything Ty wanted. */
export const isRestart = (r) => { const o = r?.outcome ?? {}; return o.lateRevision === 'restarted' || o.lateRevision === 'joined' || o.unheardReason === 'late-revision'; };
/** What went wrong on one turn, from its record (and the record before it in the conversation, when given). */
export function frictionOf(r, prev = null) {
  const route = r?.route ?? {}, o = r?.outcome ?? {};
  const out = [];
  if (r?.answeredBy === 'apple-then-qwen') out.push('double-handled');
  if (route.handUp) out.push('hand-up');
  // v6.8.8.3 Gate E3.1: the record stores `decisionLate` (hybridBrain's held placeholder); `lateDecision` was never written.
  if (route.decisionLate === true || route.lateDecision || (Array.isArray(r?.waits) && r.waits.some((w) => w?.name === 'late-decision'))) out.push('late-decision');
  if (o.reaskedWithin30s) out.push('re-asked');
  if (o.ownerCorrection) out.push('corrected');
  if (cutOffEvidence(r)) out.push('cut-off');
  // S2b (Ty's review): the record's own answeredBy (route has none: the recorder keeps it beside the route), so an
  // unanswered turn never trips this.
  if (route.needsFreshInformation === true && !looked(route) && r?.answeredBy !== 'none' && route.tier === 'apple-model') out.push('fresh-without-lookup');
  const readCalendar = Array.isArray(route.restrictedSources) && route.restrictedSources.some((s) => String(s?.kind ?? s).includes('calendar'));
  if (route.intent === 'calendar' && !readCalendar && !route.hostRead) out.push('calendar-without-read');
  // S2 (Gate F's F6 fields). Her offer on the turn before, and this turn stayed on its subject, yet no lookup of it answered.
  const offered = !!prev?.route?.offer && prev.sessionId === r?.sessionId;
  if (offered && (route.offerAccepted?.ran === false || (route.continuesTopic === true && !route.offerAccepted && !looked(route)))) out.push('offer-accepted-not-done');
  // The lookup asked something that is neither the offered subject nor this turn's own subject: after her offer, on a turn
  // the decision kept on that subject, the query came from the turn's own words.
  if (offered && route.continuesTopic === true && route.lookup && route.lookup.source === 'turn') out.push('lookup-query-off-subject');
  // The pages of the answer before were reused and Ty asked again or corrected it. Older records: LocAI's own reason
  // marker of a pages follow-up (webLookup.ts followUp's `why`) stands for route.lookup.followUp.
  const followUp = route.lookup?.followUp === true || (route.intent === 'web' && /^A follow-up about the pages read/.test(String(route.reason ?? '')));
  if (followUp && (o.reaskedWithin30s || o.ownerCorrection)) out.push('followup-other-topic');
  // The deep seat declined and no lookup ran. Older records: its non-answer (or the F4 refusal: a hand-up with no web on a
  // turn the decision called not fresh) with nothing looked up.
  const deepNoWeb = !looked(route) && (route.deepDeclined || (route.nonAnswer?.by === 'qwen' && route.nonAnswer.kind === 'wording') || (route.handUp?.by === 'qwen' && route.handUp.web === 'none' && route.needsFreshInformation === false));
  if (deepNoWeb) out.push('deep-declined-without-lookup');
  // Her reply word for word her previous one. Older records: the two replies' text, kept locally.
  if (route.repeatedOwnLine === true || (prev && prev.sessionId === r?.sessionId && sameLine(r?.text?.response, prev?.text?.response))) out.push('repeated-own-line');
  // D5 items not built before: a guardrail refusal (the decision's own refusal, or Apple's on the answer: route.guardrail
  // from Gate S on, LocAI's own escalation reason before), and tool chances for files and mail Apple asked for and did not get.
  if (route.refusal === true || route.guardrail || /^Apple guardrail declined/.test(String(route.escalationReason ?? ''))) out.push('guardrail-refusal');
  if (toolMissed(r, 'file') || toolMissed(r, 'spotlight') || (route.intent === 'file-search' && route.answeredBy !== 'none' && !(Array.isArray(r?.apple?.tools) && r.apple.tools.some((t) => /file|spotlight/.test(String(t?.capability ?? '')) && t?.outcome === 'ok')) && !route.hostRead)) out.push('tool-missed-files');
  if (toolMissed(r, 'mail')) out.push('tool-missed-mail');
  return out;
}
const isDeep = (r) => ['qwen', 'apple-then-qwen', 'cloud'].includes(r?.answeredBy) || r?.route?.deepBrain != null;

/** The previous record in the same conversation, for each record (by time). Pure. */
export function previousInSession(records) {
  const bySession = new Map(), prev = new Map();
  for (const r of [...(records ?? [])].sort((a, b) => (a?.at ?? 0) - (b?.at ?? 0))) {
    const k = r?.sessionId ?? '';
    if (bySession.has(k)) prev.set(r, bySession.get(k));
    bySession.set(k, r);
  }
  return prev;
}
/* v6.8.8.3 Gate 0 (G0.2, bug 1). Cause (Ty's Mac, 11-26 16:59 to 11-27 09:23: five passes, each 6 steps, 3 candidates,
   0 kept, and the private cloud at callsLeft 0, why nightly-cap, with one turn of Ty's in that time): a lesson the pass
   drafts was never checked against `tried`. `draftable` (below) left out only the turns of this pass's own candidates, so
   the same turns came back every pass; the draft step spent a private-cloud call before anything was checked; and the
   drafted candidate's id (`lesson:<fields>:<text>`) named what the drafter chose, so even a check on it would have missed
   a draft that chose another field. A rule lesson skipped as tried also left its turn draftable. Now every candidate has a
   stable `key` for what it is about (the signal, the intent, the field where one is known, and the source turn ids), never
   the wording or the drafter's choice; `tried` is keyed by it; a draft is checked BEFORE its call; and a turn any lesson
   candidate claimed (kept, skipped or tried) is never draftable. A candidate is tried again only when evidence newer than
   its last try arrives. */
const sortedIds = (xs) => [...new Set((xs ?? []).map(String))].sort().join(',');
/** The stable key of a candidate: what it is about, not how it is worded. Pure. */
export function candidateKey(c) {
  if (c?.kind === 'routing-pin') return `pin:${c.intent}:${c.pin ?? 'deep'}`;   // the pin's id since S1: already stable
  if (c?.kind === 'draft') return `draft|${[...(c.signals ?? [])].sort().join('+')}|${c.intent ?? 'unknown'}|${sortedIds(c.sources)}`;
  return `lesson|${c?.signal ?? ''}|${c?.intent ?? 'unknown'}|${Object.keys(c?.fields ?? {}).sort().join('+')}|${sortedIds(c?.sources)}`;
}
/** S1, G0.2: was a candidate tried already, with no new evidence since? `tried` maps a candidate's stable key → { at, keep }
 *  (entries written before G0.2 are keyed by the old id, which is still read). */
export const triedBefore = (c, tried) => { const t = tried?.[c.key ?? candidateKey(c)] ?? tried?.[c.id]; return !!t && !(Number.isFinite(c.evidenceAt) && c.evidenceAt > t.at); };
/* G0.2 (item 3). A turn whose intent is truly unknown (none recorded, or the typed decision's own `unknown`) teaches a
   lesson only when the replay can judge it: the replay asks the typed decision again, and a turn whose decision Apple
   refused or that did not match the schema has no decision to ask again. Such a turn is counted as seen, never drafted. */
export const intentKnown = (r) => typeof r?.route?.intent === 'string' && r.route.intent !== 'unknown';
/** v6.8.8.3 Gate E3.3: the intent a lesson is filed under. The intent the lesson itself teaches when it corrects the
 *  intent; else the record's own intent when it has a real one; `unknown` only when the record truly has none. */
export const lessonIntent = (r, fields) => (typeof fields?.intent === 'string' && fields.intent !== 'unknown' ? fields.intent : intentKnown(r) ? r.route.intent : 'unknown');
/** The decision field a lesson corrects, as the turn record names it. */
const FIELD_ON_ROUTE = Object.freeze({ needs_fresh_information: 'needsFreshInformation', continues_topic: 'continuesTopic', intent: 'intent' });
/** v6.8.8.3 Gate E3.3: is this turn one a lesson is about? One of the two live lessons was filed under `unknown`, an
 *  intent the router gave 18 turns in a week, so a watch by intent alone might never see a turn. A lesson is watched by
 *  what it corrects: a turn whose decision gave the corrected field the lesson's value (the lesson at work), or a turn
 *  that shows the lesson's own source signal (the fault it was made for, again), as well as its intent when it has one. */
export function lessonTouches(change, r, friction = frictionOf(r)) {
  if (change?.signal && friction.includes(change.signal)) return true;
  for (const [k, v] of Object.entries(change?.fields ?? change?.lesson?.fields ?? {})) { const on = FIELD_ON_ROUTE[k]; if (on && r?.route?.[on] === v) return true; }
  return false;
}
export const replayCanJudge = (r) => intentKnown(r) || (r?.route?.tier === 'apple-model' && r.route.refusal !== true && r.route.schemaValid !== false);

/** D5, S1, S2. Candidates from the last MINE_WINDOW_DAYS of records (any order). `known` holds what is already pinned or
 *  taught, `dismissed` patterns Ty dismissed, `tried` candidates already replayed (skipped unless newer evidence arrived).
 *  `seen` counts the signals with no remedy in sleep's reach ("seen, nothing sleep can change"); `signals` counts every one. */
export function mineFriction(records, { since = 0, known = { pins: {}, lessons: [] }, dismissed = [], tried = {}, draftsLeft = LESSONS_PER_NIGHT } = {}) {
  const all = (records ?? []).filter((r) => r?.route && r?.mode === 'qwen-apple');
  const prevOf = previousInSession(all);
  const day = all.filter((r) => (r?.at ?? 0) >= since);
  const fr = new Map(day.map((r) => [r, frictionOf(r, prevOf.get(r) ?? null)]));
  const perIntent = {}, signals = {}, seen = {};
  for (const r of day) {
    const intent = r.route.intent ?? 'unknown', f = fr.get(r), deep = isDeep(r);
    const p = perIntent[intent] ??= { turns: 0, apple: 0, deep: 0, appleFriction: 0, deepFriction: 0, kinds: {} };
    p.turns++; if (deep) p.deep++; else p.apple++;
    const pinable = f.filter((k) => REMEDY[k] === 'pin');
    if (pinable.length) { if (deep) p.deepFriction++; else p.appleFriction++; }
    for (const k of f) { p.kinds[k] = (p.kinds[k] ?? 0) + 1; signals[k] = (signals[k] ?? 0) + 1; if (REMEDY[k] === 'none') seen[k] = (seen[k] ?? 0) + 1; }
  }
  const out = [], skipped = { pinned: 0, taught: 0, dismissed: 0, tried: 0 };
  const skip = new Set(dismissed);
  const misses = [];
  for (const [intent, p] of Object.entries(perIntent)) {
    if (intent === 'unknown') continue;
    const appleRate = p.apple ? p.appleFriction / p.apple : 0, deepRate = p.deep ? p.deepFriction / p.deep : 0;
    const key = `pin:${intent}:deep`;
    const bars = { turns: p.apple >= MINE.minTurns, rate: appleRate >= MINE.frictionRate, worse: appleRate > deepRate };
    if (!(bars.turns && bars.rate && bars.worse)) { if (p.appleFriction) misses.push({ intent, turns: p.turns, appleShare: p.turns ? r2(p.apple / p.turns) : 0, frictionRate: r2(appleRate), missed: Object.entries(bars).filter(([, v]) => !v).map(([k]) => k) }); continue; }
    const srcRecs = day.filter((r) => (r.route.intent ?? 'unknown') === intent && !isDeep(r) && fr.get(r).some((k) => REMEDY[k] === 'pin'));
    const c = { id: key, key, kind: 'routing-pin', intent, pin: 'deep', sources: srcRecs.slice(0, MINE.sourceCap).map((r) => r.turnId), evidenceAt: Math.max(0, ...srcRecs.map((r) => r.at ?? 0)),
      evidence: { light: { turns: p.apple, friction: p.appleFriction, rate: r2(appleRate) }, deep: { turns: p.deep, friction: p.deepFriction, rate: r2(deepRate) }, windowDays: MINE_WINDOW_DAYS },
      why: `${p.appleFriction} of ${p.apple} ${intent} turns Apple answered went wrong (${Object.entries(p.kinds).filter(([k]) => REMEDY[k] === 'pin').map(([k, n]) => `${k} ${n}`).join(', ')}); the deep seat's ${intent} turns: ${p.deepFriction} of ${p.deep}.` };
    if (known.pins?.[intent]) { skipped.pinned++; continue; }
    if (skip.has(key)) { skipped.dismissed++; continue; }
    if (triedBefore(c, tried)) { skipped.tried++; continue; }
    out.push(c);
  }
  let unjudgeable = 0;
  const claimed = new Set();   // G0.2: turns a lesson candidate claimed, kept or skipped: never drafted again
  // Lessons: a turn whose own record shows the decision's typed field was wrong. One lesson per field and message shape.
  const taught = new Set((known.lessons ?? []).map((l) => l.text));
  for (const r of [...day].sort((a, b) => (b.at ?? 0) - (a.at ?? 0))) {
    const f = fr.get(r), text = String(r?.text?.prompt ?? '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > LESSON_TEXT_CHARS || r.route.tier !== 'apple-model') continue;
    if (!replayCanJudge(r)) { if (f.some((k) => REMEDY[k] === 'lesson')) unjudgeable++; claimed.add(r.turnId); continue; }
    let fields = null, why = '', signal = null;
    if (f.includes('fresh-without-lookup') && (f.includes('re-asked') || f.includes('corrected'))) { fields = { needs_fresh_information: true }; why = 'answered without a lookup, then re-asked or corrected'; signal = 'fresh-without-lookup'; }
    else if (r.route.needsFreshInformation === false && r.route.handUp && looked(r.route)) { fields = { needs_fresh_information: true }; why = 'the decision said not fresh, and the answer needed a lookup'; signal = 'hand-up'; }
    else if (f.includes('calendar-without-read') === false && r.route.intent !== 'calendar' && Array.isArray(r.route.restrictedSources) && r.route.restrictedSources.some((s) => String(s?.kind ?? s).includes('calendar'))) { fields = { intent: 'calendar' }; why = 'a calendar question the decision did not call calendar'; signal = 'calendar-without-read'; }
    // S2: Gate F's fields. The decision kept a turn on the last topic and its pages were reused, but Ty asked again.
    else if (f.includes('followup-other-topic') && r.route.continuesTopic === true) { fields = { continues_topic: false }; why = 'the pages of the answer before were reused, and Ty asked again or corrected it'; signal = 'followup-other-topic'; }
    // The deep seat needed the web (its hand-up) and the decision had said not fresh.
    else if (f.includes('deep-declined-without-lookup') && r.route.needsFreshInformation === false && r.route.handUp?.by === 'qwen') { fields = { needs_fresh_information: true }; why = 'the deep seat asked for the web and the decision said not fresh'; signal = 'deep-declined-without-lookup'; }
    // His reply to her offer was read as a new subject, and nothing was looked up.
    else if (f.includes('offer-accepted-not-done') && r.route.continuesTopic === false) { fields = { continues_topic: true }; why = 'his answer to her offer was read as a new subject'; signal = 'offer-accepted-not-done'; }
    if (!fields) continue;
    const key = `lesson:${JSON.stringify(fields)}:${text.toLowerCase()}`;
    claimed.add(r.turnId);
    if (out.some((x) => x.id === key)) continue;   // the same lesson from an older turn: counted once
    const c = { id: key, kind: 'decision-lesson', text, fields, intent: lessonIntent(r, fields), sources: [r.turnId], evidenceAt: r.at ?? 0, why, signal };
    c.key = candidateKey(c);
    if (taught.has(text)) { skipped.taught++; continue; }
    if (skip.has(key) || skip.has(c.key)) { skipped.dismissed++; continue; }
    if (triedBefore(c, tried)) { skipped.tried++; continue; }
    out.push(c);
    if (out.filter((x) => x.kind === 'decision-lesson').length >= LESSONS_PER_NIGHT) break;
  }
  // Turns with a lesson signal that no rule above turned into a lesson: the private cloud may draft one (sleep.mjs), AFM's
  // replay decides. Their ids, newest first, a few.
  // G0.2: each draft carries its stable key; one tried already (with no newer evidence) or dismissed is skipped here,
  // before any call, and a turn a lesson candidate claimed is not drafted. At most `draftsLeft` (the nightly cap's rest).
  const draftable = [];
  for (const r of [...day].sort((a, b) => (b.at ?? 0) - (a.at ?? 0))) {
    if (draftable.length >= Math.min(MINE.sourceCap, Math.max(0, draftsLeft))) break;
    if (r.route.tier !== 'apple-model' || !fr.get(r).some((k) => REMEDY[k] === 'lesson') || claimed.has(r.turnId) || out.some((c) => c.sources.includes(r.turnId))) continue;
    if (!String(r?.text?.prompt ?? '').trim() || String(r.text.prompt).length > LESSON_TEXT_CHARS) continue;
    if (!replayCanJudge(r)) { unjudgeable++; continue; }
    const d = { kind: 'draft', turnId: r.turnId, signals: fr.get(r).filter((k) => REMEDY[k] === 'lesson'), intent: r.route.intent ?? 'unknown', sources: [r.turnId], evidenceAt: r.at ?? 0 };
    d.key = candidateKey(d);
    if (skip.has(d.key)) { skipped.dismissed++; continue; }
    if (triedBefore(d, tried)) { skipped.tried++; continue; }
    draftable.push(d);
  }
  return { perIntent, candidates: out, turns: day.length, signals, seen, skipped, misses, draftable, unjudgeable };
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
export const caseOk = (c, v) => v && v.intent === c.intent && (c.fresh === undefined || v.needs_fresh_information === c.fresh);
/** D6. A lesson replayed offline: source turns and the routing set, without and with it. `decide(prompt, instructions,
 *  schema, signal)` is Apple's typed decision; `instructions` the router's own with the lessons live now. */
/* S2b (Ty's review): the routing set's "before" side depends only on the lessons live now, so it is computed once per pass
   and handed in (`baseline`: { key, ok: Map(caseId → right) }); a new one is made only when the live slice changed (a
   lesson was kept). Before, every lesson asked the 61 cases twice (122 calls, about 7 minutes for three lessons). */
/* v6.8.8.3 Gate E5: a lesson that passed replayLesson is then asked the other ways its source turns were said
   (sleepDream.mjs). `variations` = one list per source. Kept only when, with the lesson, the decision gets at least
   `mustFix` of each source's variations right. Asked after the replay, so a lesson the replay rejects costs nothing more. */
export async function replayVariations({ lesson, variations, decide, instructions, schema, live = [], signal, mustFix = 2 }) {
  const after = lessonsSlice([...live, { ...lesson, proven: false, at: Number.MAX_SAFE_INTEGER }]).text;
  const ins = after ? `${instructions}\n${after}` : instructions;
  const want = (v) => Object.entries(lesson.fields).every(([k, x]) => v?.[k] === x);
  /* v6.8.8.6 session 4 (D4): a decide call that throws (not an abort) could not run. A group whose missing answers could
     still have reached `mustFix` is undecided: the lesson stays pending with the reason ('check-unavailable'), and is tried
     again on a later pass. Only answers that came and disagreed count against it. */
  let n = 0, fixed = 0, unavailable = 0, keep = variations.length > 0, undecided = false;
  for (const group of variations) {
    let got = 0, missing = 0;
    for (const v of group) { n++; let values = null;
      try { values = (await decide(v.text, ins, schema, signal))?.values ?? null; } catch (e) { if (signal?.aborted) throw e; missing++; unavailable++; continue; }
      if (want(values)) { got++; fixed++; } }
    if (group.length < mustFix) keep = false;
    else if (got < mustFix) { if (got + missing >= mustFix) undecided = true; else keep = false; }
  }
  return { keep: keep && !undecided, pending: keep && undecided, n, fixed, unavailable, mustFix };
}
export async function replayLesson({ lesson, sources, dataset, decide, instructions, schema, live = [], signal, baseline = null }) {
  const before = lessonsSlice(live).text, after = lessonsSlice([...live, { ...lesson, proven: false, at: Number.MAX_SAFE_INTEGER }]).text;
  const withL = (s) => (s ? `${instructions}\n${s}` : instructions);
  /* v6.8.8.6 session 4 (D4): a decide call that throws (not an abort) could not run: UNAVAILABLE, not a wrong answer.
     Before, it counted as a miss. A replay with any check that could not run decides nothing: the candidate stays pending,
     with the reason, and a later pass tries it again. Only checks that ran and disagreed count against it. */
  let unavailable = 0;
  const ask = async (text, ins) => { try { return (await decide(text, ins, schema, signal))?.values ?? null; } catch (e) { if (signal?.aborted) throw e; unavailable++; return UNAVAILABLE; } };
  const want = (v) => v !== UNAVAILABLE && Object.entries(lesson.fields).every(([k, x]) => v?.[k] === x);
  let srcBefore = 0, srcAfter = 0;
  for (const s of sources) { if (want(await ask(s.text, withL(before)))) srcBefore++; if (want(await ask(s.text, withL(after)))) srcAfter++; }
  const lost = [], gained = [];
  let setBefore = 0, setAfter = 0;
  const key = `${before}\u0000${JSON.stringify(schema?.fields?.map((f) => f.name) ?? [])}`;
  const base = baseline && baseline.key === key ? baseline : { key, ok: new Map() };
  for (const c of dataset ?? []) {
    const input = c.input ?? c.text;
    if (!base.ok.has(c.id)) { const v = await ask(input, withL(before)); if (v === UNAVAILABLE) continue; base.ok.set(c.id, caseOk(c, v)); }   // never cached unrun
    const vb = await ask(input, withL(after)); if (vb === UNAVAILABLE) continue;
    const a = base.ok.get(c.id), b = caseOk(c, vb);
    if (a) setBefore++; if (b) setAfter++;
    if (a && !b) lost.push(c.id); if (!a && b) gained.push(c.id);
  }
  if (unavailable) return { keep: false, pending: true, why: 'check-unavailable', unavailable, sources: { n: sources.length, before: srcBefore, after: srcAfter }, set: { n: (dataset ?? []).length, before: setBefore, after: setAfter, lost, gained }, guardrail: 'not-affected', baseline: base, baselineReused: base === baseline };
  const keep = srcAfter > srcBefore && lost.length === 0;
  return { keep, sources: { n: sources.length, before: srcBefore, after: srcAfter }, set: { n: (dataset ?? []).length, before: setBefore, after: setAfter, lost, gained }, guardrail: 'not-affected', baseline: base, baselineReused: base === baseline };
}
/* S2b (Ty's review). Cause: mineFriction proposes a deep pin only for intents Apple answered enough of, which are the
   fast-lane intents, and the old check refused any pin whose intent had a fast-lane case in the routing set, so it vetoed
   exactly the pins it was built to propose; and it called itself a replay while reporting every source turn as improved.
   A pin is now refused only for the protected trivial intents (router/router.ts SIMPLE: small talk, sums, unit
   conversions, definitions), kept for any other intent with source turns, and guarded by the watchdog and Undo. Its number
   is EVIDENCE, not a replay score: the intent's light-lane and deep-seat friction rates over the mining window. */
export const PIN_PROTECTED = Object.freeze(['small-talk', 'math', 'unit-conversion', 'definition']);
export function replayPin({ candidate }) {
  const sources = candidate.sources ?? [];
  if (PIN_PROTECTED.includes(candidate.intent)) return { keep: false, why: 'protected-intent', kind: 'evidence', evidence: candidate.evidence ?? null };
  const keep = sources.length > 0;
  return { keep, ...(keep ? {} : { why: 'no-source-turns' }), kind: 'evidence', evidence: candidate.evidence ?? null, sources: { n: sources.length } };
}

/** D7 watchdog. For a change (pin or lesson, with its intent and when it was made): its intent's rate of re-asks,
 *  corrections and hand-ups over the WATCH_TURNS real turns after it, against the same rate over the WATCH_BASE_DAYS before
 *  it. 'revert' when worse, 'proven' after WATCH_TURNS turns that are not, else 'watching'. */
export function watchdog({ change, records }) {
  const lesson = change?.kind === 'decision-lesson', signal = change?.signal ?? change?.lesson?.signal ?? null;
  const bad = (r) => { const f = frictionOf(r); return f.includes('re-asked') || f.includes('corrected') || f.includes('hand-up') || (lesson && !!signal && f.includes(signal)); };
  // G0.2: a turn with no recorded intent is not one of the change's intent (before, it counted as `unknown`).
  // E3.3: a lesson is also watched by the field it corrects and its source signal (lessonTouches), so one filed under
  // `unknown` still sees turns. A restart is never a watched turn.
  const real = change?.intent && change.intent !== 'unknown';
  const mine = (records ?? []).filter((r) => r?.mode === 'qwen-apple' && !isRestart(r) && ((real && r?.route?.intent === change.intent) || (lesson && lessonTouches({ ...change, signal }, r)) || (!lesson && r?.route?.intent === change.intent)));
  const after = mine.filter((r) => r.at > change.at).sort((a, b) => a.at - b.at).slice(0, WATCH_TURNS);
  const before = mine.filter((r) => r.at <= change.at && r.at > change.at - WATCH_BASE_DAYS * DAY);
  const rate = (xs) => (xs.length ? xs.filter(bad).length / xs.length : 0);
  const a = rate(after), b = rate(before);
  // S2b (Ty): worse by more than two turns' worth, after at least WATCH_MIN_TURNS turns, so one noisy turn never reverts it.
  const verdict = after.length >= WATCH_MIN_TURNS && a - b > 2 / after.length ? 'revert' : after.length >= WATCH_TURNS ? 'proven' : 'watching';
  return { verdict, after: { n: after.length, rate: r2(a) }, before: { n: before.length, rate: r2(b) } };
}
