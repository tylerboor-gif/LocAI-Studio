// v6.8.8.8 session 10Z, Gate F (tests/ side), rows F5a to F5k: what Ty's replay of 12-14 showed, tuned in the on-device command read.
// F5a  an event or a reminder stands when LocAI's draft is whole or read any one of a title, a day or a time (draftOf).
// F5b  a timer whose unit is not his word is set in his unit when exactly one of the tool's units is his word and the length is a
//      whole number of it that his sentence says (timerInHisUnit, numbersSaid).
// F5e  a page with no address, no browser named, whose target is an app this Mac has, is opening that app (trace.pageIsApp).
// F5f  the same call twice in one answer is one call; two plays that are the same play after the library's spelling are one.
// F5g  a search's engine is kept only when LocAI holds its address (heldEngine); browserTarget refuses one it does not hold.
// F5h  a timer set call with no length, beside another call, in a sentence naming no timer or unit, is left out.
// F5i  an answer's only `add` call is taken as the other kind when only the other kind's draft is whole (addKindOf).
// Real modules: router/commandRead.ts readCommand and its exports, mac/commands.ts browserTarget. Stubbed: the yes or no and the
// reader's tools (stand-ins for Apple's model), his Mac's app list and Music library (choices). Made-up sentences and names; a fixed
// made-up clock (2030-01-09 09:00 local), never today. No Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readCommand, commandOutcome, draftOf, addKindOf, heldEngine, timerInHisUnit, numbersSaid, type CommandAsk, type CommandAskTools, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { browserTarget } from '../../src/utils/tai/mac/commands';
import { SEARCH_ENGINES, type MacCommand } from '../../src/utils/tai/mac/macCommand';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const TODAY = () => new Date(2030, 0, 9, 9, 0);   // a made-up fixed morning
const yes: CommandAsk = async () => ({ values: { act: true }, ms: 1 });
type Call = { name: string; arguments: Record<string, unknown> };
const reads = (calls: Call[]): CommandAskTools => (async () => ({ calls, ms: 2, order: 'model' as const })) as unknown as CommandAskTools;
const readOf = (said: string, calls: Call[], choices: ReadChoices = {}) => readCommand(said, { candidate: 'simple', ask: yes, askTools: reads(calls), choices: { today: TODAY, appFound: () => true, ...choices } });
const timer = (amount: string, unit: string): Call => ({ name: 'timer', arguments: { action: 'set', amount, unit } });
const open = (which: string, target: string, extra: Record<string, unknown> = {}): Call => ({ name: 'open', arguments: { which, target, browser: 'default', ...extra } });
const add = (what: 'event' | 'reminder'): Call => ({ name: 'add', arguments: { what } });
const kinds = (r: { commands: MacCommand[] }) => r.commands.map(c => c.kind);
const TIMER_WHY = 'a timer with no length, beside another call, in a sentence naming no timer or unit';

