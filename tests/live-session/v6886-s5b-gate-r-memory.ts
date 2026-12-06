// v6.8.8.6 session 5B, Gate R (evidence), R2, R6 and R8, the parts that run in this process.
// R2 (her identity, the light session's history, repeats). Real modules: router/conversation.ts (REPEAT, earlierLinesFor,
//   nonAnswer, createReplyGate), brains/hybridBrain.ts (herExchanges, respond on stub Apple and Qwen seats), brains/appleBrain.ts
//   (discardReply with `wrong`, LIGHT_IDENTITY_ARRANGEMENTS, appleLightArranged, appleLightAsRead, appleLightOpened) with a scripted
//   LocAI Senses stand-in, insights/client.ts (evalsRun carries appleLightAsRead).
// R6 (what she knows about him). Real modules: memory/withMemory.ts (aboutHimRecall on a stub list), hybridBrain.ts (about_ty
//   turn with no recalled memory), appleBrain.ts (appleCatchUpDetail's carried summary, SUMMARY_NOT_WANTS, the summarize prompt),
//   scripts/tai-store/noticer.mjs (SUMMARY_NOT_WANTS, EPISODE_INSTRUCTIONS, NOTICE_INSTRUCTIONS, saveEpisode, noticeSession).
//   The two check-up cases (r01, s09) are in datasets/picks-up-where-left-off.json; tests/live-session/v6874-picks-up-skill.ts
//   re-renders them through the production formatters.
// R8 (the stage while native apps build). Real module: nativeBuilding.ts (nativeBuildingLine, watchNativeBuilding on a stub status).
// Made-up data only; no test reads today's date. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { REPEAT, earlierLinesFor, nonAnswer, createReplyGate } from '../../src/utils/tai/router/conversation';
import { createHybridBrain, herExchanges } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import {
  createAppleBrain, appleCatchUpDetail, appleLightOpened, appleLightArranged, appleLightAsRead, appleLightInstructions, appleInstructions,
  LIGHT_IDENTITY_ARRANGEMENTS, LIVE_LIGHT_IDENTITY, APPLE_IDENTITY_LINE, NO_TOOLS_NEEDED_LINE, SUMMARY_NOT_WANTS, type AppleReplyRef,
} from '../../src/utils/tai/brains/appleBrain';
import { evalsRun } from '../../src/utils/tai/insights/client';
import { aboutHimRecall, ABOUT_HIM_MAX } from '../../src/utils/tai/memory/withMemory';
import { packMemory } from '../../src/utils/tai/memory/packer';
import type { TurnMemory } from '../../src/utils/tai/memory/withMemory';
import { nativeBuildingLine, watchNativeBuilding, NATIVE_BUILD_POLL_MS, NATIVE_BUILD_WATCH_MS } from '../../src/utils/tai/nativeBuilding';
import type { NativeStatus } from '../../src/utils/tai/nativeClient';
import * as noticer from '../../scripts/tai-store/noticer.mjs';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiMemory } from '../../src/utils/tai/contracts/memory';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
const settle = (ms = 30) => new Promise<void>(r => realSetTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise<void>(r => realSetTimeout(r, 5)); } };

const WRONG = "I'm an AI trained by Apple.";
const EIFFEL = 'About 330 metres.';
const OWN = "I'm TIA, LocAI's assistant.";

/* ── R2c: earlier lines, the pure parts ── */
proves({ ...C, id: 'v6886.s5b.r2c_earlierLinesFor_leaves_out_the_line_that_answered_the_same_message', sourceRef: 'router/conversation.ts earlierLinesFor, sameLine' }, () => {
  const ex = [{ asked: 'Who are you?', line: WRONG }, { asked: 'How tall is the Eiffel Tower?', line: EIFFEL }, { asked: 'Say hi.', line: '   ' }];
  assert.deepEqual(earlierLinesFor('What is your name?', ex), [WRONG, EIFFEL], 'every earlier line that answered a different message, and no blank line');
  assert.deepEqual(earlierLinesFor('who are you', ex), [EIFFEL], 'the same message (case and the closing mark aside): its own line is not held against her');
  assert.deepEqual(earlierLinesFor('Who are you?', []), [], 'nothing said before: nothing to repeat');
  assert.equal(REPEAT.kind, 'repeat');
});
proves({ ...C, id: 'v6886.s5b.r2c_nonAnswer_and_the_gate_catch_any_earlier_line_word_for_word_and_previousLine_still_works', sourceRef: 'router/conversation.ts nonAnswer(earlierLines, previousLine), createReplyGate(earlierLines)' }, () => {
  const earlier = [WRONG, EIFFEL];
  assert.equal(nonAnswer('What is your name?', WRONG, { earlierLines: earlier })?.kind, 'repeat', 'an OLDER line (not the previous one) said again is a repeat');
  assert.equal(nonAnswer('What is your name?', EIFFEL.toUpperCase().replace(/\.$/, ''), { earlierLines: earlier })?.kind, 'repeat', 'case and the closing stop do not make it a new line');
  assert.equal(nonAnswer('What is your name?', OWN, { earlierLines: earlier }), null, 'a new line is no repeat');
  assert.equal(nonAnswer('What is your name?', WRONG, { previousLine: WRONG })?.kind, 'repeat', 'previousLine alone still works');
  assert.equal(nonAnswer('What is your name?', WRONG, {}), null, 'with no earlier line given nothing is a repeat');
  // the gate: a reply that could still become an earlier line is held; a reply that cannot is let out at once
  const out: string[] = [];
  const g = createReplyGate({ question: 'What is your name?', earlierLines: earlier, emit: d => out.push(d) });
  g.push("I'm an AI"); assert.deepEqual(out, [], 'a start that could still become her earlier line is held');
  g.push(' trained by Apple.'); assert.deepEqual(out, [], 'still held at its end, where it is judged');
  assert.equal(g.end(WRONG)?.kind, 'repeat', 'caught at the end'); assert.deepEqual(out, [], 'nothing of a repeated line is shown or spoken');
  const out2: string[] = [];
  const g2 = createReplyGate({ question: 'What is your name?', earlierLines: earlier, emit: d => out2.push(d) });
  g2.push("I'm TIA"); g2.push(", LocAI's assistant."); assert.equal(g2.end(OWN), null); assert.equal(out2.join(''), OWN, 'a line that departs from every earlier line is released and shown whole');
  const out3: string[] = [];
  const g3 = createReplyGate({ question: 'What is your name?', previousLine: EIFFEL, emit: d => out3.push(d) });
  g3.push('About 330'); assert.deepEqual(out3, [], 'previousLine still holds a reply that may become it'); g3.push(' metres.'); assert.equal(g3.end(EIFFEL)?.kind, 'repeat', 'and catches it at its end'); assert.deepEqual(out3, [], 'nothing of it is shown');
});

