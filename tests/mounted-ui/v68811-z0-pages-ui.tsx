// v6.8.8.11 Gate Z.0 mounted (Ty 12-22): what her pages do with the whole canvas. Check-up's Scoreboard shows the run card whatever
// could be read, the same element throughout; on a wide Activity page the conversation he opens is read in its own column (the newest
// stands there from the start, Close puts it away until he opens another, a deleted one does not stay on screen), and on a narrow one Open opens the sheet as before; Today's
// "Who answered today" stands in the side column. Scripted launcher, made-up conversations, a fake ResizeObserver and page width. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TiaCheckup } from '../../src/pages/TiaCheckup';
import { TaiToday } from '../../src/components/TaiToday';
import { TaiTranscriptHistory, TRANSCRIPT_BESIDE_PX } from '../../src/components/TaiTranscriptHistory';
import { TaiWorkspaceFrame } from '../../src/components/TaiWorkspaceFrame';
import { BannerSlot } from '../../src/components/TipsSlot';
import { checkRunner } from '../../src/utils/tai/insights/checkRunStore';
import { setInsightsTransportForTests } from '../../src/utils/tai/insights/client';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { setPccAccountTransportForTests } from '../../src/utils/tai/brains/pccAccount';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { resetBackgroundForTests } from '../../src/utils/tai/jobs/background';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { saveTaiTranscript, taiHistoryIndex, setTaiHistoryPreferences, deleteTaiTranscripts } from '../../src/utils/tai/transcriptStore';
import { LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const tick = async (ms = 3) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
/** Waits for a condition, not for a length of time. */
const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 600; i++) { if (ok()) return; await tick(); } assert.fail(`never happened: ${what}`); };
const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const qa = (s: string) => [...document.querySelectorAll(s)] as HTMLElement[];
const has = (s: string) => !!q(s);
const press = async (el: Element | null | undefined, what = 'the control') => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await tick(); };

/* ── Check-up, over a scripted launcher whose summary read is answered when the test says ── */
const NOW = Date.UTC(2026, 10, 13, 12), DAY = 86_400_000, profile = LOCAL_MODEL_PROFILES[0]!;
const skillRun = { runId: 'old', at: NOW - 45 * DAY, size: 'quick', engine: 'apple-evaluations', judge: null, samples: 10, passed: 6, graded: {}, osBuild: '27A100', failures: [] };
const speed = (turns: number) => ({ turns, lastUsed: turns ? NOW : null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] });
const base = { generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, byIntent: {}, retentionDays: 90, routing: { apple: 0, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 }, hardware: [] };
const EMPTY = { ...base, turns: 0, models: { apple: speed(0), qwen: speed(0) }, lastCheckup: null, skills: [] };
const FULL = { ...base, turns: 4, models: { apple: speed(4), qwen: speed(0) }, lastCheckup: { runId: 'old', at: NOW - 45 * DAY, size: 'quick', osBuild: '27A100', graded: {}, skills: 1 }, skills: [{ skillId: 'routing-accuracy', subject: 'router-apple', runs: [skillRun] }] };
const LIST = { subjects: { apple: 'Apple' }, estimates: { quick: 60_000, full: 600_000 }, localModels: [{ key: profile.key, label: profile.label }],
  skills: [{ id: 'routing-accuracy', name: "Understands what you're asking", subjects: ['apple', 'qwen'], judged: false, samples: 4, quickMs: 1000, fullMs: 2000 }] };
const reads: Array<(r: Response) => void> = [];
const insights = (async (input: string) => {
  const path = new URL(String(input), 'http://x').pathname.replace('/launcher', '');
  if (path === '/tai/insights/summary') return new Promise<Response>(res => { reads.push(res); });
  if (path === '/tai/insights/health') return Response.json({ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 1, freeMemBytes: 1, otherBytes: 0, processes: {} });
  if (path === '/tai/evals/status') return Response.json({ engine: 'fixture', ready: true, firstRun: false, running: null, last: null, failed: null });
  if (path === '/tai/evals/list') return Response.json(LIST);
  return Response.json({ error: 'not in this fixture' }, { status: 404 });
}) as typeof fetch;
setInsightsTransportForTests(insights);
setTelemetryTransportForTests((async (input: string) => (String(input).includes('/turns') ? Response.json({ turns: [] }) : Response.json({ error: 'no' }, { status: 404 }))) as typeof fetch);
setPccAccountTransportForTests((async () => Response.json({ allowed: true, why: null, line: 'Plenty left.', routes: {} })) as typeof fetch);
setSleepTransportForTests((async () => Response.json({ error: 'no' }, { status: 404 })) as typeof fetch);
globalThis.fetch = insights;

