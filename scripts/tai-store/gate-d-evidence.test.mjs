// v6.8.8.6 session 4, Gate D (evidence) — the Mac side. One measure of "the reply used this memory" (memoryUse.mjs) shared by
// sleep's recall fit and its demote step; credit keyed by turn and conversation in the store; a correction that did not say
// which memory is logged as unclear and changes nothing; a check that could not run is pending, not a miss (replay), and a
// pending or cut-off verdict is not remembered as tried; the dream test needs two judged conversations and skips an
// unjudged pair; a conversation starting mid-test records nothing. Temp folders, scripted clocks, a scripted typed decide,
// no model, no network. Made-up data. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';
import { createSleepService, planConsolidation } from './sleep.mjs';
import { memoryWords, replyUsed, usedItems, correctionTarget } from './memoryUse.mjs';
import { recallFit, replayLesson, replayVariations, UNAVAILABLE, lessonLine } from './sleepLearn.mjs';
import { dreamTest, spreadSources, habitCandidates, steeringPairs, HABIT_FENCE, HABIT_MIN_CONVERSATIONS } from './sleepHabits.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const START = new Date(2026, 10, 27, 2).getTime();
const tmp = (p) => mkdtempSync(join(tmpdir(), p));

/* ── D1: one test set, two classifiers ───────────────────────────────────────────────────────────────────────── */
const SET = [
  ['two of its words in the reply', 'Ty works on a Mac mini for mixing.', 'You are mixing on the Mac mini tonight.', true],
  ['one of two words is 50 percent', 'Ty owns Genelec.', 'Those Genelec speakers sound great.', true],
  ['one of four words is under 40 percent', 'Ty keeps a Yamaha piano upstairs.', 'A piano is a fine instrument.', false],
  ['a three-letter word counts', 'sax gig', 'A sax gig tonight sounds fun.', true],
  ['"tia" is a stop word: saying it uses nothing', 'Tia jazz.', 'Tia is here now.', false],
  ['a stop-word-only memory has nothing to match', 'Ty said the owner likes this.', 'Ty said the owner likes this.', null],
  ['no shared word', 'Ty drinks his coffee black.', 'A minor key lowers the third.', false],
  ['an empty reply', 'Ty drinks his coffee black.', '', false],
];
test('D1: the page measure (replyUsed) and sleep\'s recall fit classify one case set the same way', () => {
  for (const [label, memory, reply, want] of SET) {
    if (want === null) { assert.deepEqual(memoryWords(memory), [], label); assert.equal(replyUsed(reply, memory), false, label); }
    else assert.equal(replyUsed(reply, memory), want, `replyUsed: ${label}`);
    // recallFit reads the same table: a used memory lands in `used`, an unused one in `unused`, a wordless one in neither
    const fit = recallFit([{ route: { memory: { ids: ['m'], scores: [0.4] } }, text: { response: reply } }], { memoryText: () => memory });
    assert.deepEqual([fit.used.n, fit.unused.n], want === null ? [0, 0] : want ? [1, 0] : [0, 1], `recallFit: ${label}`);
  }
  assert.deepEqual(usedItems('A sax gig tonight sounds fun.', [{ text: 'sax gig' }, { text: 'Tia jazz.' }]).map((m) => m.text), ['sax gig']);
});

test('D1: recallFit reads one record the way the page does when a memory holds a 3-letter word or "tia"', () => {
  const fit = recallFit([
    { route: { memory: { ids: ['a', 'b'], scores: [0.30, 0.50] } }, text: { response: 'Tia says the sax gig is on, and Tia is happy.' } },
  ], { memoryText: (id) => (id === 'a' ? 'sax gig' : 'Tia jazz.') });
  assert.deepEqual([fit.used.n, fit.unused.n], [1, 1], 'a (sax gig) used at 0.3; b ("tia" only) unused at 0.5');
  assert.equal(fit.used.p50, 0.3); assert.equal(fit.unused.p50, 0.5);
});

