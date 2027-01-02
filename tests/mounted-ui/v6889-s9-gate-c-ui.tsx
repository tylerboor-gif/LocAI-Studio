// v6.8.8.9 session 9, Gate C (Lane C) mounted: the composer and the stage, to the board "Composer, after" and the calmer-TIA list of PLAN.md.
// The real LabComposer, ErrandPill, ComposerReadiness, TaiReadinessCheck and TaiReadinessReport, TaiImageDrop, turn/deepTools.ts runDeepTool,
// TaiToday, SleepHealth and SleepHistory, TaiKeptChanges, TaiActivityLedger, hands/appHands.ts readWindow and TaiCompanion, on stand-in
// launchers. Made-up records and fixed made-up times (every "today" is given as a clock; nothing reads the date the test runs on). $0, no model,
// no network.
// Proves:
//   C1  the composer shows neither "Start an errand" nor "Check Readiness" (their placements render nothing); an errand still starts from his
//       sentence at the seam that starts it today (start_errand → startErrand, LocAI's line); the one readiness button is a Settings › System & Remote
//       card that runs the host's check, and the side rail's unchecked line points there, not at the composer.
//   C2  a file attached with "+" says "<name> goes with your next message" in the place of "Ask TIA something", with Remove; Remove clears it and
//       the placeholder comes back; the stage no longer carries that line.
//   C3  while a local model loads, the status line reads "Mic off · Loading Gemma 4 E4B" (the board's words).
//   C4  Today shows today only (the closed list is today's, Since and Your day start at the start of today when he last looked before it) and
//       "What she changed" is not on Today; it is beside the sleep pane; the sleep pane lists today's passes and folds each earlier day into one
//       line, a pass he started staying listed; wide rows: a row's actions sit beside its words (the stylesheet's rule, on the rows Today and
//       What she changed mount); the Activity card opens beside its rows (first in reading order); a window read shows the scan look.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LabComposer, COMPOSER_PLACEHOLDER, attachedWords } from '../../src/components/LabComposer';
import { useLabComposer } from '../../src/utils/testLab/useLabComposer';
import { ErrandPill } from '../../src/components/TaiErrandPill';
import { ComposerReadiness } from '../../src/components/tai/TaiConversation';
import { TaiReadinessCheck, TaiReadinessReport, READINESS_HOME } from '../../src/components/TaiReadinessCheck';
import { TaiImageDrop, type TaiDocumentAttach } from '../../src/components/tai/TaiImageDrop';
import { taiSessionPresentation } from '../../src/components/tai/sessionPresentation';
import { modelPostureWord, type WarmWalkState } from '../../src/utils/tai/warmWalk';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { attachDocument, attachedDocument, clearAttachedDocument, setDocumentTransportForTests } from '../../src/utils/tai/documents/inPlay';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
// v6.9.1 s1 (rule 19): one list for every deep brain; an errand is the `errand` tool (the operation stays start_errand).
import { spineTools } from '../../src/utils/tai/turn/tools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { ReadinessReport } from '../../src/utils/tai/taiReadiness';
import { TaiToday, startOfDay } from '../../src/components/TaiToday';
import { setStandingTransportForTests, type OpenLoop, type StandingState } from '../../src/utils/tai/standing/client';
import { mergeLoops } from '../../scripts/tai-standing/state.mjs';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { SleepHealth } from '../../src/components/SleepHealth';
import { SleepHistory, dayFoldLine, startedByHim } from '../../src/components/SleepHistory';
import { setSleepTransportForTests, type SleepPass, type SleepKept } from '../../src/utils/tai/sleep/client';
import { TaiActivityLedger } from '../../src/components/TaiActivityLedger';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { readWindow, windowScanNote } from '../../src/utils/tai/hands/appHands';
import { SCAN_VISION } from '../../src/utils/tai/senses/deskScan';
import { TaiCompanion } from '../../src/components/tai/TaiCompanion';
import type { TaiConversationProps } from '../../src/components/tai/TaiConversation';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = (async () => ok({}, 404)) as typeof fetch;
const q = (h: ParentNode, s: string) => h.querySelector(s) as HTMLElement | null;
const qa = (h: ParentNode, s: string) => [...h.querySelectorAll(s)] as HTMLElement[];
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const mount = async (node: React.ReactNode, ms = 100) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(ms);
  return { host, root, unmount: async () => { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); } };
};
const click = async (el: Element | null, what = 'control present') => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(40); };
const CSS = readFileSync('src/styles/78-ui-blocks.css', 'utf8');
const idle = newTaiSession({ sessionId: 'c-fixture', mode: 'apple-local', at: 1 });
const GEMMA = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; label: string }> }).profiles.find(p => p.key === 'gemma4-e4b')!;

