// v6.8.7.4 onit-a (Gate 3) — continuity steps: fixture turn records and a fixture note in, the receipt's numbers and codes
// out. Never conversation or note text. Also: the stage ends with the check-up that carries "Picks up where you left off".
import test from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadScript, setScriptSince } from './probes/onit-lib.mjs';
import { handoverNoteStep, threadStep, recallTopicStep, noteMetrics, threadMetrics, recallTopicMetrics, loadNoteForms, NOTE_BOUNDS, NO_NOTE_HINT, ASK_SECOND } from './probes/onit-a-continuity-lib.mjs';
import { compareLayouts, PERSONA_SKILLS } from './probes/onit-a-qwen-lib.mjs';
import { run as checkupQuick } from './probes/insights-checkup-quick.mjs';
import { planRun } from '../tai-native/evals.mjs';
import { loadSkills } from '../tai-native/fixture-evals.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList } from './kit.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = loadScript(ROOT);
const T = 1_800_000_000_000, MIN = 60_000, DAY = 86_400_000;
const SECOND = SCRIPT.find((t) => t.kind === 'second-conversation');
const NOTE_WORDS = 'NOTE-SECRET-WORDS';
const note = (o = {}) => ({ schema: 'locai-tai-handover/1', writtenAt: o.writtenAt ?? T - 2 * MIN, by: o.by ?? 'apple-model', sections: {
  about: [{ text: `The owner records at home. ${NOTE_WORDS}`, pinned: true }, { text: 'The owner plays a Martin D-28.' }],
  inProgress: [{ text: 'Recording the album this winter.' }],
  lately: [{ text: 'Mon, Nov 16: Talked about snare drums.', at: T - 3 * MIN }, { text: 'Sun, Nov 15: Set a release date.', at: T - DAY }, { text: 'Sat, Nov 14: Tried reverb plates.', at: T - 2 * DAY, edited: true }],
} });
/** A turn record: `continuity` marks a conversation's first turn. */
const rec = (text, at, o = {}) => ({ turnId: `t${at}`, sessionId: o.session ?? 'sess-1', at, answeredBy: 'qwen',
  stages: { speechEnd: at, transcriptFinal: at, ...(o.answer != null ? { firstAudioOut: at + o.answer } : {}), ...(o.ack != null ? { ackOut: at + o.ack } : {}) },
  ...(o.continuity ? { continuity: o.continuity } : {}), ...(o.recallQuery ? { recallQuery: o.recallQuery } : {}), ...(o.waits ? { waits: o.waits } : {}),
  route: {}, qwen: null, apple: null, outcome: { delivery: 'heard' }, resources: null, text: { prompt: text, response: 'never read' } });
/** The speed check: every sentence in conversation one, then the second-conversation sentence opening conversation two. */
const speedCheck = (second = { thread: 'continued', gapMinutes: 0, carriedTurns: 2, noteChars: 640, noteBy: 'apple-model', noteAgeMinutes: 30 }, firstNote = 0) =>
  SCRIPT.map((t, i) => t.kind === 'second-conversation'
    ? rec(t.text, T + i * 1000, { session: 'sess-2', continuity: second, answer: 2400, ack: 900, recallQuery: { topic: true, skippedPointing: false }, waits: [{ name: 'memory-recall', ms: 80, phase: 'before-reply' }] })
    : rec(t.text, T + i * 1000, { session: 'sess-1', answer: 1500, ...(i === 0 ? { continuity: { thread: 'fresh', noteChars: firstNote } } : {}), recallQuery: { topic: i > 2, skippedPointing: false }, waits: [{ name: 'memory-recall', ms: 40 + i, phase: 'before-reply' }] }));
const fetchWith = (routes) => async (url) => {
  const u = String(url);
  for (const [k, v] of Object.entries(routes)) if (u.includes(k)) { const out = typeof v === 'function' ? v(u) : v; return { ok: true, status: 200, json: async () => out }; }
  return { ok: false, status: 404, json: async () => ({}) };
};
const refused = async () => { throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } }); };
const noText = (x) => assert.doesNotMatch(JSON.stringify(x), /never read|NOTE-SECRET|snare|Martin|What were we just talking/i, 'no conversation or note text in a result');
const forms = await loadNoteForms(ROOT);

