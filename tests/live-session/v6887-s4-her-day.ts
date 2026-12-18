// v6.8.8.7 session 4, Gate D (D1, D2, D3): her day. The real standing/startBrief.ts, the real live.ts runStartBrief and
// startStanding (its brief delay is the test's own), the real speakUp quiet-hours words, the real ambient/heyTia.ts against a
// stand-in launcher ledger, the real dispatcher (calendar and reminders reads answer from stand-in executors), the real
// triggers client (stand-in launcher), the real model discovery. The speech host is a stand-in. Every time is a made-up
// local day built from its parts (never today); the brief's clock is passed in. $0, no Mac, no model.
// Proves: D1 the brief is wanted only when a reminder or Say came due while LocAI was closed, or a new model is listed; its
// facts come from missed trigger runs since LocAI was last open, overdue reminders since then, today's next timed event, the
// waiting label and the unsaid chat models; LocAI's own wording stays within 320 characters; the on-device writer's text is
// used only when it fits and names no time that is not in the facts; it is said through the Say path (never in a
// conversation), outside quiet hours and when no conversation is live, otherwise Mini TIA holds it; once per start; the new
// models it names are marked said; the standing layer runs it after its delay and only then looks per model.
// D2 quiet hours are read as words; D3 Hey TIA's standing consent, and when ambient listening is armed again.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  startBriefWanted, startBriefFacts, startBriefTemplate, writtenBriefOk, gatherStartBrief, writeStartBrief, showStartBrief, startBriefShown, subscribeStartBrief, startBriefRevision,
  START_BRIEF_MAX_CHARS, START_BRIEF_PROMPT, LAST_OPEN_KEY, DELIVERED_KEY, closeStartBrief, type StartBriefFacts, type StartBriefDeps,
} from '../../src/utils/tai/standing/startBrief';
import { runStartBrief, resetStartBriefForTests, startStanding, forgetStandingPrefs, modelSaid, markModelSaid, newModelLine, START_BRIEF_DELAY_MS, type StandingHost } from '../../src/utils/tai/standing/live';
import { quietHoursOf, quietWords } from '../../src/utils/tai/standing/speakUp';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setTriggersTransportForTests } from '../../src/utils/tai/triggers/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests, registerCapabilityExecutor } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { setWaitingLabel, __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { __resetDiscoveriesForTests, recordRawCatalog, freshDiscoveries } from '../../src/utils/modelDiscovery';
import { __resetIntakeForTests } from '../../src/utils/modelIntake';
import * as modelDiscovery from '../../src/utils/modelDiscovery';
import { readHeyTia, setHeyTia, heyTiaOn, heyTiaKnown, heyTiaRearms, heyTiaWantsListening, heyTiaKeepsAcrossPages, subscribeHeyTia, heyTiaRevision, resetHeyTiaForTests, HEY_TIA_CONSENT, HEY_TIA_MINUTES } from '../../src/utils/tai/ambient/heyTia';
import type { AmbientEndReason } from '../../src/utils/tai/ambient/ambient';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ID = (s: string) => `v6887.s4.d.${s}`;
const READY = () => Promise.resolve();   // s5 (B2): the warm walk is not waited for here
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const HOUR = 3_600_000, MIN = 60_000;
const at = (h: number, m = 0) => new Date(2031, 0, 6, h, m).getTime();   // a made-up local day
const clockOf = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
console.warn = () => undefined;

const facts = (o: Partial<StartBriefFacts> = {}): StartBriefFacts => ({ missed: [], next: null, waiting: null, models: [], ...o });

/* ── D1: when she says it, and the words ── */
proves({ ...C, id: ID('the_brief_is_wanted_only_when_a_reminder_or_say_came_due_or_a_model_is_new'), sourceRef: 'standing/startBrief.ts startBriefWanted' }, () => {
  assert.equal(startBriefWanted(facts()), false, 'nothing missed: she says nothing');
  assert.equal(startBriefWanted(facts({ next: 'Mix review at 3:00 PM', waiting: '2 changes overnight' })), false, 'what is next and what is waiting are never a reason by themselves');
  assert.equal(startBriefWanted(facts({ missed: ['Stretch'] })), true); assert.equal(startBriefWanted(facts({ models: ['Gemini 4 Neon'] })), true);
});

