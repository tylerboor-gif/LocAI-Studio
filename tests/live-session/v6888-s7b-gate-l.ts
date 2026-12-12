// v6.8.8.8 session 7B, Gate L (tests/ side): simple is live for six kinds behind his switch. Real router/commandRead.ts
// (LIVE_COMMAND_READ, LIVE_COMMAND_KINDS, commandKindsNow, commandReadNow, readCommand), router/intents.ts (setCommandReadOn,
// commandReadOn, subscribeCommandRead), router/router.ts (readCommandsFirst with its default kinds and its default read switch),
// the real createHybridBrain under deep brain first with a stub deep seat and a stub Mac command runner, and
// components/insights/CommandReadSwitch.tsx (commandReadLine, COMMAND_READ_LABEL). Stubbed: only the read's own answers (a scripted
// `ask` and `askTools`), the hybrid's seats and the runner. Made-up sentences, apps, albums; no clock of today; no model; $0.
// Proves: L1 simple is the one live form and the six kinds Ty named are the live kinds (media and shortcut are not); commandReadNow
// follows his switch (on by default, off reads null) and the switch is kept on this Mac ('off' in localStorage) and tells its
// listeners; with the switch off readCommandsFirst returns null and the deep brain answers; with it on a timer, an app, a play, a
// page or search, an event and a reminder are run with no deep brain asked, while a media command and a shortcut command read on
// this Mac are held back (heldBack) and the turn goes on to the deep brain; commandReadLine names the six kinds on, and says every
// sentence goes to the deep brain off. (The Check-up switch and the chip's missing trial note are mounted in
// tests/mounted-ui/v6887-s4-checkup-rows.tsx.)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { LIVE_COMMAND_KINDS, LIVE_COMMAND_READ, COMMAND_READ_CANDIDATES, READ_KINDS, commandKindsNow, commandReadNow, type CommandAsk, type CommandAskTools, type ReadKind } from '../../src/utils/tai/router/commandRead';
import { readCommandsFirst, createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { commandReadOn, commandReadRevision, setCommandReadOn, subscribeCommandRead, setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { COMMAND_READ_LABEL, commandReadLine } from '../../src/components/insights/CommandReadSwitch';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Call = { name: string; arguments: Record<string, unknown> };
const KEY = 'locai.tai.commandReadOnThisMac';
const NAMES = ['Yurt Lights On', 'Morning Mode'], BROWSERS = ['Safari', 'Google Chrome'];
const clock = () => { let t = 1000; return () => (t += 7); };
// the switch's state before anything in this file touches it: on, and nothing kept
const startedOn = commandReadOn(), startedKept = localStorage.getItem(KEY);

/** What each sentence is and the call a reader would make for it (every word the call holds is in the sentence). */
const CASES: Array<{ id: string; kind: ReadKind; said: string; call: Call; live: boolean; command: MacCommand['kind'] }> = [
  { id: 'a timer', kind: 'timer', said: 'A made-up request for a timer of five minutes.', call: { name: 'timer', arguments: { action: 'set', amount: '5', unit: 'minutes' } }, live: true, command: 'set_timer' },
  { id: 'a page', kind: 'browser', said: 'A made-up request to open example.org.', call: { name: 'open', arguments: { which: 'page', target: 'example.org', browser: 'default' } }, live: true, command: 'browser' },
  { id: 'an event', kind: 'calendar_event', said: 'A made-up request to add a dinner event to the calendar.', call: { name: 'add', arguments: { what: 'event' } }, live: true, command: 'add_event' },
  { id: 'a reminder', kind: 'reminder', said: 'A made-up request to be reminded to stretch.', call: { name: 'add', arguments: { what: 'reminder' } }, live: true, command: 'add_reminder' },
  { id: 'an app', kind: 'open_app', said: 'A made-up request to open Notes.', call: { name: 'open', arguments: { which: 'app', target: 'Notes', browser: 'default' } }, live: true, command: 'open_app' },
  { id: 'a play', kind: 'play', said: 'A made-up request to play the album Paper Lanterns.', call: { name: 'play', arguments: { what: 'Paper Lanterns', what_is: 'album', app: 'music' } }, live: true, command: 'play' },
  { id: 'a media control', kind: 'media', said: 'A made-up request to pause the music.', call: { name: 'media', arguments: { action: 'pause', app: 'music' } }, live: false, command: 'media' },
  { id: 'a shortcut', kind: 'shortcut', said: 'A made-up request to run Morning Mode.', call: { name: 'shortcut', arguments: { shortcut: 'Morning Mode' } }, live: false, command: 'shortcut' },
];
const deps = (call: Call | null, o: Record<string, unknown> = {}) => ({ ask: () => (async () => ({ values: { act: call != null }, ms: 1 })) as CommandAsk, askTools: () => (async () => ({ calls: call ? [call] : [], ms: 1, order: 'model' as const })) as CommandAskTools,
  shortcutNames: () => NAMES, browserNames: () => BROWSERS, appFound: () => true, timersRunning: () => 1, shortcutWords: () => ({}), prewarm: () => undefined, now: clock(), ...o });

proves({ ...C, id: 'v6888.s7b.l1.simple_is_the_one_live_form_and_the_six_kinds_are_the_live_kinds', sourceRef: 'router/commandRead.ts COMMAND_READ_CANDIDATES, LIVE_COMMAND_READ, LIVE_COMMAND_KINDS, commandKindsNow' }, () => {
  assert.deepEqual([...COMMAND_READ_CANDIDATES], ['simple']); assert.equal(LIVE_COMMAND_READ, 'simple');
  assert.deepEqual([...LIVE_COMMAND_KINDS], ['timer', 'browser', 'calendar_event', 'reminder', 'open_app', 'play'], 'the six, in the order Ty named them'); assert.deepEqual([...commandKindsNow()], [...LIVE_COMMAND_KINDS]);
  assert.ok(Object.isFrozen(LIVE_COMMAND_KINDS), 'data in the code, never changed at run time'); assert.ok(LIVE_COMMAND_KINDS.every(k => (READ_KINDS as readonly string[]).includes(k)));
  assert.deepEqual(READ_KINDS.filter(k => !LIVE_COMMAND_KINDS.includes(k)), ['media', 'shortcut'], 'the two that go to the deep brain');
  for (const c of CASES) assert.equal(LIVE_COMMAND_KINDS.includes(c.kind), c.live, `${c.id}: live ${c.live}`);
});

proves({ ...C, id: 'v6888.s7b.l1.commandReadNow_follows_his_switch_it_is_on_by_default_off_reads_null_and_off_is_kept_on_this_mac', sourceRef: 'router/commandRead.ts commandReadNow; router/intents.ts setCommandReadOn, commandReadOn, subscribeCommandRead, commandReadRevision' }, () => {
  assert.equal(startedOn, true, 'on by default'); assert.notEqual(startedKept, 'off', 'with nothing kept as off'); 
  const seen: number[] = []; const off = subscribeCommandRead(() => seen.push(commandReadRevision()));
  try {
    setCommandReadOn(true); assert.equal(commandReadNow(), 'simple'); assert.equal(localStorage.getItem(KEY), 'on');
    setCommandReadOn(false); assert.equal(commandReadOn(), false); assert.equal(commandReadNow(), null, 'off: not read at all'); assert.equal(localStorage.getItem(KEY), 'off', 'kept on this Mac');
    setCommandReadOn(true); assert.equal(commandReadNow(), 'simple'); assert.equal(commandReadOn(), true);
    assert.equal(seen.length, 3, 'each change tells its listeners once'); assert.ok(seen[2]! > seen[1]! && seen[1]! > seen[0]!, 'each with a new revision');
    off(); setCommandReadOn(false); assert.equal(seen.length, 3, 'a listener that left is not told'); setCommandReadOn(true);
    // a replay holding its arrangement does not change whether the read is on: the switch is the read's own
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true }); assert.equal(commandReadNow(), 'simple'); setArrangementForRun(null);
  } finally { off(); setArrangementForRun(null); setCommandReadOn(true); }
});

