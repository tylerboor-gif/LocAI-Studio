// v6.8.8.9 session 6, Gate E: an event's or a reminder's title, day and time as the brain's fields, each checked against his words. The real
// senses/draftFields.ts (checkFields, clockOfField, numbersOf, notSaid), calendarDraft.ts draftCalendarEvent(text, now, fields), reminderDraft.ts
// draftReminder(text, now, fields), turn/deepTools.ts macCommandOf and router/commandRead.ts (commandTools, readCommand's add tool). Made-up
// sentences; a fixed made-up Monday morning passed as `now` (no clock read, no date dependence). No model, no network. $0.
// Proves: E1 the draft from fields equals the draft from the sentence for sentences that draft whole from words (title, start, end, and for a
// reminder title and due); E2 words for a time ("at ten tomorrow", "at three thirty on Friday", "tonight at eight") are read when the brain hands
// the hour as hour:minute with AM or PM, and a morning with no hour stays a question; a field that is not his word is refused with its reason
// (title with a word he did not say, a day he did not say, a time whose hour he did not say, a time with no AM or PM, a time that is no clock) and
// that part is read from his sentence as before; the deep tool call carries the fields into the command; the read's `add` tool declares the three
// optional string fields.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { draftCalendarEvent } from '../../src/utils/tai/senses/calendarDraft';
import { draftReminder } from '../../src/utils/tai/senses/reminderDraft';
import { clockOfField, numbersOf, notSaid } from '../../src/utils/tai/senses/draftFields';
import { macCommandOf } from '../../src/utils/tai/turn/deepTools';
import { commandTools, readCommand, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2031, 0, 6, 9, 0, 0);   // a made-up fixed Monday, 9 AM, local time
const ev = (said: string, fields?: { title?: string | null; day?: string | null; time?: string | null }) => draftCalendarEvent(said, NOW, fields);
const rem = (said: string, fields?: { title?: string | null; day?: string | null; time?: string | null }) => draftReminder(said, NOW, fields);
const draftOfEvent = (d: ReturnType<typeof ev>) => { assert.equal(d.kind, 'draft', JSON.stringify(d)); return d as Extract<typeof d, { kind: 'draft' }>; };
const draftOfReminder = (d: ReturnType<typeof rem>) => { assert.equal(d.kind, 'draft', JSON.stringify(d)); return d as Extract<typeof d, { kind: 'draft' }>; };
const at = (d: Date) => [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()];

proves({ ...C, id: 'v6889.s6.e1.the_event_drafted_from_fields_equals_the_one_drafted_from_his_sentence', sourceRef: 'senses/calendarDraft.ts draftCalendarEvent (fields), draftFields.ts checkFields' }, () => {
  const cases: Array<{ said: string; title: string; day: string; time: string }> = [
    { said: 'Add Dentist on Friday at 3 PM', title: 'Dentist', day: 'Friday', time: '3:00 PM' },
    { said: 'Schedule Team sync tomorrow at 2:30 PM', title: 'Team sync', day: 'tomorrow', time: '2:30 PM' },
    { said: 'Add Dentist on Friday at 3 PM for 30 minutes', title: 'Dentist', day: 'Friday', time: '3 PM' },
  ];
  for (const c of cases) {
    const words = draftOfEvent(ev(c.said)), fields = draftOfEvent(ev(c.said, { title: c.title, day: c.day, time: c.time }));
    assert.equal(fields.title, words.title, `${c.said}: title`); assert.equal(fields.start.getTime(), words.start.getTime(), `${c.said}: start`); assert.equal(fields.end.getTime(), words.end.getTime(), `${c.said}: end`);
    assert.deepEqual(fields.fromFields, ['title', 'day', 'time'], 'it says which parts came from the fields'); assert.equal(words.fromFields, undefined, 'and a draft from words says none'); assert.equal(fields.refused, undefined, 'nothing refused');
  }
  // a field left empty is read from his words, as before
  const part = draftOfEvent(ev(cases[0]!.said, { title: null, day: '', time: '3:00 PM' })); assert.deepEqual(part.fromFields, ['time']); assert.equal(part.title, 'Dentist');
  assert.deepEqual(at(part.start), at(draftOfEvent(ev(cases[0]!.said)).start));
});

