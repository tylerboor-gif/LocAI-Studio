// v6.8.6.3 Gate B — standing read consents (OWNER-PREF-01 / D-26), host-first reads (§4.2) and the reply date guard
// (audit A05, KNOWN-DATE-01). Fixture inputs and stand-in brains; the real consent ledger on a temp folder, the real
// dispatcher, hybrid brain and guard. Times in America/New_York so midnight and both DST changes are exercised. $0.
process.env.TZ = 'America/New_York';
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createConsentLedger, STANDING_READS } from '../../scripts/tai-native/consent.mjs';
import { setDispatchInputsForTests, resetDispatcherForTests, registerCapabilityExecutor } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import '../../src/utils/tai/senses/calendar';
import { createSenseContext } from '../../src/utils/tai/senses/senseContext';
import { calendarRange } from '../../src/utils/tai/senses/calendarRange';
import { inRange, type CalendarEvent } from '../../src/utils/tai/senses/calendar';
import { checkSentence, guardCalendarAnswer, daysIn } from '../../src/utils/tai/senses/calendarReplyGuard';
import { withHostFirstReads } from '../../src/utils/tai/senses/hostFirst';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const CONSENT = { claim: 'v6863.standing_consents' }, HOST = { claim: 'v6863.host_first_reads' }, GUARD = { claim: 'v6863.date_guard' };
const at = (s: string) => new Date(s);

/* ── standing read consents ── */
const root = mkdtempSync(join(tmpdir(), 'locai-v6863-consent-'));
let clock = at('2026-11-02T09:00:00').getTime();
const ledger = () => createConsentLedger({ selfRoot: root, now: () => clock, write: true });
await provesAsync({ ...CONSENT, id: 'v6863.consent.standing_survives_restart_and_new_day', evidence: 'production-behavior', sourceRef: 'scripts/tai-native/consent.mjs arm({standing}) + standing.json + disarmAll' }, async () => {
  assert.deepEqual([...STANDING_READS], ['calendar-read', 'spotlight', 'reminders-read', 'mail-read', 'contacts-read', 'browser-read', 'desktop-finder', 'desktop-browser', 'desktop-clipboard'], 'reads only');   // v6.8.8.10 s2 (Gate A, rule 19): the Desktop Bridge's three reads join,   // v6.8.7.1 Gate 1 adds browser-read (still reads only)   // v6.8.6.6 Gate 4a adds Contacts   // v6.8.6.4 Gate 7 adds the two readers (still reads only)
  const a = ledger();
  const r = a.arm('calendar-read', { standing: true });
  assert.equal(r.ok, true); assert.equal(r.expiresAt, null);
  let row = a.state().find((x: { id: string }) => x.id === 'calendar-read');
  assert.equal(row.armed, true); assert.equal(row.standing, true); assert.equal(row.armedAt, clock);
  a.disarmAll('launcher-closed');   // LocAI closing keeps a standing read consent
  assert.equal(a.state().find((x: { id: string }) => x.id === 'calendar-read').armed, true);
  // A restart, the next day: still on, same "since".
  const since = clock; clock = at('2026-11-03T08:00:00').getTime();
  const b = ledger();
  row = b.state().find((x: { id: string }) => x.id === 'calendar-read');
  assert.equal(row.armed, true); assert.equal(row.standing, true); assert.equal(row.armedAt, since);
  const use = b.authorize('calendar', 'upcoming', {}, null, {}); assert.equal(use.ok, true); use.consume();
  b.disarmAll(); // flushes last-used
  const c = ledger();
  assert.equal(c.state().find((x: { id: string }) => x.id === 'calendar-read').lastUsedAt, clock, 'last used survives a restart');
});
await provesAsync({ ...CONSENT, id: 'v6863.consent.revoke_at_once_and_temporary_stays_temporary', evidence: 'production-behavior', sourceRef: 'consent.mjs disarm / keepOn / temporary arm' }, async () => {
  const a = ledger();
  assert.equal(a.disarm('calendar-read').ok, true);
  const refused = a.authorize('calendar', 'upcoming', {}, null, {});
  assert.equal(refused.ok, false, 'revoke works at once'); assert.match(refused.error, /is off/);
  assert.equal(ledger().state().find((x: { id: string }) => x.id === 'calendar-read').armed, false, 'and stays off after a restart');
  // A temporary arm stays temporary (gone after a restart) until the owner taps "Keep this on".
  a.arm('calendar-read');
  assert.equal(a.state().find((x: { id: string }) => x.id === 'calendar-read').standing, false);
  a.disarmAll();
  assert.equal(ledger().state().find((x: { id: string }) => x.id === 'calendar-read').armed, false, 'no automatic conversion');
  const d = ledger(); d.arm('spotlight', { scopes: ['/Users/o/Music'] });
  assert.equal(d.keepOn('spotlight').standing, true, 'Keep this on converts it (explicit tap)');
  const e = ledger(); const sp = e.state().find((x: { id: string }) => x.id === 'spotlight');
  assert.equal(sp.standing, true); assert.deepEqual(sp.scopes, ['/Users/o/Music'], 'its folders are kept');
  assert.ok(e.arm('ambient-listening', { standing: true }).error, 'only reading senses can stay on');
  assert.ok(e.arm('calendar-create', { standing: true }).error, 'create keeps its per-use grant');
  assert.ok(e.keepOn('ambient-listening').error);
  e.disarm('spotlight');
});
await provesAsync({ ...CONSENT, id: 'v6863.consent.damaged_file_turns_nothing_on', evidence: 'production-behavior', sourceRef: 'consent.mjs standing.json load (fail closed)' }, async () => {
  mkdirSync(join(root, '.locai/tai/consent'), { recursive: true });
  writeFileSync(join(root, '.locai/tai/consent/standing.json'), '{not json');
  const a = ledger();
  assert.equal(a.state().find((x: { id: string }) => x.id === 'calendar-read').armed, false);
  assert.match(a.standingError(), /could not read/);
  writeFileSync(join(root, '.locai/tai/consent/standing.json'), JSON.stringify({ version: 1, consents: { 'calendar-create': { armedAt: 1 }, 'ambient-listening': { armedAt: 1 }, spotlight: { armedAt: 1 } } }));
  const b = ledger();
  assert.ok(b.state().every((x: { armed: boolean | null; id: string }) => x.id === 'language' || !x.armed), 'a non-read consent or a Spotlight entry without folders is never turned on from the file');
  const fixture = createConsentLedger({ selfRoot: root, now: () => clock, write: false });
  fixture.arm('calendar-read', { standing: true });
  assert.ok(existsSync(join(root, '.locai/tai/consent/standing.json')));
});
rmSync(root, { recursive: true, force: true });

