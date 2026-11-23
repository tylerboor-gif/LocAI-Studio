// v6.8.8 P1b (item 1) — one Apple session per conversation, with profiles. The real Apple brain (appleBrain.ts) against a
// stand-in LocAI Senses (a fake `invoke` that answers `open` and `respond` as AppleModelModule.swift does), and once
// through the real launcher and the fixture LocAI Senses twin. $0, no model, no network. Swift is not compiled here: what
// LocAI Senses itself does with a profile is proven only on Ty's Mac (stage afm-3 and Checkpoint P).
//
//   · with the profiles open: ONE native session answers light and tool turns; each turn names its profile; the record
//     says the profile, whether it switched and the guardrails; the catch-up text between two sessions is gone;
//   · the same under Permissive (Ty's setting);
//   · when LocAI Senses says the profiles did not open, the two sessions are used and every turn says why;
//   · never a hang: a profile session with no first word inside the bound is closed and the same turn is answered on the
//     two-session path, once;
//   · the light profile's refusal of a tool call runs the turn again in the tool profile;
//   · a switched capability reopens the session and nothing of the conversation is lost.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { createAppleBrain, NO_TOOLS_NEEDED_LINE, PROFILE_FIRST_WORD_MS, profilesNotRunReason } from '../../src/utils/tai/brains/appleBrain';
import { NativeCallError, setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { resetDispatcherForTests, setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import { loadWorkingMode, saveWorkingMode, lastWorkingStateRan, resetWorkingStateForTests } from '../../src/utils/tai/workingMode';
import { resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v688.p1b.one_apple_session_with_profiles', evidence: 'production-behavior' as const };
const PERMISSIVE = 'permissive-content-transformations';
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const settled = async () => { for (let i = 0; i < 60; i++) await wait(2); };

/** The capability inputs: calendar reading armed (so the session declares tools); `armed` false switches that capability off. */
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
let armed = true;
const inputs = () => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming'], permission: { calendar: 'granted' } }), mod('appleModel', { operations: ['respond', 'toolResult'] })] }, voice: { state: 'ready', modules: [] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed }] }, shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false },
  reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': false, 'TAI ChatGPT': false }, navigator: true }) as never;

interface Call { op: string; args: any }
/** A stand-in LocAI Senses. `profiles`: what `open` answers when asked for the profiles ('native', 'not-compiled', or
 *  'omit' for a build that predates them). `hang`: a profile session never gives a chunk (it ends only when cancelled).
 *  `refuse`: the light profile's hook refuses a tool call on a prompt that matches. */
function senses(o: { profiles?: 'native' | 'not-compiled' | 'omit'; hang?: boolean; refuse?: RegExp } = {}) {
  const calls: Call[] = [], sessions = new Map<string, { profiles: boolean; guardrails: string; last: string | null }>();
  const invoke = (async (_app: string, _module: string, op: string, args: any, opts: { signal?: AbortSignal; onChunk?: (c: unknown) => void } = {}) => {
    calls.push({ op, args });
    const receipt = { resultClass: 'ok', osBuild: 'x', ms: 1 };
    if (op === 'availability') return { result: { state: 'available', osBuild: 'x' }, receipt };
    if (op === 'open') {
      const answer = args.profiles === true ? (o.profiles ?? 'native') : 'not-asked', guardrails = args.guardrails ?? 'default';
      sessions.set(args.sessionId, { profiles: answer === 'native', guardrails, last: null });
      return { result: { opened: true, sessionId: args.sessionId, guardrails, workingProfile: answer === 'native' ? 'turn-profiles' : 'prompt-guidance', ...(o.profiles === 'omit' ? {} : { profiles: answer }) }, receipt };
    }
    if (op === 'close') { sessions.delete(args.sessionId); return { result: { closed: true }, receipt }; }
    if (op === 'respond') {
      const s = sessions.get(args.sessionId)!;
      if (s.profiles && o.hang) return new Promise((_res, rej) => { const fail = () => rej(new NativeCallError('cancelled', 'Cancelled.')); if (opts.signal?.aborted) fail(); else opts.signal?.addEventListener('abort', fail, { once: true }); });
      if (s.profiles && args.profile === 'light' && o.refuse?.test(args.prompt)) throw new NativeCallError('profile-tool-refused', 'The light profile refused a tool call.');
      const profileSwitched = s.profiles && s.last != null && s.last !== args.profile;
      if (s.profiles) s.last = args.profile;
      if (args.stream) opts.onChunk?.({ delta: 'ok', chars: 2 });
      return { result: { text: 'ok', ttftMs: 1, totalMs: 2, chars: 2, estTokens: 1, prewarmed: true, turn: 1, compacted: false, overflowEvents: 0, guardrails: s.guardrails, profiles: s.profiles, profile: s.profiles ? args.profile : null, profileSwitched }, receipt };
    }
    return { result: {}, receipt };
  }) as never;
  return { calls, invoke, of: (op: string) => calls.filter(c => c.op === op) };
}

const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 0, updatedAt: 0, revisions: 0 }) as unknown as TaiTurnV1;
const reply = (id: string, text: string, source = 'apple-intelligence') => ({ id, role: 'assistant', responseId: id, source, generatedText: text, delivery: 'heard' }) as unknown as TaiTurnV1;
/** One conversation on a brain: each turn returns what was sent to `respond` (the last attempt and all of them) and the merged route. */
function conversation(brain: ReturnType<typeof createAppleBrain>, s: ReturnType<typeof senses>) {
  const history: TaiTurnV1[] = [];
  const turn = async (id: string, text: string, extra: Record<string, unknown> = {}) => {
    const n = s.calls.length, routes: TaiTurnRoute[] = [];
    const out = await brain.respond(text, { turnIndex: history.length / 2 + 1, currentTurnId: id, history: [...history], onRoute: (r: TaiTurnRoute) => { routes.push(r); }, ...extra } as TaiResponderContext);
    history.push(user(id, text), reply(`${id}-r`, `reply to ${text}`));
    const sent = s.calls.slice(n).filter(c => c.op === 'respond').map(c => c.args as { sessionId: string; prompt: string; profile?: string; stream?: boolean });
    return { out, sent, last: sent.at(-1)!, route: Object.assign({}, ...routes) as TaiTurnRoute, calls: s.calls.slice(n) };
  };
  /** A turn somebody else answered (Qwen), in the shared history only. */
  const elsewhere = (id: string, text: string) => { history.push(user(id, text), reply(`${id}-r`, `Qwen on ${text}`, 'qwen-local')); };
  return { turn, elsewhere, history };
}
const begin = () => { resetDispatcherForTests(); armed = true; setDispatchInputsForTests(inputs); resetWorkingStateForTests(); };
const beforeMode = loadWorkingMode(); saveWorkingMode('auto');

proves({ ...C, id: 'v688.p1b.the_not_run_reasons_name_why', sourceRef: 'appleBrain.ts profilesNotRunReason, PROFILE_FIRST_WORD_MS' }, () => {
  assert.match(profilesNotRunReason('not-compiled'), /did not compile the profiles/);
  assert.match(profilesNotRunReason(undefined), /predates profiles/);
  assert.match(profilesNotRunReason('something-new'), /did not open the profiles \(something-new\)/);
  assert.ok(PROFILE_FIRST_WORD_MS >= 2000 && PROFILE_FIRST_WORD_MS <= 15000, 'a bound well above the measured cold first turn (1,215 ms) and well below a hang');
});

await provesAsync({ ...C, id: 'v688.p1b.one_session_answers_light_and_tool_turns_and_each_turn_names_its_profile', sourceRef: 'appleBrain.ts openNow (profiles, lightInstructions), reply (profile, stream, appleProfile, workingState), noteWorkingState' }, async () => {
  begin();
  const s = senses(), brain = createAppleBrain({ sessionPrefix: 'p1b', tools: true, invoke: s.invoke }), c = conversation(brain, s);
  try {
    await brain.prepare!(new AbortController().signal);
    const opens = s.of('open');
    assert.equal(opens.length, 1, 'prepare opens ONE session: no second light session');
    const open = opens[0]!.args;
    assert.equal(open.profiles, true); assert.ok(open.tools?.length > 0, 'one tool set, declared once');
    assert.ok(String(open.lightInstructions).endsWith(NO_TOOLS_NEEDED_LINE), 'the light profile’s instructions close with the no-tools sentence');
    assert.match(open.instructions, /look things up/); assert.doesNotMatch(open.lightInstructions, /look things up/, 'the light profile is not told it may ask for reads');
    assert.ok(open.lightInstructions.length > NO_TOOLS_NEEDED_LINE.length + 100, 'and carries the persona');
    assert.equal(lastWorkingStateRan(), null, 'no turn has run yet');

    // A tool turn, then light turns: the same session, the profile named each time, always streamed.
    const t1 = await c.turn('u1', 'How does sidechain compression work?');
    assert.equal(t1.last.sessionId, open.sessionId); assert.equal(t1.last.profile, 'tool'); assert.equal(t1.last.stream, true, 'a profile session is asked streamed even with nothing listening');
    assert.deepEqual(t1.route.appleProfile, { session: 'profiles', name: 'tool', switched: false, guardrails: 'default' });
    assert.equal(t1.route.workingState, 'conversation'); assert.equal(lastWorkingStateRan(), 'conversation');
    assert.match(t1.last.prompt, /Working state: conversation\./, 'the working line rides in the prompt');
    const t2 = await c.turn('u2', 'thanks, that helps', { light: true, appleExit: true });
    assert.equal(t2.last.sessionId, open.sessionId, 'the light turn runs in the same session'); assert.equal(t2.last.profile, 'light');
    assert.deepEqual(t2.route.appleProfile, { session: 'profiles', name: 'light', switched: true, guardrails: 'default', handUpOffer: 'prompt' });   // Gate A (item 6): the record now says where the hand-up offer was placed (this stand-in does not take the turn line)
    assert.doesNotMatch(t2.last.prompt, /sidechain|Earlier in this conversation/, 'no catch-up text for a turn this same session answered');
    const t3 = await c.turn('u3', 'nice', { light: true });
    assert.equal(t3.route.appleProfile?.switched, false, 'light after light: no switch'); assert.equal(t3.last.profile, 'light');
    // The working state follows the turn's state (the decision's intent), and the control's store hears of it.
    const t4 = await c.turn('u4', 'Let us lay out the week.', { routeIntent: 'planning' });
    assert.equal(t4.last.profile, 'tool'); assert.equal(t4.route.appleProfile?.switched, true); assert.equal(t4.route.workingState, 'planning'); assert.equal(lastWorkingStateRan(), 'planning');
    assert.doesNotMatch(t4.last.prompt, /Earlier in this conversation/, 'back in the tool profile: nothing re-sent, the session holds every Apple turn');
    // A turn Qwen answered is still caught up, once.
    c.elsewhere('q1', 'Why do minor chords sound sad?');
    const t5 = await c.turn('u5', 'ok', { light: true });
    // v6.8.8 close (F14): the catch-up says Ty's lines as "Ty said:" and hers as "You replied:" (was "Ty:" and "TIA:", a script
    // Apple went on with under her name: run c's reply began "TIA:").
    assert.match(t5.last.prompt, /Ty said: Why do minor chords sound sad\?\nYou replied: Qwen on Why do minor chords/, 'a turn another brain answered is supplied');
    const t6 = await c.turn('u6', 'How does a gate differ from an expander?');
    assert.doesNotMatch(t6.last.prompt, /minor chords/, 'and not supplied a second time, in either profile');
    await settled();
    assert.equal(s.of('open').length, 1, 'still one session'); assert.equal(s.calls.some(x => /-light-/.test(String(x.args?.sessionId ?? ''))), false, 'no light session was ever opened');
    assert.deepEqual([...new Set(s.of('respond').map(x => x.args.sessionId))], [open.sessionId]);
  } finally { await brain.close!(); }
});

await provesAsync({ ...C, id: 'v688.p1b.the_profiles_run_under_permissive_and_the_record_says_so', sourceRef: 'appleBrain.ts openNow (guardrails + profiles), reply appleProfile.guardrails (as LocAI Senses reported)' }, async () => {
  begin();
  const s = senses(), brain = createAppleBrain({ sessionPrefix: 'p1b-perm', tools: true, invoke: s.invoke, config: () => ({ temperature: null, maxTokens: null, guardrails: PERMISSIVE }) }), c = conversation(brain, s);
  try {
    await brain.prepare!(new AbortController().signal);
    assert.equal(s.of('open').length, 1); assert.equal(s.of('open')[0]!.args.guardrails, PERMISSIVE); assert.equal(s.of('open')[0]!.args.profiles, true, 'Ty’s setting: the profiles are asked for all the same');
    const light = await c.turn('u1', 'that was a damn good take', { light: true });
    assert.deepEqual(light.route.appleProfile, { session: 'profiles', name: 'light', switched: false, guardrails: PERMISSIVE });
    const tool = await c.turn('u2', 'How does sidechain compression work?');
    assert.deepEqual(tool.route.appleProfile, { session: 'profiles', name: 'tool', switched: true, guardrails: PERMISSIVE });
    assert.equal(tool.last.sessionId, light.last.sessionId);
  } finally { await brain.close!(); }
});

await provesAsync({ ...C, id: 'v688.p1b.when_the_profiles_did_not_open_the_two_sessions_run_and_every_turn_says_why', sourceRef: 'appleBrain.ts openNow: s.profiles = LocAI Senses said "native"; profilesNotRun; separateLight' }, async () => {
  for (const [answer, why] of [['not-compiled', /did not compile the profiles/], ['omit', /predates profiles/]] as const) {
    begin();
    const s = senses({ profiles: answer }), brain = createAppleBrain({ sessionPrefix: `p1b-${answer}`, tools: true, invoke: s.invoke }), c = conversation(brain, s);
    try {
      await brain.prepare!(new AbortController().signal);
      const opens = s.of('open');
      assert.equal(opens.length, 2, `${answer}: the tool session and the light session, as before`);
      const toolS = opens.find(x => !/-light-/.test(x.args.sessionId))!, lightS = opens.find(x => /-light-/.test(x.args.sessionId))!;
      assert.equal(toolS.args.profiles, true, 'asked'); assert.equal(lightS.args.tools, undefined);
      const t1 = await c.turn('u1', 'How does sidechain compression work?');
      assert.equal(t1.last.sessionId, toolS.args.sessionId); assert.equal(t1.last.profile, undefined, 'no profile is named to a session without them');
      assert.equal(t1.route.appleProfile?.session, 'sessions'); assert.equal(t1.route.appleProfile?.name, 'tool'); assert.match(String(t1.route.appleProfile?.notRun), why);
      const t2 = await c.turn('u2', 'thanks, that helps', { light: true });
      assert.equal(t2.last.sessionId, lightS.args.sessionId, 'a light turn runs on the tool-less session');
      assert.equal(t2.route.appleProfile?.session, 'sessions'); assert.equal(t2.route.appleProfile?.name, 'light'); assert.equal(t2.route.appleProfile?.switched, true); assert.match(String(t2.route.appleProfile?.notRun), why);
      assert.match(t2.last.prompt, /Ty said: How does sidechain compression work\?/, 'the two sessions still catch each other up');
    } finally { await brain.close!(); }
  }
});

await provesAsync({ ...C, id: 'v688.p1b.a_silent_profile_session_falls_back_once_and_the_same_turn_is_answered', sourceRef: 'appleBrain.ts reply: watchdog (profileFirstWordMs) → profilesStopped, closeSlot(main), reply(afterProfileFault)' }, async () => {
  begin();
  const s = senses({ hang: true }), brain = createAppleBrain({ sessionPrefix: 'p1b-hang', tools: true, invoke: s.invoke, profileFirstWordMs: 60 }), c = conversation(brain, s);
  try {
    await brain.prepare!(new AbortController().signal);
    const first = s.of('open')[0]!.args.sessionId as string;
    const heard: string[] = [], t0 = Date.now();
    const t1 = await c.turn('u1', 'thanks, that helps', { light: true, onText: (d: string) => { heard.push(d); } });
    assert.ok(Date.now() - t0 < 3000, 'never a hang: the turn ended'); assert.equal(t1.out, 'ok', 'the SAME turn was answered'); assert.equal(heard.join(''), 'ok');
    assert.equal(t1.sent.length, 2, 'one silent attempt, one answer'); assert.equal(t1.sent[0]!.sessionId, first); assert.equal(t1.sent[0]!.profile, 'light');
    assert.notEqual(t1.sent[1]!.sessionId, first); assert.equal(t1.sent[1]!.profile, undefined, 'answered on the two-session path');
    assert.ok(t1.calls.some(x => x.op === 'close' && x.args.sessionId === first), 'the silent session was closed');
    assert.equal(t1.route.appleProfile?.session, 'sessions'); assert.match(String(t1.route.appleProfile?.notRun), /gave no first word within/);
    // Later turns: no profile session is asked for again in this conversation, and the record keeps saying why.
    const t2 = await c.turn('u2', 'How does sidechain compression work?');
    assert.equal(t2.sent.length, 1); assert.equal(t2.last.profile, undefined); assert.equal(t2.route.appleProfile?.session, 'sessions'); assert.match(String(t2.route.appleProfile?.notRun), /gave no first word within/);
    assert.match(t2.last.prompt, /Ty said: thanks, that helps/, 'the conversation went on: the new session is caught up from the shared history');
    const t3 = await c.turn('u3', 'nice', { light: true });
    assert.equal(t3.sent.length, 1);
    await settled();
    assert.deepEqual(s.of('open').slice(1).map(x => x.args.profiles), s.of('open').slice(1).map(() => undefined), 'it happened once: later opens do not ask for the profiles');
    assert.equal(s.of('respond').filter(x => x.args.profile).length, 1, 'one attempt on a profile session in all');
  } finally { await brain.close!(); }
});

await provesAsync({ ...C, id: 'v688.p1b.a_tool_call_the_light_profile_refuses_runs_the_turn_again_in_the_tool_profile', sourceRef: 'appleBrain.ts reply: NativeCallError profile-tool-refused → reply({ toolProfile: true }); appleProfile.lightRefusedATool' }, async () => {
  begin();
  const s = senses({ refuse: /read my calendar/ }), brain = createAppleBrain({ sessionPrefix: 'p1b-refuse', tools: true, invoke: s.invoke }), c = conversation(brain, s);
  try {
    await brain.prepare!(new AbortController().signal);
    const t1 = await c.turn('u1', 'ok, read my calendar then', { light: true });
    assert.deepEqual(t1.sent.map(x => x.profile), ['light', 'tool'], 'refused in the light profile, run again in the tool profile');
    assert.equal(t1.sent[0]!.sessionId, t1.sent[1]!.sessionId, 'the same session');
    assert.equal(t1.out, 'ok'); assert.equal(t1.route.appleProfile?.name, 'tool'); assert.equal(t1.route.appleProfile?.lightRefusedATool, true);
    assert.match(t1.sent[1]!.prompt, /Right now it is/, 'as a tool turn: the full prompt');
    // An ordinary light turn afterwards is light again, with no rerun.
    const t2 = await c.turn('u2', 'thanks', { light: true });
    assert.deepEqual(t2.sent.map(x => x.profile), ['light']); assert.equal(t2.route.appleProfile?.lightRefusedATool, undefined);
  } finally { await brain.close!(); }
});

await provesAsync({ ...C, id: 'v688.p1b.a_switched_capability_reopens_the_session_and_nothing_is_lost', sourceRef: 'appleBrain.ts settle/openNow (tools.hash changed → reopen with the profiles); appleCatchUpDetail from the shared history' }, async () => {
  begin();
  const s = senses(), brain = createAppleBrain({ sessionPrefix: 'p1b-switch', tools: true, invoke: s.invoke }), c = conversation(brain, s);
  try {
    await brain.prepare!(new AbortController().signal);
    const first = s.of('open')[0]!.args;
    await c.turn('u1', 'My locker number is 4721.'); await c.turn('u2', 'thanks', { light: true });
    armed = false;   // Ty switches calendar reading off
    const t3 = await c.turn('u3', 'And a limiter?'); await settled();
    const opens = s.of('open');
    assert.equal(opens.length, 2, 'the changed tool set reopened the session, once');
    const next = opens.at(-1)!.args;
    assert.notEqual(next.sessionId, first.sessionId); assert.equal(next.profiles, true, 'again with the profiles'); assert.notDeepEqual(next.tools ?? [], first.tools);
    assert.ok(s.calls.some(x => x.op === 'close' && x.args.sessionId === first.sessionId), 'the old session was closed');
    // The first turn on the new session is caught up from the shared history: nothing of the conversation is lost.
    assert.equal(t3.last.sessionId, next.sessionId); assert.equal(t3.route.appleProfile?.session, 'profiles');
    assert.match(t3.last.prompt, /Ty said: My locker number is 4721\.\nYou replied: reply to My locker number is 4721\.\nTy said: thanks/, 'the new session is caught up: nothing is lost');
    // And once is enough: the next turn, in the other profile of that session, is sent none of it again.
    const t4 = await c.turn('u4', 'What was my locker number?', { light: true });
    assert.equal(t4.last.sessionId, next.sessionId); assert.equal(t4.last.profile, 'light'); assert.equal(t4.route.appleProfile?.session, 'profiles');
    assert.doesNotMatch(t4.last.prompt, /Earlier in this conversation|4721/, 'the session already holds it');
  } finally { await brain.close!(); }
});

/* Once through the real launcher and the fixture LocAI Senses twin (scripts/tai-native/fixture-broker.mjs mirrors
   AppleModelModule.swift's open/respond for the profiles): the arguments survive the bridge, the twin opens the profiles,
   and its light profile refuses a tool call so the turn runs again in the tool profile, where the dispatcher answers. */
{
  const realFetch = globalThis.fetch;
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k] });
  const server = createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
    if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  try {
    await provesAsync({ ...C, id: 'v688.p1b.through_the_launcher_the_twin_opens_the_profiles_and_its_light_profile_refuses_a_tool', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleBrain(tools) → launcher → fixture appleModel open { profiles } / respond { profile } → profile-tool-refused → tool profile → dispatcher' }, async () => {
      resetDispatcherForTests(); resetShortcutPrefsForTests(); resetWorkingStateForTests();
      const brain = createAppleBrain({ sessionPrefix: 'p1b-twin', tools: true });
      await brain.prepare!(new AbortController().signal);
      assert.ok(brain.toolNames().includes('projects_files_list'), 'the session declares a read tool');
      const routes: TaiTurnRoute[] = [];
      const plain = await brain.respond('thanks, that helps', { turnIndex: 1, currentTurnId: 'tw1', light: true, onRoute: (r: TaiTurnRoute) => { routes.push(r); } } as TaiResponderContext);
      assert.match(plain, /Apple fixture reply/);
      assert.deepEqual(Object.assign({}, ...routes).appleProfile, { session: 'profiles', name: 'light', switched: false, guardrails: 'default' }, 'the twin opened the profiles and ran the light one');
      routes.length = 0;
      const again = await brain.respond('TOOLCALL:projects_files_list{"project":"Meetings"}', { turnIndex: 2, currentTurnId: 'tw2', light: true, onRoute: (r: TaiTurnRoute) => { routes.push(r); } } as TaiResponderContext);
      const route = Object.assign({}, ...routes) as TaiTurnRoute;
      assert.match(again, /Apple fixture reply/, 'the turn was answered');
      assert.equal(route.appleProfile?.name, 'tool'); assert.equal(route.appleProfile?.lightRefusedATool, true); assert.equal(route.appleProfile?.switched, true);
      assert.equal(route.tools?.length, 1, 'in the tool profile the call reached LocAI (the dispatcher or the turn’s own rule answered it)');
      await brain.close!();
    });
  } finally { setNativeTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); }
}

saveWorkingMode(beforeMode);
finishEvidenceSuite('v6.8.8 P1b — one Apple session with a light and a tool profile · real Apple brain, stand-in LocAI Senses and the fixture twin · $0');