proves({ ...C, id: 'v6889.s6.e1.the_reminder_drafted_from_fields_equals_the_one_drafted_from_his_sentence', sourceRef: 'senses/reminderDraft.ts draftReminder (fields)' }, () => {
  const cases = [
    { said: 'Remind me to call the venue tomorrow at 3 PM', title: 'call the venue', day: 'tomorrow', time: '3:00 PM' },
    { said: 'Remind me to water the plants on Friday', title: 'water the plants', day: 'Friday', time: null },
  ];
  for (const c of cases) {
    const words = draftOfReminder(rem(c.said)), fields = draftOfReminder(rem(c.said, { title: c.title, day: c.day, time: c.time }));
    assert.equal(fields.title, words.title, `${c.said}: title`); assert.equal(fields.due?.getTime(), words.due?.getTime(), `${c.said}: due`); assert.equal(fields.allDay, words.allDay, `${c.said}: all day`); assert.equal(fields.refused, undefined);
  }
});

proves({ ...C, id: 'v6889.s6.e2.a_time_in_words_is_read_when_the_brain_hands_it_as_hour_minute_and_am_or_pm', sourceRef: 'senses/draftFields.ts checkFields (numbersOf, clockOfField); calendarDraft.ts draftCalendarEvent' }, () => {
  for (const s of ['Add Dentist at ten tomorrow', 'Add Dentist at three thirty on Friday', 'Add Dentist tonight at eight']) { const d = ev(s); assert.equal(d.kind, 'unclear', `${s}: LocAI's own patterns read no time from these words`); assert.ok(d.missing.includes('a start time')); }
  const ten = draftOfEvent(ev('Add Dentist at ten tomorrow', { title: 'Dentist', day: 'tomorrow', time: '10:00 AM' })); assert.deepEqual(at(ten.start), [2031, 0, 7, 10, 0]); assert.equal(ten.title, 'Dentist');
  const half = draftOfEvent(ev('Add Dentist at three thirty on Friday', { title: 'Dentist', day: 'Friday', time: '3:30 PM' })); assert.deepEqual(at(half.start), [2031, 0, 10, 15, 30]);
  const tonight = draftOfEvent(ev('Add Dentist tonight at eight', { title: 'Dentist', day: 'tonight', time: '8:00 PM' })); assert.deepEqual(at(tonight.start), [2031, 0, 6, 20, 0]);
  // the same for a reminder
  const r = draftOfReminder(rem('Remind me to call the venue at ten tomorrow', { title: 'call the venue', day: 'tomorrow', time: '10:00 AM' })); assert.deepEqual(at(r.due!), [2031, 0, 7, 10, 0]); assert.equal(r.allDay, false); assert.equal(r.title, 'Call the venue');
  assert.equal(draftOfReminder(rem('Remind me to call the venue at ten tomorrow')).allDay, true, 'without the field, LocAI\'s own patterns made an all-day reminder with "at ten" in its title (what the fields fix)');
  // "tomorrow morning" has no hour: still a question
  const morning = ev('Add Dentist tomorrow morning', { title: 'Dentist', day: 'tomorrow' }); assert.equal(morning.kind, 'unclear'); assert.ok(morning.missing.includes('a start time'));
  const noHour = ev('Add Dentist tomorrow morning', { title: 'Dentist', day: 'tomorrow', time: 'morning' }); assert.equal(noHour.kind, 'unclear'); assert.ok(noHour.missing.includes('a start time')); assert.deepEqual(noHour.refused, [{ field: 'time', why: '"morning" is not a clock time' }]);
  const rm = draftOfReminder(rem('Remind me to call the venue tomorrow morning', { title: 'call the venue', day: 'tomorrow' })); assert.equal(rm.allDay, true, 'a reminder with no hour is a day, never a made-up time'); assert.deepEqual(at(rm.due!), [2031, 0, 7, 0, 0]);
});