/* ── R2: herExchanges ── */
const user = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 } as TaiTurnV1);
const said = (id: string, text: string, delivery: string = 'heard', heardText: string | undefined = text) => ({ id, role: 'assistant', generatedText: text, heardText, delivery }) as never as TaiTurnV1;
proves({ ...C, id: 'v6886.s5b.r2_herExchanges_pairs_her_lines_with_what_they_answered_and_marks_the_ones_not_spoken_whole', sourceRef: 'hybridBrain.ts herExchanges' }, () => {
  const history = [user('u1', 'Who are you?'), said('a1', WRONG), user('u2', 'Tell me about bass strings.'), said('a2', 'Flatwounds are warmer.', 'cancelled', 'Flatwounds are'),
    user('u3', 'And roundwounds?'), said('a3', 'Roundwounds are brighter.', 'interrupted', ''), user('u4', 'What is your name?')];
  const ex = herExchanges([said('first', 'a line with no message before it'), ...history], 'u4');
  assert.deepEqual(ex.map(x => [x.askedId, x.asked, x.unspoken]), [['u1', 'Who are you?', false], ['u2', 'Tell me about bass strings.', true], ['u3', 'And roundwounds?', true]],
    'a reply with no message before it is not an exchange; the current turn is left out; a cancelled or interrupted delivery is unspoken');
  assert.equal(ex[0]!.line, WRONG);
  assert.equal(ex[1]!.line, 'Flatwounds are [interrupted]', 'a cut-off line is what he heard of it');
  assert.equal(ex[2]!.line, '', 'a line nothing of which was heard is blank (earlierLinesFor leaves it out)');
  assert.deepEqual(earlierLinesFor('What is your name?', ex), [WRONG, 'Flatwounds are [interrupted]']);
});

/* ── R2b: the hybrid brain on stub seats ── */
const BASE = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
const LIGHT = { ...BASE, intent: 'quick-fact', fast_lane_ok: true, reasoning_depth: 'light' };
const ABOUT_TY = { ...BASE, intent: 'memory', reasoning_depth: 'light', about_ty: true };
const AUTO = () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never;
interface Rig { decide?: (text: string) => Record<string, unknown>; apple?: (t: string, n: number) => string; qwen?: (t: string, n: number) => string; aboutHim?: (signal?: AbortSignal, turnId?: string) => Promise<TurnMemory | null> }
function rig(o: Rig = {}) {
  const asked = { apple: [] as string[], qwen: [] as Array<{ text: string; ctx: TaiResponderContext }> };
  const discards: Array<{ key: string; wrong: boolean | undefined; discardedBefore: boolean }> = [];
  let lastRef: AppleReplyRef | null = null, nApple = 0;
  const decide: Decide = async prompt => ({ values: { ...(o.decide?.(prompt) ?? LIGHT) }, ms: 4 }) as never;
  const facts: Facts = async () => ({ values: { request: 'none' }, ms: 3 });
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }),
    lastReplyRef: () => lastRef,
    discardReply: (r: AppleReplyRef | null, opt?: { wrong?: boolean }) => { if (r) { discards.push({ key: r.key, wrong: opt?.wrong, discardedBefore: !!r.discarded }); r.discarded = true; } },
    respond: async (t: string, c: TaiResponderContext) => { asked.apple.push(t); lastRef = { sessionId: 's', key: `k${++nApple}` } as AppleReplyRef; const a = o.apple ? o.apple(t, nApple) : 'Apple answered it.'; c.onText?.(a); return a; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (t: string, c: TaiResponderContext) => { asked.qwen.push({ text: t, ctx: c }); const a = o.qwen ? o.qwen(t, asked.qwen.length) : 'Qwen answered it.'; c.onText?.(a); return a; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: AUTO, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, ...(o.aboutHim ? { aboutHim: o.aboutHim } : {}) });
  const history: TaiTurnV1[] = []; let n = 0;
  const ask = async (text: string, extra: Record<string, unknown> = {}) => {
    const id = `u${++n}`, routes: Array<Record<string, unknown>> = [], heard: string[] = [];
    const out = await brain.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's', onRoute: (r: never) => { routes.push(r); }, onText: (d: string) => { heard.push(d); }, ...extra } as never);
    history.push(user(id, text), said(`a${n}`, out));
    return { out, heard: heard.join(''), routes, route: Object.assign({}, ...routes) as Record<string, any> };
  };
  return { ask, asked, discards, history, ready: () => brain.prepare!(new AbortController().signal) };
}