/* ── the date guard (A05 · KNOWN-DATE-01) ── */
const ev = (title: string, start: string, end: string, allDay = false): CalendarEvent => ({ title, start: at(start).toISOString(), end: at(end).toISOString(), allDay, calendar: 'Home', location: '' });
proves({ ...GUARD, id: 'v6863.guard.relative_dates_across_midnight_and_dst', evidence: 'production-behavior', sourceRef: 'calendarRange.ts + calendarReplyGuard.ts daysIn (local calendar days)' }, () => {
  const cases: Array<[string, string, string, string]> = [
    ['2026-10-31T23:59:00', 'tomorrow', '2026-11-01', 'Sun'], ['2026-11-01T00:01:00', 'tomorrow', '2026-11-02', 'Mon'],   // across midnight, on the DST-end day
    ['2026-11-01T01:30:00', 'tomorrow', '2026-11-02', 'Mon'], ['2026-11-01T23:30:00', 'in 3 days', '2026-11-04', 'Wed'],
    ['2026-03-07T23:59:00', 'tomorrow', '2026-03-08', 'Sun'], ['2026-03-08T03:30:00', 'Monday', '2026-03-09', 'Mon'],   // DST start
    ['2026-11-02T09:00:00', 'Monday', '2026-11-02', 'Mon'], ['2026-11-02T09:00:00', 'next Monday', '2026-11-09', 'Mon'],
    ['2026-11-01T22:00:00', 'Monday', '2026-11-02', 'Mon'], ['2026-03-07T22:00:00', 'in 3 days', '2026-03-10', 'Tue'],
  ];
  for (const [now, q, day, wd] of cases) {
    const r = calendarRange(`what's on my calendar ${q}`, at(now));
    const days = daysIn(r.start, r.end);
    assert.equal(days.length, 1, `${now} ${q}: one day`);
    assert.equal(`${days[0].getFullYear()}-${String(days[0].getMonth() + 1).padStart(2, '0')}-${String(days[0].getDate()).padStart(2, '0')}`, day, `${now} ${q}`);
    assert.equal(days[0].toDateString().slice(0, 3), wd);
    assert.equal(r.start.getHours(), 0, 'starts at local midnight'); assert.equal(r.end.getHours(), 0, 'ends at the next local midnight (23 or 25 hours on DST days)');
  }
});
proves({ ...GUARD, id: 'v6863.guard.tomorrow_excludes_next_day_in_read_and_reply', evidence: 'production-behavior', sourceRef: 'calendar.ts inRange + calendarReplyGuard checkSentence' }, () => {
  const now = at('2026-11-01T20:00:00');   // Sunday; tomorrow = Monday Nov 2; Election Day = Tuesday Nov 3
  const r = calendarRange('what is on my calendar tomorrow', now);
  const all = [ev('Dentist', '2026-11-02T09:00:00', '2026-11-02T10:00:00'), ev('Election Day', '2026-11-03T00:00:00', '2026-11-04T00:00:00', true)];
  const read = inRange(all, r.start, r.end);
  assert.deepEqual(read.map(e => e.title), ['Dentist'], 'the read excludes the next day (an all-day event starting at the range end)');
  const g = { start: r.start, end: r.end, events: read, label: 'tomorrow' };
  assert.equal(checkSentence('Tomorrow you have the Dentist at 9 AM.', g, now), null);
  assert.match(checkSentence('Tomorrow, Tuesday, November 3, is Election Day.', g, now)!, /outside the days LocAI read/, 'the Round 4 CORR-04 shape is caught in the reply too');
  assert.match(checkSentence('Tomorrow is Monday, and on Tuesday you have the Dentist.', g, now)!, /Tuesday/);
  assert.match(checkSentence('You have the Dentist on Wednesday.', g, now)!, /Wednesday/);
  assert.match(checkSentence('Tuesday, November 2, you have the Dentist.', g, now)!, /calls November 2 a Tuesday, but it is a Monday/, 'a weekday that disagrees with its date');
  assert.match(checkSentence('Monday, November 3, you have the Dentist.', g, now)!, /November 3, which is outside/);
  assert.match(checkSentence('Today you have the Dentist.', g, now)!, /today/, '"today" is not a day that was read');
  assert.equal(checkSentence('Nothing else is on your calendar for Monday.', g, now), null);
  assert.equal(checkSentence('Your Dentist is on Nov 2 at 9.', g, now), null);
});
proves({ ...GUARD, id: 'v6863.guard.mismatch_corrected_from_the_read', evidence: 'production-behavior', sourceRef: 'calendarReplyGuard guardCalendarAnswer / readAnswerText' }, () => {
  const now = at('2026-11-01T20:00:00');
  const g = { start: at('2026-11-02T00:00:00'), end: at('2026-11-03T00:00:00'), events: [ev('Dentist', '2026-11-02T09:00:00', '2026-11-02T10:00:00')], label: 'tomorrow' };
  const out = guardCalendarAnswer('Tomorrow is Monday. You have the Dentist on Tuesday at 9. Have a good day.', g, now);
  assert.ok(out.mismatch); assert.match(out.mismatch!.problem, /Tuesday/);
  assert.match(out.text, /^Tomorrow is Monday\. Here is what your calendar actually shows for Monday, November 2: Dentist on Monday, November 2 at 9:00 AM\.$/, out.text);
  assert.ok(!/Tuesday|good day/.test(out.text), 'nothing after the mismatch is shown');
  const empty = guardCalendarAnswer('You have a meeting on Thursday.', { ...g, events: [] }, now);
  assert.match(empty.text, /nothing on Monday, November 2/);
  const fine = guardCalendarAnswer('Tomorrow you only have the Dentist at 9.', g, now);
  assert.equal(fine.mismatch, null); assert.equal(fine.text, 'Tomorrow you only have the Dentist at 9.');
});