proves({ ...C, id: ID('the_facts_and_locais_own_wording_name_what_was_gathered_and_stay_within_the_bound'), sourceRef: 'standing/startBrief.ts startBriefFacts, startBriefTemplate' }, () => {
  const f = facts({ missed: ['Stretch', 'Pay rent'], next: 'Mix review at 3:00 PM', waiting: '2 changes overnight', models: ['Gemini 4 Neon'] });
  assert.equal(startBriefFacts(f), ['Came due and not yet told: Stretch and Pay rent.', 'Next today: Mix review at 3:00 PM.', 'Waiting for you: 2 changes overnight.', 'New model listed: Gemini 4 Neon.'].join('\n'), 'one fact a line');
  assert.equal(startBriefFacts(facts({ missed: ['a', 'b', 'c', 'd', 'e', 'f'] })), 'Came due and not yet told: a, b, c and d and 2 more.', 'four named, the rest counted');
  assert.equal(startBriefFacts(facts({ models: ['A', 'B'] })), 'New models listed: A and B.');
  const t = startBriefTemplate(f);
  assert.equal(t, 'You missed Stretch and Pay rent. Next today: Mix review at 3:00 PM. Waiting for you: 2 changes overnight. Gemini 4 Neon is new; it\'s in the Hub when you want it.');
  assert.ok(t.length <= START_BRIEF_MAX_CHARS); assert.equal(START_BRIEF_MAX_CHARS, 320);
  assert.equal(startBriefTemplate(facts({ missed: ['a', 'b', 'c', 'd', 'e'], models: ['X', 'Y'] })), 'You missed a, b and c and 2 more. X and Y are new; it\'s in the Hub when you want it.', 'two or more models: "are new"');
  // however much there is, it stays inside the bound and never cuts a sentence in two
  const big = facts({ missed: Array.from({ length: 8 }, (_, i) => `A reminder with a rather long name number ${i}`), next: `${'An event with a very long name '.repeat(3)}at 3:00 PM`, waiting: '12 changes overnight and 4 ideas', models: ['Gemini 4 Neon', 'GPT 6.2 Sol'] });
  const bt = startBriefTemplate(big); assert.ok(bt.length > 0 && bt.length <= START_BRIEF_MAX_CHARS, `${bt.length} characters`); assert.ok(bt.endsWith('.'), 'it ends at a whole sentence'); assert.ok(bt.startsWith('You missed '));
  assert.equal(startBriefTemplate(facts()), '', 'no facts, no words');
});

proves({ ...C, id: ID('a_written_brief_is_used_only_if_it_fits_and_names_no_time_that_is_not_in_the_facts_and_claims_no_deed'), sourceRef: 'standing/startBrief.ts writtenBriefOk, START_BRIEF_PROMPT' }, () => {
  const fs = startBriefFacts(facts({ missed: ['Stretch'], next: 'Mix review at 3:00 PM' }));
  assert.equal(writtenBriefOk('Good morning. Stretch came due while you were away, and Mix review is at 3:00 PM.', fs), true);
  assert.equal(writtenBriefOk('Stretch came due, and Mix review is at 4:30 PM.', fs), false, 'a time that is not in the facts is refused');
  assert.equal(writtenBriefOk('Mix review is at 3:00 PM and Stretch came due at 9:15.', fs), false, 'every time must be in the facts, not just one');
  assert.equal(writtenBriefOk('Stretch came due.', fs), true, 'no time named is fine');
  assert.equal(writtenBriefOk('', fs), false, 'empty'); assert.equal(writtenBriefOk('   ', fs), false);
  assert.equal(writtenBriefOk('x'.repeat(START_BRIEF_MAX_CHARS), fs), true, 'exactly the bound fits'); assert.equal(writtenBriefOk('x'.repeat(START_BRIEF_MAX_CHARS + 1), fs), false, 'one more does not');
  assert.equal(writtenBriefOk('I booked the table for you; Stretch came due.', fs), false, 'she never claims she did something she did not'); assert.equal(writtenBriefOk('I have sent the note.', fs), false);
  assert.match(START_BRIEF_PROMPT(fs), /using ONLY these facts/); assert.ok(START_BRIEF_PROMPT(fs).endsWith(fs));
});

