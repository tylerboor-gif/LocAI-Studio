// v6.8.8.8 session 7B, Gate F (tests/ side): the read finished. Real router/commandRead.ts (playDeclaredValues, playNameCheck,
// namesBrowserOrEngine, browserPlayCheck, confirmQuestion, CONFIRM_INSTRUCTIONS, actWords, confirmPrompt, batchOf, firstBatchOf,
// askToolsBy, readCommand for all eight forms, FORM_PARTS), mac/macCommand.ts (SEARCH_ENGINES), mac/commands.ts (browserTarget),
// router/router.ts (readCommandsFirst, createTypedRouter, prewarmCommandRead, appleCommandAsk, appleCommandAskTools) and, for the seam
// (rule 22), the fixture broker over its real socket: the app's own askers are not replaced; only the launcher's fetch is, by a
// bridge to the broker, which refuses what Apple's `decide` and tool limits would refuse. The stand-in now runs a turn's tool calls
// at once and puts batchCount and batchIndex on each (behave apple-no-tool-batch and apple-no-tool-order: none). Made-up sentences,
// songs, apps and browsers (none from scripts/probe/command-samples*.json); a made-up clock; no model, no network. $0.
// Proves: F1 a play whose name is only the play tool's own values (its app and what_is choices) is no command, whatever the
// plural or the case, while a real name with what_is unsure stays one; F2 a play or media command in a sentence that names one of
// his browsers (its own name: "Chrome" for Google Chrome) or an engine (YouTube, also said as two words) with no browser command
// beside it is no command, a pair with a browser command is left as read, and the runner builds YouTube's results address;
// F3 at the engine's seam the second opinion LocAI Senses receives carries CONFIRM_INSTRUCTIONS and a prompt with his message and
// "Proposed action: ...", after the reader and the checks; a no or anything but yes leaves no command, tried null, and the turn goes
// on; prewarmCommandRead prewarms the yes or no's instructions and CONFIRM_INSTRUCTIONS once each (a failed one is asked again), and
// a read does it; F4 through the broker a two-call batch with firstBatch ends at the batch with no toolResult sent and the calls
// carry their batch, readCommand puts them in the model's order (trace.batch 'batch'); with apple-no-tool-batch the read keeps the
// whole way (every call answered, the reply waited for, trace.batch 'before'); a call of a later round and a third call are not
// taken by a batch form; F5 FORM_PARTS for all eight.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { COMMAND_READ_CANDIDATES, FORM_PARTS, CONFIRM_INSTRUCTIONS, READ_KINDS, TOOLS_INSTRUCTIONS, actQuestionLean, actWords, askToolsBy, batchOf, browserPlayCheck, commandTools, confirmPrompt, confirmQuestion, firstBatchOf,
  namesBrowserOrEngine, playDeclaredValues, playNameCheck, readCommand, type CommandAsk, type CommandAskTools, type CommandToolCall, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, readCommandsFirst, prewarmCommandRead, resetCommandReadPrewarmForTests, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { SEARCH_ENGINES, type MacCommand } from '../../src/utils/tai/mac/macCommand';
import { browserTarget } from '../../src/utils/tai/mac/commands';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
type Call = { name: string; arguments: Values };
const BROWSERS = ['Safari', 'Google Chrome', 'Firefox'], NAMES = ['Lamp Night', 'Fan Day'];
const CHOICES: ReadChoices = { shortcuts: NAMES, browsers: BROWSERS };
const clock = () => { let t = 1000; return () => (t += 7); };   // a made-up clock: every reading of it moves 7 ms
const play = (what: string, whatIs: 'artist' | 'album' | 'song' | 'playlist' | 'unsure' = 'unsure', app: 'music' | 'spotify' = 'music'): MacCommand => ({ kind: 'play', app, what, whatIs });
const pause: MacCommand = { kind: 'media', app: 'music', action: 'pause' };
const searchIn = (target: string, browser: string | null, engine: string | null = null): MacCommand => ({ kind: 'browser', browser, action: 'search', target, engine });
const playCall = (what: string, what_is = 'unsure'): Call => ({ name: 'play', arguments: { what, what_is } });
const appOf = (target: string): Call => ({ name: 'open', arguments: { which: 'app', target, browser: 'default' } });
const TIMER_5: Call = { name: 'timer', arguments: { action: 'set', amount: '5', unit: 'minutes' } }, PAUSE_CALL: Call = { name: 'media', arguments: { action: 'pause', app: 'music' } };
const yes: CommandAsk = async (_i, schema) => ({ values: schema.name === 'TaiMacCommandAct' ? { act: true } : { asks: true }, ms: 1 });
/** A read of a made-up sentence by `form`, the reader's calls as given (in the model's own order, each with its batch). */
const readBy = (said: string, calls: Call[], form: (typeof COMMAND_READ_CANDIDATES)[number] = 'simple', choices: ReadChoices = CHOICES) =>
  readCommand(said, { candidate: form, ask: yes, askTools: (async () => ({ calls: calls.map((c, i) => ({ ...c, batchCount: calls.length, batchIndex: i })), ms: 3, order: 'model' as const })) as CommandAskTools, choices, now: clock() });

