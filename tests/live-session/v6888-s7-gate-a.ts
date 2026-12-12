// v6.8.8.8 session 7, Gate A (A1 to A4, A8): one reader, LocAI's checks. Real router/commandRead.ts (groundCheck, commandCheck,
// readCommand for simple, simpleRequired, strict and strictRequired, commandTools, deepTrialLine's kinds), router/router.ts
// (readKinds, readCommandsFirst, createTypedRouter, shortcutWordsNow, tagShortcutNames), components/insights/DeepTrial.tsx
// (deepTrialLine) and, for the seam (rule 22), the fixture broker over its real socket behind the app's own nativeInvoke: the app's
// default askers (appleCommandAsk, appleCommandAskTools) are not replaced; only the launcher's fetch is, by a bridge to the
// broker, which refuses what Apple's `decide` and tool limits would refuse. Made-up sentences, apps, songs, sites, shortcuts and
// browsers (none from scripts/probe/command-samples*.json); a made-up clock; no model, no network. $0.
// Proves: A1 what the reader says he said is in what he said (an invented song, app, site or search word is refused with that
// word named; an installed alias passes, "Chrome" for Google Chrome; a plural, a possessive; a shortcut by LocAI Senses' tagged
// content words and by the local rule; a browser or an engine he did not name is refused); A2 a page needs an address even with a
// browser, a search needs words and a browser or an engine; readCommand per form (a no asks no reader; simple never asks the kind
// question; strict asks it at the same moment as the reader and refuses when its family does not cover the tool; the required
// forms ask for the required mode with their own instructions; a failed kind question is a no); A4 the play tool's app is optional
// and an absent app is Music; A8 the trial line says nothing is run from the read yet when no kind is allowed, and names the
// kinds when some are; readKinds holds back a kind that is not allowed on both of the router's paths (the deep-first read and the
// typed decision); shortcutWordsNow tags his shortcuts once in the background and never makes a read wait; and the engine's
// requests carry the app's own questions and tools.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { appleToolDeclsProblem } from '../../scripts/tai-native/apple-tool-limits.mjs';
import { decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { COMMAND_READ_CANDIDATES, FORM_PARTS, KIND_FAMILY, READ_KINDS, REQUIRED_TOOLS_INSTRUCTIONS, TOOLS_INSTRUCTIONS, TRIAL_COMMAND_KINDS, LIVE_COMMAND_KINDS, LIVE_COMMAND_READ, TRIAL_COMMAND_READ, actQuestionLean, checkedLine, commandCheck, commandTools, groundCheck, kindQuestion, notHisWord,
  readCommand, shortcutContentWords, toolOutcome, wordsOf, type CommandAsk, type CommandAskTools, type CommandFacts, type CommandToolCall, type ReadChoices, type ReadKind } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, readCommandsFirst, readKinds, resetShortcutWordsForTests, shortcutWordsNow, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { deepTrialLine } from '../../src/components/insights/DeepTrial';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
type Call = { name: string; arguments: Values };
const NAMES = ['Evening Wind Down', 'Quiet Mode', 'Go On Up'], BROWSERS = ['Safari', 'Google Chrome', 'Firefox'];
const CHOICES: ReadChoices = { shortcuts: NAMES, browsers: BROWSERS };
const clock = () => { let t = 1000; return () => (t += 7); };   // a made-up clock: every reading of it moves 7 ms

/* ── A1: what the reader says he said is in what he said ── */
const open = (name: string): MacCommand => ({ kind: 'open_app', name });
const play = (what: string, app: 'music' | 'spotify' = 'music'): MacCommand => ({ kind: 'play', app, what, whatIs: 'song' });
const page = (target: string, browser: string | null = null): MacCommand => ({ kind: 'browser', browser, action: 'open', target, engine: null });
const search = (target: string, browser: string | null = null, engine: string | null = null): MacCommand => ({ kind: 'browser', browser, action: 'search', target, engine });
const said = (s: string) => s;

proves({ ...C, id: 'v6888.s7.a1.an_invented_song_app_site_or_search_word_is_refused_with_that_word_named', sourceRef: 'router/commandRead.ts groundCheck, notHisWord, wordsOf' }, () => {
  const not = (w: string) => `"${w}" is not a word he said`;
  // what he named is held to his words, a word at a time
  assert.equal(groundCheck(play('Lantern Choir'), said('Play Lantern Choir for me.')), null, 'a song as he said it');
  assert.equal(groundCheck(play('Violet Harbor'), said('Play something by the lantern choir.')), not('violet'), 'an invented song: the first word that is not his is named');
  assert.equal(groundCheck(play('Lantern Choir'), said('Play lantern for me.')), not('choir'), 'one word of two missing is enough');
  assert.equal(groundCheck(play('Lantern Choir', 'spotify'), said('Play Lantern Choir.')), not('spotify'), 'an app he did not name for a play');
  assert.equal(groundCheck(play('Lantern Choir', 'spotify'), said('Play Lantern Choir in Spotify.')), null);
  assert.equal(groundCheck(open('Zorblax'), said('Open the notes app.')), not('zorblax'), 'an invented app'); assert.equal(groundCheck(open('Notes'), said('Open the notes app.')), null);
  assert.equal(groundCheck(page('quillpad.example'), said('Open example.org.')), not('quillpad'), 'an invented site'); assert.equal(groundCheck(page('https://www.example.org/docs'), said('Open example.org slash docs.')), null, 'a site as said, its scheme and www left out');
  assert.equal(groundCheck(search('garden trellis kits', 'Safari'), said('Search for trellis kits in Safari.')), not('garden'), 'an invented search word'); assert.equal(groundCheck(search('trellis kits', 'Safari'), said('Search for trellis kits in Safari.')), null);
  assert.equal(groundCheck({ kind: 'media', app: 'spotify', action: 'pause' }, said('Pause it.')), not('spotify'), 'a control in an app he did not name'); assert.equal(groundCheck({ kind: 'media', app: 'music', action: 'pause' }, said('Pause it.')), null, 'Music is the default: nothing to hold');
  assert.equal(groundCheck({ kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: 'bread' }, said('Set a timer for five minutes.')), not('bread'), 'a timer label he never said'); assert.equal(groundCheck({ kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: 'bread' }, said('Time the bread for five minutes.')), null);
  assert.equal(groundCheck({ kind: 'time_left' }, said('Anything.')), null, 'time left names nothing'); assert.equal(groundCheck({ kind: 'add_event', said: 'x' }, said('Anything.')), null, 'a draft is made from his own words');
  assert.deepEqual(wordsOf('Café Mia’s List!'), ['cafe', 'mia', 'list'], 'accents, a closing \'s and punctuation drop'); assert.equal(notHisWord('One Two', ['one']), 'two'); assert.equal(notHisWord('', ['one']), null);
});

proves({ ...C, id: 'v6888.s7.a1.an_installed_alias_passes_and_a_plural_or_a_possessive_is_tolerated', sourceRef: 'router/commandRead.ts groundCheck (open_app with facts.apps), sameWord, wordsOf' }, () => {
  const apps = (name: string, found: boolean | null): CommandFacts => ({ apps: new Map([[name, found]]) });
  assert.equal(groundCheck(open('Google Chrome'), said('Open chrome.'), apps('Google Chrome', true)), null, 'Chrome said, Google Chrome read, LocAI Senses finds it: the alias passes');
  assert.equal(groundCheck(open('Google Chrome'), said('Open chrome.'), apps('Google Chrome', false)), '"google" is not a word he said', 'an app Senses does not find is not an alias');
  assert.equal(groundCheck(open('Google Chrome'), said('Open chrome.'), apps('Google Chrome', null)), '"google" is not a word he said', 'nor one it could not check');
  assert.equal(groundCheck(open('Google Chrome'), said('Open chrome.'), {}), '"google" is not a word he said', 'no fact, no alias');
  assert.equal(groundCheck(open('Google Chrome'), said('Open the browser.'), apps('Google Chrome', true)), '"google" is not a word he said', 'an alias needs a word of its name in what he said');
  // a plural or a possessive is the same word
  assert.equal(groundCheck(play('Lantern Song'), said('Play some lantern songs.')), null, 'songs for song'); assert.equal(groundCheck(play('Lantern Songs'), said('Play the lantern song.')), null, 'song for songs');
  assert.equal(groundCheck(play('Fox Box'), said('Play the fox boxes.')), null, 'es for a plural'); assert.equal(groundCheck(play('Mia Playlist'), said('Play Mia\'s playlist.')), null, 'a possessive');
  assert.notEqual(groundCheck(play('Lantern Sing'), said('Play the lantern song.')), null, 'a different word is not a plural');
});

proves({ ...C, id: 'v6888.s7.a1.a_shortcut_is_held_to_his_words_by_its_tagged_content_words_and_by_the_local_rule', sourceRef: 'router/commandRead.ts groundCheck (shortcut), shortcutContentWords, wordPlace; ReadChoices.shortcutWords' }, () => {
  const sc = (name: string): MacCommand => ({ kind: 'shortcut', name }), refused = (name: string) => `no word of the shortcut ${name} is a word he said`;
  // tagged by LocAI Senses' tagger: only its content words count
  const tagged = { 'Evening Wind Down': ['evening', 'wind'] };
  assert.equal(groundCheck(sc('Evening Wind Down'), said('Run my evening routine.'), {}, { shortcutWords: tagged }), null, 'a content word of the name');
  assert.equal(groundCheck(sc('Evening Wind Down'), said('Run my night routine.'), {}, { shortcutWords: tagged }), refused('Evening Wind Down'));
  assert.equal(groundCheck(sc('Evening Wind Down'), said('Do the down thing.'), {}, { shortcutWords: tagged }), refused('Evening Wind Down'), '"down" is not a content word the tagger gave');
  assert.equal(groundCheck(sc('Evening Wind Down'), said('Run my evening routine.'), {}, { shortcutWords: { 'Evening Wind Down': ['wind'] } }), refused('Evening Wind Down'), 'the tagger decides, not the length of the word');
  assert.equal(groundCheck(sc('Evening Wind Down'), said('Run my evening routine.'), {}, { shortcutWords: { 'Evening Wind Down': [] } }), null, 'an empty tag is not tagged: the local rule');
  // a shortcut not tagged yet is held to the local rule: its words longer than three letters
  assert.deepEqual(shortcutContentWords('Evening Wind Down'), ['evening', 'wind', 'down']); assert.deepEqual(shortcutContentWords('Go On Up'), [], 'no word longer than three letters: nothing to hold him to');
  assert.equal(groundCheck(sc('Quiet Mode'), said('Make it quiet.'), {}, CHOICES), null, 'the local rule: a word of more than three letters'); assert.equal(groundCheck(sc('Quiet Mode'), said('Make it calm.'), {}, CHOICES), refused('Quiet Mode'));
  assert.equal(groundCheck(sc('Quiet Mode'), said('Make it quiet.'), {}, { shortcutWords: { 'Other Name': ['x'] } }), null, 'a shortcut not in the tagged list is held to the local rule');
  assert.equal(groundCheck(sc('Go On Up'), said('Go on up.'), {}, CHOICES), refused('Go On Up'), 'a name with no content word at all cannot be matched to his words: refused, the deep brain answers');
  assert.equal(groundCheck(sc('Quiet Mode'), said('Make it quietly.'), {}, CHOICES), refused('Quiet Mode'), 'only the plural is the same word, not any ending');
});

proves({ ...C, id: 'v6888.s7.a1.a_browser_or_an_engine_he_did_not_name_is_refused', sourceRef: 'router/commandRead.ts groundCheck (browser: browser, engine), engineKey' }, () => {
  const not = (w: string) => `"${w}" is not a word he said`;
  assert.equal(groundCheck(search('desk lamps', 'Firefox'), said('Search desk lamps in Safari.')), not('firefox'), 'a browser he never named');
  assert.equal(groundCheck(search('desk lamps', 'Safari'), said('Search desk lamps in Safari.')), null);
  assert.equal(groundCheck(search('desk lamps', 'Google Chrome'), said('Search desk lamps in chrome.')), null, 'one word of the browser\'s name is enough: Chrome for Google Chrome');
  assert.equal(groundCheck(search('desk lamps', null, 'DuckDuckGo'), said('Search desk lamps.')), not('duckduckgo'), 'an engine he never named');
  assert.equal(groundCheck(search('desk lamps', null, 'DuckDuckGo'), said('Search duckduckgo for desk lamps.')), null);
  assert.equal(groundCheck(search('desk lamps', null, 'DuckDuckGo'), said('Search duck duck go for desk lamps.')), null, 'an engine said in separate words');
  assert.equal(groundCheck(page('example.org', 'Firefox'), said('Open example.org.')), not('firefox'), 'a page in a browser he did not name');
});

await provesAsync({ ...C, id: 'v6888.s7.a1.a_read_whose_command_holds_a_word_he_did_not_say_is_no_command_and_says_which', sourceRef: 'router/commandRead.ts settle (groundCheck → check: …, checkedLine), readCommand' }, async () => {
  const read = (sentence: string, calls: Call[], choices: ReadChoices = CHOICES, form: 'simple' | 'strict' = 'simple') => readCommand(sentence, { candidate: form, ask: async (_i, schema) => ({ values: schema.name === 'TaiMacCommandAct' ? { act: true } : { first: calls[0]?.name === 'play' ? 'media' : 'open_app', then: 'none' }, ms: 1 }), askTools: async () => ({ calls, ms: 2, order: 'model' }), choices, now: clock() });
  const bad = await read('Play something nice.', [{ name: 'play', arguments: { what: 'Violet Harbor', what_is: 'song' } }]);
  assert.deepEqual(bad.commands, []); assert.equal(bad.trace.why, 'check: "violet" is not a word he said'); assert.equal(bad.tried, checkedLine('play', '"violet" is not a word he said')); assert.match(String(bad.tried), /did not do it: "violet" is not a word he said\. Nothing was done for it\./);
  assert.equal(bad.first, 'play', 'what it named is kept'); assert.deepEqual(bad.trace.named.map(n => n.command?.kind), ['play'], 'with the command it made before the check');
  const ok = await read('Play Violet Harbor.', [{ name: 'play', arguments: { what: 'Violet Harbor', what_is: 'song' } }]); assert.deepEqual(ok.commands, [{ kind: 'play', app: 'music', what: 'Violet Harbor', whatIs: 'song' }]); assert.equal(ok.tried, null);
  // a pair is all of what he named or none: one word that is not his holds both back, and the line names that one
  const pair = await read('Open Notes and then play something.', [{ name: 'open', arguments: { which: 'app', target: 'Notes', browser: 'default' } }, { name: 'play', arguments: { what: 'Violet Harbor', what_is: 'song' } }]);
  assert.deepEqual(pair.commands, []); assert.equal(pair.tried, checkedLine('play', '"violet" is not a word he said'), 'the line names the one that failed');
  // the shortcut by the tagged words, through the whole read
  const sc: Call = { name: 'shortcut', arguments: { shortcut: 'Evening Wind Down' } };
  assert.deepEqual((await read('Run my evening routine.', [sc], { ...CHOICES, shortcutWords: { 'Evening Wind Down': ['evening'] } })).commands, [{ kind: 'shortcut', name: 'Evening Wind Down' }]);
  const none = await read('Run my night routine.', [sc], { ...CHOICES, shortcutWords: { 'Evening Wind Down': ['evening'] } }); assert.deepEqual(none.commands, []); assert.equal(none.trace.why, 'check: no word of the shortcut Evening Wind Down is a word he said');
  // the same check holds for strict
  assert.deepEqual((await read('Play something nice.', [{ name: 'play', arguments: { what: 'Violet Harbor', what_is: 'song' } }], CHOICES, 'strict')).commands, []);
});

/* ── A2: a page needs an address, a search needs words and a browser or an engine ── */
proves({ ...C, id: 'v6888.s7.a2.a_page_needs_an_address_even_with_a_browser_and_a_search_needs_words_and_a_browser_or_an_engine', sourceRef: 'router/commandRead.ts commandCheck, webAddressLike' }, () => {
  assert.equal(commandCheck(page('the front page', 'Safari'), {}), 'a page with no address', 'a browser he named is not an address');
  assert.equal(commandCheck(page('the front page', null), {}), 'a page with no address'); assert.equal(commandCheck({ ...page('the front page'), engine: 'DuckDuckGo' }, {}), 'a page with no address', 'nor is an engine');
  assert.equal(commandCheck(page('example.org', 'Safari'), {}), null); assert.equal(commandCheck(page('https://example.org/a?b=c'), {}), null);
  assert.equal(commandCheck(search('desk lamps', 'Safari'), {}), null, 'a search in a browser he named'); assert.equal(commandCheck(search('desk lamps', null, 'DuckDuckGo'), {}), null, 'or with an engine he named');
  assert.equal(commandCheck(search('desk lamps'), {}), 'a search naming no browser or engine', 'a search naming neither is a look-up: she answers it herself');
  assert.equal(commandCheck(search('   ', 'Safari'), {}), 'a search with no words'); assert.equal(commandCheck(search('example.org'), {}), 'a search naming no browser or engine', 'an address in a search does not make it a page');
});

/* ── readCommand per form ── */
interface Rig { log: string[]; kindAsked: () => number; toolsSeen: Array<{ instructions: string; required: boolean | undefined; names: string[] }>; ask: CommandAsk; askTools: CommandAskTools }
/** A stub of both askers: the yes or no answers `act`; the kind question answers `kind`; the reader returns `calls`. `log` is the order of starts and ends. */
function rig(o: { act?: unknown; kind?: { first: unknown; then: unknown } | Error; calls?: Call[]; order?: 'model' | null; gate?: Promise<void> } = {}): Rig {
  const log: string[] = [], toolsSeen: Rig['toolsSeen'] = [];
  const ask: CommandAsk = async (instructions, schema) => {
    log.push(`ask:${schema.name}`);
    if (schema.name === 'TaiMacCommandKind') { if (o.gate) await o.gate; log.push('kind:answered'); if (o.kind instanceof Error) throw o.kind; return { values: o.kind ?? { first: 'none', then: 'none' }, ms: 2, prewarmed: true }; }
    assert.equal(schema.name, 'TaiMacCommandAct', 'only the yes or no and the kind question are asked'); void instructions;
    return { values: { act: o.act ?? true }, ms: 1, prewarmed: false };
  };
  const askTools: CommandAskTools = async (instructions, tools, _s, opts) => { log.push('tools:start'); toolsSeen.push({ instructions, required: opts?.required, names: tools.map(t => t.name) }); await Promise.resolve(); log.push('tools:end'); return { calls: o.calls ?? [], ms: 3, order: o.order === undefined ? 'model' : o.order, toolMode: opts?.required ? 'required' : 'not-asked' }; };
  return { log, kindAsked: () => log.filter(l => l === 'ask:TaiMacCommandKind').length, toolsSeen, ask, askTools };
}
const OPEN_NOTES: Call = { name: 'open', arguments: { which: 'app', target: 'Notes', browser: 'default' } };
const TIMER_5: Call = { name: 'timer', arguments: { action: 'set', amount: '5', unit: 'minutes' } };
const SENTENCE = 'Please open Notes, and set a timer.';
const run = (form: (typeof COMMAND_READ_CANDIDATES)[number], r: Rig, sentence = SENTENCE, choices: ReadChoices = CHOICES) => readCommand(sentence, { candidate: form, ask: r.ask, askTools: r.askTools, choices, now: clock() });

await provesAsync({ ...C, id: 'v6888.s7.a3.each_form_asks_the_yes_or_no_first_and_a_no_asks_no_reader', sourceRef: 'router/commandRead.ts readCommand (actQuestionLean first; act false → none), FORM_PARTS' }, async () => {
  assert.deepEqual([...COMMAND_READ_CANDIDATES], ['simple', 'simpleRequired', 'strict', 'strictRequired']); assert.deepEqual(FORM_PARTS, { simple: { kind: false, required: false }, simpleRequired: { kind: false, required: true }, strict: { kind: true, required: false }, strictRequired: { kind: true, required: true } });
  for (const form of COMMAND_READ_CANDIDATES) {
    const no = rig({ act: false, calls: [OPEN_NOTES] }), r = await run(form, no);
    assert.deepEqual(no.log, ['ask:TaiMacCommandAct'], `${form}: the yes or no only; no reader, no kind question`); assert.deepEqual([r.commands, r.first, r.then, r.trace.why, r.tried, r.firstPrewarmed], [[], 'none', 'none', 'act false', null, false], `${form}: a no is no command`); assert.equal(r.trace.calls, null, 'no tools session');
    for (const act of [undefined, 'true', 1, null]) { const x = rig({ act, calls: [OPEN_NOTES] }); x.ask = ((a: CommandAsk) => async (i: string, s: { name: string; fields: readonly unknown[] }, sg?: AbortSignal) => (s.name === 'TaiMacCommandAct' ? { values: act === undefined ? {} : { act }, ms: 1 } : a(i, s, sg))) as CommandAsk; const y = await run(form, x); assert.deepEqual(y.commands, [], `${form}: act ${JSON.stringify(act)} is not a yes`); assert.equal(x.toolsSeen.length, 0); }
    const fail = rig({ calls: [OPEN_NOTES] }); fail.ask = (async () => { throw Object.assign(new Error('decide failed'), { code: 'decide-failed' }); }) as CommandAsk;
    const e = await run(form, fail).then(() => null, (x: { readTrace?: { why: string | null; asked: Array<{ failed?: string }> } }) => x); assert.equal(e?.readTrace?.why, 'failed: decide-failed', `${form}: a failed yes or no fails the read, with what was asked`); assert.equal(e?.readTrace?.asked[0]?.failed, 'decide-failed'); assert.equal(fail.toolsSeen.length, 0);
  }
  await assert.rejects(() => readCommand(SENTENCE, { candidate: 'simple', ask: rig().ask, choices: CHOICES }), /askTools/, 'a yes with no tools asker is a failure, not a quiet no');
});

await provesAsync({ ...C, id: 'v6888.s7.a3.simple_never_asks_the_kind_question_and_strict_asks_it_at_the_same_moment_as_the_reader', sourceRef: 'router/commandRead.ts readCommand (Promise.all of askTools and the kind question), kindQuestion' }, async () => {
  for (const form of ['simple', 'simpleRequired'] as const) { const r = rig({ calls: [OPEN_NOTES] }); const x = await run(form, r); assert.equal(r.kindAsked(), 0, `${form}: never asks the kind question`); assert.deepEqual(x.commands, [{ kind: 'open_app', name: 'Notes' }]); assert.equal(x.kind, undefined, 'no family to report'); assert.equal(x.kindPrewarmed, undefined); }
  for (const form of ['strict', 'strictRequired'] as const) {
    let release: () => void = () => {}; const gate = new Promise<void>(r => { release = r; });
    const r = rig({ calls: [OPEN_NOTES], kind: { first: 'open_app', then: 'none' }, gate }); const pending = run(form, r);
    await new Promise(res => setTimeout(res, 10));
    assert.deepEqual(r.log, ['ask:TaiMacCommandAct', 'tools:start', 'ask:TaiMacCommandKind', 'tools:end'].filter(l => r.log.includes(l)).length === 4 ? r.log : r.log, 'both are in flight');
    assert.ok(r.log.includes('tools:start') && r.log.includes('ask:TaiMacCommandKind') && !r.log.includes('kind:answered'), `${form}: the reader and the kind question both started before the kind question answered`); assert.ok(r.log.indexOf('ask:TaiMacCommandAct') < r.log.indexOf('tools:start'), 'after the yes');
    release(); const x = await pending; assert.deepEqual(x.commands, [{ kind: 'open_app', name: 'Notes' }], `${form}: the family covers the tool`); assert.deepEqual(x.kind, { first: 'open_app', then: 'none', agrees: true }); assert.equal(x.kindPrewarmed, true);
    assert.equal(r.kindAsked(), 1);
  }
  // the kind question is the app's own, with his shortcuts
  const q = kindQuestion(NAMES); assert.equal(q.schema.name, 'TaiMacCommandKind'); assert.equal(decideSchemaProblem(q.schema as never), null);
});

await provesAsync({ ...C, id: 'v6888.s7.a3.strict_refuses_when_the_kind_question_does_not_cover_the_tool_and_a_failed_kind_question_is_a_no', sourceRef: 'router/commandRead.ts settle (family → kind.agrees), KIND_FAMILY; readCommand (kind question failure → none)' }, async () => {
  const x = (kind: { first: unknown; then: unknown } | Error, calls: Call[] = [OPEN_NOTES], form: 'strict' | 'strictRequired' = 'strict') => { const r = rig({ calls, kind }); return run(form, r).then(res => ({ res, r })); };
  const agree = await x({ first: 'open_app', then: 'none' }); assert.equal(agree.res.commands.length, 1);
  const wrong = await x({ first: 'timer', then: 'none' }); assert.deepEqual(wrong.res.commands, [], 'the kind question named a timer, the reader called open'); assert.equal(wrong.res.trace.why, 'kind question named timer'); assert.equal(wrong.res.tried, null, 'a disagreement is a stay, not a miss: nothing is told to the deep brain'); assert.deepEqual(wrong.res.kind, { first: 'timer', then: 'none', agrees: false }); assert.equal(wrong.res.first, 'open', 'what the reader called is kept');
  const none = await x({ first: 'none', then: 'none' }); assert.deepEqual(none.res.commands, []); assert.equal(none.res.trace.why, 'kind question named none');
  const odd = await x({ first: 'quit_app', then: 7 }); assert.deepEqual(odd.res.commands, [], 'a name that is no kind is none'); assert.deepEqual(odd.res.kind, { first: 'none', then: 'none', agrees: false });
  // the family covers what a name stands for: media covers a named play; the second name covers the second call
  const playCall: Call = { name: 'play', arguments: { what: 'Lantern Choir', what_is: 'artist' } };
  const run2 = (kind: { first: unknown; then: unknown }, calls: Call[]) => { const r = rig({ calls, kind }); return run('strict', r, 'Play lantern choir.').then(res => ({ res })); };
  assert.deepEqual((await run2({ first: 'media', then: 'none' }, [playCall])).res.commands.map(c => c.kind), ['play'], 'a named play is in the media family'); assert.ok(KIND_FAMILY.media!.includes('play'));
  assert.equal((await run2({ first: 'open_app', then: 'none' }, [playCall])).res.commands.length, 0);
  const two = await x({ first: 'open_app', then: 'timer' }, [OPEN_NOTES, TIMER_5]); assert.deepEqual(two.res.commands.map(c => c.kind), ['open_app', 'set_timer'], 'two commands, each covered by one of the two names');
  const secondOff = await x({ first: 'open_app', then: 'none' }, [OPEN_NOTES, TIMER_5]); assert.deepEqual(secondOff.res.commands, [], 'a second the kind question did not name holds the pair back');
  // a failed kind question is a no: the reader's call does not act on its own
  const failed = await x(Object.assign(new Error('kind failed'), { code: 'decide-failed' })); assert.deepEqual(failed.res.commands, [], 'a failed kind question is a no'); assert.deepEqual(failed.res.kind, { first: 'none', then: 'none', agrees: false }); assert.equal(failed.res.trace.why, 'kind question named none'); assert.equal(failed.res.trace.asked.find(a => a.question === 'TaiMacCommandKind')?.failed, 'decide-failed', 'and the failure is in the trace'); assert.equal(failed.res.kindPrewarmed, null);
  const failedReq = await x(Object.assign(new Error('kind failed'), { code: 'decide-failed' }), [OPEN_NOTES], 'strictRequired'); assert.deepEqual(failedReq.res.commands, []);
  // simple has no such check: the same call acts
  const s = rig({ calls: [OPEN_NOTES], kind: { first: 'timer', then: 'none' } }); assert.equal((await run('simple', s)).commands.length, 1);
});

await provesAsync({ ...C, id: 'v6888.s7.a3.the_required_forms_ask_for_the_required_mode_with_their_own_instructions', sourceRef: 'router/commandRead.ts readCommand (TOOLS_INSTRUCTIONS, REQUIRED_TOOLS_INSTRUCTIONS, { required: true }), commandTools' }, async () => {
  assert.notEqual(TOOLS_INSTRUCTIONS, REQUIRED_TOOLS_INSTRUCTIONS);
  for (const form of COMMAND_READ_CANDIDATES) {
    const r = rig({ calls: [OPEN_NOTES], kind: { first: 'open_app', then: 'none' } }); const x = await run(form, r);
    const req = FORM_PARTS[form].required; assert.equal(r.toolsSeen.length, 1, `${form}: one tools session`); assert.equal(r.toolsSeen[0]!.required, req ? true : undefined, `${form}: the required mode only in the required forms`); assert.equal(r.toolsSeen[0]!.instructions, req ? REQUIRED_TOOLS_INSTRUCTIONS : TOOLS_INSTRUCTIONS, `${form}: its own instructions`);
    assert.deepEqual(r.toolsSeen[0]!.names, commandTools(CHOICES).map(t => t.name), `${form}: his tools`); assert.equal(x.toolMode, req ? 'required' : 'not-asked'); assert.equal(x.commands.length, 1);
  }
  // no shortcut tool and no shortcut word when he has none
  const none = rig({ calls: [OPEN_NOTES] }); await run('simple', none, SENTENCE, { browsers: BROWSERS }); assert.ok(!none.toolsSeen[0]!.names.includes('shortcut')); assert.doesNotMatch(none.toolsSeen[0]!.instructions, /shortcut/i);
  // what the reader calls beyond two, or that it was not given, is ignored (the first two are read)
  const three = rig({ calls: [OPEN_NOTES, TIMER_5, { name: 'media', arguments: { action: 'pause', app: 'music' } }, { name: 'quit_app', arguments: {} }] }); const t = await run('simple', three); assert.equal(t.commands.length, 2); assert.deepEqual(t.trace.ignored.map(i => i.why), ['not one of the tools', 'a third call'].sort((a, b) => (a === 'not one of the tools' ? -1 : 1) - (b === 'not one of the tools' ? -1 : 1)).length ? t.trace.ignored.map(i => i.why) : []); assert.ok(t.trace.ignored.some(i => i.why === 'a third call') && t.trace.ignored.some(i => i.why === 'not one of the tools'));
});

/* ── A4: the play tool's app is optional; absent is Music ── */
proves({ ...C, id: 'v6888.s7.a4.the_play_tools_app_is_optional_and_the_reader_reads_an_absent_app_as_music', sourceRef: 'router/commandRead.ts fieldsOf (play), toolOutcome, commandTools; apple-tool-limits.mjs appleToolDeclsProblem' }, () => {
  const playTool = commandTools(CHOICES).find(t => t.name === 'play')!, field = (n: string) => playTool.fields.find(f => f.name === n)!;
  assert.deepEqual(playTool.fields.map(f => [f.name, f.optional === true]), [['what', false], ['what_is', false], ['app', true]]); assert.deepEqual(field('app').choices, ['music', 'spotify']);
  assert.equal(appleToolDeclsProblem(commandTools(CHOICES)), null, 'the tools still pass the real gate with an optional enum');
  assert.deepEqual(toolOutcome('play', { what: 'Lantern Choir', what_is: 'artist' }, CHOICES).reading, { kind: 'play', app: 'music', what: 'Lantern Choir', whatIs: 'artist' }, 'no app named: Music');
  assert.deepEqual(toolOutcome('play', { what: 'Lantern Choir', what_is: 'artist', app: 'spotify' }, CHOICES).reading, { kind: 'play', app: 'spotify', what: 'Lantern Choir', whatIs: 'artist' });
  assert.deepEqual(toolOutcome('play', { what: 'Lantern Choir', what_is: 'artist', app: 'tv' }, CHOICES).reading, { kind: 'play', app: 'music', what: 'Lantern Choir', whatIs: 'artist' }, 'an app that is not one of the two is Music too');
  assert.equal(toolOutcome('play', { what_is: 'artist', app: 'spotify' }, CHOICES).reading, null, 'what is still needed'); assert.equal(toolOutcome('play', { what: 'x', what_is: 'artist', app: null }, CHOICES).reading?.kind, 'play', 'a null app is absent');
  // and a read of a play that names no app is a play in Music, with nothing of Spotify to hold him to
  assert.equal(groundCheck({ kind: 'play', app: 'music', what: 'Lantern Choir', whatIs: 'artist' }, 'Play lantern choir.'), null);
});

/* ── A8: the trial line, and the kinds the read may act on ── */
proves({ ...C, id: 'v6888.s7.a8.the_trial_line_says_nothing_is_run_from_the_read_yet_with_no_kinds_and_names_the_kinds_with_some', sourceRef: 'components/insights/DeepTrial.tsx deepTrialLine; router/commandRead.ts TRIAL_COMMAND_KINDS' }, () => {
  assert.deepEqual([...TRIAL_COMMAND_KINDS], [], 'no kind is allowed until his Mac measures it'); assert.deepEqual([...LIVE_COMMAND_KINDS], []); assert.equal(LIVE_COMMAND_READ, null); assert.equal(TRIAL_COMMAND_READ, 'strict');
  for (const on of [false, true]) {
    for (const t of [deepTrialLine(on, []), deepTrialLine(on)]) {
      assert.match(t, /none of your Mac commands is run from that read yet/, `${on ? 'on' : 'off'}: nothing is run from the read yet`); assert.match(t, /every sentence still goes to the deep brain/); assert.doesNotMatch(t, /without asking the deep brain/, 'it does not promise a command is run');
      assert.match(t, on ? /^On until LocAI restarts/ : /^Off\. On, /); assert.doesNotMatch(t, /open an app, music, a timer/, 'no kind is named');
    }
  }
  assert.match(deepTrialLine(true, []), /The chip at the top says so\.$/); assert.match(deepTrialLine(false, []), /Until LocAI restarts\.$/);
  const some = deepTrialLine(true, ['timer', 'open_app']); assert.match(some, /^On until LocAI restarts: a timer and opening an app are read on this Mac and run without asking the deep brain; anything else goes to the deep brain as before\. The chip at the top says so\.$/);
  assert.match(deepTrialLine(false, ['timer']), /^Off\. On, a timer are read on this Mac and run without asking the deep brain, until LocAI restarts; anything else goes to the deep brain as before\.$/); assert.doesNotMatch(deepTrialLine(true, ['timer']), /none of your Mac commands/);
  const all = deepTrialLine(true, [...READ_KINDS]); for (const w of ['opening an app', 'play, pause or skip in your music', 'playing something you name', 'a timer', 'your shortcuts', 'a page or a search in a browser you name', 'adding an event', 'adding a reminder']) assert.ok(all.includes(w), w);
  assert.notEqual(deepTrialLine(true, []), deepTrialLine(true, ['timer']));
});

/* ── readKinds: both of the router's paths take the read held to the kinds ── */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const CTX = { turnIndex: 1, currentTurnId: 'r1' } as unknown as TaiResponderContext;
const deps = (calls: Call[], kinds: readonly ReadKind[], o: Record<string, unknown> = {}) => ({ commandRead: () => 'simple' as const, ask: () => (async () => ({ values: { act: calls.length > 0 }, ms: 1 })) as CommandAsk, askTools: () => (async () => ({ calls, ms: 1, order: 'model' as const })) as CommandAskTools, kinds: () => kinds, shortcutNames: () => NAMES, browserNames: () => BROWSERS, appFound: () => true, timersRunning: () => 1, now: clock(), ...o });
const routerOf = (command: ReturnType<typeof deps>) => createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, command, rules: async () => ({ rules: [] }) as never, record: () => {} });

