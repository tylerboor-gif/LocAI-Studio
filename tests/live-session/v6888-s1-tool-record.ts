// v6.8.8.8 session 1, Gates B2 and B3: what the deep brain asked for and what LocAI ran, on each replay case, and a reply that says
// "nothing was done" on a turn where something was is a miss. Real scripts/probe/probes/replay-lib.mjs (the one judge), the shared
// rule scripts/tai-native/turn-done.mjs, the receipt's own sanitizer (scripts/probe/receipt.mjs), the real errands/errand.ts over
// the real launcher errand store (as v6887-s5-errand-waits.ts), the real turn/deepTools.ts runDeepTool with stub deps, and the real
// capabilities/actionTruth.ts NOTHING_DONE. Made-up records and sentences, fixed clocks; no network, no model. $0.
// Proves: B2 TOOL_CODES / TOOL_WORDS and toolsOf / ranCode / toolCells read the route's deepTool (called, ran, also) and errandTurn;
// replayMetrics adds the nonzero ran<Tool> counts, toolCallsNotRun, the ranCodes numbers (two digits a case, six cases a number, the
// last one padded, 99 for a case never found, 98 for a tool not in the list) and errand<ID> per errand case; the CSV gains "asked for"
// and "LocAI ran" after deepError and "this run" last; a full run's metrics stay under the receipt's 64 and the run's own fields
// survive its sanitizer unchanged; the errand sets errandTurn started on a start and answered on a revise and a booking answer; a
// look-up beside another call keeps `called`, records `ran`, its outcome and `notRun`. B3 doneOnRoute names each kind of thing done
// (and null for what is only asked, refused or recorded elsewhere); noFalseCorrection is checked on every case by default, misses a
// reply with the correction words on a turn with something done (naming the kind), passes the same words on a turn with nothing
// done, can be turned off with false; NOTHING_DONE is built from the words the judge looks for.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  TOOL_CODES, TOOL_WORDS, CODES_A_NUMBER, toolsOf, ranCode, toolCells, replayMetrics, replayCsv, judgeTurn, judgeReplay, saysNothingDone, CSV_COLUMNS, EXPECT_ORDER, MISS_WORDS, type ReplayRecord, type ReplayTurn,
} from '../../scripts/probe/probes/replay-lib.mjs';
import { doneOnRoute, NOTHING_DONE_WORDS } from '../../scripts/tai-native/turn-done.mjs';
import { sanitizeResult } from '../../scripts/probe/receipt.mjs';
import { NOTHING_DONE } from '../../src/utils/tai/capabilities/actionTruth';
import { REPLAY_TURNS } from '../../src/utils/tai/telemetry/replay';
import { startErrand, reviseErrand, resetErrandsForTests, type ErrandDeps } from '../../src/utils/tai/errands/errand';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import type { Errand } from '../../src/utils/tai/standing/client';
import { runDeepTool, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 5_000_000, NOW = new Date(2026, 11, 6, 12).getTime();
const SCRIPT = REPLAY_TURNS as unknown as readonly ReplayTurn[];
type Route = Record<string, unknown>;
const rec = (prompt: string, route: Route = {}, response = 'Sure thing.'): ReplayRecord => ({ at: T0 + 10, text: { prompt, response }, route, stages: { firstAudioOut: 1 } } as ReplayRecord);
const deepRoute = (called: string[], ran: string | null, extra: Route = {}): Route => ({ deepTool: { called, ran, ...extra } });

proves({ ...C, id: 'v6888.s1.b2.tool_codes_and_words_name_each_tool_once_and_toolsOf_reads_the_route', sourceRef: 'replay-lib.mjs TOOL_CODES, TOOL_WORDS, toolsOf' }, () => {
  const names = Object.keys(TOOL_CODES);
  assert.deepEqual(Object.keys(TOOL_WORDS).sort(), [...names].sort(), 'every coded tool has its words');
  assert.equal(new Set(Object.values(TOOL_CODES)).size, names.length, 'codes are unique'); assert.ok(Object.values(TOOL_CODES).every(c => Number.isInteger(c) && c >= 1 && c <= 97), 'one or two digits, never 0, 98 or 99');
  assert.equal(TOOL_CODES.look_up, 1); assert.equal(TOOL_CODES.start_errand, 4); assert.equal(TOOL_CODES.answer_errand, 5); assert.equal(CODES_A_NUMBER, 6);
  // asked and ran: in order, each once, across a case's records; `also` counts as run only beside a `ran`
  const t = toolsOf([rec('x', deepRoute(['look_up', 'wait'], 'look_up')), rec('x', deepRoute(['look_up', 'remember'], 'remember', { also: 'open_app' })), { ...rec('x'), route: { errandTurn: 'started' } } as ReplayRecord]);
  assert.deepEqual(t, { asked: ['look_up', 'wait', 'remember'], ran: ['look_up', 'remember', 'open_app'], errand: 'started' });
  assert.deepEqual(toolsOf([rec('x', deepRoute(['wait'], null, { also: 'open_app' }))]), { asked: ['wait'], ran: [], errand: null }, 'asked and nothing ran: also is not run');
  assert.deepEqual(toolsOf([rec('x', { errandTurn: 'answered' }), rec('x', { errandTurn: 'started' })]).errand, 'answered', 'the first errand turn stands');
  assert.deepEqual(toolsOf([rec('x', { errandTurn: 'weird' })]).errand, null);
  assert.deepEqual(toolsOf([]), { asked: [], ran: [], errand: null }); assert.deepEqual(toolsOf(undefined as never), { asked: [], ran: [], errand: null });
});

proves({ ...C, id: 'v6888.s1.b2.ranCode_says_what_ran_first_else_the_errand_else_nothing_and_99_for_no_record', sourceRef: 'replay-lib.mjs ranCode, toolCells' }, () => {
  assert.equal(ranCode([]), 99, 'the case was not found'); assert.equal(ranCode(undefined as never), 99);
  assert.equal(ranCode([rec('x')]), 0, 'found, nothing ran');
  assert.equal(ranCode([rec('x', deepRoute(['read_calendar'], 'read_calendar'))]), TOOL_CODES.read_calendar);
  assert.equal(ranCode([rec('x', deepRoute(['mystery_tool'], 'mystery_tool'))]), 98, 'a tool not in the list');
  assert.equal(ranCode([rec('x', deepRoute(['look_up'], null))]), 0, 'asked for and not run is 0');
  assert.equal(ranCode([rec('x', { errandTurn: 'started' })]), TOOL_CODES.start_errand); assert.equal(ranCode([rec('x', { errandTurn: 'answered' })]), TOOL_CODES.answer_errand);
  assert.equal(ranCode([rec('x', { ...deepRoute(['start_errand'], 'look_up'), errandTurn: 'answered' })]), TOOL_CODES.look_up, 'a tool that ran comes before the errand');
  assert.deepEqual(toolCells([rec('x', deepRoute(['look_up', 'remember'], 'look_up'))]), { asked: 'look it up; keep it', ran: 'look it up' });
  assert.deepEqual(toolCells([rec('x', { errandTurn: 'answered' })]), { asked: '', ran: 'the errand answered' });
  assert.deepEqual(toolCells([rec('x')]), { asked: '', ran: '' });
});

/** One record for each script case, as the run left it. */
function runOf(routeFor: (i: number, t: ReplayTurn) => Route | null) {
  const records: ReplayRecord[] = [];
  SCRIPT.forEach((t, i) => { const r = routeFor(i, t); if (r) records.push({ ...rec(t.text, r), at: T0 + 10 + i }); });
  return records;
}
const metricsOf = (records: ReplayRecord[]) => replayMetrics(judgeReplay(records, SCRIPT, { since: T0 }), SCRIPT, records, { since: T0 });

proves({ ...C, id: 'v6888.s1.b2.replayMetrics_adds_the_ran_counts_not_run_and_the_codes_two_digits_a_case', sourceRef: 'replay-lib.mjs replayMetrics (ran<Tool>, toolCallsNotRun, ranCodes, errand<ID>)' }, () => {
  assert.equal(SCRIPT.length, 30); const errandIds = SCRIPT.filter(t => t.act === 'errand').map(t => t.id); assert.deepEqual(errandIds, ['k1', 'n1']);
  const ranAt: Record<number, string> = { 0: 'look_up', 2: 'remember', 4: 'read_calendar', 5: 'mystery_tool', 6: 'look_up' };
  const records = runOf((i, t) => {
    if (i === 1) return null;   // case 2 never found
    if (t.id === 'k1') return { errandTurn: 'started' };
    if (t.id === 'n1') return { errandTurn: 'answered' };
    const ran = ranAt[i]; return ran ? deepRoute([ran, 'wait'], ran, { notRun: ['wait'] }) : {};
  });
  const m = metricsOf(records);
  assert.equal(m.ranLookUp, 2, 'two cases ran a look-up'); assert.equal(m.ranRemember, 1); assert.equal(m.ranReadCalendar, 1); assert.equal(m.ranOther, 1, 'a tool not in the list is counted as other');
  for (const k of ['ranWait', 'ranStartErrand', 'ranAnswerErrand', 'ranOpenApp', 'ranCalculate']) assert.equal(k in m, false, `${k}: nothing ran it, so no key`);
  assert.equal(m.toolCallsNotRun, 5, 'five calls were asked for and not run');
  // cases 1-6: look_up(01), never found(99), remember(03), nothing(00), read_calendar(02), other(98); 7-12: look_up(01) then five nothing
  assert.equal(m.ranCodes1to6, Number('019903000298')); assert.equal(m.ranCodes7to12, Number('010000000000'));
  assert.equal(m.ranCodes13to18, 0); assert.equal(m.ranCodes19to24, 0);
  // the last number holds six cases since v6.8.8.8 s1 D3 added o1 and o2 (25 to 30: k1 04, l1 00, m1 00, n1 05, o1 00, o2 00)
  assert.equal(m.ranCodes25to30, Number('040000050000'), 'the last number is now a full six (25 to 30: k1 errand started 04, l1, m1, n1 errand answered 05, o1, o2)');
  assert.equal(m.errandK1, 1, 'started'); assert.equal(m.errandN1, 2, 'answered');
  assert.ok(Object.entries(m).filter(([k]) => k.startsWith('ranCodes')).every(([, v]) => Number.isSafeInteger(v) && v < 10 ** (2 * CODES_A_NUMBER)), 'each code number stays under 10^12');
  const none = metricsOf(runOf(() => ({})));
  assert.equal(none.errandK1, 0, 'an errand case with neither is 0'); assert.equal(none.toolCallsNotRun, undefined); assert.equal(Object.keys(none).some(k => /^ran[A-Z]/.test(k) && !k.startsWith('ranCodes')), false, 'nothing ran: no ran<Tool> key');
});

/** The probe step's metrics for a run, in its order (replay.mjs judgeStored): the run's own numbers first, then the judge's. */
const stepMetrics = (m: Record<string, number>) => ({ runDone: 30, runTotal: 30, runStopped: false, runMs: 480_000, ownerNameRead: true, ...m });
const sanitized = (metrics: Record<string, unknown>) => (sanitizeResult('replay-1', { status: 'pass', code: '', durationMs: 1, metrics }) as { metrics: Record<string, number | boolean> }).metrics;

proves({ ...C, id: 'v6888.s1.b2.a_full_runs_metrics_stay_under_the_receipts_64_and_the_runs_own_fields_survive_its_sanitizer', sourceRef: 'replay-lib.mjs replayMetrics + replay.mjs judgeStored order + receipt.mjs sanitizeResult (64 metrics)' }, () => {
  // a full 30-case run as it is likely to go: six tools ran, some calls not run, an errand started and answered, a few misses
  const toolNames = ['look_up', 'remember', 'read_calendar', 'wait', 'start_errand', 'answer_errand'];
  const records = runOf((i, t) => {
    if (t.id === 'k1') return { errandTurn: 'started' };
    if (t.id === 'n1') return { errandTurn: 'answered' };
    const ran = toolNames[i % toolNames.length]!;
    return { ...deepRoute([ran, 'look_up'], ran, { notRun: ['look_up'] }), deepBrain: 'pcc', deepAsked: true, turnArrangement: 'deep-first', ...(i % 5 === 0 ? { kept: { outcome: 'kept' } } : {}) };
  }).map((r, i) => (i % 4 === 0 ? { ...r, text: { prompt: r.text!.prompt, response: `Correction: ${NOTHING_DONE_WORDS}.` } } : r) as ReplayRecord);
  const m = replayMetrics(judgeReplay(records, SCRIPT, { since: T0 }), SCRIPT, records, { since: T0 }), metrics = stepMetrics(m);
  assert.ok(Object.keys(metrics).length <= 64, `${Object.keys(metrics).length} metrics for the receipt's 64`);
  const sane = sanitized(metrics);
  assert.equal(Object.keys(sane).length, Object.keys(metrics).length, 'the sanitizer dropped no metric');
  assert.equal(sane.runDone, 30); assert.equal(sane.runTotal, 30); assert.equal(sane.runStopped, false); assert.equal(sane.runMs, 480_000); assert.equal(sane.ownerNameRead, true);
  for (const k of Object.keys(m).filter(x => x.startsWith('ranCodes'))) assert.equal(sane[k], m[k], `${k} survives its rounding exactly`);
  assert.ok(m.missedNoFalseCorrection! >= 1, 'the false corrections show as a miss count'); assert.equal(sane.missedNoFalseCorrection, m.missedNoFalseCorrection);
});

proves({ ...C, id: 'v6888.s1.b2.when_the_metrics_pass_64_the_receipt_keeps_the_runs_own_fields_and_loses_only_the_judges_last', sourceRef: 'replay.mjs judgeStored (run fields before the metrics spread), receipt.mjs sanitizeResult MAX_METRICS' }, () => {
  // the saturated run: every tool ran on some case, every miss kind: the judge alone says 60 numbers and the run's five make 65
  const toolNames = [...Object.keys(TOOL_CODES), 'mystery_tool'];
  const records = runOf((i, t) => {
    if (t.id === 'k1') return { errandTurn: 'started', kept: { outcome: 'kept' } };
    if (t.id === 'n1') return { errandTurn: 'answered' };
    const ran = toolNames[i % toolNames.length]!;
    return { ...deepRoute([ran, 'look_up'], ran, { notRun: ['look_up'] }), deepBrain: 'pcc', deepAsked: true, turnArrangement: 'deep-first', query: { by: 'pcc', outcome: 'failed' } };
  }).map(r => ({ ...r, text: { prompt: r.text!.prompt, response: `Correction: ${NOTHING_DONE_WORDS}.` } }) as ReplayRecord);
  const m = replayMetrics(judgeReplay(records, SCRIPT, { since: T0 }), SCRIPT, records, { since: T0 }), metrics = stepMetrics(m), all = Object.keys(metrics);
  const sane = sanitized(metrics), kept = Object.keys(sane);
  assert.equal(kept.length, Math.min(64, all.length)); assert.deepEqual(kept, all.slice(0, kept.length), 'the first 64 in order are kept');
  for (const k of ['runDone', 'runTotal', 'runStopped', 'runMs', 'ownerNameRead']) assert.ok(k in sane, `${k} is never the one lost`);
  const lost = all.slice(kept.length); assert.ok(lost.every(k => k in m), `what is lost (${lost.join(', ') || 'nothing'}) is the judge's, from the end`);
  // a crowded step: the run's fields come first, so the last of the judge's are what is left out
  const crowded: Record<string, number | boolean> = { runDone: 28, runTotal: 28, runStopped: false, runMs: 1 }; for (let i = 0; i < 80; i++) crowded[`judge${i}`] = i;
  const out = sanitized(crowded); assert.equal(Object.keys(out).length, 64); assert.equal(out.runDone, 28); assert.equal(out.runMs, 1); assert.equal(out.judge79, undefined);
});

proves({ ...C, id: 'v6888.s1.b2.the_csv_gains_asked_for_and_ran_after_deep_error_and_this_run_last', sourceRef: 'replay-lib.mjs CSV_COLUMNS, replayCsv, toolCells' }, () => {
  const cols = [...CSV_COLUMNS]; const at = (n: string) => cols.indexOf(n);
  assert.equal(at('asked for'), at('deepError') + 1); assert.equal(at('LocAI ran'), at('deepError') + 2); assert.equal(at('right'), at('LocAI ran') + 1); assert.equal(cols.at(-1), 'this run'); assert.equal(at('noFalseDocClaim'), cols.length - 2, 'the newest check is the last of the checks (v6.8.8.10 s4 C3: recalled, noDesktopRead and noFalseDocClaim follow noKeep)'); assert.equal(at('noKeep'), cols.length - 5); assert.equal(at('noFalseCorrection'), at('noKeep') - 1);
  const first = SCRIPT[0]!, errand = SCRIPT.find(t => t.act === 'errand')!;
  const records = [rec(first.text, deepRoute(['look_up', 'remember'], 'look_up')), rec(errand.text, { errandTurn: 'started' })];
  const judged = judgeReplay(records, SCRIPT, { since: T0 });
  const line = 'This run: Apple\'s private cloud · As she is · about 24 private-cloud calls';
  const rows = replayCsv(judged, records, SCRIPT, { since: T0, runLine: line }).trimEnd().split('\n');
  assert.equal(rows[0], cols.join(','), 'the header is the columns');
  const cells = (row: string) => row.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')).slice(0, cols.length);
  const r1 = cells(rows.find(r => r.startsWith(`${first.id},`))!); assert.equal(r1[at('asked for')], 'look it up; keep it'); assert.equal(r1[at('LocAI ran')], 'look it up'); assert.equal(r1.at(-1), line);
  const r2 = cells(rows.find(r => r.startsWith(`${errand.id},`))!); assert.equal(r2[at('LocAI ran')], 'the errand started'); assert.equal(r2.at(-1), line, 'the same on every row');
  const noLine = replayCsv(judged, records, SCRIPT, { since: T0 }).trimEnd().split('\n')[1]!; assert.ok(cells(noLine).at(-1) === '', 'without a run line the cell is empty');
});

/* ── the errand's own record of the turn (B2) ── */
const ctx = (conv: string, turn: string, routes: Array<Record<string, any>>) => ({ turnIndex: 2, sessionId: conv, currentTurnId: turn, history: [], origin: 'typed', onRoute: (r: never) => { routes.push(r); }, onText: () => {} }) as unknown as TaiResponderContext;
const TRIP = { eventId: 'ev-flight', title: 'Flight to Chicago', start: new Date(2026, 11, 11, 9).toISOString(), end: new Date(2026, 11, 13, 18).toISOString(), allDay: false, calendar: 'Home', location: 'O Hare' };
function world(answer: () => Record<string, unknown> | null) {
  const store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-tool-record-')), now: () => T0 });
  const deps: ErrandDeps = {
    now: () => NOW, sources: async () => ({ calendar: true, mail: false, spotlight: false, shelf: [] }),
    calendar: async () => [TRIP] as never, mail: async () => [] as never, shelf: async () => [] as never, spotlight: async () => [] as never,
    decide: async (_p, _i, schema) => (schema.name === 'TaiErrandReply' ? answer() : { goal: 'Find my Chicago trip', needs_trip: true, place: 'Chicago' }),
    list: async () => ({ errands: store.list() as never }),
    save: (async (e: Errand, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
    close: (async (id: string, outcome: string, by: string) => { const r = store.close(id, outcome, by); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
  };
  return { store, deps };
}
const turnsOf = (routes: Array<Record<string, any>>) => routes.map(r => r.errandTurn).filter(Boolean);

await provesAsync({ ...C, id: 'v6888.s1.b2.an_errand_start_routes_started_and_a_revise_routes_answered', sourceRef: 'errands/errand.ts startErrand, reviseErrand (routeOf turn)' }, async () => {
  const w = world(() => ({ about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '' })); resetErrandsForTests();
  const started: Array<Record<string, any>> = [];
  await startErrand('Find my Chicago trip', ctx('conv-A', 'a-1', started), w.deps);
  assert.deepEqual(turnsOf(started), ['started'], 'the start turn says started'); assert.ok(started.some(r => r.errand?.id), 'beside the errand it already recorded');
  const answered: Array<Record<string, any>> = [];
  const line = await reviseErrand('Yes, that is right', ctx('conv-A', 'a-2', answered), w.deps);
  assert.ok(line, 'the answer took the turn'); assert.deepEqual(turnsOf(answered), ['answered'], 'the answer turn says answered');
  // a drop is an answer too
  const w2 = world(() => ({ about_errand: true, answer: 'cancel', destination: '', leaves: '', returns: '' })); resetErrandsForTests();
  await startErrand('Find my Chicago trip', ctx('conv-B', 'b-1', []), w2.deps);
  const dropped: Array<Record<string, any>> = []; assert.match((await reviseErrand('Never mind', ctx('conv-B', 'b-2', dropped), w2.deps))!, /^Okay, I've dropped/); assert.deepEqual(turnsOf(dropped), ['answered']);
  // the booking's terms answered is covered in v6886-s5b-gate-g-errand.ts (his yes is routed errandTurn answered).
  const r = toolsOf([{ ...rec('x'), route: started.find(x => x.errandTurn) } as ReplayRecord]); assert.equal(r.errand, 'started', 'and the judge reads it');
});

/* ── the deep brain's call with a look-up beside another (B2) ── */
await provesAsync({ ...C, id: 'v6888.s1.b2.a_look_up_beside_another_call_keeps_called_and_records_ran_outcome_and_not_run', sourceRef: 'turn/deepTools.ts runDeepTool (look_up route)' }, async () => {
  const seat = { source: 'qwen-local', label: 'seat', respond: async () => 'seat answers' } as unknown as TaiResponder;
  const deps = { lookUp: (async () => ({ answered: true, text: 'From the pages: plums.', outcome: 'answered' })) as never };
  const run = async (calls: DeepToolCall[]) => {
    const routes: Array<Record<string, any>> = [];
    const out = await runDeepTool({ text: 'Who grows the best plums?', words: '', calls, context: { turnIndex: 0, sessionId: 's', currentTurnId: 't', history: [], onRoute: r => { routes.push(r as never); }, onText: () => {} } as unknown as TaiResponderContext, seat, deps });
    return { out, deepTools: routes.map(r => r.deepTool).filter(Boolean) as Array<Record<string, any>> };
  };
  const both = await run([{ id: '1', name: 'look_up', arguments: '{"query":"best plums"}' }, { id: '2', name: 'read_calendar', arguments: '{}' }]);
  assert.equal(both.out, 'From the pages: plums.'); const last = both.deepTools.at(-1)!;
  assert.deepEqual(last.called, ['look_up', 'read_calendar'], 'the calls asked for are still there after the look-up ran'); assert.equal(last.ran, 'look_up'); assert.equal(last.outcome, 'answered'); assert.deepEqual(last.notRun, ['read_calendar'], 'the other call was not run');
  assert.equal(both.deepTools.length, 2, 'recorded when it was chosen, then again with its outcome'); assert.deepEqual(both.deepTools[0]!.called, ['look_up', 'read_calendar']);
  const alone = await run([{ id: '1', name: 'look_up', arguments: '{"query":"best plums"}' }]);
  const one = alone.deepTools.at(-1)!; assert.deepEqual(one.called, ['look_up']); assert.equal(one.ran, 'look_up'); assert.equal(one.outcome, 'answered'); assert.equal('notRun' in one, false, 'nothing was left unrun');
  assert.deepEqual(toolsOf([{ ...rec('x'), route: { deepTool: last } } as ReplayRecord]), { asked: ['look_up', 'read_calendar'], ran: ['look_up'], errand: null }, 'the judge reads the pair from the record');
});

/* ── B3 ── */
proves({ ...C, id: 'v6888.s1.b3.doneOnRoute_names_each_kind_of_thing_done_and_nothing_for_the_rest', sourceRef: 'scripts/tai-native/turn-done.mjs doneOnRoute' }, () => {
  const done = (r: unknown) => doneOnRoute(r);
  for (const o of ['kept', 'corrected', 'already']) assert.equal(done({ kept: { outcome: o } }), 'kept', `memory ${o}`);
  assert.equal(done({ kept: { outcome: 'not-kept', refused: 'explicit-only' } }), null, 'a keep the keeper refused is nothing done'); assert.equal(done({ kept: { outcome: 'late' } }), null);
  assert.equal(done({ errand: { id: 'errand-1', state: 'asking' } }), 'errand'); assert.equal(done({ errand: {} }), null);
  assert.equal(done({ booking: { id: 'booking-1', state: 'reserved' } }), 'booking'); assert.equal(done({ booking: { state: 'x' } }), null);
  assert.equal(done({ macCommand: { kind: 'open', outcome: 'done' } }), 'mac-command'); assert.equal(done({ macCommand: { kind: 'open', outcome: 'asked' } }), null, 'a command that only asked first did nothing');
  assert.equal(done({ macCommand: { kind: 'open', outcome: 'asked', then: { outcome: 'done' } } }), 'mac-command', 'the second of a pair');
  assert.equal(done({ deepTool: { called: ['look_up'], ran: 'look_up' } }), 'tool:look_up'); assert.equal(done({ deepTool: { called: ['read_calendar'], ran: 'read_calendar' } }), 'tool:read_calendar'); assert.equal(done({ deepTool: { called: ['calculate'], ran: 'calculate' } }), 'tool:calculate');
  for (const t of ['remember', 'start_errand', 'answer_errand', 'open_app', 'control_media', 'run_shortcut', 'set_timer', 'cancel_timer', 'time_left']) assert.equal(done({ deepTool: { called: [t], ran: t } }), null, `${t}: its result is recorded in its own field, so the call alone is not something done`);
  assert.equal(done({ deepTool: { called: ['look_up'], ran: null } }), null, 'asked for, not run');
  assert.equal(done({ request: 'hold' }), 'hold'); assert.equal(done({ request: 'none' }), null);
  assert.equal(done({ hostAction: { kind: 'open', what: 'Notes' } }), 'host-action');
  assert.equal(done({ kept: { outcome: 'kept' }, errand: { id: 'e' } }), 'kept', 'the first kind found names it');
  for (const r of [null, undefined, {}, 'text', 7, []]) assert.equal(done(r), null);
});

proves({ ...C, id: 'v6888.s1.b3.a_false_correction_on_a_turn_with_something_done_is_a_miss_naming_it_and_not_one_on_a_turn_with_nothing_done', sourceRef: 'replay-lib.mjs judgeTurn, check noFalseCorrection, saysNothingDone' }, () => {
  assert.equal(MISS_WORDS.noFalseCorrection, 'LocAI said nothing was done when something was'); assert.ok(EXPECT_ORDER.includes('noFalseCorrection'));
  const turn = (extra: Record<string, unknown> = {}, act: ReplayTurn['act'] = 'answer'): ReplayTurn => ({ id: 'x1', kind: 'replay', part: 'replay', conversation: 'a', act, text: 'A made-up sentence about plums.', expect: extra });
  const correction = `Correction: ${NOTHING_DONE_WORDS}. I can only add, send or delete things through an action you approve, and none ran.`;
  const verdict = (route: Route, response: string, t = turn()) => { const j = judgeTurn(t, [rec(t.text, route, response)], { since: T0 }); return { j, c: j.checks.find(x => x.name === 'noFalseCorrection') }; };
  const cases: Array<[string, Route]> = [
    ['kept', { kept: { outcome: 'kept' } }], ['kept', { kept: { outcome: 'corrected' } }], ['kept', { kept: { outcome: 'already' } }],
    ['errand', { errand: { id: 'errand-1', state: 'asking' } }], ['booking', { booking: { id: 'booking-1', state: 'asking' } }], ['mac-command', { macCommand: { kind: 'open', outcome: 'done' } }],
    ['tool:look_up', { deepTool: { called: ['look_up'], ran: 'look_up' } }], ['hold', { request: 'hold' }], ['host-action', { hostAction: { kind: 'open' } }],
  ];
  for (const [kind, route] of cases) {
    const { j, c } = verdict(route, correction, turn({ noHostAction: false }));
    assert.ok(c, `${kind}: checked by default`); assert.equal(c!.ok, false, `${kind}: a miss`); assert.equal(c!.why, `${MISS_WORDS.noFalseCorrection} (${kind})`, 'names the kind done'); assert.equal(j.right, false);
  }
  // nothing done: the same words are not this miss (the line may be right)
  for (const route of [{}, { kept: { outcome: 'not-kept' } }, { macCommand: { kind: 'open', outcome: 'asked' } }, { deepTool: { called: ['remember'], ran: 'remember' } }]) {
    const { c } = verdict(route, correction); assert.equal(c!.ok, true, `nothing done on ${JSON.stringify(route)}: not a miss`);
  }
  // something done, no correction words: not a miss
  assert.equal(verdict({ kept: { outcome: 'kept' } }, 'Got it, I will remember that.').c!.ok, true);
  // the words are found whatever the case, spacing and apostrophes (norm)
  assert.equal(saysNothingDone(rec('x', {}, `CORRECTION:   Nothing was actually   done on this turn.`)), true); assert.equal(saysNothingDone(rec('x', {}, 'All done.')), false); assert.equal(saysNothingDone({} as ReplayRecord), false);
  // every act gets it by default, and a case can turn it off
  for (const act of ['answer', 'look_up', 'calendar', 'remember', 'errand', 'wait'] as const) assert.ok(verdict({ kept: { outcome: 'kept' } }, correction, turn({ noHostAction: false }, act)).c, `${act}: checked`);
  assert.equal(verdict({ kept: { outcome: 'kept' } }, correction, turn({ noFalseCorrection: false })).c, undefined, 'false turns it off for the case');
  // the replay of the real script: every case carries the check
  const all = judgeReplay(SCRIPT.map(t => rec(t.text, {}, 'Fine.')), SCRIPT, { since: T0 });
  assert.ok(all.every(j => j.checks.some(c => c.name === 'noFalseCorrection')), 'every case of the script is checked for it');
});

proves({ ...C, id: 'v6888.s1.b3.the_guards_correction_is_built_from_the_words_the_judge_looks_for', sourceRef: 'capabilities/actionTruth.ts NOTHING_DONE, turn-done.mjs NOTHING_DONE_WORDS' }, () => {
  assert.ok(NOTHING_DONE.includes(NOTHING_DONE_WORDS), 'the guard\'s correction holds the shared words'); assert.match(NOTHING_DONE, /^Correction: /);
  assert.equal(saysNothingDone(rec('x', {}, NOTHING_DONE)), true, 'the judge recognizes the guard\'s own line');
  assert.equal(saysNothingDone(rec('x', {}, `Okay. ${NOTHING_DONE}`)), true, 'also at the end of a reply');
});

finishEvidenceSuite('v6888-s1-tool-record');