/* ── F5: the eight forms are three parts ── */
proves({ ...C, id: 'v6888.s7b.f5.FORM_PARTS_names_the_three_parts_of_each_of_the_eight_forms', sourceRef: 'router/commandRead.ts COMMAND_READ_CANDIDATES, FORM_PARTS' }, () => {
  assert.deepEqual([...COMMAND_READ_CANDIDATES], ['simple', 'simpleRequired', 'simpleBatch', 'simpleRequiredBatch', 'confirm', 'confirmRequired', 'confirmBatch', 'confirmRequiredBatch']);
  assert.deepEqual(FORM_PARTS, {
    simple: { required: false, confirm: false, batch: false }, simpleRequired: { required: true, confirm: false, batch: false },
    simpleBatch: { required: false, confirm: false, batch: true }, simpleRequiredBatch: { required: true, confirm: false, batch: true },
    confirm: { required: false, confirm: true, batch: false }, confirmRequired: { required: true, confirm: true, batch: false },
    confirmBatch: { required: false, confirm: true, batch: true }, confirmRequiredBatch: { required: true, confirm: true, batch: true } });
  assert.ok(Object.isFrozen(FORM_PARTS) && COMMAND_READ_CANDIDATES.every(f => Object.isFrozen(FORM_PARTS[f])), 'pure data');
  for (const gone of ['strict', 'strictRequired']) assert.ok(!(gone in FORM_PARTS), `${gone} is gone`);
});