/* ───────────────────────── F5a ───────────────────────── */
proves({ ...C, id: 'v6888.s10z.f5a.an_event_or_reminder_stands_when_its_draft_is_whole_or_read_any_one_of_a_title_a_day_or_a_time', sourceRef: 'router/commandRead.ts commandOutcome, draftOf; senses/calendarDraft.ts, senses/reminderDraft.ts (read)' }, () => {
  const ev = { kind: 'calendar_event' } as const, rem = { kind: 'reminder' } as const;
  // whole
  assert.equal(draftOf('calendar_event', 'Add Dentist on Friday at 3 PM', TODAY()).whole, true);
  assert.equal(draftOf('reminder', 'Remind me to pack tomorrow at 8 p.m.', TODAY()).whole, true);
  assert.equal(commandOutcome(ev, 'Add Dentist on Friday at 3 PM', TODAY()).command?.kind, 'add_event');
  // one of the three read: a day alone, a time alone, a title alone; the command stands and carries his words
  const day = commandOutcome(rem, 'Remind me tomorrow.', TODAY()); assert.deepEqual(day.command, { kind: 'add_reminder', said: 'Remind me tomorrow.' }); assert.equal(day.why, null);
  const d = draftOf('reminder', 'Remind me tomorrow.', TODAY()); assert.equal(d.whole, false); assert.ok(d.read > 0, 'it read the day');
  const time = commandOutcome(ev, 'Put something at 3 PM.', TODAY()); assert.equal(time.command?.kind, 'add_event', `a time alone: ${time.why}`);
  const noTime = commandOutcome(ev, 'Dentist on Friday.', TODAY()); assert.equal(noTime.command?.kind, 'add_event', `a title and a day, no time: ${noTime.why}`);
  // none of the three: no command, and the why says so
  for (const [r, said, word] of [[ev, 'Type session 9 works in text edit.', 'event'], [rem, 'Remind me.', 'reminder']] as const) {
    // v6.8.8.10 s1 (0.1), rule 19: a sentence that names no event or reminder says so in its why, and is quiet (nothing told to the deep brain).
    const o = commandOutcome(r, said, TODAY()); assert.equal(o.command, null, said); assert.equal(o.why, said.startsWith('Remind') ? `the ${word}'s draft read no title, day or time` : `the ${word}'s draft read no title, day or time, and he names no ${word}`);
    assert.deepEqual(draftOf(r.kind, said, TODAY()), { whole: false, read: 0, when: false });   // v6.8.8.10 s1 (0.1), rule 19: draftOf also says whether a day or time was read
  }
  assert.equal(commandOutcome(ev, '  ', TODAY()).why, 'nothing said to draft from');
});
await provesAsync({ ...C, id: 'v6888.s10z.f5a.through_readCommand_a_draft_that_read_something_runs_and_one_that_read_nothing_goes_to_the_deep_brain_with_its_why', sourceRef: 'router/commandRead.ts readCommand → settle (draft:)' }, async () => {
  const stands = await readOf('Remind me tomorrow.', [add('reminder')]); assert.deepEqual(kinds(stands), ['add_reminder'], String(stands.trace.why)); assert.equal(stands.trace.why, null); assert.equal(stands.tried, null);
  const none = await readOf('Type session 9 works in text edit.', [open('app', 'text edit'), add('event')]);
  assert.deepEqual(none.commands, [], 'all or nothing: the open is not run either'); assert.equal(none.trace.why, "draft: the event's draft read no title, day or time, and he names no event"); assert.equal(none.tried, null, 'v6.8.8.10 s1 (0.1), rule 19: he named no event, so the deep brain is not told of one');
  const told = await readOf('Add an event.', [add('event')]); assert.deepEqual(told.commands, []); assert.match(String(told.tried), /event/, 'a kind he named, with nothing to draft, is still told');
});