/* ── host-first reads ── */
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
let armed = true;
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed, standing: armed, canStand: true }] as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
resetDispatcherForTests(); resetShortcutPrefsForTests(); setDispatchInputsForTests(inputs);
const reads: Array<{ start: string; end: string }> = [];
registerCapabilityExecutor('sense.calendar.read', async (args) => {
  reads.push({ start: String(args.start), end: String(args.end) });
  // TEST-R3-01 (rewrite R-18, Stage 3): the stand-in calendar is relative to today (Dentist tomorrow 9–10, Studio the day
  // after 1–3 PM), as when this file was written on Nov 2. Its fixed Nov 3/Nov 4 dates made "tomorrow" empty from Nov 3 on.
  const day = (n: number, h: number) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, h).toISOString(); };
  const events = inRange([{ ...ev('Dentist', day(1, 9), day(1, 10)) }, { ...ev('Studio', day(2, 13), day(2, 15)) }], new Date(String(args.start)), new Date(String(args.end)));
  return { value: { events, ms: 12 } };
});
const tomorrowName = () => new Date(Date.now() + 86400000).toLocaleDateString('en-US', { weekday: 'long' });
function fakeApple(reply: (prompt: string) => string, tools: string[] = []) {
  const prompts: string[] = [];
  return { prompts, brain: { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => tools, summarize: async () => ({ summary: '', ms: 0 }),
    async respond(_t: string, c: { hostRead?: string; onText?: (d: string) => void; onRoute?: (r: TaiTurnRoute) => void }) {
      const text = reply(c.hostRead ?? ''); prompts.push(c.hostRead ?? '');
      for (const piece of text.split(/(?<=\. )/)) { c.onText?.(piece); await new Promise(r => setTimeout(r, 5)); }
      return text;
    } } };
}
const fakeQwen = () => ({ source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, calls: 0, async respond(_t: string, c: { hostRead?: string; onText?: (d: string) => void }) { this.calls++; const t = c.hostRead ? 'Qwen answered from the read.' : 'Qwen.'; c.onText?.(t); return t; } });