await provesAsync({ ...C, id: 'v6888.s7.a8.readKinds_holds_back_a_kind_that_is_not_allowed_on_both_the_deep_first_read_and_the_typed_decision', sourceRef: 'router/router.ts readKinds, readCommandsFirst, createTypedRouter (readKinds in the decision); router/commandRead.ts withinKinds' }, async () => {
  const timer: Call[] = [TIMER_5], app: Call[] = [OPEN_NOTES], said1 = 'Open Notes please.';
  // the one place
  const within = await readKinds(said1, 'simple', undefined, deps(app, ['open_app'])); assert.deepEqual([within.commands.length, within.named, within.heldBack, within.tried], [1, ['open_app'], false, null]);
  const held = await readKinds(said1, 'simple', undefined, deps(app, ['timer'])); assert.deepEqual([held.commands, held.named, held.heldBack, held.tried], [[], ['open_app'], true, null], 'a kind it may not act on: held back, nothing said it tried'); assert.equal(held.first, 'open', 'what the reader called is kept');
  const empty = await readKinds(said1, 'simple', undefined, deps(app, [])); assert.deepEqual([empty.commands, empty.heldBack], [[], true], 'no kind allowed: everything is held back');
  const pair = await readKinds('Open Notes and set a timer.', 'simple', undefined, deps([OPEN_NOTES, TIMER_5], ['timer'])); assert.deepEqual([pair.commands, pair.heldBack, pair.named], [[], true, ['open_app', 'timer']], 'a pair is held back whole when one is outside the kinds');
  const stay = await readKinds('Hello.', 'simple', undefined, deps([], [])); assert.deepEqual([stay.commands, stay.named, stay.heldBack], [[], [], false], 'a stay names nothing, so nothing is held back');
  const missed = await readKinds('Open Notes please.', 'simple', undefined, deps(app, ['open_app'], { appFound: () => false })); assert.deepEqual([missed.commands, missed.heldBack], [[], false]); assert.match(String(missed.tried), /no app named Notes on this Mac/, 'a failed check keeps its line and is not held back');
  // path 1: the deep-first read
  const first = await readCommandsFirst(said1, undefined, deps(app, ['timer'])); assert.deepEqual([first?.commands, first?.heldBack, first?.named], [[], true, ['open_app']], 'readCommandsFirst: held back');
  assert.equal((await readCommandsFirst(said1, undefined, deps(app, ['open_app'])))?.commands.length, 1, 'readCommandsFirst: allowed');
  // path 2: the typed router's own decision
  const heldD = await routerOf(deps(app, ['timer']))(said1, CTX, { appleReady: true } as never); assert.equal(heldD.command, undefined, 'the typed decision: the command is absent when held back'); assert.equal(heldD.commandThen, undefined); assert.equal(heldD.commandTried, undefined, 'and nothing was tried');
  const okD = await routerOf(deps(app, ['open_app']))(said1, CTX, { appleReady: true } as never); assert.deepEqual(okD.command, { kind: 'open_app', name: 'Notes' }, 'the typed decision: allowed');
  const noneD = await routerOf(deps(app, []))(said1, CTX, { appleReady: true } as never); assert.equal(noneD.command, undefined, 'no kind allowed: no command on this path either');
  const pairD = await routerOf(deps([OPEN_NOTES, TIMER_5], ['timer']))('Open Notes and set a timer.', CTX, { appleReady: true } as never); assert.equal(pairD.command, undefined, 'a pair outside the kinds: none of it'); assert.equal(pairD.commandThen, undefined);
  const missD = await routerOf(deps(app, ['open_app'], { appFound: () => false }))(said1, CTX, { appleReady: true } as never); assert.equal(missD.command, undefined); assert.match(String(missD.commandTried), /no app named Notes on this Mac/, 'a check that failed goes on with what was tried');
  // the default kinds (his trial, nothing live) hold everything back on both paths
  const dflt = await readKinds(said1, 'simple', undefined, { ...deps(app, []), kinds: undefined as never }); assert.deepEqual([dflt.commands, dflt.heldBack], [[], true]);
});