await provesAsync({ ...C, id: 'v6888.s7b.l1.with_the_switch_on_each_of_the_six_kinds_is_run_and_a_media_or_shortcut_command_is_held_back', sourceRef: 'router/router.ts readCommandsFirst (default kinds → commandKindsNow, withinKinds, heldBack); router/commandRead.ts readCommand (simple)' }, async () => {
  setCommandReadOn(true);
  for (const c of CASES) {
    const r = await readCommandsFirst(c.said, undefined, deps(c.call));   // no `commandRead` and no `kinds` given: the app's own switch and the six live kinds
    assert.ok(r, `${c.id}: read`); assert.equal(r!.way, 'simple', `${c.id}: the live form`); assert.deepEqual(r!.named, [c.kind], `${c.id}: what it named (its read kind)`);
    if (c.live) { assert.deepEqual([r!.commands.map(x => x.kind), r!.heldBack], [[c.command], false], `${c.id}: run`); assert.equal(r!.tried, null); }
    else { assert.deepEqual([r!.commands, r!.heldBack, r!.tried], [[], true, null], `${c.id}: read on this Mac but held back, and nothing said it failed`); }
  }
  // the pair: one live and one held back is held back whole
  const pair = await readCommandsFirst('A made-up request to open Notes and pause the music.', undefined, { ...deps(null), askTools: () => (async () => ({ calls: [CASES[4]!.call, CASES[6]!.call], ms: 1, order: 'model' as const })) as CommandAskTools, ask: () => (async () => ({ values: { act: true }, ms: 1 })) as CommandAsk });
  assert.deepEqual([pair!.commands, pair!.heldBack], [[], true], 'a pair with one held-back kind is held back whole');
  // the typed router's own decision takes the same kinds
  const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
  const route = (call: Call, said: string) => createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, command: { ...deps(call), commandRead: undefined }, rules: async () => ({ rules: [] }) as never, record: () => {} })(said, { turnIndex: 1, currentTurnId: 'l1' } as never, { appleReady: true } as never);
  assert.deepEqual((await route(CASES[4]!.call, CASES[4]!.said)).command, { kind: 'open_app', name: 'Notes' }, 'typed decision: an app is run'); assert.equal((await route(CASES[6]!.call, CASES[6]!.said)).command, undefined, 'typed decision: media is not');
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

