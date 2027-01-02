// v6.8.8.8 session 7B, Gate L (tests/ side), rewritten in session 8 (R5, rule 19): simple is live for six kinds behind his pills. Real
// router/commandRead.ts (LIVE_COMMAND_READ, LIVE_COMMAND_KINDS, commandKindsNow, setCommandKind, subscribeCommandKinds, commandReadNow, readCommand),
// router/router.ts (readCommandsFirst with its default kinds and its default read), the real createHybridBrain under deep brain first with a
// stub deep seat and a stub Mac command runner, and components/MacCommandPills.tsx (macCommandsLine). Stubbed: only the read's own answers
// (a scripted `ask` and `askTools`), the hybrid's seats and the runner. Made-up sentences, apps, albums; no clock of today; no model; $0.
// Proves: L1 simple is the one live form and the six kinds Ty named are the live kinds (media and shortcut are not); commandReadNow
// follows his pills (the live kinds by default, none on reads null) and a pill is kept on this Mac and tells its listeners; with no kind
// on readCommandsFirst returns null and the deep brain answers; with the live pills on a timer, an app, a play, a page or search, an event
// and a reminder are run with no deep brain asked, while a media command and a shortcut command are held back (heldBack) and the turn goes
// on to the deep brain; macCommandsLine counts the kinds on this Mac. (The pills themselves are mounted in tests/mounted-ui/v6888-s8-pills-teach.tsx.)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { LIVE_COMMAND_KINDS, LIVE_COMMAND_READ, COMMAND_READ_CANDIDATES, READ_KINDS, ALL_READ_KINDS, commandKindsNow, commandReadNow, setCommandKind, subscribeCommandKinds, commandKindsRevision, resetCommandKindsForTests, type CommandAsk, type CommandAskTools, type ReadKind } from '../../src/utils/tai/router/commandRead';
import { setLibraryReady } from '../../src/utils/tai/router/commandRead';
import { musicLibraryReady } from '../../src/utils/tai/mac/musicLibrary';
import { readCommandsFirst, createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { macCommandsLine } from '../../src/components/MacCommandPills';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ALONE_COMMAND_KINDS } from '../../src/utils/tai/router/commandRead';
// v6.9.1 s1 (rule 19): no kind is read on this Mac by default now (LIVE_COMMAND_KINDS is []); the read is kept, so it is proven with the
// kinds lit, as when he puts them on this Mac (ALONE_COMMAND_KINDS is the same seven, in the same order, that were live before).

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Call = { name: string; arguments: Record<string, unknown> };
const KEY = 'locai.tai.commandReadKinds.v2';   // v6.9.1 s1 (rule 19): a new key, so each Mac starts from the new default once
const NAMES = ['Yurt Lights On', 'Morning Mode'], BROWSERS = ['Safari', 'Google Chrome'];
const clock = () => { let t = 1000; return () => (t += 7); };
// s9 (Y3, rule 19): a play is read on this Mac only with his Music library read (readKindsNow) and its name in it (libraryHas), so here
// the library is read and holds every name; restored below (the router registers musicLibraryReady).
setLibraryReady(() => true);
// his pills' state before anything in this file touches it: the live kinds (none since v6.9.1 s1), and nothing kept
const startedOn = [...commandKindsNow()], startedKept = localStorage.getItem(KEY);