await provesAsync({ ...HOST, id: 'v6863.host.read_before_model_streams_and_is_guarded', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hybridBrain host-first (hostReadCalendar → answerFromHostRead → guard)' }, async () => {
  reads.length = 0;
  const apple = fakeApple(() => `Tomorrow, ${tomorrowName()}, you have the Dentist at 9. That is all.`);
  const qwen = fakeQwen();
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple.brain as never, senses: createSenseContext(), route: async () => { throw new Error('the router is not asked for a recognized calendar read'); } });
  await brain.prepare(new AbortController().signal);
  const shown: Array<{ t: string; at: number }> = []; const routes: TaiTurnRoute[] = [];
  const t0 = Date.now();
  const out = await brain.respond("what's on my calendar tomorrow?", { onText: (t: string) => shown.push({ t, at: Date.now() - t0 }), onRoute: (r: TaiTurnRoute) => routes.push(r) } as never);
  assert.equal(reads.length, 1, 'LocAI read the calendar once, before the model');
  const day = daysIn(new Date(reads[0].start), new Date(reads[0].end)); assert.equal(day.length, 1, 'exactly the day named');
  assert.match(apple.prompts[0], /Dentist/); assert.match(apple.prompts[0], /exactly the days Ty asked about \(tomorrow\)/);
  assert.ok(shown.length >= 2, 'the answer streamed sentence by sentence (no held reply)');
  assert.match(out, /Dentist/); assert.equal(qwen.calls, 0);
  const merged = Object.assign({}, ...routes) as TaiTurnRoute;
  assert.equal(merged.read, 'host-first'); assert.equal(merged.answeredBy, 'apple'); assert.equal(merged.senses?.[0].count, 1);
  assert.equal(merged.dateGuard?.sentences, 2); assert.equal(merged.dateGuard?.mismatch, undefined);
});

