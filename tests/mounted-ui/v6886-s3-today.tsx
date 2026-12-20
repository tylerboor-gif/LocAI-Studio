// v6.8.8.6 session 3, Gate T — Today, rebuilt from Ty's locked mock-up (docs/reference/tia-design/today.dc.html).
// The real TaiToday on a fake launcher (the real merge of loops by id), the real beat (startStanding; "Check now" runs one
// beat, with the calendar and reminders reads answered by fixture executors through the real dispatcher), a real job queue
// passed as `queue` and a fake ActionHost passed as `proposalHost`. Every time here is relative to the fixed clock the page
// reads (Date.now); nothing depends on today's date. $0, no model, no network, nothing leaves this process.
//
// Every action Today had before this gate and where it is now (each is asserted in the last proof):
//   loop Done (Yours / TIA's own) ........ Needs you › Yours row (main or quiet), "TIA is working on" › loop row
//   suggestion accept / Not now .......... Needs you › Suggestion row (data-tai-suggestion-accept / -later)
//   proposal open-in-work-queue, make-draft-job, file-as-ticket, dismiss + evidence links ... Needs you › Idea row
//   job Cancel / Run it again / Dismiss / Got it / Open in the Hub / Stop the Hub job ....... "TIA is working on" › JobRow
//   "Why" ................................ a DetailPill on every Needs you row and on TIA's own loop rows
//   Make today's brief ................... the header button; the tiles and "Read it to me" under it
//   the closed list ...................... Closed this week › "Show all N"
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday, startOfDay } from '../../src/components/TaiToday';
import { setStandingTransportForTests, type BoardNote, type MacReading, type OpenLoop, type StandingState } from '../../src/utils/tai/standing/client';
import { startStanding, lastBeat, checkNow } from '../../src/utils/tai/standing/live';
import { taiJobs, registerJobRerun } from '../../src/utils/tai/jobs/client';
import { createJobQueue, type Job, type JobQueue } from '../../src/utils/tai/jobs/queue';
import { setAnalystBackingForTests, loadAnalyst, writeFinding, findingsNow, dismissFinding } from '../../src/utils/tai/analyst/store';
import { DRAFT_KEPT_LINE, type ActionHost } from '../../src/utils/tai/analyst/actions';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import { setDispatchInputsForTests, resetDispatcherForTests, registerCapabilityExecutor } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import '../../src/utils/tai/senses/calendar';
/* v6.8.8.6 session 5B CI fix: the real Reminders reader registers `sense.reminders.read` when it is first loaded, and the standing layer's
   start-up path loads it lazily (a dynamic import after the beat starts), which replaced this file's fixture executor part-way through
   and sent the heartbeat's reminders read to the native launcher (HTTP 404: no reminders, so no ten-minute mark or reminder row). It is
   loaded here, before the fixture executors below are registered, so it can only ever run first. */
import '../../src/utils/tai/senses/readers';
import type { MorningBrief } from '../../src/utils/tai/triggers/brief';
import { loopWhy } from '../../src/utils/tai/standing/board';
import { mergeLoops } from '../../scripts/tai-standing/state.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, GB = 1024 ** 3, NOW = Date.UTC(2026, 11, 5, 15, 0, 0);
let clockNow = NOW;
Date.now = () => clockNow;   // the page's clock, fixed (a test moves it by an offset)
const clock = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?(AM|PM)$/i, (_m, p: string) => ` ${p.toLowerCase()}`);

const mk = (o: Partial<OpenLoop> & { id: string; what: string }): OpenLoop => ({ owner: 'ty', due: null, from: 'noticed', ref: null, state: 'open', createdAt: NOW - 2 * DAY, ...o });
const closedLoop = (id: string, what: string, outcome: OpenLoop['outcome'], closedAgo: number, by: 'ty' | 'tia' = 'tia'): OpenLoop => mk({ id, what, owner: 'tai', from: 'job', state: 'closed', outcome, closedAt: NOW - closedAgo, closedBy: by });
const job = (o: Partial<Job> & { id: string; title: string }): Job => ({ kind: 's3-kind', state: 'running', progress: '', result: null, origin: 'conversation', heavy: false, createdAt: NOW - HOUR, startedAt: NOW - HOUR, endedAt: null, sessionId: null, turnId: null, activityIds: [], error: null, delivered: null, seen: false, offeredAgain: false, restricted: false, ...o });
const note = (o: Partial<BoardNote> & { id: string; at: number; text: string }): BoardNote => ({ kind: 'notice', ...o } as BoardNote);

/* ── the fake launcher (loops merge by id, as the real one) and the fake Mac ── */
let state: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [] };
let pressure: MacReading['memoryPressure'] = 'normal', macReads = 0;
const patches: Array<Record<string, unknown>> = [];
const mac = (): MacReading => ({ at: NOW, ms: 5, seeApps: true, memoryPressure: pressure, thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 32 * GB, availableMemBytes: 2 * GB, swapUsedBytes: 0, swapTotalBytes: 0, freeDiskBytes: 100 * GB,
  power: { source: 'ac', batteryPercent: null, charging: null }, appsCounted: 1, topByMemory: [{ name: 'Photoshopper', bytes: 4 * GB, percent: 12, processes: 1, ours: false, protected: false }], topByCpu: [] });
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/standing/', '').split('?')[0];
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (path === 'state') {
    if (init?.method === 'POST') {
      const { loops: inc, dropLoops, ...rest } = JSON.parse(String(init.body)); patches.push({ ...rest, ...(inc ? { loops: inc } : {}), ...(dropLoops ? { dropLoops } : {}) });
      state = { ...state, ...rest, loops: inc || dropLoops ? mergeLoops(state.loops, inc ?? [], dropLoops) as OpenLoop[] : state.loops };
    }
    return ok(state);
  }
  if (path === 'mac') { macReads++; return ok(mac()); }
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important' });
  if (path === 'idle') return ok({ ok: false, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
  return ok({}, 404);
}) as typeof fetch);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;

/* ── the calendar and the reminders, answered by fixture executors through the real dispatcher ── */
interface Ev { title: string; at: number } interface Rem { title: string; at: number }
let events: Ev[] = [], reminders: Rem[] = [];
const modl = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [modl('calendar', { operations: ['upcoming'], permission: { calendar: 'granted' } }), modl('reminders', { operations: ['read'], permission: { reminders: 'granted' } })] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }, { id: 'reminders-read', kind: 'standing', armed: true }] as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
resetDispatcherForTests(); resetShortcutPrefsForTests(); setDispatchInputsForTests(inputs);
registerCapabilityExecutor('sense.calendar.read', async () => ({ value: { events: events.map((e, i) => ({ eventId: `ev${i}`, title: e.title, start: new Date(e.at).toISOString(), end: new Date(e.at + HOUR).toISOString(), allDay: false, calendar: 'Home', location: '' })), ms: 1 } }));
registerCapabilityExecutor('sense.reminders.read', async () => ({ value: { items: reminders.map(r => ({ title: r.title, list: 'Reminders', listId: 'l1', due: new Date(r.at).toISOString(), allDay: false, overdue: false, today: true })), scope: 'today', counts: { open: reminders.length, overdue: 0, today: reminders.length }, lists: 1, ms: 1 } }));