/** What each sentence is and the call a reader would make for it (every word the call holds is in the sentence). */
const CASES: Array<{ id: string; kind: ReadKind; said: string; call: Call; live: boolean; command: MacCommand['kind'] }> = [
  { id: 'a timer', kind: 'timer', said: 'A made-up request for a timer of five minutes.', call: { name: 'timer', arguments: { action: 'set', amount: '5', unit: 'minutes' } }, live: true, command: 'set_timer' },
  { id: 'a page', kind: 'browser', said: 'A made-up request to open example.org.', call: { name: 'open', arguments: { which: 'page', target: 'example.org', browser: 'default' } }, live: true, command: 'browser' },
  { id: 'an event', kind: 'calendar_event', said: 'Add Dentist on next Friday at 3 PM', call: { name: 'add', arguments: { what: 'event' } }, live: true, command: 'add_event' },
  { id: 'a reminder', kind: 'reminder', said: 'Remind me to call the venue tomorrow at 3 PM', call: { name: 'add', arguments: { what: 'reminder' } }, live: true, command: 'add_reminder' },
  { id: 'an app', kind: 'open_app', said: 'A made-up request to open Notes.', call: { name: 'open', arguments: { which: 'app', target: 'Notes', browser: 'default' } }, live: true, command: 'open_app' },
  { id: 'a play', kind: 'play', said: 'A made-up request to play the album Paper Lanterns.', call: { name: 'play', arguments: { what: 'Paper Lanterns', what_is: 'album', app: 'music' } }, live: true, command: 'play' },
  { id: 'a media control', kind: 'media', said: 'A made-up request to pause the music.', call: { name: 'media', arguments: { action: 'pause', app: 'music' } }, live: true, command: 'media' },   // v6.8.8.9 s6 R8: media went live
  { id: 'a shortcut', kind: 'shortcut', said: 'A made-up request to run Morning Mode.', call: { name: 'shortcut', arguments: { shortcut: 'Morning Mode' } }, live: false, command: 'shortcut' },
];
const deps = (call: Call | null, o: Record<string, unknown> = {}) => ({ ask: () => (async () => ({ values: { act: call != null }, ms: 1 })) as CommandAsk, askTools: () => (async () => ({ calls: call ? [call] : [], ms: 1, order: 'model' as const })) as CommandAskTools,
  shortcutNames: () => NAMES, browserNames: () => BROWSERS, appFound: () => true, timersRunning: () => 1, libraryHas: () => true, shortcutWords: () => ({}), prewarm: () => undefined, now: clock(), ...o });

proves({ ...C, id: 'v6888.s7b.l1.simple_is_the_one_live_form_and_the_six_kinds_are_the_live_kinds', sourceRef: 'router/commandRead.ts COMMAND_READ_CANDIDATES, LIVE_COMMAND_READ, LIVE_COMMAND_KINDS, commandKindsNow' }, () => {
  assert.deepEqual([...COMMAND_READ_CANDIDATES], ['simple']); assert.equal(LIVE_COMMAND_READ, 'simple');
  assert.deepEqual([...LIVE_COMMAND_KINDS], [], 'v6.9.1 s1: no kind is live by default'); assert.deepEqual([...startedOn], [...LIVE_COMMAND_KINDS]);
  assert.deepEqual([...ALONE_COMMAND_KINDS], ['timer', 'browser', 'calendar_event', 'reminder', 'open_app', 'play', 'media'], 'the six, in the order Ty named them, then media (v6.8.8.9 s6 R8)'); resetCommandKindsForTests(ALONE_COMMAND_KINDS); assert.deepEqual([...commandKindsNow()], [...ALONE_COMMAND_KINDS]);
  assert.ok(Object.isFrozen(LIVE_COMMAND_KINDS), 'data in the code, never changed at run time'); assert.ok(LIVE_COMMAND_KINDS.every(k => (READ_KINDS as readonly string[]).includes(k)));
  assert.deepEqual(READ_KINDS.filter(k => !ALONE_COMMAND_KINDS.includes(k)), ['shortcut'], 'the one that goes to the deep brain (media went live in v6.8.8.9 s6 R8)');
  for (const c of CASES) assert.equal(ALONE_COMMAND_KINDS.includes(c.kind), c.live, `${c.id}: live ${c.live}`);
});

proves({ ...C, id: 'v6888.s7b.l1.commandReadNow_follows_his_pills_the_live_kinds_by_default_none_on_reads_null_and_a_pill_is_kept_on_this_mac', sourceRef: 'router/commandRead.ts commandReadNow, commandKindsNow, setCommandKind, subscribeCommandKinds, commandKindsRevision, resetCommandKindsForTests (s8 R5)' }, () => {
  assert.deepEqual(startedOn, [...LIVE_COMMAND_KINDS], 'the live kinds (none) by default'); assert.equal(startedKept, null, 'with nothing kept');
  const seen: number[] = []; const off = subscribeCommandKinds(() => seen.push(commandKindsRevision()));
  try {
    resetCommandKindsForTests(ALONE_COMMAND_KINDS); assert.equal(commandReadNow(), 'simple');
    for (const k of ALONE_COMMAND_KINDS) setCommandKind(k, false);
    assert.deepEqual([...commandKindsNow()], []); assert.equal(commandReadNow(), null, 'every pill on the deep brain: not read at all'); assert.deepEqual(JSON.parse(localStorage.getItem(KEY)!), [], 'kept on this Mac');
    setCommandKind('timer', true); assert.equal(commandReadNow(), 'simple', 'one kind on is enough to read'); assert.deepEqual([...commandKindsNow()], ['timer']);
    assert.equal(seen.length, ALONE_COMMAND_KINDS.length + 1, 'each change tells its listeners once'); assert.ok(seen.every((v, i) => i === 0 || v > seen[i - 1]!), 'each with a new revision');
    const n = seen.length; off(); setCommandKind('timer', false); assert.equal(seen.length, n, 'a listener that left is not told');
    // a replay holding its arrangement does not change whether the read is on: the pills are the read's own
    resetCommandKindsForTests(ALONE_COMMAND_KINDS); setArrangementForRun({ arrangement: 'deep-first', deepTools: true }); assert.equal(commandReadNow(), 'simple'); setArrangementForRun(null);
    assert.deepEqual([...ALL_READ_KINDS].sort(), [...READ_KINDS].sort(), 'a pill for every kind');
  } finally { off(); setArrangementForRun(null); resetCommandKindsForTests(ALONE_COMMAND_KINDS); }
});