await provesAsync({ ...C, id: 'v6886.s5b.r2b_an_apple_line_that_repeats_an_older_line_to_a_different_message_is_caught_and_its_earlier_copy_leaves_apples_session_as_wrong', sourceRef: 'hybridBrain.ts appleAnswer (earlierLines, leaveOut wrong), settle repeatedOwnLine' }, async () => {
  // tai-mxc8s1ad: "I'm an AI trained by Apple." came back to later questions. Turn 2 is another line; turn 3 says the turn-1 line again (not the previous line).
  const r = rig({ apple: (t, n) => (n === 1 ? WRONG : n === 2 ? EIFFEL : WRONG), qwen: () => OWN }); await r.ready();
  const one = await r.ask('Who are you?'); assert.equal(one.out, WRONG, 'turn 1: nothing earlier to repeat, so it is her line');
  const two = await r.ask('How tall is the Eiffel Tower?'); assert.equal(two.out, EIFFEL);
  assert.deepEqual(r.discards, [], 'two accepted replies: nothing taken out of Apple’s session');
  const three = await r.ask('What is your name?');
  assert.equal(three.out, OWN, 'the old line again to a different message is never her answer: the deep seat answers'); assert.equal(three.heard, OWN, 'nothing of the repeated line was shown or spoken');
  assert.deepEqual(three.route.nonAnswer, { by: 'apple', kind: 'repeat' }); assert.equal(r.asked.qwen.length, 1);
  assert.deepEqual(r.discards.map(d => [d.key, d.wrong]), [['k3', undefined], ['k1', true]],
    'the caught reply goes out as any caught reply does (default); the earlier reply with that same line goes out as WRONG (it was never an answer), and the turn-2 reply stays');
});
await provesAsync({ ...C, id: 'v6886.s5b.r2b_the_same_message_again_may_get_the_same_line_and_is_not_a_repeat', sourceRef: 'router/conversation.ts earlierLinesFor (the line that answered the same message is left out)' }, async () => {
  const r = rig({ apple: () => WRONG, qwen: () => OWN }); await r.ready();
  await r.ask('Who are you?'); const again = await r.ask('Who are you?');
  assert.equal(again.out, WRONG, 'the same words asked again are answered with the same line, by Apple'); assert.equal(r.asked.qwen.length, 0, 'the deep seat was not asked'); assert.equal(again.route.nonAnswer, undefined);
  assert.equal(again.route.repeatedOwnLine, undefined, 'and it is not marked as a repeat');
  assert.deepEqual(r.discards, [], 'nothing left Apple’s session');
});
await provesAsync({ ...C, id: 'v6886.s5b.r2b_an_apple_reply_not_spoken_whole_is_discarded_at_the_start_of_the_next_turn_by_default', sourceRef: 'hybridBrain.ts respond start-of-turn (herExchanges unspoken → leaveOut), appleRefs per user-turn id' }, async () => {
  for (const delivery of ['cancelled', 'interrupted'] as const) {
    const r = rig({ apple: (_t, n) => `Apple line ${n}.` }); await r.ready();
    await r.ask('Tell me about bass strings.');   // ref k1, kept under u1
    const a1 = r.history.find(t => t.id === 'a1') as unknown as { delivery: string; heardText: string }; a1.delivery = delivery; a1.heardText = 'Apple line';
    await r.ask('And roundwounds?');
    assert.deepEqual(r.discards.map(d => [d.key, d.wrong]), [['k1', undefined]], `${delivery}: the first reply left Apple's session, by default (not as wrong), so the catch-up gives her what he really heard`);
    await r.ask('Thanks.');
    assert.equal(r.discards.length, 1, `${delivery}: taken out once, never again`);
  }
  const heard = rig({ apple: (_t, n) => `Apple line ${n}.` }); await heard.ready();
  await heard.ask('Tell me about bass strings.'); await heard.ask('And roundwounds?');
  assert.deepEqual(heard.discards, [], 'a reply that was heard whole stays');
});