await provesAsync({ ...C, id: 'v68811.z0.pages.the_run_card_is_there_in_every_state_of_the_scoreboard_and_is_the_same_element', sourceRef: 'InsightsScoreboard.tsx top(); TaiModelsLens.tsx' }, async () => {
  localStorage.clear(); checkRunner.reset(); resetBackgroundForTests(); reads.length = 0;
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const show = async (active: boolean) => { await act(async () => { root.render(<><BannerSlot /><TiaCheckup active={active} /></>); }); await tick(); };
  const readAgain = async (n: number) => { await show(false); await show(true); await until(() => reads.length === n, `read ${n}`); };
  const card = () => q('[data-ins-check-run]')!;
  const picked = () => q('[data-ins-check="full"]')!.getAttribute('aria-pressed') === 'true' && q('[data-ins-check-brain="apple"]')!.getAttribute('aria-pressed') === 'true';
  try {
    await show(true); await until(() => reads.length === 1 && has('[data-ins-check-run]'), 'the card while the summary is read');
    assert.ok(host.textContent!.includes('Reading how TIA is doing'), 'loading');
    const first = card();
    const same = (what: string) => { assert.ok(card() === first, `${what}: the same element`); assert.ok(picked(), `${what}: his picks stand`); assert.equal(qa('[data-ins-check-run]').length, 1); };
    await press(q('[data-ins-check="full"]')); await until(() => has('[data-ins-check-brain="apple"]'), 'the brains'); await press(q('[data-ins-check-brain="apple"]'));
    same('loading');
    await act(async () => { reads[0]!(Response.json({ error: 'the summary broke' }, { status: 500 })); }); await until(() => host.textContent!.includes('the summary broke'), 'the failed read is said');
    assert.equal(has('[data-ins-scoreboard]'), false); same('error');
    await readAgain(2); await act(async () => { reads[1]!(Response.json(EMPTY)); }); await until(() => has('[data-ins-empty]'), 'empty'); same('empty');
    await readAgain(3); await act(async () => { reads[2]!(Response.json(FULL)); }); await until(() => has('[data-ins-scoreboard] [data-ins-headline]'), 'full'); same('full');
    assert.ok(card().parentElement!.querySelector('[data-sk-results]'), 'the latest results stand beside the card');
    await readAgain(4); await act(async () => { reads[3]!(Response.json({ error: 'broke again' }, { status: 500 })); }); await until(() => host.textContent!.includes('broke again'), 'fails again'); same('error after the full page');
  } finally { await act(async () => root.unmount()); host.remove(); checkRunner.reset(); }
});

/* ── Activity › Conversations on a wide and a narrow page: the page's width is what a fake layout says ── */
let pageWidth = 0;
const observers = new Set<() => void>();
Object.assign(globalThis, { ResizeObserver: class { private f: () => void; constructor(cb: () => void) { this.f = cb; } observe() { observers.add(this.f); } unobserve() {} disconnect() { observers.delete(this.f); } } });
const proto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperty(proto, 'clientWidth', { configurable: true, get(this: HTMLElement) { return this.classList?.contains('tai-workspace') ? pageWidth : 0; } });
const resize = async (w: number) => { pageWidth = w; await act(async () => { for (const f of [...observers]) f(); }); await tick(); };

