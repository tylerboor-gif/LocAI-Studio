// v6.8.8.9 session 6, Gate R: the on-device read's misses, one cause at a time (R1, R2, R4, R5, R6, R8). The real router/commandRead.ts
// (actQuestionLean, commandTools, readCommand, oneNumberSaid, LIVE_COMMAND_KINDS) twice over: (a) Ty's recorded answers of 12-14
// (scripts/probe/fixtures/command-read-28c70b47.jsonl: sentence ids and Apple's answers, never his sentences) put back through today's code by
// the probe's own replay (scripts/probe/probes/replay-commands-lib.mjs rereadAnswers, formMetrics, rowRight, actedWrong) over the two made-up
// sample sets; (b) stand-in answers (a scripted `ask` and a scripted `askTools`) on made-up sentences. No model, no network, no clock read: a
// fixed made-up morning. $0.
// Proves: the replay gives 47 of 60 (first set) and 53 of 60 (held), false starts 0 and 2, pairs 11 and 9; c16, h-c07, h-c28 and h-c44 are now
// right; every id that was right before Gate R (the baseline lists below, ids only, taken from the code at the previous commit) still is; the acted
// wrong rows that want a command are c07 only. R1/R6 the yes or no's question names what the tools do (resume, go back, start a timer of a length)
// and says a story is no ask. R2 a timer with no amount takes the one number his sentence states ("Set a timer for five minutes"), not two
// ("two or three minutes"), and "a" is no number. R4 an app he did not say is Music; open and a play in one app is one command; a second call that
// names nothing he said is dropped only after an event (a search before it stays refused whole). R5 resume is a choice of the media tool and runs as
// play. R8 media is live, shortcuts are not.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { actQuestionLean, commandTools, readCommand, oneNumberSaid, LIVE_COMMAND_KINDS, READ_KIND_OF, READ_MEDIA_ACTIONS, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { playCandidates } from '../../src/utils/tai/mac/musicLibrary';
import { rereadAnswers, formMetrics, rowRight, actedWrong } from '../../scripts/probe/probes/replay-commands-lib.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = join(process.cwd());
const json = (f: string) => JSON.parse(readFileSync(join(root, 'scripts', 'probe', f), 'utf8'));
const first = json('command-samples.json'), held = json('command-samples-held.json');
const records = readFileSync(join(root, 'scripts', 'probe', 'fixtures', 'command-read-28c70b47.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const m = { readCommand, READ_KIND_OF, playCandidates };
type Row = { id: string; want?: unknown; runs: boolean };
const rows = { first: (await rereadAnswers(m, records, 'first', first)) as Row[], held: (await rereadAnswers(m, records, 'held', held)) as Row[] };
// Ids that were right at the commit before Gate R (the replay of the same file through that code), so none may come out wrong now.
const BEFORE = {
  first: 'c01 c02 c03 c04 c05 c06 c08 c09 c11 c13 c14 c15 c17 c18 c19 c20 c21 c22 c26 c27 c30 c31 c32 c33 c34 c35 c36 c37 c38 c40 c41 c42 c43 c44 c45 c46 c47 c48 c49 c50 c54 c55 c56 c57 c59 c60 n01 n02 n03 n04 n05 n06 n07 n08 n09 n10 n11 n12 n13 n14 n15 n16 n17 n18 n19 n20 n21 n22 n23 n24 n25 n26 n27 n28 n29 n30 n31 n32 n33 n34 n36 n37 n38 n39 n40 p01 p02 p03 p04 p05 p06 p07 p08 p09 p10 p11'.split(' '),
  held: 'h-c01 h-c02 h-c03 h-c04 h-c05 h-c08 h-c09 h-c10 h-c12 h-c13 h-c14 h-c15 h-c17 h-c18 h-c19 h-c20 h-c21 h-c22 h-c23 h-c24 h-c25 h-c26 h-c27 h-c29 h-c30 h-c31 h-c33 h-c34 h-c35 h-c36 h-c37 h-c38 h-c39 h-c40 h-c41 h-c42 h-c43 h-c45 h-c46 h-c47 h-c48 h-c49 h-c51 h-c54 h-c55 h-c56 h-c57 h-c58 h-c59 h-c60 h-n01 h-n02 h-n03 h-n04 h-n05 h-n06 h-n07 h-n08 h-n09 h-n10 h-n11 h-n13 h-n14 h-n15 h-n16 h-n17 h-n18 h-n20 h-n21 h-n22 h-n23 h-n24 h-n25 h-n26 h-n27 h-n28 h-n29 h-n30 h-n31 h-n32 h-n33 h-n34 h-n36 h-n37 h-n38 h-n39 h-n40 h-p01 h-p02 h-p03 h-p04 h-p05 h-p08 h-p10 h-p11 h-p12'.split(' '),
};
const rightIds = (set: 'first' | 'held') => new Set(rows[set].filter((r) => rowRight(r)).map((r) => r.id));

const NOW = new Date(2031, 0, 6, 9, 0, 0);   // a made-up fixed Monday morning
const SHORTCUTS = ['Morning Mode'], CHOICES: ReadChoices = { shortcuts: SHORTCUTS, browsers: ['Safari', 'Chrome'], today: () => NOW };
type Call = { name: string; arguments: Record<string, unknown> };
const clock = () => { let t = 1000; return () => (t += 7); };
const read = (said: string, calls: Call[], choices: ReadChoices = CHOICES) => readCommand(said, { candidate: 'simple', ask: async () => ({ values: { act: true }, ms: 1 }), askTools: async () => ({ calls, ms: 5, order: 'model' }), choices, now: clock() });
const decl = (name: string) => commandTools(CHOICES).find((t) => t.name === name)!;

await provesAsync({ ...C, id: 'v6889.s6.r.his_fixture_replayed_through_today_code_gives_47_and_53_and_the_four_rows_right', sourceRef: 'router/commandRead.ts readCommand over command-read-28c70b47.jsonl (R1 to R8)' }, async () => {
  const a = formMetrics(rows.first as never, 'cmd'), b = formMetrics(rows.held as never, 'cmd');
  assert.equal(a.cmdRight, 47, 'first set right'); assert.equal(b.cmdRight, 53, 'held set right');
  assert.equal(a.cmdFalseStarts, 0); assert.equal(b.cmdFalseStarts, 2, 'false starts');
  assert.equal(a.cmdPairsRight, 11); assert.equal(b.cmdPairsRight, 9, 'pairs');
  assert.equal(a.cmdFailed + b.cmdFailed, 0, 'no read failed');
  const f = rightIds('first'), h = rightIds('held');
  for (const id of ['c16']) assert.ok(f.has(id), `${id} (R4: an app he did not say is Music) is right`);
  for (const id of ['h-c07', 'h-c28', 'h-c44']) assert.ok(h.has(id), `${id} (R2 one number; R4 open and play in one app; R4 a second call dropped after an event) is right`);
  const lost = [...BEFORE.first.filter((id) => !f.has(id)), ...BEFORE.held.filter((id) => !h.has(id))]; assert.deepEqual(lost, [], 'nothing that was right before is wrong now');
  assert.deepEqual([...rows.first, ...rows.held].filter((r) => actedWrong(r as never)).filter((r) => r.want).map((r) => r.id), ['c07'], 'the acted-wrong rows that want a command: c07 (the recorded answer is still pause)');
  assert.deepEqual(rows.held.filter((r) => actedWrong(r as never) && !r.want).map((r) => r.id), ['h-n12', 'h-n19'], 'the two stories that acted before still act in the recorded answers (R1 and R6 show on his Mac only)');
});

proves({ ...C, id: 'v6889.s6.r1.the_yes_or_no_lists_what_the_tools_do_and_says_a_story_is_no_ask', sourceRef: 'router/commandRead.ts actQuestionLean (R1, R6)' }, () => {
  const d = (actQuestionLean([]).schema.fields[0] as { description: string }).description;
  assert.match(d, /to play, resume, pause, skip ahead or go back, or play something he names/, 'the media list is the tools\'');
  assert.match(d, /to start a timer of a length, cancel a timer or say how long is left on one/, 'the timer list is the tools\'');
  assert.match(d, /tells her of something that was done or happened/, 'a story is no ask (R6)');
  assert.doesNotMatch(d, /to play, pause or skip,/, 'the shorter list of before is gone');
  const withShortcuts = (actQuestionLean(['Morning Mode']).schema.fields[0] as { description: string }).description;
  assert.match(withShortcuts, /to run one of his shortcuts \(Morning Mode\)/); assert.match(withShortcuts, /tells her of something that was done or happened/);
});

proves({ ...C, id: 'v6889.s6.r5.resume_is_a_choice_of_the_media_tool_and_the_label_has_an_example', sourceRef: 'router/commandRead.ts fieldsOf media, timer (R5, R2)' }, () => {
  const action = decl('media').fields.find((f) => f.name === 'action')!;
  assert.deepEqual(action.choices, [...READ_MEDIA_ACTIONS]); assert.ok(action.choices!.includes('resume') && action.choices!.includes('play') && action.choices!.includes('pause'));
  const label = decl('timer').fields.find((f) => f.name === 'label')!; assert.match(label.description, /for the bread: bread/, 'the label\'s example');
  assert.match(decl('play').fields.find((f) => f.name === 'what')!.description, /Song by Artist/, 'the play asks for the artist with the song');
});

await provesAsync({ ...C, id: 'v6889.s6.r2.a_timer_with_no_amount_takes_the_one_number_he_said_and_never_guesses_between_two', sourceRef: 'router/commandRead.ts oneNumberSaid, commandOutcome (R2)' }, async () => {
  assert.equal(oneNumberSaid('Set a timer for five minutes.'), 5); assert.equal(oneNumberSaid('Timer, 12 minutes.'), 12);
  assert.equal(oneNumberSaid('Set a timer for an hour.'), null, '"a" and "an" are no number'); assert.equal(oneNumberSaid('Set a timer for two or three minutes.'), null, 'two numbers: not guessed');
  assert.equal(oneNumberSaid('Play something.'), null);
  const set = { name: 'timer', arguments: { action: 'set', unit: 'minutes' } };
  const one = await read('Set a timer for five minutes.', [set]);
  assert.equal(one.commands.length, 1); const c1 = one.commands[0] as { kind: string; amount?: number; unit?: string };
  assert.deepEqual([c1.kind, c1.amount, c1.unit], ['set_timer', 5, 'minutes'], 'five minutes from his one number');
  assert.deepEqual([one.readings[0]].map((r) => [(r as { kind: string }).kind, (r as { amount: number | null }).amount]), [['timer', 5]], 'the reading says what ran');
  const two = await read('Set a timer for two or three minutes.', [set]); assert.deepEqual(two.commands, [], 'two numbers: no command'); assert.equal(two.trace.named[0]!.commandWhy, 'timer amount not read', 'and the reason says so');
  const none = await read('Set a timer for a while, in minutes.', [set]); assert.deepEqual(none.commands, [], 'no number: no command');
  const given = await read('Set a timer for five minutes.', [{ name: 'timer', arguments: { action: 'set', amount: '7', unit: 'minutes' } }]);
  assert.equal((given.commands[0] as { amount?: number }).amount, 7, 'an amount the reader gave is used as before');
});

await provesAsync({ ...C, id: 'v6889.s6.r4.an_app_he_did_not_say_is_music_open_and_play_in_one_app_is_one_command_a_second_call_is_dropped_only_after_an_event', sourceRef: 'router/commandRead.ts settle (R4)' }, async () => {
  // (1) a play in an app he never named
  const sp = await read('Play my Sunday Slow playlist.', [{ name: 'play', arguments: { what: 'Sunday Slow', what_is: 'playlist', app: 'spotify' } }]);
  assert.deepEqual(sp.commands, [{ kind: 'play', app: 'music', what: 'Sunday Slow', whatIs: 'playlist' }], 'Music, not the Spotify he did not say'); assert.deepEqual(sp.trace.r4, ['app spotify left out']);
  const sc = await read('Skip this one.', [{ name: 'media', arguments: { action: 'next', app: 'spotify' } }]); assert.deepEqual(sc.commands, [{ kind: 'media', app: 'music', action: 'next' }], 'a control too');
  const said = await read('Hit play on Spotify.', [{ name: 'media', arguments: { action: 'play', app: 'spotify' } }]); assert.deepEqual(said.commands, [{ kind: 'media', app: 'spotify', action: 'play' }], 'an app he did say stays'); assert.equal(said.trace.r4, undefined);
  // (2) open X then a play of X
  const open = { name: 'open', arguments: { which: 'app', target: 'Spotify', browser: 'default' } };
  const press = await read('Hit play on Spotify.', [open, { name: 'play', arguments: { what: 'music', what_is: 'unsure', app: 'spotify' } }]);
  assert.deepEqual(press.commands, [{ kind: 'media', app: 'spotify', action: 'play' }], 'a play naming only the tool\'s own value is a play press'); assert.equal(press.readings.length, 1);
  const named = await read('Open Spotify and play the album Lanternfold by the Ash Quills.', [open, { name: 'play', arguments: { what: 'Lanternfold', what_is: 'album', app: 'spotify' } }]);
  assert.deepEqual(named.commands, [{ kind: 'play', app: 'spotify', what: 'Lanternfold', whatIs: 'album' }], 'open and a named play in the same app: the play'); assert.equal(named.readings.length, 1);
  const other = await read('Open Notes and play the album Lanternfold by the Ash Quills in Spotify.', [{ name: 'open', arguments: { which: 'app', target: 'Notes', browser: 'default' } }, { name: 'play', arguments: { what: 'Lanternfold', what_is: 'album', app: 'spotify' } }]);
  assert.deepEqual(other.commands.map((c) => c.kind), ['open_app', 'play'], 'a different app: both stay');
  // (3) a second call that names nothing he said: dropped after an event, kept refused after a search
  const evt = { name: 'add', arguments: { what: 'event' } }, invented = { name: 'shortcut', arguments: { shortcut: 'Morning Mode' } };
  const after = await read('Add Dentist on Friday at 3 PM.', [evt, invented]); assert.deepEqual(after.commands.map((c) => c.kind), ['add_event'], 'the event stands'); assert.match(String(after.trace.r4), /second call dropped: no word of the shortcut Morning Mode is a word he said/);
  const rem = await read('Remind me to call the venue tomorrow at 3 PM.', [{ name: 'add', arguments: { what: 'reminder' } }, invented]); assert.deepEqual(rem.commands.map((c) => c.kind), ['add_reminder'], 'a reminder first: the same');
  const search = { name: 'open', arguments: { which: 'search', target: 'desk lamps', browser: 'Chrome' } };
  const afterSearch = await read('Search desk lamps in Chrome.', [search, invented]); assert.deepEqual(afterSearch.commands, [], 'after a search it is refused whole, as before (n19)'); assert.match(afterSearch.trace.why ?? '', /no word of the shortcut Morning Mode is a word he said/); assert.equal(afterSearch.trace.r4, undefined);
});

await provesAsync({ ...C, id: 'v6889.s6.r5.resume_reads_as_play', sourceRef: 'router/commandRead.ts toolOutcome media (R5)' }, async () => {
  const r = await read('Resume the music.', [{ name: 'media', arguments: { action: 'resume', app: 'music' } }]);
  assert.deepEqual(r.commands, [{ kind: 'media', app: 'music', action: 'play' }], 'resume runs as play'); assert.deepEqual(r.readings, [{ kind: 'media', app: 'music', action: 'play' }]);
  const bad = await read('Resume the music.', [{ name: 'media', arguments: { action: 'rewind', app: 'music' } }]); assert.deepEqual(bad.commands, [], 'a choice that is not one is no command');
});

proves({ ...C, id: 'v6889.s6.r8.media_is_live_and_shortcuts_are_not', sourceRef: 'router/commandRead.ts LIVE_COMMAND_KINDS (R8)' }, () => {
  // v6.9.1 s1 (rule 19, Gate C): no kind is read on this Mac until he turns it on, so media is no longer live by default either.
  assert.ok(!LIVE_COMMAND_KINDS.includes('shortcut'), 'shortcuts stay on the deep brain');
  for (const k of ['media', 'timer', 'browser', 'calendar_event', 'reminder', 'open_app', 'play']) assert.ok(!LIVE_COMMAND_KINDS.includes(k as never), `${k} starts on the deep brain`);
});

finishEvidenceSuite('v6889-s6-gate-r');
