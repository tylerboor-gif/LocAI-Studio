// v6.8.7.4 Gate 6 (D6) — Today, mounted on the real beat (startStanding), the real board state (a fake launcher) and the
// real jobs queue. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { setStandingTransportForTests, type BoardNote, type MacReading, type OpenLoop, type StandingState } from '../../src/utils/tai/standing/client';
import { startStanding, lastBeat } from '../../src/utils/tai/standing/live';
import { taiJobs } from '../../src/utils/tai/jobs/client';
import type { Job } from '../../src/utils/tai/jobs/queue';
import type { MorningBrief } from '../../src/utils/tai/triggers/brief';
import { mergeLoops } from '../../scripts/tai-standing/state.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6874.g6_today', evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const GB = 1024 ** 3, DAY = 86_400_000, now = Date.now();

const loop = (o: Partial<OpenLoop> & { id: string; what: string }): OpenLoop => ({ owner: 'ty', due: null, from: 'noticed', ref: null, state: 'open', createdAt: now - 1000, ...o });
let state: StandingState = {
  heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {},
  loops: [loop({ id: 'minutes:1', what: 'Send Sam the figures', owner: 'tai', from: 'minutes' }), loop({ id: 'noticed:old', what: 'Call the dentist', createdAt: now - 4 * DAY })],
  board: [
    { id: 'n1', at: now - 5000, kind: 'mail', text: '3 new emails since 8:00 am.' } as BoardNote,
    { id: 'n2', at: now - 4000, kind: 'notice', text: 'Stand-up starts in 8 minutes.', why: 'due in 8 minutes' } as BoardNote,
  ],
};
const mac = (): MacReading => ({ at: now, ms: 5, seeApps: true, memoryPressure: 'warning', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 32 * GB, availableMemBytes: 2 * GB, swapUsedBytes: 0, swapTotalBytes: 0, freeDiskBytes: 100 * GB,
  power: { source: 'ac', batteryPercent: null, charging: null }, appsCounted: 1, topByMemory: [{ name: 'Photoshopper', bytes: 4 * GB, percent: 12, processes: 1, ours: false, protected: false }], topByCpu: [] });
const patches: Array<Record<string, unknown>> = [];
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/standing/', '');
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (path === 'state') { if (init?.method === 'POST') {
      // v6.8.8.6 session 2 (A3): the launcher merges loops by id (never a swap) and drops only closed ones; the fake uses the real merge.
      const { loops: inc, dropLoops, ...rest } = JSON.parse(String(init.body)); patches.push({ ...rest, ...(inc ? { loops: inc } : {}), ...(dropLoops ? { dropLoops } : {}) });
      state = { ...state, ...rest, loops: inc || dropLoops ? mergeLoops(state.loops, inc ?? [], dropLoops) as OpenLoop[] : state.loops };
    } return ok(state); }
  if (path === 'mac') return ok(mac());
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important' });
  if (path === 'idle') return ok({ ok: false, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
  return ok({}, 404);
}) as typeof fetch);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;

const waiting: Job = { id: 'job-old-1234', kind: 'no-such-kind', title: 'Looking up tides', state: 'waiting-on-you', progress: 'LocAI restarted before this finished. Run it again?', result: null, origin: 'conversation', heavy: true, createdAt: now - 1000, startedAt: null, endedAt: null, sessionId: null, turnId: null, activityIds: [], error: null, delivered: null, seen: false, offeredAgain: true, restricted: false };
taiJobs.adopt([waiting]);
const stop = startStanding({ say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined }, { startDelayMs: 0 });
await settle(150);   // the start-up beat

// v6.8.8.6 session 2 (A8): "Since last time" reads the launcher's todaySeenAt when Today opens (then it becomes now), so each mount starts from a stated one.
const mount = async (props: Parameters<typeof TaiToday>[0] = {}, seenAt: number | null = now - 2 * DAY) => {
  state = { ...state, todaySeenAt: seenAt };
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiToday {...props} />); await settle(60); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const text = (el: Element | null) => el?.textContent ?? '';