proves({ ...C, id: 'v6889.s6.e2.a_field_that_is_not_his_word_is_refused_with_its_reason_and_that_part_is_read_from_his_sentence', sourceRef: 'senses/draftFields.ts checkFields; calendarDraft.ts, reminderDraft.ts (refused)' }, () => {
  const said = 'Add Dentist on Friday at 3 PM', base = draftOfEvent(ev(said));
  const title = draftOfEvent(ev(said, { title: 'Orthodontist' })); assert.deepEqual(title.refused, [{ field: 'title', why: '"orthodontist" is not a word he said' }]); assert.equal(title.title, base.title, 'the title is read from his sentence'); assert.equal(title.start.getTime(), base.start.getTime());
  const hour = draftOfEvent(ev(said, { time: '9:00 AM' })); assert.deepEqual(hour.refused, [{ field: 'time', why: 'the hour of "9:00 AM" is not a number he said' }]); assert.equal(hour.start.getTime(), base.start.getTime(), 'his own 3 PM stands');
  const noMeridian = draftOfEvent(ev(said, { time: '3:00' })); assert.deepEqual(noMeridian.refused, [{ field: 'time', why: '"3:00" does not say a.m. or p.m.' }]); assert.equal(noMeridian.start.getTime(), base.start.getTime());
  const noClock = draftOfEvent(ev(said, { time: 'sometime' })); assert.deepEqual(noClock.refused, [{ field: 'time', why: '"sometime" is not a clock time' }]);
  const day = draftOfEvent(ev(said, { day: 'Saturday' })); assert.deepEqual(day.refused, [{ field: 'day', why: '"Saturday" is not the day he said' }]); assert.equal(day.start.getTime(), base.start.getTime(), 'Friday stands');
  const notDay = draftOfEvent(ev(said, { day: 'whenever' })); assert.deepEqual(notDay.refused, [{ field: 'day', why: '"whenever" is not a day LocAI can read' }]);
  const all = draftOfEvent(ev(said, { title: 'Orthodontist', day: 'Saturday', time: '9:00 AM' })); assert.deepEqual(all.refused!.map(r => r.field), ['title', 'day', 'time'], 'all three refused, in the order title, day, time'); assert.equal(all.start.getTime(), base.start.getTime()); assert.equal(all.fromFields, undefined);
  // an unclear draft reports its refusals too
  const un = ev('Add Dentist tomorrow', { time: '10:00' }); assert.equal(un.kind, 'unclear'); assert.deepEqual(un.refused, [{ field: 'time', why: '"10:00" does not say a.m. or p.m.' }]);
  // a reminder
  const r = draftOfReminder(rem('Remind me to call the venue tomorrow at 3 PM', { title: 'feed the cat', time: '9:00 PM' })); assert.deepEqual(r.refused!.map(x => x.field), ['title', 'time']); assert.equal(r.title, 'Call the venue'); assert.deepEqual(at(r.due!), [2031, 0, 7, 15, 0]);
  // the pure parts
  assert.deepEqual([clockOfField('10:00 AM'), clockOfField('3 pm'), clockOfField('15:30'), clockOfField('12:00 AM'), clockOfField('12:00 PM')], [{ h: 10, m: 0 }, { h: 15, m: 0 }, { h: 15, m: 30 }, { h: 0, m: 0 }, { h: 12, m: 0 }]);
  assert.deepEqual([clockOfField('10:00'), clockOfField('13:00 PM'), clockOfField('10:75 AM'), clockOfField('ten'), clockOfField('')], ['ambiguous', null, null, null, null]);
  assert.deepEqual([...numbersOf('at three thirty on Friday, a meeting')].sort((a, b) => a - b), [3, 30], '"a" is no number'); assert.ok(numbersOf('at ten').has(10) && numbersOf('at 1230').has(12));
  assert.equal(notSaid('call the venue', 'Remind me to call the venue tomorrow'), null); assert.equal(notSaid('call the studio', 'Remind me to call the venue tomorrow'), 'studio');
});