/* ── R2a: the light session's identity ── */
proves({ ...C, id: 'v6886.s5b.r2a_light_identity_arrangements_last_first_turn_and_last_is_live', sourceRef: 'appleBrain.ts LIGHT_IDENTITY_ARRANGEMENTS, LIVE_LIGHT_IDENTITY, appleLightArranged, appleLightAsRead, appleLightInstructions' }, () => {
  const P = 'THE LIGHT PERSONA TEXT';
  assert.deepEqual([...LIGHT_IDENTITY_ARRANGEMENTS], ['last', 'first', 'turn']); assert.equal(LIVE_LIGHT_IDENTITY, 'last');
  const last = appleLightArranged(P, 'last');
  assert.equal(last.instructions, `${P}\n\n${APPLE_IDENTITY_LINE}\n\n${NO_TOOLS_NEEDED_LINE}`, 'last: the persona, the identity line, the no-tools sentence'); assert.equal(last.turnLine, undefined);
  assert.deepEqual(appleLightArranged(P), last, 'the default is the live arrangement');
  assert.equal(last.instructions, `${appleInstructions(P)}\n\n${NO_TOOLS_NEEDED_LINE}`, 'last is what the light profile has always opened with');
  const first = appleLightArranged(P, 'first');
  assert.equal(first.instructions, `${APPLE_IDENTITY_LINE}\n\n${P}\n\n${NO_TOOLS_NEEDED_LINE}`, 'first: the identity line opens the instructions'); assert.equal(first.turnLine, undefined);
  const turn = appleLightArranged(P, 'turn');
  assert.equal(turn.instructions, `${P}\n\n${NO_TOOLS_NEEDED_LINE}`, 'turn: no identity line in the instructions'); assert.ok(!turn.instructions.includes(APPLE_IDENTITY_LINE));
  assert.equal(turn.turnLine, APPLE_IDENTITY_LINE, 'turn: the identity line is the light turn line');
  assert.equal(appleLightInstructions(P), last.instructions, 'appleLightInstructions is the live arrangement');
  assert.equal(appleLightAsRead(P), last.instructions, 'live: what a light turn reads is the instructions alone');
  assert.equal(appleLightAsRead(P, 'first'), first.instructions);
  assert.equal(appleLightAsRead(P, 'turn'), `${turn.instructions}\n\n${APPLE_IDENTITY_LINE}`, 'turn: the instructions, then the turn line');
  for (const a of LIGHT_IDENTITY_ARRANGEMENTS) assert.ok(appleLightAsRead(P, a).includes(APPLE_IDENTITY_LINE), `${a}: a light turn reads the identity line somewhere`);
});
type Sent = Array<{ op: string; args: Record<string, any> }>;
const senses = (sent: Sent, o: { onRespond?: (args: Record<string, any>) => string } = {}) => (async (_app: string, _module: string, op: string, args: Record<string, any>, opt?: { onChunk?: (c: unknown) => void }) => {
  sent.push({ op, args });
  if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: 'test' }, receipt: {} };
  if (op === 'open') return { result: { guardrails: 'default', profiles: 'native', workingProfile: 'turn-profiles', turnLine: true }, receipt: {} };
  if (op === 'countTokens') return { result: { counts: (args.texts as string[]).map(t => Math.ceil(t.length / 4)) }, receipt: {} };
  if (op === 'respond') { const text = o.onRespond ? o.onRespond(args) : `reply to ${String(args.prompt).split('Ty says: ').pop()}`; opt?.onChunk?.({ delta: text }); return { result: { text, ttftMs: 1, totalMs: 2, chars: text.length, estTokens: 1, prewarmed: false, turn: sent.filter(s => s.op === 'respond').length, compacted: false, overflowEvents: 0, profiles: true, profile: args.profile }, receipt: { resultClass: 'ok', osBuild: 'test' } }; }
  if (op === 'decide') return { result: { values: { summary: 'A summary.' }, ms: 1 }, receipt: {} };
  return { result: {}, receipt: {} };
}) as never;
await provesAsync({ ...C, id: 'v6886.s5b.r2a_under_the_live_arrangement_an_opened_session_and_the_checkup_read_what_a_light_turn_reads', sourceRef: 'appleBrain.ts prepare/open (openedLight = appleLightAsRead), appleLightOpened; insights/client.ts appleLightForEvals (appleLightAsRead)' }, async () => {
  const sent: Sent = [], brain = createAppleBrain({ invoke: senses(sent), tools: true, sessionPrefix: 'r2a', loadNote: async () => undefined });
  await brain.prepare!(new AbortController().signal);
  const withLight = sent.filter(s => s.op === 'open').find(o => o.args.lightInstructions); assert.ok(withLight, 'the tool session opened with the light profile');
  const light = String(withLight!.args.lightInstructions);
  assert.ok(light.endsWith(`${APPLE_IDENTITY_LINE}\n\n${NO_TOOLS_NEEDED_LINE}`), 'under the live arrangement the open is unchanged: it still closes on the identity line and the no-tools sentence');
  assert.equal(appleLightOpened(), light, 'what the brain keeps for the check-up is exactly what a light turn reads (live: the instructions as opened)');
  // the check-up posts what a light turn reads
  const posted: Array<Record<string, any>> = []; const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_u: unknown, init?: { body?: string }) => { posted.push(JSON.parse(init?.body ?? '{}')); return new Response(JSON.stringify({ runId: 'r' }), { headers: { 'content-type': 'application/json' } }); }) as never;
  try { await evalsRun({ skillIds: ['carries-conversation'], subjects: ['apple'], size: 'quick' }); } finally { globalThis.fetch = realFetch; }
  assert.equal(posted[0]?.appleLightInstructions, light, 'the check-up asks under what the session opened with, which is what a light turn reads');
  await brain.close?.();
});

