// v6.8.8.10 session 1, Gate B (earned autonomy): his own pills may free a press that sends and one that deletes, and nothing else.
// Real appHands.ts (pressTrust, pressInApp, relaxChoice) and controls.ts (the "hands" master) with a stand-in Senses that decides by
// the ONE rule (hands-acts.mjs handsPressConsent / handsControlCategory, the file the page reads: house rule 22, no list of its own).
// His review card is a stub at deps.review; Activity is an in-memory stand-in. Made-up entries with fixed timestamps; no clock read.
// Proves:
//   B1 pressTrust: ten clean presses are earned; nine are not; an undo event anywhere is one undone and not earned; an uncertain press
//      breaks the streak; entries that are not presses are ignored.
//   B2 a Send with his send pill free runs with no card, the press args carry relaxed ['send'] and no card, and Activity says
//      "On her own (sending)"; with nothing relaxed a Send shows its card as before; a Delete with only send relaxed still shows its card.
//   B3 pay or buy is not offered whatever relaxed holds (no card, no native call).
//   B4 the stand-in Senses obeys the real rule: a send with no card and no relaxed is refused, with relaxed it runs.
//   B5 the "hands" master off holds send and delete on Ask first (his pill restored on); on, they are free again.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { handsPressConsent, handsControlCategory } from '../../scripts/tai-native/hands-acts.mjs';
import { pressTrust, EARNED_STREAK, pressInApp, relaxChoice, setRelaxChoice, relaxedKinds, resetAppHandsForTests, setPressingChoice } from '../../src/utils/tai/hands/appHands';
import { CONTROL_MASTERS, masterOf, masterOn, setMaster } from '../../src/utils/tai/capabilities/controls';
import { setActivityTransportForTests, type ActivityEntry } from '../../src/utils/tai/activity/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* ── B1: made-up ledger entries, fixed timestamps ── */
type Entry = Parameters<typeof pressTrust>[0][number];
let seq = 0;
const press = (over: Partial<Entry> & { at?: number } = {}): Entry => {
  const { at, ...rest } = over;
  return { capabilityId: 'hands.app.press', status: 'ran', createdAt: at ?? 1_000 + (seq++) * 10, outcome: null, events: [], evidence: { outcome: 'done' }, ...rest } as Entry;
};
const run = (n: number): Entry[] => Array.from({ length: n }, () => press());

proves({ ...C, id: 'v68810.s1.b1.ten_clean_presses_are_earned_nine_are_not', sourceRef: 'appHands.ts pressTrust, EARNED_STREAK' }, () => {
  assert.equal(EARNED_STREAK, 10);
  assert.deepEqual(pressTrust(run(10)), { clean: 10, undone: 0, uncertain: 0, streak: 10, earned: true });
  assert.deepEqual(pressTrust(run(9)), { clean: 9, undone: 0, uncertain: 0, streak: 9, earned: false });
  assert.deepEqual(pressTrust([]), { clean: 0, undone: 0, uncertain: 0, streak: 0, earned: false });
  assert.equal(pressTrust(run(25)).streak, 25);
});

proves({ ...C, id: 'v68810.s1.b1.an_undo_event_anywhere_is_one_undone_and_not_earned_and_a_failed_or_unverified_outcome_is_undone', sourceRef: 'appHands.ts pressTrust (undone)' }, () => {
  const old = [press({ at: 10, events: [{ kind: 'undo', at: 11, data: {} } as never] }), ...Array.from({ length: 12 }, (_, i) => press({ at: 100 + i }))];
  const t = pressTrust(old);
  assert.equal(t.undone, 1); assert.equal(t.earned, false, 'twelve clean after an old undo is still not earned'); assert.equal(t.streak, 12); assert.equal(t.clean, 12);
  const newest = pressTrust([...run(12), press({ at: 1e6, events: [{ kind: 'undo', at: 1e6 + 1, data: {} } as never] })]);
  assert.equal(newest.undone, 1); assert.equal(newest.streak, 0, 'the newest being undone ends the streak'); assert.equal(newest.earned, false);
  for (const outcome of ['failed', 'unverified'] as const) { const x = pressTrust([...run(11), press({ at: 5, outcome })]); assert.equal(x.undone, 1, outcome); assert.equal(x.earned, false, outcome); }
  assert.equal(pressTrust([...run(10), press({ at: 5, outcome: 'verified' as never })]).earned, true, 'a verified outcome is not undone');
});