/* ── F1: a play named by the play tool's own values is no command ── */
proves({ ...C, id: 'v6888.s7b.f1.a_play_whose_name_is_only_the_play_tools_own_values_is_refused_and_a_real_name_with_unsure_is_kept', sourceRef: 'router/commandRead.ts playDeclaredValues, playNameCheck' }, () => {
  const values = playDeclaredValues(CHOICES); assert.deepEqual([...new Set(values)].sort(), ['album', 'artist', 'music', 'playlist', 'song', 'spotify', 'unsure'], 'read from the tool\'s own declaration (app and what_is choices)');
  assert.deepEqual(playDeclaredValues({}), values, 'the same without his shortcuts or browsers');
  for (const name of ['playlist', 'music', 'Music', 'PLAYLIST', 'playlists', 'song', 'spotify', 'music playlist', 'Spotify song', 'artist album', 'unsure']) assert.match(String(playNameCheck(play(name), CHOICES)), /is one of the play tool's own values/, `${name} is refused`);
  assert.equal(playNameCheck(play('playlist'), CHOICES), 'the play\'s name "playlist" is one of the play tool\'s own values', 'and says which name');
  for (const name of ['Harbor Lantern', 'Music Box Harbor', 'Lantern Choir', 'playlist of lanterns', 'songbird']) assert.equal(playNameCheck(play(name, 'unsure'), CHOICES), null, `${name} is a name`);
  assert.equal(playNameCheck(play('Harbor Lantern', 'unsure'), CHOICES), null, 'what_is unsure with a real name is kept'); assert.equal(playNameCheck(play('', 'unsure'), CHOICES), null, 'no words: nothing to refuse here (the reading itself is refused earlier)');
  assert.equal(playNameCheck(pause, CHOICES), null, 'only a play'); assert.equal(playNameCheck({ kind: 'open_app', name: 'music' }, CHOICES), null, 'an app named music is not a play');
});

await provesAsync({ ...C, id: 'v6888.s7b.f1.through_the_read_a_play_of_playlist_or_music_is_no_command_and_says_why_and_a_real_name_acts', sourceRef: 'router/commandRead.ts settle (playNameCheck after groundCheck), checkedLine' }, async () => {
  for (const [said, what] of [['Play a playlist.', 'playlist'], ['Play some music for me.', 'music'], ['Put on a song, any song.', 'song']] as const) {
    for (const form of ['simple', 'confirm', 'simpleBatch'] as const) {
      const r = await readBy(said, [playCall(what)], form); assert.deepEqual(r.commands, [], `${form}: ${what}`); assert.equal(r.trace.why, `check: the play's name "${what}" is one of the play tool's own values`); assert.match(String(r.tried), /did not do it: the play's name/); assert.equal(r.first, 'play', 'what it named is kept'); assert.equal(r.confirm, undefined, 'no command: no second opinion is asked');
    }
  }
  const ok = await readBy('Play Harbor Lantern.', [playCall('Harbor Lantern')], 'confirm'); assert.deepEqual(ok.commands, [{ kind: 'play', app: 'music', what: 'Harbor Lantern', whatIs: 'unsure' }]); assert.equal(ok.tried, null);
  // a pair: one refused play holds both back
  const pair = await readBy('Open Notes and play music.', [appOf('Notes'), playCall('music')]); assert.deepEqual(pair.commands, []); assert.match(String(pair.trace.why), /^check: the play's name "music"/);
});

/* ── F2: a play or media command naming a browser or an engine with no browser command is refused ── */
proves({ ...C, id: 'v6888.s7b.f2.namesBrowserOrEngine_finds_one_of_his_browsers_by_its_own_name_or_an_engine_in_one_to_three_words', sourceRef: 'router/commandRead.ts namesBrowserOrEngine; mac/macCommand.ts SEARCH_ENGINES, engineKey' }, () => {
  assert.equal(namesBrowserOrEngine('Play it in Chrome.', BROWSERS), 'Google Chrome', 'the last word of the browser\'s name'); assert.equal(namesBrowserOrEngine('Play it in safari please', BROWSERS), 'Safari');
  assert.equal(namesBrowserOrEngine('Play it in Chrome.', []), null, 'a browser he does not have is no browser'); assert.equal(namesBrowserOrEngine('Play it in Firefox.', ['Safari']), null);
  assert.equal(namesBrowserOrEngine('Go to YouTube and play it.', []), 'YouTube'); assert.equal(namesBrowserOrEngine('Go to you tube and play it.', []), 'YouTube', 'an engine said as two words');
  assert.equal(namesBrowserOrEngine('Play it on duck duck go.', []), 'DuckDuckGo', 'as three'); assert.equal(namesBrowserOrEngine('Try google.', []), 'Google');
  assert.equal(namesBrowserOrEngine('Play Harbor Lantern.', BROWSERS), null); assert.equal(namesBrowserOrEngine('', BROWSERS), null);
  assert.equal(namesBrowserOrEngine('Play Harbor Lantern on a tube of paint.', []), null, 'words that only come near an engine\'s name are not one');
});

proves({ ...C, id: 'v6888.s7b.f2.browserPlayCheck_refuses_a_play_or_media_command_in_a_sentence_naming_a_browser_or_engine_and_leaves_a_pair_with_a_browser_command', sourceRef: 'router/commandRead.ts browserPlayCheck' }, () => {
  const p = play('Harbor Lantern', 'song');
  for (const said of ['Open Chrome and play Harbor Lantern.', 'Go to YouTube and play Harbor Lantern.', 'Go to you tube and play Harbor Lantern.', 'Play Harbor Lantern in Safari.']) assert.match(String(browserPlayCheck(p, [p], said, CHOICES)), /^his sentence names (Google Chrome|YouTube|Safari), and nothing was read for it$/, said);
  assert.equal(browserPlayCheck(p, [p], 'Play Harbor Lantern.', CHOICES), null, 'no browser or engine named'); assert.match(String(browserPlayCheck(pause, [pause], 'Pause the music in Safari.', CHOICES)), /^his sentence names Safari/, 'a media control too');
  const b = searchIn('harbor lantern', 'Safari', 'YouTube');
  assert.equal(browserPlayCheck(p, [b, p], 'Search YouTube in Safari for harbor lantern, then play Harbor Lantern.', CHOICES), null, 'a browser command beside it: left as read'); assert.equal(browserPlayCheck(pause, [pause, b], 'Pause, then search YouTube in Safari.', CHOICES), null);
  assert.equal(browserPlayCheck(b, [b], 'Search YouTube in Safari for harbor lantern.', CHOICES), null, 'only a play or a media command'); assert.equal(browserPlayCheck({ kind: 'open_app', name: 'Safari' }, [], 'Open Safari.', CHOICES), null);
  assert.equal(browserPlayCheck(p, [p], 'Open Chrome and play Harbor Lantern.', { shortcuts: NAMES }), null, 'with no browsers on this Mac, a browser word is not one');
});

await provesAsync({ ...C, id: 'v6888.s7b.f2.through_the_read_a_play_naming_a_browser_is_no_command_a_browser_and_play_pair_acts_and_youtube_is_an_engine', sourceRef: 'router/commandRead.ts settle (browserPlayCheck); mac/macCommand.ts SEARCH_ENGINES.youtube; mac/commands.ts browserTarget' }, async () => {
  const said = 'Open Chrome and play Harbor Lantern.';
  for (const form of ['simple', 'confirm', 'simpleRequiredBatch'] as const) { const r = await readBy(said, [playCall('Harbor Lantern', 'song')], form); assert.deepEqual(r.commands, [], `${form}: no command`); assert.equal(r.trace.why, 'check: his sentence names Google Chrome, and nothing was read for it'); assert.match(String(r.tried), /did not do it: his sentence names Google Chrome/); }
  const youtube = await readBy('Go to you tube and play Harbor Lantern.', [playCall('Harbor Lantern', 'song')]); assert.deepEqual(youtube.commands, [], 'an engine said by words'); assert.match(String(youtube.trace.why), /names YouTube/);
  const media = await readBy('Pause the music in Safari.', [PAUSE_CALL]); assert.deepEqual(media.commands, []);
  // the pair: a search in a browser and a play, in his order, is left as read
  const pair = await readBy('Search YouTube in Safari for harbor lantern, then play Harbor Lantern.', [{ name: 'open', arguments: { which: 'search', target: 'harbor lantern', browser: 'Safari', engine: 'YouTube' } }, playCall('Harbor Lantern', 'song')]);
  assert.deepEqual(pair.commands.map(c => c.kind), ['browser', 'play'], 'the pair acts'); assert.equal(pair.tried, null);
  // YouTube is an engine every brain can search
  assert.deepEqual(SEARCH_ENGINES.youtube, { name: 'YouTube', url: 'https://www.youtube.com/results?search_query=' });
  assert.deepEqual(browserTarget(searchIn('harbor lantern', null, 'YouTube') as never), { url: 'https://www.youtube.com/results?search_query=harbor%20lantern', what: 'YouTube for “harbor lantern”', note: null }, 'the runner builds the results address');
});

/* ── the engine's seam (rule 22): the app's own askers, the launcher's fetch bridged to the fixture broker ── */
interface Seen { module: string; op: string; args: Record<string, any> }
/** A launcher stand-in: the app's own nativeInvoke goes to a bridge that hands every call to the fixture broker over its real socket. `confirm`: what its model says to the second opinion (the broker's has no opinion about a made-up sentence). */
async function broker(o: { behave?: string[]; confirm?: unknown } = {}) {
  const behave = o.behave ?? [];
  const sup = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', ...(behave.length ? { fixtureArgs: ['--behave', behave.join(',')] } : {}), backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000, log: () => {} });
  await sup.ensure('senses'); const seen: Seen[] = [], enc = new TextEncoder();
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    if (String(url).replace(/^\/launcher/, '') !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    const body = JSON.parse(String(init?.body ?? '{}')); seen.push({ module: body.module, op: body.op, args: body.args });
    const stream = new ReadableStream<Uint8Array>({ start(controller) {
      const send = (x: unknown) => controller.enqueue(enc.encode(`${JSON.stringify(x)}\n`));
      sup.invoke(body.app ?? 'senses', body.module, body.op, body.args, { deadlineMs: body.deadlineMs, onChunk: (chunk: unknown, seq: number) => send({ t: 'stream', seq, chunk }) })
        .then((r: { result: any }) => {
          const name = body.op === 'decide' ? body.args?.schema?.name : null;
          const result = name === 'TaiMacCommandAct' ? { ...r.result, values: { act: true } } : name === 'TaiMacCommandConfirm' ? { ...r.result, values: { asks: o.confirm === undefined ? true : o.confirm } } : r.result;
          send({ t: 'result', result, receipt: { callId: 'c', ms: 1 } }); controller.close();
        })
        .catch((e: { code?: string; message?: string }) => { send({ t: 'error', code: e.code ?? 'error', message: e.message ?? 'failed' }); controller.close(); });
    } });
    return new Response(stream);
  }) as typeof fetch);
  return { seen, close: async () => { setNativeTransportForTests(null); await sup.shutdown(); } };
}
const marker = (s: string, ...calls: Call[]) => `${s} ${calls.map(c => `TOOLCALL:${c.name}${JSON.stringify(c.arguments)}`).join(' ')}`;
const common = { kinds: () => READ_KINDS, shortcutNames: () => NAMES, browserNames: () => BROWSERS, appFound: () => true, timersRunning: () => 1, shortcutWords: () => ({}), prewarm: () => undefined, now: clock() };

/* ── F3: the second opinion at the engine's seam ── */
proves({ ...C, id: 'v6888.s7b.f3.the_second_opinion_is_one_boolean_on_one_fixed_text_and_the_act_is_put_in_words_by_locai', sourceRef: 'router/commandRead.ts confirmQuestion, CONFIRM_INSTRUCTIONS, actWords, confirmPrompt' }, () => {
  const q = confirmQuestion(); assert.equal(q.instructions, CONFIRM_INSTRUCTIONS); assert.equal(q.schema.name, 'TaiMacCommandConfirm'); assert.deepEqual((q.schema.fields as unknown as Array<{ name: string; kind: string }>).map(f => [f.name, f.kind]), [['asks', 'boolean']]); assert.equal(decideSchemaProblem(q.schema as never), null);
  assert.equal(confirmQuestion().instructions, confirmQuestion().instructions, 'the same text every time (it is prewarmed once)'); assert.doesNotMatch(CONFIRM_INSTRUCTIONS, /Harbor|Lantern/, 'no sentence of his is in it'); assert.notEqual(CONFIRM_INSTRUCTIONS, actQuestionLean().instructions);
  const words: Array<[MacCommand, string]> = [[{ kind: 'open_app', name: 'Notes' }, 'open Notes'], [pause, 'pause in Music'], [{ kind: 'media', app: 'spotify', action: 'next' }, 'go on to the next track in Spotify'], [play('Harbor Lantern', 'song', 'spotify'), 'play Harbor Lantern in Spotify'],
    [{ kind: 'shortcut', name: 'Lamp Night', input: null }, 'run shortcut Lamp Night'], [{ kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: null }, 'set a timer for 5 minutes'], [{ kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: 'tea' }, 'set a timer for 5 minutes for tea'],
    [{ kind: 'cancel_timer', label: 'tea' }, 'cancel the tea timer'], [{ kind: 'cancel_timer', label: null }, 'cancel his timer'], [{ kind: 'time_left' }, 'say how long is left on his timer'],
    [searchIn('desk lamps', 'Safari', 'Google'), 'search Google for desk lamps in Safari'], [searchIn('desk lamps', null), 'search the web for desk lamps in his browser'], [{ kind: 'browser', browser: null, action: 'open', target: 'example.org', engine: null }, 'open example.org in his browser'],
    [{ kind: 'add_event', said: 'x' }, 'add an event to his calendar'], [{ kind: 'add_reminder', said: 'x' }, 'add a reminder']];
  for (const [cmd, w] of words) assert.equal(actWords(cmd), w);
  assert.equal(confirmPrompt('Open Notes then pause.', [{ kind: 'open_app', name: 'Notes' }, pause]), "Ty's message: Open Notes then pause.\nProposed action: open Notes, then pause in Music.", 'two commands in his order');
});

await provesAsync({ ...C, id: 'v6888.s7b.f3.locai_senses_receives_the_second_opinion_with_the_fixed_instructions_and_his_message_with_the_proposed_action_after_the_reader', sourceRef: 'router/router.ts readCommandsFirst → appleCommandAsk (prompt), appleCommandAskTools → nativeInvoke senses appleModel decide, open, respond; fixture-broker.mjs appleModel' }, async () => {
  const b = await broker();
  try {
    const sentence = 'Please set a timer.', prompt = marker(sentence, TIMER_5);
    const r = await readCommandsFirst(prompt, undefined, { ...common, commandRead: () => 'confirm' });
    const ops = b.seen.filter(s => s.module === 'appleModel').map(s => s.op === 'decide' ? `decide:${s.args.schema.name}` : s.op);
    assert.deepEqual(ops, ['decide:TaiMacCommandAct', 'open', 'respond', 'toolResult', 'close', 'decide:TaiMacCommandConfirm'], 'the yes or no, the reader, then the second opinion on the act (after the reader and the checks)');
    const [lean, conf] = b.seen.filter(s => s.op === 'decide');
    assert.equal(lean!.args.instructions, actQuestionLean(NAMES).instructions); assert.match(String(lean!.args.prompt), /Please set a timer/, 'the yes or no is asked of his message');
    assert.equal(conf!.args.instructions, CONFIRM_INSTRUCTIONS, 'the second opinion\'s instructions are the one fixed text'); assert.deepEqual(conf!.args.schema, JSON.parse(JSON.stringify(confirmQuestion().schema))); assert.equal(conf!.args.temperature, 0); assert.equal(decideSchemaProblem(conf!.args.schema), null, 'a schema the real gate takes (the broker did not refuse it)');
    assert.equal(conf!.args.prompt, confirmPrompt(prompt, r!.commands), 'his message and the proposed action'); assert.match(String(conf!.args.prompt), /Please set a timer\./); assert.match(String(conf!.args.prompt), /\nProposed action: set a timer for 5 minutes\.$/);
    assert.deepEqual(r?.commands, [{ kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: null }]); assert.equal(r?.way, 'confirm');
    // a simple form asks no second opinion
    b.seen.length = 0; const s = await readCommandsFirst(prompt, undefined, { ...common, commandRead: () => 'simple' }); assert.deepEqual(s?.commands.length, 1); assert.deepEqual(b.seen.filter(x => x.op === 'decide').map(x => x.args.schema.name), ['TaiMacCommandAct']);
  } finally { await b.close(); }
});

await provesAsync({ ...C, id: 'v6888.s7b.f3.a_no_from_the_second_opinion_leaves_no_command_tells_the_deep_brain_nothing_and_the_turn_goes_on', sourceRef: 'router/router.ts readCommandsFirst, createTypedRouter (readKinds → command); router/commandRead.ts readCommand (confirm: no)' }, async () => {
  const sentence = 'Please set a timer.', prompt = marker(sentence, TIMER_5), BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
  for (const answer of [false, 'true', 1, null]) {
    const b = await broker({ confirm: answer });
    try {
      const r = await readCommandsFirst(prompt, undefined, { ...common, commandRead: () => 'confirmRequired' });
      assert.deepEqual(r?.commands, [], `asks ${JSON.stringify(answer)}: no command`); assert.equal(r?.why, 'confirm: no'); assert.equal(r?.tried, null, 'a no is a stay: the deep brain is told nothing'); assert.equal(r?.first, 'timer', 'what the reader called is kept'); assert.equal(r?.heldBack, false);
      assert.equal(b.seen.filter(x => x.op === 'decide').length, 2, 'the yes or no and the second opinion'); assert.equal(b.seen.filter(x => x.op === 'close').length, 1, 'the reader\'s session was closed');
      // the typed decision stands without a command
      const route = createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, command: { ...common, commandRead: () => 'confirm' }, rules: async () => ({ rules: [] }) as never, record: () => {} });
      const d = await route(prompt, { turnIndex: 1, currentTurnId: 'r1' } as never, { appleReady: true } as never); assert.equal(d.command, undefined, 'the turn goes on without a command'); assert.equal(d.commandTried, undefined); assert.equal(d.tier, 'apple-model');
    } finally { await b.close(); }
  }
  // a failed second opinion is a no too (the broker refuses a prompt over its limit: the engine's own failure)
  const failing: CommandAsk = async (_i, schema) => { if (schema.name === 'TaiMacCommandConfirm') throw Object.assign(new Error('down'), { code: 'apple-model-error' }); return { values: { act: true }, ms: 1 }; };
  const r = await readCommand('Open Notes.', { candidate: 'confirm', ask: failing, askTools: (async () => ({ calls: [appOf('Notes')], ms: 1, order: 'model' as const })) as CommandAskTools, choices: CHOICES, now: clock() });
  assert.deepEqual(r.commands, []); assert.equal(r.trace.why, 'confirm: failed'); assert.equal(r.tried, null); assert.equal(r.trace.asked.at(-1)?.failed, 'apple-model-error');
});