/** The composer as the host builds it: the controls slot holds what the host places there today. */
function Composer({ controls = null, word = null }: { controls?: React.ReactNode; word?: ReturnType<typeof modelPostureWord> }) {
  const m = useLabComposer({ active: true, onNavigate: async () => 'committed', onSay: async () => {} });
  return <LabComposer m={m} quick presentation="full" conversationHint="Same composer" controls={controls} liveStatus={taiSessionPresentation(idle, null, word)} />;
}

/* ───── C1 ───── */
await provesAsync({ ...C, id: 'v6889.s9.c1.the_composer_has_neither_start_an_errand_nor_check_readiness', sourceRef: 'TaiErrandPill.tsx ErrandPill (composer → null); TaiConversation.tsx ComposerReadiness (null); LabComposer.tsx controls slot' }, async () => {
  const m = await mount(<Composer controls={<><ErrandPill where="composer" /><ComposerReadiness mode="qwen-local" onProbe={() => { throw new Error('never pressed'); }} /></>} />);
  try {
    const bar = q(m.host, '.taui-composer-bar')!; assert.ok(bar, 'the composer is mounted');
    assert.equal(q(bar, '[data-tai-errand-pill]'), null, 'no Start an errand'); assert.equal(q(bar, '[data-composer-readiness]'), null, 'no Check Readiness');
    assert.doesNotMatch(text(bar), /Start an errand|Check Readiness|Check\b/, text(bar));
  } finally { await m.unmount(); }
  // Today keeps its pill (only the composer's left)
  const t = await mount(<ErrandPill where="today" />); try { assert.equal(text(q(t.host, '[data-tai-errand-pill="today"]')), 'Start an errand'); } finally { await t.unmount(); }
});

await provesAsync({ ...C, id: 'v6889.s9.c1.an_errand_still_starts_from_his_sentence_at_the_seam_that_starts_it_today', sourceRef: 'turn/tools.ts spineTools errand → turn/deepTools.ts runDeepTool start_errand → errands/errand.ts startErrand (injected)' }, async () => {
  assert.ok(spineTools().some(t => t.function.name === 'errand'), 'the brain is offered the tool that starts an errand');
  const SENTENCE = 'Book parking at the airport for Friday on the practice site.';
  const started: string[] = [], lines: string[] = [], routes: Array<Record<string, unknown>> = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async () => 'seat says' } as unknown as TaiResponder;
  const context = { turnIndex: 1, history: [], currentTurnId: 't1', sessionId: 's9c', onText: (t: string) => { lines.push(t); }, onRoute: (r: Record<string, unknown>) => { routes.push(r); } } as unknown as TaiResponderContext;
  const said = await runDeepTool({ text: SENTENCE, words: '', calls: [{ id: 'c1', name: 'errand', arguments: JSON.stringify({ request: SENTENCE }) }], context, seat,
    deps: { startErrand: (async (t: string) => { started.push(t); return 'I started that errand. It is on Today.'; }) as never } });
  assert.deepEqual(started, [SENTENCE], 'his sentence reaches the errand start, with no pill pressed');
  assert.equal(said, 'I started that errand. It is on Today.'); assert.deepEqual(lines, [said], 'LocAI says so');
  assert.ok(routes.some(r => (r.host as { whole?: boolean } | undefined)?.whole === true), 'as LocAI\'s own line');
});