/* ── the findings store (in memory) and the fake action host ── */
let mem: string | null = null;
setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } });
const seen: string[] = []; let dirty = false;
const proposalHost: ActionHost = {
  requestWorkQueueFocus: n => { seen.push(`focus:${n}`); }, ticketDraftDirty: async () => dirty, prefillTicket: t => { seen.push(`prefill:${t.title}`); }, openTicketSheet: () => { seen.push('sheet'); },
  openDraftJob: j => { seen.push(`draft:${j.name}`); return true; }, record: async e => { seen.push(`activity:${String((e.evidence as { action: string }).action)}`); },
};
const SHA = 'c'.repeat(40);
const addressed: Finding = { id: 'addressed:#13@ccccccc', subject: 'cleanup', kind: 'issue-addressed', code: 'addressed', title: 'Issue #13 may already be done', summary: 'Commit ccccccc looks like it already does what issue #13 asks.', createdAt: NOW - HOUR, state: 'open',
  evidence: [{ kind: 'issue', ref: '13', url: 'https://github.com/o/r/issues/13' }, { kind: 'commit', ref: SHA, url: `https://github.com/o/r/commit/${SHA}` }], actions: ['open-in-work-queue', 'dismiss'], focusIssue: 13 };
const stopped: Finding = { id: 'job:job-s3a', subject: 'cleanup', kind: 'job-follow-up', code: 'stopped-job', title: '“Tides” stopped and wasn’t run again', summary: 'The Hub job “Tides” stopped.', createdAt: NOW - 2 * HOUR, state: 'open',
  evidence: [{ kind: 'job', ref: 'job-s3a' }], actions: ['make-draft-job', 'file-as-ticket', 'dismiss'], job: { name: 'Redo: Tides', goal: 'Tides' }, ticket: { title: 'Hub job stopped: Tides', type: 'task', description: 'd' } };
const openOnly: Finding = { ...addressed, id: 'addressed:#14@ddddddd', title: 'Issue #14 may already be done', summary: 'Commit ddddddd looks done.', focusIssue: 14, actions: ['dismiss'], evidence: [{ kind: 'issue', ref: '14' }] };
// A dismissed or acted finding is known for good (the store refuses it again), so each proof writes its own copies.
let seq = 0; const fnd = (f: Finding): Finding => ({ ...f, id: `${f.id}~${++seq}` });

/* ── one scenario's world: the launcher's state, the Mac, the calendar, the reminders and the jobs the beat reads; then one beat ── */
interface Prep { loops?: OpenLoop[]; board?: BoardNote[]; seenAt?: number | null; events?: Ev[]; reminders?: Rem[]; bigApp?: boolean; beatJobs?: Job[]; findings?: Finding[] }
const prepare = async (o: Prep = {}) => {
  for (const j of taiJobs.jobs()) if (j.state === 'waiting-on-you' || j.state === 'running' || j.state === 'queued') taiJobs.mark(j.id, { state: 'cancelled' });
  taiJobs.adopt(o.beatJobs ?? []);
  await loadAnalyst();
  for (const f of findingsNow()) if (f.state === 'open') await dismissFinding(f.id);
  for (const f of o.findings ?? []) await writeFinding({ ...f, state: 'open' });
  state = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: o.board ?? [], loops: o.loops ?? [], todaySeenAt: o.seenAt === undefined ? NOW - 2 * HOUR : o.seenAt };
  events = o.events ?? []; reminders = o.reminders ?? []; pressure = o.bigApp ? 'warning' : 'normal'; clockNow = NOW; patches.length = 0; seen.length = 0; dirty = false;
  await act(async () => { await checkNow(); await settle(60); });
};

