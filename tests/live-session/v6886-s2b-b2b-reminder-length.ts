// v6.8.8.6 session 2B, Gate B2b item 8 — "Remind me to stretch in one minute" made no usable reminder: draftReminder read a
// day and a clock time only, so "in one minute", "in 20 minutes", "in an hour" stayed in the title with no due time.
// A length of time from now is a due time (now + length, to the nearest minute) and the card says the exact time it worked out.
// A fixed clock (no test reads today's date); the clock text is formatted the way the page formats it. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { draftReminder, lengthFromNow, previewReminder, withReminderRequests, type ReminderDraft } from '../../src/utils/tai/senses/reminderCreate';
import { approvalSummary } from '../../src/utils/tai/origin/approvalSummary';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2026, 10, 4, 15, 22, 0);   // 3:22 PM, on the minute
const at = (h: number, m: number, d = 4) => new Date(2026, 10, d, h, m);
const clock = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const draft = (text: string, now = NOW) => { const d = draftReminder(text, now); assert.equal(d.kind, 'draft', text); return d as Extract<ReminderDraft, { kind: 'draft' }>; };

proves({ ...C, id: 'v6886.s2b.b2b.lengthFromNow_reads_a_length_of_time', sourceRef: 'reminderCreate.lengthFromNow' }, () => {
  const cases: Array<[string, number]> = [['in one minute', 1], ['in a minute', 1], ['in 1 min', 1], ['in 20 minutes', 20], ['in an hour', 60], ['in 2 hours', 120], ['in two hours', 120], ['in half an hour', 30],
    ['in an hour and a half', 90], ['in 2 hours 30 minutes', 150], ['in 2 hours and 30 minutes', 150], ['in about 15 minutes', 15], ['in forty-five minutes', 45], ['in twenty-five minutes', 25], ['in twenty five minutes', 25]];
  for (const [said, minutes] of cases) assert.deepEqual(lengthFromNow(`remind me to stretch ${said}`)?.minutes, minutes, said);
  assert.equal(lengthFromNow('remind me to stretch in 20 minutes')?.said, 'in 20 minutes');
  for (const none of ['remind me to stretch', 'remind me to call in the morning', 'remind me to stretch at 4 pm', 'remind me to stretch tomorrow', 'remind me to stretch in 0 minutes', 'remind me to stretch in 99999 hours'])
    assert.equal(lengthFromNow(none), null, `${none}: no length of time`);
});

proves({ ...C, id: 'v6886.s2b.b2b.a_length_from_now_is_a_due_time_and_leaves_the_title_clean', sourceRef: 'reminderCreate.draftReminder' }, () => {
  const rows: Array<[string, string, Date, string]> = [
    ['Remind me to stretch in one minute', 'Stretch', at(15, 23), 'in one minute'],
    ['Remind me to stretch in 20 minutes', 'Stretch', at(15, 42), 'in 20 minutes'],
    ['Remind me to stretch in an hour', 'Stretch', at(16, 22), 'in an hour'],
    ['Remind me to stretch in half an hour', 'Stretch', at(15, 52), 'in half an hour'],
    ['Remind me to stretch in an hour and a half', 'Stretch', at(16, 52), 'in an hour and a half'],
    ['Remind me to stretch in 2 hours 30 minutes', 'Stretch', at(17, 52), 'in 2 hours 30 minutes'],
    ['in 20 minutes remind me to stretch', 'Stretch', at(15, 42), 'in 20 minutes'],
    ['Remind me to stretch in twenty five minutes', 'Stretch', at(15, 47), 'in twenty five minutes'],
  ];
  for (const [text, title, due, said] of rows) {
    const d = draft(text);
    assert.equal(d.title, title, `${text}: OLD: the length stayed in the title ("Stretch in 20 minutes") with no due time; a spaced compound ("twenty five") was also a gap: read as 5, or not at all`);
    assert.equal(d.due?.getTime(), due.getTime(), `${text}: due is now plus the length, exactly`); assert.equal(d.allDay, false, 'a time, not an all-day reminder');
    assert.equal(d.workedOut, `${said}, from ${clock(NOW)}: ${clock(due)}`, `${text}: the card says what it worked out`);
    assert.doesNotMatch(d.title, /\b(minutes?|hours?|half)\b/i);
  }
  const home = draft('Remind me to stretch in 20 minutes on my Home list'); assert.deepEqual([home.title, home.listName, home.due?.getTime()], ['Stretch', 'Home', at(15, 42).getTime()], 'a list name still comes out of the title too');
  const rolled = draft('Remind me to stretch in an hour', new Date(2026, 10, 4, 23, 30)); assert.equal(rolled.due?.getTime(), new Date(2026, 10, 5, 0, 30).getTime(), 'past midnight is the next day, exactly');
  const odd = draft('Remind me to stretch in 20 minutes', new Date(2026, 10, 4, 15, 22, 40)); assert.equal(odd.due?.getTime(), at(15, 43).getTime(), 'to the nearest minute (Reminders keeps minutes): 3:22:40 + 20 min = 3:42:40 → 3:43');
  assert.equal(odd.due!.getSeconds(), 0, 'no seconds');
});

