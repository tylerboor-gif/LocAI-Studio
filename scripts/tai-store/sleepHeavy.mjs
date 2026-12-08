// ── scripts/tai-store/sleepHeavy.mjs (v6.8.8.6 session 4, Gate E) — the heavier overnight step ────────────────────────────
// Before (v6.8.8.2): "propose one, probe it": for a turn that went wrong, the private cloud (or Apple on device) drafted ONE
// lesson and Apple on device replayed it. Now, once a night, for ONE problem the night picks (a friction pattern: a turn
// whose routing decision went wrong), the step:
//   1. looks the lesson library up for that kind of problem and that kind of turn (earlier nights' entries are shown to
//      the drafter as reference; the last change is never inherited whole);
//   2. drafts TWO candidates for the same fix (one field and its right value): A, general (examples that fit any turn),
//      and B, for that kind of turn (examples of turns like it). One private-cloud call; Apple on device when it cannot;
//   3. runs all three arms (as she is now, with A, with B) on the same cases: the source turn and its variations;
//   4. keeps only supported edits: a part (one example line) is supported when its arm fixed a case "now" got wrong and
//      broke none "now" got right, and, in a two-part candidate, the part alone fixes one too. The supported parts are
//      composed into ONE change, which is run once more (the cases, and the routing set, losing nothing) before it is kept;
//   5. writes a library entry for a kept change (when it applies, the lesson, the evidence with its turn ids).
// Evidence has a typed source: her own replay ('own-replay'), or a reference answer from a named brain ('reference',
// with `brain`): a case may carry `reference.values`, and then it is judged against them. Nothing fills the second kind in
// this build; the slot and its judging path are here and tested.
// Habit candidates and failed practice steps keep their existing steps (sleepHabits.mjs dreamTest, sleepPractice.mjs);
// GATE_E.md says why. Persona: the change is a routing-decision lesson (ALLOWED_CHANGES 'decision-lesson'), never the
// persona. Caps: its calls go through the pass's pccAsk (the 40-in-24-h cap) and its draft counts as one of the night's 3.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export const HEAVY_PROBLEMS_PER_NIGHT = 1;
export const HEAVY_MAX_PARTS = 2;
export const HEAVY_EXAMPLE_CHARS = 140;
export const HEAVY_LIBRARY_LOOKUP = 3;
export const HEAVY_HUB_LESSONS = 3;
export const EVIDENCE_SOURCES = Object.freeze(['own-replay', 'reference']);
/** Why a heavy step stopped, as codes (night-1 counts them). */
export const HEAVY_STOPS = Object.freeze(['kept', 'nothing-to-try', 'no-draft', 'unsupported', 'composed-failed', 'set-lost', 'check-unavailable', 'cap', 'conversation']);

