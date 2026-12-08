// v6.8.8.6 session 4, Gate D (evidence) — the page side. One measure of "the reply used this memory" (usedMemories is
// memoryUse.usedItems), a correction goes to the memory his words are about (or to none, and says so), a recall belongs to
// its own turn (closed turns drop late recalls; a reply takes only its own turn's), the observer credits the turn the
// memory was used on with its conversation, and the action records no longer fill the route's memory list. Real modules:
// usage.ts, observer.ts (with spied page->store calls and scripted session events), withMemory.ts with a stub search, the
// action records store. Every time is scripted; nothing reads today's date for a verdict. Made-up data. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import * as declared from '../../scripts/tai-store/memoryUse.mjs';
import { usedItems, correctionTarget, memoryWords, replyUsed } from '../../scripts/tai-store/memoryUse.mjs';
import { usedMemories, correctedMemory, noteRecall, takeRecall, closeRecall, resetRecallsForTests, type RecalledItem } from '../../src/utils/tai/memory/usage';
import { createMemoryObserver, SPOKEN_TURN_SETTLE_MS } from '../../src/utils/tai/memory/observer';
import { withMemory, recordedActionLines, ACTION_RECORD_OPEN_MS, ACTION_RECORD_DAYS } from '../../src/utils/tai/memory/withMemory';
import { beginAction, finishAction, resetActionRecordsForTests, simulateReloadForTests, actionRecords } from '../../src/utils/tai/capabilities/actionRecords';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1, type TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import type { MemoryHit } from '../../src/utils/tai/contracts';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
(globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === SPOKEN_TURN_SETTLE_MS ? 5 : ms, ...a)) as typeof setTimeout;
const settle = () => new Promise<void>(r => realSetTimeout(r, 60));
const HOUR = 3_600_000, DAY = 24 * HOUR;

const MAC = { id: 'n1', text: 'The owner works on a 16 GB Mac.', tier: 'noticed' as const };
const MONITORS = { id: 'n2', text: 'The owner mixes on Genelec monitors.', tier: 'noticed' as const };
const ABLETON = { id: 'k1', text: 'The owner uses Ableton.', tier: 'known' as const };
const TIA_JAZZ = { id: 'k2', text: 'Tia jazz.', tier: 'known' as const };
const SAX = { id: 'k3', text: 'sax gig', tier: 'known' as const };
const PIANO = { id: 'k4', text: 'The owner keeps a Yamaha piano upstairs.', tier: 'known' as const };

/* ── D1: one measure, shared by the page and sleep ── */
proves({ ...C, id: 'v6886.s4d.d1_usedMemories_is_usedItems_on_one_case_set', sourceRef: 'usage.ts usedMemories → memoryUse.mjs usedItems' }, () => {
  const items = [MAC, MONITORS, ABLETON, TIA_JAZZ, SAX, PIANO];
  const cases: Array<[string, string, string[]]> = [
    ['reply names two of the memory words', "You're on the 16 GB Mac, right? Keep the buffer small.", ['n1']],
    ['one of four words is under 40 percent', 'Any piano will do.', []],
    ['two of four words is used', 'The piano upstairs is a good spot.', ['k4']],
    ['one of two words is 50 percent', 'Any Mac will do.', ['n1']],
    ['a one-word memory is used by that word', 'Ableton has a freeze button.', ['k1']],
    ['"tia" is a stop word: saying it uses nothing', 'Tia is here now.', []],
    ['a three-letter word counts (sax, gig)', 'A sax gig tonight sounds fun.', ['k3']],
    ['two memories used at once, in item order', 'On the Genelec monitors and the 16 GB Mac, 256 is fine.', ['n1', 'n2']],
    ['nothing shared', 'A minor key lowers the third.', []],
    ['an empty reply', '', []],
  ];
  for (const [label, reply, want] of cases) {
    assert.deepEqual(usedMemories(reply, items).map(m => m.id), want, `usedMemories: ${label}`);
    assert.deepEqual(usedItems(reply, items).map((m: { id: string }) => m.id), want, `usedItems: ${label}`);
    for (const m of items) assert.equal(replyUsed(reply, m.text), want.includes(m.id), `replyUsed: ${label} / ${m.id}`);
  }
  assert.deepEqual(memoryWords('Tia likes the Genelec monitors'), ['genelec', 'monitor'], 'stop words and plain endings are taken off');
});