await provesAsync({ ...C, id: 'v6888.s7b.l1.with_the_live_pills_on_each_of_the_six_kinds_is_run_and_a_media_or_shortcut_command_is_held_back', sourceRef: 'router/router.ts readCommandsFirst (default kinds → commandKindsNow, withinKinds, heldBack); router/commandRead.ts readCommand (simple)' }, async () => {
  resetCommandKindsForTests(ALONE_COMMAND_KINDS);
  for (const c of CASES) {
    const r = await readCommandsFirst(c.said, undefined, deps(c.call));   // no `commandRead` and no `kinds` given: the app's own switch and the six live kinds
    assert.ok(r, `${c.id}: read`); assert.equal(r!.way, 'simple', `${c.id}: the live form`); assert.deepEqual(r!.named, [c.kind], `${c.id}: what it named (its read kind)`);
    if (c.live) { assert.deepEqual([r!.commands.map(x => x.kind), r!.heldBack], [[c.command], false], `${c.id}: run`); assert.equal(r!.tried, null); }
    else { assert.deepEqual([r!.commands, r!.heldBack, r!.tried], [[], true, null], `${c.id}: read on this Mac but held back, and nothing said it failed`); }
  }
  // the pair: one live and one held back is held back whole
  const pair = await readCommandsFirst('A made-up request to open Notes and run Morning Mode.', undefined, { ...deps(null), askTools: () => (async () => ({ calls: [CASES[4]!.call, CASES[7]!.call], ms: 1, order: 'model' as const })) as CommandAskTools, ask: () => (async () => ({ values: { act: true }, ms: 1 })) as CommandAsk });
  assert.deepEqual([pair!.commands, pair!.heldBack], [[], true], 'a pair with one held-back kind is held back whole');
  // the typed router's own decision takes the same kinds
  const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
  const route = (call: Call, said: string) => createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, command: { ...deps(call), commandRead: undefined }, rules: async () => ({ rules: [] }) as never, record: () => {} })(said, { turnIndex: 1, currentTurnId: 'l1' } as never, { appleReady: true } as never);
  assert.deepEqual((await route(CASES[4]!.call, CASES[4]!.said)).command, { kind: 'open_app', name: 'Notes' }, 'typed decision: an app is run'); assert.equal((await route(CASES[7]!.call, CASES[7]!.said)).command, undefined, 'typed decision: a shortcut is not'); assert.deepEqual((await route(CASES[6]!.call, CASES[6]!.said)).command, { kind: 'media', app: 'music', action: 'pause' }, 'typed decision: media is (v6.8.8.9 s6 R8)');
});

/** The hybrid brain under deep brain first with the real readCommandsFirst on the app's own switch and kinds, a stub deep seat and runner. */
function rig(call: Call | null) {
  const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
  const order: string[] = [], ran: MacCommand[][] = [], deepCtx: TaiResponderContext[] = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('apple'); c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('deep'); deepCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, route: createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => true,
    commandFirst: ((text: string, signal: AbortSignal | undefined) => { order.push('read'); return readCommandsFirst(text, signal, deps(call)); }) as never,
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext) => { order.push(`mac:${cmds.map(x => x.kind).join('+')}`); ran.push([...cmds]); const line = `Ran ${cmds.map(x => x.kind).join(' then ')}.`; c.onText?.(line); return { said: line, tried: null }; }) as never } as never);
  let n = 0;
  return { order, ran, deepCtx, ready: () => (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal),
    turn: async (text: string) => { n++; const routes: Array<Record<string, any>> = []; const out = await (brain as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'gate-l', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext); return { out, last: routes.filter(r => r.commandFirst).at(-1)?.commandFirst }; } };
}

