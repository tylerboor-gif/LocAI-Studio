// v6.8.8.9 session 9, Gate S (S8, Ty 12-18): an event and a reminder have the "Asks first / On her own" choice the Mac commands
// have. Asks first is the default and asks with its card as before. On her own: no card, the title, day and time still
// checked against his words (a field the brain made up is refused and his own words are used), she reads it back, the event
// keeps its Undo and its delete is still its own card; from an automation or his phone it still asks. The REAL resolver and
// governed dispatcher (capabilities/resolve.ts, dispatch.ts) and calendarIntent.addEventFromWords; the calendar write is a
// recording stand-in registered as the capability's executor (no EventKit here). Made-up words and dates; nothing reads
// today's date. $0, no Mac, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { dispatchSnapshot, setDispatchInputsForTests, resetDispatcherForTests, registerCapabilityExecutor } from '../../src/utils/tai/capabilities/dispatch';
import { OWN_CHOICE_CARD_IDS, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { declaredCapability } from '../../src/utils/tai/capabilities/declared';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import '../../src/utils/tai/senses/calendar';
import { addEventFromWords, resetCalendarRequestsForTests } from '../../src/utils/tai/senses/calendarIntent';
import { bindTurnOrigin, closeTurnOrigin, resetTurnOriginsForTests } from '../../src/utils/tai/origin/turnOrigin';
import { resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import { abilityRuns } from '../../src/components/TaiCapabilitiesView';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-behavior'] as Array<'production-behavior'> };
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: 1_900_000_000_000, native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }),
  mod('reminders', { operations: ['read', 'lists', 'create', 'createdStatus'], permission: { reminders: 'granted' } })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true });
const writes: Array<Record<string, unknown>> = [];
let reviews = 0;
const review = (async (r: { args: Record<string, unknown> }) => { reviews++; return { approved: true, args: r.args }; }) as never;
function fresh() {
  resetShortcutPrefsForTests(); resetDispatcherForTests(); setDispatchInputsForTests(inputs); resetTurnOriginsForTests(); resetActionStatesForTests(); resetCalendarRequestsForTests();
  writes.length = 0; reviews = 0;
  registerCapabilityExecutor('sense.calendar.create', async (args) => { writes.push({ ...args }); return { value: { created: true, calendar: 'Home', eventId: `ev-${writes.length}` }, evidence: { created: true } }; });
}
const NOW = new Date(2031, 2, 3, 10, 0);   // a made-up Monday morning; nothing reads today's date
const SAID = 'Add dinner with Sam to my calendar tomorrow at 7 PM';
const ctx = (turnId: string): TaiResponderContext => ({ turnIndex: 1, origin: 'typed', currentTurnId: turnId, sessionId: 's9-own' } as TaiResponderContext);
const policy = async (id: string) => { resetDispatcherForTests(); setDispatchInputsForTests(inputs); return (await dispatchSnapshot(id)).entries.find(e => e.id === id)!; };

