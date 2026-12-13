// v6.8.8.8 s9A Track 2 E3 and F1, mounted: the teacher line on the Skills card (TeachHer), and Activity's inspector above its day rows
// (TaiActivityLedger). Real components. E3: stub history and load (no launcher, no paid call). F1: the real fixture launcher store with made-up entries
// on a fixed old day (a day line is pressed open first, so no clock of today is read). No model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TeachHer, NOTHING_TO_LEARN_LINE } from '../../src/components/insights/TeachHer';
import { TaiActivityLedger } from '../../src/components/TaiActivityLedger';
import { setActivityTransportForTests, activityAppend, activityList, activityDelete, type ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: ParentNode, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null | undefined) => { assert.ok(el, 'something to click'); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(60); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

/* ── E3: the teacher's line ── */
const teacher = (why: string | null) => ({ qualified: 0, free: 0, candidates: 0, kept: 0, why, lessonWaiting: false });
const pass = (id: string, t: ReturnType<typeof teacher> | null | undefined) => ({ passId: id, ...(t === undefined ? {} : { teacher: t }) });
const hist = (passes: unknown[]) => (async () => ({ days: 2, watchTurns: 25, passes })) as never;
const noCases = (async () => []) as never;
const lineOf = async (passes: unknown[] | 'fails') => {
  const history = passes === 'fails' ? (async () => { throw new Error('launcher down'); }) as never : hist(passes);
  const m = await mount(<TeachHer history={history} load={noCases} />);
  try { return q(m.host, '[data-sk-teacher-line]')?.textContent ?? null; } finally { await m.unmount(); }
};
await provesAsync({ ...C, id: 'v6888.s9a.e3.the_teacher_line_shows_when_the_newest_teacher_pass_ended_no_paid_turns', sourceRef: 'insights/TeachHer.tsx NOTHING_TO_LEARN_LINE, teacherFoundNone (data-sk-teacher-line)' }, async () => {
  assert.equal(await lineOf([pass('p1', teacher('no-paid-turns'))]), NOTHING_TO_LEARN_LINE);
  assert.match(NOTHING_TO_LEARN_LINE, /^Nothing to learn from yet/);
  assert.equal(await lineOf([pass('p2', null), pass('p1', teacher('no-paid-turns'))]), NOTHING_TO_LEARN_LINE, 'a pass the teacher did not run in is passed over');
});
await provesAsync({ ...C, id: 'v6888.s9a.e3.no_teacher_line_when_the_why_is_another_code_or_none_or_there_is_no_teacher_pass_or_history_fails', sourceRef: 'insights/TeachHer.tsx teacherFoundNone' }, async () => {
  assert.equal(await lineOf([pass('p1', teacher(null))]), null, 'kept: why is null');
  assert.equal(await lineOf([pass('p1', teacher('cap'))]), null, 'another code');
  assert.equal(await lineOf([pass('p2', teacher('no-paid-turns')), pass('p1', teacher(null))]), NOTHING_TO_LEARN_LINE, 'newest teacher pass first');
  assert.equal(await lineOf([pass('p2', teacher(null)), pass('p1', teacher('no-paid-turns'))]), null, 'only the newest teacher pass counts');
  assert.equal(await lineOf([pass('p1', undefined), pass('p0', null)]), null, 'no teacher pass');
  assert.equal(await lineOf([]), null, 'no pass');
  assert.equal(await lineOf('fails'), null, 'history that fails says nothing');
});

/* ── F1: Activity's inspector ── */
const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setActivityTransportForTests(localFetch);
globalThis.fetch = (async () => { throw new Error('No provider or network call'); }) as typeof fetch;
const T0 = Date.UTC(2031, 0, 6, 12, 0, 0), DAY = 86_400_000;
const entry = (title: string, createdAt: number): ActivityEntryInput & { createdAt: number } => ({ id: `act-${Math.random().toString(36).slice(2, 10)}`, capabilityId: 'minutes.notes-send', title, method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran',
  why: { turnId: 'turn-1', sessionId: 's', paraphrase: `Made up: ${title}`, requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'Made-up shortcut', module: 'shortcuts' }, approval: { policy: 'free', by: 'policy', at: createdAt, what: 'text' },
  inputs: 'text', verification: { spec: 'notes.read · text-match', channel: 'independent' }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [], createdAt } as never);
await provesAsync({ ...C, id: 'v6888.s9a.f1.a_pressed_row_opens_its_inspector_before_the_first_day_of_rows_in_document_order', sourceRef: 'TaiActivityLedger.tsx (data-tai-activity-inspector, data-tai-activity-day) ← launcher /tai/activity' }, async () => {
  const all = await activityList({ limit: 500 }); if (all.length) await activityDelete(all.map(e => e.id)); resetPendingActivityForTests();
  const first = await activityAppend(entry('Made-up action one', T0)), second = await activityAppend(entry('Made-up action two', T0 - DAY));
  const m = await mount(<TaiActivityLedger />); await settle(120);
  try {
    assert.equal(q(m.host, '[data-tai-activity-inspector]'), null, 'no inspector before a row is pressed');
    const days = qa(m.host, '[data-tai-activity-day]'); assert.ok(days.length >= 2, 'two days listed');
    for (const d of days) if (d.getAttribute('data-open') !== 'true') await click(q(d, 'button.tai-activity-dayline'));
    // press the row of the older day, so the picked row is not in the first day
    const row = q(m.host, `[data-tai-activity-entry="${second.id}"] button.tai-activity-summary`); await click(row);
    assert.equal(row!.getAttribute('aria-pressed'), 'true', 'the row is pressed');
    const inspector = q(m.host, '[data-tai-activity-inspector]'); assert.ok(inspector, 'the inspector opened');
    assert.equal(inspector!.getAttribute('data-tai-activity-inspector'), second.id);
    const firstDay = q(m.host, '[data-tai-activity-day]')!;
    assert.ok(inspector!.compareDocumentPosition(firstDay) & 4 /* FOLLOWING */, 'the inspector comes before the first day');
    assert.ok(!(firstDay.compareDocumentPosition(inspector!) & 4), 'the first day does not come before it');
    assert.equal(inspector!.closest('[data-tai-activity-day]'), null, 'it is not inside a day');
    assert.ok(first.id);
  } finally { await m.unmount(); const left = await activityList({ limit: 500 }); if (left.length) await activityDelete(left.map(e => e.id)); resetPendingActivityForTests(); }
});
server.close(); globalThis.fetch = realFetch;
finishEvidenceSuite('v6.8.8.8 s9A Track 2 E3 and F1 mounted: the teacher line, the Activity inspector above its rows');