await provesAsync({ ...C, id: 'v6888.s7b.l1.the_turn_runs_an_app_and_a_play_without_the_deep_brain_and_goes_on_to_it_for_media_a_shortcut_or_with_the_switch_off', sourceRef: 'brains/hybridBrain.ts deep-first branch (commandFirst → macCommand | qwen.respond); router/router.ts readCommandsFirst (commandReadNow null → null)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true }); setCommandReadOn(true);
    for (const id of ['an app', 'a play']) {
      const c = CASES.find(x => x.id === id)!, h = rig(c.call); await h.ready(); const t = await h.turn(c.said);
      assert.equal(t.out, `Ran ${c.command}.`, `${id}: LocAI's line is the answer`); assert.deepEqual(h.order, ['read', `mac:${c.command}`], `${id}: the read, then the command; the deep brain is never asked`); assert.deepEqual(h.deepCtx, []);
      assert.equal(t.last.deepAsked, false); assert.equal(t.last.way, 'simple'); assert.equal(t.last.command, c.command === 'open_app' ? 'open_app' : 'play'); assert.ok(!('heldBack' in t.last));
    }
    for (const id of ['a media control', 'a shortcut']) {
      const c = CASES.find(x => x.id === id)!, h = rig(c.call); await h.ready(); const t = await h.turn(c.said);
      assert.equal(t.out, 'Deep answers.', `${id}: the deep brain answers`); assert.deepEqual(h.order, ['read', 'deep'], `${id}: read on this Mac, held back, then the deep brain once`); assert.deepEqual(h.ran, [], 'no command ran'); assert.equal(h.deepCtx[0]!.tried, undefined, 'the deep brain is not told the read failed');
      assert.deepEqual([t.last.heldBack, t.last.deepAsked, t.last.command, t.last.named], [true, true, 'none', [c.kind]], `${id}: the record says what was named, that it was held back and that a deep brain was asked`);
    }
    // the switch off: nothing is read, the deep brain gets the turn at once, even for an app
    setCommandReadOn(false); const c = CASES.find(x => x.id === 'an app')!, off = rig(c.call); await off.ready(); const ot = await off.turn(c.said);
    assert.equal(ot.out, 'Deep answers.'); assert.deepEqual(off.order, ['read', 'deep'], 'off: the default read is null, so the deep brain answers'); assert.deepEqual(off.ran, []); assert.equal(ot.last, undefined, 'and the turn records no read');
    assert.equal(await readCommandsFirst(c.said, undefined, deps(c.call)), null, 'readCommandsFirst returns null while the switch is off');
  } finally { setArrangementForRun(null); setCommandReadOn(true); }
});

proves({ ...C, id: 'v6888.s7b.l1.the_switchs_line_names_the_six_kinds_on_and_says_every_sentence_goes_to_the_deep_brain_off', sourceRef: 'components/insights/CommandReadSwitch.tsx commandReadLine, COMMAND_READ_LABEL' }, () => {
  assert.equal(COMMAND_READ_LABEL, 'Read your Mac commands on this Mac');
  const on = commandReadLine(true); assert.match(on, /^On: /); assert.match(on, /are read on this Mac and done without asking the deep brain\. Anything else goes to the deep brain\.$/);
  for (const w of ['timers', 'a page or a search in a browser you name', 'adding an event', 'adding a reminder', 'opening an app', 'playing something you name']) assert.ok(on.includes(w), `names ${w}`);
  for (const w of ['your shortcuts', 'play, pause or skip in your music']) assert.ok(!on.includes(w), `does not name ${w}: it goes to the deep brain`);
  assert.equal(commandReadLine(true), commandReadLine(true, LIVE_COMMAND_KINDS), 'the live kinds by default');
  assert.equal(commandReadLine(false), 'Off: every sentence goes to the deep brain, as before.'); assert.equal(commandReadLine(false, []), commandReadLine(false), 'off says the same whatever the kinds');
  assert.match(commandReadLine(true, ['timer']), /^On: timers are read on this Mac and done without asking the deep brain\./, 'one kind: no "and"'); assert.match(commandReadLine(true, ['timer', 'open_app']), /timers and opening an app are read/);
});

// restore the state this file found (the file's own switch changes are all undone in their finally blocks)
setCommandReadOn(startedOn);
if (startedKept === null) localStorage.removeItem(KEY);

finishEvidenceSuite('v6.8.8.8 session 7B Gate L (tests/ side): simple is live for six kinds behind his switch (on by default, kept on this Mac); a media or shortcut command is held back and goes to the deep brain; the switch\'s line');