const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').replace(/["“”]/g, '').trim().slice(0, n);
const wordsOf = (s) => new Set((String(s ?? '').toLowerCase().match(/[a-z0-9']+/g) ?? []).filter((w) => w.length > 3));

/* ── the lesson library ─────────────────────────────────────────────────────────────────────────────────────────────── */
/** `.locai/tai/sleep/library.json` {rev, entries}. An entry: { id, at, kind, label, field, value, applies, lessons[],
 *  evidence[{ source, brain?, turnIds, cases, fixed, broke }], changeId, undone? }. */
export function libraryStore(dir) {
  const file = join(dir, 'library.json');
  const read = () => { try { const j = JSON.parse(readFileSync(file, 'utf8')); return { rev: Number(j.rev) || 0, entries: Array.isArray(j.entries) ? j.entries : [] }; } catch { return { rev: 0, entries: [] }; } };
  const write = (entries) => { mkdirSync(dir, { recursive: true }); const next = { rev: read().rev + 1, entries: entries.slice(-200) }; const tmp = `${file}.tmp`; writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 }); renameSync(tmp, file); return next; };
  return {
    read,
    /** Entries for this kind of problem and this kind of turn (newest first, never an undone one). */
    lookup: (kind, label, n = HEAVY_LIBRARY_LOOKUP) => read().entries.filter((e) => e.kind === kind && e.label === label && !e.undone).sort((a, b) => b.at - a.at).slice(0, n),
    add: (entry) => { const e = { id: `lib-${randomBytes(4).toString('hex')}`, ...entry }; write([...read().entries, e]); return e; },
    markUndone: (changeId, at) => { const r = read(); if (!r.entries.some((e) => e.changeId === changeId)) return false; write(r.entries.map((e) => (e.changeId === changeId ? { ...e, undone: at } : e))); return true; },
  };
}

/* ── the Hub's job lessons (practice material for Hub-related turns) ─────────────────────────────────────────────────── */
/** The page posts its job lessons (src/utils/hubLessons.ts JobLesson; IndexedDB) to POST /tai/sleep/hub-lessons; they are
 *  kept bounded in `.locai/tai/sleep/hub-lessons.json`. Only `applies`, `lessons` and `evidence` lines, the job's name and
 *  when it ended are kept; never its spend. */
export function hubLessonsStore(dir) {
  const file = join(dir, 'hub-lessons.json');
  const read = () => { try { const j = JSON.parse(readFileSync(file, 'utf8')); return Array.isArray(j.lessons) ? j.lessons : []; } catch { return []; } };
  return {
    read,
    put(list) {
      const kept = (Array.isArray(list) ? list : []).filter((l) => l && typeof l.jobId === 'string').slice(-40).map((l) => ({
        jobId: clean(l.jobId, 80), jobName: clean(l.jobName, 80), at: Number(l.at) || 0, ended: ['done', 'stopped', 'draft-opened'].includes(l.ended) ? l.ended : 'done',
        applies: clean(l.applies, 200), lessons: (Array.isArray(l.lessons) ? l.lessons : []).slice(0, 3).map((x) => clean(x, 200)).filter(Boolean),
        evidence: (Array.isArray(l.evidence) ? l.evidence : []).slice(0, 3).map((x) => clean(x, 200)).filter(Boolean) }));
      mkdirSync(dir, { recursive: true }); const tmp = `${file}.tmp`; writeFileSync(tmp, JSON.stringify({ lessons: kept }), { mode: 0o600 }); renameSync(tmp, file);
      return { kept: kept.length };
    },
  };
}
/** Is a turn record about the Hub? From the decision's own typed fields only (hub_request, work_size), never its words. */
export const hubRelated = (r) => (r?.route?.hubRequest && r.route.hubRequest !== 'none') || r?.route?.workSize === 'job';

/* ── drafting the two candidates ────────────────────────────────────────────────────────────────────────────────────── */
const SYSTEM = 'You help improve the routing decision of Tia, Ty\'s assistant, from her own mistakes. Reply with JSON only.';
/** One private-cloud call: the one field that was wrong and its right value, then two candidates of 1–2 example lines each. */
export function heavyMessages({ text, decided, signals, exchange, fields, label, library = [], hub = [] }) {
  const schema = fields.map((f) => `${f.name} (${f.kind === 'enum' ? (f.choices ?? []).join(' | ') : f.kind}): ${f.description}`).join('\n');
  const earlier = library.length ? `\nEarlier nights learned these for turns like it (reference only; do not copy them):\n${library.map((e) => `- ${e.field}: ${JSON.stringify(e.value)} — ${(e.lessons ?? []).slice(0, 2).join(' / ')}`).join('\n')}` : '';
  const practice = hub.length ? `\nLessons from Ty's Hub jobs (practice material for turns about the Hub):\n${hub.map((h) => `- ${h.applies}: ${(h.lessons ?? []).slice(0, 2).join(' / ')}`).join('\n')}` : '';
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: `This message's routing decision went wrong (${(Array.isArray(signals) ? signals : []).join(', ')}). It is a "${label}" turn.\n${exchange ? `Before it: Ty said: ${exchange.said}\nTia replied: ${exchange.reply}\n` : ''}The message: ${text}\nThe decision said: ${JSON.stringify(decided)}\nThe decision's fields:\n${schema}${earlier}${practice}\nName the ONE field that should have been different and its right value. Then write two candidate lessons for it, each one or two short example messages (at most ${HEAVY_EXAMPLE_CHARS} characters, no quotes) that should get that value: "general" examples that could come up in any conversation, and "kind" examples of "${label}" turns like this one. Reply as {"field": "<name>", "value": <value>, "general": ["…"], "kind": ["…"]} or {"field": null}.` }];
}
/** The draft as { fix: {field: value}, A: [example], B: [example] }, or { why }. Pure. */
export function checkHeavyDraft(reply, { fields, decided, text }) {
  let j = reply;
  if (typeof reply === 'string') { try { const m = /\{[\s\S]*\}/.exec(reply); j = m ? JSON.parse(m[0]) : null; } catch { j = null; } }
  const f = fields.find((x) => x.name === j?.field);
  if (!f) return { why: 'no-field' };
  const v = j.value;
  const valid = f.kind === 'boolean' ? typeof v === 'boolean' : f.kind === 'enum' ? (f.choices ?? []).includes(v) : false;
  if (!valid) return { why: 'invalid-value' };
  if (decided?.[f.name] === v) return { why: 'same-as-decided' };
  const lines = (xs) => [...new Set((Array.isArray(xs) ? xs : []).map((x) => clean(x, HEAVY_EXAMPLE_CHARS)).filter((x) => x.length >= 4))].slice(0, HEAVY_MAX_PARTS);
  const A = lines(j.general), B = lines(j.kind);
  if (!A.length && !B.length) return { why: 'no-examples' };
  return { fix: { [f.name]: v }, A: A.length ? A : [clean(text, HEAVY_EXAMPLE_CHARS)], B: B.length ? B : [clean(text, HEAVY_EXAMPLE_CHARS)] };
}

