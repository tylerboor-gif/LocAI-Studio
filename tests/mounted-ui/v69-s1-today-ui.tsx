// v6.9 session 1, Gates B and C — Today on the Mac: what waits for a decision is in it, first, and counted once. The real TaiToday on a fake
// launcher (loops, one mail-free Mac reading that makes one suggestion, two errands), the real beat, the real needs list (needsTy.ts) and
// findings store; the Hub's row actions are a recorder. Made-up data, a fixed clock; nothing depends on today's date. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { setStandingTransportForTests, type Errand, type MacReading, type OpenLoop, type StandingState } from '../../src/utils/tai/standing/client';
import { startStanding, checkNow } from '../../src/utils/tai/standing/live';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { setAnalystBackingForTests, loadAnalyst, writeFinding } from '../../src/utils/tai/analyst/store';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import { clearNeed, emitNeed, resetNeedsForTests, syncNeeds, type NeedInput, type NeedTarget } from '../../src/utils/needsTy';
import { setHubRowActions } from '../../src/utils/tai/controls/seam';
import type { HomeStatus } from '../../src/utils/tai/home/windowHold';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 60) => new Promise(r => setTimeout(r, ms));
const HOUR = 3_600_000, GB = 1024 ** 3, NOW = Date.UTC(2026, 11, 5, 15);
Date.now = () => NOW;

const loop = (id: string, what: string): OpenLoop => ({ id, what, owner: 'ty', due: null, from: 'noticed', ref: null, state: 'open', createdAt: NOW - HOUR });
const state: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [loop('l1', 'Call the bank'), loop('l2', 'Return the drill')] };
const errand = (id: string, goal: string, st: Errand['state']): Errand => ({ id, goal, state: st, kind: 'trip', place: 'Oslo', fields: {}, missing: [], evidence: [], tried: [], revisions: [], createdAt: NOW - HOUR, updatedAt: NOW, rev: 0, sessionId: 's1' });
const errands = [errand('errand-ask00001', 'Sort out Oslo parking', 'asking'), errand('errand-find0001', 'Find the Oslo trip', 'finding')];
const mac: MacReading = { at: NOW, ms: 5, seeApps: true, memoryPressure: 'warning', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 32 * GB, availableMemBytes: 2 * GB, swapUsedBytes: 0, swapTotalBytes: 0, freeDiskBytes: 100 * GB,
  power: { source: 'ac', batteryPercent: null, charging: null }, appsCounted: 1, topByMemory: [{ name: 'Photoshopper', bytes: 4 * GB, percent: 12, processes: 1, ours: false, protected: false }], topByCpu: [] };
setStandingTransportForTests((async (url: string) => {
  const path = String(url).replace('/launcher/tai/standing/', '').split('?')[0];
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (path === 'state') return ok(state);
  if (path === 'errands') return ok({ errands });
  if (path === 'mac') return ok(mac);
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important' });
  if (path === 'idle') return ok({ ok: false, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
  return ok({}, 404);
}) as typeof fetch);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
let mem: string | null = null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } });
await loadAnalyst();
const idea: Finding = { id: 'idea:1', subject: 'cleanup', kind: 'issue-addressed', code: 'addressed', title: 'Issue #13 may already be done', summary: 'A commit looks like it does it.', createdAt: NOW - HOUR, state: 'open', evidence: [{ kind: 'issue', ref: '13' }], actions: ['dismiss'] };
await writeFinding(idea);

const hubNeed = (job: string, why: string, kind: NeedInput['kind'], line: string): NeedInput => ({ id: `hub:${job}:${why}`, kind, urgency: kind === 'hub-finished' ? 'soon' : 'now', line, target: { space: 'hub', view: 'hub', id: job } });
/** Three jobs that wait or stopped (one for two reasons), one that only finished, an automation's held action and a card with no page of its own. */
const fill = () => {
  resetNeedsForTests();
  syncNeeds('hub:', [hubNeed('j1', 'question', 'hub-decision', '“Countdown page” has a question for you.'), hubNeed('j1', 'result', 'hub-finished', '“Countdown page” has a result ready.'),
    hubNeed('j2', 'stopped', 'hub-decision', '“Tide table” stopped.'), hubNeed('j3', 'result', 'hub-finished', '“Trip plan” has a result ready.'), hubNeed('j4', 'finished', 'hub-finished', '“Bus times” is finished.')]);
  emitNeed({ id: 'trigger:t1', kind: 'trigger', urgency: 'soon', line: 'Morning note: send it waits for your approval.', target: { space: 'hub', view: 'tai-activity', id: 't1' } });
  emitNeed({ id: 'approval:a1', kind: 'approval', urgency: 'now', line: 'TIA waits for your yes to add an event.', target: { space: 'hub', view: 'tai-companion', id: 'a1' } });
};