await provesAsync({ ...C, id: ID('writeStartBrief_uses_the_on_device_text_when_it_passes_and_locais_wording_otherwise'), sourceRef: 'standing/startBrief.ts writeStartBrief' }, async () => {
  const f = facts({ missed: ['Stretch'], next: 'Mix review at 3:00 PM' }), prompts: string[] = [];
  const good = await writeStartBrief(f, async p => { prompts.push(p); return '  Stretch came due while you were away; Mix review is at 3:00 PM.  '; });
  assert.deepEqual(good, { text: 'Stretch came due while you were away; Mix review is at 3:00 PM.', by: 'apple-on-device' }); assert.deepEqual(prompts, [START_BRIEF_PROMPT(startBriefFacts(f))], 'the writer is given only the facts');
  const wrongTime = await writeStartBrief(f, async () => 'Stretch came due; Mix review is at 5:45 PM.'); assert.deepEqual(wrongTime, { text: startBriefTemplate(f), by: 'template' });
  const failed = await writeStartBrief(f, async () => { throw new Error('Apple is busy'); }); assert.equal(failed.by, 'template', 'a writer that fails never stops the brief');
  const tooLong = await writeStartBrief(f, async () => 'x'.repeat(400)); assert.equal(tooLong.by, 'template');
  assert.deepEqual(await writeStartBrief(f), { text: startBriefTemplate(f), by: 'template' }, 'no writer: LocAI\'s own wording');
});

/* ── D1: gathering ── */
await provesAsync({ ...C, id: ID('gather_reads_missed_runs_since_last_open_overdue_reminders_the_next_timed_event_the_waiting_label_and_unsaid_models'), sourceRef: 'standing/startBrief.ts gatherStartBrief' }, async () => {
  const NOW = at(10); const run = (name: string, scheduledFor: number | null, finishedAt: number | null = null) => ({ name, scheduledFor, finishedAt });
  const ev = (title: string, start: number, allDay = false) => ({ title, start: new Date(start).toISOString(), end: new Date(start + HOUR).toISOString(), allDay, calendar: 'Home', location: '' });
  const deps = (o: Partial<StartBriefDeps> = {}): StartBriefDeps => ({ now: () => NOW, lastOpenAt: () => NOW - 6 * HOUR, missedRuns: async () => [], remindersDue: async () => [], calendarToday: async () => [], waiting: () => null, newModels: () => [], ...o });
  const a = await gatherStartBrief(deps({
    missedRuns: async () => [run('Stretch', NOW - 2 * HOUR), run('Before he left', NOW - 7 * HOUR), run('Not yet', NOW + HOUR), run('Late finisher', null, NOW - 3 * HOUR), run('Unknown time', null, null), run('Stretch', NOW - HOUR)],
    remindersDue: async () => ['Pay rent', 'Stretch'],
    calendarToday: async () => [ev('All day thing', NOW + HOUR, true), ev('Already over', NOW - HOUR), ev('Later', at(16)), ev('Mix review', at(15))],
    waiting: () => '2 changes overnight', newModels: () => [{ name: 'Gemini 4 Neon', key: 'gemini:gemini-4-neon' }, { name: 'GPT 6.2 Sol', key: 'openai:gpt-6.2-sol' }] }));
  assert.deepEqual(a.facts.missed, ['Stretch', 'Late finisher', 'Pay rent'], 'inside since-last-open and now, a run with no schedule counted by when it finished, names once, Says before reminders');
  assert.equal(a.facts.next, `Mix review at ${clockOf(at(15))}`, 'the earliest timed event still ahead: not all-day, not over'); assert.equal(a.facts.waiting, '2 changes overnight'); assert.deepEqual(a.facts.models, ['Gemini 4 Neon', 'GPT 6.2 Sol']); assert.deepEqual(a.modelKeys, ['gemini:gemini-4-neon', 'openai:gpt-6.2-sol']);
  const b = await gatherStartBrief(deps({ lastOpenAt: () => null, missedRuns: async () => [run('Eleven hours ago', NOW - 11 * HOUR), run('Thirteen hours ago', NOW - 13 * HOUR)] }));
  assert.deepEqual(b.facts.missed, ['Eleven hours ago'], 'never opened before: the last 12 hours count');
  const c = await gatherStartBrief(deps({ missedRuns: async () => { throw new Error('launcher down'); }, remindersDue: async () => { throw new Error('Reminders off'); }, calendarToday: async () => { throw new Error('Calendar off'); } }));
  assert.deepEqual(c.facts, { missed: [], next: null, waiting: null, models: [] }, 'a read that fails is nothing missed, never a throw');
  assert.equal((await gatherStartBrief(deps({ calendarToday: async () => null }))).facts.next, null, 'a calendar he turned off is no event');
  const many = await gatherStartBrief(deps({ remindersDue: async () => Array.from({ length: 12 }, (_, i) => `R${i}`) })); assert.equal(many.facts.missed.length, 8, 'at most eight');
});