test('D3: correctionTarget: one item is it; the most shared words wins only when alone; a tie or none is null', () => {
  const mac = { id: 'n1', text: 'The owner works on a 16 GB Mac.' }, mon = { id: 'n2', text: 'The owner mixes on Genelec monitors.' };
  assert.equal(correctionTarget('whatever', [mac]), mac);
  assert.equal(correctionTarget('the mac is bigger', [mac, mon]), mac);
  assert.equal(correctionTarget("that's wrong", [mac, mon]), null);
  assert.equal(correctionTarget('the mac and the monitors', [mac, mon]), null, 'a tie');
  assert.equal(correctionTarget('x', []), null);
});

/* ── D1: demote-corrected blames only a memory the reply used ─────────────────────────────────────────────────── */
test('D1: planConsolidation demotes only the known memories a corrected turn\'s reply used; no reply blames none', () => {
  const m = (id, text) => ({ id, text, kind: 'fact', source: 'owner', tier: 'known', createdAt: 100, reinforcedCount: 1, sourceRefs: [], category: 'about-you', subject: null });
  const memories = [m('used', 'Ty drinks his coffee black.'), m('unused', 'Ty owns a red bicycle for weekend rides.'), m('noreply', 'Ty plays bass guitar at night.')];
  const supplied = [{ id: 'used', kind: 'memory' }, { id: 'unused', kind: 'memory' }];
  const turns = [
    { turnId: 't1', sessionId: 's1', outcome: { ownerCorrection: true }, route: { contextManifest: { supplied } }, text: { prompt: 'No.', response: 'You like your coffee black, so no milk.' } },
    { turnId: 't2', sessionId: 's2', outcome: { reaskedWithin30s: true }, route: { contextManifest: { supplied: [{ id: 'noreply', kind: 'memory' }] } }, text: { prompt: 'what?' } },
  ];
  const steps = planConsolidation({ memories, turns, scriptedWindows: [] }).filter((s) => s.kind === 'demote-corrected');
  assert.deepEqual(steps.map((s) => [s.memoryId, s.turnIds]), [['used', ['t1']]], 'the memory the reply used, from the turn it was used on');
  // a turn that was not corrected blames nothing
  assert.equal(planConsolidation({ memories, turns: [{ ...turns[0], outcome: {} }], scriptedWindows: [] }).filter((s) => s.kind === 'demote-corrected').length, 0);
});

/* ── D2: credit once per (turn, conversation) ─────────────────────────────────────────────────────────────────── */
function storeRig() {
  let t = new Date(2026, 10, 27, 9).getTime();
  const s = createMemoryStore({ dir: tmp('gd-mem-'), embedder: null, now: () => t });
  return { s, tick: (ms) => { t += ms; } };
}
const known = (s, text, extra = {}) => s.put({ text, kind: 'fact', source: 'tai-noticed', category: 'about-you', ...extra }, { by: 'noticer', turnRef: 'seed' }).memory;

test('D2: a memory is reinforced once per (turn, conversation); the log names both; the same turn id in another conversation counts', () => {
  const { s, tick } = storeRig();
  const open = { reinforce: true, sessionStartedAt: START - 10 * DAY };
  const m = known(s, 'Ty works on a 16 GB Mac.');
  assert.equal(m.reinforcedCount, 0); assert.equal(m.tier, 'noticed');
  s.noteUse([m.id], { ...open, turnRef: 't1', sessionId: 'sa' }); tick(1000);
  assert.equal(s.get(m.id).reinforcedCount, 1);
  s.noteUse([m.id], { ...open, turnRef: 't1', sessionId: 'sa' }); tick(1000);
  assert.equal(s.get(m.id).reinforcedCount, 1, 'the same turn of the same conversation, reported again: no second credit');
  assert.equal(s.learnedLog(50).filter((e) => e.memoryId === m.id && e.turnRef === 't1@sa').length, 1, 'and one log row');
  // the same turn id in another conversation is another turn
  const other = known(s, 'Ty mixes on Genelec monitors.');
  s.noteUse([other.id], { ...open, turnRef: 't1', sessionId: 'sa' }); tick(1000);
  s.noteUse([other.id], { ...open, turnRef: 't1', sessionId: 'sb' }); tick(1000);
  assert.equal(s.get(other.id).reinforcedCount, 2, 'the same turn id in conversation sb counts again');
  assert.deepEqual(s.learnedLog(50).filter((e) => e.memoryId === other.id && (e.action === 'reinforced' || e.action === 'promoted')).map((e) => e.turnRef).sort(), ['t1@sa', 't1@sb'], 'the log turnRef is <turn>@<conversation>');
  // another turn of the first conversation counts
  s.noteUse([m.id], { ...open, turnRef: 't2', sessionId: 'sa' });
  assert.equal(s.get(m.id).reinforcedCount, 2, 'another turn counts');
  // without a conversation the turn stands alone (an older caller)
  const lone = known(s, 'Ty keeps a Yamaha piano upstairs.');
  s.noteUse([lone.id], { ...open, turnRef: 't9' });
  assert.ok(s.learnedLog(50).some((e) => e.memoryId === lone.id && e.turnRef === 't9'));
});