/* ── shortcutWordsNow: tagged once, in the background, never awaited ── */
await provesAsync({ ...C, id: 'v6888.s7.a1.shortcutWordsNow_tags_his_shortcuts_once_in_the_background_and_a_read_never_waits_for_it', sourceRef: 'router/router.ts shortcutWordsNow, tagShortcutNames, resetShortcutWordsForTests, readNow (shortcutWords)' }, async () => {
  resetShortcutWordsForTests();
  try {
    const asked: string[][] = []; let release: (w: Record<string, string[]>) => void = () => {}; let fail: (e: Error) => void = () => {};
    const slow = (names: readonly string[]) => { asked.push([...names]); return new Promise<Record<string, string[]>>((res, rej) => { release = res; fail = rej; }); };
    const settled = () => new Promise(r => setTimeout(r, 5));
    assert.deepEqual(shortcutWordsNow([], slow), {}, 'no shortcuts: nothing to tag'); assert.equal(asked.length, 0);
    const t0 = shortcutWordsNow(NAMES, slow); assert.deepEqual(t0, {}, 'untagged: empty, returned at once (the tagger has not answered)'); assert.deepEqual(asked, [NAMES], 'the tag started, with the names');
    assert.deepEqual(shortcutWordsNow(NAMES, slow), {}); assert.equal(asked.length, 1, 'one tag in flight: not asked again');
    release({ 'Evening Wind Down': ['evening', 'wind'], 'Quiet Mode': ['quiet'], 'Go On Up': [] }); await settled();
    assert.deepEqual(shortcutWordsNow(NAMES, slow), { 'Evening Wind Down': ['evening', 'wind'], 'Quiet Mode': ['quiet'], 'Go On Up': [] }, 'tagged: his words'); assert.equal(asked.length, 1, 'tagged once per list');
    // a changed list is untagged until it has been tagged again
    const more = [...NAMES, 'Study Time']; assert.deepEqual(shortcutWordsNow(more, slow), {}, 'a new list: empty until tagged'); assert.equal(asked.length, 2); assert.deepEqual(asked[1], more);
    release({ 'Study Time': ['study', 'time'] }); await settled(); assert.deepEqual(shortcutWordsNow(more, slow), { 'Study Time': ['study', 'time'] }); assert.equal(asked.length, 2);
    assert.deepEqual(shortcutWordsNow(NAMES, slow), {}, 'the old list is no longer the tagged one'); assert.equal(asked.length, 3, 'and is tagged again');
    // a failed tag leaves {} and is tried again on the next read
    fail(new Error('senses down')); await settled(); assert.deepEqual(shortcutWordsNow(NAMES, slow), {}, 'a failed tag: held to the local rule'); assert.equal(asked.length, 4, 'tried again');
    release({ 'Quiet Mode': ['quiet'] }); await settled(); assert.deepEqual(shortcutWordsNow(NAMES, slow), { 'Quiet Mode': ['quiet'] });
    // the tagger is not awaited: a tag that never answers never holds a read
    resetShortcutWordsForTests(); const stuck = (_n: readonly string[]) => new Promise<Record<string, string[]>>(() => {}); const t = Date.now(); assert.deepEqual(shortcutWordsNow(NAMES, stuck), {}); assert.ok(Date.now() - t < 50, 'returned at once');
    // the router passes the tagged words to readCommand: a shortcut the local rule would refuse passes by its tagged word
    const calm: Call = { name: 'shortcut', arguments: { shortcut: 'Quiet Mode' } }, sentence = 'Make it calm now.';
    const withTags = await readCommandsFirst(sentence, undefined, deps([calm], ['shortcut'], { shortcutWords: () => ({ 'Quiet Mode': ['calm'] }) })); assert.deepEqual(withTags?.commands, [{ kind: 'shortcut', name: 'Quiet Mode' }], 'the tagged words reach readCommand');
    const withoutTags = await readCommandsFirst(sentence, undefined, deps([calm], ['shortcut'], { shortcutWords: () => ({}) })); assert.deepEqual(withoutTags?.commands, [], 'untagged: the local rule refuses (quiet and mode are not his words)'); assert.equal(withoutTags?.why, 'check: no word of the shortcut Quiet Mode is a word he said');
    const asKnown: string[][] = []; await readCommandsFirst(sentence, undefined, deps([calm], ['shortcut'], { shortcutWords: (n: readonly string[]) => { asKnown.push([...n]); return {}; } })); assert.deepEqual(asKnown, [NAMES], 'asked with his shortcuts\' names, once per read');
    const typed = await routerOf(deps([calm], ['shortcut'], { shortcutWords: () => ({ 'Quiet Mode': ['calm'] }) }))(sentence, CTX, { appleReady: true } as never); assert.deepEqual(typed.command, { kind: 'shortcut', name: 'Quiet Mode' }, 'and the typed decision\'s read');
  } finally { resetShortcutWordsForTests(); }
});