/* ── the comparison ─────────────────────────────────────────────────────────────────────────────────────────────────── */
/** A case is right when every field of its target matches: the fix (own replay) or a named brain's reference answer. */
export const caseTarget = (c, fix) => (c?.reference?.values && typeof c.reference.values === 'object' ? c.reference.values : fix);
export const caseRight = (values, target) => values != null && Object.entries(target).every(([k, x]) => values?.[k] === x);
/** The lesson objects a set of example lines makes (the sleep lessons' shape). */
export const partLessons = (lines, fix, intent, at = Number.MAX_SAFE_INTEGER) => lines.map((t, i) => ({ id: `heavy-${i}-${t.length}`, text: t, fields: fix, intent: intent ?? null, at, proven: false }));
/** Run one arm (a list of example lines, [] = as she is now) on every case. `ask(text, lessons)` → values | null (could
 *  not run; an abort throws). Returns per-case 'right' | 'wrong' | 'unrun'. */
export async function runArm({ lines, cases, fix, intent, ask, signal }) {
  const out = [];
  for (const c of cases) {
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
    const v = await ask(c.text, partLessons(lines, fix, intent));
    out.push(v === null ? 'unrun' : caseRight(v, caseTarget(c, fix)) ? 'right' : 'wrong');
  }
  return out;
}
/** What an arm did against "now": cases it fixed, cases it broke, and whether any case could not be judged. Pure. */
export function against(now, arm) {
  let fixed = 0, broke = 0, unrun = 0;
  now.forEach((n, i) => { const a = arm[i]; if (n === 'unrun' || a === 'unrun') { unrun++; return; } if (n === 'wrong' && a === 'right') fixed++; if (n === 'right' && a === 'wrong') broke++; });
  return { fixed, broke, unrun, right: arm.filter((x) => x === 'right').length };
}
/** Which parts the comparison supports. `alone`: per part, its run alone (only asked for two-part candidates). Pure. */
export function supportedParts({ A, B, vsA, vsB, alone = new Map() }) {
  const out = [];
  for (const [arm, parts, vs] of [['A', A, vsA], ['B', B, vsB]]) {
    if (!(vs.fixed > 0 && vs.broke === 0)) continue;
    for (const p of parts) {
      if (parts.length === 1) { out.push({ arm, text: p }); continue; }
      const a = alone.get(p);
      if (a && a.fixed > 0 && a.broke === 0) out.push({ arm, text: p });
    }
  }
  const seen = new Set();
  return out.filter((p) => (seen.has(p.text.toLowerCase()) ? false : (seen.add(p.text.toLowerCase()), true))).slice(0, HEAVY_MAX_PARTS * 2);
}

/**
 * One heavy step for one friction problem. Every model call is injected:
 *   draft(messages) → { text, why } (the private cloud through the pass's pccAsk; text null when it may not write)
 *   draftOnDevice() → { fix, A, B } | null (Apple's fallback; one field and value, examples from the source and a variation)
 *   variations(text) → [string] (the pass's own variation writer)
 *   ask(text, lessons) → values | null (Apple on device's decision with those lessons added; null = could not run)
 *   setCheck(lessons) → { lost: [ids], unrun } (the routing set with the composed lessons, against the set now)
 * Returns { stop, journal facts, keep?: { lines, fix } }.
 */