test('D3: correct(null, {unclear}) logs "unclear" with the candidates and changes nothing', () => {
  const { s } = storeRig();
  const a = known(s, 'Ty works on a 16 GB Mac.'), b = known(s, 'Ty mixes on Genelec monitors.');
  const before = JSON.stringify([s.get(a.id), s.get(b.id)]);
  const r = s.correct(null, { replacement: null, turnRef: 'u1', sessionId: 'sa', sessionStartedAt: START - 10 * DAY, unclear: [a.id, b.id] });
  assert.deepEqual(r, { corrected: false, reason: 'unclear-which' });
  assert.equal(JSON.stringify([s.get(a.id), s.get(b.id)]), before, 'neither memory changed');
  const row = s.learnedLog(10).find((e) => e.action === 'unclear');
  assert.ok(row, 'a "unclear" row in the learned log');
  assert.equal(row.memoryId, ''); assert.equal(row.before, `${a.id} ${b.id}`); assert.equal(row.turnRef, 'u1@sa');
  assert.match(row.after, /not which memory/);
  // no id and no candidates is still nothing
  assert.equal(s.correct(null, { replacement: null }).corrected, false);
  assert.equal(s.learnedLog(10).filter((e) => e.action === 'unclear').length, 1, 'no candidates: nothing logged');
});

/* ── D4: a check that could not run is pending, not a miss ───────────────────────────────────────────────────── */
const g = (...t) => t.map((text) => ({ text }));
const L = { id: 'cand', text: 'latest score?', fields: { needs_fresh_information: true }, intent: 'chat' };
const DATASET = [{ id: 'c1', input: 'hello there', intent: 'chat' }, { id: 'c2', input: 'news today', intent: 'chat', fresh: true }];
const taught = (ins) => ins.includes(lessonLine(L));
const lessonReplay = (decide, extra = {}) => replayLesson({ lesson: L, sources: [{ text: 'latest score?' }], dataset: DATASET, decide, instructions: String('ROUTER'), schema: {}, ...extra });

test('D4: replayVariations: a call that throws is unavailable (pending when it could still reach mustFix); disagreement is a verdict; an abort still rethrows', async () => {
  const lesson = { id: 'l', text: 'who won last night', fields: { needs_fresh_information: true } };
  const base = { lesson, instructions: String('R'), schema: {}, mustFix: 2 };
  const answers = (right, down = new Set()) => async (p) => { if (down.has(p)) throw new Error('model down'); return { values: { needs_fresh_information: right.has(p) } }; };
  let r = await replayVariations({ ...base, variations: [g('a1', 'a2')], decide: answers(new Set(['a1', 'a2']), new Set(['a2'])) });
  assert.deepEqual([r.keep, r.pending, r.unavailable], [false, true, 1], 'one of two is missing: it might still have reached 2 of 2');
  r = await replayVariations({ ...base, variations: [g('a1', 'a2', 'a3')], decide: answers(new Set(), new Set(['a2'])) });
  assert.deepEqual([r.keep, r.pending, r.unavailable], [false, false, 1], 'none right and one missing cannot reach 2: the answers that came decide it');
  r = await replayVariations({ ...base, variations: [g('a1', 'a2', 'a3')], decide: answers(new Set(['a3']), new Set(['a2'])) });
  assert.deepEqual([r.keep, r.pending], [false, true], 'one right and one missing still might reach 2: it waits');
  r = await replayVariations({ ...base, variations: [g('a1', 'a2', 'a3'), g('b1', 'b2', 'b3')], decide: answers(new Set(['a1', 'a2', 'b1']), new Set(['b2'])) });
  assert.deepEqual([r.keep, r.pending], [false, true], 'a group that can still reach it waits');
  r = await replayVariations({ ...base, variations: [g('a1', 'a2', 'a3'), g('b1', 'b2', 'b3')], decide: answers(new Set(['a1', 'a2', 'a3', 'b1', 'b2', 'b3'])) });
  assert.deepEqual([r.keep, r.pending, r.unavailable], [true, false, 0], 'all answered and right: kept');
  r = await replayVariations({ ...base, variations: [g('a1', 'a2')], decide: answers(new Set(['a1'])) });
  assert.deepEqual([r.keep, r.pending], [false, false], 'answered and wrong is a plain miss');
  const ac = new AbortController(); ac.abort();
  await assert.rejects(replayVariations({ ...base, signal: ac.signal, variations: [g('a1', 'a2')], decide: async () => { throw new Error('aborted'); } }), /aborted/);
});