await provesAsync({ ...C, id: 'v6888.s7b.f3.prewarmCommandRead_prewarms_the_yes_or_no_and_the_second_opinion_once_each_and_a_read_does_it', sourceRef: 'router/router.ts prewarmCommandRead, resetCommandReadPrewarmForTests, readNow (deps.prewarm); fixture-broker.mjs appleModel prewarm (forDecide)' }, async () => {
  // with a recorder
  resetCommandReadPrewarmForTests(); const got: string[] = [];
  prewarmCommandRead(async (i) => { got.push(i); }); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(got, [actQuestionLean().instructions, CONFIRM_INSTRUCTIONS], 'both questions, each once'); assert.equal(actQuestionLean().instructions, actQuestionLean(NAMES).instructions, 'the yes or no\'s instructions do not change with his shortcuts, so one prewarm serves');
  prewarmCommandRead(async (i) => { got.push(i); }); prewarmCommandRead(async (i) => { got.push(i); }); await new Promise(r => setTimeout(r, 5)); assert.equal(got.length, 2, 'asked again: nothing more');
  // a failed prewarm is asked again, the other is not
  resetCommandReadPrewarmForTests(); const tries: string[] = [];
  prewarmCommandRead(async (i) => { tries.push(i); if (i === CONFIRM_INSTRUCTIONS) throw new Error('down'); }); await new Promise(r => setTimeout(r, 5));
  prewarmCommandRead(async (i) => { tries.push(i); }); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(tries, [actQuestionLean().instructions, CONFIRM_INSTRUCTIONS, CONFIRM_INSTRUCTIONS], 'only the one that failed is asked again');
  // a synchronous throw is no throw for the read
  resetCommandReadPrewarmForTests(); assert.doesNotThrow(() => prewarmCommandRead((() => Promise.reject(new Error('x'))) as never));
  // a read does it (deps.prewarm), once per read
  let n = 0; await readCommandsFirst('A made-up remark.', undefined, { ...common, commandRead: () => 'simple', prewarm: () => { n++; }, ask: () => (async () => ({ values: { act: false }, ms: 1 })) as CommandAsk }); assert.equal(n, 1, 'the read asks for the prewarm, and never waits for it');
  // at the seam: the default prewarm is the engine's own `prewarm` op, forDecide, with each instructions
  resetCommandReadPrewarmForTests(); const b = await broker();
  try {
    prewarmCommandRead(); await new Promise(r => setTimeout(r, 100));
    const pw = b.seen.filter(s => s.module === 'appleModel' && s.op === 'prewarm'); assert.deepEqual(pw.map(s => s.args.instructions), [actQuestionLean().instructions, CONFIRM_INSTRUCTIONS]); assert.ok(pw.every(s => s.args.forDecide === true), 'for a decision');
    prewarmCommandRead(); await new Promise(r => setTimeout(r, 50)); assert.equal(b.seen.filter(s => s.op === 'prewarm').length, 2, 'once each, however many reads');
  } finally { await b.close(); resetCommandReadPrewarmForTests(); }
});