await provesAsync({ ...C, id: 'v6889.s9.c1.the_one_readiness_button_is_a_this_mac_card_and_the_rail_points_there', sourceRef: 'TaiReadinessCheck.tsx (Settings › System & Remote card, host check); TaiReadinessReport unchecked line (READINESS_HOME)' }, async () => {
  const report: ReadinessReport = { mode: 'qwen-local', overall: 'ready', ms: 1200, items: [{ id: 'transport', label: 'Qwen on this Mac', state: 'ready' }], guarantees: { microphone: 'not-opened', conversation: 'not-started', consent: 'not-changed', cloud: 'not-contacted' } } as unknown as ReadinessReport;
  const asked: string[] = [];
  const m = await mount(<TaiReadinessCheck mode="qwen-local" modeLabel="Qwen on this Mac" voiceId={null} check={(async (o: { mode: string }) => { asked.push(o.mode); return report; }) as never} />);
  try {
    const card = q(m.host, '[data-tai-readiness-home]')!; assert.ok(card && card.classList.contains('ttune-card'), 'a This Mac card');
    assert.match(text(card), /checked by itself when a conversation starts/);
    assert.equal(asked.length, 0, 'nothing runs on render');
    await click(q(card, '[data-tai-readiness-check]')); await settle(40);
    assert.deepEqual(asked, ['qwen-local'], 'its press runs the check it was handed (the host\'s one coordinator)');
    assert.equal(card.getAttribute('data-tai-readiness'), 'ready'); assert.ok(q(card, '[data-tai-readiness-item="transport"]'));
  } finally { await m.unmount(); }
  const r = await mount(<TaiReadinessReport report={null} modeLabel="Qwen on this Mac" />);
  try {
    const line = text(q(r.host, '[data-tai-readiness-points]'));
    assert.equal(READINESS_HOME, 'Settings › System & Remote');   // v6.8.8.11 s5 (rule 19): the page's new name
    assert.match(line, /Check Readiness in Settings › System & Remote/); assert.doesNotMatch(line, /composer/i, line);
    assert.equal(qa(r.host, 'button').length, 0, 'the rail has no button of its own');
  } finally { await r.unmount(); }
});

/* ───── C2 ───── */
await provesAsync({ ...C, id: 'v6889.s9.c2.an_attached_file_line_takes_the_place_of_ask_tia_something_with_remove', sourceRef: 'LabComposer.tsx (documents/inPlay.ts attachedDocument → placeholder, Remove → clearAttachedDocument); TaiImageDrop.tsx (no stage line)' }, async () => {
  const NAME = 'Trip notes (made up).docx';
  setDocumentTransportForTests((async (url: RequestInfo | URL) => String(url).endsWith('/attach') ? ok({ ok: true, path: `/made-up/.locai/tai/documents/${NAME}`, name: NAME }) : ok({ ok: true, already: true })) as typeof fetch);
  clearAttachedDocument();
  const m = await mount(<Composer />);
  try {
    const box = () => q(m.host, 'textarea#tl-command') as HTMLTextAreaElement;
    assert.equal(box().getAttribute('placeholder'), COMPOSER_PLACEHOLDER, 'nothing attached: "Ask TIA something"'); assert.equal(q(m.host, '[data-composer-attached-remove]'), null);
    await act(async () => { const r = await attachDocument({ name: NAME, arrayBuffer: async () => new TextEncoder().encode('made up').buffer as ArrayBuffer }); assert.ok(!('error' in r)); }); await settle(40);
    assert.equal(box().getAttribute('placeholder'), `${NAME} goes with your next message`, 'the file\'s line is where "Ask TIA something" was');
    assert.equal(attachedWords(NAME), `${NAME} goes with your next message`);
    assert.doesNotMatch(box().getAttribute('placeholder')!, /Ask TIA something/);
    const remove = q(m.host, '[data-composer-attached-remove]')!; assert.equal(text(remove), 'Remove'); assert.equal(remove.getAttribute('aria-label'), `Remove ${NAME}`);
    assert.ok(remove.closest('.tl-composer[data-composer-attached]'), 'Remove sits beside the line, in the composer');
    await click(remove);
    assert.equal(attachedDocument(), null, 'Remove takes the file back'); assert.equal(box().getAttribute('placeholder'), COMPOSER_PLACEHOLDER, 'and the line is "Ask TIA something" again');
  } finally { await m.unmount(); clearAttachedDocument(); setDocumentTransportForTests(null); }
  // the stage carries no copy of the line, even with a file attached
  const docs: TaiDocumentAttach = { types: ['.docx'], isDocument: n => n.endsWith('.docx'), attach: async () => ({ name: NAME }), attached: () => ({ name: NAME }), subscribe: () => () => {}, clear: () => {} };
  const s = await mount(<TaiImageDrop enabled context={{ catalogs: {}, connections: [] }} documents={docs} onOpenDraft={() => {}}><div className="tai-host" /></TaiImageDrop>);
  try { assert.equal(q(s.host, '[data-tai-document-attached]'), null); assert.doesNotMatch(text(s.host), /goes with your next message/); } finally { await s.unmount(); }
});

