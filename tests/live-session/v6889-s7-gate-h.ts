// v6.8.8.9 session 7, Gate H (page side): H3 the private cloud and the paid brain are handed the turn's tools for the cure round, H4 a play that
// landed paused is sent again and the step's record says how many plays were sent. The real brains/deepSeat.ts (createDeepSeat), turn/deepTools.ts
// (runDeepTool) and mac/commands.ts over stand-in hands and the stand-in Senses media twin (fixture-senses.mjs, which reads media-limits.mjs).
// Made-up text, no clock read. No Mac, no model, no network. $0.
// Proves:
//   H3 with a typing refusal `no-document`, the private cloud's and the paid brain's seats are each asked once more with `turnTools` and `tried`
//      (her words in that round are not said) and the route's deepTool.cure is recorded; with no refusal there is no extra ask.
//   H4 behave music-paused-until-second-play: Music takes the track and stays paused until a second play: played on the first ask, playSent 2, the
//      step's play.sent 2; a plain play sent 1.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { runMacCommands, runMacSteps, resetMacCommandsForTests, type MacCommandDeps } from '../../src/utils/tai/mac/commands';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { resetAppHandsForTests, setTypingChoice, setPressingChoice } from '../../src/utils/tai/hands/appHands';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { resetTimersForTests } from '../../src/utils/tai/standing/timers';
import type { DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { handsNotReadyLine } from '../../scripts/tai-native/hands-acts.mjs';
import { createSensesTwins, FIXTURE_LIBRARY } from '../../scripts/tai-native/fixture-senses.mjs';
import { MEDIA_PLAYING_WAIT } from '../../scripts/tai-native/media-limits.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 1_800_000_000_000, TYPED = 'session seven works';
const call = (name: string, args: Record<string, unknown> = {}): DeepToolCall => ({ id: `c-${name}`, name, arguments: JSON.stringify(args) });
const FIRST = [call('open_app', { name: 'TextEdit' }), call('type_in_app', { text: TYPED })];
const CURE = [call('press_in_app', { control: 'File › New', app: 'TextEdit' }), call('type_in_app', { text: TYPED, app: 'TextEdit' })];
const reset = () => { resetMacCommandsForTests(); resetAppHandsForTests(); resetTimersForTests(); resetWorkForTests(); setTypingChoice('free'); setPressingChoice('free'); };

/** Stand-in hands: TextEdit with no document until File › New is pressed. */
function hands() {
  let doc = false; const log: string[] = [];
  const deps: MacCommandDeps = {
    dispatch: (async (req: { id: string }) => { log.push(`dispatch:${req.id}`); return { status: 'ran', result: { value: { opened: true, app: 'TextEdit' } } }; }) as never,
    snapshot: (async () => ({ entries: [] })) as never, now: () => T0,
    typeIn: (async (app: string | null) => { log.push(`type:${app}`); return doc ? { line: `Typed it in ${app}.`, outcome: 'done' }
      : { line: `${handsNotReadyLine('no-document', app ?? 'TextEdit')} Nothing was typed.`, outcome: 'refused', ready: { ready: 'no-document', role: 'AXList', places: 0, visited: 40, walkMs: 5, cutShort: false, byTime: false } }; }) as never,
    pressIn: (async (app: string | null, control: string) => { log.push(`press:${app}:${control}`); doc = true; return { line: `Pressed “${control}” in ${app}.`, outcome: 'done' }; }) as never,
  };
  return { deps, log };
}
/** A seat's responder: the first ask makes `first`, the next `second`; every context it is given is kept. */
function responder(first: DeepToolCall[], second: DeepToolCall[]) {
  const seen: TaiResponderContext[] = [];
  const r = { source: 'pcc', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), close: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { if (c.didThis) return '';   /* s7 (Gate N, rule 19): her one sentence's request is not a round of this gate; it answers nothing, so LocAI's line is said */
      seen.push(c); for (const x of seen.length === 1 ? first : second) c.turnTools?.onCall(x); const words = seen.length === 1 ? 'On it.' : 'Let me make a new document, please click File and New.'; c.onText?.(words); return words; } } as unknown as TaiResponder;
  return { r, seen };
}
const never = (name: string) => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), close: async () => {},
  respond: async () => { throw new Error(`${name} is never asked here`); } }) as unknown as TaiResponder;
