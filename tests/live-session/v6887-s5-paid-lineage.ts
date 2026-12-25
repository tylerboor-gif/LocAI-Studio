// v6.8.8.7 session 5, Gate F1: the paid brain's own replies inherit nothing for the paid lane. Real sourcePolicy.ts
// (effectiveRestrictions, cloudSafeHistory) over made-up turns; no engine, no clock, no network. $0.
// Proves: with memory off, a conversation that starts with a carried turn and goes on with three paid replies (route
// deepBrain 'paid') keeps her earlier paid replies and his turns for the paid lane and withholds only the carried turn;
// a turn the paid brain wrote that itself marks a calendar read is still left out, and so is a non-paid reply after it;
// a turn the paid brain did not write still inherits (Apple's reply after a carried turn); without `paid` nothing changes
// (a paid reply after a restricted turn still inherits for the private-cloud lane); and a paid reply written after a
// withheld local turn of a private source is kept for the paid lane too, never for the lane that has no `paid`.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { effectiveRestrictions, cloudSafeHistory } from '../../src/utils/tai/sourcePolicy';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { carryThread } from '../../src/utils/tai/memory/thread';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const user = (id: string, text: string, extra: Record<string, unknown> = {}) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0, ...extra }) as TaiTurnV1;
const reply = (id: string, text: string, route: Record<string, unknown> = { answeredBy: 'qwen' }, extra: Record<string, unknown> = {}) =>
  ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, status: 'final', route, startedAt: 1, updatedAt: 1, ...extra }) as unknown as TaiTurnV1;
const PAID = { answeredBy: 'qwen', deepBrain: 'paid' };
const ids = (h: readonly TaiTurnV1[]) => h.map(t => t.id);

const talk = [
  reply('carried:1', 'From an earlier talk: the made-up trip is in spring.', { answeredBy: 'none' }),
  user('u1', 'What is a good first dish to cook?'), reply('p1', 'A made-up omelette.', PAID),
  user('u2', 'And a second one?'), reply('p2', 'A made-up soup.', PAID),
  user('u3', 'And a third?'), reply('p3', 'A made-up salad.', PAID),
  user('u4', 'Thanks.'),
];

proves({ ...C, id: 'v6887.s5.f1.her_own_paid_replies_keep_their_place_in_the_paid_lane_with_memory_off', sourceRef: 'sourcePolicy.ts effectiveRestrictions, cloudSafeHistory ({ paid: true })' }, () => {
  const eff = effectiveRestrictions(talk, { paid: true });
  assert.deepEqual(eff.get('carried:1'), ['memory'], 'a carried turn is her memory of him');
  for (const id of ['u1', 'p1', 'u2', 'p2', 'u3', 'p3', 'u4']) assert.deepEqual(eff.get(id), [], `${id} carries nothing for the paid lane`);
  const safe = cloudSafeHistory(talk, {}, { paid: true });
  assert.deepEqual(ids(safe.history), ['u1', 'p1', 'u2', 'p2', 'u3', 'p3', 'u4'], 'her earlier paid replies and his turns are kept');
  assert.deepEqual(safe.withheld, [{ id: 'carried:1', sources: ['memory'] }], 'only the carried turn is withheld');
  assert.equal(cloudSafeHistory(talk, { memory: true }, { paid: true }).withheld.length, 0, 'with memory on, nothing is withheld');
});

proves({ ...C, id: 'v6887.s5.f1.a_paid_reply_that_itself_carries_a_read_and_a_non_paid_reply_after_it_stay_out', sourceRef: 'sourcePolicy.ts effectiveRestrictions (own marks still count; lineage only for what the paid brain did not write)' }, () => {
  const h = [
    reply('carried:1', 'From an earlier talk: a made-up note.', { answeredBy: 'none' }),
    user('u1', 'What is on my calendar tomorrow?'), reply('p1', 'A made-up appointment.', { ...PAID, restrictedSources: ['calendar'] }, { paidSources: ['calendar'] }),
    user('u2', 'Anything else?'), reply('a1', 'Apple answered on this Mac.', { answeredBy: 'apple' }),
    user('u3', 'And now?'), reply('p2', 'A made-up omelette.', PAID),
  ];
  const safe = cloudSafeHistory(h, {}, { paid: true });
  assert.deepEqual(safe.withheld.map(w => w.id), ['carried:1', 'p1', 'a1'], 'the calendar reply (its own mark) and the non-paid reply after it are left out, with the carried turn');
  assert.deepEqual(safe.withheld.find(w => w.id === 'a1')!.sources.sort(), ['calendar', 'memory'], 'the non-paid reply inherits what came before it');
  assert.deepEqual(ids(safe.history), ['u1', 'u2', 'u3', 'p2'], 'his turns and the paid reply with no mark of its own are kept');
  const allowed = cloudSafeHistory(h, { calendar: true, memory: true }, { paid: true });
  assert.deepEqual(allowed.withheld, [], 'what he allowed opens them');
  const calendarOnly = cloudSafeHistory(h, { calendar: true }, { paid: true });
  assert.deepEqual(calendarOnly.withheld.map(w => w.id), ['carried:1', 'a1'], 'with the calendar on and memory off, the carried turn and what inherited its memory stay out');
});