proves({ ...C, id: 'v68810.s1.b1.an_uncertain_press_breaks_the_streak_and_other_entries_are_ignored', sourceRef: 'appHands.ts pressTrust (streak, uncertain, capabilityId)' }, () => {
  const mid = pressTrust([...Array.from({ length: 6 }, (_, i) => press({ at: 100 + i })), press({ at: 50, status: 'uncertain', evidence: { outcome: 'uncertain' } }), ...Array.from({ length: 6 }, (_, i) => press({ at: 1 + i }))]);
  // newest to oldest: six clean (100..), then the uncertain one (50), then six older clean (1..6)
  assert.deepEqual(mid, { clean: 12, undone: 0, uncertain: 1, streak: 6, earned: false });
  assert.equal(pressTrust([press({ at: 9, status: 'uncertain' }), ...run(10)].map((e, i) => (i === 0 ? { ...e, createdAt: 1e9 } : e))).streak, 0, 'a newest uncertain press means no streak yet');
  const noise: Entry[] = [{ ...press(), capabilityId: 'hands.app.type' }, { ...press(), capabilityId: 'hands.app.read' }, { ...press(), status: 'refused' }, { ...press(), status: 'declined' }, { ...press(), status: 'failed' }] as Entry[];
  assert.deepEqual(pressTrust(noise), pressTrust([]), 'typing, reading, refused, declined and failed records are not presses');
  const interleaved = [...run(10), ...noise.map((e, i) => ({ ...e, createdAt: 1_000_000 + i }))];
  assert.equal(pressTrust(interleaved).earned, true, 'non-press records never break a streak');
  assert.equal(pressTrust(run(10).map(e => ({ ...e, evidence: { outcome: 'ran' } }))).earned, false, 'a ran press whose evidence outcome is not done is not clean');
});

/* ── B2..B4: pressInApp over a stand-in Senses that obeys the real rule ── */
const appended: ActivityEntry[] = [];
setActivityTransportForTests((async (input: string, init?: RequestInit) => {
  if (String(input).endsWith('/append') && init?.body) { const e = JSON.parse(String(init.body)).entry; appended.push(e); return Response.json({ entry: e }); }
  return Response.json({ entries: [] });
}) as typeof fetch);
const reset = () => { resetAppHandsForTests(); resetWorkForTests(); appended.length = 0; };
const ctx = () => ({ turnId: 'b', sessionId: 's-b' });
const recorded = async (n: number) => { for (let i = 0; i < 200 && appended.length < n; i++) await new Promise(r => setTimeout(r, 10)); return appended.slice(); };

interface Call { module: string; op: string; args: Record<string, any> }
/** The stand-in Senses: `target`, `acquire`, `press`, `release`. The press decides by hands-acts.mjs (rule 22), not a list of its own. */
function senses() {
  const calls: Call[] = [], pressed: string[] = [];
  const invoke = (async (_s: string, module: string, op: string, args: Record<string, any>) => {
    calls.push({ module, op, args: JSON.parse(JSON.stringify(args)) });
    if (module === 'hands' && op === 'target') return { result: { pid: 4242, bundleId: 'com.example.mail', name: 'Mail', window: 'A made-up draft' } };
    if (module === 'handsExecutor' && op === 'acquire') return { result: { leaseId: 'lease-1', target: 'app-4242', app: 'Mail', bundleId: 'com.example.mail' } };
    if (module === 'handsExecutor' && op === 'press') {
      const category = handsControlCategory(String(args.control)), consent = handsPressConsent(category, 'free', false, args.relaxed ?? []);
      if (consent === 'not-offered') throw new Error(`In this build she does not press ${args.control}. Nothing was pressed.`);
      if (consent === 'card' && args.card !== true) throw new Error(`${args.control} needs its own card first. Nothing was pressed.`);
      pressed.push(String(args.control)); return { result: { pressed: true, control: args.control, axCode: 0 } };
    }
    return { result: {} };
  }) as never;
  const grant = (async () => ({ consentRef: 'consent-b' })) as never;
  return { calls, pressed, invoke, grant, ops: () => calls.map(c => `${c.module}.${c.op}`) };
}
const cards = () => { const seen: Array<{ name: string; args: Record<string, any> }> = []; return { seen, review: (async (q: { name: string; args: Record<string, any> }) => { seen.push({ name: q.name, args: q.args }); return { approved: true, args: q.args }; }) as never }; };
const pressArgs = (s: ReturnType<typeof senses>) => s.calls.find(c => c.module === 'handsExecutor' && c.op === 'press')!.args;