/* ───── C3 ───── */
await provesAsync({ ...C, id: 'v6889.s9.c3.the_status_line_reads_mic_off_loading_gemma_while_it_loads', sourceRef: 'LabComposer.tsx liveStatus ← sessionPresentation.ts ← warmWalk.ts modelPostureWord (session 7 G4), on the board\'s words' }, async () => {
  const walk = { parts: { voice: 'ready', senses: 'ready', model: 'warming' }, modelLabel: GEMMA.label, done: false, startedAt: 1, endedAt: null, reasons: {}, order: ['voice', 'senses', 'model'] } as unknown as WarmWalkState;
  const m = await mount(<Composer word={modelPostureWord(walk)} />);
  try {
    assert.equal(GEMMA.label, 'Gemma 4 E4B');
    assert.match(text(q(m.host, '[data-composer-live-status]')), /^Mic off · Loading Gemma 4 E4B/, 'the board\'s "Mic off · Loading Gemma 4 E4B"');
  } finally { await m.unmount(); }
});

/* ───── C4: Today shows today, "What she changed" moves ───── */
const NOW = new Date(2026, 11, 5, 15, 0).getTime(), SOD = startOfDay(NOW), HOUR = 3_600_000, DAY = 24 * HOUR;
const loop = (o: Partial<OpenLoop> & { id: string; what: string }): OpenLoop => ({ owner: 'tai', due: null, from: 'job', ref: null, state: 'closed', createdAt: SOD - 3 * DAY, closedBy: 'tia', ...o } as OpenLoop);
let standing: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [
  loop({ id: 'job:today', what: 'Find the tide table', outcome: 'done', closedAt: SOD + HOUR }),
  loop({ id: 'job:yesterday', what: 'Book the table', outcome: 'failed', closedAt: SOD - 2 * HOUR }),
], todaySeenAt: SOD - 5 * HOUR } as StandingState;
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/standing/', '').split('?')[0];
  if (path === 'state') {
    if (init?.method === 'POST') { const { loops: inc, dropLoops, ...rest } = JSON.parse(String(init.body)); standing = { ...standing, ...rest, loops: inc || dropLoops ? mergeLoops(standing.loops, inc ?? [], dropLoops) as OpenLoop[] : standing.loops }; }
    return ok(standing);
  }
  return ok({}, 404);
}) as typeof fetch);

await provesAsync({ ...C, id: 'v6889.s9.c4.today_shows_today_only_and_what_she_changed_is_not_on_it', sourceRef: 'TaiToday.tsx (now, startOfDay: Since, Your day, Closed today; no TaiKeptChanges)' }, async () => {
  const m = await mount(<TaiToday queue={createJobQueue({ persist: () => undefined })} now={() => NOW} />, 150);
  try {
    assert.match(text(q(m.host, '#tai-today-closed-h')), /^Closed today/);
    await click(q(m.host, '[data-tai-today-closed-all] button.ui-detail-pill'), 'the closed list');
    assert.deepEqual(qa(document, '.ui-detail-popover [data-tai-closed-loop]').map(r => r.getAttribute('data-tai-closed-loop')), ['job:today'], 'only what closed today; yesterday\'s failure is Activity\'s');
    assert.match(text(q(m.host, '[data-tai-today-since]')), /^Since this morning/, 'he last looked yesterday: Since starts this morning');
    const day = text(q(m.host, '[data-tai-today-day]'));
    assert.match(day, /Closed: Find the tide table/); assert.doesNotMatch(day, /Book the table|You last looked/, day);
    assert.equal(q(m.host, '[data-tai-today-kept]'), null, '"What she changed" is not on Today');
    assert.ok(q(m.host, '.tai-today .ui-list-row') || q(m.host, '.tai-today'), 'Today\'s rows sit under .tai-today, where the wide-row rule applies');
  } finally { await m.unmount(); }
});