export async function heavyFriction({ problem, fields, label, library = [], hub = [], draft, draftOnDevice = null, variations, ask, setCheck, signal = null }) {
  const facts = { kind: 'friction', label, candidates: 0, arms: 0, cases: 0, decisions: 0, supported: 0, kept: 0, libraryLookedUp: library.length, hubLessonsRead: hub.length, proposed: 'none', evidence: [] };
  const counted = (fn) => async (...a) => { facts.decisions++; return fn(...a); };
  const askC = counted(ask);
  const asked = await draft(heavyMessages({ ...problem, fields, label, library, hub }));
  let d = asked?.text != null ? checkHeavyDraft(asked.text, { fields, decided: problem.decided, text: problem.text }) : null;
  if (asked?.text != null) facts.proposed = 'pcc';
  if ((!d || d.why) && asked?.text == null && draftOnDevice) { d = await draftOnDevice(); if (d) facts.proposed = 'afm'; }
  if (!d || d.why) return { stop: 'no-draft', why: d?.why ?? asked?.why ?? 'no-model', facts };
  facts.candidates = 2;
  const cases = [{ text: problem.text, turnId: problem.turnId }, ...(await variations(problem.text)).map((t) => ({ text: t, turnId: problem.turnId, variation: true }))];
  facts.cases = cases.length;
  const run = (lines) => { facts.arms++; return runArm({ lines, cases, fix: d.fix, intent: problem.intent, ask: askC, signal }); };
  const now = await run([]), armA = await run(d.A), armB = await run(d.B);
  const vsA = against(now, armA), vsB = against(now, armB);
  facts.compared = { now: now.filter((x) => x === 'right').length, A: vsA, B: vsB };
  if (vsA.unrun || vsB.unrun) return { stop: 'check-unavailable', facts, draft: d };
  const alone = new Map();
  for (const [parts, vs] of [[d.A, vsA], [d.B, vsB]]) if (parts.length > 1 && vs.fixed > 0 && vs.broke === 0) for (const p of parts) alone.set(p, against(now, await run([p])));
  const parts = supportedParts({ A: d.A, B: d.B, vsA, vsB, alone });
  facts.supported = parts.length;
  if (!parts.length) return { stop: 'unsupported', facts, draft: d };
  const lines = parts.map((p) => p.text);
  const composed = await run(lines), vsC = against(now, composed);
  facts.composed = vsC;
  if (vsC.unrun) return { stop: 'check-unavailable', facts, draft: d };
  if (!(vsC.fixed >= Math.max(vsA.fixed, vsB.fixed) && vsC.broke === 0)) return { stop: 'composed-failed', facts, draft: d };
  const set = await setCheck(partLessons(lines, d.fix, problem.intent));
  facts.set = { lost: set.lost.length, unrun: set.unrun ?? 0, n: set.n ?? null };
  if (set.unrun) return { stop: 'check-unavailable', facts, draft: d };
  if (set.lost.length) return { stop: 'set-lost', facts, draft: d };
  const refCases = cases.filter((c) => c.reference), own = cases.length - refCases.length;
  facts.evidence = [{ source: 'own-replay', turnIds: [problem.turnId], cases: own, fixed: vsC.fixed, broke: vsC.broke },
    ...[...new Set(refCases.map((c) => c.reference.brain))].map((brain) => ({ source: 'reference', brain, turnIds: [problem.turnId], cases: refCases.filter((c) => c.reference.brain === brain).length }))];
  facts.kept = lines.length;
  return { stop: 'kept', facts, keep: { lines, fix: d.fix, parts } };
}

/** A library entry for a kept change. Pure. */
export function libraryEntry({ kept, problem, label, changeId, facts, at }) {
  const [[field, value]] = Object.entries(kept.fix);
  return { at, kind: 'friction', label, field, value, applies: `"${label}" turns whose routing decision got ${field} wrong`, lessons: kept.lines, evidence: facts.evidence.map((e) => ({ ...e, turnIds: e.turnIds ?? [problem.turnId] })), changeId };
}
export const libraryFileExists = (dir) => existsSync(join(dir, 'library.json'));