await provesAsync({ ...HOST, id: 'v6863.host.mismatch_corrected_qwen_fallback_and_off_sentence', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hybrid host-first + guard correction; Apple failure → Qwen with the same read; reading off → LocAI sentence' }, async () => {
  const wrongDay = new Date(Date.now() + 2 * 86400000).toLocaleDateString('en-US', { weekday: 'long' });
  const apple = fakeApple(() => `You have the Dentist on ${wrongDay}. See you then.`);
  const brain = createHybridBrain({ qwen: fakeQwen() as never, apple: apple.brain as never, senses: createSenseContext() });
  await brain.prepare(new AbortController().signal);
  const routes: TaiTurnRoute[] = [];
  const out = await brain.respond('what is on my calendar tomorrow', { onText: () => {}, onRoute: (r: TaiTurnRoute) => routes.push(r) } as never);
  const merged = Object.assign({}, ...routes) as TaiTurnRoute;
  assert.match(merged.dateGuard?.mismatch ?? '', new RegExp(wrongDay)); assert.equal(merged.dateGuard?.action, 'corrected');
  assert.match(out, /^Here is what your calendar actually shows for /); assert.ok(!out.includes(wrongDay));
  // Apple fails: Qwen answers from the same read (one read, not two).
  reads.length = 0;
  const failing = { ...fakeApple(() => '').brain, respond: async () => { throw new Error('model busy'); } };
  const qwen = fakeQwen();
  const b2 = createHybridBrain({ qwen: qwen as never, apple: failing as never, senses: createSenseContext() });
  await b2.prepare(new AbortController().signal);
  const r2: TaiTurnRoute[] = [];
  assert.equal(await b2.respond('am I free tomorrow?', { onText: () => {}, onRoute: (r: TaiTurnRoute) => r2.push(r) } as never), 'Qwen answered from the read.');
  assert.equal(reads.length, 1); assert.equal((Object.assign({}, ...r2) as TaiTurnRoute).answeredBy, 'apple-then-qwen');
  // Reading switched off: LocAI's own sentence for every brain (Apple Intelligence alone here), no model.
  armed = false; resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  registerCapabilityExecutor('sense.calendar.read', async () => { throw new Error('must not read'); });
  const alone = fakeApple(() => 'I see three meetings.');
  const wrapped = withHostFirstReads(alone.brain as never, createSenseContext(), 'apple');
  const said = await (wrapped as { respond: (t: string, c: unknown) => Promise<string> }).respond('what is on my calendar today?', { onText: () => {}, onRoute: () => {} });
  assert.match(said, /^I can’t check your calendar right now/); assert.equal(alone.prompts.length, 0, 'no model answered');
  armed = true; resetDispatcherForTests(); setDispatchInputsForTests(inputs);
});

await provesAsync({ ...HOST, id: 'v6863.host.unrecognized_keeps_model_tool_path', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hybridBrain: unrecognized phrasing → typed route → Apple calendar tool (held, read: model-tool)' }, async () => {
  reads.length = 0;
  const apple = { ...fakeApple(() => '').brain, offeredToolNames: () => ['calendar_read'],
    async respond(_t: string, c: { onText?: (d: string) => void; onRoute?: (r: TaiTurnRoute) => void }) {
      c.onRoute?.({ answeredBy: 'apple', tools: [{ capability: 'sense.calendar.read', outcome: 'ok', range: { start: new Date().toISOString(), end: new Date(Date.now() + 86400000).toISOString() } }] } as never);
      c.onText?.('NOT STREAMED'); return 'You have the Dentist.'; } };
  const brain = createHybridBrain({ qwen: fakeQwen() as never, apple: apple as never, senses: createSenseContext(),
    route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'apple-model', intent: 'calendar', reason: 'typed' }) });
  await brain.prepare(new AbortController().signal);
  const shown: string[] = [], routes: TaiTurnRoute[] = [];
  await brain.respond('anything on my plate later', { onText: (t: string) => shown.push(t), onRoute: (r: TaiTurnRoute) => routes.push(r) } as never);
  assert.equal(reads.length, 0, 'no host read for a phrasing LocAI does not recognize');
  assert.deepEqual(shown, ['You have the Dentist.'], 'the model-tool path is unchanged (held until its tool read is confirmed)');
  assert.equal((Object.assign({}, ...routes) as TaiTurnRoute).read, 'model-tool');
});

finishEvidenceSuite('v6.8.6.3 Gate B — standing read consents, host-first reads and the date guard');