const KEPT: SleepKept = { changes: [{ id: 'k1', kind: 'working-habit', at: SOD - DAY, reason: 'Kept two sentences.', habit: { id: 'h', category: 'verbosity', seat: 'apple', text: 'Keep answers to two sentences.' } }], memories: [], noteLines: [] } as unknown as SleepKept;
const pass = (o: Record<string, unknown>): SleepPass => ({ passId: 'p', startedAt: NOW - HOUR, lastAt: NOW - HOUR, by: 'schedule', resumed: [], teachers: [], finishedAt: NOW - HOUR, durationMs: 45_000, finished: true, quiet: false, steps: 6, yields: 0,
  looked: { turns: 10, memories: 5 }, found: { candidates: 1, drafts: 0, unjudgeable: 0, signals: {} }, privateCloud: { available: true, why: null, calls: 2 }, verdicts: [], changes: [], practice: [], ...o } as unknown as SleepPass);
const PASSES = [
  pass({ passId: 'p-today-1', startedAt: SOD + 2 * HOUR, lastAt: SOD + 2 * HOUR }),
  pass({ passId: 'p-today-2', startedAt: SOD + 9 * HOUR, lastAt: SOD + 9 * HOUR, quiet: true, privateCloud: { available: true, why: null, calls: 0 } }),
  pass({ passId: 'p-old-1', startedAt: SOD - 20 * HOUR, lastAt: SOD - 20 * HOUR, changes: [{ id: 'c', kind: 'memory-retire', reason: 'r' }] }),
  pass({ passId: 'p-old-2', startedAt: SOD - 19 * HOUR, lastAt: SOD - 19 * HOUR, quiet: true, privateCloud: { available: true, why: null, calls: 0 } }),
  pass({ passId: 'p-old-his', startedAt: SOD - 18 * HOUR, lastAt: SOD - 18 * HOUR, by: 'you' }),
];
setSleepTransportForTests(async (url: RequestInfo | URL) => {
  const u = String(url);
  if (u.includes('/history')) return ok({ days: 7, watchTurns: 25, passes: PASSES });
  if (u.includes('/status')) return ok({ state: 'idle', paused: false, idleWork: true, mayRunNow: true, why: 'asked', lastRunAt: null, lastFinishedAt: null, lastPass: null, open: null, lastYield: null, unseen: 0, noteDue: false, window: { startHour: 1, endHour: 6 } });
  return ok({}, 404);
});

await provesAsync({ ...C, id: 'v6889.s9.c4.what_she_changed_is_beside_the_sleep_pane', sourceRef: 'SleepHealth.tsx (TaiKeptChanges beside the Sleep surface, not inside it)' }, async () => {
  const m = await mount(<SleepHealth now={() => NOW} kept={{ load: async () => KEPT, unseen: async () => [] }} />, 150);
  try {
    const kept = q(m.host, '[data-tai-today-kept]')!; assert.ok(kept, '"What she changed" is on Check-up › Health › Sleep');
    assert.match(text(kept), /What she changed/); assert.ok(q(kept, '[data-tai-kept-change="k1"] [data-tai-kept-undo="k1"]'), 'each change keeps its Undo');
    assert.equal(kept.closest('[data-ins-health-sleep]'), null, 'beside the pane, not a card inside it');
    const order = qa(m.host, '[data-ins-health-sleep], [data-tai-today-kept]').map(n => n.hasAttribute('data-ins-health-sleep') ? 'sleep' : 'kept');
    assert.deepEqual(order, ['sleep', 'kept'], 'after the pane and its passes');
  } finally { await m.unmount(); }
});