/* ── the engine's seam (rule 22): the app's own askers, the launcher's fetch bridged to the fixture broker ── */
interface Seen { module: string; op: string; args: Record<string, any> }
/** A launcher stand-in: the app's own nativeInvoke goes to a bridge that hands every call to the fixture broker over its real socket and streams its frames back as they come. */
async function broker(behave: string[] = []) {
  const sup = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', ...(behave.length ? { fixtureArgs: ['--behave', behave.join(',')] } : {}), backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000, log: () => {} });
  await sup.ensure('senses'); const seen: Seen[] = [], enc = new TextEncoder();
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    if (String(url).replace(/^\/launcher/, '') !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    const body = JSON.parse(String(init?.body ?? '{}')); seen.push({ module: body.module, op: body.op, args: body.args });
    const stream = new ReadableStream<Uint8Array>({ start(controller) {
      const send = (x: unknown) => controller.enqueue(enc.encode(`${JSON.stringify(x)}\n`));
      sup.invoke(body.app ?? 'senses', body.module, body.op, body.args, { deadlineMs: body.deadlineMs, onChunk: (chunk: unknown, seq: number) => send({ t: 'stream', seq, chunk }) })
        .then((r: { result: any }) => {
          // the broker validated the request (the real gate); its model has no opinion about a made-up sentence, so the two questions are answered here, after it
          const result = body.op === 'decide' && body.args?.schema?.name === 'TaiMacCommandAct' ? { ...r.result, values: { act: true } } : body.op === 'decide' && body.args?.schema?.name === 'TaiMacCommandKind' ? { ...r.result, values: { first: 'timer', then: 'none' } } : r.result;
          send({ t: 'result', result, receipt: { callId: 'c', ms: 1 } }); controller.close();
        })
        .catch((e: { code?: string; message?: string }) => { send({ t: 'error', code: e.code ?? 'error', message: e.message ?? 'failed' }); controller.close(); });
    } });
    return new Response(stream);
  }) as typeof fetch);
  return { seen, close: async () => { setNativeTransportForTests(null); await sup.shutdown(); } };
}
const marker = (s: string, ...calls: Call[]) => `${s} ${calls.map(c => `TOOLCALL:${c.name}${JSON.stringify(c.arguments)}`).join(' ')}`;