/* ── the Hub's row actions, recorded ── */
const opened: string[] = [], cleared: string[] = []; let refuse = false;
setHubRowActions({
  open: id => { opened.push(id); }, stop: () => ({ ok: true, text: '' }),
  archives: id => id !== 'j2',
  clear: id => { if (refuse) return { ok: false, text: 'The Hub could not do that just now.' }; cleared.push(id); syncNeeds('hub:', []); emitNeed(hubNeed('j3', 'result', 'hub-finished', '“Trip plan” has a result ready.')); return { ok: true, text: `Job ${id} is off this list.` }; },
});

const went: NeedTarget[] = [];
const mount = async (props: Partial<Parameters<typeof TaiToday>[0]> = {}) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiToday queue={createJobQueue({ persist: () => undefined })} openNeed={t => { went.push(t); }} readHome={async () => null} readAway={async () => []} {...props} />); await settle(120); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };
const stat = (h: Element) => ({ value: text(q(h, '[data-tai-today-needs] .ui-stat-value')), hint: text(q(h, '[data-tai-today-needs] .ui-stat-hint')) });
const list = (h: Element) => q(h, '[data-tai-today-needs-list]')!;
const rows = (h: Element) => qa(list(h), 'ul.ui-list > li');
const chips = (h: Element) => Object.fromEntries(qa(list(h), '[data-chip]').map(c => [c.getAttribute('data-chip'), Number(text(q(c, '.ui-chip-count')))]));
const rowOf = (h: Element, title: string) => rows(h).find(r => text(r).includes(title))!;