/* ── F4: the first batch ── */
interface Viewed { ops: string[]; toolResults: number }
/** askToolsBy over the fixture broker's real socket, every op the session ran logged. */
async function viaBroker(behave: string[], calls: Call[], sentence: string, o: { firstBatch?: boolean } = {}) {
  const sup = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', ...(behave.length ? { fixtureArgs: ['--behave', behave.join(',')] } : {}), backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000, log: () => {} });
  await sup.ensure('senses');
  const view: Viewed = { ops: [], toolResults: 0 }, arrival: string[] = [];
  const invoke = (op: string, args: Record<string, unknown>, opts: { deadlineMs: number; onChunk?: (c: unknown) => void }) => { view.ops.push(op); if (op === 'toolResult') view.toolResults++;
    return sup.invoke('senses', 'appleModel', op, args, { deadlineMs: opts.deadlineMs, ...(op === 'respond' ? { onChunk: (c: unknown) => { if ((c as { type?: string })?.type === 'toolCall') arrival.push((c as { name: string }).name); opts.onChunk?.(c); } } : {}) }).then((r: { result?: Record<string, unknown> }) => r.result ?? {}); };
  try {
    const asked = await askToolsBy(marker(sentence, ...calls), invoke as never)('Read it.', commandTools(CHOICES), undefined, o.firstBatch ? { firstBatch: true } : {});
    const read = await readCommand(sentence, { candidate: o.firstBatch ? 'simpleBatch' : 'simple', ask: yes, askTools: (async () => asked) as CommandAskTools, choices: CHOICES, now: clock() });
    return { asked, view, arrival, read };
  } finally { await sup.shutdown(); }
}
const NOTES_MAPS = 'Open Notes, then open Maps.', TWO = [appOf('Notes'), appOf('Maps')];