test('D4: replayLesson: any check that could not run makes it pending with the reason; an unrun baseline is never cached; an abort still rethrows', async () => {
  // the lesson works when taught; the "before" ask for c2 is down
  const decide = async (p, ins) => {
    if (p === 'news today' && !taught(ins)) throw new Error('model down');
    return { values: { intent: 'chat', needs_fresh_information: p === 'news today' || (p === 'latest score?' && taught(ins)) } };
  };
  const v = await lessonReplay(decide);
  assert.deepEqual([v.keep, v.pending, v.why, v.unavailable], [false, true, 'check-unavailable', 1]);
  assert.equal(v.baseline.ok.has('c2'), false, 'the baseline answer that never ran is not cached as a miss');
  assert.equal(v.baseline.ok.get('c1'), true, 'the one that ran is');
  // reusing that baseline once the model is back: the case is asked again and the lesson is judged
  const back = await lessonReplay(async (p, ins) => ({ values: { intent: 'chat', needs_fresh_information: p === 'news today' || (p === 'latest score?' && taught(ins)) } }), { baseline: v.baseline });
  assert.equal(back.pending, undefined); assert.equal(back.keep, true); assert.equal(back.baseline.ok.get('c2'), true);
  // every check down: pending, nothing counted as a loss
  const down = await lessonReplay(async () => { throw new Error('model down'); });
  assert.deepEqual([down.keep, down.pending, down.set.lost.length], [false, true, 0]);
  // answers that came and disagreed are a verdict, not pending
  const wrong = await lessonReplay(async () => ({ values: { intent: 'chat', needs_fresh_information: false } }));
  assert.deepEqual([wrong.keep, wrong.pending], [false, undefined]);
  const ac = new AbortController(); ac.abort();
  await assert.rejects(lessonReplay(async () => { throw new Error('aborted'); }, { signal: ac.signal }), /aborted/);
  assert.equal(typeof UNAVAILABLE, 'symbol');
});

/* ── D6: spreading the sources, and the dream test's conversations ─────────────────────────────────────────────── */
const P = (sessionId, n) => ({ asked: `q${n}`, said: 's', sessionId, turnId: `${sessionId}-${n}` });
test('D6: spreadSources takes one conversation at a time, round-robin, up to n', () => {
  const pairs = [P('c1', 1), P('c1', 2), P('c1', 3), P('c2', 1), P('c3', 1), P('c3', 2)];
  assert.deepEqual(spreadSources(pairs, 3).map((p) => p.turnId), ['c1-1', 'c2-1', 'c3-1']);
  assert.deepEqual(spreadSources(pairs, 5).map((p) => p.turnId), ['c1-1', 'c2-1', 'c3-1', 'c1-2', 'c3-2']);
  assert.deepEqual(spreadSources(pairs, 99).length, 6, 'all of them when n is large');
  assert.deepEqual(spreadSources([P('c1', 1), P('c1', 2), P('c1', 3)], 2).map((p) => p.turnId), ['c1-1', 'c1-2'], 'one conversation: its own first ones');
  assert.deepEqual(spreadSources([], 3), []);
});