test('the Gate 3 steps sit after the Gate 2 steps and before the check-up; the stage ends with the check-up that carries the new skill, once', () => {
  const { list } = loadProbeList(ROOT);
  const s = list.stages['onit-a'];
  for (const id of ['onit-a-handover-note', 'onit-a-thread', 'onit-a-recall-topic']) assert.ok(list.probes[id], id);
  assert.deepEqual(s.slice(s.indexOf('onit-a-qwen-picture-cache')), ['onit-a-qwen-picture-cache', 'onit-a-handover-note', 'onit-a-thread', 'onit-a-recall-topic', 'insights-hardware-sample', 'evals-package-build', 'onit-a-checkup-layouts']);
  assert.ok(!s.includes('insights-checkup-quick'), 'the layouts step already runs every skill for both models: no third check-up');
  assert.ok(PERSONA_SKILLS.includes('picks-up-where-left-off'), 'and compares the new skill in both of Qwen\'s layouts');
  assert.equal(SECOND?.id, 'c1'); assert.equal(SCRIPT.at(-1).kind, 'second-conversation', 'the speed check opens the second conversation last');
});

test('handover note: written and loaded; sizes are the app\'s own forms against 1,400 and 480; parts, pins and edits counted', async () => {
  assert.ok(!forms.error, 'the app\'s renderers load through esbuild'); assert.deepEqual([forms.qwenBound, forms.appleBound], [NOTE_BOUNDS.qwen, NOTE_BOUNDS.apple]);
  setScriptSince(T - 5 * MIN);
  const n = note();
  const r = await handoverNoteStep({ root: ROOT, now: () => T + 30 * MIN, noteWaitMs: 0, noteForms: async () => forms, fetchImpl: fetchWith({ '/tai/memory/handover': { note: n }, '/tai/telemetry/turns': { turns: speedCheck() } }) });
  assert.deepEqual([r.status, r.code], ['pass', 'NOTE_WRITTEN_AND_LOADED']);
  const m = r.metrics;
  assert.deepEqual([m.noteExists, m.byAppleModel, m.byTemplate, m.noteAgeMinutes, m.aboutLines, m.inProgressLines, m.latelyLines, m.pinnedLines, m.editedLines], [true, true, false, 32, 2, 1, 3, 1, 1]);
  assert.equal(m.qwenChars, forms.renderNote(n).length); assert.equal(m.appleChars, forms.renderCompactNote(n).length);
  assert.ok(m.qwenWithinBound && m.appleWithinBound); assert.equal(m.totalChars, Object.values(n.sections).flat().reduce((k, l) => k + l.text.length, 0));
  assert.deepEqual([m.firstTurns, m.firstTurnsWithNote, m.loadedNoteCharsMedian, m.writtenSinceSpeedCheck], [2, 1, 640, true]);
  noText(r); assert.deepEqual(sanitizeResult('onit-a-handover-note', r).metrics, m, 'every number survives the receipt');
});

test('handover note: not loaded when it existed; written after the conversations; none yet (with the plain hint); over a bound', async () => {
  setScriptSince(T - MIN);
  const base = { root: ROOT, now: () => T + 30 * MIN, noteWaitMs: 0, noteForms: async () => forms };
  // The note was there before the second conversation started, and neither first turn loaded it.
  const notLoaded = await handoverNoteStep({ ...base, fetchImpl: fetchWith({ '/tai/memory/handover': { note: note({ writtenAt: T - 30 * MIN }) }, '/tai/telemetry/turns': { turns: speedCheck({ thread: 'continued', noteChars: 0 }) } }) });
  assert.deepEqual([notLoaded.status, notLoaded.code, notLoaded.metrics.writtenSinceSpeedCheck], ['fail', 'NOTE_WRITTEN_NOT_LOADED', false]);
  const after = await handoverNoteStep({ ...base, fetchImpl: fetchWith({ '/tai/memory/handover': { note: note({ writtenAt: T + 25 * MIN }) }, '/tai/telemetry/turns': { turns: speedCheck({ thread: 'continued', noteChars: 0 }) } }) });
  assert.deepEqual([after.status, after.code], ['not-run', 'NOTE_WRITTEN_AFTER_CONVERSATIONS']);
  const none = await handoverNoteStep({ ...base, fetchImpl: fetchWith({ '/tai/memory/handover': { note: null } }) });
  assert.deepEqual([none.status, none.code, none.metrics.noteExists], ['not-run', 'NO_NOTE_YET', false]);
  assert.equal(sanitizeResult('onit-a-handover-note', none, { allowDetail: true }).detail.hint, NO_NOTE_HINT, 'the hint survives the receipt (the probe list allows detail)');
  assert.equal(loadProbeList(ROOT).list.probes['onit-a-handover-note'].detail, true);
  const big = await handoverNoteStep({ ...base, noteForms: async () => ({ renderNote: () => 'x'.repeat(1401), renderCompactNote: () => 'x'.repeat(100) }), fetchImpl: fetchWith({ '/tai/memory/handover': { note: note() }, '/tai/telemetry/turns': { turns: speedCheck() } }) });
  assert.deepEqual([big.status, big.code, big.metrics.qwenWithinBound, big.metrics.appleWithinBound], ['fail', 'NOTE_OVER_BOUND', false, true]);
  assert.deepEqual([(await handoverNoteStep({ ...base, fetchImpl: refused })).code], ['LOCAI_NOT_RUNNING']);
  // It waits for a note written since the speed check (the speed check ends its conversation; the note follows in idle time).
  let reads = 0;
  const waited = await handoverNoteStep({ ...base, noteWaitMs: 1000, pollMs: 1, fetchImpl: fetchWith({ '/tai/memory/handover': () => ({ note: ++reads < 3 ? note({ writtenAt: T - 30 * MIN }) : note({ writtenAt: T + 20 * MIN }) }), '/tai/telemetry/turns': { turns: speedCheck() } }) });
  assert.equal(reads, 3); assert.equal(waited.metrics.writtenSinceSpeedCheck, true);
  for (const x of [notLoaded, after, none, big, waited]) noText(x);
});