const mount = async (props: Partial<Parameters<typeof TaiToday>[0]> = {}, queue: JobQueue = createJobQueue({ persist: () => undefined })) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiToday queue={queue} proposalHost={proposalHost} {...props} />); await settle(80); });
  return { host, queue, unmount: async () => { await act(async () => root.unmount()); host.remove(); wipePops(); } };
};
const q = (h: Element | Document, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element | Document, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const text = (el: Element | null) => el?.textContent ?? '';
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const pillOf = (el: Element | null) => q(el!, 'button.ui-detail-pill');
const popText = () => text(document.querySelector('.ui-detail-popover'));
// Closing a popover the way Ty does (its backdrop), so the pill's own state closes too; the hard remove is for unmount only.
const closePops = async () => { for (const b of qa(document, '.ui-popover-backdrop')) await click(b); };
const wipePops = () => document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove());
const needs = (h: Element) => qa(h, '[data-tai-need]');
const need = (h: Element, sel: string) => needs(h).find(r => r.matches(sel)) ?? null;
const byLoop = (h: Element, id: string) => needs(h).find(r => r.getAttribute('data-tai-loop') === id) ?? null;
const count = (h: Element, word: string) => (text(h).match(new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length;
const buttonsOf = (el: Element | null) => qa(el!, 'button').map(b => text(b));

// "Check now" is one beat, so the standing layer must be running; its own start-up beat is far off (the tests beat by hand).
const stop = startStanding({ say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined }, { startDelayMs: 600_000 });
try {
  /* a ─ the header ─────────────────────────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ ...C, id: 'v6886.s3t.a_header_date_last_checked_check_now_and_make_the_brief', sourceRef: 'TaiToday head ← live.checkNow, lastBeat; buildBrief' }, async () => {
    state = { ...state, loops: [], board: [], todaySeenAt: NOW - HOUR };
    assert.equal(lastBeat(), null, 'no beat yet in this page');
    let built = 0;
    const brief: MorningBrief = { headline: 'h', full: 'The brief, whole.', composedBy: 'template', notes: [], facts: '', sections: [{ id: 'calendar', title: 'Today', status: 'read', lines: ['9:00 am Stand-up'] }] };
    const m = await mount({ buildBrief: async () => { built++; return brief; } });
    try {
      assert.equal(text(q(m.host, '#tai-today-h')), 'Today');
      assert.ok(text(q(m.host, '[data-tai-today-head]')).includes(new Date(NOW).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })), 'the date, from the page clock');
      assert.match(text(q(m.host, '[data-tai-today-head]')), /TIA keeps an eye on things only while LocAI is open\./);
      assert.equal(text(q(m.host, '[data-tai-today-checked]')), 'Not checked yet since LocAI opened');
      assert.match(text(q(m.host, '[data-tai-today-next]')), /Not checked yet/, 'Next up does not guess before the first check');
      // Check now: one beat.
      const before = macReads;
      await click(q(m.host, '[data-tai-today-check]'));
      assert.equal(macReads, before + 1, 'Check now runs exactly one beat (one read of the Mac)');
      assert.equal(lastBeat()!.at, NOW);
      assert.equal(text(q(m.host, '[data-tai-today-checked]')), `Last checked ${clock(NOW)}`);
      clockNow = NOW + 7 * MIN;
      await click(q(m.host, '[data-tai-today-check]'));
      assert.equal(macReads, before + 2, 'a second press is one more beat'); assert.equal(lastBeat()!.at, NOW + 7 * MIN, 'lastBeat moved');
      assert.equal(text(q(m.host, '[data-tai-today-checked]')), `Last checked ${clock(NOW + 7 * MIN)}`, 'and the page says so');
      assert.equal(q(m.host, '[data-tai-today-check-note]'), null, 'no apology when the check ran');
      // Make today's brief builds once; the button then hides it.
      assert.equal(built, 0, 'nothing is built on render'); assert.equal(q(m.host, '[data-tai-today-brief]'), null);
      assert.equal(text(q(m.host, '[data-tai-today-make]')), 'Make today’s brief');
      await click(q(m.host, '[data-tai-today-make]'));
      assert.equal(built, 1); assert.ok(q(m.host, '[data-tai-today-brief-body]'), 'the brief shows');
      assert.equal(text(q(m.host, '[data-tai-today-make]')), 'Hide the brief');
      await click(q(m.host, '[data-tai-today-make]'));
      assert.equal(built, 1, 'hiding it builds nothing'); assert.equal(q(m.host, '[data-tai-today-brief]'), null);
    } finally { await m.unmount(); }
    const none = await mount();
    try { assert.equal(q(none.host, '[data-tai-today-make]'), null, 'no brief button where no builder was given'); } finally { await none.unmount(); }
  });

  /* b ─ the four readouts ──────────────────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ ...C, id: 'v6886.s3t.b_four_readouts_next_needs_doing_since_from_fixtures', sourceRef: 'TaiToday StatStrip ← today.nextUp, needCounts, needHint, doingCounts, sinceSummary' }, async () => {
    const seenAt = NOW - 3 * HOUR;
    await prepare({ seenAt, bigApp: true, findings: [fnd(addressed)],
      events: [{ title: 'Dentist', at: NOW + 45 * MIN }, { title: 'Late call', at: NOW + 5 * HOUR }], reminders: [{ title: 'Pay rent', at: NOW + 90 * MIN }],
      loops: [mk({ id: 'noticed:a', what: 'Call the bank' }), mk({ id: 'noticed:b', what: 'Send the invoice', createdAt: NOW - 3 * DAY }), mk({ id: 'minutes:1', what: 'Send Sam the figures', owner: 'tai', from: 'minutes' }), closedLoop('job:f1', 'Look up train times', 'failed', HOUR)],
      board: [note({ id: 'm1', at: NOW - 30 * MIN, kind: 'mail', text: 'At least 14 new emails since 12:00 pm.' }), note({ id: 'n1', at: NOW - 2 * HOUR, text: 'Stand-up starts in 8 minutes.', why: 'TIA said this: due in 8 minutes' })] });
    const queue = createJobQueue({ persist: () => undefined });
    queue.adopt([job({ id: 'run1', title: 'Looking up ferry times', state: 'running' }), job({ id: 'wait1', title: 'Hub job: Plan the launch', state: 'waiting-on-you', origin: 'conversation', hub: { jobId: 'h1' } })]);
    const m = await mount({}, queue);
    try {
      const nx = q(m.host, '[data-tai-today-next]')!;
      assert.match(text(nx), new RegExp(`Next up.*Dentist · ${clock(NOW + 45 * MIN)}`), 'the next timed event, not the later one or the reminder after it');
      assert.match(text(nx), new RegExp(`She’ll tell you at ${clock(NOW + 35 * MIN)}`), 'ten minutes before it starts');
      const nd = q(m.host, '[data-tai-today-needs]')!;
      assert.equal(text(q(nd, '.ui-stat-value')), '4', '2 of Ty’s, 1 suggestion (quit an app) and 1 idea');
      assert.match(text(q(nd, '.ui-stat-hint')), /2 yours · 1 suggestion · 1 idea/);
      const dg = q(m.host, '[data-tai-today-doing]')!;
      assert.equal(text(q(dg, '.ui-stat-value')), '3 things', 'a running job, a job waiting on Ty, and her own open loop');
      assert.match(text(q(dg, '.ui-stat-hint')), /2 running · 1 waiting on you/);
      const sn = q(m.host, '[data-tai-today-since]')!;
      assert.match(text(sn), new RegExp(`Since you last looked, ${clock(seenAt)}`));
      assert.equal(text(q(sn, '.ui-stat-value')), '3 changes', 'one closed loop, one thing she said, and the Mail count');
      assert.match(text(q(sn, '.ui-stat-hint')), /1 failed · at least 14 new emails/, 'a failed loop and the Mail count named, as a count');
      assert.ok(sn.classList.contains('is-bad'), 'a failure makes it news (red)');
    } finally { await m.unmount(); }
    // Nothing timed, nothing waiting, nothing changed.
    await prepare({ seenAt: NOW - 10 * MIN });
    const quiet = await mount();
    try {
      assert.match(text(q(quiet.host, '[data-tai-today-next]')), /Nothing timed.*for the rest of today/);
      assert.match(text(q(quiet.host, '[data-tai-today-needs]')), /0.*Nothing waits on you/);
      assert.match(text(q(quiet.host, '[data-tai-today-doing]')), /Nothing.*0 running · 0 waiting on you/);
      assert.match(text(q(quiet.host, '[data-tai-today-since]')), /0 changes.*Nothing new/);
      assert.match(text(q(quiet.host, '[data-tai-today-needs-empty]')), /Nothing here needs you\./);
    } finally { await quiet.unmount(); }
    // The calendar was not read: it says so rather than "nothing".
    registerCapabilityExecutor('sense.calendar.read', async () => { throw new Error('calendar is shut'); });
    await prepare({});
    const shut = await mount();
    try { assert.match(text(q(shut.host, '[data-tai-today-next]')), /The calendar was not read/, 'a failed read is not "for the rest of today"'); } finally { await shut.unmount(); }
    registerCapabilityExecutor('sense.calendar.read', async () => ({ value: { events: events.map((e, i) => ({ eventId: `ev${i}`, title: e.title, start: new Date(e.at).toISOString(), end: new Date(e.at + HOUR).toISOString(), allDay: false, calendar: 'Home', location: '' })), ms: 1 } }));
  });

  /* c ─ the brief's tiles and Read it to me ────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ ...C, id: 'v6886.s3t.c_brief_tiles_with_status_words_and_read_it_to_me', sourceRef: 'TaiToday brief Surface (BRIEF_STATUS_WORD) → readAloud(brief.full)' }, async () => {
    await prepare({});
    const brief: MorningBrief = { headline: 'h', full: 'Good morning. Stand-up at nine.', composedBy: 'template', notes: [], facts: '', sections: [
      { id: 'calendar', title: 'Today', status: 'read', lines: ['9:00 am Stand-up'] }, { id: 'weather', title: 'Weather', status: 'off', lines: ['Weather not included: off'] },
      { id: 'follow-ups', title: 'Follow-ups', status: 'empty', lines: ['Nothing waiting on you in TAI Activity.'] }, { id: 'carried', title: 'Carried', status: 'failed', lines: ['Could not read.'] }] };
    const said: string[] = [];
    const m = await mount({ buildBrief: async () => brief, readAloud: async t => { said.push(t); return 'spoken'; } });
    try {
      assert.equal(q(m.host, '[data-tai-today-read]'), null, 'no "Read it to me" before there is a brief');
      await click(q(m.host, '[data-tai-today-make]'));
      const tile = (id: string) => qa(m.host, '[data-tai-brief-section]').find(r => r.getAttribute('data-tai-brief-section') === id)!;
      assert.deepEqual(qa(m.host, '[data-tai-brief-section]').map(r => [r.getAttribute('data-tai-brief-section'), r.getAttribute('data-status')]), [['calendar', 'read'], ['weather', 'off'], ['follow-ups', 'empty'], ['carried', 'failed']], 'one tile per section, in order');
      assert.match(text(tile('calendar')), /Today.*9:00 am Stand-up/); assert.equal(q(tile('calendar'), '[data-tai-brief-status]'), null, 'a section that was read carries no status word');
      assert.match(text(tile('weather')), /Off, so not included\./);
      assert.match(text(tile('follow-ups')), /Nothing to show\./);
      assert.match(text(tile('carried')), /Didn’t work this time\./);
      assert.equal(text(q(m.host, '[data-tai-today-read]')), 'Read it to me');
      await click(q(m.host, '[data-tai-today-read]'));
      assert.deepEqual(said, ['Good morning. Stand-up at nine.'], 'says brief.full, once, through readAloud');
    } finally { await m.unmount(); }
    const silent = await mount({ buildBrief: async () => brief });
    try { await click(q(silent.host, '[data-tai-today-make]')); assert.ok(q(silent.host, '[data-tai-today-brief-body]')); assert.equal(q(silent.host, '[data-tai-today-read]'), null, 'no readAloud: no button'); } finally { await silent.unmount(); }
    const broken = await mount({ buildBrief: async () => { throw new Error('no calendar'); } });
    try { await click(q(broken.host, '[data-tai-today-make]')); assert.match(text(q(broken.host, '[data-tai-today-brief] [role="alert"]')), /The brief could not be made: no calendar/); assert.equal(q(broken.host, '[data-tai-today-read]'), null); } finally { await broken.unmount(); }
  });

  /* d ─ Needs you: one row per item, kinds, filters, each action ───────────────────────────────────────────────────── */
  await provesAsync({ ...C, id: 'v6886.s3t.d_needs_you_rows_kind_tags_and_filter_chips', sourceRef: 'TaiToday NeedRow, ChipFilter ← today.needsYou' }, async () => {
    await prepare({ bigApp: true, findings: [fnd(addressed), fnd(stopped)], loops: [mk({ id: 'noticed:a', what: 'Call the bank', createdAt: NOW - 5 * DAY }), mk({ id: 'noticed:b', what: 'Send the invoice', createdAt: NOW - HOUR })] });
    const m = await mount();
    try {
      const rows = needs(m.host);
      assert.deepEqual(rows.map(r => [r.getAttribute('data-kind'), text(q(r, '[data-tai-need-kind]'))]), [['yours', 'Yours'], ['yours', 'Yours'], ['suggestion', 'Suggestion'], ['idea', 'Idea'], ['idea', 'Idea']], 'Yours first (oldest first), then suggestions, then ideas; one row each, with its kind tag');
      assert.deepEqual(rows.map(r => text(q(r, '.ui-list-title')).replace(/^(Yours|Suggestion|Idea)\s*/, '')).slice(0, 2), ['Call the bank', 'Send the invoice']);
      assert.match(text(rows[0]!), /Still on your list after three days\. Done with it\?/); assert.doesNotMatch(text(rows[1]!), /Still on your list/);
      assert.doesNotMatch(text(m.host), /\.\./, 'no doubled full stop anywhere on Today');
      const chip = (id: string) => q(m.host, `[data-chip="${id}"]`)!;
      assert.deepEqual(['all', 'yours', 'suggestion', 'idea'].map(id => text(chip(id))), ['All5', 'Yours2', 'Suggestions1', 'Ideas2'], 'the chips say how many');
      await click(chip('yours')); assert.deepEqual(needs(m.host).map(r => r.getAttribute('data-kind')), ['yours', 'yours']);
      assert.equal(chip('yours').getAttribute('aria-checked'), 'true');
      await click(chip('suggestion')); assert.deepEqual(needs(m.host).map(r => r.getAttribute('data-kind')), ['suggestion']);
      await click(chip('idea')); assert.deepEqual(needs(m.host).map(r => r.getAttribute('data-kind')), ['idea', 'idea']);
      await click(chip('all')); assert.equal(needs(m.host).length, 5);
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s3t.d_yours_done_closes_only_that_loop_and_remind_me_is_reachable', sourceRef: 'TaiToday NeedRow (yours) → standingStatePatch({ loops }); Remind me → proposeReminder' }, async () => {
    await prepare({ loops: [mk({ id: 'noticed:a', what: 'Call the bank' }), mk({ id: 'noticed:b', what: 'Send the invoice' })] });
    const m = await mount();
    try {
      const a = byLoop(m.host, 'noticed:a')!;
      assert.deepEqual(buttonsOf(a).filter(t => /^(Done|Remind me)$/.test(t)), ['Done', 'Remind me'], 'Done is the main action, Remind me the quiet one');
      assert.ok(q(a, '[data-tai-need-remind]'), 'Remind me is on the row (nothing is written until Ty approves the card it opens)');
      assert.equal(q(a, '[data-tai-need-more]'), null, 'a plain loop has nothing under More');
      patches.length = 0;
      await click(q(a, '[data-tai-loop-done]'));
      const sent = patches.find(p => Array.isArray(p.loops))?.loops as OpenLoop[] | undefined;
      assert.deepEqual(sent?.map(l => l.id), ['noticed:a'], 'Done sends only that loop (the launcher merges by id)');
      const l = state.loops.find(x => x.id === 'noticed:a')!;
      assert.deepEqual([l.state, l.outcome, l.closedBy], ['closed', 'done', 'ty']);
      assert.equal(state.loops.find(x => x.id === 'noticed:b')!.state, 'open', 'the other loop is untouched');
      assert.equal(byLoop(m.host, 'noticed:a'), null, 'the row leaves Needs you'); assert.ok(byLoop(m.host, 'noticed:b'));
      // Remind me: opens session 2's reminder path with the loop's words as the title; it never closes the loop.
      const b = byLoop(m.host, 'noticed:b')!;
      await act(async () => { q(b, '[data-tai-need-remind]')!.click(); await settle(120); });
      const said = text(q(byLoop(m.host, 'noticed:b')!, '[data-tai-need-note]'));
      assert.ok(said.length > 0, `Remind me says what happened on the row (got "${said}")`);
      assert.equal(state.loops.find(x => x.id === 'noticed:b')!.state, 'open', 'Remind me does not close the loop');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s3t.d_suggestion_accept_and_not_now', sourceRef: 'TaiToday NeedRow (suggestion) → acceptSuggestion / dismissSuggestionKind' }, async () => {
    await prepare({ bigApp: true });
    const m = await mount();
    try {
      const s = need(m.host, '[data-kind="suggestion"]')!;
      assert.match(text(s), /Quit Photoshopper to free some memory\? \(4\.0 GB\)/); assert.match(text(s), /Memory pressure is high · TIA still asks before quitting anything/);
      assert.equal(text(q(s, '[data-tai-suggestion-accept]')), 'Ask TIA to quit it'); assert.equal(text(q(s, '[data-tai-suggestion-later]')), 'Not now');
      await click(q(s, '[data-tai-suggestion-later]'));
      assert.equal(need(m.host, '[data-kind="suggestion"]'), null, 'Not now hides it');
      assert.equal((state.dismissals['quit-app'] ?? []).length, 1, 'and TIA remembers it');
    } finally { await m.unmount(); }
    await prepare({ bigApp: true });
    const again = await mount();
    try {
      await click(q(need(again.host, '[data-kind="suggestion"]')!, '[data-tai-suggestion-accept]'));
      assert.equal(need(again.host, '[data-kind="suggestion"]'), null, 'accepting takes it off the list (the quit itself still asks Ty for a yes)');
      assert.equal(state.dismissals['quit-app'], undefined, 'accepting is not a dismissal');
    } finally { await again.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s3t.d_idea_rows_main_action_quiet_dismiss_more_and_evidence', sourceRef: 'TaiToday NeedRow (idea) → analyst/actions.actOnProposal; EvidenceLinks' }, async () => {
    const addressed_ = fnd(addressed), stopped_ = fnd(stopped);
    await prepare({ findings: [addressed_, stopped_] });
    const m = await mount();
    try {
      const a = need(m.host, `[data-tai-proposal="${addressed_.id}"]`)!, s = need(m.host, `[data-tai-proposal="${stopped_.id}"]`)!;
      assert.equal(a.getAttribute('data-kind'), 'idea');
      assert.match(text(q(a, '[data-tai-need-from]')), /Commit ccccccc looks like it already does what issue #13 asks\./);
      assert.equal(q(a, 'a[data-tai-evidence="issue"]')!.getAttribute('href'), 'https://github.com/o/r/issues/13'); assert.equal(text(q(a, 'a[data-tai-evidence="issue"]')), '#13');
      assert.equal(q(a, 'a[data-tai-evidence="commit"]')!.getAttribute('href'), `https://github.com/o/r/commit/${SHA}`); assert.equal(text(q(a, 'a[data-tai-evidence="commit"]')), 'ccccccc');
      assert.ok(q(s, 'button[data-tai-evidence="job"]'), 'a job is a button that opens it');
      // Main = the first action that applies; Dismiss is quiet; the others sit under More.
      assert.deepEqual(qa(a, '[data-tai-proposal-action]').map(b => b.getAttribute('data-tai-proposal-action')), ['open-in-work-queue', 'dismiss'], 'only the actions that fit');
      assert.equal(q(a, '[data-tai-proposal-action="open-in-work-queue"]')!.className.includes('primary'), true, 'main is the primary button');
      assert.equal(q(a, '[data-tai-proposal-action="dismiss"]')!.className.includes('quiet'), true, 'Dismiss is quiet');
      assert.equal(q(a, '[data-tai-need-more]'), null, 'nothing to put under More');
      assert.deepEqual(qa(s, '[data-tai-proposal-action]').map(b => b.getAttribute('data-tai-proposal-action')), ['make-draft-job', 'dismiss'], 'the main action and Dismiss are on the row');
      assert.equal(text(q(s, '[data-tai-proposal-action="make-draft-job"]')), 'Make a draft job');
      assert.ok(q(s, '[data-tai-need-more]'), 'the rest are in "More"');
      assert.equal(q(s, '[data-tai-proposal-action="file-as-ticket"]'), null, 'File as a ticket is not on the row itself');
      assert.equal(qa(m.host, 'input[type="checkbox"], select, details').length, 0, 'no checkbox, native select or caret fold');
      // File as a ticket (in More) over Ty's own draft: kept, said on the row.
      dirty = true;
      await click(pillOf(q(s, '[data-tai-need-more]')));
      assert.deepEqual(qa(document, '.ui-detail-popover [data-tai-proposal-action]').map(b => b.getAttribute('data-tai-proposal-action')), ['file-as-ticket']);
      await click(q(document, '.ui-detail-popover [data-tai-proposal-action="file-as-ticket"]'));
      assert.equal(text(q(s, '[data-tai-need-note]')), DRAFT_KEPT_LINE); assert.ok(!seen.some(x => x.startsWith('prefill') || x === 'sheet'), 'the draft is not touched');
      await closePops(); dirty = false;
      await click(q(m.host, `[data-tai-proposal="${stopped_.id}"] [data-tai-proposal-action="make-draft-job"]`));
      assert.ok(seen.includes('draft:Redo: Tides')); assert.equal(need(m.host, `[data-tai-proposal="${stopped_.id}"]`), null, 'acted: it leaves the list');
      assert.match(text(q(m.host, '[data-tai-proposals-status]')), /hasn’t started/);
      await click(q(m.host, `[data-tai-proposal="${addressed_.id}"] [data-tai-proposal-action="open-in-work-queue"]`));
      assert.ok(seen.includes('focus:13'));
      assert.equal(needs(m.host).length, 0); assert.ok(q(m.host, '[data-tai-today-needs-empty]'), 'nothing left to propose');
      assert.deepEqual(seen.filter(x => x.startsWith('activity:')), ['activity:file-as-ticket', 'activity:make-draft-job', 'activity:open-in-work-queue'], 'each press is recorded');
      assert.deepEqual(findingsNow().filter(f => [addressed_.id, stopped_.id].includes(f.id)).map(f => f.state).sort(), ['acted', 'acted']);
    } finally { await m.unmount(); }
    // Dismiss, on a proposal whose only action it is: the main action is Dismiss itself.
    const openOnly_ = fnd(openOnly);
    await prepare({ findings: [openOnly_, { ...addressed, id: 'addressed:#15@eeeeeee', title: 'Issue #15 may already be done', focusIssue: 15 }] });
    const d = await mount();
    try {
      const only = need(d.host, `[data-tai-proposal="${openOnly_.id}"]`)!;
      assert.deepEqual(qa(only, '[data-tai-proposal-action]').map(b => b.getAttribute('data-tai-proposal-action')), ['dismiss'], 'with nothing else to do, Dismiss is the one button');
      await click(q(only, '[data-tai-proposal-action="dismiss"]'));
      assert.equal(need(d.host, `[data-tai-proposal="${openOnly_.id}"]`), null); assert.match(text(q(d.host, '[data-tai-proposals-status]')), /Dismissed\. I won’t propose it again\./);
      assert.equal(findingsNow().find(f => f.id === openOnly_.id)!.state, 'dismissed');
      assert.equal(needs(d.host).length, 1, 'the other idea is untouched');
    } finally { await d.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s3t.d_why_pill_on_each_row_opens_the_why_text', sourceRef: 'TaiToday NeedRow DetailPill data-tai-need-why ← loopWhy, suggestionWhy, proposalWhy' }, async () => {
    const l = mk({ id: 'noticed:a', what: 'Call the bank', createdAt: NOW - 5 * DAY });
    await prepare({ bigApp: true, findings: [fnd(addressed)], loops: [l] });
    const m = await mount();
    try {
      assert.equal(document.querySelector('.ui-detail-popover'), null, 'nothing is mounted until asked');
      for (const [sel, expect] of [['[data-kind="yours"]', loopWhy(l)], ['[data-kind="suggestion"]', 'Offered when memory pressure is warning or critical'], ['[data-kind="idea"]', 'already does what the issue asks']] as const) {
        const row = need(m.host, sel)!;
        assert.ok(q(row, '[data-tai-need-why]'), `${sel}: a Why pill`);
        await click(pillOf(q(row, '[data-tai-need-why]')));
        assert.ok(popText().includes(expect) || new RegExp(expect, 'i').test(popText()), `${sel}: the popover says why (${popText()})`);
        await closePops();
      }
    } finally { await m.unmount(); }
  });

  /* e ─ one item never twice ───────────────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ ...C, id: 'v6886.s3t.e_an_interrupted_job_its_loop_and_its_rerun_suggestion_are_one_row', sourceRef: 'today.needsYou (rerunFor), workingJobs; TaiToday NeedRow (yours + suggestion)' }, async () => {
    const reruns: string[] = [];
    const undo = registerJobRerun('s3-kind', j => { reruns.push(j.id); });
    const wait = job({ id: 'j-e1', title: 'Look up the tide tables', kind: 's3-kind', state: 'waiting-on-you', progress: 'LocAI restarted before this finished. Run it again?', startedAt: null });
    const loop = mk({ id: 'job:j-e1', what: 'Look up the tide tables', from: 'unfinished-job', ref: 'j-e1', createdAt: NOW - HOUR });
    await prepare({ beatJobs: [wait], loops: [loop] });
    assert.ok(lastBeat()!.suggestions.some(s => s.id === 'rerun-job:j-e1'), 'the real beat offers "run it again" for it (the third place it used to show)');
    const queue = createJobQueue({ persist: () => undefined }); queue.adopt([wait]);
    const m = await mount({}, queue);
    try {
      assert.equal(needs(m.host).length, 1, 'one row on the whole page of Needs you');
      assert.equal(count(m.host, 'Look up the tide tables'), 1, 'the item is on the page once, not as a loop, a job and a suggestion');
      const r = byLoop(m.host, 'job:j-e1')!;
      assert.equal(r.getAttribute('data-kind'), 'yours');
      assert.equal(text(q(r, '[data-tai-suggestion-accept]')), 'Run it again', 'the main action');
      assert.equal(text(q(r, '[data-tai-suggestion-later]')), 'Not now');
      assert.equal(q(r, '[data-tai-loop-done]'), null, 'Done is under More, not on the row');
      assert.equal(q(m.host, '[data-tai-today-working] [data-tai-job="j-e1"]'), null, 'and not in TIA is working on');
      assert.equal(q(m.host, '[data-tai-today-working] [data-tai-loop]'), null);
      assert.equal(qa(m.host, '[data-tai-suggestion]').filter(x => x !== r).length, 0, 'no second row for the suggestion');
      assert.match(text(q(m.host, '[data-tai-today-doing]')), /Nothing/, 'and it is not counted as something TIA is doing');
      await click(pillOf(q(r, '[data-tai-need-more]')));
      const more = qa(document, '.ui-detail-popover button').map(text).filter(Boolean);
      assert.deepEqual(more, ['Done', 'Remind me', 'Dismiss the job'], 'More holds Done, Remind me and Dismiss the job');
      await closePops();
      // Dismiss the job: the job is dismissed (it was offered, never run) and the loop closes.
      await click(pillOf(q(r, '[data-tai-need-more]')));
      await click(q(document, '.ui-detail-popover [data-tai-job-dismiss]'));
      assert.deepEqual([queue.get('j-e1')!.state, queue.get('j-e1')!.progress], ['cancelled', 'Dismissed.'], 'the job is dismissed in the queue the page was mounted with (waiting-on-you: cancelled, "Dismissed.")');
      assert.equal(taiJobs.get('j-e1')!.state, 'waiting-on-you', 'and the global board was not the one touched (taiJobs only feeds the beat here)');
      assert.equal(state.loops.find(x => x.id === 'job:j-e1')!.state, 'closed', 'and its loop closes with it');
      assert.deepEqual(reruns, [], 'nothing ran');
    } finally { await m.unmount(); }
    // Run it again.
    const wait2 = job({ id: 'j-e2', title: 'Find the bus times', kind: 's3-kind', state: 'waiting-on-you', startedAt: null });
    await prepare({ beatJobs: [wait2], loops: [mk({ id: 'job:j-e2', what: 'Find the bus times', from: 'unfinished-job', ref: 'j-e2', createdAt: NOW - HOUR })] });
    const q2 = createJobQueue({ persist: () => undefined }); q2.adopt([wait2]);
    const m2 = await mount({}, q2);
    try {
      await click(q(byLoop(m2.host, 'job:j-e2')!, '[data-tai-suggestion-accept]'));
      assert.deepEqual(reruns, ['j-e2'], 'Run it again starts the kind again, once');
      assert.equal(taiJobs.get('j-e2')!.state, 'cancelled', 'the old row ends (superseded)');
    } finally { await m2.unmount(); undo(); }
  });

  await provesAsync({ ...C, id: 'v6886.s3t.e_a_hub_job_waiting_on_ty_and_a_job_of_hers_on_the_board_are_only_job_rows', sourceRef: 'today.needsYou (jobOf), tiaLoops; TaiToday working list' }, async () => {
    const hubLoop = mk({ id: 'job:hub-w', what: 'Plan the launch', from: 'job', ref: 'hub-w', createdAt: NOW - HOUR });
    const herLoop = mk({ id: 'job:j-run', what: 'Draft the packing list', owner: 'tai', from: 'job', ref: 'j-run', createdAt: NOW - HOUR });
    await prepare({ loops: [hubLoop, herLoop] });
    const queue = createJobQueue({ persist: () => undefined });
    queue.mirror({ id: 'hub-w', kind: 'hub', title: 'Plan the launch', state: 'waiting-on-you', progress: 'Waiting for Go', createdAt: NOW - HOUR, hub: { jobId: 'hw1' } });
    queue.adopt([job({ id: 'j-run', title: 'Draft the packing list', state: 'running' })]);
    const m = await mount({}, queue);
    try {
      assert.equal(needs(m.host).length, 0, 'a Hub job waiting on Ty is not in Needs you');
      assert.equal(count(m.host, 'Plan the launch'), 1, 'it is on the page once');
      const hub = q(m.host, '[data-tai-today-working] [data-tai-job="hub-w"]')!;
      assert.ok(hub, 'as a job row in TIA is working on'); assert.equal(text(q(hub, '[data-tai-job-state]')), 'Waiting on you');
      assert.equal(count(m.host, 'Draft the packing list'), 1, 'her own loop whose job is on the board: only the job row');
      assert.ok(q(m.host, '[data-tai-today-working] [data-tai-job="j-run"]'));
      assert.equal(qa(m.host, '[data-tai-loop]').length, 0, 'no loop row for either');
      assert.match(text(q(m.host, '[data-tai-today-doing]')), /2 things.*1 running · 1 waiting on you/, 'each is counted once');
    } finally { await m.unmount(); }
  });

  /* f ─ TIA is working on ──────────────────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ ...C, id: 'v6886.s3t.f_working_list_job_rows_with_state_started_time_controls_and_her_loops_with_done', sourceRef: 'TaiToday working Surface ← TaiJobs.JobRow, tiaLoops' }, async () => {
    await prepare({ loops: [mk({ id: 'minutes:1', what: 'Send Sam the figures', owner: 'tai', from: 'minutes' })] });
    const queue = createJobQueue({ persist: () => undefined });
    let release!: (v: string) => void;
    queue.submit<string>({ kind: 'web-lookup', title: 'Looking up ferry times', origin: 'conversation', heavy: true }, ctl => { ctl.progress('Reading the second page.'); return new Promise<string>(r => { release = r; }); }, { result: v => v });
    queue.adopt([job({ id: 'fin', title: 'Find the tide table', state: 'done', result: 'High tide is at 6:10.', endedAt: NOW - 10 * MIN, startedAt: NOW - 30 * MIN }), job({ id: 'bad', title: 'Look up train times', state: 'failed', error: 'The site did not answer.', endedAt: NOW - 20 * MIN }),
      job({ id: 'offer', title: 'Read the long article', kind: 'no-such-kind', state: 'waiting-on-you', progress: 'LocAI restarted before this finished. Run it again?', startedAt: null })]);
    queue.mirror({ id: 'hubrun', kind: 'hub', title: 'Hub job: Countdown page', state: 'running', progress: 'Writer is drafting', createdAt: NOW - HOUR, hub: { jobId: 'hr1' } });
    await act(async () => { await settle(10); });
    const m = await mount({}, queue);
    try {
      const w = q(m.host, '[data-tai-today-working]')!;
      const row = (id: string) => q(w, `[data-tai-job="${id}"]`)!;
      const ferry = qa(w, '[data-tai-job]').find(r => /Looking up ferry times/.test(text(r)))!;
      assert.equal(text(q(ferry, '[data-tai-job-state]')), 'Working'); assert.match(text(q(ferry, '.ui-list-meta')), /^Reading the second page\. · You asked · heavy · Started \d{1,2}:\d{2}/);
      assert.ok(q(ferry, '[data-tai-job-cancel]'), 'Cancel on a running job');
      assert.equal(text(q(row('fin'), '[data-tai-job-state]')), 'Done'); assert.match(text(q(row('fin'), '.ui-list-meta')), /Started \d{1,2}:\d{2} [AP]M · Ended \d{1,2}:\d{2}/, 'Started, then Ended for a finished job');
      assert.match(text(row('fin')), /High tide is at 6:10\./, 'what she found'); assert.ok(q(row('fin'), '[data-tai-job-seen]'), 'Got it');
      assert.equal(text(q(row('bad'), '[data-tai-job-state]')), 'Didn’t finish'); assert.ok(q(row('bad'), '[data-tai-job-state]')!.className.includes('is-bad')); assert.match(text(row('bad')), /The site did not answer\./);
      assert.match(text(q(row('offer'), '[data-tai-job-state]')), /Waiting on you/); assert.ok(q(row('offer'), '[data-tai-job-dismiss]'), 'Dismiss on an offered job'); assert.equal(q(row('offer'), '[data-tai-job-rerun]'), null, 'no Run it again for a kind that cannot start again');
      assert.ok(q(row('hubrun'), '[data-tai-job-open-hub]') && q(row('hubrun'), '[data-tai-job-stop-hub]'), 'a Hub job: Open in the Hub and Stop the Hub job');
      assert.equal(q(row('hubrun'), '[data-tai-job-cancel]'), null, 'never TIA’s own Cancel on a Hub job');
      // Her own loop: Done.
      const lp = q(w, '[data-tai-loop="minutes:1"]')!;
      assert.match(text(lp), /Doing.*Send Sam the figures.*TIA is doing this · started/);
      await click(q(lp, '[data-tai-loop-done]'));
      assert.deepEqual([state.loops.find(x => x.id === 'minutes:1')!.state, state.loops.find(x => x.id === 'minutes:1')!.closedBy], ['closed', 'ty']);
      assert.equal(q(w, '[data-tai-loop="minutes:1"]'), null, 'it leaves the list');
      // Controls act on this page's queue.
      await click(q(ferry, '[data-tai-job-cancel]'));
      assert.equal(queue.jobs().find(j => j.title === 'Looking up ferry times')!.state, 'cancelled'); assert.equal(qa(w, '[data-tai-job]').some(r => /Looking up ferry times/.test(text(r))), false, 'a job Ty cancels leaves Today');
      await click(q(row('fin'), '[data-tai-job-seen]')); assert.equal(q(w, '[data-tai-job="fin"]'), null, 'Got it: it leaves Today');
      assert.ok(q(w, '[data-tai-job="bad"]'), 'a failed one stays until he has seen it');
      release('x');
    } finally { await m.unmount(); }
    await prepare({});
    const empty = await mount();
    try { assert.match(text(q(empty.host, '[data-tai-today-working-empty]')), /Nothing right now\./); } finally { await empty.unmount(); }
  });

  /* g ─ Your day ───────────────────────────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ ...C, id: 'v6886.s3t.g_your_day_is_one_time_line_from_you_last_looked_to_what_is_ahead', sourceRef: 'TaiToday DayItem ← today.dayLine' }, async () => {
    const seenAt = NOW - 3 * HOUR;
    await prepare({ seenAt, events: [{ title: 'Dentist', at: NOW + 45 * MIN }], reminders: [{ title: 'Pay rent', at: NOW + 90 * MIN }],
      loops: [closedLoop('job:d1', 'Find the tide table', 'done', 150 * MIN, 'ty'), closedLoop('job:d2', 'Look up train times', 'failed', 120 * MIN), closedLoop('job:d3', 'Book the table', 'cancelled', 100 * MIN), closedLoop('job:d4', 'Check the old invoice', 'unknown', 30 * MIN),
        closedLoop('noticed:fact', 'Ty is in a long-term commitment.', 'not-owed', 20 * MIN)],
      board: [note({ id: 'm1', at: NOW - 90 * MIN, kind: 'mail', text: 'At least 14 new emails since 12:00 pm.' }), note({ id: 's1', at: NOW - 60 * MIN, text: 'Dentist starts in 10 minutes.', why: 'TIA said this: due in 10 minutes' }),
        note({ id: 'q1', at: NOW - 45 * MIN, text: 'The disk is nearly full.', why: 'could not be spoken' }), note({ id: 'old', at: seenAt - HOUR, text: 'Before you looked.' })] });
    const m = await mount();
    try {
      const day = q(m.host, '[data-tai-today-day]')!;
      const rows = qa(day, '[data-day-kind]');
      assert.deepEqual(rows.map(r => r.getAttribute('data-day-kind')), ['looked', 'closed', 'closed', 'closed', 'mail', 'said', 'noted', 'closed', 'now', 'mark', 'event', 'mark', 'reminder'], 'in time order: you last looked, what closed, mail, what she said, now, then what is ahead');
      const at = (i: number) => rows[i]!;
      assert.match(text(at(0)), new RegExp(`${clock(seenAt)}You last looked`));
      assert.match(text(at(1)), /Closed: Find the tide table.*Done.*You closed it/); assert.match(text(at(2)), /Closed: Look up train times.*Failed/);
      assert.match(text(at(3)), /Closed: Book the table.*Cancelled/); assert.match(text(at(7)), /Closed: Check the old invoice.*Ended, outcome not recorded/);
      assert.equal(text(q(at(2), '[data-tai-day-badge]')), 'Failed'); assert.ok(q(at(2), '[data-tai-day-badge]')!.className.includes('is-bad')); assert.ok(q(at(7), '[data-tai-day-badge]')!.className.includes('is-warn'));
      assert.match(text(at(4)), /At least 14 new emails since 12:00 pm.*Counts only/, 'Mail is a count and says so'); assert.doesNotMatch(text(at(4)), /\.\./);
      assert.match(text(at(5)), /TIA said: Dentist starts in 10 minutes\./); assert.match(text(at(5)), /Why she spoke: due in 10 minutes/);
      assert.match(text(at(6)), /Not said aloud: The disk is nearly full\..*Why: could not be spoken/);
      assert.equal(text(at(8)).replace(clock(NOW), ''), 'Now'); assert.equal(at(8).getAttribute('data-ahead'), null);
      assert.match(text(at(9)), new RegExp(`${clock(NOW + 35 * MIN)}She’ll tell you about Dentist`)); assert.equal(at(9).getAttribute('data-ahead'), 'true');
      assert.match(text(at(10)), new RegExp(`${clock(NOW + 45 * MIN)}Dentist.*Calendar`)); assert.match(text(at(12)), new RegExp(`${clock(NOW + 90 * MIN)}Pay rent.*Reminder`));
      assert.doesNotMatch(text(day), /long-term commitment|Before you looked/, 'a loop that was never something to do, and a note from before he looked, are not on the line');
      assert.equal(q(day, '[data-tai-today-day-all]'), null, 'a short day needs no "everything" pill');
    } finally { await m.unmount(); }
    // A long day: the newest ten show, the rest open in a pill.
    const many = Array.from({ length: 12 }, (_, i) => note({ id: `x${i}`, at: NOW - (i + 1) * 5 * MIN, text: `Said ${i}.`, why: 'could not be spoken' }));
    await prepare({ seenAt, board: many });
    const long = await mount();
    try {
      const day = q(long.host, '[data-tai-today-day]')!;
      assert.equal(qa(day, '[data-day-kind]').length, 10 + 1, 'the newest ten of the past and Now are on the page (the rest are in the pill)');
      assert.match(text(q(day, '[data-tai-today-day-all] button.ui-detail-pill')), /Everything since then \(13\)/);
      await click(pillOf(q(day, '[data-tai-today-day-all]')));
      assert.equal(qa(document, '.ui-detail-popover [data-day-kind]').length, 13, 'the whole past, in the pill');
    } finally { await long.unmount(); }
  });

  /* h ─ Closed this week ───────────────────────────────────────────────────────────────────────────────────────────── */
  /* s9 Gate C (C4, rule 19) [Ty, 12-11: "Today shows today"]: the closed list is today's; a loop closed before today is Activity's. */
  await provesAsync({ ...C, id: 'v6886.s3t.h_closed_today_counts_by_outcome_and_the_list_in_a_pill', sourceRef: 'TaiToday closed Surface (Closed today) ← today.closedThisWeek on loops closed since startOfDay, outcomeCountWord' }, async () => {
    const SOD = startOfDay(NOW), ago = (k: number) => Math.round((NOW - SOD) * k / 8);
    await prepare({ loops: [closedLoop('job:h1', 'Find the tide table', 'done', ago(1)), closedLoop('job:h2', 'Book the table', 'done', ago(2)), closedLoop('job:h3', 'Look up train times', 'failed', ago(3)), closedLoop('job:h4', 'Plan the trip', 'cancelled', ago(4)),
      closedLoop('job:h5', 'Check the old invoice', 'unknown', ago(5)), closedLoop('noticed:h6', 'Ty is in a long-term commitment.', 'not-owed', ago(6)), closedLoop('job:h0', 'Yesterday evening', 'done', NOW - SOD + HOUR), closedLoop('job:h7', 'Eight days ago', 'done', 8 * DAY)] });
    const m = await mount();
    try {
      assert.match(text(q(m.host, '#tai-today-closed-h')!), /^Closed today/, 'the list is today\'s');
      const counts = qa(m.host, '[data-tai-closed-count]');
      assert.deepEqual(counts.map(c => [c.getAttribute('data-tai-closed-count'), text(c)]), [['done', '2 done'], ['failed', '1 failed'], ['cancelled', '1 cancelled'], ['unknown', '1 ended, outcome not recorded'], ['not-owed', '1 not something to do']], 'a badge per outcome, in order; a loop closed yesterday or eight days ago is not today');
      assert.ok(counts[1]!.className.includes('is-bad') && counts[3]!.className.includes('is-warn'));
      const pill = q(m.host, '[data-tai-today-closed-all]')!;
      assert.equal(text(pillOf(pill)), 'Show all 6');
      assert.equal(document.querySelector('.ui-detail-popover'), null);
      await click(pillOf(pill));
      const list = qa(document, '.ui-detail-popover [data-tai-closed-loop]');
      assert.deepEqual(list.map(r => r.getAttribute('data-tai-closed-loop')), ['job:h1', 'job:h2', 'job:h3', 'job:h4', 'job:h5', 'noticed:h6'], 'newest first');
      assert.deepEqual(list.map(r => text(q(r, '[data-tai-loop-outcome]'))), ['Done', 'Done', 'Failed', 'Cancelled', 'Ended, outcome not recorded', 'Not something to do']);
      assert.match(text(list[2]!), /Look up train times.*Closed .* by TIA: failed\./);
    } finally { await m.unmount(); }
    await prepare({});
    const none = await mount();
    try { assert.ok(q(none.host, '[data-tai-today-closed-empty]')); assert.equal(q(none.host, '[data-tai-closed-count]'), null); } finally { await none.unmount(); }
  });

  /* i ─ every action Today had before this gate is still reachable ─────────────────────────────────────────────────── */
  await provesAsync({ ...C, id: 'v6886.s3t.i_every_action_today_had_before_is_reachable', sourceRef: 'TaiToday (all)' }, async () => {
    const undo = registerJobRerun('s3-kind', () => undefined);
    const stopped_i = fnd(stopped);
    await prepare({ bigApp: true, findings: [fnd(addressed), stopped_i], loops: [mk({ id: 'noticed:a', what: 'Call the bank' }), mk({ id: 'minutes:1', what: 'Send Sam the figures', owner: 'tai', from: 'minutes' }), closedLoop('job:z1', 'Old thing', 'done', Math.round((NOW - startOfDay(NOW)) / 2))   /* s9 C4: closed today, so the closed list is there */] });
    const queue = createJobQueue({ persist: () => undefined });
    queue.adopt([job({ id: 'rr', title: 'Look up bus times', kind: 's3-kind', state: 'waiting-on-you', startedAt: null }), job({ id: 'dn', title: 'Find the tide table', state: 'done', result: 'r', endedAt: NOW - MIN })]);
    queue.submit<string>({ kind: 's3-kind', title: 'Running one', origin: 'conversation', heavy: false }, () => new Promise<string>(() => undefined));
    queue.mirror({ id: 'hubrun', kind: 'hub', title: 'Hub job: Countdown page', state: 'running', progress: 'x', createdAt: NOW - HOUR, hub: { jobId: 'hr1' } });
    const brief: MorningBrief = { headline: 'h', full: 'f', composedBy: 'template', notes: [], facts: '', sections: [{ id: 'calendar', title: 'Today', status: 'read', lines: ['x'] }] };
    const m = await mount({ buildBrief: async () => brief, readAloud: async () => 'spoken' }, queue);
    try {
      const h = m.host;
      const have = (label: string, sel: string, n = 1) => assert.ok(qa(h, sel).length >= n, `reachable: ${label} (${sel})`);
      have('loop Done (Yours)', '[data-kind="yours"] [data-tai-loop-done]'); have('loop Done (TIA’s own)', '[data-tai-today-working] [data-tai-loop-done]');
      have('suggestion accept', '[data-kind="suggestion"] [data-tai-suggestion-accept]'); have('suggestion Not now', '[data-kind="suggestion"] [data-tai-suggestion-later]');
      have('proposal open in Work Queue', '[data-tai-proposal-action="open-in-work-queue"]'); have('proposal make a draft job', '[data-tai-proposal-action="make-draft-job"]'); have('proposal dismiss', '[data-tai-proposal-action="dismiss"]', 2);
      have('proposal evidence links', '[data-tai-need] a[data-tai-evidence], [data-tai-need] button[data-tai-evidence]', 3);
      have('job Cancel', '[data-tai-job-cancel]'); have('job Run it again', '[data-tai-job-rerun]'); have('job Dismiss', '[data-tai-job-dismiss]'); have('job Got it', '[data-tai-job-seen]');
      have('Open in the Hub', '[data-tai-job-open-hub]'); have('Stop the Hub job', '[data-tai-job-stop-hub]');
      have('Why (every needs row)', '[data-tai-need-why]', 4); have('Why (her loop)', '[data-tai-loop-why]');
      have('Make today’s brief', '[data-tai-today-make]'); have('the closed list', '[data-tai-today-closed-all]');
      have('Remind me', '[data-tai-need-remind]');
      // File as a ticket is under More on the stopped-job proposal.
      await click(pillOf(q(need(h, `[data-tai-proposal="${stopped_i.id}"]`)!, '[data-tai-need-more]')));
      assert.ok(q(document, '.ui-detail-popover [data-tai-proposal-action="file-as-ticket"]'), 'reachable: File as a ticket (More)');
      await closePops();
      await click(q(h, '[data-tai-today-make]')); have('the brief after making it', '[data-tai-today-brief-body]'); have('Read it to me', '[data-tai-today-read]');
    } finally { await m.unmount(); undo(); queue.stopAll(); }
  });
} finally { stop(); setAnalystBackingForTests(null); setDispatchInputsForTests(null); }

finishEvidenceSuite('v6.8.8.6 session 3 Gate T — Today rebuilt from the locked mock-up');