proves({ ...C, id: 'v6889.s9.c4.a_day_folds_into_one_line_and_a_pass_he_started_is_his', sourceRef: 'SleepHistory.tsx dayFoldLine, startedByHim' }, () => {
  assert.equal(dayFoldLine([PASSES[2]!, PASSES[3]!, PASSES[4]!]), '3 passes (1 quiet) · 1 change kept · 4 private-cloud calls');
  assert.equal(dayFoldLine([PASSES[3]!]), '1 pass (1 quiet) · no change');
  assert.equal(startedByHim(PASSES[4]!), true); assert.equal(startedByHim(PASSES[2]!), false);
  assert.equal(startedByHim(pass({ by: 'schedule', resumed: [{ at: 1, by: 'you-heavy' }] })), true, 'a pass he resumed is his too');
});

await provesAsync({ ...C, id: 'v6889.s9.c4.the_sleep_pane_lists_todays_passes_and_folds_each_earlier_day_into_one_line_his_pass_stays_listed', sourceRef: 'SleepHistory.tsx (now; Today section; data-sleep-folded Disclosure; his passes outside the fold)' }, async () => {
  const m = await mount(<SleepHistory now={() => NOW} />, 120);
  try {
    const today = q(m.host, '[data-sleep-today]')!; assert.ok(today, 'today\'s section');
    assert.match(text(q(today, 'h4')), /^Today$/);
    assert.deepEqual(qa(today, '[data-sleep-pass]').map(n => n.getAttribute('data-sleep-pass')), ['p-today-1', 'p-today-2'], 'today: one row per pass');
    const folded = q(m.host, '[data-sleep-folded]')!; assert.ok(folded, 'yesterday is folded');
    const line = q(folded, '[data-sleep-day-line]')!; assert.match(text(q(line, '.ui-disclosure-title') ?? line), /· 3 passes \(1 quiet\) · 1 change kept · 4 private-cloud calls$/, 'one line for the day');
    assert.deepEqual(qa(folded, '[data-sleep-pass]').map(n => n.getAttribute('data-sleep-pass')), ['p-old-his'], 'closed: only the pass he started is listed (0.6)');
    await click(q(line, '.ui-disclosure-button'));
    assert.deepEqual(qa(folded, '[data-sleep-pass]').map(n => n.getAttribute('data-sleep-pass')).sort(), ['p-old-1', 'p-old-2', 'p-old-his'], 'opened in place: the rest of the day');
    assert.equal(qa(m.host, '[data-sleep-day]').length, 2, 'the pane does not grow a section per run');
  } finally { await m.unmount(); }
});