async function turn(seatOf: 'pcc' | 'paid', first: DeepToolCall[], second: DeepToolCall[]) {
  reset(); const h = hands(), s = responder(first, second), routes: Array<Record<string, any>> = [], said: string[] = [];
  const seat = createDeepSeat({ pcc: seatOf === 'pcc' ? s.r : never('pcc'), qwen: never('qwen'), apple: never('apple'), cloudPro: never('pro'), ...(seatOf === 'paid' ? { paid: s.r, paidState: () => ({ chosen: true, name: 'Made-up Paid', ready: true, withheld: null }) } : {}),
    setting: () => 'pcc', preference: () => 'automatic', fallback: () => 'ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, tools: () => true,
    toolDeps: { macSteps: ((cmds: MacCommand[], c: TaiResponderContext, by: string, _d: unknown, seed: unknown) => runMacSteps(cmds, c, by as never, h.deps, seed as never)) as never, browsers: () => [], now: () => T0 } } as never);
  const out = await seat.respond('Open TextEdit, make a new document and type session seven works.', { turnIndex: 1, origin: 'typed', currentTurnId: 'h-1', sessionId: 's-h7', signal: new AbortController().signal,
    onText: (t: string) => { said.push(t); }, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext);
  return { out, h, s, routes, said };
}
const cureOf = (routes: Array<Record<string, any>>) => routes.map(r => r.deepTool).filter(Boolean).find(d => d.cure)?.cure;

/* ── H3 ── */
for (const brain of ['pcc', 'paid'] as const) {
  await provesAsync({ ...C, id: `v6889.s7.h3.the_${brain}_seat_is_asked_again_with_turnTools_and_tried_after_a_no_document_refusal_and_the_cure_is_on_the_route`, sourceRef: `brains/deepSeat.ts ${brain === 'pcc' ? 'respond (pcc)' : 'askPaid'} runWhatItCalled (toolsOffer); turn/deepTools.ts runDeepTool (cure round)` }, async () => {
    const t = await turn(brain, FIRST, CURE);
    assert.equal(t.s.seen.length, 2, 'asked once, then once more for the cure round');
    assert.ok(t.s.seen[0]!.turnTools, 'the first ask carries the tools');
    const c = t.s.seen[1]!;
    assert.ok(c.turnTools, 'the cure round carries turnTools'); assert.equal(c.afterTool, true); assert.equal(c.onRoute, undefined, 'its route is not written');
    assert.match(String(c.tried), /TextEdit had no document open, so nothing was typed\./, 'it is told the code in one plain clause');
    assert.deepEqual(cureOf(t.routes), { code: 'no-document', asked: ['press_in_app', 'type_in_app'], ran: 2, outcome: 'done' });
    assert.deepEqual(t.h.log.filter(x => !x.startsWith('dispatch')), ['type:TextEdit', 'press:TextEdit:File › New', 'type:TextEdit'], 'the refused type, then her round\'s press and type');
    assert.match(t.out, /Typed it in TextEdit\./); assert.ok(!t.out.includes('click File and New'), 'her words in the cure round are not in the line');
  });
}
await provesAsync({ ...C, id: 'v6889.s7.h3.a_seat_that_makes_no_call_in_the_cure_round_is_asked_once_more_only_and_says_what_she_tried', sourceRef: 'turn/deepTools.ts runDeepTool; brains/deepSeat.ts runWhatItCalled' }, async () => {
  for (const brain of ['pcc', 'paid'] as const) {
    const t = await turn(brain, FIRST, []);
    assert.equal(t.s.seen.length, 2, `${brain}: one extra round, never a third`); assert.equal(cureOf(t.routes)?.outcome, 'no-call');
    assert.doesNotMatch(t.out, /click File/);
  }
});
await provesAsync({ ...C, id: 'v6889.s7.h3.no_refusal_no_extra_ask', sourceRef: 'turn/deepTools.ts runDeepTool' }, async () => {
  for (const brain of ['pcc', 'paid'] as const) {
    const t = await turn(brain, [call('open_app', { name: 'TextEdit' })], CURE);
    assert.equal(t.s.seen.length, 1, `${brain}: nothing refused, so nothing asked again`); assert.equal(cureOf(t.routes), undefined);
  }
});

/* ── H4 ── */
const HIT = FIXTURE_LIBRARY[0]!;
const PLAY: Extract<MacCommand, { kind: 'play' }> = { kind: 'play', app: 'music', what: HIT.title, whatIs: 'song' };
const rig = (...behave: string[]) => {
  const twins = createSensesTwins({ behave: new Set(behave), now: () => T0 });
  const dispatch = (async (req: { args: Record<string, any> }) => new Promise(resolve => twins.media.invoke({ op: 'play', args: req.args, finish: (v: Record<string, any>) => resolve({ status: 'ran', result: { value: v } }), fail: (code: string, message: string) => resolve({ status: 'failed', reason: code, error: new Error(message) }) } as never))) as never;
  return { twins, deps: { dispatch, snapshot: (async () => ({ entries: [] })) as never, now: () => T0 } as MacCommandDeps };
};
const ctx = () => { const routes: Array<Record<string, any>> = []; return { routes, c: { turnIndex: 1, currentTurnId: 'm-7', sessionId: 's-m7', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext }; };
const playRecord = (routes: Array<Record<string, any>>) => (routes.at(-1)!.macCommand.steps as Array<{ play?: Record<string, unknown> }>)[0]!.play;
await provesAsync({ ...C, id: 'v6889.s7.h4.a_play_that_lands_paused_plays_on_the_first_ask_with_two_plays_sent_and_the_step_says_so', sourceRef: 'fixture-senses.mjs behave music-paused-until-second-play; mac/commands.ts step (play.sent)' }, async () => {
  resetMacCommandsForTests(); const r = rig('music-paused-until-second-play'), m = ctx();
  const line = await runMacCommands([PLAY], m.c, 'conductor', r.deps);
  assert.equal(r.twins.media.played.length, 1, 'one ask of Music by LocAI'); assert.equal(r.twins.media.played[0].played, true); assert.equal(r.twins.media.played[0].playSent, 2);
  assert.match(line, new RegExp(`Playing “${HIT.title}”`)); assert.equal(m.routes.at(-1)!.macCommand.outcome, 'done');
  assert.deepEqual(playRecord(m.routes), { launchedMs: -1, found: true, played: true, state: 'playing', waitSeconds: MEDIA_PLAYING_WAIT.usualSeconds, sent: 2 });
  resetMacCommandsForTests(); const p = rig(), n = ctx(); await runMacCommands([PLAY], n.c, 'conductor', p.deps);
  assert.equal(playRecord(n.routes)!.sent, 1, 'a play that started at once sent one');
});
proves({ ...C, id: 'v6889.s7.h4.the_resend_is_once_a_second_and_inside_the_wait', sourceRef: 'media-limits.mjs MEDIA_PLAYING_WAIT' }, () => {
  assert.equal(Math.round(1 / MEDIA_PLAYING_WAIT.everySeconds), 5, 'every fifth read');
  assert.ok(Math.round(MEDIA_PLAYING_WAIT.usualSeconds / MEDIA_PLAYING_WAIT.everySeconds) >= 5, 'the usual wait has at least one resend');
});

finishEvidenceSuite('v6889-s7-gate-h');