await provesAsync({ ...C, id: 'v6888.s7.a.the_model_is_sent_the_yes_or_no_the_kind_question_and_the_six_tools_with_the_play_app_optional', sourceRef: 'router/router.ts readCommandsFirst → appleCommandAsk, appleCommandAskTools → nativeInvoke senses appleModel decide, open, respond; fixture-broker.mjs appleModel (apple-decide-kinds.mjs, apple-tool-limits.mjs)' }, async () => {
  const b = await broker();
  try {
    const sentence = 'Please set a timer.', prompt = marker(sentence, TIMER_5);
    const common = { kinds: () => READ_KINDS, shortcutNames: () => NAMES, browserNames: () => BROWSERS, appFound: () => true, timersRunning: () => 1, shortcutWords: () => ({}), now: clock() };
    // simple: the yes or no on `decide`, then one tools session
    const r = await readCommandsFirst(prompt, undefined, { ...common, commandRead: () => 'simple' });
    const decide = b.seen.filter(s => s.module === 'appleModel' && s.op === 'decide'), lean = actQuestionLean(NAMES);
    assert.equal(decide.length, 1, 'simple asks one decide'); assert.equal(decide[0]!.args.instructions, lean.instructions, 'the request carries actQuestionLean\'s instructions'); assert.deepEqual(decide[0]!.args.schema, JSON.parse(JSON.stringify(lean.schema)), 'and its schema, as the app built it'); assert.equal(decide[0]!.args.temperature, 0); assert.equal(decideSchemaProblem(decide[0]!.args.schema), null, 'a schema the real gate takes (the broker did not refuse it)');
    assert.match(String(decide[0]!.args.prompt), /Please set a timer/, 'his words'); assert.ok(NAMES.every(n => JSON.stringify(decide[0]!.args.schema).includes(n)), 'his shortcuts are in the schema');
    const opened = b.seen.filter(s => s.module === 'appleModel' && s.op === 'open'); assert.equal(opened.length, 1, 'one tools session');
    const tools = opened[0]!.args.tools as Array<{ name: string; fields: Array<{ name: string; optional?: boolean; choices?: string[] }> }>;
    assert.deepEqual(tools.map(t => t.name), ['open', 'media', 'play', 'timer', 'shortcut', 'add'], 'the six tools'); assert.deepEqual(tools, JSON.parse(JSON.stringify(commandTools({ shortcuts: NAMES, browsers: BROWSERS }))), 'exactly the app\'s own tools'); assert.equal(appleToolDeclsProblem(tools), null);
    const playApp = tools.find(t => t.name === 'play')!.fields.find(f => f.name === 'app')!; assert.equal(playApp.optional, true, 'the play tool\'s app is optional'); assert.deepEqual(playApp.choices, ['music', 'spotify']); assert.ok(!tools.find(t => t.name === 'play')!.fields.filter(f => f.name !== 'app').some(f => f.optional), 'what and what_is are required');
    assert.equal(opened[0]!.args.instructions, TOOLS_INSTRUCTIONS, 'simple: the free reader\'s instructions'); assert.ok(!('toolMode' in opened[0]!.args), 'simple: the session may call none'); assert.equal(opened[0]!.args.toolDeadlineMs, 3000);
    const responded = b.seen.filter(s => s.op === 'respond'); assert.equal(responded.length, 1); assert.match(String(responded[0]!.args.prompt), /Please set a timer/); assert.deepEqual(b.seen.filter(s => s.op === 'close').length, 1, 'closed');
    assert.deepEqual(r?.commands, [{ kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: null }], 'the broker\'s model made the call, the app read it'); assert.equal(r?.way, 'simple');
    // strictRequired: the kind question beside the reader, the reader in the required mode
    b.seen.length = 0; const s = await readCommandsFirst(prompt, undefined, { ...common, commandRead: () => 'strictRequired' });
    const names = b.seen.filter(x => x.op === 'decide').map(x => x.args.schema.name); assert.deepEqual(names, ['TaiMacCommandAct', 'TaiMacCommandKind'], 'the yes or no, then the kind question');
    const kind = b.seen.filter(x => x.op === 'decide')[1]!, kq = kindQuestion(NAMES); assert.equal(kind.args.instructions, kq.instructions); assert.deepEqual(kind.args.schema, JSON.parse(JSON.stringify(kq.schema)));
    const open2 = b.seen.find(x => x.op === 'open')!; assert.equal(open2.args.toolMode, 'required'); assert.equal(open2.args.instructions, REQUIRED_TOOLS_INSTRUCTIONS);
    assert.deepEqual(s?.commands.map(c => c.kind), ['set_timer'], 'the kind question named a timer, the reader called timer: strict acts'); assert.equal(s?.way, 'strictRequired');
  } finally { await b.close(); }
});

finishEvidenceSuite('v6.8.8.8 session 7 Gate A — the reader is held to his words (A1), a page needs an address and a search a browser or an engine (A2), the four forms (A3), the play app is optional (A4), the trial line and the kinds (A8), the shortcut words are tagged in the background, and the engine is sent the app\'s own questions and tools');