try {
  await provesAsync({ ...C, id: 'v6874.g6.today_watch_line_and_last_check', sourceRef: 'TaiToday ← live.lastBeat (startStanding)' }, async () => {
    assert.ok(lastBeat(), 'the start-up beat ran');
    const m = await mount();
    try {
      assert.match(text(m.host), /TIA keeps an eye on things only while LocAI is open\./);
      assert.match(text(q(m.host, '[data-tai-today-checked]')), /^Last checked \d{1,2}:\d{2}/);
      // v6.8.8.6 s3 Gate T: the jobs board is "TIA is working on"; a job a restart interrupted is one row, in Needs you (Yours), never also on the board.
      assert.ok(q(m.host, '[data-tai-today-working]'), 'TIA is working on is on Today');
      assert.match(text(q(m.host, '[data-tai-today-needs-list] [data-tai-loop="job:job-old-1234"]')), /Looking up tides/);
      assert.equal(q(m.host, '[data-tai-today-working] [data-tai-job="job-old-1234"]'), null, 'and it is not on the board as well');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6874.g6.today_loops_owner_source_and_done', sourceRef: 'TaiToday → standingStatePatch({ loops: closeLoop(...) })' }, async () => {
    const m = await mount();
    try {
      const row = (id: string) => qa(m.host, '[data-tai-loop]').find(r => r.getAttribute('data-tai-loop') === id) ?? null;
      assert.match(text(row('minutes:1')), /Send Sam the figures.*TIA is doing this/);
      assert.equal(row('minutes:1')!.closest('[data-tai-today-working]') != null, true, 'her own loop is in TIA is working on');
      await click(q(row('minutes:1')!, '[data-tai-loop-why] button.ui-detail-pill'));
      assert.match(text(document.querySelector('.ui-detail-popover')), /It came from minutes TIA took/, 'where it came from is under Why');
      await click(document.querySelector('.ui-popover-backdrop'));
      assert.match(text(row('noticed:old')), /Yours.*Call the dentist.*Noticed in what you said/);
      assert.match(text(row('job:job-old-1234')), /Yours.*Looking up tides.*A restart interrupted it/);
      patches.length = 0;
      await click(row('minutes:1')!.querySelector('[data-tai-loop-done]'));
      const sent = patches.find(p => Array.isArray(p.loops))?.loops as OpenLoop[] | undefined;
      assert.deepEqual(sent?.map(l => l.id), ['minutes:1'], 'Done sends only the closed loop (the launcher merges by id), never the whole list');
      const closed = state.loops.find(l => l.id === 'minutes:1')!;
      assert.deepEqual([closed.state, closed.outcome, closed.closedBy], ['closed', 'done', 'ty']);
      // v6.8.8.6 session 2 (A8): a closed loop no longer leaves the list; it stays this week with its outcome and no Done button.
      // v6.8.8.6 s3 Gate T: a closed loop leaves the lists and is counted, with its outcome, in Closed this week.
      assert.equal(row('minutes:1'), null);
      assert.equal(text(q(m.host, '[data-tai-closed-count="done"]')), '1 done');
      await click(q(m.host, '[data-tai-today-closed-all] button.ui-detail-pill'));
      assert.equal(text(document.querySelector('.ui-detail-popover [data-tai-closed-loop="minutes:1"] [data-tai-loop-outcome]')), 'Done');
      await click(document.querySelector('.ui-popover-backdrop'));
      assert.ok(row('noticed:old')!.querySelector('[data-tai-loop-done]'), 'the others stay open');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6874.g6.today_suggestions_accept_and_not_now', sourceRef: 'TaiToday → acceptSuggestion / dismissSuggestionKind' }, async () => {
    const m = await mount();
    try {
      const sug = () => qa(m.host, '[data-tai-suggestion]');
      // v6.8.8.6 s3 Gate T: the rerun-job offer is the interrupted job's own Yours row (one row, not two); quit-app is the one Suggestion row.
      assert.equal(sug().length, 2, 'quit-app, and rerun-job on its loop\'s row; the old loop is not offered twice (2B A2 item 7)');
      assert.deepEqual(sug().map(x => x.getAttribute('data-kind')).sort(), ['suggestion', 'yours']);
      assert.match(text(sug().find(x => x.getAttribute('data-kind') === 'suggestion')!), /Quit Photoshopper/);
      assert.equal(text(sug().find(x => x.getAttribute('data-kind') === 'yours')!.querySelector('[data-tai-suggestion-accept]')), 'Run it again');
      patches.length = 0;
      await click(sug().find(x => x.getAttribute('data-kind') === 'suggestion')!.querySelector('[data-tai-suggestion-later]'));
      assert.equal(sug().length, 1, 'Not now hides it');
      assert.ok((state.dismissals['quit-app'] ?? []).length === 1, 'and TAI remembers it');
      assert.ok(!sug().some(x => /Call the dentist/.test(text(x))), 'the old loop is not a suggestion (v6.8.8.6 2B: Done rides on its own row)');
      await click(qa(m.host, '[data-tai-loop]').find(r => r.getAttribute('data-tai-loop') === 'noticed:old')!.querySelector('[data-tai-loop-done]'));
      assert.deepEqual([state.loops.find(l => l.id === 'noticed:old')!.state, state.loops.find(l => l.id === 'noticed:old')!.outcome], ['closed', 'done'], 'Done on the row closed the loop');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6874.g6.today_since_last_time_mail_is_text_only', sourceRef: 'TaiToday since last time: board notes' }, async () => {
    const m = await mount();
    try {
      // v6.8.8.6 session 2 (A8): "Since last time" lists what changed after the time Ty last opened Today (board notes are lines of it).
      // v6.8.8.6 s3 Gate T: the notes are rows of Your day; Mail is a count and says "Counts only".
      const mail = qa(m.host, '[data-day-kind="mail"]');
      assert.equal(mail.length, 1, qa(m.host, '[data-day-kind]').map(text).join(' | ')); assert.match(text(mail[0]!), /3 new emails since 8:00 am.*Counts only/, `Mail is only its count text: ${text(mail[0]!)}`);
      assert.match(text(q(m.host, '[data-day-kind="noted"]')), /Stand-up starts in 8 minutes\./);
      assert.match(text(q(m.host, '[data-tai-today-since]')), /3 new emails/, 'and the Since readout names the count');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6874.g6.today_brief_only_when_asked_and_honest', sourceRef: 'TaiToday buildBrief prop (TaiAppHost → buildMorningBrief)' }, async () => {
    let built = 0;
    const brief: MorningBrief = { headline: 'h', full: 'f', composedBy: 'template', notes: [], facts: '', sections: [
      { id: 'calendar', title: 'Today', status: 'read', lines: ['9:00 am Stand-up'] }, { id: 'weather', title: 'Weather', status: 'off', lines: ['Weather not included: off'] },
      { id: 'follow-ups', title: 'Follow-ups', status: 'empty', lines: ['Nothing waiting on you in TAI Activity.'] }, { id: 'carried', title: 'Carried', status: 'failed', lines: ['Could not read.'] }] };
    const m = await mount({ buildBrief: async () => { built++; return brief; } });
    try {
      assert.equal(built, 0, 'nothing is built on render');
      assert.ok(!q(m.host, '[data-tai-today-brief-body]'));
      await click(q(m.host, '[data-tai-today-make]'));
      assert.equal(built, 1);
      const s = (id: string) => qa(m.host, '[data-tai-brief-section]').find(r => r.getAttribute('data-tai-brief-section') === id)!;
      assert.match(text(s('calendar')), /9:00 am Stand-up/);
      assert.match(text(s('weather')), /Off, so not included\./);
      assert.match(text(s('follow-ups')), /Nothing to show\./);
      assert.match(text(s('carried')), /Didn’t work this time\./);
    } finally { await m.unmount(); }
  });
} finally { stop(); }

finishEvidenceSuite('v6.8.7.4 Gate 6 — Today');