/* ── D1: runStartBrief on the real host seams ── */
type Said = Array<[string, { id: string; name: string }]>;
function rigWorld(o: { quiet?: { start: string; end: string } | null; runs?: Array<{ name: string; scheduledFor: number | null }>; reminders?: Array<{ title: string; due: string }>; events?: Array<{ title: string; start: string; allDay: boolean }>; lastOpen?: number | null } = {}) {
  resetStartBriefForTests(); resetDispatcherForTests(); resetShortcutPrefsForTests(); forgetStandingPrefs(); __resetWaitingForTests(); __resetDiscoveriesForTests(); __resetIntakeForTests(); localStorage.removeItem('locai.tai.newModelsSaid.v1'); localStorage.removeItem(DELIVERED_KEY);
  try { localStorage.removeItem(LAST_OPEN_KEY); if (o.lastOpen != null) localStorage.setItem(LAST_OPEN_KEY, String(o.lastOpen)); } catch { /* none */ }
  setStandingTransportForTests((async (url: string) => { const path = String(url).replace('/launcher/tai/standing/', ''), ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important', quietHours: o.quiet ?? null }); return ok({}); }) as typeof fetch);
  setTriggersTransportForTests((async () => ({ ok: true, status: 200, json: async () => ({ triggers: [], pending: [], loadError: null, now: 0,
    runs: [...(o.runs ?? []).map((r, i) => ({ id: `r${i}`, triggerId: 't1', name: r.name, at: r.scheduledFor ?? 0, scheduledFor: r.scheduledFor, status: 'missed', summary: null, actions: [], delivered: {} })),
      { id: 'ok1', triggerId: 't2', name: 'Ran fine', at: 1, scheduledFor: at(8), status: 'done', summary: null, actions: [], delivered: {} }] }) }) as Response) as typeof fetch);
  const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
  setDispatchInputsForTests((): ResolverInputs => ({ asOf: at(10), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming'], permission: { calendar: 'granted' } }), mod('reminders', { operations: ['read'], permission: { reminders: 'granted' } })] } } } as never,
    consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }, { id: 'reminders-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true }));
  registerCapabilityExecutor('sense.calendar.read', async () => ({ value: { events: (o.events ?? []).map(e => ({ ...e, end: e.start, calendar: 'Home', location: '' })) }, evidence: {} }));
  registerCapabilityExecutor('sense.reminders.read', async () => ({ value: { counts: { today: 0, overdue: (o.reminders ?? []).length }, items: (o.reminders ?? []).map(r => ({ title: r.title, due: r.due, allDay: false })) }, evidence: {} }));
}
const hostOf = (o: { live?: boolean; say?: StandingHost['say']; compose?: (p: string) => Promise<string> } = {}) => {
  const said: Said = [], inConversation: string[] = [];
  const host = { say: o.say ?? (async (t: string, x: { id: string; name: string }) => { said.push([t, x]); return 'spoken' as const; }), sayInConversation: async (t: string) => { inConversation.push(t); return true; },
    conversation: () => ({ live: !!o.live, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined, ...(o.compose ? { composeBrief: o.compose } : {}) } as StandingHost;
  return { host, said, inConversation };
};
const noModels = { freshDiscoveries: () => [] } as unknown as Pick<typeof modelDiscovery, 'freshDiscoveries'>;
const modelsOf = (...m: Array<{ provider: string; model: string; name?: string; cls?: string }>) => ({ freshDiscoveries: () => m.map(x => ({ provider: x.provider, model: x.model, modelClass: x.cls ?? 'chat', facts: x.name ? { displayName: x.name } : undefined })) }) as unknown as Pick<typeof modelDiscovery, 'freshDiscoveries'>;
const off = () => { setStandingTransportForTests(null); setTriggersTransportForTests(null); resetDispatcherForTests(); resetStartBriefForTests(); forgetStandingPrefs(); __resetDiscoveriesForTests(); };

await provesAsync({ ...C, id: ID('nothing_missed_says_nothing_and_a_second_call_in_the_same_start_does_nothing'), sourceRef: 'standing/live.ts runStartBrief (startBriefDone, startBriefWanted)' }, async () => {
  rigWorld({ lastOpen: at(4), events: [{ title: 'Mix review', start: new Date(at(15)).toISOString(), allDay: false }] }); setWaitingLabel('2 changes overnight'); const h = hostOf();
  try {
    assert.equal(await runStartBrief(h.host, noModels, at(10), READY), 'none', 'a next event and a waiting label alone say nothing'); assert.deepEqual(h.said, []); assert.equal(startBriefShown(), null);
    rigWorld({ lastOpen: at(4), runs: [{ name: 'Stretch', scheduledFor: at(6) }] });   // the same start: once only (reset below makes a new start)
    assert.ok(Number(localStorage.getItem(LAST_OPEN_KEY)) === at(4));
  } finally { off(); }
  rigWorld({ lastOpen: at(4), runs: [{ name: 'Stretch', scheduledFor: at(6) }] }); const h2 = hostOf();
  try {
    assert.equal(await runStartBrief(h2.host, noModels, at(10), READY), 'spoken'); assert.equal(await runStartBrief(h2.host, noModels, at(10), READY), 'none', 'once per start of LocAI: the second call does nothing'); assert.equal(h2.said.length, 1);
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('a_missed_run_since_last_open_is_said_through_say_with_the_facts_never_in_a_conversation_and_last_open_is_kept'), sourceRef: 'standing/live.ts runStartBrief → host.say (sayAloud), triggersView, sense.reminders.read, sense.calendar.read' }, async () => {
  rigWorld({ lastOpen: at(4), runs: [{ name: 'Stretch', scheduledFor: at(6) }, { name: 'Long ago', scheduledFor: at(2) }, { name: 'Ahead', scheduledFor: at(12) }], reminders: [{ title: 'Pay rent', due: new Date(at(7)).toISOString() }, { title: 'Earlier than he left', due: new Date(at(3)).toISOString() }],
    events: [{ title: 'Mix review', start: new Date(at(15)).toISOString(), allDay: false }] });
  setWaitingLabel('2 changes overnight'); const h = hostOf(); const before = Date.now();
  try {
    assert.equal(await runStartBrief(h.host, noModels, at(10), READY), 'spoken');
    assert.equal(h.said.length, 1, 'said once'); assert.deepEqual(h.said[0]![1], { id: 'start-brief', name: 'TIA' }, 'through the Say path, as a Say');
    assert.equal(h.said[0]![0], `You missed Stretch and Pay rent. Next today: Mix review at ${clockOf(at(15))}. Waiting for you: 2 changes overnight.`, 'only what came due since he last had LocAI open; a run that was not missed is not there');
    assert.ok(h.said[0]![0].length <= START_BRIEF_MAX_CHARS); assert.deepEqual(h.inConversation, [], 'never sayInConversation: nothing of it enters a conversation\'s transcript'); assert.equal(startBriefShown(), null, 'spoken, so Mini TIA holds nothing');
    const kept = Number(localStorage.getItem(LAST_OPEN_KEY)); assert.ok(kept >= before && kept - before < 10_000, 'LocAI being open is written, so the next start knows what was missed');
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('in_quiet_hours_or_a_live_conversation_or_when_it_cannot_be_said_mini_tia_holds_it_and_nothing_is_said'), sourceRef: 'standing/live.ts runStartBrief → showStartBrief; startBrief.ts showStartBrief, startBriefShown' }, async () => {
  const QUIET = { start: '22:00', end: '08:00' }; const runs = [{ name: 'Stretch', scheduledFor: at(6) }];
  const cases: Array<[string, Parameters<typeof rigWorld>[0], Parameters<typeof hostOf>[0], number]> = [
    ['quiet hours', { quiet: QUIET, lastOpen: at(1), runs }, {}, at(23, 30)], ['a conversation is live', { lastOpen: at(4), runs }, { live: true }, at(10)],
    ['the Say could not be spoken', { lastOpen: at(4), runs }, { say: async () => 'unavailable' as const }, at(10)], ['the Say failed', { lastOpen: at(4), runs }, { say: async () => { throw new Error('speech is down'); } }, at(10)]];
  for (const [why, world, hostO, now] of cases) {
    rigWorld({ ...world, lastOpen: world.lastOpen === at(1) ? at(1) : world.lastOpen, runs: why === 'quiet hours' ? [{ name: 'Stretch', scheduledFor: at(23, 0) }] : runs }); const h = hostOf(hostO); let heard = 0; const un = subscribeStartBrief(() => { heard++; });
    try {
      const realNow = Date.now; Date.now = () => now;   // s5: the brief reads the clock after its wait, so quiet hours are read at the test's own time
      try { assert.equal(await runStartBrief(h.host, noModels, now, READY), 'shown', why); } finally { Date.now = realNow; }
      assert.deepEqual(h.said, [], `${why}: nothing spoken`); assert.deepEqual(h.inConversation, [], `${why}: nothing in a conversation`);
      const s = startBriefShown(); assert.ok(s, `${why}: Mini TIA holds it`); assert.equal(s!.at, now); assert.match(s!.text, /^You missed Stretch\./); assert.ok(heard >= 1, 'and tells whoever shows it');
    } finally { un(); off(); }
  }
  assert.equal(startBriefShown(), null, 'reset clears it');
  showStartBrief('A held line', 5); assert.deepEqual(startBriefShown(), { text: 'A held line', at: 5 }); const rev = startBriefRevision(); showStartBrief(null); assert.equal(startBriefShown(), null); assert.ok(startBriefRevision() > rev, '"Got it" clears it and says so');
});

await provesAsync({ ...C, id: ID('a_written_brief_runs_through_the_host_and_one_naming_a_time_not_in_the_facts_is_replaced_by_locais_own'), sourceRef: 'standing/live.ts runStartBrief → writeStartBrief(host.composeBrief)' }, async () => {
  const mix = new Date(at(15)).toISOString();
  rigWorld({ lastOpen: at(4), runs: [{ name: 'Stretch', scheduledFor: at(6) }], events: [{ title: 'Mix review', start: mix, allDay: false }] }); const prompts: string[] = [];
  const good = hostOf({ compose: async p => { prompts.push(p); return `Stretch came due while you were away. Mix review is at ${clockOf(at(15))}.`; } });
  try { assert.equal(await runStartBrief(good.host, noModels, at(10), READY), 'spoken'); assert.deepEqual(good.said.map(s => s[0]), [`Stretch came due while you were away. Mix review is at ${clockOf(at(15))}.`], 'the written text, as it passed'); assert.match(prompts[0]!, /Next today: Mix review at /); } finally { off(); }
  rigWorld({ lastOpen: at(4), runs: [{ name: 'Stretch', scheduledFor: at(6) }], events: [{ title: 'Mix review', start: mix, allDay: false }] });
  const wrong = hostOf({ compose: async () => 'Stretch came due. Mix review is at 7:07.' });
  try { await runStartBrief(wrong.host, noModels, at(10), READY); assert.equal(wrong.said[0]![0], `You missed Stretch. Next today: Mix review at ${clockOf(at(15))}.`, 'a time that is not in the facts is never said: LocAI\'s own words'); } finally { off(); }
});

await provesAsync({ ...C, id: ID('a_new_chat_model_is_in_the_brief_and_marked_said_when_it_was_spoken_or_when_the_shown_brief_is_closed'), sourceRef: 'standing/live.ts runStartBrief (newModels: freshDiscoveries chat, not modelSaid; markModelSaid)' }, async () => {
  const fresh = modelsOf({ provider: 'gemini', model: 'gemini-4-neon', name: 'Gemini 4 Neon' }, { provider: 'openai', model: 'gpt-6.2-sol' }, { provider: 'gemini', model: 'imagen-9', name: 'Imagen 9', cls: 'image' }, { provider: 'xai', model: 'grok-9', name: 'Grok 9' });
  rigWorld({ lastOpen: at(4) }); markModelSaid('xai', 'grok-9'); const h = hostOf();
  try {
    assert.equal(await runStartBrief(h.host, fresh, at(10), READY), 'spoken', 'nothing came due, but a model is new');
    assert.equal(h.said[0]![0], 'Gemini 4 Neon and gpt-6.2-sol are new; it\'s in the Hub when you want it.', 'a name it was given, or the id; not an image model; not one she already said');
    assert.equal(modelSaid('gemini', 'gemini-4-neon'), true); assert.equal(modelSaid('openai', 'gpt-6.2-sol'), true, 'marked said'); assert.equal(modelSaid('gemini', 'imagen-9'), false, 'an image model is no news to her here');
  } finally { off(); }
  rigWorld({ lastOpen: at(4) }); localStorage.removeItem('locai.tai.newModelsSaid.v1'); const q = hostOf({ live: true });
  try { assert.equal(await runStartBrief(q.host, modelsOf({ provider: 'cohere', model: 'command-z', name: 'Command Z' }), at(10), READY), 'shown'); assert.equal(modelSaid('cohere', 'command-z'), false, 's5 (B3): shown is not yet delivered; the model stays unsaid'); closeStartBrief(); assert.equal(modelSaid('cohere', 'command-z'), true, 'closing the shown brief delivers it: she does not say it again'); assert.deepEqual(q.said, []); } finally { off(); }
});

await provesAsync({ ...C, id: ID('the_standing_layer_runs_the_brief_after_its_delay_folds_the_new_model_into_it_and_looks_per_model_only_afterwards'), sourceRef: 'standing/live.ts startStanding (briefDelayMs → runStartBrief → look, subscribeDiscoveries)' }, async () => {
  assert.equal(START_BRIEF_DELAY_MS, 12_000, 'the page settles first');
  rigWorld({ lastOpen: at(4) }); recordRawCatalog('gemini', ['gemini-flash-latest']); recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-4-briefone']); assert.ok(freshDiscoveries().some(d => d.model === 'gemini-4-briefone'));
  const h = hostOf(); const stop = startStanding(h.host, { startDelayMs: 3_600_000, briefDelayMs: 250 });
  try {
    await sleep(100); assert.deepEqual(h.said, [], 'nothing before the delay, not even the per-model line'); assert.equal(modelSaid('gemini', 'gemini-4-briefone'), false);
    await sleep(500);
    assert.equal(h.said.length, 1, 'one line: the model is folded into the brief'); assert.deepEqual(h.said[0]![1], { id: 'start-brief', name: 'TIA' }); assert.match(h.said[0]![0], /gemini-4-briefone is new/); assert.equal(modelSaid('gemini', 'gemini-4-briefone'), true);
    recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-4-briefone', 'gemini-4-brieftwo']); await sleep(300);
    assert.equal(h.said.length, 2, 'a model listed after the brief is said on its own, as before'); assert.equal(h.said[1]![0], newModelLine('gemini-4-brieftwo', 'gemini')); assert.equal(h.said.filter(s => s[0].includes('briefone')).length, 1, 'the first is not said twice');
  } finally { stop(); off(); }
  // stopping before the delay: nothing is said afterwards
  rigWorld({ lastOpen: at(4) }); recordRawCatalog('gemini', ['gemini-flash-latest']); recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-4-briefthree']);
  const h2 = hostOf(); const stop2 = startStanding(h2.host, { startDelayMs: 3_600_000, briefDelayMs: 150 }); stop2(); await sleep(400);
  try { assert.deepEqual(h2.said.filter(s => s[0].includes('briefthree') && s[1].id !== 'start-brief'), [], 'no per-model line after stop'); } finally { off(); }
});

/* ── D2: quiet hours as words ── */
proves({ ...C, id: ID('quiet_hours_are_read_from_the_prefs_and_said_as_words'), sourceRef: 'standing/speakUp.ts quietHoursOf, quietWords' }, () => {
  assert.deepEqual(quietHoursOf({ quietHours: { start: '22:00', end: '08:00' } }), { start: '22:00', end: '08:00' }); assert.equal(quietHoursOf({ quietHours: null }), null); assert.equal(quietHoursOf({}), null); assert.equal(quietHoursOf(null), null); assert.equal(quietHoursOf(undefined), null);
  assert.equal(quietWords({ start: '22:00', end: '08:00' }), 'From 10 pm to 8 am.'); assert.equal(quietWords({ start: '23:30', end: '06:45' }), 'From 11:30 pm to 6:45 am.'); assert.equal(quietWords({ start: '00:00', end: '12:00' }), 'From 12 am to 12 pm.', 'midnight and noon'); assert.equal(quietWords({ start: '9:05', end: '17:00' }), 'From 9:05 am to 5 pm.');
  assert.equal(quietWords(null), 'Off.'); assert.equal(quietWords({ start: 'soon', end: 'later' }), 'From soon to later.', 'times it cannot read are shown as typed, never hidden');
});

/* ── D3: Hey TIA ── */
function ledgerWorld(armed = false) {
  const calls: Array<{ path: string; body: Record<string, unknown> | null }> = []; let row = armed; let fail = false;
  resetHeyTiaForTests();
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher', ''), body = init?.body ? JSON.parse(String(init.body)) : null; calls.push({ path, body });
    const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    if (fail) return j({ error: 'no' }, 500);
    if (path === '/tai/native/consent') return j({ capabilities: [{ id: 'calendar-read', armed: true }, { id: HEY_TIA_CONSENT, kind: 'standing', armed: row, standing: row }], log: [] });
    if (path === '/tai/native/consent/arm') { row = true; return j({ ok: true, expiresAt: null, standing: true }); }
    if (path === '/tai/native/consent/disarm') { row = false; return j({ ok: true, wasArmed: true }); }
    return j({}, 404);
  }) as typeof fetch);
  return { calls, set: (v: boolean) => { row = v; }, fail: (v: boolean) => { fail = v; } };
}
await provesAsync({ ...C, id: ID('hey_tia_is_read_from_the_ledger_and_his_toggle_arms_and_disarms_one_standing_consent'), sourceRef: 'ambient/heyTia.ts readHeyTia, setHeyTia, heyTiaOn, heyTiaKnown; nativeClient consent arm/disarm' }, async () => {
  const w = ledgerWorld(false); let heard = 0; const un = subscribeHeyTia(() => { heard++; });
  try {
    assert.equal(heyTiaOn(), false); assert.equal(heyTiaKnown(), false, 'not read yet'); assert.equal(HEY_TIA_CONSENT, 'hey-tia'); assert.equal(HEY_TIA_MINUTES, 240);
    assert.equal(await readHeyTia(), false); assert.equal(heyTiaKnown(), true); assert.deepEqual(w.calls.map(c => c.path), ['/tai/native/consent'], 'a read of the ledger, nothing written');
    await setHeyTia(true); const arm = w.calls.find(c => c.path === '/tai/native/consent/arm')!; assert.deepEqual(arm.body, { capability: 'hey-tia', standing: true }, 'his one yes is kept as a standing consent');
    assert.equal(heyTiaOn(), true); assert.ok(heard >= 2);
    resetHeyTiaForTests(); assert.equal(await readHeyTia(), true, 'read back after a restart: it stands'); assert.equal(heyTiaOn(), true);
    await setHeyTia(false); assert.deepEqual(w.calls.filter(c => c.path === '/tai/native/consent/disarm').map(c => c.body), [{ capability: 'hey-tia' }]); assert.equal(heyTiaOn(), false); resetHeyTiaForTests(); assert.equal(await readHeyTia(), false, 'off stays off');
    // a ledger that cannot answer leaves it off, and a toggle that fails says so
    resetHeyTiaForTests(); w.fail(true); assert.equal(await readHeyTia(), false, 'unknown stays off'); assert.equal(heyTiaKnown(), true);
    await assert.rejects(setHeyTia(true), 'a refused yes throws so the toggle can say why'); assert.equal(heyTiaOn(), false, 'and nothing is claimed on');
  } finally { un(); setNativeTransportForTests(null); resetHeyTiaForTests(); }
  assert.ok(typeof heyTiaRevision() === 'number');
});

await provesAsync({ ...C, id: ID('ambient_is_armed_again_only_while_the_toggle_is_on_and_never_after_he_turned_it_off_himself'), sourceRef: 'ambient/heyTia.ts heyTiaRearms, heyTiaWantsListening, heyTiaKeepsAcrossPages' }, async () => {
  const w = ledgerWorld(true);
  try {
    assert.equal(heyTiaWantsListening(), false); assert.equal(heyTiaKeepsAcrossPages(), false); for (const r of ['timeout', 'end-of-day', 'session-ended', 'test-lab-hidden', 'launcher-closed'] as AmbientEndReason[]) assert.equal(heyTiaRearms(r), false, `off: ${r} is not re-armed`);
    resetHeyTiaForTests(); await readHeyTia(); assert.equal(heyTiaOn(), true);
    assert.equal(heyTiaWantsListening(), true, 'arm at start'); assert.equal(heyTiaKeepsAcrossPages(), true, 'and keep it across pages');
    for (const r of ['timeout', 'end-of-day', 'session-ended', 'test-lab-hidden', 'launcher-closed'] as AmbientEndReason[]) assert.equal(heyTiaRearms(r), true, `${r}: armed again while LocAI is open`);
    assert.equal(heyTiaRearms('owner'), false, 'he turned listening off himself'); assert.equal(heyTiaWantsListening(), false, 'it stays off until LocAI starts again'); assert.equal(heyTiaKeepsAcrossPages(), false, 'and leaving pages ends it as he chose');
    assert.equal(heyTiaRearms('timeout'), false, 'nothing re-arms it behind his back'); assert.equal(heyTiaOn(), true, 'the standing yes itself is untouched');
    resetHeyTiaForTests(); await readHeyTia(); assert.equal(heyTiaWantsListening(), true, 'a start of LocAI forgets that');
    assert.equal(heyTiaRearms('disarmed'), false, 'the ledger disarmed it: not re-armed'); assert.equal(heyTiaWantsListening(), false);
    await setHeyTia(true); assert.equal(heyTiaWantsListening(), true, 'turning the toggle on again is a new yes');
    await setHeyTia(false); assert.equal(heyTiaRearms('timeout'), false); assert.equal(heyTiaKeepsAcrossPages(), false); void w;
  } finally { setNativeTransportForTests(null); resetHeyTiaForTests(); }
});

finishEvidenceSuite('v6887-s4-her-day');