/* ───────────────────────── F5b ───────────────────────── */
proves({ ...C, id: 'v6888.s10z.f5b.numbersSaid_reads_digits_count_words_and_a_tens_word_with_a_unit_word', sourceRef: 'router/commandRead.ts numbersSaid; senses/reminderDraft.ts COUNT_WORDS' }, () => {
  assert.deepEqual([...numbersSaid(['set', 'two', 'hour', 'timer'])], [2]); assert.ok(numbersSaid(['set', 'a', 'two', 'hour', 'timer']).has(2), '"a" is a count word too (one), which the guard may use');
  assert.deepEqual([...numbersSaid(['90', 'minutes'])], [90]);
  assert.ok(numbersSaid(['twenty', 'five', 'minutes']).has(25) && numbersSaid(['twenty', 'five', 'minutes']).has(20) && numbersSaid(['twenty', 'five']).has(5));
  assert.equal(numbersSaid(['quiet', 'timer']).size, 0);
});
proves({ ...C, id: 'v6888.s10z.f5b.timerInHisUnit_sets_the_timer_in_the_one_unit_he_said_when_its_whole_number_is_in_his_sentence', sourceRef: 'router/commandRead.ts timerInHisUnit' }, () => {
  const t = (amount: number, unit: 'seconds' | 'minutes' | 'hours', label: string | null = null): MacCommand => ({ kind: 'set_timer', ms: amount * (unit === 'hours' ? 3_600_000 : unit === 'minutes' ? 60_000 : 1000), amount, unit, label });
  assert.deepEqual(timerInHisUnit(t(120, 'minutes'), 'Hey, can you set a two hour timer?'), t(2, 'hours'));
  assert.deepEqual(timerInHisUnit(t(90, 'minutes'), 'Set a timer for 2 hours.'), null, '90 minutes is not a whole number of hours he said');
  assert.deepEqual(timerInHisUnit(t(120, 'minutes', 'tea'), 'Set a 2 hour timer for tea.'), t(2, 'hours', 'tea'), 'the label is kept');
  assert.equal(timerInHisUnit(t(2, 'hours'), 'Set a two hour timer.'), null, 'his unit already: nothing to change');
  assert.equal(timerInHisUnit(t(5, 'minutes'), 'Start a three minute timer, and also a one hour timer.'), null, 'two units are his words');
  assert.equal(timerInHisUnit({ kind: 'cancel_timer' }, 'Cancel the two hour timer.'), null);
});
await provesAsync({ ...C, id: 'v6888.s10z.f5b.through_readCommand_the_unit_he_said_is_the_one_set_and_the_trace_says_so_and_the_unguarded_cases_stay_refused', sourceRef: 'router/commandRead.ts readCommand → settle (timerInHisUnit, trace.timerUnit, groundCheck)' }, async () => {
  const two = await readOf('Hey, can you set a two hour timer?', [timer('120', 'minutes')]);
  assert.deepEqual(two.commands, [{ kind: 'set_timer', ms: 7_200_000, amount: 2, unit: 'hours', label: null }], String(two.trace.why)); assert.equal(two.trace.why, null); assert.deepEqual(two.trace.timerUnit, { read: '120 minutes', set: '2 hours' });
  assert.deepEqual(two.readings, [{ kind: 'timer', action: 'set', amount: 2, unit: 'hours', label: null }], 'the reading says what is set');
  // digits: "90 minutes" read as 1.5 hours; minutes is his word, 90 is said: set as 90 minutes
  const ninety = await readOf('Set a timer for 90 minutes', [timer('1.5', 'hours')]);
  assert.deepEqual(ninety.commands, [{ kind: 'set_timer', ms: 5_400_000, amount: 90, unit: 'minutes', label: null }], String(ninety.trace.why)); assert.deepEqual(ninety.trace.timerUnit, { read: '1.5 hours', set: '90 minutes' });
  // two units in his sentence, and 5 is not in it: refused
  const both = await readOf('Start a three minute timer, and also a one hour timer.', [timer('300', 'seconds')]);
  assert.deepEqual(both.commands, []); assert.match(String(both.trace.why), /^check: the timer's unit "seconds" is not a word he said/); assert.equal(both.trace.timerUnit, undefined);
  // one unit his word, but 5 is not in his sentence ("three"): refused
  const alone = await readOf('Start a three minute timer.', [timer('300', 'seconds')]);
  assert.deepEqual(alone.commands, []); assert.match(String(alone.trace.why), /^check: the timer's unit "seconds" is not a word he said/);
  // a clock time read as a timer in hours: no unit word of the tool's in his sentence: refused
  const eight = await readOf('Remind me to pack tomorrow at 8 PM.', [timer('8', 'hours')]);
  assert.deepEqual(eight.commands, []); assert.equal(eight.trace.timerUnit, undefined);
  // the unit he said, as read: as before
  const same = await readOf('Set a timer for 8 hours.', [timer('8', 'hours')]); assert.deepEqual(kinds(same), ['set_timer']); assert.equal(same.trace.timerUnit, undefined);
});

/* ───────────────────────── F5e ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10z.f5e.a_page_with_no_address_and_no_browser_named_is_opening_the_app_when_this_mac_has_it', sourceRef: 'router/commandRead.ts settle (pageIsApp), webAddressLike' }, async () => {
  const said = 'Bring up Lanternfold.';
  const asked: string[] = [];
  const app = await readOf(said, [open('page', 'Lanternfold')], { appFound: (n: string) => { asked.push(n); return true; } });
  assert.deepEqual(app.commands, [{ kind: 'open_app', name: 'Lanternfold' }], String(app.trace.why)); assert.equal(app.trace.why, null); assert.deepEqual(app.trace.pageIsApp, ['Lanternfold']); assert.deepEqual(app.readings, [{ kind: 'open_app', name: 'Lanternfold' }]);
  assert.deepEqual(asked, ['Lanternfold', 'Lanternfold'].slice(0, asked.length), 'the Mac was asked about the name'); assert.ok(asked.length >= 1);
  // not an app, or no answer: refused as before
  for (const [label, found] of [['false', () => false], ['null', () => null], ['a rejection', () => Promise.reject(new Error('senses is down'))]] as const) {
    const r = await readOf(said, [open('page', 'Lanternfold')], { appFound: found as never });
    assert.deepEqual(r.commands, [], label); assert.equal(r.trace.why, 'check: a page with no address', label); assert.equal(r.trace.pageIsApp, undefined, label);
  }
  const noCheck = await readCommand(said, { candidate: 'simple', ask: yes, askTools: reads([open('page', 'Lanternfold')]), choices: { today: TODAY } });
  assert.deepEqual(noCheck.commands, [], 'no app list given: refused'); assert.equal(noCheck.trace.why, 'check: a page with no address');
  // a browser named: not converted
  const named = await readOf(said, [open('page', 'Lanternfold', { browser: 'Safari' })], { browsers: ['Safari'] });
  assert.deepEqual(named.commands, []); assert.equal(named.trace.why, 'check: a page with no address'); assert.equal(named.trace.pageIsApp, undefined);
  // a web address: not converted, and the Mac is not asked about an app
  const web = await readOf('Open example.com.', [open('page', 'example.com')], { appFound: (n: string) => { asked.push(`web:${n}`); return true; } });
  assert.deepEqual(web.commands, [{ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null }]); assert.equal(web.trace.pageIsApp, undefined); assert.ok(!asked.some(a => a.startsWith('web:')), 'asked nothing of Senses for a web address');
  const scheme = await readOf('Open https://example.com/a', [open('page', 'https://example.com/a')]); assert.equal(scheme.commands[0]?.kind, 'browser'); assert.equal(scheme.trace.pageIsApp, undefined);
});

/* ───────────────────────── F5f ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10z.f5f.the_same_call_twice_in_one_answer_is_one_call_and_says_so_in_the_trace', sourceRef: 'router/commandRead.ts readCommand readWith (the same call again)' }, async () => {
  const said = 'Open Notes.';
  const two = await readOf(said, [open('app', 'Notes'), open('app', 'Notes')]);
  assert.deepEqual(two.commands, [{ kind: 'open_app', name: 'Notes' }], 'one command, not two'); assert.equal(two.trace.why, null); assert.equal(two.trace.order, undefined, 'one command has no order to tell');
  assert.deepEqual(two.trace.ignored, [{ name: 'open', why: 'the same call again' }]); assert.equal(two.trace.calls?.length, 2, 'both calls are kept as the route returned them');
  const four = await readOf('Add Dentist on Friday at 3 PM', [add('event'), add('event'), add('event'), add('event')]);
  assert.deepEqual(kinds(four), ['add_event']); assert.equal(four.trace.ignored.filter(i => i.why === 'the same call again').length, 3, 'each later copy named');
  // before the two-call limit: two copies and a different call are two calls, not three
  const mixed = await readOf('Open Notes, then Calendar.', [open('app', 'Notes'), open('app', 'Notes'), open('app', 'Calendar')]);
  assert.deepEqual(mixed.commands.map(c => (c as { name: string }).name), ['Notes', 'Calendar']); assert.deepEqual(mixed.trace.ignored, [{ name: 'open', why: 'the same call again' }]);
  // different arguments are different calls
  const different = await readOf('Open Notes, then Calendar.', [open('app', 'Notes'), open('app', 'Calendar')]); assert.equal(different.commands.length, 2); assert.deepEqual(different.trace.ignored, []);
});
await provesAsync({ ...C, id: 'v6888.s10z.f5f.two_plays_of_the_same_name_after_the_librarys_spelling_are_one_play', sourceRef: 'router/commandRead.ts settle (canonical, sameCommand)' }, async () => {
  const library = { libraryFind: (what: string) => (/moss|lantern/i.test(what) ? { has: true, canonical: 'Moss & Lantern' } : { has: false }) };
  const play = (what: string): Call => ({ name: 'play', arguments: { what, what_is: 'album', app: 'music' } });
  const said = 'Play Moss and Lantern.';
  const two = await readOf(said, [play('moss'), play('lantern')], library);
  assert.deepEqual(two.commands, [{ kind: 'play', app: 'music', what: 'Moss & Lantern', whatIs: 'album' }], String(two.trace.why)); assert.equal(two.trace.sameCommand, true); assert.equal(two.readings.length, 1, 'one reading too'); assert.equal(two.trace.order, undefined);
  // two different plays stay two (the library holds each by its own name)
  const other = await readOf('Play Moss, then Quarry.', [play('moss'), play('quarry')], { libraryFind: (what: string) => ({ has: true, canonical: what === 'moss' ? 'Moss & Lantern' : 'Quarry Hymns' }) });
  assert.equal(other.commands.length, 2); assert.equal(other.trace.sameCommand, undefined);
});

/* ───────────────────────── F5g ───────────────────────── */
proves({ ...C, id: 'v6888.s10z.f5g.heldEngine_keeps_an_engine_only_when_LocAI_holds_its_address', sourceRef: 'router/commandRead.ts heldEngine; mac/macCommand.ts SEARCH_ENGINES' }, () => {
  assert.equal(heldEngine('DuckDuckGo'), 'DuckDuckGo'); assert.equal(heldEngine('  Duck Duck Go '), 'Duck Duck Go', 'spaces and case do not matter to the lookup'); assert.equal(heldEngine('YouTube'), 'YouTube');
  for (const e of Object.values(SEARCH_ENGINES)) assert.equal(heldEngine(e.name), e.name, `${e.name} is held`);
  assert.equal(heldEngine('Spotify'), null); assert.equal(heldEngine('Frobnitz'), null);
  assert.equal(heldEngine(null), null); assert.equal(heldEngine(''), null); assert.equal(heldEngine('none'), null); assert.equal(heldEngine(7), null);
});
proves({ ...C, id: 'v6888.s10z.f5g.browserTarget_refuses_an_engine_it_holds_no_address_for_and_no_longer_searches_Google_in_its_place', sourceRef: 'mac/commands.ts browserTarget' }, () => {
  const search = (engine: string | null) => browserTarget({ kind: 'browser', browser: null, action: 'search', target: 'lanternfold', engine });
  const r = search('Spotify'); assert.ok('refused' in r, JSON.stringify(r));
  assert.equal((r as { refused: string }).refused, `I don't have an address for searching Spotify; I can search ${[...new Set(Object.values(SEARCH_ENGINES).map(e => e.name))].join(', ')}`);
  assert.doesNotMatch(JSON.stringify(r), /google\.com\/search/);
  assert.deepEqual(search(null), { url: 'https://www.google.com/search?q=lanternfold', what: 'Google for “lanternfold”', note: null }, 'no engine named: Google, as before');
  assert.deepEqual(search('Bing'), { url: 'https://www.bing.com/search?q=lanternfold', what: 'Bing for “lanternfold”', note: null });
});
await provesAsync({ ...C, id: 'v6888.s10z.f5g.through_readCommand_a_search_on_an_engine_not_held_with_no_browser_is_a_search_naming_none_and_does_not_run', sourceRef: 'router/commandRead.ts browserOutcome (heldEngine), commandCheck' }, async () => {
  const said = 'Search Lanternfold on Spotify, then play Lanternfold.';
  const p09 = await readOf(said, [open('search', 'Lanternfold', { engine: 'Spotify' }), { name: 'play', arguments: { what: 'Lanternfold', what_is: 'album', app: 'spotify' } }]);
  assert.deepEqual(p09.commands, [], 'ran 0'); assert.equal(p09.trace.why, 'check: a search naming no browser or engine'); assert.deepEqual(p09.trace.named[0]!.reading, { kind: 'browser', browser: null, action: 'search', target: 'Lanternfold', engine: null }, 'the engine he did not name rightly is not kept');
  const held = await readOf('Search Lanternfold on Bing.', [open('search', 'Lanternfold', { engine: 'Bing' })]); assert.deepEqual(held.commands, [{ kind: 'browser', browser: null, action: 'search', target: 'Lanternfold', engine: 'Bing' }]);
  const browser = await readOf('Search Lanternfold in Safari.', [open('search', 'Lanternfold', { engine: 'Spotify', browser: 'Safari' })], { browsers: ['Safari'] });
  assert.deepEqual(browser.commands, [{ kind: 'browser', browser: 'Safari', action: 'search', target: 'Lanternfold', engine: null }], 'a browser named: the search runs, with no engine');
});

/* ───────────────────────── F5h ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10z.f5h.a_timer_with_no_length_beside_another_call_in_a_sentence_naming_no_timer_or_unit_is_left_out', sourceRef: 'router/commandRead.ts readCommand readWith (emptyTimer, otherRead, timerSaid)' }, async () => {
  const noLength: Call = { name: 'timer', arguments: { action: 'set' } };
  const said = 'Remind me to call Dana on Monday at 10:15 AM.';
  const beside = await readOf(said, [noLength, add('reminder')]);
  assert.deepEqual(kinds(beside), ['add_reminder'], String(beside.trace.why)); assert.ok(beside.trace.ignored.some(i => i.name === 'timer' && i.why === TIMER_WHY), JSON.stringify(beside.trace.ignored)); assert.equal(beside.trace.calls?.length, 2, 'the route\'s calls are kept whole');
  const other = await readOf(said, [add('reminder'), noLength]); assert.deepEqual(kinds(other), ['add_reminder'], 'whichever comes first');
  // alone: as before (no command; not left out for this reason)
  const alone = await readOf(said, [noLength]); assert.deepEqual(alone.commands, []); assert.ok(!alone.trace.ignored.some(i => i.why === TIMER_WHY), JSON.stringify(alone.trace.ignored));
  // beside another call that is itself not read: nothing else was read, so it is kept (and the answer is no command)
  const unread = await readOf(said, [noLength, { name: 'media', arguments: { app: 'music', action: 'bogus' } }]); assert.ok(!unread.trace.ignored.some(i => i.why === TIMER_WHY), 'nothing else was read, so the timer call stays');
  // his sentence names a timer, or a unit: the call stays
  const named = await readOf('Set a timer, and remind me to call Dana on Monday at 10:15 AM.', [noLength, add('reminder')]);
  assert.ok(!named.trace.ignored.some(i => i.why === TIMER_WHY), JSON.stringify(named.trace.ignored)); assert.deepEqual(named.trace.retried?.first, ['timer', 'add'], 'the timer call was read and kept as named, with no command of its own');
  assert.equal(named.trace.retried?.why, 'timer-with-clock-time', 'with a clock time in his sentence it is asked once more without the timer tool (s10 A3), as before this row'); assert.deepEqual(kinds(named), ['add_reminder']);
  for (const unit of ['Remind me in ten minutes to call Dana.', 'Remind me in an hour to call Dana.', 'Remind me in 30 seconds to call Dana.']) {
    const r = await readOf(unit, [noLength, add('reminder')]); assert.ok(!r.trace.ignored.some(i => i.why === TIMER_WHY), `${unit}: ${JSON.stringify(r.trace.ignored)}`);
  }
  // a timer with a length is not an empty timer
  const full = await readOf(said, [timer('5', 'minutes'), add('reminder')]); assert.ok(!full.trace.ignored.some(i => i.why === TIMER_WHY));
});

/* ───────────────────────── F5i ───────────────────────── */
proves({ ...C, id: 'v6888.s10z.f5i.addKindOf_takes_the_only_add_call_as_the_other_kind_only_when_the_named_draft_is_not_whole_and_the_others_is', sourceRef: 'router/commandRead.ts addKindOf' }, () => {
  const said = 'Remind me to call the plumber on Monday at 10:15 AM.';
  assert.deepEqual(addKindOf('calendar_event', said, TODAY(), true), { kind: 'reminder', by: 'other' }, 'the h-c54 shape');
  assert.deepEqual(addKindOf('calendar_event', said, TODAY(), false), { kind: 'calendar_event', by: 'named' }, 'not the only add call: as named');
  assert.deepEqual(addKindOf('reminder', said, TODAY(), true), { kind: 'reminder', by: 'named' }, 'a whole named kind stays');
  assert.deepEqual(addKindOf('calendar_event', 'Add Dentist on Friday at 3 PM', TODAY(), true), { kind: 'calendar_event', by: 'named' });
  assert.deepEqual(addKindOf('calendar_event', 'Type session 9 works in text edit.', TODAY(), true), { kind: 'calendar_event', by: 'named' }, 'neither whole: as named');
  assert.deepEqual(addKindOf('reminder', '  ', TODAY(), true), { kind: 'reminder', by: 'named' });
});
await provesAsync({ ...C, id: 'v6888.s10z.f5i.through_readCommand_an_event_call_for_a_whole_reminder_is_a_reminder_two_adds_keep_both_and_a_whole_named_kind_stays', sourceRef: 'router/commandRead.ts settle (addKind)' }, async () => {
  const said = 'Remind me to call the plumber on Monday at 10:15 AM.';
  const c54 = await readOf(said, [add('event')]);
  assert.deepEqual(kinds(c54), ['add_reminder'], String(c54.trace.why)); assert.deepEqual(c54.trace.addKind, [{ named: 'calendar_event', as: 'reminder' }]); assert.deepEqual(c54.readings, [{ kind: 'reminder' }]);
  const reverse = await readOf('Add Dentist on Friday at 3 PM', [add('reminder')]);
  assert.deepEqual(kinds(reverse), ['add_event'], 'the other way: a reminder call for a whole event'); assert.deepEqual(reverse.trace.addKind, [{ named: 'reminder', as: 'calendar_event' }]);
  // a whole named kind stays, no trace
  const whole = await readOf('Add Dentist on Friday at 3 PM', [add('event')]); assert.deepEqual(kinds(whole), ['add_event']); assert.equal(whole.trace.addKind, undefined);
  // two add calls (an event and a reminder) keep both, in his order
  const p09 = await readOf('Remind me to call the plumber on Monday at 10:15 AM, and add lunch on Friday at noon.', [add('reminder'), add('event')]);
  assert.deepEqual(kinds(p09), ['add_reminder', 'add_event'], String(p09.trace.why)); assert.equal(p09.trace.addKind, undefined, 'both kept as named');
  // neither whole: F5a decides (the event read nothing here, so the turn goes on)
  const nothing = await readOf('Type session 9 works in text edit.', [add('event')]); assert.deepEqual(nothing.commands, []); assert.equal(nothing.trace.addKind, undefined);
});

finishEvidenceSuite('v6.8.8.8 session 10Z Gate F (tests/ side): an event or a reminder stands on one of a title, a day or a time (F5a), a timer in his unit (F5b), a page that is an app (F5e), the same call once (F5f), an engine held (F5g), an empty timer left out (F5h), an add call taken as the other kind (F5i)');