/* ── R2b: discardReply({ wrong }) in Apple's brain ── */
await provesAsync({ ...C, id: 'v6886.s5b.r2b_a_wrong_discard_does_not_give_the_turn_back_to_the_catch_up_and_the_default_does', sourceRef: 'appleBrain.ts discardReply (o.wrong skips undoSeen)' }, async () => {
  const run = async (opt?: { wrong?: boolean }) => {
    const sent: Sent = [], brain = createAppleBrain({ invoke: senses(sent), tools: false, sessionPrefix: 'r2bw', loadNote: async () => undefined });
    await brain.prepare!(new AbortController().signal);
    const history: TaiTurnV1[] = [];
    const ask = async (id: string, text: string) => { history.push(user(id, text)); return brain.respond(text, { turnIndex: history.length, history: [...history], currentTurnId: id, sessionId: 's', light: true } as never); };
    await ask('u1', 'Who are you?'); const ref = brain.lastReplyRef!() as AppleReplyRef;
    brain.discardReply!(ref, opt); brain.discardReply!(ref, opt);
    await settle(10);
    assert.equal(sent.filter(s => s.op === 'discard').length, 1, 'LocAI Senses is told once, either way'); assert.deepEqual(sent.find(s => s.op === 'discard')!.args, { sessionId: ref.sessionId, replyKey: ref.key });
    history.push(said('a1', 'Qwen says: I am TIA.'));
    await ask('u2', 'thanks');
    return String(sent.filter(s => s.op === 'respond')[1]!.args.prompt);
  };
  const byDefault = await run();
  assert.match(byDefault, /Ty said: Who are you\?\nYou replied: Qwen says: I am TIA\./, 'default: the turn is one Apple did not answer, so it is caught up on it with what he was told');
  const wrong = await run({ wrong: true });
  assert.doesNotMatch(wrong, /Who are you\?/, 'wrong: the turn stays seen, so the catch-up does not offer it back');
  assert.doesNotMatch(wrong, /I am TIA/, 'and neither does it offer the other line of that exchange');
});

/* ── R6: aboutHimRecall ── */
const mem = (id: string, text: string, o: Partial<TaiMemory> = {}): TaiMemory => ({ id, text, kind: 'fact', source: 'owner', createdAt: 1000, updatedAt: 1000, sourceRefs: [], tier: 'known', ...o }) as TaiMemory;
await provesAsync({ ...C, id: 'v6886.s5b.r6_aboutHimRecall_core_first_then_newest_at_most_eight_only_what_the_note_may_hold', sourceRef: 'memory/withMemory.ts aboutHimRecall, ABOUT_HIM_MAX; handoverNote.ts noteEligible' }, async () => {
  assert.equal(ABOUT_HIM_MAX, 8);
  const list = async () => [
    mem('core-old', 'Ty plays upright bass in a jazz trio.', { tier: 'core', updatedAt: 100 }),
    mem('core-new', 'Ty lives in a flat above a bakery.', { tier: 'core', updatedAt: 900 }),
    mem('known-new', 'Ty drinks black tea in the morning.', { tier: 'known', updatedAt: 800 }),
    mem('known-mid', 'Ty tunes the bass a whole step down for ballads.', { tier: 'known', updatedAt: 500 }),
    mem('noticed', 'Ty mentioned a maybe.', { tier: 'noticed', updatedAt: 950 }),
    mem('episode', 'A past conversation about strings.', { kind: 'episode', tier: 'core', updatedAt: 960 }),
    mem('deleted', 'Ty used to live elsewhere.', { tier: 'core', updatedAt: 970, deletedAt: 5000 }),
    mem('verified', 'A verified outcome of an action.', { tier: 'core', updatedAt: 980, source: 'tai-verified' }),
    mem('explicit', 'Ty takes a daily medicine.', { tier: 'core', updatedAt: 990, category: 'health' }),
    mem('mail', 'Ty got a letter about the lease.', { tier: 'core', updatedAt: 995, sourceRefs: ['mail:abc'] }),
    ...Array.from({ length: 8 }, (_, i) => mem(`filler-${i}`, `Ty keeps spare string set number ${i} in the drawer.`, { tier: 'known', updatedAt: 100 + i })),
  ];
  const got = await aboutHimRecall(undefined, 'turn-r6', list as never);
  assert.ok(got, 'memories of him are supplied');
  assert.deepEqual(got!.full.ids, ['core-new', 'core-old', 'known-new', 'known-mid', 'filler-7', 'filler-6', 'filler-5', 'filler-4'],
    'core first (newest first), then known (newest first); noticed, episode, deleted, verified, explicit-only and mail-derived are left out; at most eight');
  assert.ok(got!.full.ids.length <= ABOUT_HIM_MAX); assert.match(got!.full.text, /upright bass/); assert.ok(got!.compact.ids.length > 0, 'the compact form is packed too'); assert.ok(Number.isFinite(got!.ms));
  assert.equal(await aboutHimRecall(undefined, 'turn-r6b', (async () => [mem('n', 'Ty mentioned a maybe.', { tier: 'noticed' }), mem('e', 'Past talk.', { kind: 'episode' })]) as never), null, 'nothing eligible: null');
  assert.equal(await aboutHimRecall(undefined, 'turn-r6c', (async () => []) as never), null, 'an empty store: null');
  assert.equal(await aboutHimRecall(undefined, 'turn-r6d', (async () => { throw new Error('store down'); }) as never), null, 'a failing list: null, never a throw');
  const ac = new AbortController(); ac.abort();
  assert.equal(await aboutHimRecall(ac.signal, 'turn-r6e', list as never), null, 'a turn already stopped supplies nothing');
});

