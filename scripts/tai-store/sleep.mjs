/** v6.8.8.2 Gate D — the sleep pass, version 1 (launcher side). PLAN.md, Gate D; Ty's rulings: memory stays (it is improved
 *  by consolidating, never by cutting), the pass applies its changes itself ("let her rip"), every change is logged, shown
 *  and undoable, and it is not gated on memory pressure "warning", only "critical".
 *
 *  D1  the scheduler and the journal: overnight 01:00–06:00, and in any 30-minute stretch with no conversation, at most one
 *      pass every SLEEP_EVERY_MS. Work is small idempotent steps, each saved to `.locai/tai/sleep/journal.jsonl` as it
 *      finishes, so an interruption loses at most the step in hand and the pass resumes where it stopped. It yields at once
 *      when a conversation starts and under critical memory pressure. Paused by Ty (Health) or with "Idle work" off in
 *      What TIA may do without asking, it stays stopped until he turns it back on (house rule 3).
 *  D2  which brain: AFM screens (a typed judgement on two memories). The deep brain writes nothing in this version; the
 *      handover note is rewritten by the page's own writer when the pass says it is due.
 *  D3  consolidation, applied: duplicates merged, outdated ones superseded, noticed memories re-grounded in Ty's own words,
 *      memories used in replies he corrected or re-asked demoted, anything from a scripted run and LocAI's own text dropped.
 *  D7  only memory and note contents (and, in a later slice, routing pins and the lessons slice) may change; everything
 *      else is refused by `assertAllowed`. Every change is kept with its reason and the row it changed, for Undo.
 *
 *  No word lists: duplicates and subjects come from the store's own similarity and subject key, grounding from the
 *  noticer's own check, LocAI's own text from the host mark (C2) on its turns, scripted runs from Gate M's windows. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { wordSimilarity, NEAR_DUPLICATE, subjectKey } from './memory.mjs';
import { grounding, GROUNDING, inventedSpecifics } from './noticer.mjs';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';
import { recallFit, mineFriction, replayLesson, replayPin, lessonsSlice, watchdog } from './sleepLearn.mjs';

export const SLEEP_WINDOW = Object.freeze({ startHour: 1, endHour: 6 });   // [default] 01:00–06:00, local time
export const QUIET_MS = 30 * 60_000;                                        // [default] 30 minutes with no conversation
export const SLEEP_EVERY_MS = 4 * 3_600_000;                                // Ty, 11-25: at most one pass every four hours
export const TICK_MS = 60_000;
export const PCC_CALLS_PER_NIGHT = 15;                                      // [default] D2
export const SCREEN_PAIRS_PER_PASS = 30;
export const SCREEN_BAND = Object.freeze({ min: 0.45, max: NEAR_DUPLICATE });
export const JOURNAL_KEEP_DAYS = 60;
/** D7: what the sleep pass may change, and what it may never change. */
export const ALLOWED_CHANGES = Object.freeze(['memory-retire', 'memory-demote', 'note-rewrite', 'routing-pin', 'decision-lesson']);
export const FORBIDDEN_CHANGES = Object.freeze(['capability', 'approval', 'permission', 'spend', 'consent', 'persona', 'house-rule', 'source-permission']);
export function assertAllowed(kind) {
  if (!ALLOWED_CHANGES.includes(kind)) throw Object.assign(new Error(`The sleep pass may not change "${String(kind).slice(0, 40)}".`), { code: 'forbidden-change' });
  return kind;
}