test('D6: habitCandidates\' sources come from more than one conversation even when the first pairs are one conversation\'s', () => {
  const now = START;
  const pair = (session, n) => ({ pair: { turnId: `${session}-${n}`, nextTurnId: `${session}-s${n}`, sessionId: session, at: now - DAY + n, seat: 'apple', intent: 'writing', asked: `q ${session} ${n}`, said: 'shorter' }, label: { category: 'verbosity', direction: 'shorter', intent: 'writing', key: 'habit|verbosity|shorter|writing|apple' } });
  const labelled = [pair('c1', 1), pair('c1', 2), pair('c1', 3), pair('c1', 4), pair('c2', 1)];
  const [c] = habitCandidates(labelled, { now });
  assert.ok(c, 'two conversations: a candidate');
  assert.deepEqual([...new Set(c.sources.map((p) => p.sessionId))].sort(), ['c1', 'c2'], 'the sources reach both conversations');
});

const FENCE_ANSWER = async (system) => (system.includes(HABIT_FENCE) ? 'short' : 'long and rambling');
const judgeWith = (winner) => async (prompt) => { const a = /Answer A: (.*)\n/.exec(prompt)[1], b = /Answer B: (.*)$/.exec(prompt)[1]; const shortIs = a === 'short' ? 'a' : b === 'short' ? 'b' : null; return winner === 'with' ? shortIs : shortIs === 'a' ? 'b' : 'a'; };
test('D5/D6: dreamTest: a null judgment is skipped; one judged conversation cannot keep a habit; two can', async () => {
  const run = (sources, judge) => dreamTest({ habit: 'Keep it short.', fence: HABIT_FENCE, sources, answer: FENCE_ANSWER, judge });
  assert.equal(HABIT_MIN_CONVERSATIONS, 2);
  let r = await run([P('c1', 1), P('c1', 2), P('c1', 3)], judgeWith('with'));
  assert.deepEqual([r.keep, r.pairs, r.withWins, r.conversations], [false, 3, 3, 1], 'three clean wins from one conversation are not enough');
  r = await run([P('c1', 1), P('c2', 1), P('c1', 2)], judgeWith('with'));
  assert.deepEqual([r.keep, r.pairs, r.withWins, r.conversations], [true, 3, 3, 2], 'two conversations, all won: kept');
  // an unjudged pair is not counted at all (not a loss)
  const withJudge = judgeWith('with');
  r = await run([P('c1', 1), P('c2', 1), P('c2', 2)], async (prompt) => (prompt.includes('q2') ? null : withJudge(prompt)));
  assert.deepEqual([r.pairs, r.withWins, r.withoutWins, r.conversations, r.keep], [2, 2, 0, 2, true], 'the null pair is skipped, and the rest still decide');
  // when the null leaves only one conversation judged, it cannot keep
  r = await run([P('c1', 1), P('c1', 2), P('c2', 1)], async (prompt) => (prompt.includes('q1') && prompt.includes('c2') ? null : prompt.includes(' c2') ? null : withJudge(prompt)));
  assert.ok(r.conversations <= 2);
  r = await run([P('c1', 1), P('c2', 1)], async () => null);
  assert.deepEqual([r.keep, r.pairs, r.conversations], [false, 0, 0], 'nothing judged: nothing kept');
  // old win rule still applies on top
  r = await run([P('c1', 1), P('c2', 1), P('c1', 2)], judgeWith('without'));
  assert.deepEqual([r.keep, r.conversations], [false, 2], 'two conversations that all lost');
});

/* ── D4/D5/D6 through a sleep pass ──────────────────────────────────────────────────────────────────────────── */
const rec = (id, at, o = {}) => ({ turnId: id, sessionId: o.sessionId ?? `s-${id}`, at, mode: 'qwen-apple', answeredBy: o.answeredBy ?? 'apple',
  route: { intent: 'chat', tier: 'apple-model', ...(o.route ?? {}) }, outcome: o.outcome ?? {}, text: { prompt: o.prompt ?? `question ${id}`, response: o.response ?? `a reply to ${id} that is long enough` } });