await provesAsync({ ...C, id: 'v68810.s1.b2.a_send_with_his_send_pill_free_runs_with_no_card_carries_relaxed_and_no_card_and_is_recorded_on_her_own_sending', sourceRef: 'appHands.ts pressInApp (relaxed, approval policy); hands-acts.mjs handsPressConsent' }, async () => {
  reset(); const s = senses(), c = cards();
  const r = await pressInApp('Mail', 'Send', ctx(), { invoke: s.invoke, grant: s.grant, review: c.review, relaxed: () => ['send'] });
  assert.equal(r.outcome, 'done'); assert.deepEqual(c.seen, [], 'no card'); assert.deepEqual(s.pressed, ['Send']);
  const a = pressArgs(s); assert.deepEqual(a.relaxed, ['send']); assert.equal('card' in a, false, 'no card in the press args');
  const [e] = await recorded(1); assert.equal(e!.approval?.policy, 'On her own (sending)'); assert.equal(e!.approval?.by, 'owner (standing pill)'); assert.equal(e!.effect, 'send');
  // a delete on her own says deleting
  reset(); const d = senses(), dc = cards();
  assert.equal((await pressInApp('Mail', 'Move to Trash', ctx(), { invoke: d.invoke, grant: d.grant, review: dc.review, relaxed: () => ['delete'] })).outcome, 'done');
  assert.deepEqual(dc.seen, []); assert.deepEqual(pressArgs(d).relaxed, ['delete']); assert.equal((await recorded(1))[0]!.approval?.policy, 'On her own (deleting)');
});

await provesAsync({ ...C, id: 'v68810.s1.b2.with_nothing_relaxed_a_send_shows_its_card_and_a_delete_still_does_when_only_send_is_relaxed', sourceRef: 'appHands.ts pressInApp (card); hands-acts.mjs handsPressConsent' }, async () => {
  reset(); let s = senses(), c = cards();
  assert.equal((await pressInApp('Mail', 'Send', ctx(), { invoke: s.invoke, grant: s.grant, review: c.review, relaxed: () => [] })).outcome, 'done');
  assert.equal(c.seen.length, 1, 'the card was shown'); assert.deepEqual(c.seen[0]!.args, { app: 'Mail', window: 'A made-up draft', control: 'Send', category: 'send' });
  assert.equal(pressArgs(s).card, true); assert.equal('relaxed' in pressArgs(s), false, 'nothing relaxed sends no list'); assert.equal((await recorded(1))[0]!.approval?.policy, 'Its own card (this build)');
  reset(); s = senses(); c = cards();
  assert.equal((await pressInApp('Mail', 'Delete', ctx(), { invoke: s.invoke, grant: s.grant, review: c.review, relaxed: () => ['send'] })).outcome, 'done');
  assert.equal(c.seen.length, 1, 'a delete still shows its card when only send is relaxed'); assert.equal(c.seen[0]!.args.category, 'delete');
  assert.equal(pressArgs(s).card, true); assert.deepEqual(pressArgs(s).relaxed, ['send']);
  // the default (no deps.relaxed) reads his stored pills: both ask
  reset(); s = senses(); c = cards(); assert.deepEqual(relaxedKinds(), []);
  await pressInApp('Mail', 'Send', ctx(), { invoke: s.invoke, grant: s.grant, review: c.review }); assert.equal(c.seen.length, 1, 'ask first is the default');
  reset(); setRelaxChoice('send', 'free'); s = senses(); c = cards();
  await pressInApp('Mail', 'Send', ctx(), { invoke: s.invoke, grant: s.grant, review: c.review }); assert.equal(c.seen.length, 0, 'his stored send pill is read'); assert.deepEqual(pressArgs(s).relaxed, ['send']);
  reset();
});

await provesAsync({ ...C, id: 'v68810.s1.b3.pay_or_buy_is_not_offered_whatever_relaxed_and_his_pills_say', sourceRef: 'appHands.ts pressInApp (not-offered); hands-acts.mjs handsPressConsent' }, async () => {
  for (const name of ['Pay Now', 'Buy now', 'Checkout']) {
    reset(); const s = senses(), c = cards(); setPressingChoice('free');
    const r = await pressInApp('Mail', name, ctx(), { invoke: s.invoke, grant: s.grant, review: c.review, relaxed: () => ['send', 'delete'] });
    assert.equal(r.outcome, 'not-offered', name); assert.deepEqual(c.seen, [], `${name}: no card`); assert.deepEqual(s.calls, [], `${name}: no native call`); assert.deepEqual(s.pressed, []);
    assert.equal((await recorded(1))[0]!.status, 'refused');
  }
  reset();
});