proves({ ...C, id: 'v6887.s5.f1.without_paid_nothing_changes_a_paid_reply_still_inherits_for_the_private_cloud_lane', sourceRef: 'sourcePolicy.ts effectiveRestrictions without { paid }' }, () => {
  const h = [user('u1', 'Read my mail.'), reply('m1', 'A made-up mail summary.', { answeredBy: 'qwen' }, { restrictedSources: ['mail'] }), user('u2', 'Thanks.'), reply('p1', 'You are welcome.', PAID)];
  assert.deepEqual(effectiveRestrictions(h).get('p1'), ['mail'], 'the paid reply after a restricted turn inherits when no paid lane is asked');
  const safe = cloudSafeHistory(h, {});
  assert.deepEqual(safe.withheld.map(w => w.id), ['m1', 'p1'], 'the private-cloud lane leaves out both');
  const paid = cloudSafeHistory(h, {}, { paid: true });
  assert.deepEqual(paid.withheld.map(w => w.id), ['m1'], 'the paid lane leaves out the mail turn and keeps the paid brain\'s own reply');
  assert.deepEqual(ids(paid.history), ['u1', 'u2', 'p1']);
  const apple = [h[0]!, h[1]!, h[2]!, reply('a1', 'Apple answered.', { answeredBy: 'apple' })];
  assert.deepEqual(cloudSafeHistory(apple, {}, { paid: true }).withheld.map(w => w.id), ['m1', 'a1'], 'a reply the paid brain did not write inherits for the paid lane too');
  const cloud = [h[0]!, h[1]!, h[2]!, reply('c1', 'The cloud answered.', { answeredBy: 'cloud', deepBrain: 'paid' })];
  assert.deepEqual(effectiveRestrictions(cloud).get('c1'), [], 'a cloud reply inherited nothing before, and still does not');
});

/* v6.8.8.13 s5: a carried turn's marks were worked out in its own conversation; the carried summary's union does not fall on it again. */
proves({ ...C, id: 'v68813.s5.carried.her_own_paid_reply_is_not_dropped_for_a_read_elsewhere_in_that_conversation', sourceRef: 'sourcePolicy.ts effectiveRestrictions (no lineage for a carried turn); memory/thread.ts carryThread' }, () => {
  const now = 1_800_000_000_000;
  const said = (id: string, text: string, route: Record<string, unknown>) => reply(id, text, route, { generatedText: text, heardText: text, delivery: 'heard', startedAt: now, updatedAt: now });
  const asked = (id: string, text: string) => user(id, text, { startedAt: now, updatedAt: now });
  const prior = [asked('u1', 'What is on my calendar?'), { ...said('a1', 'A made-up rehearsal at four.', { answeredBy: 'qwen', deepBrain: 'pcc' }), paidSources: ['calendar'] } as TaiTurnV1,
    asked('u2', 'Give me a name for the new song.'), said('a2', 'Call it Glass Harbor.', PAID), asked('u3', 'And the second one?'), said('a3', 'Call it Low Tide.', PAID)];
  const carried = carryThread({ sessionId: 's0', mode: 'qwen-apple', endedAt: now, turns: prior, restrictionsKnown: true } as never, 'They looked at the calendar and named a song.', now + 1000)!.turns;
  assert.equal(carried[0]!.id, 'carried-summary:s0');
  const safe = cloudSafeHistory(carried, { memory: true }, { paid: true }), kept = ids(safe.history), words = JSON.stringify(safe.history);
  assert.ok(kept.includes('carried:a3'), `her last reply goes: ${kept}`); assert.match(words, /Low Tide/);
  assert.ok(!kept.includes('carried-summary:s0'), 'the summary of the whole conversation stays out'); assert.doesNotMatch(words, /rehearsal|looked at the calendar/);
});

finishEvidenceSuite('v6887-s5-paid-lineage');
