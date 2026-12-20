// v6.8.8.9 session 5, Gate H (page side): a typing refusal says WHY in the turn's route and in Activity. The rig is v6888-s10z-gate-f-hands.ts's:
// the real appHands.ts and mac/commands.ts over the REAL launcher (createTaiServices over a local http server: the real /tai/native/invoke
// route, the consent ledger and the Activity store) with the stand-in Senses `handsExecutor` (scripts/tai-native/fixture-senses.mjs, which reads
// hands-acts.mjs, the file the page reads: house rule 22). Made-up text, no clock read. No Mac, no model, no network beyond loopback. $0.
// Proves:
//   H1 behave no-insertion: the turn's route.macCommand.hands carries ready no-place, places 0 and the walk's counts; her line says there was
//      nowhere to type; Activity's record has evidence.ready; nothing was inserted and the text never reaches the record.
//   H2 behave walk-out-of-time: her line is the ran-out-of-time line, cutShort and byTime true.
//   H3 two places: ready places-many with the count.
//   H4 a typing that works carries no `ready` anywhere.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { runMacCommands, resetMacCommandsForTests } from '../../src/utils/tai/mac/commands';
import { typeInApp, typingReadyOf, setTypingChoice, resetAppHandsForTests } from '../../src/utils/tai/hands/appHands';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests, activityList, type ActivityEntry } from '../../src/utils/tai/activity/client';
import { setTimersTransportForTests, resetTimersForTests } from '../../src/utils/tai/standing/timers';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { HANDS_READY_CODES } from '../../scripts/tai-native/hands-acts.mjs';
import { readFileSync } from 'node:fs';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const TYPED = 'zebra lantern: made-up milk and eggs.';   // never in an Activity record