test('thread: the speed check\'s second conversation carried the first; fresh is a failure; none is not run; Ty can start one by hand', async () => {
  setScriptSince(T - MIN);
  const go = (turns, extra = {}) => threadStep({ root: ROOT, now: () => T + 30 * MIN, settleMs: 0, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns } }), ...extra });
  const ok = await go(speedCheck());
  assert.deepEqual([ok.status, ok.code], ['pass', 'THREAD_CONTINUED']);
  assert.deepEqual([ok.metrics.continued, ok.metrics.gapMinutes, ok.metrics.carriedTurns, ok.metrics.firstSoundMs, ok.metrics.answerSoundMs, ok.metrics.scriptedStartedNew, ok.metrics.secondConversations, ok.metrics.screenLineRecorded], [true, 0, 2, 900, 2400, true, 1, false]);
  const fresh = await go(speedCheck({ thread: 'fresh', gapMinutes: 0, noteChars: 640 }));
  assert.deepEqual([fresh.status, fresh.code, fresh.metrics.priorFound], ['fail', 'THREAD_STARTED_FRESH_WITHIN_FOUR_HOURS', true]);
  // A host that could not end the conversation: the sentence landed in conversation one (no first-turn record).
  const same = speedCheck().map((r) => (r.sessionId === 'sess-2' ? { ...r, sessionId: 'sess-1', continuity: undefined } : r));
  const none = await go(same);
  assert.deepEqual([none.status, none.code, none.metrics.scriptedSentenceFound, none.metrics.scriptedStartedNew], ['not-run', 'NO_SECOND_CONVERSATION', true, false]);
  // Then the step asks Ty to end the conversation and start a new one by typing the same sentence.
  let asked = null;
  const later = [...same, rec(SECOND.text, T + 31 * MIN, { session: 'sess-9', continuity: { thread: 'continued', gapMinutes: 1, carriedTurns: 2, noteChars: 500 }, answer: 2000 })];
  const byHand = await go(same, { ask: async (q) => { asked = q; return 'y'; }, fetchImpl: fetchWith({ '/tai/telemetry/turns': () => ({ turns: asked ? later : same }) }) });
  assert.equal(asked, ASK_SECOND); assert.match(ASK_SECOND, /press Stop/); assert.match(ASK_SECOND, /answer y here \(s to skip\)/);
  assert.deepEqual([byHand.code, byHand.metrics.byHand, byHand.metrics.gapMinutes], ['THREAD_CONTINUED', true, 1]);
  assert.equal((await go(same, { ask: async () => 's' })).code, 'NO_SECOND_CONVERSATION');
  assert.equal((await threadStep({ root: ROOT, fetchImpl: refused })).code, 'LOCAI_NOT_RUNNING');
  for (const x of [ok, fresh, none, byHand]) noText(x);
  assert.equal(threadMetrics([], SCRIPT, T).rec, null);
});

