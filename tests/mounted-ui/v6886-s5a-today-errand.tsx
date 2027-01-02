// v6.8.8.6 session 5A, Gate F — an errand on Today. The real TaiToday and the real TaiErrands on a stubbed standing transport
// whose errand routes are the launcher's own store (scripts/tai-standing/errands.mjs on a temp dir), so a Cancel really closes
// the record there. Made-up errands only; the page's clock is fixed; nothing depends on today's date. $0, no model, no network.
//   · an errand that waits for him is in Needs you (v6.9 S1), one she is finding is first under "TIA is working on", each with a status pill, the goal, its steps
//     (done / now / ahead), the terms line, Review and Cancel it, and nothing else (she presses nothing),
//   · "TIA is doing" counts an errand she is finding as running and every other open one as waiting on him,
//   · Review lists each field with its source and whether he confirmed it, the evidence with source badges, what she tried
//     (including a source that was off) and the revisions,
//   · Cancel it closes the record at the launcher, it leaves the page, a failed Cancel says so and keeps the row,
//   · a closed errand is not listed; none open reads "Nothing right now."
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { setStandingTransportForTests, type Errand, type OpenLoop, type StandingState } from '../../src/utils/tai/standing/client';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { sayDay, sayDays } from '../../src/utils/tai/errands/days';

// v6.8.8.8 s7 Gate S (rule 19): the card says each day the one way she says a date (dateWords.ts). The page measures "this year"
// from the clock, so the expected words are made by the same function at the same moment: the outcome never turns on today.
const D11 = sayDay('2026-12-11'), D12 = sayDay('2026-12-12'), D13 = sayDay('2026-12-13');
const TRIP = sayDays('2026-12-11', '2026-12-13');

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const HOUR = 3_600_000, NOW = new Date(2026, 11, 6, 12).getTime();
Date.now = () => NOW;

let tick = NOW;   // the launcher's clock: each saved errand is a second newer than the one before
let store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-today-errands-')), now: () => tick });
let state: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [], todaySeenAt: NOW - 2 * HOUR };
let failClose = false; const closes: string[] = [];
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const [path, qs] = String(url).replace('/launcher/tai/standing/', '').split('?');
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (path === 'state') return ok(state);
  if (path === 'errands') return ok({ errands: store.list() });
  if (path === 'errand' && init?.method === 'POST') { const r = store.save(body); return ok(r, r.ok ? 200 : r.code); }
  if (path === 'errand') return ok({ errand: store.get(new URLSearchParams(qs).get('id') ?? '') });
  if (path === 'errand/close') { closes.push(body.id); if (failClose) return ok({ error: 'The launcher is busy.' }, 500); const r = store.close(body.id, body.outcome, body.by); return ok(r, r.ok ? 200 : r.code); }
  if (path === 'mac') return ok({ at: NOW, ms: 1, seeApps: true, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 1, availableMemBytes: 1, swapUsedBytes: 0, swapTotalBytes: 0, freeDiskBytes: 1, power: { source: 'ac', batteryPercent: null, charging: null }, appsCounted: 0, topByMemory: [], topByCpu: [] });
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important' });
  if (path === 'idle') return ok({ ok: false, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
  return ok({}, 404);
}) as typeof fetch);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
let mem: string | null = null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } });
await loadAnalyst();