interface Native { key: string; args: Record<string, any> }
async function withLauncher<T>(behave: string[], body: (L: { keys: () => string[] }) => Promise<T>): Promise<T> {
  const env: Record<string, string> = { LOCAI_TAI_NATIVE_FIXTURE: '1', ...(behave.length ? { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave.join(',') } : {}) };
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  server.keepAliveTimeout = 0; await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port, native: Native[] = [];
  const direct = (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${path}`, init);
  setNativeTransportForTests((async (input: string, init?: RequestInit) => {
    const path = String(input).replace(/^\/launcher/, '');
    if (path === '/tai/native/invoke' && init?.body) { const b = JSON.parse(String(init.body)) as { module: string; op: string; args?: Record<string, any> }; native.push({ key: `${b.module}.${b.op}`, args: b.args ?? {} }); }
    return direct(path, init);
  }) as typeof fetch);
  setActivityTransportForTests(((input: string, init?: RequestInit) => direct(String(input).replace(/^\/launcher/, ''), init)) as typeof fetch);
  setTimersTransportForTests((async () => new Response('{}', { status: 404 })) as typeof fetch);
  try { return await body({ keys: () => native.map(n => n.key) }); }
  finally { setNativeTransportForTests(null); setActivityTransportForTests(null); setTimersTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
}
async function typeRecords(n: number): Promise<ActivityEntry[]> {
  for (let i = 0; i < 400; i++) {
    const es = (await activityList({ limit: 200 })).filter(e => e.capabilityId === 'hands.app.type');
    if (es.length >= n) return es;
    await new Promise(r => setTimeout(r, 10));
  }
  return (await activityList({ limit: 200 })).filter(e => e.capabilityId === 'hands.app.type');
}
const reset = () => { resetAppHandsForTests(); resetMacCommandsForTests(); resetTimersForTests(); resetWorkForTests(); };
/** A turn context that keeps the route the turn published. */
const mctx = () => { const routes: Array<Record<string, any>> = []; return { routes, c: { turnIndex: 1, currentTurnId: 'h5-1', sessionId: 's-h5', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext }; };
const CHAIN: MacCommand[] = [{ kind: 'type_text', app: 'Notes', text: TYPED }];

await withLauncher(['no-insertion'], async L => {
  await provesAsync({ ...C, id: 'v6889.s5.h1.no_insertion_route_carries_ready_no_place_with_counts_and_her_line_says_nowhere_to_type_and_activity_has_ready', sourceRef: 'appHands.ts typeInApp (typingReadyOf); mac/commands.ts say (macCommand.hands); stand-in behave no-insertion' }, async () => {
    reset(); setTypingChoice('free');
    const m = mctx();
    const line = await runMacCommands(CHAIN, m.c, 'conductor', {});
    assert.match(line, /There was nowhere to type in Notes that she can use/, line);
    const route = m.routes.at(-1)!; const hands = route.macCommand.hands;
    assert.ok(hands, 'the route carries hands');
    assert.equal(hands.ready, 'no-place'); assert.equal(hands.places, 0);
    for (const k of ['visited', 'walkMs']) assert.equal(typeof hands[k], 'number', k);
    assert.equal(hands.cutShort, false); assert.equal(hands.byTime, false);
    assert.equal(route.macCommand.outcome, 'not-done');
    assert.deepEqual(route.macCommand.steps[0].hands, hands, 'and so does the step');
    assert.ok(!L.keys().includes('handsExecutor.insert'), 'nothing was inserted');
    const rec = (await typeRecords(1)).find(e => e.status === 'refused')!;
    assert.ok(rec, 'Activity has the refused typing');
    assert.equal((rec.evidence as Record<string, any>).ready.ready, 'no-place'); assert.equal((rec.evidence as Record<string, any>).ready.places, 0);
    assert.ok(!JSON.stringify(rec).includes('zebra'), 'the typed text never reaches the record');
  });
});
await withLauncher(['walk-out-of-time'], async L => {
  await provesAsync({ ...C, id: 'v6889.s5.h2.walk_out_of_time_says_i_ran_out_of_time_and_the_route_says_cut_short_by_time', sourceRef: 'appHands.ts typeInApp; stand-in behave walk-out-of-time' }, async () => {
    reset(); setTypingChoice('free');
    const m = mctx();
    const line = await runMacCommands(CHAIN, m.c, 'conductor', {});
    assert.match(line, /I ran out of time looking for where to type in Notes\./, line);
    const hands = m.routes.at(-1)!.macCommand.hands;
    assert.equal(hands.ready, 'walk-out-of-time'); assert.equal(hands.cutShort, true); assert.equal(hands.byTime, true);
    assert.ok(!L.keys().includes('handsExecutor.insert'));
    const rec = (await typeRecords(1)).find(e => e.status === 'refused')!;
    assert.equal((rec.evidence as Record<string, any>).ready.byTime, true);
  });
});
await withLauncher(['two-places'], async () => {
  await provesAsync({ ...C, id: 'v6889.s5.h3.two_places_carry_ready_places_many_with_the_count', sourceRef: 'appHands.ts typeInApp; stand-in behave two-places' }, async () => {
    reset(); setTypingChoice('free');
    const r = await typeInApp('Notes', TYPED, { turnId: 'h', sessionId: 's' }, { pauseMs: 0 });
    assert.equal(r.outcome, 'refused'); assert.equal(r.ready?.ready, 'places-many'); assert.equal(r.ready?.places, 2);
  });
});
await withLauncher([], async () => {
  await provesAsync({ ...C, id: 'v6889.s5.h4.a_typing_that_works_carries_no_ready_on_the_route_or_in_activity', sourceRef: 'appHands.ts typeInApp; mac/commands.ts say' }, async () => {
    reset(); setTypingChoice('free');
    const m = mctx();
    await runMacCommands([{ kind: 'type_text', app: 'TextEdit', text: TYPED }], m.c, 'conductor', {});
    assert.equal(m.routes.at(-1)!.macCommand.outcome, 'done'); assert.equal('hands' in m.routes.at(-1)!.macCommand, false);
    const rec = (await typeRecords(1)).find(e => e.status === 'ran')!;
    assert.equal('ready' in (rec.evidence as Record<string, unknown>), false);
  });
});
proves({ ...C, id: 'v6889.s5.h5.typingreadyof_keeps_codes_and_counts_only_and_drops_anything_else', sourceRef: 'appHands.ts typingReadyOf' }, () => {
  assert.equal(typingReadyOf(null), null); assert.equal(typingReadyOf({ failure: 'SENSITIVE_FIELD' }), null);
  assert.equal(typingReadyOf({ failure: 'NOT_READY_FOR_TEXT', ready: 'made-up-code' }), null, 'a code outside HANDS_READY_CODES is dropped');
  for (const ready of HANDS_READY_CODES) assert.equal(typingReadyOf({ failure: 'NOT_READY_FOR_TEXT', ready })?.ready, ready);
  const r = typingReadyOf({ failure: 'NOT_READY_FOR_TEXT', ready: 'no-place', role: 'AX Outline/<script>', places: 3.4, visited: -5, walkMs: 'x', cutShort: 'yes', byTime: true, text: 'secret' })!;
  assert.deepEqual(r, { ready: 'no-place', role: 'AXOutlinescript', places: 3, visited: 0, walkMs: 0, cutShort: false, byTime: true });
  assert.ok(!('text' in r));
});
provesStatic({ ...C, id: 'v6889.s5.h6.source.a_typing_refusal_is_diagnosed_with_the_walk_and_the_late_read_back_reports_its_tries', sourceRef: 'SOURCE ONLY, not a run: HandsExecutor.swift acquire/insert; HandsFront.swift handsTypingPlaces, handsInsert, handsReadBackLate; HandsRules.swift' }, () => {
  const read = (f: string) => readFileSync(`scripts/tai-native/Senses/${f}`, 'utf8');
  const front = read('HandsFront.swift'), executor = read('HandsExecutor.swift'), rules = read('HandsRules.swift');
  assert.match(front, /func handsTypingPlaces\(_ target: HandsAppTarget, _ window: AXUIElement\) -> HandsPlacesWalk/, 'SOURCE ONLY: the walk answers its places and its counts');
  assert.match(front, /struct HandsPlacesWalk \{[^}]*places[^}]*visited[^}]*ms[^}]*cutShort[^}]*byTime/, 'SOURCE ONLY: the walk\'s counts');
  assert.match(front, /func handsInsert\([^)]*\) -> \(code: AXError, readBack: Bool, before: String, at: Int\)/, 'SOURCE ONLY: the insert hands back what it read before and where it went in (v6.8.8.9 s6 H4, rule 19)');
  assert.match(front, /func handsReadBackLate\(/, 'SOURCE ONLY: a late read-back exists');
  assert.match(executor, /"readBackTries":/, 'SOURCE ONLY: the insert reports how many reads its read-back took');
  assert.match(rules, /case notReadyForText = "NOT_READY_FOR_TEXT"|notReadyForText = "NOT_READY_FOR_TEXT"/, 'SOURCE ONLY: the failure code');
  assert.ok((executor.match(/HandsError\.diagnosed\(\.notReadyForText/g) ?? []).length >= 3, 'SOURCE ONLY: the typing refusals at acquire all carry the code and the walk\'s numbers');
  for (const k of ['ready', 'role', 'places', 'visited', 'walkMs', 'cutShort', 'byTime', 'waitedMs']) assert.ok(executor.includes(`"${k}"`), `SOURCE ONLY: the numbers carry ${k}`);
});
finishEvidenceSuite('v6889-s5-gate-h');