proves({ ...C, id: 'v6886.s2b.b2b.clock_times_days_and_no_time_still_work', sourceRef: 'reminderCreate.draftReminder (unchanged paths)' }, () => {
  const t = draft('Remind me to call the venue tomorrow at 3 PM'); assert.deepEqual([t.title, t.due?.getTime(), t.workedOut], ['Call the venue', at(15, 0, 5).getTime(), undefined], 'a clock time: as before, nothing "worked out"');
  const today = draft('Remind me to stretch at 4 pm'); assert.deepEqual([today.due?.getTime(), today.workedOut], [at(16, 0).getTime(), undefined]);
  const day = draft('Remind me to buy strings on Friday'); assert.deepEqual([day.allDay, day.workedOut], [true, undefined], 'a day with no time is still all-day');
  const none = draft('Remind me to file taxes'); assert.deepEqual([none.due, none.workedOut], [null, undefined], 'no time at all: no due date, never a guess');
  assert.equal(draftReminder('Remind me to pay rent at 3', NOW).kind, 'unclear', 'an unmarked 3 is still asked about');
  assert.equal(draftReminder('Remind me to', NOW).kind, 'unclear', 'no title is still asked about');
  assert.equal(draft('Remind me to call Sam in the morning').due, null, '"in the morning" is not a length of time');
});

proves({ ...C, id: 'v6886.s2b.b2b.the_card_carries_and_shows_what_was_worked_out', sourceRef: 'reminderCreate.previewReminder → approvalSummary (Worked out field)' }, () => {
  const d = draft('Remind me to stretch in 20 minutes');
  const p = previewReminder({ title: d.title, due: d.due, workedOut: d.workedOut });
  assert.equal(p.workedOut, d.workedOut, 'the preview carries it'); assert.equal(p.due, at(15, 42).toISOString());
  assert.equal(previewReminder({ title: 'x', due: null }).workedOut, undefined, 'and carries none when there is none');
  assert.equal(previewReminder({ title: 'x', due: null, workedOut: 'y'.repeat(200) }).workedOut!.length, 80, 'bounded');
  const { fields, text } = approvalSummary({ id: 'sense.reminders.create', title: 'Make a reminder' }, { title: p.title, listId: '', list: p.list, due: p.due, allDay: false, workedOut: p.workedOut });
  const f = Object.fromEntries(fields.map(x => [x.label, x.value]));
  assert.equal(f['Worked out'], d.workedOut, 'OLD: the card showed only a title; no "Worked out" field'); assert.equal(f['Reminder'], 'Stretch'); assert.ok(f['Due'], 'and the Due line');
  assert.match(text, /^Make the reminder “Stretch”: due /);
  const plain = approvalSummary({ id: 'sense.reminders.create', title: 'Make a reminder' }, { title: 'Call', listId: '', list: '', due: at(15, 0, 5).toISOString(), allDay: false });
  assert.ok(!plain.fields.some(x => x.label === 'Worked out'), 'a clock-time reminder has no Worked out line');
});

await provesAsync({ ...C, id: 'v6886.s2b.b2b.the_bound_card_includes_workedOut_and_the_exact_due', sourceRef: 'withReminderRequests → proposeReminder bindOf → dispatch args' }, async () => {
  const seen: Array<Record<string, unknown>> = [];
  const dispatch = (async (req: { args: Record<string, unknown> }) => { seen.push(req.args); return { status: 'declined' }; }) as never;
  const brain = { respond: async (t: string) => `brain: ${t}` } as unknown as TaiResponder;
  const ctx = { turnIndex: 1, origin: 'typed', currentTurnId: 'b2b-1', sessionId: 's1' } as TaiResponderContext;
  const reply = await withReminderRequests(brain, { now: () => NOW, dispatch }).respond('Remind me to stretch in one minute', ctx);
  assert.equal(seen.length, 1, 'one card is proposed (OLD: also one, but with no due time)'); assert.match(reply, /Okay, I didn’t make “Stretch”/, 'the title is clean');
  assert.equal(seen[0]!.title, 'Stretch'); assert.equal(seen[0]!.due, at(15, 23).toISOString(), 'the reviewed args carry the exact due time (the grant binds it)'); assert.equal(seen[0]!.allDay, false);
  assert.equal(seen[0]!.workedOut, `in one minute, from ${clock(NOW)}: ${clock(at(15, 23))}`, 'and what was worked out, so the card can show it');
});

finishEvidenceSuite('v6.8.8.6 session 2B Gate B2b — a length of time from now is a due time');