const AT = Date.UTC(2026, 10, 12, 15), WORDS = ['newest marmot question', 'middle heron question', 'oldest otter question'];
const session = (id: string, words: string, at: number) => ({ ...newTaiSession({ sessionId: id, mode: 'qwen-apple', at }), turns: [
  { id: `${id}-u`, role: 'user', source: 'typed', text: words, status: 'final', startedAt: at, updatedAt: at, revisions: [] },
  { id: `${id}-a`, role: 'assistant', responseId: `${id}-r`, source: 'qwen-local', generatedText: `Answer to the ${words}.`, route: { answeredBy: 'apple' }, startedAt: at, updatedAt: at }] }) as never;
/** A conversation that was deleted is never kept again, so each mount has ids of its own. */
const keep = async (pre: string) => {
  const i = await taiHistoryIndex(); if (i.entries.length) await deleteTaiTranscripts(i.entries.map(e => e.id));
  await setTaiHistoryPreferences({ enabled: true, maxSessions: 50, maxAgeDays: 0 });
  for (let n = 0; n < 3; n++) await saveTaiTranscript(session(`${pre}-${n}`, WORDS[n]!, AT - n * 1000), AT - n * 1000);
};
const reader = () => q('[data-tai-history-reader]');
const sheet = () => q('.tai-transcript-sheet');
const reading = () => reader()?.getAttribute('data-tai-history-reader') ?? null;
const openRow = (id: string) => press(q(`[data-tai-history-row="${id}"] [data-tai-history-open]`), `Open ${id}`);
const activity = async (pre: string, width: number, body: () => Promise<void>) => {
  pageWidth = width; await keep(pre);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiWorkspaceFrame area="tai-activity"><TaiTranscriptHistory session={newTaiSession({ sessionId: 'live-now', mode: 'text', at: AT })} flush={async () => {}} /></TaiWorkspaceFrame>));
    await until(() => qa('[data-tai-history-row]').length === 3, 'the kept conversations');
    await body();
  } finally { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-popover, .tai-transcript-sheet').forEach(p => p.remove()); }
};

await provesAsync({ ...C, id: 'v68811.z0.pages.on_a_wide_activity_page_the_newest_conversation_is_read_beside_and_open_close_current_move_the_column', sourceRef: 'TaiTranscriptHistory.tsx usePageAtLeast, TaiTranscriptReview' }, async () => {
  await activity('z0', TRANSCRIPT_BESIDE_PX, async () => {
    await until(() => reading() === 'z0-0', 'the newest is there from the start');
    assert.ok(reader()!.textContent!.includes(`Answer to the ${WORDS[0]}.`)); assert.equal(!!sheet(), false, 'no sheet over the page');
    assert.equal(q('[data-tai-history-row="z0-0"]')!.getAttribute('aria-current'), 'true');
    for (const id of ['z0-0', 'z0-1', 'z0-2']) assert.deepEqual(qa(`[data-tai-history-row="${id}"] .tai-history-actions button`).map(b => b.textContent), ['Open', 'Export', 'Delete'], `${id}: its row keeps its three`);
    await openRow('z0-1'); await until(() => reading() === 'z0-1', 'Open swaps it');
    assert.ok(reader()!.textContent!.includes(`Answer to the ${WORDS[1]}.`)); assert.equal(reader()!.textContent!.includes(WORDS[0]!), false);
    assert.equal(q('[data-tai-history-row="z0-1"]')!.getAttribute('aria-current'), 'true'); assert.equal(q('[data-tai-history-row="z0-0"]')!.hasAttribute('aria-current'), false);
    await press(q('[data-tai-history-reader] [aria-label="Close the conversation"]'), 'Close');
    assert.equal(!!reader(), false, 'the column is put away');
    // it stays away: the list changes (another is kept) and the page is measured again
    await act(async () => { await saveTaiTranscript(session('z0-9', 'a later badger question', AT + 1000), AT + 1000); });
    await until(() => has('[data-tai-history-row="z0-9"]'), 'the list read again'); await resize(TRANSCRIPT_BESIDE_PX + 200); await tick(20);
    assert.equal(!!reader(), false, 'until he opens one'); assert.equal(qa('[data-tai-history-row][aria-current]').length, 0);
    await openRow('z0-2'); await until(() => reading() === 'z0-2', 'Open brings it back');
    await press(q('[data-tai-history-current]'), 'Current'); await until(() => reading() === 'current', 'the live one');
    assert.match(reader()!.textContent!, /Current conversation/); assert.equal(reader()!.querySelector('[data-tai-export-session]')!.getAttribute('data-tai-export-session'), 'live-now');
    assert.equal(!!sheet(), false);
    // Current from a closed column brings it back too
    await press(q('[data-tai-history-reader] [aria-label="Close the conversation"]'), 'Close');
    await press(q('[data-tai-history-current]'), 'Current'); await until(() => reading() === 'current', 'the live one again');
  });
});