/* ── D3: which memory a correction is about ── */
proves({ ...C, id: 'v6886.s4d.d3_correctedMemory_one_two_ambiguous', sourceRef: 'usage.ts correctedMemory → memoryUse.mjs correctionTarget' }, () => {
  assert.equal(correctedMemory("That's wrong.", [MAC])?.id, 'n1', 'one memory used: it is that one, whatever his words');
  assert.equal(correctedMemory("No, it's a 32 GB Mac", [MAC, MONITORS])?.id, 'n1', 'two used, his words are about the Mac');
  assert.equal(correctedMemory('No, they are Adam monitors', [MAC, MONITORS])?.id, 'n2', 'two used, his words are about the monitors');
  assert.equal(correctedMemory("That's wrong.", [MAC, MONITORS]), null, 'two used, his words name neither: none');
  assert.equal(correctedMemory('Forget that', [MAC, MONITORS]), null, '"forget that" with two used is not enough to choose');
  assert.equal(correctedMemory('The Mac and the monitors are both wrong', [MAC, MONITORS]), null, 'a tie between the two: none, never the first');
  assert.equal(correctedMemory('anything', []), null, 'nothing used: nothing to correct');
  assert.equal(correctionTarget('no, the mac is 32 GB', [MAC, MONITORS])?.id, 'n1');
});

/* ── D2: a recall belongs to its own turn ── */
proves({ ...C, id: 'v6886.s4d.d2_recall_is_kept_per_turn_and_a_closed_turn_drops_a_late_one', sourceRef: 'usage.ts noteRecall / takeRecall / closeRecall' }, () => {
  resetRecallsForTests();
  noteRecall('t1', [MAC]); noteRecall('t2', [MONITORS]);
  assert.equal(takeRecall('t3'), null, 'a turn with no recall of its own takes none');
  assert.equal(takeRecall(undefined), null, 'no turn id: none');
  assert.deepEqual(takeRecall('t1')?.items.map(i => i.id), ['n1'], 'its own turn takes its recall');
  assert.equal(takeRecall('t1'), null, 'and only once');
  assert.deepEqual(takeRecall('t2')?.items.map(i => i.id), ['n2'], 'the other turn\'s recall was never touched');
  // a recall that arrives after its turn was closed is discarded
  closeRecall('late'); noteRecall('late', [MAC]);
  assert.equal(takeRecall('late'), null, 'a recall noted for a closed turn is dropped');
  // taking a turn's recall closes it, so a second, later recall for it is dropped too
  noteRecall('t4', [MAC]); takeRecall('t4'); noteRecall('t4', [MONITORS]);
  assert.equal(takeRecall('t4'), null, 'a turn that was answered cannot be given a recall afterwards');
  noteRecall('empty', []); assert.equal(takeRecall('empty'), null, 'an empty recall is not kept');
  resetRecallsForTests();
});