const TIER_RANK = { core: 3, known: 2, noticed: 1 };
const LEARNED_SOURCES = new Set(['tai-learned', 'tai-noticed']);
const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const local = (t) => new Date(t);
export const inSleepWindow = (t) => { const h = local(t).getHours(); return h >= SLEEP_WINDOW.startHour && h < SLEEP_WINDOW.endHour; };
const dayKey = (t) => { const d = local(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** May a pass run (or go on) now? Pure. `scheduled` asks also whether it is time (the window, or a quiet stretch). */
export function mayRun({ now, live, critical, idleWork, paused, lastConversationAt, scheduled = true }) {
  if (paused) return { ok: false, why: 'paused' };
  if (!idleWork) return { ok: false, why: 'idle-work-off' };
  if (live) return { ok: false, why: 'conversation' };
  if (critical) return { ok: false, why: 'memory-critical' };
  if (!scheduled) return { ok: true, why: 'asked' };
  if (inSleepWindow(now)) return { ok: true, why: 'overnight' };
  if (Number.isFinite(lastConversationAt) && now - lastConversationAt >= QUIET_MS) return { ok: true, why: 'quiet' };
  if (!Number.isFinite(lastConversationAt)) return { ok: true, why: 'quiet' };
  return { ok: false, why: 'not-yet' };
}

/** LocAI's own text on its turns (C2's host mark): the whole reply, or the lead said before her answer. Pure. */
export function hostTextsOf(turns) {
  const out = new Set();
  for (const t of turns ?? []) {
    const h = t?.route?.host, said = String(t?.text?.response ?? '');
    if (!h || !said) continue;
    const piece = h.whole ? said : Number.isInteger(h.leadChars) && h.leadChars > 0 ? said.slice(0, h.leadChars) : '';
    const n = norm(piece);
    if (n.length >= 12) out.add(n);
  }
  return [...out];
}
const refsOf = (m, prefix) => (m.sourceRefs ?? []).filter(r => typeof r === 'string' && r.startsWith(prefix)).map(r => r.slice(prefix.length));
const better = (a, b) => (TIER_RANK[a.tier] ?? 0) - (TIER_RANK[b.tier] ?? 0) || (a.reinforcedCount ?? 0) - (b.reinforcedCount ?? 0) || b.createdAt - a.createdAt;   // > 0: a is the one to keep

/** D3: the consolidation steps for the memories as they are now. Pure; each memory is in at most one step. */
export function planConsolidation({ memories, turns = [], scriptedWindows = [], hostTexts = null }) {
  const live = (memories ?? []).filter(m => !m.deletedAt && m.kind !== 'handover' && m.source !== 'tai-verified');
  const host = hostTexts ?? hostTextsOf(turns);
  const taken = new Set(), steps = [];
  const add = (step, ids) => { if (ids.some(id => taken.has(id))) return; ids.forEach(id => taken.add(id)); steps.push({ id: `${step.kind}:${ids.join('+')}`, ...step }); };
  // 1. Anything TIA picked up during a scripted run (Gate M's windows) is not Ty's.
  for (const m of live) {
    if (!LEARNED_SOURCES.has(m.source)) continue;
    if (scriptedWindows.some(w => Number.isFinite(w?.startedAt) && m.createdAt >= w.startedAt && m.createdAt <= (w.endedAt ?? Infinity))) add({ kind: 'drop-scripted', memoryId: m.id }, [m.id]);
  }
  // 2. LocAI's own words (a reminder, a brief, a status) taken in as if Ty had said them (C2).
  for (const m of live) {
    if (!LEARNED_SOURCES.has(m.source) || !host.length) continue;
    const t = norm(m.text);
    if (host.some(h => t.includes(h))) add({ kind: 'drop-host-text', memoryId: m.id }, [m.id]);
  }
  // 3. A noticed memory must still be in Ty's own words: the noticer's grounding and its invented-specifics check,
  //    against what he said in that conversation (the turn records' prompts). Episodes are summaries: not checked.
  const said = new Map();
  for (const t of turns ?? []) { const p = String(t?.text?.prompt ?? '').trim(); if (p && t.sessionId) { if (!said.has(t.sessionId)) said.set(t.sessionId, []); said.get(t.sessionId).push(p); } }
  for (const m of live) {
    if (m.source !== 'tai-noticed' || m.kind === 'episode') continue;
    const prompts = refsOf(m, 'session:').flatMap(s => said.get(s) ?? []);
    if (!prompts.length) continue;   // nothing to check against: left as it is
    const ok = prompts.some(p => grounding(m.text, p) >= GROUNDING && !inventedSpecifics(m.text, p).length);
    if (!ok) add({ kind: 'reground', memoryId: m.id }, [m.id]);
  }
  // 4. Duplicates: the store's own near-duplicate measure; the stronger memory stays.
  const facts = live.filter(m => m.kind !== 'episode').slice(0, 2000);
  for (let i = 0; i < facts.length; i++) for (let j = i + 1; j < facts.length; j++) {
    const a = facts[i], b = facts[j];
    if (wordSimilarity(a.text, b.text) < NEAR_DUPLICATE) continue;
    const [keep, drop] = better(a, b) >= 0 ? [a, b] : [b, a];
    add({ kind: 'merge-duplicate', memoryId: drop.id, keptId: keep.id }, [drop.id, keep.id]);
  }
  // 5. Outdated: the same subject and category said twice; the later stays, unless only the earlier is one Ty asked for.
  for (let i = 0; i < facts.length; i++) for (let j = i + 1; j < facts.length; j++) {
    const a = facts[i], b = facts[j], k = subjectKey(a.subject);
    if (!k || k !== subjectKey(b.subject) || (a.category ?? null) !== (b.category ?? null)) continue;
    let [keep, drop] = a.createdAt >= b.createdAt ? [a, b] : [b, a];
    if (drop.tier === 'core' && keep.tier !== 'core') [keep, drop] = [drop, keep];
    add({ kind: 'supersede-outdated', memoryId: drop.id, keptId: keep.id }, [drop.id, keep.id]);
  }
  // 6. Used in a reply Ty corrected, or asked again within 30 s: a known memory is demoted to noticed (it fades unless
  //    used again uncorrected). Never one Ty asked TIA to remember (core).
  const byId = new Map(live.map(m => [m.id, m]));
  const blamed = new Map();
  for (const t of turns ?? []) {
    const o = t?.outcome;
    if (!o || !(o.ownerCorrection || o.reaskedWithin30s)) continue;
    for (const s of t?.route?.contextManifest?.supplied ?? []) if (byId.has(s?.id)) { if (!blamed.has(s.id)) blamed.set(s.id, []); blamed.get(s.id).push(String(t.turnId ?? '').slice(0, 80)); }
  }
  for (const [id, turnIds] of blamed) if (byId.get(id).tier === 'known') add({ kind: 'demote-corrected', memoryId: id, turnIds: turnIds.slice(0, 5) }, [id]);
  // 7. AFM screens pairs the measure cannot settle (similar, same category): the same fact, or one contradicting the other.
  const pairs = [];
  for (let i = 0; i < facts.length && pairs.length < SCREEN_PAIRS_PER_PASS; i++) for (let j = i + 1; j < facts.length && pairs.length < SCREEN_PAIRS_PER_PASS; j++) {
    const a = facts[i], b = facts[j];
    if ((a.category ?? null) !== (b.category ?? null) || taken.has(a.id) || taken.has(b.id)) continue;
    const sim = wordSimilarity(a.text, b.text);
    if (sim >= SCREEN_BAND.min && sim < SCREEN_BAND.max) pairs.push([a, b]);
  }
  for (const [a, b] of pairs) add({ kind: 'screen-pair', memoryId: a.id, otherId: b.id }, [a.id, b.id]);
  return steps;
}

export const SCREEN_INSTRUCTIONS = 'You compare two things an assistant remembers about its owner, Ty. Say whether they state the same fact (one is a repeat of the other), or whether one contradicts the other (they cannot both be true now). Judge only from the two sentences.';
export const SCREEN_SCHEMA = Object.freeze({ name: 'MemoryPair', fields: [
  { name: 'same_fact', type: 'boolean', description: 'True if both sentences state the same fact about Ty.' },
  { name: 'contradicts', type: 'boolean', description: 'True if both cannot be true at the same time.' },
] });

const REASONS = {
  'drop-scripted': 'Picked up during a scripted test run, not from Ty.',
  'drop-host-text': "LocAI's own words (a reminder or status), taken in as if Ty had said them.",
  reground: "Not in Ty's own words from that conversation.",
  'merge-duplicate': 'The same as another memory, which stays.',
  'supersede-outdated': 'An older memory on the same subject; the newer one stays.',
  'demote-corrected': 'Used in a reply Ty corrected or asked again; it now fades unless used again without a correction.',
  'screen-same': 'The same fact as another memory (Apple judged), which stays.',
  'screen-contradicts': 'Contradicted by a newer memory (Apple judged), which stays.',
};

/** The journal and the change log: append-only JSON lines, folded on read. */
function jsonl(file) {
  return {
    file,
    append(row) { mkdirSync(join(file, '..'), { recursive: true }); appendFileSync(file, JSON.stringify(row) + '\n', { mode: 0o600 }); return row; },
    rows() { if (!existsSync(file)) return []; const out = []; for (const l of readFileSync(file, 'utf8').split('\n')) { if (!l.trim()) continue; try { out.push(JSON.parse(l)); } catch { /* a torn last line is skipped */ } } return out; },
    rewrite(rows) { const tmp = `${file}.tmp`; writeFileSync(tmp, rows.map(r => JSON.stringify(r) + '\n').join(''), { mode: 0o600 }); renameSync(tmp, file); },
  };
}

export function sleepDirFor(selfRoot) { return join(selfRoot, '.locai', 'tai', 'sleep'); }

/**
 * @param deps { dir, memory: () => store, turns: () => records (newest first), decide?(prompt, instructions, schema, signal),
 *   conversationLive(), critical(), idleWork(), now?, log?, setTimer?, clearTimer?, autoTick? }
 */
export function createSleepService({ dir, memory, turns = () => [], decide = null, conversationLive = () => false, critical = () => false, idleWork = () => true,
  now = () => Date.now(), log = () => {}, setTimer = setInterval, clearTimer = clearInterval, autoTick = true,
  /* v6.8.8.2 D5–D7: the routing rules (owner pins win), setting a pin, and the routing set the replay guards with
     ({ samples, router: { instructions, schema } }, scripts/tai-native/evals/datasets/routing-accuracy.json). */
  rules = () => ({ rules: [] }), setPin = null, routingSet = () => null } = {}) {
  const journal = jsonl(join(dir, 'journal.jsonl')), changes = jsonl(join(dir, 'changes.jsonl'));
  const stateFile = join(dir, 'state.json'), lessonsFile = join(dir, 'lessons.json');
  /* D7: the learned-lessons slice the routing decision reads (its revision rises with every change). */
  const readLessons = () => { try { const j = JSON.parse(readFileSync(lessonsFile, 'utf8')); return { rev: Number(j.rev) || 0, lessons: Array.isArray(j.lessons) ? j.lessons : [] }; } catch { return { rev: 0, lessons: [] }; } };
  const writeLessons = (lessons) => { const next = { rev: readLessons().rev + 1, lessons }; mkdirSync(dir, { recursive: true }); const tmp = `${lessonsFile}.tmp`; writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 }); renameSync(tmp, lessonsFile); return next; };
  const readState = () => { try { return { paused: false, noteDue: false, seenUpTo: 0, lastConversationAt: null, ...JSON.parse(readFileSync(stateFile, 'utf8')) }; } catch { return { paused: false, noteDue: false, seenUpTo: 0, lastConversationAt: null }; } };
  const writeState = (patch) => { const next = { ...readState(), ...patch }; mkdirSync(dir, { recursive: true }); const tmp = `${stateFile}.tmp`; writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 }); renameSync(tmp, stateFile); return next; };
  let running = null, ctl = null, lastYield = null, ticker = null;

  const conversationAt = () => { const st = readState(); const latest = (() => { try { return turns()?.[0]?.at ?? null; } catch { return null; } })(); return Math.max(st.lastConversationAt ?? 0, latest ?? 0) || null; };
  const gate = (scheduled) => mayRun({ now: now(), live: !!conversationLive(), critical: !!critical(), idleWork: idleWork() !== false, paused: readState().paused, lastConversationAt: conversationAt(), scheduled });

  /** The pass the journal has not finished (it resumes there), and when the last one finished. */
  function journalState() {
    const rows = journal.rows();
    const plans = new Map(), done = new Map(), finished = new Map();
    for (const r of rows) {
      if (r.type === 'plan') plans.set(r.passId, r);
      else if (r.type === 'done') { if (!done.has(r.passId)) done.set(r.passId, new Set()); done.get(r.passId).add(r.stepId); }
      else if (r.type === 'finished') finished.set(r.passId, r);
    }
    const open = [...plans.values()].filter(p => !finished.has(p.passId)).at(-1) ?? null;
    const last = [...finished.values()].at(-1) ?? null;
    return { open, done: open ? done.get(open.passId) ?? new Set() : new Set(), lastFinished: last, rows };
  }

  function record(change) {
    assertAllowed(change.kind);
    return changes.append({ type: 'change', id: `chg-${randomBytes(6).toString('hex')}`, at: now(), ...change });
  }

  function safeRules() { try { return rules() ?? { rules: [] }; } catch { return { rules: [] }; } }
  /** D6–D7: one candidate replayed, and applied when it is kept. A dropped candidate is journalled with its scores. */
  async function learn(c, passId, stepId, signal) {
    if (c.kind === 'routing-pin') {
      const owner = (safeRules().rules ?? []).find(r => r.intent === c.intent && r.pin);
      if (owner || !setPin) return { result: [], verdict: { keep: false, why: owner ? 'owner-pin' : 'no-pin-store' } };
      const verdict = replayPin({ candidate: c, dataset: routingSet()?.samples ?? [] });
      if (!verdict.keep) return { result: [], verdict };
      setPin(c.intent, 'deep', `Sleep pass: ${c.why}`.slice(0, 300));
      return { result: [record({ kind: 'routing-pin', passId, stepId, intent: c.intent, pin: 'deep', previous: null, candidateId: c.id, reason: c.why, replay: verdict, evidence: { turnIds: c.sources } })], verdict };
    }
    if (c.kind === 'decision-lesson') {
      const set = routingSet();
      if (!decide || !set?.router) return { result: [], verdict: { keep: false, why: 'no-model' } };
      const all = turns() ?? [], live = readLessons().lessons;
      const sources = c.sources.map(id => all.find(r => r.turnId === id)).filter(Boolean).map(r => ({ text: String(r.text?.prompt ?? '') })).filter(s => s.text);
      const verdict = await replayLesson({ lesson: c, sources, dataset: set.samples, decide, instructions: set.router.instructions, schema: set.router.schema, live, signal });
      if (!verdict.keep) return { result: [], verdict };
      const lesson = { id: `lsn-${randomBytes(4).toString('hex')}`, text: c.text, fields: c.fields, intent: c.intent, at: now(), proven: false, candidateId: c.id };
      const { kept, dropped } = lessonsSlice([...live, lesson]);
      writeLessons(kept);
      const out = [record({ kind: 'decision-lesson', passId, stepId, intent: c.intent, lesson, candidateId: c.id, reason: c.why, replay: verdict, evidence: { turnIds: c.sources } })];
      for (const d of dropped) out.push(record({ kind: 'decision-lesson', passId, stepId, intent: d.intent, lesson: d, removed: true, reason: 'The lessons slice is full; the oldest unproven lesson left first.' }));
      return { result: out, verdict };
    }
    return { result: [], verdict: { keep: false, why: 'unknown-kind' } };
  }
  /** D7 watchdog: each learned change still standing and not yet proven, over its intent's next real turns. */
  function watch() {
    const all = turns() ?? [], out = [];
    for (const c of changeList({ limit: 500 })) {
      if (c.undoneAt || c.removed || c.proven || (c.kind !== 'routing-pin' && c.kind !== 'decision-lesson')) continue;
      const w = watchdog({ change: c, records: all });
      if (w.verdict === 'revert') { const u = undo(c.id, { by: 'watchdog', why: `More re-asks, corrections or hand-ups for ${c.intent} since it (${Math.round(w.after.rate * 100)}% of ${w.after.n} turns, against ${Math.round(w.before.rate * 100)}% before).` }); if (u.ok) out.push({ changeId: c.id, verdict: 'reverted', ...w }); }
      else if (w.verdict === 'proven') { changes.append({ type: 'proven', changeId: c.id, at: now(), ...w }); if (c.kind === 'decision-lesson') { const ls = readLessons().lessons.map(l => (l.id === c.lesson?.id ? { ...l, proven: true } : l)); writeLessons(ls); } out.push({ changeId: c.id, verdict: 'proven' }); }
    }
    return out;
  }

  async function runStep(step, passId, signal) {
    const store = memory();
    const reasonFor = (k) => REASONS[k] ?? k;
    const retire = (id, why, keptId = null, extra = {}) => {
      const snapshot = store.sleepRetire(id, { reason: why, keptId });
      return snapshot ? [record({ kind: 'memory-retire', passId, stepId: step.id, step: step.kind, memoryId: id, keptId, reason: why, snapshot, ...extra })] : [];
    };
    switch (step.kind) {
      case 'drop-scripted': case 'drop-host-text': case 'reground': return retire(step.memoryId, reasonFor(step.kind));
      case 'merge-duplicate': case 'supersede-outdated': return store.get(step.keptId)?.deletedAt ? [] : retire(step.memoryId, reasonFor(step.kind), step.keptId);
      case 'demote-corrected': {
        const snapshot = store.sleepDemote(step.memoryId, { reason: reasonFor(step.kind) });
        return snapshot ? [record({ kind: 'memory-demote', passId, stepId: step.id, step: step.kind, memoryId: step.memoryId, reason: reasonFor(step.kind), snapshot, evidence: { turnIds: step.turnIds ?? [] } })] : [];
      }
      case 'screen-pair': {
        if (!decide) return [];
        const a = store.get(step.memoryId), b = store.get(step.otherId);
        if (!a || !b || a.deletedAt || b.deletedAt) return [];
        const { values } = await decide(`First: ${a.text}\nSecond: ${b.text}`, SCREEN_INSTRUCTIONS, SCREEN_SCHEMA, signal);
        if (values?.same_fact === true) { const [keep, drop] = better(a, b) >= 0 ? [a, b] : [b, a]; return retire(drop.id, reasonFor('screen-same'), keep.id, { evidence: { judged: 'same_fact' } }); }
        if (values?.contradicts === true) {
          let [keep, drop] = a.createdAt >= b.createdAt ? [a, b] : [b, a];
          if (drop.tier === 'core' && keep.tier !== 'core') return [];   // a noticed memory never overrides one Ty asked for
          return retire(drop.id, reasonFor('screen-contradicts'), keep.id, { evidence: { judged: 'contradicts' } });
        }
        return [];
      }
      case 'fit': {
        const fit = recallFit(turns() ?? [], { memoryText: (id) => store.get(id)?.text ?? null });
        writeState({ fit: { ...fit, at: now() } });
        return [];
      }
      case 'learn': { const { result, verdict } = await learn(step.candidate, passId, step.id, signal); step.verdict = verdict; return result; }
      case 'watch': { step.watched = watch(); return []; }
      default: return [];
    }
  }

  /** One pass: resume the open one or plan a new one, then step by step until done or told to yield. */
  async function pass({ scheduled = true } = {}) {
    const js = journalState();
    let plan = js.open, done = js.done;
    if (!plan) {
      if (scheduled && js.lastFinished && now() - js.lastFinished.at < SLEEP_EVERY_MS) return { ran: false, why: 'ran-recently' };
      const store = memory();
      let recs = []; try { recs = turns() ?? []; } catch { recs = []; }
      const cut = now() - JOURNAL_KEEP_DAYS * 86_400_000;
      if (js.rows.length && js.rows[0].at < cut) journal.rewrite(js.rows.filter(r => r.at >= cut));
      const steps = planConsolidation({ memories: store.list({ limit: 10_000 }), turns: recs, scriptedWindows: store.scriptedWindows?.() ?? [] });
      // D4–D7: what fits a turn, the day's friction as candidates (each replayed, then kept or dropped), and the watchdog.
      const st = readState(), pins = Object.fromEntries((safeRules().rules ?? []).filter(r => r.pin).map(r => [r.intent, r.pin]));
      const mined = mineFriction(recs, { since: st.minedUpTo ?? now() - 86_400_000, known: { pins, lessons: readLessons().lessons }, dismissed: st.dismissed ?? [] });
      steps.push({ id: 'fit', kind: 'fit' }, ...mined.candidates.map((c, i) => ({ id: `learn-${i}`, kind: 'learn', candidate: c })), { id: 'watch', kind: 'watch' });
      writeState({ minedUpTo: now(), lastMined: { turns: mined.turns, candidates: mined.candidates.length, at: now() } });
      plan = journal.append({ type: 'plan', passId: `sleep-${dayKey(now())}-${randomBytes(3).toString('hex')}`, at: now(), steps });
      done = new Set();
      log(`Sleep pass ${plan.passId}: ${steps.length} step${steps.length === 1 ? '' : 's'} planned.`);
    }
    ctl = new AbortController();
    let made = 0;
    for (const step of plan.steps) {
      if (done.has(step.id)) continue;
      const g = gate(false);
      if (!g.ok || ctl.signal.aborted) { lastYield = { at: now(), why: ctl.signal.aborted ? 'conversation' : g.why }; journal.append({ type: 'yield', passId: plan.passId, at: now(), why: lastYield.why }); return { ran: true, yielded: lastYield.why, passId: plan.passId }; }
      let result = [];
      try { result = await runStep(step, plan.passId, ctl.signal); }
      catch (e) {
        if (ctl.signal.aborted) { lastYield = { at: now(), why: 'conversation' }; journal.append({ type: 'yield', passId: plan.passId, at: now(), why: 'conversation' }); return { ran: true, yielded: 'conversation', passId: plan.passId }; }
        journal.append({ type: 'done', passId: plan.passId, stepId: step.id, at: now(), error: String(e?.code ?? e?.message ?? e).slice(0, 80) }); continue;
      }
      made += result.length;
      journal.append({ type: 'done', passId: plan.passId, stepId: step.id, at: now(), changes: result.map(c => c.id), ...(step.verdict ? { verdict: step.verdict, candidate: step.candidate?.id } : {}), ...(step.watched?.length ? { watched: step.watched } : {}) });
    }
    const all = journalState().rows.filter(r => r.type === 'done' && r.passId === plan.passId).reduce((n, r) => n + (r.changes?.length ?? 0), 0);
    journal.append({ type: 'finished', passId: plan.passId, at: now(), steps: plan.steps.length, changes: all });
    if (all) writeState({ noteDue: true });
    log(`Sleep pass ${plan.passId} finished: ${all} change${all === 1 ? '' : 's'}.`);
    return { ran: true, finished: true, passId: plan.passId, changes: all, madeNow: made };
  }

  async function run({ scheduled = true } = {}) {
    if (running) return running;
    const g = gate(scheduled);
    if (!g.ok) return { ran: false, why: g.why };
    running = pass({ scheduled }).finally(() => { running = null; ctl = null; });
    return running;
  }

  /** Every change with its undo state, newest first. */
  function changeList({ limit = 100 } = {}) {
    const rows = changes.rows(), undone = new Map(), proven = new Set();
    for (const r of rows) { if (r.type === 'undo') undone.set(r.changeId, r); else if (r.type === 'proven') proven.add(r.changeId); }
    return rows.filter(r => r.type === 'change').reverse().slice(0, Math.max(1, Math.min(500, limit))).map(c => ({ ...c, ...(proven.has(c.id) ? { proven: true } : {}), ...(undone.has(c.id) ? { undoneAt: undone.get(c.id).at, undoneBy: undone.get(c.id).by, ...(undone.get(c.id).why ? { undoneWhy: undone.get(c.id).why } : {}) } : {}) }));
  }
  function undo(changeId, { by = 'owner', why = null } = {}) {
    const c = changeList({ limit: 500 }).find(x => x.id === changeId);
    if (!c) return { ok: false, code: 'not-found' };
    if (c.undoneAt) return { ok: true, already: true };
    // D7: a learned pin goes back to the evidence (auto) unless Ty pinned the intent since; a lesson leaves the slice.
    // Ty's Undo also means "not this pattern again" (the candidate is never proposed again).
    if (c.kind === 'routing-pin' || c.kind === 'decision-lesson') {
      if (c.kind === 'routing-pin') {
        const now_ = (safeRules().rules ?? []).find(r => r.intent === c.intent);
        if (now_?.pin && now_.pin !== 'deep') return { ok: false, code: 'changed-since' };
        try { setPin?.(c.intent, 'auto', `Undone (${by}): ${c.reason}`.slice(0, 300)); } catch { return { ok: false, code: 'pin-store' }; }
      } else if (c.removed) return { ok: false, code: 'not-undoable' };
      else writeLessons(readLessons().lessons.filter(l => l.id !== c.lesson?.id));
      changes.append({ type: 'undo', changeId, at: now(), by, ...(why ? { why } : {}) });
      if (by === 'owner' && c.candidateId) writeState({ dismissed: [...(readState().dismissed ?? []), c.candidateId].slice(-300) });
      return { ok: true };
    }
    if (c.kind !== 'memory-retire' && c.kind !== 'memory-demote') return { ok: false, code: 'not-undoable' };
    const r = memory().sleepRestore(c.snapshot, { changedAt: c.at, by, reason: `Undone: ${c.reason}` });
    if (!r.restored) return { ok: false, code: r.reason };
    changes.append({ type: 'undo', changeId, at: now(), by });
    writeState({ noteDue: true });
    return { ok: true };
  }
  // D7: a change the watchdog reverted is announced too ("the change reverts itself and says so"); a lesson that only left
  // the full slice is not.
  const unseen = () => { const st = readState(), kept = new Set(st.seenIds ?? []), since = st.seenUpTo ?? 0; return changeList({ limit: 500 }).filter(c => !c.removed && !kept.has(c.id) && ((!c.undoneAt && c.at > since) || (c.undoneBy === 'watchdog' && c.undoneAt > since))); };

  function status() {
    const st = readState(), js = journalState();
    const g = gate(true);
    const last = js.lastFinished;
    const lastPassChanges = last ? changeList({ limit: 500 }).filter(c => c.passId === last.passId) : [];
    return {
      state: running ? 'running' : st.paused ? 'paused' : idleWork() === false ? 'off' : js.open ? 'resumable' : 'idle',
      paused: !!st.paused, idleWork: idleWork() !== false, mayRunNow: g.ok, why: g.why,
      lastRunAt: js.rows.filter(r => r.type === 'plan').at(-1)?.at ?? null, lastFinishedAt: last?.at ?? null,
      lastPass: last ? { passId: last.passId, steps: last.steps, changes: last.changes, undone: lastPassChanges.filter(c => c.undoneAt).length } : null,
      open: js.open ? { passId: js.open.passId, steps: js.open.steps.length, done: js.done.size } : null,
      lastYield, unseen: unseen().length, noteDue: !!st.noteDue,
      fit: st.fit ?? null, lessons: (() => { const l = readLessons(); return { rev: l.rev, count: l.lessons.length, chars: lessonsSlice(l.lessons).text.length }; })(), lastMined: st.lastMined ?? null,
      window: { ...SLEEP_WINDOW, quietMinutes: QUIET_MS / 60_000, everyHours: SLEEP_EVERY_MS / 3_600_000 },
    };
  }

  /** A conversation started (voice or typed): yield at once; it resumes after a quiet stretch. */
  function conversationStarted() { writeState({ lastConversationAt: now() }); ctl?.abort(); }
  function conversationActivity() { writeState({ lastConversationAt: now() }); }

  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/sleep/')) return false;
    const p = url.pathname.slice('/tai/sleep/'.length), isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (isGet && p === 'status') { json(200, status()); return true; }
    if (isGet && p === 'changes') { const unseenOnly = url.searchParams.get('unseen') === '1'; json(200, { changes: (unseenOnly ? unseen() : changeList({ limit: Number(url.searchParams.get('limit')) || 100 })).map(({ snapshot, ...c }) => ({ ...c, text: snapshot?.text ?? null })) }); return true; }
    if (isGet) { json(404, { error: 'Unknown sleep route.' }); return true; }
    const { body, error } = await readBoundedJson(req, 64 * 1024);
    if (error) { json(400, { error: 'Bad request.' }); return true; }
    if (p === 'run-now') { json(200, await run({ scheduled: false })); return true; }
    if (p === 'pause') { const paused = body?.paused === true; writeState({ paused }); if (paused) ctl?.abort(); json(200, status()); return true; }
    if (p === 'undo') { const r = undo(String(body?.changeId ?? '')); json(r.ok ? 200 : r.code === 'not-found' ? 404 : 409, r); return true; }
    if (p === 'seen') {
      // One change kept ("Keep" in the drawer), or every change seen so far.
      const ids = Array.isArray(body?.ids) ? body.ids.filter(x => typeof x === 'string' && x.length <= 40).slice(0, 100) : null;
      if (ids) writeState({ seenIds: [...(readState().seenIds ?? []), ...ids].slice(-500) }); else writeState({ seenUpTo: now() });
      json(200, { ok: true, unseen: unseen().length }); return true;
    }
    if (p === 'note-done') { writeState({ noteDue: false }); json(200, { ok: true }); return true; }
    if (p === 'conversation') { if (body?.started === true) conversationStarted(); else conversationActivity(); json(200, { ok: true }); return true; }
    json(404, { error: 'Unknown sleep route.' }); return true;
  }

  /** What the routing decision and recall read (through the routing rules read): the lessons slice and the fit. */
  function routerExtras() { const l = readLessons(), st = readState(); return { lessons: { rev: l.rev, text: lessonsSlice(l.lessons).text }, fit: { minScore: st.fit?.minScore ?? null } }; }
  const tick = () => run({ scheduled: true }).catch(e => { log(`Sleep pass stopped: ${e?.message ?? e}`); return { ran: false, why: 'error' }; });
  if (autoTick) { ticker = setTimer(() => { void tick(); }, TICK_MS); ticker?.unref?.(); }
  return { handle, run, tick, status, changeList, undo, unseen, conversationStarted, conversationActivity, record, routerExtras, lessons: () => readLessons(), shutdown() { if (ticker) clearTimer(ticker); ticker = null; ctl?.abort(); } };
}