/* ── R6: the hybrid brain on an about_ty turn ── */
const packed = (n: number): TurnMemory => {
  const hits = Array.from({ length: n }, (_, i) => ({ memory: { id: `ab${i}`, text: `Ty keeps made-up item ${i} on the shelf.`, tier: 'core', kind: 'fact' }, score: 1 })) as never;
  return { full: packMemory(hits, 'full', 'keyword'), compact: packMemory(hits, 'compact', 'keyword'), ms: 3 };
};
await provesAsync({ ...C, id: 'v6886.s5b.r6_an_about_ty_turn_with_no_recalled_memory_is_answered_from_her_memories_of_him_and_recall_that_ran_is_left_alone', sourceRef: 'hybridBrain.ts respond (ownThings && !context.memory → opts.aboutHim), route.memory.aboutHim' }, async () => {
  const calls: Array<{ turnId?: string }> = [];
  const supply = async (_s?: AbortSignal, turnId?: string) => { calls.push({ turnId }); return packed(2); };
  const r = rig({ decide: () => ABOUT_TY, qwen: () => 'You play upright bass.', aboutHim: supply }); await r.ready();
  const a = await r.ask('What do you know about me?');
  assert.equal(calls.length, 1, 'the memory of him was asked for once'); assert.equal(calls[0]!.turnId, 'u1', 'for this turn');
  const seat = r.asked.qwen.at(-1)!.ctx as TaiResponderContext & { memory?: TurnMemory; aboutTy?: boolean };
  assert.equal(seat.memory?.full.ids.length, 2, 'the seat that answers is given those memories'); assert.equal(seat.aboutTy, true);
  assert.deepEqual(a.route.memory, { recalled: 2, basis: 'keyword', ms: 3, aboutHim: true }, 'the route records where they came from and how many');
  assert.equal(a.out, 'You play upright bass.');
  // recall already supplied memory: not called, and the turn's own recall stands
  const r2 = rig({ decide: () => ABOUT_TY, qwen: () => 'ok', aboutHim: supply }); await r2.ready(); calls.length = 0;
  const own = packed(1); await r2.ask('What do you know about me?', { memory: own, recallRan: true });
  assert.equal(calls.length, 0, 'recall had supplied memory: the about-him list is not asked'); assert.equal((r2.asked.qwen.at(-1)!.ctx as { memory?: TurnMemory }).memory, own);
  // not about him
  const r3 = rig({ decide: () => ({ ...ABOUT_TY, about_ty: false }), qwen: () => 'ok', aboutHim: supply }); await r3.ready(); calls.length = 0;
  const general = await r3.ask('What do octopuses eat?'); assert.equal(calls.length, 0, 'a turn the decision does not call about him is not given his memories'); assert.equal(general.route.memory, undefined);
  // about him but a fresh-information turn
  const r4 = rig({ decide: () => ({ ...ABOUT_TY, needs_fresh_information: true }), qwen: () => 'ok', aboutHim: supply }); await r4.ready(); calls.length = 0;
  await r4.ask('What is the news about me?'); assert.equal(calls.length, 0, 'a fresh turn is not an own-things turn');
  // nothing known of him: the seat answers without memory and no memory is recorded
  const r5 = rig({ decide: () => ABOUT_TY, qwen: () => 'I do not know anything yet.', aboutHim: async () => null }); await r5.ready();
  const none = await r5.ask('What do you know about me?');
  assert.equal((r5.asked.qwen.at(-1)!.ctx as { memory?: TurnMemory }).memory, undefined, 'no memory is invented'); assert.equal(none.route.memory, undefined); assert.equal(none.route.ownThings, true);
});

/* ── R6: the carried summary reaches Apple as the note it is ── */
proves({ ...C, id: 'v6886.s5b.r6_a_carried_summary_turn_is_given_as_its_own_text_not_as_ty_said', sourceRef: 'appleBrain.ts appleCatchUpDetail (carried-summary: prefix)' }, () => {
  const SUMMARY = "Earlier conversation (it ended at 10:40 am; TIA's own summary of it, not Ty's words): A search for rye bread flour found nothing; Ty spelled the word out, R-Y-E.";
  const history = [user('carried-summary:first-1', SUMMARY), user('u1', 'I like plain tea.'), said('a1', 'Noted.')];
  const c = appleCatchUpDetail(history, { ids: new Set(), ownReplyAfter: null }, 'now');
  assert.equal(c.lines[0]!.id, 'carried-summary:first-1'); assert.equal(c.lines[0]!.line, SUMMARY, 'the summary is given as its own text');
  assert.ok(!c.lines[0]!.line.startsWith('Ty said:'), 'his words are not made of her summary');
  assert.equal(c.lines[1]!.line, 'Ty said: I like plain tea.', 'an ordinary turn of his is still "Ty said:"');
  assert.equal(c.lines[2]!.line, 'You replied: Noted.');
  const c2 = appleCatchUpDetail([user('summary:not-the-prefix', 'Hello there friend.')], { ids: new Set(), ownReplyAfter: null }, 'now');
  assert.equal(c2.lines[0]!.line, 'Ty said: Hello there friend.', 'only the carried-summary: prefix is read as a summary');
});