proves({ ...C, id: 'v6889.s9.c4.wide_rows_keep_a_rows_actions_beside_its_words_for_a_36_inch_display', sourceRef: 'src/styles/78-ui-blocks.css (s9 C4 block): .tai-today and What she changed rows, .tai-activity-rows, the Activity split; TaiAppHost.tsx vision for a window read' }, () => {
  assert.match(CSS, /\.tai-today \.ui-list-row:not\(\.ui-list-row--stacked\), \[data-tai-today-kept\] \.ui-list-row \{ grid-template-columns: minmax\(0, 72ch\) auto; justify-content: start; \}/, 'a row\'s actions follow its words, capped at a reading line, not pushed to the far edge');
  assert.match(CSS, /\.tai-activity-rows \{[^}]*max-width: 1080px;/, 'Activity\'s rows are capped, so outcome and time stay near the title');
  assert.match(CSS, /\.tai-activity-split\[data-tai-activity-split="beside"\] \{ grid-template-columns: minmax\(0, 1080px\) minmax\(300px, 440px\); justify-content: start; \}/, 'Activity: two columns, the rows, then the picked row\'s card');
  assert.match(CSS, /\[data-tai-activity-split="beside"\] > \.tai-activity-inspector \{ grid-column: 2; grid-row: 1; position: sticky;/, 'the card in the second column, beside the rows');
  assert.match(readFileSync('src/components/TaiAppHost.tsx', 'utf8'), /windowScan \? \{ \.\.\.SCAN_VISION, note: windowScan \}/, 'a window read: the host shows the desk look\'s scan with its note');
  // the base rule is untouched for every other list (only these pages' rows change)
  assert.match(CSS, /\.ui-list-row \{ display: grid; grid-template-columns: minmax\(0, 1fr\) auto;/);
});

/* ───── C4: the Activity card opens beside its rows ───── */
const entry = (o: Record<string, unknown>) => ({ id: 'act-c4', capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran', createdAt: NOW - HOUR,
  why: { turnId: 't', sessionId: 's', paraphrase: 'Save “Milk” to Notes', requestedBy: 'owner-intent' }, where: { app: 'senses', module: 'shortcuts' }, approval: { policy: 'free', by: 'policy', at: NOW - HOUR, what: 'text' },
  inputs: 'text', verification: { spec: null, channel: 'none' }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [], outcome: null, outcomeReason: null, evidenceRefs: [], events: [], ...o });
// Both rows are of today at any hour: a minute ago is yesterday just after midnight, and yesterday's rows are folded (the CI run of 12-26 crossed midnight).
const agoToday = (ms: number) => Math.max(new Date().setHours(0, 0, 0, 0), Date.now() - ms);
setActivityTransportForTests((async () => ok({ entries: [entry({ id: 'act-c4-a', createdAt: agoToday(60_000) }), entry({ id: 'act-c4-b', title: 'Open TextEdit', createdAt: agoToday(120_000) })] })) as typeof fetch);

await provesAsync({ ...C, id: 'v6889.s9.c4.the_activity_card_opens_beside_its_rows', sourceRef: 'TaiActivityLedger.tsx .tai-activity-split (inspector, rows); 78-ui-blocks.css beside grid' }, async () => {
  const m = await mount(<TaiActivityLedger queue={createJobQueue({ persist: () => undefined })} readSleep={async () => ({ state: 'idle' }) as never} />, 150);
  try {
    const split = q(m.host, '[data-tai-activity-split]')!; assert.equal(split.getAttribute('data-tai-activity-split'), 'rows', 'no card until a row is picked');
    await click(q(m.host, '[data-tai-activity-entry="act-c4-a"] .tai-activity-summary'), 'a row');
    assert.equal(split.getAttribute('data-tai-activity-split'), 'beside');
    const kids = [...split.children] as HTMLElement[];
    assert.deepEqual(kids.map(k => k.hasAttribute('data-tai-activity-inspector') ? 'card' : k.hasAttribute('data-tai-activity-rows') ? 'rows' : '?'), ['card', 'rows'], 'the card and the rows side by side, the card first in reading order (above them on a narrow window: s9A F1)');
    assert.ok(q(kids[1]!, '[data-tai-activity-entry="act-c4-a"]'), 'the picked row stays in its list beside the card');
  } finally { await m.unmount(); }
});

/* ───── C4: the scan look on window reads ───── */
await provesAsync({ ...C, id: 'v6889.s9.c4.a_window_read_shows_the_scan_look_naming_the_app', sourceRef: 'hands/appHands.ts readWindow → windowScanNote; TaiAppHost.tsx vision (SCAN_VISION with the note); TaiCompanion data-tai-look-shape' }, async () => {
  let release!: () => void;
  const reading = readWindow('TextEdit', {}, (async () => { await new Promise<void>(r => { release = r; }); return { result: { app: 'TextEdit', text: 'made up', chars: 7 }, receipt: null }; }) as never);
  await settle(10);
  assert.equal(windowScanNote(), 'Reading TextEdit', 'while she reads a window, the scan look names the app');
  const conversation: TaiConversationProps = { session: idle, transports: [], voices: {}, voiceIds: {}, onVoice: () => {}, onLoadVoices: () => {}, onStart: () => {}, onStop: () => {}, onInterrupt: () => {}, composer: null };
  const m = await mount(<TaiCompanion active selected={false} stageVisible={false} webgl={false} conversation={conversation} vision={{ ...SCAN_VISION, note: windowScanNote() }} />, 80);
  try { assert.ok(q(m.host, '[data-tai-look-shape="screen"]'), 'her ring takes the screen look\'s shape'); }
  finally { await m.unmount(); release(); await reading.catch(() => undefined); await settle(20); }
});

setActivityTransportForTests(null); setSleepTransportForTests(null);
finishEvidenceSuite('v6889-s9-gate-c-ui');