proves({ ...C, id: 'v6888.s7b.f4.batchOf_reads_the_size_and_place_and_firstBatchOf_takes_the_batch_in_the_models_order_else_the_calls_before_any_answer', sourceRef: 'router/commandRead.ts batchOf, firstBatchOf' }, () => {
  assert.deepEqual(batchOf({ batchCount: 2, batchIndex: 1 }), { count: 2, index: 1 }); assert.deepEqual(batchOf({ batchCount: '2', batchIndex: '0' }), { count: 2, index: 0 }, 'numbers as text'); assert.deepEqual(batchOf({ batchCount: 1, batchIndex: 0 }), { count: 1, index: 0 });
  for (const bad of [null, undefined, {}, { batchCount: 2 }, { batchIndex: 0 }, { batchCount: 0, batchIndex: 0 }, { batchCount: 2, batchIndex: 2 }, { batchCount: 2, batchIndex: -1 }, { batchCount: 9, batchIndex: 0 }, { batchCount: 1.5, batchIndex: 0 }, { batchCount: 'x', batchIndex: 0 }]) assert.equal(batchOf(bad as never), null, JSON.stringify(bad));
  const c = (name: string, extra: Partial<CommandToolCall> = {}): CommandToolCall => ({ name, arguments: {}, ...extra });
  const rev = firstBatchOf([c('b', { batchCount: 2, batchIndex: 1 }), c('a', { batchCount: 2, batchIndex: 0 })]); assert.deepEqual([rev.calls.map(x => x.name), rev.order], [['a', 'b'], 'model'], 'sorted by batchIndex');
  const later = firstBatchOf([c('a', { batchCount: 2, batchIndex: 0 }), c('b', { batchCount: 2, batchIndex: 1 }), c('late', { batchCount: 1, batchIndex: 0, afterAnswer: true })]); assert.deepEqual(later.calls.map(x => x.name), ['a', 'b'], 'a call beyond the first batch is not in it');
  const one = firstBatchOf([c('a', { batchCount: 1, batchIndex: 0 })]); assert.deepEqual([one.calls.length, one.order], [1, null], 'one call has no order to tell');
  const dup = firstBatchOf([c('a', { batchCount: 2, batchIndex: 0 }), c('b', { batchCount: 2, batchIndex: 0 })]); assert.deepEqual([dup.calls.map(x => x.name), dup.order], [['a', 'b'], null], 'two with one place: kept as they came, order unknown');
  const none = firstBatchOf([c('a', { afterAnswer: false }), c('b', { afterAnswer: false }), c('later', { afterAnswer: true })]); assert.deepEqual([none.calls.map(x => x.name), none.order], [['a', 'b'], null], 'no batch: the calls before any answer, arrival order'); assert.deepEqual(firstBatchOf([]), { calls: [], order: null });
});