/* ── R6: what a summary is told ── */
await provesAsync({ ...C, id: 'v6886.s5b.r6_SUMMARY_NOT_WANTS_is_one_sentence_in_apples_summary_and_the_noticers_episode_summary', sourceRef: 'appleBrain.ts SUMMARY_NOT_WANTS, summarize; scripts/tai-store/noticer.mjs SUMMARY_NOT_WANTS, EPISODE_INSTRUCTIONS, saveEpisode, NOTICE_INSTRUCTIONS' }, async () => {
  assert.equal(SUMMARY_NOT_WANTS, noticer.SUMMARY_NOT_WANTS, 'the launcher’s sentence and the app’s are the same, word for word (a copy that drifts tells the two summaries different things)');
  assert.ok(SUMMARY_NOT_WANTS.length > 40);
  // Apple's summarize prompt carries it
  const sent: Sent = [], brain = createAppleBrain({ invoke: senses(sent), tools: false, sessionPrefix: 'r6s', loadNote: async () => undefined });
  await brain.summarize('Ty: I am looking for rye bread flour.\nTIA: The search found nothing.', new AbortController().signal);
  const d = sent.find(s => s.op === 'decide'); assert.ok(d, 'the summary was asked of Apple’s model');
  assert.ok(String(d!.args.prompt).includes(SUMMARY_NOT_WANTS), 'the prompt carries the sentence'); assert.match(String(d!.args.prompt), /Keep facts Ty stated, open questions and decisions\./, 'and keeps what it already asked for');
  // the noticer's episode summary: instructions and prompt
  assert.ok(noticer.EPISODE_INSTRUCTIONS.includes(noticer.SUMMARY_NOT_WANTS), 'EPISODE_INSTRUCTIONS carries it');
  const seen: Array<{ prompt: string; instructions: string }> = [];
  const decide = async (prompt: string, instructions: string) => { seen.push({ prompt, instructions }); return { values: { summary: 'Ty looked for rye bread flour; the web search found nothing and he spelled the word out.', title: 'Rye flour' } }; };
  const store = { put: () => ({ memory: { id: 'm1' }, duplicate: false }) };
  const session = { sessionId: 'r6-episode', mode: 'qwen-apple', startedAt: 1_700_000_000_000, turns: [
    { role: 'user', text: 'I am looking for rye bread flour near the market, can you search the web for it?' },
    { role: 'assistant', text: 'I searched the web for rye bread flour and found nothing at all.' },
    { role: 'user', text: 'It is spelled R-Y-E, rye, like the grain.' }, { role: 'assistant', text: 'Thanks, I have the spelling now.' }] };
  const saved = await noticer.saveEpisode(session, { decide, store }); assert.equal(saved.saved, true);
  assert.equal(seen.length, 1); assert.ok(seen[0]!.prompt.includes(noticer.SUMMARY_NOT_WANTS), 'the episode prompt carries it'); assert.ok(seen[0]!.instructions.includes(noticer.SUMMARY_NOT_WANTS));
  // the noticer's one-turn call: a correction or a spelled-out word is not a preference (the model decides; the instruction says so)
  assert.match(noticer.NOTICE_INSTRUCTIONS, /correcting a word TIA heard or read wrong, or spelling a word out for her, is not a preference or a fact about him: set keep to false/);
  assert.match(noticer.NOTICE_INSTRUCTIONS, /When unsure, set keep to false\.$/, 'the closing instruction is unchanged');
  const puts: unknown[] = []; const calls: Array<{ prompt: string; instructions: string }> = [];
  const report = await noticer.noticeSession({ sessionId: 'r6-notice', mode: 'qwen-apple', turns: [{ id: 't1', role: 'user', text: 'No, I said rye, I am spelling it for you, R-Y-E, so that you hear it right.' }] },
    { decide: async (prompt: string, instructions: string) => { calls.push({ prompt, instructions }); return { values: { keep: false, text: '', kind: 'note', category: 'other', subject: '' } }; }, store: { put: (m: unknown) => { puts.push(m); return { memory: { id: 'x' }, duplicate: false }; } } });
  assert.equal(calls.length, 1, 'the turn was read'); assert.equal(calls[0]!.instructions, noticer.NOTICE_INSTRUCTIONS); assert.equal(puts.length, 0, 'a model that says keep false keeps nothing'); assert.deepEqual(report.kept, []);
});