test('recall follows the topic (report only): topic, pointing skips and the memory-recall wait, speed check and seven days', async () => {
  setScriptSince(T - MIN);
  const turns = [...speedCheck(), rec('earlier', T - 2 * DAY, { recallQuery: { topic: false, skippedPointing: true }, waits: [{ name: 'memory-recall', ms: 300 }] }), rec('too old', T - 9 * DAY, { recallQuery: { topic: true, skippedPointing: false } })];
  const r = await recallTopicStep({ root: ROOT, now: () => T + 30 * MIN, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns } }) });
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']);
  const m = r.metrics, n = SCRIPT.length;
  assert.deepEqual([m.scriptTurns, m.scriptWithRecallQuery, m.scriptTopic, m.scriptSkippedPointing, m.scriptRecallWaits], [n, n, n - 3, 0, n]);
  assert.deepEqual([m.weekTurns, m.weekSkippedPointing, m.weekRecallWaits], [n + 1, 1, n + 1]);
  assert.ok(m.weekMemoryRecallMedianMs > 0 && m.scriptMemoryRecallMedianMs > 0);
  noText(r);
  const old = await recallTopicStep({ root: ROOT, now: () => T, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns: [rec('x', T - DAY)] } }) });
  assert.equal(old.code, 'NO_RECALL_QUERY_RECORDED');
  assert.equal((await recallTopicStep({ root: ROOT, now: () => T, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns: [] } }) })).code, 'NO_TURNS_IN_SEVEN_DAYS');
  assert.deepEqual(recallTopicMetrics([], []), { scriptTurns: 0, scriptWithRecallQuery: 0, scriptTopic: 0, scriptSkippedPointing: 0, scriptRecallWaits: 0, weekTurns: 0, weekWithRecallQuery: 0, weekTopic: 0, weekSkippedPointing: 0, weekRecallWaits: 0 });
  assert.equal(noteMetrics(null, forms, [], T).noteExists, false);
});

test('the check-up receipts name "Picks up where you left off" for both models, within the receipt\'s 64 metrics', async () => {
  const steps = planRun(loadSkills(), { size: 'quick' });
  assert.ok(steps.some((s) => s.skillId === 'picks-up-where-left-off' && s.subject === 'apple') && steps.some((s) => s.skillId === 'picks-up-where-left-off' && s.subject === 'qwen'));
  const row = (s, instructions) => ({ skillId: s.skillId, subject: s.subject, summary: { passed: s.samples - 1, samples: s.samples }, engine: 'apple-evaluations', ...(instructions ? { instructions } : {}) });
  const label = (s, l) => (PERSONA_SKILLS.includes(s.skillId) ? (s.subject === 'qwen' ? l : 'stand-in') : null);
  // onit-a-checkup-layouts: every skill for Apple and Qwen (old layout), the instruction skills again for Qwen (new).
  const old = steps.map((s) => row(s, label(s, 'production-old')));
  const neu = steps.filter((s) => s.subject === 'qwen' && PERSONA_SKILLS.includes(s.skillId)).map((s) => row(s, 'production-new'));
  const cmp = compareLayouts(old, neu, old);
  assert.equal(cmp.code, 'CHECKUP_NEW_AT_LEAST_OLD');
  assert.deepEqual([cmp.metrics.picksUpWhereLeftOffOldPassed, cmp.metrics.picksUpWhereLeftOffNewPassed, cmp.metrics.picksUpWhereLeftOffSamples, cmp.metrics.picksUpWhereLeftOffApplePassed], [9, 9, 10, 9]);
  assert.ok(Object.keys(cmp.metrics).length + 3 <= 64, `${Object.keys(cmp.metrics).length} metrics plus duration and sizes fit the receipt`);
  // insights-checkup-quick (the insights stages): <skill><Model>Passed / Samples for every row.
  const r = await checkupQuick({ platform: 'darwin', pollMs: 1, fetchImpl: fetchWith({ '/tai/evals/status': { engine: 'swift' }, '/tai/evals/run': { runId: 'r1' }, '/tai/evals/progress': { state: 'done', total: 1, done: 1 }, '/tai/evals/result': { results: old.map((x) => ({ ...x, engine: x.skillId === 'remembers-correctly' || x.skillId === 'no-invented-memories' ? 'locai-memory-check' : x.engine })) } }) });
  assert.deepEqual([r.status, r.code], ['pass', 'CHECKUP_DONE']);
  assert.ok(Object.keys(r.metrics).length <= 64, `${Object.keys(r.metrics).length} metrics`);
  const kept = sanitizeResult('insights-checkup-quick', r).metrics;
  assert.deepEqual([kept.picksUpWhereLeftOffApplePassed, kept.picksUpWhereLeftOffAppleSamples, kept.picksUpWhereLeftOffQwenPassed, kept.picksUpWhereLeftOffQwenSamples], [9, 10, 9, 10]);
});
