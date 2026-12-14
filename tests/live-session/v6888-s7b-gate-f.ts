// v6.8.8.8 session 7B, Gate F (tests/ side): the read finished. Real router/commandRead.ts (playDeclaredValues, playNameCheck,
// namesBrowserOrEngine, browserPlayCheck, askToolsBy, readCommand for simple), mac/macCommand.ts (SEARCH_ENGINES), mac/commands.ts (browserTarget),
// router/router.ts (readCommandsFirst, createTypedRouter, prewarmCommandRead, appleCommandAsk, appleCommandAskTools) and, for the seam
// (rule 22), the fixture broker over its real socket: the app's own askers are not replaced; only the launcher's fetch is, by a
// bridge to the broker, which refuses what Apple's `decide` and tool limits would refuse. The stand-in runs a turn's tool calls
// at once. Made-up sentences,
// songs, apps and browsers (none from scripts/probe/command-samples*.json); a made-up clock; no model, no network. $0.
// Proves: F1 a play whose name is only the play tool's own values (its app and what_is choices) is no command, whatever the
// plural or the case, while a real name with what_is unsure stays one; F2 a play or media command in a sentence that names one of
// his browsers (its own name: "Chrome" for Google Chrome) or an engine (YouTube, also said as two words) with no browser command
// beside it is no command, a pair with a browser command is left as read, and the runner builds YouTube's results address;
// F3 (rewritten in Gate L, rule 19: the second opinion is gone) at the engine's seam simple sends LocAI Senses the yes or no and one
// tools session and no second opinion, and prewarmCommandRead prewarms the yes or no's instructions once (a failed one is asked
// again), and a read does it. Retired with their code in Gate L: F4 (the first batch), F5 (FORM_PARTS: one form is left, simple).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { COMMAND_READ_CANDIDATES, READ_KINDS, TOOLS_INSTRUCTIONS, actQuestionLean, browserPlayCheck, commandTools,
  namesBrowserOrEngine, playDeclaredValues, playNameCheck, readCommand, type CommandAsk, type CommandAskTools, type ReadChoices } from '../../src/utils/tai/router/commandRead';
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
const yes: CommandAsk = async () => ({ values: { act: true }, ms: 1 });
/** A read of a made-up sentence by `form`, the reader's calls as given (in the model's own order). */
const readBy = (said: string, calls: Call[], form: (typeof COMMAND_READ_CANDIDATES)[number] = 'simple', choices: ReadChoices = CHOICES) =>
  readCommand(said, { candidate: form, ask: yes, askTools: (async () => ({ calls, ms: 3, order: 'model' as const })) as CommandAskTools, choices, now: clock() });