const f = (value: string, from: 'ty' | 'calendar' | 'mail', confirmed: boolean, day?: string) => ({ value, ...(day ? { day } : {}), from, confirmed, at: NOW });
const base = (o: Partial<Errand> & Pick<Errand, 'id' | 'goal'>): Errand => ({ kind: 'trip', place: '', state: 'finding', fields: {}, missing: [], evidence: [], tried: [], revisions: [], createdAt: NOW, updatedAt: NOW, rev: 0, sessionId: 's1', ...o });
const FINDING = base({ id: 'errand-find0001', goal: 'Find my Chicago trip', place: 'Chicago', state: 'finding', fields: { destination: f('Chicago', 'ty', true) } });
const ASKING = base({ id: 'errand-ask00001', goal: 'Sort out Denver parking', place: 'Denver', state: 'asking',
  fields: { destination: f('Denver', 'ty', true), leaves: f('2026-12-11', 'calendar', false, '2026-12-11'), returns: f('2026-12-13', 'calendar', false, '2026-12-13') },
  evidence: [{ id: 'calendar:ev1', source: 'calendar', title: 'Flight to Denver', when: TRIP, detail: 'Gate 12', at: NOW }, { id: 'shelf:notes:1-4', source: 'shelf', title: 'travel/denver.md', when: 'lines 1–4', detail: 'Denver hotel booked', at: NOW }],
  tried: [{ at: NOW, what: 'Calendar, next 90 days', source: 'calendar', outcome: 'found', detail: '1 event naming Denver' }, { at: NOW, what: 'Mail', source: 'mail', outcome: 'not-approved', detail: 'Reading Mail is off.' }, { at: NOW, what: 'Files', source: 'spotlight', outcome: 'nothing', detail: '0 files' }] });
const READY = base({ id: 'errand-ready001', goal: 'Plan the Oslo trip', place: 'Oslo', state: 'ready',
  fields: { destination: f('Oslo', 'ty', true), leaves: f('2026-12-12', 'ty', true, '2026-12-12'), returns: f('2026-12-13', 'calendar', true, '2026-12-13') },
  evidence: [{ id: 'calendar:ev2', source: 'calendar', title: 'Oslo conference', when: '', detail: '', at: NOW }], tried: [{ at: NOW, what: 'Calendar', source: 'calendar', outcome: 'found', detail: '1 event' }],
  revisions: [{ at: NOW, field: 'leaves', from: D11, to: D12 }] });
const CLOSED = base({ id: 'errand-shut0001', goal: 'Old Paris trip', place: 'Paris', state: 'closed', outcome: 'cancelled', closedAt: NOW, closedBy: 'ty' });
// A fresh launcher store for each proof (a closed errand never reopens, so ids are not reused across stores).
const seed = (list: Errand[]) => { tick = NOW; store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-today-errands-')), now: () => tick }); for (const e of list) { tick += 1000; store.save({ errand: e }); } tick += 1000; };
const HER_LOOP: OpenLoop = { id: 'minutes:1', what: 'Send Sam the figures', owner: 'tai', due: null, from: 'minutes', ref: null, state: 'open', createdAt: NOW - HOUR };

const mount = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiToday queue={createJobQueue({ persist: () => undefined })} />); await settle(100); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); } };
};
const q = (h: Element | Document, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element | Document, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(80); }); };
const row = (h: Element, id: string) => q(h, `[data-tai-errand="${id}"]`)!;
const steps = (el: Element) => qa(el, '[data-tai-work-steps] li').map(li => `${li.getAttribute('data-step-state')}:${text(li)}`);