proves({ ...C, id: 'v6889.s6.e1.the_deep_brains_add_calls_carry_their_fields_into_the_command', sourceRef: 'turn/deepTools.ts macCommandOf (add_event, add_reminder, on_this_mac)' }, () => {
  const said = 'Add Dentist at ten tomorrow';
  assert.deepEqual(macCommandOf('add_event', { title: 'Dentist', day: 'tomorrow', time: '10:00 AM' }, said), { kind: 'add_event', said, fields: { title: 'Dentist', day: 'tomorrow', time: '10:00 AM' } });
  assert.deepEqual(macCommandOf('add_reminder', { title: 'call the venue', day: 'tomorrow' }, 'Remind me to call the venue tomorrow'), { kind: 'add_reminder', said: 'Remind me to call the venue tomorrow', fields: { title: 'call the venue', day: 'tomorrow', time: null } });
  assert.deepEqual(macCommandOf('on_this_mac', { kind: 'add_event', title: 'Dentist', time: '10:00 AM' }, said), { kind: 'add_event', said, fields: { title: 'Dentist', day: null, time: '10:00 AM' } }, 'through on_this_mac too');
  assert.deepEqual(macCommandOf('add_event', {}, said), { kind: 'add_event', said }, 'no fields: no `fields` key, as before'); assert.deepEqual(macCommandOf('add_event', { title: '  ', day: 7 }, said), { kind: 'add_event', said });
  assert.equal(macCommandOf('add_event', { title: 'Dentist' }, ''), null, 'with nothing said there is nothing to draft from');
});

await provesAsync({ ...C, id: 'v6889.s6.e1.the_reads_add_tool_declares_the_three_optional_strings_and_its_fields_reach_the_command', sourceRef: 'router/commandRead.ts commandTools (add), toolOutcome, commandOutcome' }, async () => {
  const add = commandTools({}).find(t => t.name === 'add')!;
  assert.deepEqual(add.fields.map(f => f.name), ['what', 'title', 'day', 'time']); assert.deepEqual(add.fields.find(f => f.name === 'what')!.choices, ['event', 'reminder']);
  for (const n of ['title', 'day', 'time']) { const f = add.fields.find(x => x.name === n)!; assert.equal(f.kind, 'string', `${n} is a string`); assert.equal(f.optional, true, `${n} is optional`); }
  assert.ok(!add.fields.find(f => f.name === 'what')!.optional);
  const choices: ReadChoices = { today: () => NOW }, said = 'Add Dentist at ten tomorrow';
  const read = (args: Record<string, unknown>, s = said) => readCommand(s, { candidate: 'simple', ask: async () => ({ values: { act: true }, ms: 1 }), askTools: async () => ({ calls: [{ name: 'add', arguments: args }], ms: 1, order: 'model' }), choices });
  const withFields = await read({ what: 'event', title: 'Dentist', day: 'tomorrow', time: '10:00 AM' });
  assert.deepEqual(withFields.commands, [{ kind: 'add_event', said, fields: { title: 'Dentist', day: 'tomorrow', time: '10:00 AM' } }], 'the fields reach the command, and the draft read all three (it acts)');
  assert.deepEqual(withFields.readings, [{ kind: 'calendar_event', fields: { title: 'Dentist', day: 'tomorrow', time: '10:00 AM' } }]);
  const without = await read({ what: 'event' }); assert.deepEqual(without.commands, [{ kind: 'add_event', said }], 'with no fields, the command is as before (no `fields` key); its own patterns read the title and the day, so it acts');
  const reminder = await read({ what: 'reminder', title: 'call the venue', day: 'tomorrow', time: '10:00 AM' }, 'Remind me to call the venue at ten tomorrow'); assert.deepEqual(reminder.commands.map(c => c.kind), ['add_reminder']); assert.equal((reminder.commands[0] as { fields?: unknown }).fields !== undefined, true);
  const refused = await read({ what: 'event', title: 'Orthodontist', time: '10:00 AM' }); assert.equal(refused.commands.length, 1, 'a refused field is not the read\'s to stop: the draft checks it (title and day are read from his words)'); assert.deepEqual((refused.commands[0] as { fields?: unknown }).fields, { title: 'Orthodontist', day: null, time: '10:00 AM' }, 'the fields travel as handed; the draft refuses them with their reasons');
});

finishEvidenceSuite('v6889-s6-gate-e');