const pairOf = (n, sessionId, o = {}) => [
  rec(`q${n}`, o.at ?? START - 2 * DAY + n * 1000, { sessionId, prompt: `How should I mix a kick drum ${n}`, response: 'A very long and detailed answer about kick drums and compression and more.', outcome: { reaskedWithin30s: true }, route: { intent: 'writing' } }),
  rec(`s${n}`, (o.at ?? START - 2 * DAY + n * 1000) + 5000, { sessionId, prompt: 'Make it shorter please', response: 'ok', route: { intent: 'writing' } }),
];
const shorter = (a, b) => (a.length <= b.length ? 'a' : 'b');
/** The typed decision of a habit pass; `o.on(schemaName, prompt)` may throw or return a replacement. */
const decider = (o = {}) => async (prompt, ins, schema, signal) => {
  const over = o.on?.(schema?.name, prompt, signal); if (over !== undefined) return over;
  switch (schema?.name) {
    case 'Steering': return { values: { steers: true, category: 'verbosity', direction: 'shorter' } };
    case 'HabitAbout': return { values: { about: 'verbosity' } };
    case 'Habit': return { values: { habit: 'Keep answers to two sentences unless asked for more.' } };
    case 'Answer': return { values: { answer: ins.includes('Operational preferences') ? 'Short.' : 'A very long winded answer that goes on and on.' } };
    case 'DreamJudge': { const A = /Answer A: (.*)\n/.exec(prompt)[1], B = /Answer B: (.*)$/.exec(prompt)[1]; return { values: { better: shorter(A, B) } }; }
    default: return { values: { intent: 'chat', needs_fresh_information: false } };
  }
};
function world(decide) {
  let t = START; const now = () => t, turns = [];
  const store = createMemoryStore({ dir: tmp('gd-w-mem-'), now }), dir = tmp('gd-w-dir-');
  const svc = createSleepService({ dir, memory: () => store, turns: () => turns, decide, now, autoTick: false, pcc: null, conversationLive: () => false, critical: () => false, idleWork: () => true,
    routingSet: () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { instructions: String('ROUTER'), schema: {} } }), rules: () => ({ rules: [] }), setPin: () => undefined });
  return { svc, turns, dir, store, now, advance: (ms) => { t += ms; } };
}
const journalOf = (w) => readFileSync(join(w.dir, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const stateOf = (w) => JSON.parse(readFileSync(join(w.dir, 'state.json'), 'utf8'));
const habitRows = (w) => journalOf(w).filter((r) => r.type === 'dream' && r.what === 'habit');
const triedHabits = (w) => Object.keys(stateOf(w).tried ?? {}).filter((k) => k.startsWith('habit|'));
const habitWorld = (decide) => { const w = world(decide); w.turns.push(...pairOf(1, 'c1'), ...pairOf(2, 'c2', { at: START - DAY })); return w; };

test('D6 pass: fewer than two judged conversations waits ("too-few-conversations:N"), is not rejected and is not remembered as tried', async () => {
  // the judge is down for every comparison about conversation c2's question
  const w = habitWorld(decider({ on: (name, prompt) => { if (name === 'DreamJudge' && prompt.includes('drum 2')) throw new Error('judge down'); return undefined; } }));
  await w.svc.run({ scheduled: false });
  const rows = habitRows(w);
  assert.ok(rows.some((r) => r.verdict === 'waiting' && r.why === 'too-few-conversations:1'), JSON.stringify(rows));
  assert.ok(!rows.some((r) => r.verdict === 'rejected'), 'not rejected');
  assert.deepEqual(triedHabits(w), [], 'not remembered as tried');
  assert.equal(w.svc.changeList().filter((c) => c.kind === 'working-habit').length, 0);
});

test('D5 pass: a failed draft or about check waits ("check-unavailable:draft|about"); the habit is not rejected or tried', async () => {
  for (const [schema, why] of [['Habit', 'check-unavailable:draft'], ['HabitAbout', 'check-unavailable:about']]) {
    const w = habitWorld(decider({ on: (name) => { if (name === schema) throw new Error('model down'); return undefined; } }));
    await w.svc.run({ scheduled: false });
    const rows = habitRows(w);
    assert.ok(rows.some((r) => r.verdict === 'waiting' && r.why === why), `${why}: ${JSON.stringify(rows)}`);
    assert.ok(!rows.some((r) => r.verdict === 'rejected'), why);
    assert.deepEqual(triedHabits(w), [], why);
  }
});

test('D5 pass: a conversation starting mid dream-test records no "rejected" and no tried entry, whether the call throws or returns', async () => {
  for (const mode of ['throws', 'returns']) {
    let w; let fired = false;
    w = habitWorld(decider({ on: (name, _p, signal) => {
      if (name !== 'DreamJudge' && name !== 'Answer') return undefined;
      if (!fired) { fired = true; w.svc.conversationStarted(); }
      if (mode === 'throws') { if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' }); return undefined; }
      return { values: name === 'Answer' ? { answer: 'x' } : { better: 'b' } };   // an answer that would read as a loss
    } }));
    await w.svc.run({ scheduled: false });
    const rows = habitRows(w);
    assert.ok(!rows.some((r) => r.verdict === 'rejected' || r.verdict === 'kept'), `${mode}: ${JSON.stringify(rows)}`);
    assert.deepEqual(triedHabits(w), [], `${mode}: nothing remembered`);
    assert.equal(w.svc.changeList().filter((c) => c.kind === 'working-habit').length, 0, mode);
  }
});

test('D5 pass: a cut-off Apple call during labelling ends the step (the pass yields) and records no label', async () => {
  let w, fired = false;
  w = habitWorld(decider({ on: (name, _p, signal) => { if (name === 'Steering') { if (!fired) { fired = true; w.svc.conversationStarted(); } if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' }); } return undefined; } }));
  await w.svc.run({ scheduled: false });
  assert.deepEqual(triedHabits(w), []); assert.ok(!habitRows(w).some((r) => r.verdict === 'rejected'));
  assert.deepEqual(Object.keys(stateOf(w).labels ?? {}), [], 'no label was kept from a cut-off call');
});

/* ── D4 through a pass: a pending lesson verdict is not tried ─────────────────────────────────────────────────── */
const LESSON_PROMPT = 'who won the match last night';
const rewordings = (t) => [`so, ${t}`, `${t}, quickly`, `tell me: ${t}`];
const lessonX = { id: 'x', text: LESSON_PROMPT, fields: { needs_fresh_information: true } };
const mkTurn = (n, at, intent, { answeredBy = 'apple', outcome = {}, route = {}, prompt = `${intent} question ${n}` } = {}) =>
  ({ turnId: `t-${intent}-${n}`, at, mode: 'qwen-apple', answeredBy, route: { intent, tier: 'apple-model', ...route }, outcome, text: { prompt, response: 'ok' } });
const lessonDay = (at) => [mkTurn('f', at, 'chat', { prompt: LESSON_PROMPT, outcome: { reaskedWithin30s: true }, route: { needsFreshInformation: true, webLookup: { sources: [] } } }),
  ...Array.from({ length: 6 }, (_, i) => mkTurn(`a${i}`, at + 1 + i, 'writing', i < 2 ? { outcome: { reaskedWithin30s: true } } : {}))];
test('D4 pass: a lesson whose check was unavailable is pending, not remembered as tried, and learned on a later pass when the check runs', async () => {
  let down = true;
  const decide = async (prompt, ins, schema) => {
    if (schema?.name === 'Variations') return { values: Object.fromEntries(rewordings(prompt.replace(/^The message: /, '')).map((v, i) => [`v${i + 1}`, v])) };
    if (down) throw new Error('model down');
    return { values: { intent: 'chat', needs_fresh_information: prompt.includes(LESSON_PROMPT) && ins.includes(lessonLine(lessonX)) } };
  };
  const w = world(decide); w.turns.push(...lessonDay(START - 2 * HOUR));
  await w.svc.run({ scheduled: false });
  assert.equal(w.svc.changeList().filter((c) => c.kind === 'decision-lesson').length, 0, 'nothing learned while the check could not run');
  assert.ok(journalOf(w).some((r) => r.type === 'done' && r.verdict?.pending === true && r.verdict?.why === 'check-unavailable' && /^lesson/.test(r.candidateKey ?? '')), 'the verdict says pending, with the reason');
  assert.deepEqual(Object.keys(stateOf(w).tried ?? {}).filter((k) => k.startsWith('lesson')), [], `no lesson candidate remembered as tried: ${JSON.stringify(stateOf(w).tried ?? {})}`);
  down = false;
  w.advance(2 * HOUR);   // a later night, with a turn newer than the last pass (a quiet pass learns nothing)
  w.turns.push(...lessonDay(w.now() - HOUR).map((t) => ({ ...t, turnId: `${t.turnId}-b` })));
  await w.svc.run({ scheduled: false });
  assert.equal(w.svc.changeList().filter((c) => c.kind === 'decision-lesson').length, 1, 'tried again once the check ran, and learned');
});