await provesAsync({ ...C, id: 'v68811.z0.pages.on_a_narrow_activity_page_open_opens_the_sheet_as_before', sourceRef: 'TaiTranscriptHistory.tsx !beside → TaiTranscriptSheet' }, async () => {
  await activity('n0', TRANSCRIPT_BESIDE_PX - 1, async () => {
    await tick(20);
    assert.equal(!!reader(), false, 'no column'); assert.equal(!!sheet(), false, 'and nothing opens by itself');
    await openRow('n0-1'); await until(() => !!sheet(), 'the sheet');
    assert.ok(sheet()!.textContent!.includes(`Answer to the ${WORDS[1]}.`)); assert.equal(!!reader(), false);
    // the page grows: the same conversation goes into the column, and the sheet goes
    await resize(TRANSCRIPT_BESIDE_PX); await until(() => reading() === 'n0-1' && !sheet(), 'beside once there is room');
  });
});

await provesAsync({ ...C, id: 'v68811.z0.pages.a_deleted_conversation_leaves_the_reader_and_deleting_another_row_leaves_it', sourceRef: 'TaiTranscriptHistory.tsx row Delete (shownId)' }, async () => {
  await activity('d0', TRANSCRIPT_BESIDE_PX, async () => {
    const remove = async (id: string) => {
      await press(q(`[data-tai-history-row="${id}"] [data-tai-history-delete]`), `Delete ${id}`);
      await press(qa(`[data-tai-history-row="${id}"] .tai-history-actions button`).find(b => b.textContent === 'Delete'), 'and yes');
      await until(() => !has(`[data-tai-history-row="${id}"]`), `${id} is gone from the list`);
    };
    const answer = (n: number) => `Answer to the ${WORDS[n]}.`, onPage = (n: number) => document.body.textContent!.includes(answer(n));
    await until(() => reading() === 'd0-0', 'the newest is read');
    await remove('d0-2'); await tick(20);
    assert.equal(reading(), 'd0-0', 'deleting another leaves the open one'); assert.ok(reader()!.textContent!.includes(answer(0)));
    await remove('d0-0'); await until(() => reading() === 'd0-1', 'the newest one left is read');
    assert.equal(onPage(0), false, 'what he deleted is not on screen'); assert.ok(reader()!.textContent!.includes(answer(1)));
    await remove('d0-1'); await until(() => !reader(), 'no column when none is left'); await tick(20);
    assert.equal(!!reader(), false); assert.equal(onPage(1), false); assert.equal(!!sheet(), false);
  });
});

/* ── Today ── */
await provesAsync({ ...C, id: 'v68811.z0.pages.who_answered_today_stands_in_the_side_column', sourceRef: 'TaiToday.tsx PageColumns side' }, async () => {
  globalThis.fetch = (async () => new Response('{}', { status: 404 })) as typeof fetch;
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiToday queue={createJobQueue({ persist: () => undefined })} now={() => NOW} readTurns={async () => ({ turns: [] })} />));
    await until(() => has('[data-tai-today-brains]'), 'the pane');
    const pane = q('[data-tai-today-brains]')!;
    assert.equal(pane.parentElement!.className, 'ui-page-side', 'in the side column');
    assert.equal(!!pane.closest('.ui-page-main'), false);
    assert.equal(!!q('.ui-page-side [data-tai-today-day]'), true, 'with his day');
    assert.equal(qa('[data-tai-today-brains]').length, 1, 'once');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

finishEvidenceSuite('v6.8.8.11 Gate Z.0 mounted: Check-up, Activity and Today on the whole canvas');