/* ── D2 + D3: the observer ── */
type Call = [string, ...unknown[]];
function observerRig(sessionId: string, startedAt: number) {
  const calls: Call[] = [];
  const obs = createMemoryObserver({ learn: (async (id: string, text: string) => { calls.push(['learn', id, text]); return null; }) as never,
    used: (async (ids: string[], o: unknown) => { calls.push(['used', ids, o]); return []; }) as never,
    correct: (async (...a: unknown[]) => { calls.push(['correct', ...a]); return { corrected: true }; }) as never,
    ended: (async () => ({ queued: 0 })) as never, active: (async () => ({})) as never, handover: async () => null });
  let s: TaiSessionV1 = newTaiSession({ sessionId, mode: 'qwen-apple', at: startedAt });
  const send = (e: Record<string, unknown>) => { const ev = { epoch: s.epoch, at: startedAt + 1, ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); obs.observe(ev, s); };
  const reply = (id: string, text: string) => { send({ type: 'response.started', responseId: id, source: 'qwen-apple' }); send({ type: 'response.generated', responseId: id, text, cumulative: true }); send({ type: 'response.completed', responseId: id, audible: false }); };
  send({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' }); send({ type: 'session.connected' });
  return { calls, send, reply, started: () => s.startedAt, of: (k: string) => calls.filter(c => c[0] === k) };
}

await provesAsync({ ...C, id: 'v6886.s4d.d2_the_observer_credits_the_turn_the_memory_was_used_on_with_its_conversation', sourceRef: 'observer.ts response.completed → pending.turnId; user turn → used(turnRef = pending.turnId, sessionId)' }, async () => {
  resetRecallsForTests();
  const r = observerRig('tai-d-1', 1000);
  r.send({ type: 'user.typed', turnId: 'u1', text: 'How big should my buffer be?' }); await settle();
  noteRecall('u1', [MAC]);
  r.reply('r1', 'On your 16 GB Mac, 256 is fine.'); await settle();
  r.send({ type: 'user.typed', turnId: 'u2', text: 'And for mixing?' }); await settle();
  assert.deepEqual(r.of('used'), [['used', ['n1'], { reinforce: true, turnRef: 'u1', sessionStartedAt: r.started(), sessionId: 'tai-d-1' }]],
    'reinforced once, credited to u1 (the turn the memory was used on), not u2 (the turn he said yes on), with its conversation');
  assert.equal(r.of('correct').length, 0);
  // his next turn does not credit it again
  r.send({ type: 'user.typed', turnId: 'u3', text: 'Thanks.' }); await settle();
  assert.equal(r.of('used').length, 1, 'a use is credited once');
  resetRecallsForTests();
});

await provesAsync({ ...C, id: 'v6886.s4d.d2_a_reply_never_judges_against_another_turns_recall', sourceRef: 'observer.ts response.completed → takeRecall(the user turn before the reply)' }, async () => {
  resetRecallsForTests();
  const r = observerRig('tai-d-2', 2000);
  noteRecall('stale-turn', [MAC]);   // a recall for some other turn (one whose reply never took it)
  r.send({ type: 'user.typed', turnId: 'u1', text: 'Tell me a short story.' }); await settle();
  r.reply('r1', 'On your 16 GB Mac, a short story about the Mac fits in memory.'); await settle();   // the reply even talks about the memory
  r.send({ type: 'user.typed', turnId: 'u2', text: "That's wrong." }); await settle();
  assert.equal(r.of('used').length, 0, 'u1 had no recall of its own: nothing is reinforced from stale-turn\'s');
  assert.equal(r.of('correct').length, 0, 'and nothing is corrected from it');
  assert.deepEqual(takeRecall('stale-turn')?.items.map(i => i.id), ['n1'], 'the other turn\'s recall is still there, untouched');
  resetRecallsForTests();
});

await provesAsync({ ...C, id: 'v6886.s4d.d3_a_correction_goes_to_the_memory_his_words_are_about', sourceRef: 'observer.ts correction → correctedMemory → correct(id, …, turnRef, startedAt, {sessionId, heardOn})' }, async () => {
  resetRecallsForTests();
  const r = observerRig('tai-d-3', 3000);
  r.send({ type: 'user.typed', turnId: 'u1', text: 'How big a buffer on my setup?' }); await settle();
  noteRecall('u1', [MAC, MONITORS]);
  r.reply('r1', 'On the Genelec monitors and the 16 GB Mac, 256 is fine.'); await settle();
  r.send({ type: 'user.typed', turnId: 'u2', text: "No, it's a 32 GB Mac" }); await settle();
  assert.deepEqual(r.of('correct'), [['correct', 'n1', "it's a 32 GB Mac", 'u1', r.started(), { sessionId: 'tai-d-3', heardOn: 'u2' }]],
    'the Mac memory (not the first one by order, not both) is corrected, on the turn it was used, heard on u2');
  assert.equal(r.of('used').length, 0, 'a correction is not also a reinforcement');
  assert.ok(!r.calls.some(c => c[0] === 'learn' && c[1] === 'u2'), 'and is not also learned');
  resetRecallsForTests();
});

await provesAsync({ ...C, id: 'v6886.s4d.d3_an_ambiguous_correction_changes_nothing_and_says_so', sourceRef: 'observer.ts correction with no target → correct(null, null, turn, startedAt, {unclear: ids})' }, async () => {
  resetRecallsForTests();
  const r = observerRig('tai-d-4', 4000);
  r.send({ type: 'user.typed', turnId: 'u1', text: 'How big a buffer on my setup?' }); await settle();
  noteRecall('u1', [MAC, MONITORS]);
  r.reply('r1', 'On the Genelec monitors and the 16 GB Mac, 256 is fine.'); await settle();
  r.send({ type: 'user.typed', turnId: 'u2', text: "That's wrong." }); await settle();
  assert.deepEqual(r.of('correct'), [['correct', null, null, 'u1', r.started(), { sessionId: 'tai-d-4', heardOn: 'u2', unclear: ['n1', 'n2'] }]],
    'no memory id; the candidates are named; nothing is deleted');
  assert.equal(r.of('used').length, 0);
  resetRecallsForTests();
});

/* ── D2 via withMemory: a recall that gave up is dropped; a timely one is kept under its turn ── */
const hit = (m: RecalledItem): MemoryHit => ({ memory: { id: m.id, text: m.text, kind: 'fact', source: 'tai-noticed', createdAt: 1, updatedAt: 1, sourceRefs: [], tier: m.tier }, score: 0.5, basis: 'keyword' });
const innerResponder = { source: 'qwen-local' as const, label: 'x', model: { requested: 'q', resolved: 'q' }, async respond(_t: string, c: { onRoute?: (r: TaiTurnRoute) => void }) { c.onRoute?.({ answeredBy: 'qwen' } as TaiTurnRoute); return 'ok'; } };
const BUFFER_Q = 'How big should the buffer be on my Mac?';

await provesAsync({ ...C, id: 'v6886.s4d.d2_a_recall_that_gave_up_is_dropped_when_it_lands_late', sourceRef: 'withMemory.ts respond: gave up → closeRecall(turn); usage.noteRecall ignores a closed turn' }, async () => {
  resetRecallsForTests();
  const slow = withMemory(innerResponder as never, { waitMs: 30, search: (() => new Promise(res => realSetTimeout(() => res({ basis: 'keyword', model: null, hits: [hit(MAC)] }), 120))) as never });
  await slow.respond(BUFFER_Q, { turnIndex: 1, currentTurnId: 'g1', onRoute: () => undefined } as never);
  await new Promise(res => realSetTimeout(res, 200));   // the late recall finishes
  assert.equal(takeRecall('g1'), null, 'the late recall was discarded: the turn was answered without it');
  const quick = withMemory(innerResponder as never, { search: (async () => ({ basis: 'keyword', model: null, hits: [hit(MAC)] })) as never });
  await quick.respond(BUFFER_Q, { turnIndex: 2, currentTurnId: 'g2', onRoute: () => undefined } as never);
  assert.equal(takeRecall('g3'), null, 'another turn takes nothing of g2\'s');
  assert.deepEqual(takeRecall('g2')?.items.map(i => i.id), ['n1'], 'a timely recall is kept under its own turn');
  resetRecallsForTests();
});

/* ── D7: the action records ── */
const NOW = Date.parse('2026-11-22T12:00:00Z');
const begin = (actionId: string, title: string, params: string, attemptedAt: number) =>
  beginAction({ actionId, activityId: `act-${actionId}`, capabilityId: 'x.y', title, paramsDigest: 'p-0', params, approval: null, attemptedAt, turnId: null });

resetActionRecordsForTests();
await provesAsync({ ...C, id: 'v6886.s4d.d7_an_open_record_rides_along_for_a_day_then_only_when_named', sourceRef: 'withMemory.recordedActionLines (ACTION_RECORD_OPEN_MS)' }, async () => {
  assert.equal(ACTION_RECORD_OPEN_MS, 24 * HOUR); assert.ok(ACTION_RECORD_DAYS * DAY > ACTION_RECORD_OPEN_MS);
  begin('fresh', 'Save to Apple Notes', 'title: Harbor notes', NOW - 2 * HOUR);
  begin('edge', 'Add reminder', 'title: Recycling bins', NOW - ACTION_RECORD_OPEN_MS);
  begin('old', 'Send message', 'title: Tuesday rehearsal', NOW - 3 * DAY);
  simulateReloadForTests();   // none has an outcome: all three read as uncertain
  const unrelated = recordedActionLines('Tell me a short story.', NOW, actionRecords());
  const titles = unrelated.map(l => /Action record: ([^(]+) \(/.exec(l.line)?.[1]?.trim());
  assert.deepEqual(titles.sort(), ['Add reminder', 'Save to Apple Notes'], 'two hours old and exactly 24 hours old ride along; three days old does not');
  const named = recordedActionLines('Did the Tuesday rehearsal message go out?', NOW, actionRecords());
  assert.ok(named.some(l => /Send message/.test(l.line)), 'the three-day-old open record comes when the ask names it');
  assert.equal(named.length, 3, 'with the two that still ride along');
  assert.equal(recordedActionLines('Tell me a short story.', NOW + 1, actionRecords()).filter(l => /Add reminder/.test(l.line)).length, 0, 'one millisecond past a day it no longer rides along');
  // a record that finished is unchanged: only when named, however fresh
  begin('done', 'Add to calendar', 'title: Dentist', NOW - HOUR); finishAction('done', 'completed', null);
  assert.ok(!recordedActionLines('Tell me a short story.', NOW, actionRecords()).some(l => /calendar/i.test(l.line)));
  assert.ok(recordedActionLines('When is the dentist on the calendar?', NOW, actionRecords()).some(l => /calendar/i.test(l.line)));
});

resetActionRecordsForTests();
await provesAsync({ ...C, id: 'v6886.s4d.d7_route_memory_lists_memories_and_counts_action_records_apart', sourceRef: 'withMemory.ts respond → route.memory {recalled, actionRecords, ids, scores}' }, async () => {
  resetRecallsForTests();
  const t = Date.now();   // the pack reads the clock; the record is two hours before it (relative, not a calendar date)
  begin('story-notes', 'Save to Apple Notes', 'title: Harbor notes', t - 2 * HOUR);
  simulateReloadForTests();
  const routes: TaiTurnRoute[] = [];
  const withHit = withMemory(innerResponder as never, { search: (async () => ({ basis: 'keyword', model: null, hits: [hit(MAC)] })) as never });
  await withHit.respond(BUFFER_Q, { turnIndex: 1, currentTurnId: 'd7a', onRoute: (r: TaiTurnRoute) => routes.push(r) } as never);
  const m = routes[0]!.memory!;
  assert.deepEqual(m.ids, ['n1'], 'only the memory is listed, with its score');
  assert.equal(m.scores?.length, 1);
  assert.equal(m.recalled, 1, 'recalled counts memories only');
  assert.equal((m as { actionRecords?: number }).actionRecords, 1, 'the action record is counted apart');
  assert.ok(!m.ids.some(id => id.startsWith('action:')), 'no "action:" id in the route\'s memory list');
  // records only: no memory found, the record still rides along, and recalled is 0 (it was "1 item, score 0" before)
  routes.length = 0;
  const none = withMemory(innerResponder as never, { search: (async () => ({ basis: 'keyword', model: null, hits: [] })) as never });
  await none.respond('Tell me a short story about the sea.', { turnIndex: 2, currentTurnId: 'd7b', onRoute: (r: TaiTurnRoute) => routes.push(r) } as never);
  const only = routes[0]!.memory!;
  assert.deepEqual([only.recalled, (only as { actionRecords?: number }).actionRecords, only.ids.length], [0, 1, 0], 'records only: recalled 0, one record, nothing listed');
  // no record: the field is absent
  resetActionRecordsForTests(); routes.length = 0;
  await withHit.respond(BUFFER_Q, { turnIndex: 3, currentTurnId: 'd7c', onRoute: (r: TaiTurnRoute) => routes.push(r) } as never);
  assert.equal('actionRecords' in routes[0]!.memory!, false, 'no records, no field');
  resetRecallsForTests();
});

/* v6.8.8.6 session 4 (CI run 47609892175): the page reads this module through its type declaration. The declaration must
   name every export of the module, so the types never drift from the code (and the quick lane sees the declaration read). */
proves({ claim: undefined as never, evidence: 'source-static', id: 'v6886.s4.d.memory_use_declaration_names_every_export', sourceRef: 'scripts/tai-store/memoryUse.d.mts against memoryUse.mjs' }, () => {
  const d = readFileSync('scripts/tai-store/memoryUse.d.mts', 'utf8');
  const named = new Set([...d.matchAll(/export (?:declare )?(?:function|const|interface|type) (\w+)/g)].map(m => m[1]));
  const missing = Object.keys(declared).filter(k => !named.has(k));
  assert.deepEqual(missing, [], 'scripts/tai-store/memoryUse.d.mts declares every export of scripts/tai-store/memoryUse.mjs');
});

finishEvidenceSuite('v6.8.8.6 session 4 Gate D — one measure of use, a correction goes to the memory it is about, a recall belongs to its turn, the action records stay out of the memory list');