/* ── R8: the stage while native apps build ── */
const app = (freshness: string) => ({ freshness, bundle: 'b', bundleId: 'id' });
const status = (o: Partial<Pick<NativeStatus, 'building' | 'mode' | 'platform'>> & { fresh?: Partial<Record<'voice' | 'senses' | 'browser' | 'shape', string>> } = {}): NativeStatus => ({
  mode: 'native', platform: 'darwin', building: false, protocol: '1', receipts: 0, hint: null, ...o,
  build: { voice: app('fresh'), senses: app('fresh'), browser: app('fresh'), shape: app('fresh'), ...Object.fromEntries(Object.entries(o.fresh ?? {}).map(([k, v]) => [k, app(v!)])) },
}) as never as NativeStatus;
proves({ ...C, id: 'v6886.s5b.r8_nativeBuildingLine_says_what_is_building_or_waiting_and_nothing_otherwise', sourceRef: 'nativeBuilding.ts nativeBuildingLine' }, () => {
  assert.equal(nativeBuildingLine(null), null); assert.equal(nativeBuildingLine(undefined), null, 'no status, no line');
  assert.equal(nativeBuildingLine(status()), null, 'nothing building and every app fresh: nothing to say');
  const building = nativeBuildingLine(status({ building: true, fresh: { voice: 'stale', shape: 'missing' } }))!;
  assert.ok(building.includes('LocAI Voice') && building.includes('LocAI Shape'), 'it names the apps that are not fresh'); assert.ok(!building.includes('LocAI Senses') && !building.includes('LocAI Browser'), 'and not the fresh ones');
  assert.match(building, /^Building /, 'a running build says it is building');
  const noneNamed = nativeBuildingLine(status({ building: true }))!; assert.match(noneNamed, /^Building /); assert.ok(!/LocAI (Voice|Senses|Browser|Shape)/.test(noneNamed), 'a build with every app fresh names none');
  const waiting = nativeBuildingLine(status({ fresh: { senses: 'stale' } }))!;
  assert.ok(waiting.includes('LocAI Senses') && !waiting.startsWith('Building '), 'apps waiting to be built, with no build running yet, are named as waiting'); assert.notEqual(waiting, building);
  assert.equal(nativeBuildingLine(status({ mode: 'fixture', building: true, fresh: { voice: 'stale' } })), null, 'the fixture twin builds nothing');
  assert.equal(nativeBuildingLine(status({ platform: 'linux', building: true, fresh: { voice: 'stale' } })), null, 'only a Mac builds the apps');
});
await provesAsync({ ...C, id: 'v6886.s5b.r8_watchNativeBuilding_reads_at_start_polls_while_a_line_shows_reports_changes_only_and_stops', sourceRef: 'nativeBuilding.ts watchNativeBuilding' }, async () => {
  assert.equal(NATIVE_BUILD_POLL_MS, 2000); assert.equal(NATIVE_BUILD_WATCH_MS, 20 * 60_000);
  // building → still building (same line, no second report) → one app left → all fresh (line gone, polling stops)
  const seq = [status({ building: true, fresh: { voice: 'stale', senses: 'stale' } }), status({ building: true, fresh: { voice: 'stale', senses: 'stale' } }), status({ building: true, fresh: { senses: 'stale' } }), status()];
  let reads = 0; const lines: Array<string | null> = [];
  const stop = watchNativeBuilding(l => lines.push(l), { status: async () => seq[Math.min(reads++, seq.length - 1)]!, pollMs: 5 });
  await until(() => lines.length >= 3, 'the line cleared'); await settle(60);
  assert.equal(lines.length, 3, 'onLine only on change: building (two apps), building (one app), then none');
  assert.ok(lines[0]!.includes('LocAI Voice') && lines[0]!.includes('LocAI Senses')); assert.ok(!lines[1]!.includes('LocAI Voice') && lines[1]!.includes('LocAI Senses')); assert.equal(lines[2], null);
  assert.equal(reads, 4, 'it read at start and after each poll while a line showed, and stopped asking once the line was gone'); stop();
  // nothing building at start: one read, one report of null, no polling
  let r2 = 0; const l2: Array<string | null> = [];
  const stop2 = watchNativeBuilding(l => l2.push(l), { status: async () => { r2++; return status(); }, pollMs: 5 }); await settle(60);
  assert.equal(r2, 1, 'no line, no polling'); assert.deepEqual(l2, [null]); stop2();
  // a failing read is no line
  const l3: Array<string | null> = []; const stop3 = watchNativeBuilding(l => l3.push(l), { status: async () => { throw new Error('launcher down'); }, pollMs: 5 }); await settle(40);
  assert.deepEqual(l3, [null], 'a launcher that does not answer shows nothing'); stop3();
  // stop: no further read, no further report
  let r4 = 0; const l4: Array<string | null> = [];
  const stop4 = watchNativeBuilding(l => l4.push(l), { status: async () => { r4++; return status({ building: true, fresh: { voice: 'stale' } }); }, pollMs: 5 });
  await until(() => r4 >= 3, 'it kept polling while a line showed'); stop4(); const at = r4; await settle(60);
  assert.ok(r4 <= at + 1, `no read after stop (${at} → ${r4})`); assert.equal(l4.length, 1, 'one line, reported once, however many polls');
  // watchMs: past it the host stops asking, even with a line still showing
  let clock = 0, r5 = 0; const stop5 = watchNativeBuilding(() => {}, { status: async () => { r5++; clock += 60; return status({ building: true, fresh: { voice: 'stale' } }); }, pollMs: 5, watchMs: 100, now: () => clock });
  await settle(120); assert.equal(r5, 2, 'it stopped asking once the watch time was used up'); stop5();
});

finishEvidenceSuite('v6.8.8.6 session 5B Gate R: her identity and repeats (R2), what she knows about him (R6), the stage while native apps build (R8)');