try {
  await provesAsync({ ...C, id: 'v6889.s9.s8.an_event_and_a_reminder_ask_first_by_default_and_take_the_pill_the_mac_commands_have', sourceRef: 'capabilities/resolve.ts OWN_CHOICE_CARD_IDS, fromDeclared ownerStricter; TaiCapabilitiesView abilityRuns' }, async () => {
    fresh();
    assert.deepEqual([...OWN_CHOICE_CARD_IDS].sort(), ['sense.calendar.create', 'sense.reminders.create']);
    for (const id of OWN_CHOICE_CARD_IDS) {
      const c = await policy(id); assert.equal(c.approval.policy, 'ask', `${id}: Asks first by default`);
      assert.deepEqual(abilityRuns(c, true), { kind: 'choice', own: false }, `${id}: its card has the two pills, Asks first chosen`);
      setCapabilityAsksFirst(id, false);
      const own = await policy(id); assert.equal(own.approval.policy, 'free', `${id}: On her own when he sets it`); assert.deepEqual(abilityRuns(own, true), { kind: 'choice', own: true });
      setCapabilityAsksFirst(id, true); assert.equal((await policy(id)).approval.policy, 'ask', `${id}: and back to Asks first`);
    }
    // another card-consent create keeps its card whatever is stored for it (only these two take the pill)
    setCapabilityAsksFirst('minutes.notes-send', false); assert.notEqual((await policy('sense.calendar.delete-created')).approval.policy, 'free');
  });

  await provesAsync({ ...C, id: 'v6889.s9.s8.asks_first_shows_its_card_once_before_the_write', sourceRef: 'calendarIntent.addEventFromWords → dispatchCapability (mustAsk) → macCalendarReview' }, async () => {
    fresh();
    const r = await addEventFromWords(SAID, ctx('own-1'), { review, now: () => NOW, verifyWaitMs: 5 });
    assert.equal(reviews, 1, 'one review card'); assert.equal(writes.length, 1); assert.equal(r.made, true);
  });

  await provesAsync({ ...C, id: 'v6889.s9.s8.on_her_own_makes_no_card_still_refuses_a_field_not_in_his_words_and_reads_it_back', sourceRef: 'resolve.ts (free) → dispatch.ts mustAsk false → executor; senses/draftFields.ts checkFields; calendarIntent create line' }, async () => {
    fresh(); setCapabilityAsksFirst('sense.calendar.create', false);
    // the brain hands a title he never said ("Pat"): it is refused and his own words are the title
    const r = await addEventFromWords(SAID, ctx('own-2'), { review, now: () => NOW, verifyWaitMs: 5, fields: { title: 'Dinner with Pat', day: 'tomorrow', time: '7:00 PM' } });
    assert.equal(reviews, 0, 'no card');
    assert.equal(writes.length, 1, 'written once'); assert.equal(writes[0]!.title, 'Dinner with Sam', 'the title is his words, not the made-up field');
    assert.equal(writes[0]!.start, new Date(2031, 2, 4, 19, 0).toISOString(), 'tomorrow at 7 PM, as he said');
    assert.equal(r.made, true); assert.match(r.text, /^Added “Dinner with Sam” in Home:/, 'she reads back what was written');
    // a time he never said is refused too: not written at a made-up hour
    fresh(); setCapabilityAsksFirst('sense.calendar.create', false);
    await addEventFromWords(SAID, ctx('own-3'), { review, now: () => NOW, verifyWaitMs: 5, fields: { title: 'Dinner with Sam', day: 'tomorrow', time: '9:00 PM' } });
    assert.equal(reviews, 0); assert.equal(writes.length, 1); assert.equal(writes[0]!.start, new Date(2031, 2, 4, 19, 0).toISOString(), '9 PM was not his: 7 PM, from his words');
  });

  await provesAsync({ ...C, id: 'v6889.s9.s8.on_her_own_still_asks_from_an_automation_and_from_his_phone', sourceRef: 'capabilities/dispatch.ts mustAsk (trigger, remote) for OWN_CHOICE_CARD_IDS' }, async () => {
    fresh(); setCapabilityAsksFirst('sense.calendar.create', false);
    const filed: string[] = [];
    bindTurnOrigin('own-trig', { kind: 'trigger', triggerId: 't-1', name: 'Made-up automation', allowCloud: false, approve: async c => { filed.push(c.id); return { approved: false, by: 'unattended (trigger): pending' }; } });
    const t = await addEventFromWords(SAID, ctx('own-trig'), { review, now: () => NOW, verifyWaitMs: 5 }); closeTurnOrigin('own-trig');
    assert.deepEqual(filed, ['sense.calendar.create'], 'the automation files it for him'); assert.equal(writes.length, 0, 'nothing written unattended'); assert.equal(t.made, false);
    const shown: string[] = [];
    bindTurnOrigin('own-phone', { kind: 'remote', deviceId: 'd-1', deviceName: 'Made-up phone', lookSenses: false, approve: async c => { shown.push(c.id); return { approved: true }; } });
    await addEventFromWords(SAID, ctx('own-phone'), { review, now: () => NOW, verifyWaitMs: 5 }); closeTurnOrigin('own-phone');
    assert.deepEqual(shown, ['sense.calendar.create'], 'his phone shows its card'); assert.equal(reviews, 0, 'not the Mac card'); assert.equal(writes.length, 1, 'written after his yes there');
  });

  await provesAsync({ ...C, id: 'v6889.s9.s8.an_event_keeps_its_undo_and_its_delete_is_still_its_own_card', sourceRef: 'capabilities/declared.ts sense.calendar.create undo; sense.calendar.delete-created (delete: always asks)' }, async () => {
    fresh(); setCapabilityAsksFirst('sense.calendar.create', false); setCapabilityAsksFirst('sense.calendar.delete-created', false);
    assert.deepEqual(declaredCapability('sense.calendar.create')!.undo, { kind: 'capability', capabilityId: 'sense.calendar.delete-created' });
    const del = await policy('sense.calendar.delete-created'); assert.equal(del.approval.policy, 'always-ask', 'its delete asks every time, whatever is set');
    assert.deepEqual(abilityRuns(del, true), { kind: 'fixed', text: 'Asks every time' });
  });
} finally { setDispatchInputsForTests(null); resetShortcutPrefsForTests(); }
finishEvidenceSuite('v6889 s9 Gate S (S8): an event and a reminder on her own');