await provesAsync({ ...C, id: 'v6888.s7b.f4.through_the_broker_a_two_call_batch_with_firstBatch_ends_at_the_batch_with_no_toolResult_and_the_calls_in_the_models_order', sourceRef: 'router/commandRead.ts askToolsBy (firstBatch, endedAtBatch, firstBatchMs), readCommand (simpleBatch → firstBatchOf); fixture-broker.mjs appleModel respond (batchCount, batchIndex)' }, async () => {
  const t = await viaBroker([], TWO, NOTES_MAPS, { firstBatch: true });
  assert.equal(t.asked.endedAtBatch, true, 'the read ended at the batch'); assert.equal(t.view.toolResults, 0, 'no tool call was answered'); assert.ok(!t.view.ops.includes('toolResult')); assert.equal(t.view.ops.at(-1), 'close', 'the session is always closed'); assert.equal(t.view.ops.filter(o => o === 'close').length, 1);
  assert.deepEqual(t.asked.calls.map(c => [c.name, c.batchCount, c.batchIndex]), [['open', 2, 0], ['open', 2, 1]], 'the broker put the batch on each call'); assert.deepEqual(t.asked.calls.map(c => c.arguments.target), ['Notes', 'Maps']);
  assert.ok(Number.isFinite(t.asked.firstBatchMs) && t.asked.firstBatchMs! >= 0, 'when the batch was in hand'); assert.equal(t.asked.reply, null, 'the reply was not waited for'); assert.equal(t.asked.order, null, 'askToolsBy has no record of the turn here: the batch tells the order');
  assert.deepEqual(t.read.commands, [{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Maps' }]); assert.equal(t.read.trace.batch, 'batch'); assert.equal(t.read.trace.order, 'model');
  // the whole way (no firstBatch): each call answered, the reply waited for
  const whole = await viaBroker([], TWO, NOTES_MAPS); assert.equal(whole.view.toolResults, 2, 'each call answered'); assert.equal(whole.asked.endedAtBatch, false); assert.equal(typeof whole.asked.reply, 'string'); assert.equal(whole.read.trace.batch, undefined, 'a whole read says no batch'); assert.deepEqual(whole.read.commands.length, 2);
  // arrived reversed: the batch's own places put them right
  const rev = await viaBroker(['apple-tool-calls-reversed'], TWO, NOTES_MAPS, { firstBatch: true });
  assert.deepEqual(rev.arrival, ['open', 'open']); assert.deepEqual(rev.asked.calls.map(c => c.arguments.target), ['Maps', 'Notes'], 'they arrived reversed'); assert.equal(rev.view.toolResults, 0);
  assert.deepEqual(rev.read.commands, [{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Maps' }], 'in the model\'s order, by batchIndex'); assert.equal(rev.read.trace.order, 'model'); assert.deepEqual(rev.read.trace.calls!.map(c => c.batchIndex), [1, 0], 'the trace keeps the calls as they came');
  // one call is a batch of one
  const single = await viaBroker([], [appOf('Notes')], 'Open Notes.', { firstBatch: true }); assert.equal(single.asked.endedAtBatch, true); assert.equal(single.view.toolResults, 0); assert.deepEqual(single.read.commands, [{ kind: 'open_app', name: 'Notes' }]); assert.equal(single.read.trace.order, undefined);
  // no call: the read waits for the reply as ever
  const nothing = await viaBroker([], [], 'A made-up remark.', { firstBatch: true }); assert.equal(nothing.asked.endedAtBatch, false); assert.deepEqual(nothing.read.commands, []);
});

await provesAsync({ ...C, id: 'v6888.s7b.f4.with_apple_no_tool_batch_a_batch_form_keeps_the_whole_way_and_takes_the_calls_before_any_answer', sourceRef: 'router/commandRead.ts askToolsBy (no batch on the chunk: every call answered), firstBatchOf (afterAnswer), readCommand trace.batch before; fixture-broker.mjs behave apple-no-tool-batch, apple-no-tool-order' }, async () => {
  for (const behave of [['apple-no-tool-batch'], ['apple-no-tool-order']]) {
    const t = await viaBroker(behave, TWO, NOTES_MAPS, { firstBatch: true });
    assert.deepEqual(t.asked.calls.map(c => [c.batchCount, c.batchIndex]), [[undefined, undefined], [undefined, undefined]], `${behave[0]}: no batch on the calls`); assert.equal(t.asked.endedAtBatch, false, 'it kept the whole way'); assert.equal(t.view.toolResults, 2, 'every call answered'); assert.equal(typeof t.asked.reply, 'string', 'the reply waited for'); assert.equal(t.asked.firstBatchMs, null, 'no batch known');
    assert.ok(t.asked.calls.every(c => c.afterAnswer === false), 'both came before any answer'); assert.equal(t.read.trace.batch, 'before', 'the calls before any answer'); assert.deepEqual(t.read.commands, [{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Maps' }], 'his words put them in his order');
  }
  // the reversed arrival with no batch and no record: by his words (never by arrival)
  const rev = await viaBroker(['apple-tool-calls-reversed', 'apple-no-tool-batch', 'apple-no-tool-order'], TWO, NOTES_MAPS, { firstBatch: true }); assert.deepEqual(rev.asked.calls.map(c => c.arguments.target), ['Maps', 'Notes']); assert.deepEqual(rev.read.commands.map(c => (c as { name: string }).name), ['Notes', 'Maps']); assert.equal(rev.read.trace.order, 'words'); assert.equal(rev.read.trace.batch, 'before');
});

await provesAsync({ ...C, id: 'v6888.s7b.f4.a_call_of_a_later_round_and_a_third_call_are_not_taken_by_a_batch_form', sourceRef: 'router/commandRead.ts askToolsBy (endedAtBatch ignores later chunks; afterAnswer), firstBatchOf, readCommand (a third call)' }, async () => {
  /* The real askToolsBy over a stub of LocAI Senses' tool route that behaves as a model which calls again once answered: the
     fixture broker runs one round only (a turn's calls at once), so the later round is scripted here, with the batch fields it
     would carry. */
  const route = (rounds: Array<Array<{ name: string; arguments: Values; batch?: boolean }>>) => {
    const ops: string[] = []; let round = 0, id = 0, onChunk: ((c: unknown) => void) | undefined;
    const emit = (calls: typeof rounds[number]) => calls.forEach((c, i) => onChunk?.({ type: 'toolCall', callId: `k${++id}`, name: c.name, arguments: c.arguments, ...(c.batch === false ? {} : { batchCount: calls.length, batchIndex: i }) }));
    const invoke = async (op: string, _a: Record<string, unknown>, o: { deadlineMs: number; onChunk?: (c: unknown) => void }) => {
      ops.push(op);
      if (op === 'respond') { onChunk = o.onChunk; emit(rounds[round++]!); await new Promise<void>(res => { setTimeout(res, 60); }); return { text: 'done', toolCallOrder: null }; }
      if (op === 'toolResult') { if (round < rounds.length) { const next = rounds[round++]!; setTimeout(() => emit(next), 5); } return { accepted: true }; }   // the model goes on once the answer is in
      return {};
    };
    return { ops, invoke };
  };
  const readThrough = async (rounds: Parameters<typeof route>[0], form: 'simpleBatch' | 'simple', said: string) => { const r = route(rounds); const asked = askToolsBy('p', r.invoke as never); const read = await readCommand(said, { candidate: form, ask: yes, askTools: ((i, t, s, o) => asked(i, t, s, o)) as CommandAskTools, choices: CHOICES, now: clock() }); return { read, ops: r.ops }; };
  const open = (t: string, batch?: boolean) => ({ name: 'open', arguments: { which: 'app', target: t, browser: 'default' }, ...(batch === false ? { batch: false } : {}) });
  // batch known: the first batch is two calls; a call that follows is never reached (no call was answered)
  const known = await readThrough([[open('Notes'), open('Maps')], [open('Photos')]], 'simpleBatch', 'Open Notes, Maps and Photos.'); assert.equal(known.ops.filter(o => o === 'toolResult').length, 0, 'no call of the batch is answered, so the model never goes on'); assert.deepEqual(known.read.commands.map(c => (c as { name: string }).name), ['Notes', 'Maps']); assert.equal(known.read.trace.batch, 'batch');
  // no batch known (the broker\'s apple-no-tool-batch): the first call is answered and the model calls again; the later call is not in the first batch
  const later = await readThrough([[open('Notes', false)], [open('Maps', false)]], 'simpleBatch', 'Open Notes and then Maps.'); assert.equal(later.ops.filter(o => o === 'toolResult').length, 2, 'every call answered, as today'); assert.deepEqual(later.read.trace.calls!.map(c => c.afterAnswer), [false, true], 'the second came after an answer');
  assert.deepEqual(later.read.commands, [{ kind: 'open_app', name: 'Notes' }], 'a batch form takes only the call before any answer'); assert.equal(later.read.trace.batch, 'before');
  const whole = await readThrough([[open('Notes', false)], [open('Maps', false)]], 'simple', 'Open Notes and then Maps.'); assert.deepEqual(whole.read.commands.map(c => (c as { name: string }).name), ['Notes', 'Maps'], 'the whole read keeps both calls, as it did'); assert.equal(whole.read.trace.batch, undefined);
  // a third call: of a batch of three, only two are read, and the third is said to be ignored
  const three = await readThrough([[open('Notes'), open('Maps'), open('Photos')]], 'simpleBatch', 'Open Notes, Maps and Photos.'); assert.deepEqual(three.read.commands.map(c => (c as { name: string }).name), ['Notes', 'Maps'], 'two at most'); assert.deepEqual(three.read.trace.ignored, [{ name: 'open', why: 'a third call' }]);
});

finishEvidenceSuite('v6.8.8.8 session 7B Gate F (tests/ side): a play named by the play tool\'s own values is no command (F1), a play in a sentence naming a browser or engine with no browser command is no command and YouTube is an engine (F2), the second opinion on the act at the engine\'s seam and its prewarm (F3), the first batch through the fixture broker (F4), the eight forms (F5)');