const stop = startStanding({ say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined }, { startDelayMs: 600_000 });
try {
  fill();
  await act(async () => { await checkNow(); await settle(100); });

  await provesAsync({ ...C, id: 'v69.s1.today_ui.the_number_its_parts_and_the_chips_agree_and_add_up', sourceRef: 'TaiToday ← standing/today.ts todayTruth, todayTruth.ts countsLine' }, async () => {
    const m = await mount();
    try {
      // decisions: j1 (once), j2, j3, the automation, the card, the errand = 6; 2 of his loops; 1 suggestion; 1 idea
      const c = chips(m.host);
      assert.deepEqual(c, { all: 10, decision: 6, yours: 2, suggestion: 1, idea: 1 });
      assert.equal(c.all, c.decision! + c.yours! + c.suggestion! + c.idea!);
      assert.deepEqual(stat(m.host), { value: '10', hint: '6 decisions · 2 yours · 1 suggestion · 1 idea' });
      assert.equal(rows(m.host).length, 10, 'as many rows as the number says');
      assert.ok(rows(m.host).slice(0, 6).every(r => r.hasAttribute('data-tai-decision') || r.hasAttribute('data-tai-errand')), 'what waits for a decision comes first');
      assert.equal(rows(m.host).filter(r => text(r).includes('Countdown page')).length, 1, 'a job with two reasons is one row');
      assert.ok(!text(list(m.host)).includes('Bus times'), 'a job that only finished is no decision');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v69.s1.today_ui.the_decisions_chip_shows_only_decisions_and_each_opens_where_it_is', sourceRef: 'TaiToday ChipFilter, DecisionRow openIt' }, async () => {
    const m = await mount();
    try {
      await click(q(list(m.host), '[data-chip="decision"]'));
      assert.equal(rows(m.host).length, 6);
      assert.ok(rows(m.host).every(r => r.hasAttribute('data-tai-decision') || r.hasAttribute('data-tai-errand')), 'only decisions');
      opened.length = 0; went.length = 0;
      const job = rowOf(m.host, 'Countdown page'); assert.equal(text(q(job, '[data-tai-decision-open]')), 'Open in Hub');
      await click(q(job, '[data-tai-decision-open]'));
      assert.deepEqual(opened, ['j1']); assert.equal(went.length, 0);
      const held = rowOf(m.host, 'Morning note'); assert.equal(text(q(held, '[data-tai-decision-open]')), 'Open'); assert.equal(q(held, '[data-tai-decision-clear]'), null);
      await click(q(held, '[data-tai-decision-open]'));
      const card = rowOf(m.host, 'add an event'); assert.equal(text(q(card, '[data-tai-decision-open]')), 'Answer it');
      await click(q(card, '[data-tai-decision-open]'));
      assert.deepEqual(went.map(t => t.id), ['t1', 'a1']);
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v69.s1.today_ui.one_press_archives_a_job_or_dismisses_it_and_a_refusal_is_said_on_the_row', sourceRef: 'TaiToday DecisionRow clearIt ← controls/seam HubRowActions.clear' }, async () => {
    fill(); cleared.length = 0;
    const m = await mount();
    try {
      assert.equal(text(q(rowOf(m.host, 'Countdown page'), '[data-tai-decision-clear]')), 'Archive');
      assert.equal(text(q(rowOf(m.host, 'Tide table'), '[data-tai-decision-clear]')), 'Dismiss', 'one that cannot be archived');
      refuse = true;
      await click(q(rowOf(m.host, 'Tide table'), '[data-tai-decision-clear]'));
      assert.equal(text(q(rowOf(m.host, 'Tide table'), '[data-tai-need-note]')), 'The Hub could not do that just now.');
      assert.equal(stat(m.host).value, '10', 'nothing left the list');
      refuse = false;
      await click(q(rowOf(m.host, 'Tide table'), '[data-tai-decision-clear]'));
      assert.deepEqual(cleared, ['j2']);
      // the recorder leaves only j3 of the Hub's, as the Hub's own list would after a clear
      assert.ok(!text(list(m.host)).includes('Tide table'));
      assert.equal(text(q(m.host, '[data-tai-proposals-status]')), 'Job j2 is off this list.');
      assert.equal(chips(m.host).decision, 4, 'the count follows');
    } finally { await m.unmount(); }
    fill();
    const one = await mount();
    try {
      await click(q(rowOf(one.host, 'Countdown page'), '[data-tai-decision-clear]'));
      assert.equal(cleared.at(-1), 'j1', 'Archive asks for that job');
    } finally { await one.unmount(); }
  });

  await provesAsync({ ...C, id: 'v69.s1.today_ui.a_waiting_errand_is_listed_once', sourceRef: 'TaiToday errandOf, waitingErrands' }, async () => {
    fill();
    const m = await mount();
    try {
      assert.equal(qa(m.host, '[data-tai-errand="errand-ask00001"]').length, 1);
      assert.ok(q(list(m.host), '[data-tai-errand="errand-ask00001"]'), 'in Needs you, whole');
      assert.ok(q(m.host, '[data-tai-today-working] [data-tai-errand="errand-find0001"]'), 'the one she is finding stays under her work');
      assert.equal(q(list(m.host), '[data-tai-errand="errand-find0001"]'), null);
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v69.s1.today_ui.the_subtitle_follows_tia_homes_switch', sourceRef: 'TaiToday head ← todayTruth.ts watchLine(readHome)' }, async () => {
    const cases: Array<[HomeStatus | null, string]> = [
      [{ mode: 'auto', startsHere: true } as HomeStatus, 'TIA keeps an eye on things even while LocAI is closed.'],
      [{ mode: 'off', startsHere: true } as HomeStatus, 'TIA keeps an eye on things only while LocAI is open.'],
      [null, 'TIA keeps an eye on things while LocAI is open.'],
    ];
    for (const [home, says] of cases) {
      const m = await mount({ readHome: async () => home });
      try { assert.equal(text(q(m.host, '[data-tai-today-watch]')), says); } finally { await m.unmount(); }
    }
  });

  await provesAsync({ ...C, id: 'v69.s1.today_ui.while_you_were_away_adds_nothing_to_the_number_and_there_are_no_native_controls', sourceRef: 'TaiToday data-tai-today-away' }, async () => {
    fill();
    const m = await mount({ readAway: async () => [{}, {}] });
    try {
      const away = q(m.host, '[data-tai-today-away]')!;
      assert.equal(away.getAttribute('data-tai-today-away'), '2');
      assert.match(text(away), /While you were away.*2 changes she made.*Bus times/);
      assert.equal(stat(m.host).value, '10', 'none of it is in the number'); assert.equal(chips(m.host).all, 10);
      went.length = 0; opened.length = 0;
      await click(qa(away, 'button').find(b => text(b) === 'Look at them')!);
      assert.deepEqual(went.map(t => t.id), ['changes']);
      await click(q(away, '[data-tai-away-job="j4"] button'));
      assert.deepEqual(opened, ['j4']);
      assert.equal(qa(m.host, 'select, input[type="checkbox"], input[type="radio"]').length, 0);
    } finally { await m.unmount(); }
    clearNeed('hub:j4:finished');
    const none = await mount();
    try { assert.equal(q(none.host, '[data-tai-today-away]'), null, 'nothing happened, no card'); } finally { await none.unmount(); }
  });
} finally { stop(); setStandingTransportForTests(null); setAnalystBackingForTests(null); setHubRowActions(null); resetNeedsForTests(); }

finishEvidenceSuite('v6.9 session 1: Today holds what waits for a decision');