try {
  await provesAsync({ ...C, id: 'v6886.s5a.f1_waiting_errands_are_in_needs_you_and_the_rest_first_under_working_with_status_steps_terms_and_two_controls', sourceRef: 'TaiToday ← TaiErrands useOpenErrands, ErrandRow, record.errandSteps, errandStatus, termsLine' }, async () => {
    seed([CLOSED, ASKING, READY, FINDING]); state = { ...state, loops: [HER_LOOP] };
    const m = await mount();
    try {
      // v6.9 S1 (Gate B): an errand that waits for him is shown whole in Needs you; what she is still finding stays under "TIA is working on".
      const list = q(m.host, '[data-tai-today-working] [data-tai-jobs-list]')!; assert.ok(list, 'the working list is there');
      const items = qa(list, ':scope > li'), waits = qa(q(m.host, '[data-tai-today-needs-list]')!, '[data-tai-errand]');
      assert.deepEqual(items.map(li => li.getAttribute('data-tai-errand') ?? li.getAttribute('data-tai-loop')), ['errand-find0001', 'minutes:1'], 'the one she is finding first, her own loop after it');
      assert.deepEqual(waits.map(li => li.getAttribute('data-tai-errand')).sort(), ['errand-ask00001', 'errand-ready001'], 'the two that wait for him');
      assert.equal(qa(m.host, '[data-tai-errand]').length, 3, 'three open errands, none twice (the closed one is not listed)'); assert.equal(q(m.host, '[data-tai-errand="errand-shut0001"]'), null);
      assert.equal(text(q(m.host, '[data-tai-today-needs] .ui-stat-value')), '2', 'the two waiting errands are the number');
      // the finding errand
      const a = row(m.host, 'errand-find0001');
      assert.equal(text(q(a, '[data-tai-errand-state]')), 'Running'); assert.match(text(a), /Find my Chicago trip/); assert.equal(a.getAttribute('data-state'), 'finding');
      assert.deepEqual(steps(a), ['now:Finding the trip', 'ahead:Needs the dates', 'ahead:Ready to act']);
      assert.equal(text(q(a, '[data-tai-errand-terms]')), 'Chicago');
      // the one waiting on his answer
      const b = row(m.host, 'errand-ask00001');
      assert.equal(text(q(b, '[data-tai-errand-state]')), 'Waiting on you'); assert.equal(b.getAttribute('data-state'), 'asking');
      assert.deepEqual(steps(b), ['done:Found the trip', 'now:Confirm the dates', 'ahead:Ready to act']);
      assert.equal(text(q(b, '[data-tai-errand-terms]')), `Denver · ${D11} to ${D13}`, 'the dates she found, each the one way she says a date');
      // the one ready to act
      const c = row(m.host, 'errand-ready001');
      assert.equal(text(q(c, '[data-tai-errand-state]')), 'Ready to act'); assert.deepEqual(steps(c), ['done:Found the trip', 'done:Confirm the dates', 'done:Ready to act']);
      assert.equal(text(q(c, '[data-tai-errand-terms]')), `Oslo · ${D12} to ${D13} · ready to act; she presses nothing yet`);
      // two controls and nothing that acts
      for (const r of [a, b, c]) { assert.deepEqual(qa(r, 'button').map(x => text(x)), ['Review', 'Cancel it'], 'Review and Cancel it, nothing else (she presses nothing)'); assert.ok(q(r, '[data-tai-errand-review]') && q(r, '[data-tai-errand-cancel]')); }
      // the readout
      const doing = text(q(m.host, '[data-tai-today-doing]')); assert.match(doing, /2 things/, 'the errand she is finding and her one loop'); assert.match(doing, /2 running · 0 waiting on you/, 'the two that wait on his answer or are ready to act are counted under Needs you, and not here again');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5a.f1_review_lists_each_field_with_its_source_the_evidence_what_she_tried_and_what_changed', sourceRef: 'TaiErrands ErrandRow DetailPill Review' }, async () => {
    seed([ASKING, READY]);
    const m = await mount();
    try {
      const pop = () => document.querySelector('.ui-detail-popover') as HTMLElement | null;
      await click(q(q(row(m.host, 'errand-ask00001'), '[data-tai-errand-review]')!, 'button.ui-detail-pill'));
      assert.ok(pop(), 'Review opens over the page'); const detail = q(pop()!, '[data-tai-errand-detail]')!;
      const field = (k: string) => `${text(q(detail, `[data-tai-errand-field="${k}"] .ui-list-title`))} | ${text(q(detail, `[data-tai-errand-field="${k}"] .ui-list-meta`))}`;
      assert.equal(field('destination'), 'Where to: Denver | You said · you confirmed it');
      assert.equal(field('leaves'), `The day you leave: ${D11} | Calendar · not confirmed yet`, 'a day she found says where from and that he has not confirmed it');
      assert.equal(field('returns'), `The day you come back: ${D13} | Calendar · not confirmed yet`);
      const ev = qa(detail, '[data-tai-evidence-source]'); assert.deepEqual(ev.map(e => e.getAttribute('data-tai-evidence-source')), ['calendar', 'shelf'], 'each evidence row names its source');
      assert.equal(text(q(ev[0]!, '.ui-list-title')), 'Calendar Flight to Denver'); assert.equal(text(q(ev[0]!, '.ui-list-meta')), `${TRIP} · Gate 12`);
      assert.equal(text(q(ev[1]!, '.ui-list-title')), 'Shelf travel/denver.md'); assert.equal(text(q(ev[1]!, '.ui-list-meta')), 'lines 1–4 · Denver hotel booked');
      assert.equal(text(q(detail, '[data-tai-errand-tried]')), 'Looked in: Calendar, found · Mail, off, not read · Files, nothing found.', 'including the source that was off');
      assert.equal(q(detail, '[data-tai-errand-revisions]'), null, 'no revisions, none shown');
      await act(async () => { for (const b of qa(document, '.ui-popover-backdrop')) b.click(); await settle(60); });
      assert.equal(pop(), null, 'it closes');
      // the one with a revision
      await click(q(q(row(m.host, 'errand-ready001'), '[data-tai-errand-review]')!, 'button.ui-detail-pill'));
      const d2 = q(pop()!, '[data-tai-errand-detail]')!;
      const meta = (k: string) => `${text(q(d2, `[data-tai-errand-field="${k}"] .ui-list-title`))} | ${text(q(d2, `[data-tai-errand-field="${k}"] .ui-list-meta`))}`;
      assert.equal(meta('leaves'), `The day you leave: ${D12} | You said · you confirmed it`);
      assert.equal(meta('returns'), `The day you come back: ${D13} | Calendar · you confirmed it`, 'a found day he confirmed keeps its source');
      assert.equal(text(q(d2, '[data-tai-errand-revisions]')), `Changed: the day you leave from ${D11} to ${D12}.`);
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5a.f1_cancel_it_closes_the_record_at_the_launcher_and_a_failed_cancel_keeps_the_row', sourceRef: 'TaiErrands ErrandRow cancel → errandClose → errand/close; subscribeErrands → reload' }, async () => {
    seed([FINDING, ASKING]); closes.length = 0; state = { ...state, loops: [] };
    const m = await mount();
    try {
      assert.match(text(q(m.host, '[data-tai-today-doing]')), /1 thing.*1 running · 0 waiting on you/);
      failClose = true;
      await click(q(row(m.host, 'errand-find0001'), '[data-tai-errand-cancel]'));
      assert.deepEqual(closes, ['errand-find0001'], 'the close was asked for that errand'); assert.ok(row(m.host, 'errand-find0001'), 'a failed cancel keeps the row');
      assert.match(text(q(row(m.host, 'errand-find0001'), '[role="status"]')), /^It was not cancelled: The launcher is busy\.$/, 'and says so');
      assert.equal(store.get('errand-find0001')!.state, 'finding', 'the record is as it was');
      failClose = false;
      await click(q(row(m.host, 'errand-find0001'), '[data-tai-errand-cancel]'));
      assert.equal(q(m.host, '[data-tai-errand="errand-find0001"]'), null, 'the row leaves the page');
      const kept = store.get('errand-find0001')!; assert.deepEqual([kept.state, kept.outcome, kept.closedBy], ['closed', 'cancelled', 'ty'], 'at the launcher it is closed, cancelled by Ty');
      assert.ok(row(m.host, 'errand-ask00001'), 'the other errand is untouched'); assert.equal(store.get('errand-ask00001')!.state, 'asking');
      assert.match(text(q(m.host, '[data-tai-today-doing]')), /doingNothing0 running · 0 waiting on you/, 'the readout follows; the one that waits is under Needs you');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5a.f1_with_no_open_errand_today_says_nothing_right_now', sourceRef: 'TaiToday working list empty state' }, async () => {
    seed([CLOSED]); state = { ...state, loops: [] };
    const m = await mount();
    try {
      assert.equal(qa(m.host, '[data-tai-errand]').length, 0); assert.equal(text(q(m.host, '[data-tai-today-working-empty]')), 'Nothing right now.');
      assert.match(text(q(m.host, '[data-tai-today-doing]')), /Nothing.*0 running · 0 waiting on you/);
    } finally { await m.unmount(); }
  });
} finally { setStandingTransportForTests(null); setAnalystBackingForTests(null); }

finishEvidenceSuite('v6.8.8.6 session 5A Gate F: an errand on Today (row, steps, terms, Review, Cancel it, the readout)');