/* ── F5 (rewritten, Gate L): one form is left ── */
proves({ ...C, id: 'v6888.s7b.f5.one_form_is_left_simple', sourceRef: 'router/commandRead.ts COMMAND_READ_CANDIDATES' }, () => {
  assert.deepEqual([...COMMAND_READ_CANDIDATES], ['simple']); assert.ok(Object.isFrozen(COMMAND_READ_CANDIDATES), 'pure data');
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
/** A launcher stand-in: the app's own nativeInvoke goes to a bridge that hands every call to the fixture broker over its real socket. The broker's model has no opinion about a made-up sentence, so the yes or no is answered here, after it. */
async function broker(o: { behave?: string[] } = {}) {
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
          const result = name === 'TaiMacCommandAct' ? { ...r.result, values: { act: true } } : r.result;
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

/* ── F3 (rewritten, Gate L): the yes or no and one tools session at the engine's seam, no second opinion; the prewarm ── */
await provesAsync({ ...C, id: 'v6888.s7b.f3.locai_senses_receives_the_yes_or_no_then_one_tools_session_and_no_second_opinion', sourceRef: 'router/router.ts readCommandsFirst → appleCommandAsk (prompt), appleCommandAskTools → nativeInvoke senses appleModel decide, open, respond; fixture-broker.mjs appleModel' }, async () => {
  const b = await broker();
  try {
    const sentence = 'Please set a timer.', prompt = marker(sentence, TIMER_5);
    const r = await readCommandsFirst(prompt, undefined, { ...common, commandRead: () => 'simple' });
    const ops = b.seen.filter(s => s.module === 'appleModel').map(s => s.op === 'decide' ? `decide:${s.args.schema.name}` : s.op);
    assert.deepEqual(ops, ['decide:TaiMacCommandAct', 'open', 'respond', 'toolResult', 'close'], 'the yes or no, the reader, and nothing after it');
    const [lean] = b.seen.filter(s => s.op === 'decide');
    assert.equal(lean!.args.instructions, actQuestionLean(NAMES).instructions); assert.match(String(lean!.args.prompt), /Please set a timer/, 'the yes or no is asked of his message'); assert.equal(decideSchemaProblem(lean!.args.schema), null, 'a schema the real gate takes (the broker did not refuse it)');
    assert.equal(b.seen.find(s => s.op === 'open')!.args.instructions, TOOLS_INSTRUCTIONS);
    assert.deepEqual(r?.commands, [{ kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: null }]); assert.equal(r?.way, 'simple');
  } finally { await b.close(); }
});

await provesAsync({ ...C, id: 'v6888.s7b.f3.prewarmCommandRead_prewarms_the_yes_or_no_once_and_a_read_does_it', sourceRef: 'router/router.ts prewarmCommandRead, resetCommandReadPrewarmForTests, readNow (deps.prewarm); fixture-broker.mjs appleModel prewarm (forDecide)' }, async () => {
  // with a recorder
  resetCommandReadPrewarmForTests(); const got: string[] = [];
  prewarmCommandRead(async (i) => { got.push(i); }); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(got, [actQuestionLean().instructions], 'the yes or no, once'); assert.equal(actQuestionLean().instructions, actQuestionLean(NAMES).instructions, 'the yes or no\'s instructions do not change with his shortcuts, so one prewarm serves');
  prewarmCommandRead(async (i) => { got.push(i); }); prewarmCommandRead(async (i) => { got.push(i); }); await new Promise(r => setTimeout(r, 5)); assert.equal(got.length, 1, 'asked again: nothing more');
  // a failed prewarm is asked again
  resetCommandReadPrewarmForTests(); const tries: string[] = []; let failNext = true;
  prewarmCommandRead(async (i) => { tries.push(i); if (failNext) throw new Error('down'); }); await new Promise(r => setTimeout(r, 5)); failNext = false;
  prewarmCommandRead(async (i) => { tries.push(i); }); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(tries, [actQuestionLean().instructions, actQuestionLean().instructions], 'the one that failed is asked again');
  // a synchronous throw is no throw for the read
  resetCommandReadPrewarmForTests(); assert.doesNotThrow(() => prewarmCommandRead((() => Promise.reject(new Error('x'))) as never));
  // a read does it (deps.prewarm), once per read
  let n = 0; await readCommandsFirst('A made-up remark.', undefined, { ...common, commandRead: () => 'simple', prewarm: () => { n++; }, ask: () => (async () => ({ values: { act: false }, ms: 1 })) as CommandAsk }); assert.equal(n, 1, 'the read asks for the prewarm, and never waits for it');
  // at the seam: the default prewarm is the engine's own `prewarm` op, forDecide, with the yes or no's instructions
  resetCommandReadPrewarmForTests(); const b = await broker();
  try {
    prewarmCommandRead(); await new Promise(r => setTimeout(r, 100));
    const pw = b.seen.filter(s => s.module === 'appleModel' && s.op === 'prewarm'); assert.deepEqual(pw.map(s => s.args.instructions), [actQuestionLean().instructions]); assert.ok(pw.every(s => s.args.forDecide === true), 'for a decision');
    prewarmCommandRead(); await new Promise(r => setTimeout(r, 50)); assert.equal(b.seen.filter(s => s.op === 'prewarm').length, 1, 'once, however many reads');
  } finally { await b.close(); resetCommandReadPrewarmForTests(); }
});

finishEvidenceSuite('v6.8.8.8 session 7B Gate F (tests/ side): a play named by the play tool\'s own values is no command (F1), a play in a sentence naming a browser or engine with no browser command is no command and YouTube is an engine (F2), the yes or no and its prewarm at the engine\'s seam, no second opinion (F3, Gate L), one form left (F5)');