await provesAsync({ ...C, id: 'v68810.s1.b4.the_stand_in_senses_obeys_the_real_rule_a_send_without_card_and_without_relaxed_is_refused', sourceRef: 'hands-acts.mjs handsPressConsent (rule 22, the stand-in decides by it)' }, async () => {
  const s = senses(); const lease = { leaseId: 'lease-1', target: 'app-4242' };
  const press = (extra: Record<string, unknown>, control = 'Send') => (s.invoke as any)('senses', 'handsExecutor', 'press', { ...lease, control, ...extra }) as Promise<{ result: { pressed: boolean } }>;
  await assert.rejects(press({}), /needs its own card/); await assert.rejects(press({ relaxed: [] }), /needs its own card/); await assert.rejects(press({ relaxed: ['delete'] }), /needs its own card/);
  await assert.rejects(press({ relaxed: ['x'] }), /needs its own card/);
  assert.equal((await press({ card: true })).result.pressed, true); assert.equal((await press({ relaxed: ['send'] })).result.pressed, true);
  await assert.rejects(press({ relaxed: ['send', 'delete'] }, 'Pay Now'), /does not press/); await assert.rejects(press({ card: true, relaxed: ['send', 'delete'] }, 'Buy'), /does not press/);
  assert.deepEqual(s.pressed, ['Send', 'Send']);
});

/* ── B5: the "hands" master ── */
const armed = new Map<string, string[] | undefined>();
setNativeTransportForTests((async (input: string, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/tai/native/consent/arm')) { armed.set(body.capability, body.scopes); return Response.json({ ok: true, expiresAt: null, standing: true }); }
  if (url.endsWith('/tai/native/consent/disarm')) { const was = armed.delete(body.capability); return Response.json({ ok: true, wasArmed: was }); }
  if (url.endsWith('/tai/native/consent')) return Response.json({ capabilities: [...armed].map(([id, scopes]) => ({ id, scopes })), log: [] });
  return Response.json({ ok: true });
}) as typeof fetch);
const swOn = () => masterOf('hands').switches.filter(x => x.on() && x.id.startsWith('hands:')).map(x => x.id);

try {
  await provesAsync({ ...C, id: 'v68810.s1.b5.the_hands_master_has_send_and_delete_off_holds_them_on_ask_first_and_on_restores_them', sourceRef: 'capabilities/controls.ts CONTROL_MASTERS hands (hands:send, hands:delete), setMaster' }, async () => {
    localStorage.clear(); armed.clear(); reset();
    assert.ok(CONTROL_MASTERS.find(m => m.id === 'hands')!.switches.map(x => x.id).includes('hands:send') && masterOf('hands').switches.map(x => x.id).includes('hands:delete'));
    assert.equal(relaxChoice('send'), 'ask'); assert.equal(relaxChoice('delete'), 'ask'); assert.ok(!swOn().includes('hands:send') && !swOn().includes('hands:delete'));
    const sw = (id: string) => masterOf('hands').switches.find(x => x.id === id)!;
    sw('hands:send').set(true); assert.equal(relaxChoice('send'), 'free'); assert.equal(sw('hands:send').on(), true); assert.equal(relaxChoice('delete'), 'ask');
    assert.deepEqual(swOn(), ['hands:send']); assert.equal(masterOn('hands'), true);
    await setMaster('hands', false);
    assert.equal(relaxChoice('send'), 'ask', 'master off: Ask first'); assert.deepEqual(relaxedKinds(), []); assert.equal(masterOn('hands'), false);
    // with the master off a Send shows its card (the stored pill is what pressInApp reads)
    const s = senses(), c = cards(); await pressInApp('Mail', 'Send', ctx(), { invoke: s.invoke, grant: s.grant, review: c.review }); assert.equal(c.seen.length, 1, 'master off: a send shows its card');
    await setMaster('hands', true);
    assert.equal(relaxChoice('send'), 'free', 'master on: restored'); assert.equal(relaxChoice('delete'), 'ask', 'the one that was off stays off'); assert.deepEqual(relaxedKinds(), ['send']);
    sw('hands:delete').set(true); assert.deepEqual(relaxedKinds(), ['send', 'delete']);
    await setMaster('hands', false); assert.deepEqual(relaxedKinds(), []); await setMaster('hands', true); assert.deepEqual(relaxedKinds(), ['send', 'delete']);
  });
} finally { setNativeTransportForTests(null); setActivityTransportForTests(null); localStorage.clear(); resetAppHandsForTests(); }

finishEvidenceSuite('v6.8.8.10 s1 Gate B: earned autonomy (pressTrust, the send and delete pills, the hands master)');