await provesAsync({ ...C, id: 'v6888.s7b.l1.the_turn_runs_an_app_and_a_play_without_the_deep_brain_and_goes_on_to_it_for_media_a_shortcut_or_with_every_pill_on_the_deep_brain', sourceRef: 'brains/hybridBrain.ts deep-first branch (commandFirst → macCommand | qwen.respond); router/router.ts readCommandsFirst (commandReadNow null → null)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true }); resetCommandKindsForTests(ALONE_COMMAND_KINDS);
    for (const id of ['an app', 'a play', 'a media control']) {
      const c = CASES.find(x => x.id === id)!, h = rig(c.call); await h.ready(); const t = await h.turn(c.said);
      assert.equal(t.out, `Ran ${c.command}.`, `${id}: LocAI's line is the answer`); assert.deepEqual(h.order, ['read', `mac:${c.command}`], `${id}: the read, then the command; the deep brain is never asked`); assert.deepEqual(h.deepCtx, []);
      assert.equal(t.last.deepAsked, false); assert.equal(t.last.way, 'simple'); assert.equal(t.last.command, c.command); assert.ok(!('heldBack' in t.last));
    }
    for (const id of ['a shortcut']) {
      const c = CASES.find(x => x.id === id)!, h = rig(c.call); await h.ready(); const t = await h.turn(c.said);
      assert.equal(t.out, 'Deep answers.', `${id}: the deep brain answers`); assert.deepEqual(h.order, ['read', 'deep'], `${id}: read on this Mac, held back, then the deep brain once`); assert.deepEqual(h.ran, [], 'no command ran'); assert.equal(h.deepCtx[0]!.tried, undefined, 'the deep brain is not told the read failed');
      assert.deepEqual([t.last.heldBack, t.last.deepAsked, t.last.command, t.last.named], [true, true, 'none', [c.kind]], `${id}: the record says what was named, that it was held back and that a deep brain was asked`);
    }
    // every pill on the deep brain: nothing is read, the deep brain gets the turn at once, even for an app
    resetCommandKindsForTests([]); const c = CASES.find(x => x.id === 'an app')!, off = rig(c.call); await off.ready(); const ot = await off.turn(c.said);
    assert.equal(ot.out, 'Deep answers.'); assert.deepEqual(off.order, ['read', 'deep'], 'off: the default read is null, so the deep brain answers'); assert.deepEqual(off.ran, []); assert.equal(ot.last, undefined, 'and the turn records no read');
    assert.equal(await readCommandsFirst(c.said, undefined, deps(c.call)), null, 'readCommandsFirst returns null while every pill is on the deep brain');
  } finally { setArrangementForRun(null); resetCommandKindsForTests(ALONE_COMMAND_KINDS); }
});

proves({ ...C, id: 'v6888.s7b.l1.the_pills_line_counts_the_kinds_on_this_mac_and_says_every_command_goes_to_the_deep_brain_with_none', sourceRef: 'components/MacCommandPills.tsx macCommandsLine (s8 R5)' }, () => {
  const on = macCommandsLine(ALONE_COMMAND_KINDS); assert.match(on, new RegExp(`^${ALONE_COMMAND_KINDS.length} of 8 kinds are read on this Mac first, which adds 2 to 5 seconds to most turns; the rest go straight to the deep brain\\.$`));   // v6.9.1 s1 (rule 19): the line says what the read costs now
  assert.equal(macCommandsLine([]), 'Every command goes straight to the deep brain. “Pause” and a plain timer are done at once, with no model.');
  assert.match(macCommandsLine(['timer']), /^1 of 8 kinds are read/); assert.match(macCommandsLine(ALL_READ_KINDS), /^8 of 8 kinds are read/);
});

// restore the state this file found (the file's own pill changes are all undone in their finally blocks)
resetCommandKindsForTests(startedOn);
if (startedKept === null) localStorage.removeItem(KEY);

setLibraryReady(musicLibraryReady);
finishEvidenceSuite('v6.8.8.8 session 7B Gate L (tests/ side): simple is live for six kinds behind his pills (live kinds by default, kept on this Mac); a media or shortcut command is held back and goes to the deep brain; the pills\' line');
