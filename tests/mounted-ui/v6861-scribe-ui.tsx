// v6.8.6.1 Gate D — taking minutes in TAI's surfaces. (1) The scribing visual state: precedence (speaking, deliberating
// and errors keep their look; rest/listening/transcribing/processing become scribing), its own tint, the hot-mic marker,
// a slow breath, and the power budget: the horizon draws at ≤ 15 fps while scribing and static under reduced motion.
// (2) The composer strip: "Taking minutes · mm:ss · N words", the last line, Stop; it replaces the footer's status slot
// (no stage text); the preview pane opens only from the strip and is virtualized (5,000+ segments → a few dozen rows),
// append-only and auto-scrolls only at the bottom. (3) The minutes card's states, the Notes pill disabled with its reason
// when the shortcut is missing, the passive project chip and the transcript link. (4) Settings persistence and the
// Apple Cloud toggle shown only when the lane is ready. (5) The project overview's read-only retention note.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { horizon, horizonFrame, __resetHorizonForTests, __setHorizonTimeForTests, HORIZON_DEFAULTS, ringTint, liveMicMarker, STATE_PROFILES, type HorizonState } from '../../src/components/tai/horizon/horizonBus';
import { horizonStateFor } from '../../src/components/tai/horizon/useTaiHorizon';
import { taiRuntimeVisual, withScribing } from '../../src/components/tai/taiModel';
import { newTaiSession, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { ScribeStrip, ScribeStatusRow, ScribePreview, MinutesCard, MinutesCards, MinutesViewer, TaiMinutesSettings, ProjectMinutesNote, elapsedLabel } from '../../src/components/TaiMinutes';
import { configureScribe, resetScribeForTests, startScribe, noteScribeEvent, scribeState, subscribeScribe } from '../../src/utils/tai/scribe/scribeSession';
import { createTranscript, appendSegments, finishTranscript } from '../../src/utils/tai/library/taiLibrary';
import { loadMinutesPrefs, resetMinutesPrefsForTests, saveMinutesPrefs } from '../../src/utils/tai/scribe/scribePrefs';
import { deliverMinutes, resetMinutesDeliveryForTests, type MinutesRecord } from '../../src/utils/tai/scribe/minutesDelivery';
import type { MeetingMinutes } from '../../src/utils/tai/scribe/minutes';
import { assembleMinutes } from '../../src/utils/tai/scribe/minutes';
import type { ScribeSegment } from '../../src/utils/tai/library/taiLibrary';
import type { SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async () => { throw new Error('No network'); }) as typeof fetch;
const g = globalThis as unknown as { innerWidth: number; innerHeight: number; IS_REACT_ACT_ENVIRONMENT: boolean }; g.innerWidth = 1440; g.innerHeight = 1000; g.IS_REACT_ACT_ENVIRONMENT = true;
const T0 = Date.parse('2026-10-28T14:00:00Z');
const seg = (seq: number, text = `Line ${seq} of the meeting.`): ScribeSegment => ({ seq, kind: 'speech', text, audioStartSec: seq * 2, audioEndSec: seq * 2 + 1.5, wallStart: T0 + seq * 2000, wallEnd: T0 + seq * 2000 + 1500 });

proves({ claim: ['v6861.scribing_visual'], id: 'v6861.d.visual_state_mapping', evidence: 'production-behavior', sourceRef: 'taiModel.withScribing + horizonBus ringTint/liveMicMarker/STATE_PROFILES' }, () => {
  const base = newTaiSession({ sessionId: 's', mode: 'qwen-apple', at: 1 });
  // v6.8.6.4 rewrite: since v6.8.6.3 (52b4415) "speaking" needs the reply's delivery to be 'playing'.
  const playing = { id: 'a-r', role: 'assistant', responseId: 'r', source: 'qwen-apple', generatedText: 'Taking minutes.', heardText: '', heardMs: 0, delivery: 'playing', startedAt: 1, updatedAt: 1 } as unknown as TaiSessionV1['turns'][number];
  assert.equal(withScribing(taiRuntimeVisual({ ...base, state: 'idle' }), true).state, 'scribing');
  assert.equal(withScribing(taiRuntimeVisual({ ...base, state: 'idle' }), true).micOn, true, 'LocAI Voice is capturing for the minutes');
  assert.equal(withScribing(taiRuntimeVisual({ ...base, state: 'listening', captureActive: true }), true).state, 'scribing');
  assert.equal(withScribing(taiRuntimeVisual({ ...base, state: 'responding', playbackResponseId: 'r', activeResponseId: 'r', turns: [playing] }), true).state, 'speaking', 'a status line being spoken shows speaking');
  assert.equal(withScribing(taiRuntimeVisual({ ...base, state: 'error' }), true).state, 'error');
  assert.equal(withScribing(taiRuntimeVisual({ ...base, state: 'listening', captureActive: true }), false).state, 'listening', 'no scribing → unchanged');
  assert.equal(horizonStateFor('scribing', true), 'scribing', 'ambient never masks scribing');
  const t = ringTint('scribing', true);
  for (const other of ['listening', 'ambient', 'deliberating', 'speaking', 'processing'] as HorizonState[]) assert.notDeepEqual(t, ringTint(other, true), `scribing differs from ${other}`);
  assert.equal(liveMicMarker('scribing', true), true, 'mic marker present');
  assert.ok(STATE_PROFILES.scribing.breathMs > STATE_PROFILES.ambient.breathMs && STATE_PROFILES.scribing.osc < STATE_PROFILES.ambient.osc, 'slower and quieter than ambient');
});

// Owner Mac 2026-10-30: the 12 fps scribing cap looked chunky next to every other state; scribing now draws at the resting
// cadence (the owner's rest fps), and stays static under reduced motion.
proves({ claim: ['v6861.scribing_visual'], id: 'v6861.d.power_budget_frame_cap', evidence: 'production-behavior', sourceRef: 'horizonBus.horizonFrame targetFps (resting cadence) and reduced motion' }, () => {
  __resetHorizonForTests(); __setHorizonTimeForTests(0);
  const detach = horizon.attach({ anchor: () => ({ x: 700, y: 500, radius: 150 }), stage: () => ({ x: 300, y: 80, w: 800, h: 840 }) });
  horizon.publish({ mode: 'full', settings: { ...HORIZON_DEFAULTS }, state: 'scribing', micOn: true, reduced: false });
  const fps: number[] = [];
  for (let ms = 0; ms < 12000; ms += 50) fps.push(horizonFrame(ms).targetFps);
  assert.ok(fps.slice(-60).every(f => f === 60), `resting cadence while scribing (saw ${[...new Set(fps.slice(-60))].join(',')})`);
  horizon.publish({ settings: { ...HORIZON_DEFAULTS, restFps: 30 } });
  for (let ms = 12000; ms < 12500; ms += 50) fps.push(horizonFrame(ms).targetFps);
  assert.equal(fps.at(-1), 30, 'the owner\'s 30 fps resting choice applies to scribing too');
  horizon.publish({ reduced: true });
  let last = -1; for (let ms = 12500; ms < 24000; ms += 50) last = horizonFrame(ms).targetFps;
  assert.equal(last, 0, 'reduced motion: static once settled');
  horizon.publish({ state: 'listening', reduced: false });
  let after = 0; for (let ms = 24000; ms < 30000; ms += 50) after = horizonFrame(ms).targetFps;
  assert.ok(after > 0, 'leaving scribing keeps drawing');
  detach();
});

/* A fixture bridge: the standalone transport talks to it instead of LocAI Voice (events are driven by the test). */
const sent: Array<Record<string, unknown>> = [];
const bridge: SpeechBridge = {
  async get() { return { ok: true, status: 200, body: { owned: true, state: 'running' } }; },
  async post(path, body) { if (path === '/tai/speech/command') sent.push(body as Record<string, unknown>); return { ok: true, status: 202, body: { ok: true } }; },
  events: (_on, signal) => new Promise(r => signal.addEventListener('abort', () => r(), { once: true })),
};

const host = document.createElement('div'); document.body.appendChild(host);
await provesAsync({ claim: ['v6861.scribing_visual'], id: 'v6861.d.strip_in_footer_and_virtualized_preview', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiMinutes ScribeStrip / ScribePreview over scribeSession state' }, async () => {
  resetScribeForTests(); resetMinutesPrefsForTests(); sent.length = 0;
  configureScribe({ bridge: () => bridge, brains: () => ({}), cloudAvailable: () => false, onMinutes: async () => undefined, now: () => T0 });
  assert.equal(await startScribe({ origin: 'tap' }), true);
  noteScribeEvent({ type: 'scribeStarted', wallStart: T0, capSec: 10800 });
  for (let i = 1; i <= 5200; i++) noteScribeEvent({ type: 'scribeSegment', ...seg(i) });
  noteScribeEvent({ type: 'scribeTail', text: 'and the venue question is still open' });
  const root = createRoot(host);
  await act(async () => { root.render(<div className="taui-composer-bar"><ScribeStrip now={T0 + (23 * 60 + 41) * 1000} /></div>); });
  const strip = host.querySelector('[data-scribe-strip="scribing"]')!;
  assert.ok(strip, 'the strip is mounted in the composer bar');
  assert.match(strip.textContent!, /Taking minutes · 23:41 · 26,000 words/);
  assert.match(strip.textContent!, /and the venue question is still open/);
  assert.ok(strip.classList.contains('taui-composer-status'), 'it occupies the footer’s status slot');
  assert.ok(host.querySelector('[data-scribe-action="stop"]'), 'Stop pill');
  assert.equal(host.querySelector('[data-scribe-preview]'), null, 'the preview opens only on demand');
  await act(async () => { (host.querySelector('.taui-scribe-readout') as HTMLButtonElement).click(); });
  const pane = host.querySelector('[data-scribe-preview]')!;
  assert.ok(pane);
  const rendered = Number(pane.querySelector('ol')!.getAttribute('data-rendered'));
  assert.ok(rendered > 0 && rendered <= 30, `virtualized: ${rendered} rows rendered of 5,200`);
  assert.match(pane.textContent!, /Line 5200 of the meeting/, 'opens at the bottom (latest)');
  assert.ok(!/Line 1 of the meeting\./.test(pane.textContent!), 'early rows are not in the DOM');
  await act(async () => { noteScribeEvent({ type: 'scribeSegment', ...seg(5201, 'A new decision was made.') }); });
  assert.match(host.querySelector('[data-scribe-preview]')!.textContent!, /A new decision was made/, 'appends and follows while at the bottom');
  // Scrolled up: a new segment does not move the view.
  const scroller = host.querySelector('.taui-scribe-scroll') as HTMLDivElement & { scrollHeight: number; clientHeight: number };
  Object.defineProperty(scroller, 'scrollHeight', { value: 5202 * 44, configurable: true }); Object.defineProperty(scroller, 'clientHeight', { value: 308, configurable: true });
  // linkedom cannot dispatch a scroll Event through React; call the element's own React handler with the element.
  const onScroll = (scroller as unknown as Record<string, { onScroll?: (e: { currentTarget: HTMLElement }) => void }>)[Object.keys(scroller).find(k => k.startsWith('__reactProps'))!].onScroll!;
  await act(async () => { scroller.scrollTop = 1000 * 44; onScroll({ currentTarget: scroller }); });
  await act(async () => { noteScribeEvent({ type: 'scribeSegment', ...seg(5202, 'Should not yank the view.') }); });
  assert.equal(scroller.scrollTop, 1000 * 44, 'no auto-scroll when the owner scrolled up');
  assert.match(host.querySelector('[data-scribe-preview]')!.textContent!, /Line 1000 of the meeting/);
  await act(async () => { (host.querySelector('[data-scribe-action="stop"]') as HTMLButtonElement).click(); });
  assert.equal(sent.at(-1)?.cmd, 'scribeStop', 'Stop by tap');
  await act(async () => root.unmount());
  assert.equal(elapsedLabel(3725_000), '1:02:05');
});

proves({ claim: ['v6861.scribing_visual'], id: 'v6861.d.preview_5000_segments_bounded', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'ScribePreview virtualization (fixed rows, overscan)' }, () => {
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  const segs = Array.from({ length: 8000 }, (_, i) => seg(i + 1));
  act(() => { root.render(<ScribePreview segments={segs} onClose={() => undefined} />); });
  const n = el.querySelectorAll('.taui-scribe-row').length;
  assert.ok(n > 0 && n <= 30, `${n} rows for 8,000 segments`);
  act(() => root.unmount());
});

const minutes = assembleMinutes({ draft: { summary: 'The team planned the launch. Dana owns the draft. They agreed to ship on Monday.', decisions: [], openQuestions: ['Is the budget final?'], actionItems: [{ what: 'Send the draft', who: 'Dana', when: 'by Friday', at: 1 }, { what: 'Book the venue', who: 'Priya', when: null, at: 2 }] },
  segments: [seg(1, 'Dana will send the draft by Friday.'), seg(2, 'Priya mentioned the venue.')], meetingId: 'mtg-ui', title: 'Launch planning', startedAt: T0, endedAt: T0 + 3600_000, mic: 'Blue Yeti',
  provenance: { rolling: { brain: 'apple', notes: 2, failures: 0 }, final: 'qwen', brains: ['Apple on-device (rolling notes)', 'Qwen (final minutes)'], cloudPolish: 'off', notes: [], transcriptId: 'mtg-ui', transcriptRetentionDays: 30, generatedAt: T0 } });
await provesAsync({ claim: ['v6861.minutes_delivery'], id: 'v6861.d.minutes_card_states', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiMinutes MinutesCard (notesReadiness with Shortcuts unreachable)' }, async () => {
  resetMinutesDeliveryForTests();
  const record: MinutesRecord = { id: minutes.id, meetingId: 'mtg-ui', title: minutes.title, startedAt: T0, sessionId: null, projectId: 'p1', projectName: 'Meetings', fileId: 'f1', notes: null, savedAt: T0 };
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  let opened = '';
  await act(async () => { root.render(<MinutesCard record={record} minutes={minutes} onOpen={m => { opened = m.id; }} />); });
  await act(async () => { await new Promise(r => setTimeout(r, 50)); });
  const card = el.querySelector('[data-minutes-card]')!;
  assert.match(card.textContent!, /Launch planning/); assert.match(card.textContent!, /The team planned the launch/);
  assert.match(card.querySelector('.taui-minutes-section')!.textContent!, /Decisions.*None/s, 'empty decisions say None recorded');
  assert.match(card.textContent!, /Send the draft.*Dana.*by Friday/s); assert.match(card.textContent!, /Book the venue.*Unassigned/s);
  assert.match(card.textContent!, /Saved to Meetings/, 'passive project chip');
  const notes = card.querySelector('[data-notes-state]') as HTMLButtonElement;
  assert.equal(notes.disabled, true, 'Notes pill disabled while the shortcut is not available');
  assert.match(notes.textContent!, /Set up “TAI Save to Notes” to enable/);
  assert.match(card.textContent!, /Recipe: in Shortcuts/, 'with the recipe');
  const labels = [...card.querySelectorAll('.taui-minutes-actions .locai-pill')].map(b => b.textContent);
  assert.deepEqual(labels.slice(0, 2), ['Open', 'Copy']); assert.ok(labels.includes('Export .md'));
  assert.equal(card.querySelectorAll('.tai-pill-primary').length, 1, 'one primary action');
  await act(async () => { (card.querySelector('.tai-pill-primary') as HTMLButtonElement).click(); });
  assert.equal(opened, minutes.id);
  await act(async () => root.unmount());
});

await provesAsync({ claim: ['v6861.minutes_settings'], id: 'v6861.d.settings_persist_and_polish_visibility', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiMinutesSettings → scribePrefs (localStorage)' }, async () => {
  resetMinutesPrefsForTests(); resetScribeForTests();
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => { root.render(<TaiMinutesSettings cloudAvailable={false} />); });
  assert.equal(el.querySelector('[data-minutes-setting="polish"]'), null, 'polish hidden when Apple Cloud is not available');
  assert.ok(el.querySelector('[data-minutes-setting="polish-hidden"]'));
  const click = async (setting: string, label: string) => { const b = [...el.querySelectorAll(`[data-minutes-setting="${setting}"] button`)].find(x => x.textContent === label) as HTMLButtonElement; await act(async () => { b.click(); }); };
  await click('retention', '90 days'); await click('interval', '1 min'); await click('max-hours', '4 h');
  // v6.8.8 Gate C: the two switches are the shared Toggle (they were raw checkboxes); the same stored settings.
  const autoNotes = el.querySelector('[data-minutes-setting="auto-notes"] [role="switch"]') as HTMLButtonElement;
  assert.equal(autoNotes.getAttribute('aria-checked'), 'false', 'auto-send defaults off');
  const raw = JSON.parse(localStorage.getItem('locai:tai:minutes:v1')!);
  assert.deepEqual([raw.transcriptRetentionDays, raw.rollingIntervalMin, raw.maxHours], [90, 1, 4], 'the clicks persisted to storage');
  assert.equal(loadMinutesPrefs().transcriptRetentionDays, 90);
  await act(async () => { root.render(<TaiMinutesSettings cloudAvailable />); });
  assert.ok(el.querySelector('[data-minutes-setting="polish"] [role="switch"]'), 'polish shown when the lane is ready');
  assert.equal(el.querySelector('[data-minutes-setting="polish"] [role="switch"]')!.getAttribute('aria-checked'), 'true', 'default on');
  assert.equal([...el.querySelectorAll('[data-minutes-setting="retention"] [aria-checked="true"]')].map(b => b.textContent)[0], '90 days');
  assert.ok([...el.querySelectorAll('button')].some(b => b.textContent === 'Take minutes'), 'Start pill');
  await act(async () => root.unmount());
});

await provesAsync({ claim: ['v6861.minutes_settings'], id: 'v6861.d.clicks_persist_settings', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiMinutesSettings radio pills → saveMinutesPrefs' }, async () => {
  resetMinutesPrefsForTests();
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => { root.render(<TaiMinutesSettings cloudAvailable={false} />); });
  const click = async (setting: string, label: string) => { const b = [...el.querySelectorAll(`[data-minutes-setting="${setting}"] button`)].find(x => x.textContent === label) as HTMLButtonElement; await act(async () => { b.click(); }); };
  await click('retention', '7 days'); await click('interval', '10 min'); await click('max-hours', '2 h');
  const raw = JSON.parse(localStorage.getItem('locai:tai:minutes:v1')!);
  assert.deepEqual([raw.transcriptRetentionDays, raw.rollingIntervalMin, raw.maxHours], [7, 10, 2]);
  await act(async () => root.unmount());
});

proves({ claim: ['v6861.transcript_retention'], id: 'v6861.d.project_overview_note_read_only', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiMinutes ProjectMinutesNote (ProjectPanels Sources card)' }, () => {
  resetMinutesPrefsForTests(); saveMinutesPrefs({ transcriptRetentionDays: 30 });
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  act(() => { root.render(<ProjectMinutesNote files={[{ name: 'Minutes – Launch planning – 2026-10-28.md' }]} />); });
  // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
  assert.equal(el.textContent, 'Raw meeting transcripts expire after 30 days · Change in TIA settings');
  assert.equal(el.querySelectorAll('button, input, select').length, 0, 'read-only');
  act(() => { root.render(<ProjectMinutesNote files={[{ name: 'notes.md' }]} />); });
  assert.equal(el.textContent, '', 'only projects that hold minutes');
  act(() => root.unmount());
});

// Owner Mac 2026-10-30: the conversation shows one pill per meeting, not the full card; the pill opens the minutes window,
// which holds the full card with its actions.
await provesAsync({ claim: ['v6861.minutes_delivery'], id: 'v6861.d.minutes_pill_opens_window', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiMinutes MinutesCards pill → MinutesViewer(MinutesCard)' }, async () => {
  resetMinutesDeliveryForTests();
  await deliverMinutes(minutes, { sessionId: 'sess-pill' });
  await deliverMinutes({ ...minutes, id: `${minutes.id}-again` }, { sessionId: 'sess-pill' });   // the same meeting delivered twice
  const el = document.createElement('ul'); document.body.appendChild(el);
  const root = createRoot(el);
  let opened: MeetingMinutes | null = null;
  await act(async () => { root.render(<MinutesCards sessionId="sess-pill" onOpen={m => { opened = m; }} />); });
  const pill = el.querySelector('[data-minutes-pill]') as HTMLButtonElement;
  assert.ok(pill, 'one pill'); assert.equal(el.querySelectorAll('[data-minutes-pill]').length, 1, 'one pill per meeting'); assert.equal(el.querySelectorAll('[data-minutes-card]').length, 0, 'no full card in the conversation');
  assert.match(pill.textContent!, /Minutes · Launch planning/);
  await act(async () => { pill.click(); await new Promise(r => setTimeout(r, 30)); });
  assert.equal(opened?.meetingId, minutes.meetingId, 'the pill opens this meeting\'s minutes');
  await act(async () => { root.render(<MinutesViewer minutes={opened!} onClose={() => undefined} />); await new Promise(r => setTimeout(r, 30)); });
  const card = el.querySelector('[role="dialog"] [data-minutes-card]')!;
  assert.ok(card, 'the window holds the full card');
  const labels = [...card.querySelectorAll('.taui-minutes-actions .locai-pill')].map(b => b.textContent);
  assert.ok(labels.includes('Copy') && labels.includes('Export .md') && !labels.includes('Open'), labels.join(','));
  act(() => root.unmount());
});

// Owner Mac 2026-10-30 round 2: the composer strip only while capturing; the conversation row says TRANSCRIBING, then
// Writing the minutes…, then gives way to the one pill. A power test keeps nothing whatever ends it.
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 200 && !f(); i++) await act(async () => { await new Promise(r => setTimeout(r, 10)); }); assert.ok(f(), label); };
await provesAsync({ claim: ['v6861.scribing_visual'], id: 'v6861.d.strip_only_while_capturing_then_pill', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'ScribeStrip / ScribeStatusRow over scribeSession phases' }, async () => {
  resetScribeForTests(); resetMinutesPrefsForTests(); resetMinutesDeliveryForTests();
  let finish: () => void = () => undefined; const written = new Promise<void>(r => { finish = r; });
  configureScribe({ bridge: () => bridge, brains: () => ({}), cloudAvailable: () => false, onMinutes: async () => { await written; }, now: () => T0 });
  const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el);
  const view = () => root.render(<><div className="taui-composer-bar"><ScribeStrip now={T0 + 65_000} /></div><ul><ScribeStatusRow now={T0 + 65_000} /></ul></>);
  assert.equal(await startScribe({ origin: 'tap', title: 'Row test' }), true);
  noteScribeEvent({ type: 'scribeStarted', wallStart: T0, capSec: 10800 }); noteScribeEvent({ type: 'scribeSegment', ...seg(1, 'Dana will send the draft by Friday.') });
  await act(async () => view());
  assert.ok(el.querySelector('[data-scribe-strip="scribing"]'), 'strip while capturing');
  const row = el.querySelector('[data-scribe-status="scribing"]')!;
  assert.match(row.textContent!, /Transcribing.*Row test · 01:05 · 7 words/s); assert.ok(row.querySelector('.taui-scribe-dot'), 'with its indicator');
  await act(async () => { noteScribeEvent({ type: 'scribeStopped', reason: 'phrase', discarded: false }); });
  await until(() => scribeState().phase === 'writing', 'writing'); await act(async () => view());
  assert.equal(el.querySelector('[data-scribe-strip]'), null, 'no composer strip once capture ended');
  assert.match(el.querySelector('[data-scribe-status="writing"]')!.textContent!, /Writing the minutes/);
  finish(); await until(() => scribeState().phase === 'done', 'done'); await act(async () => view());
  assert.equal(el.querySelector('[data-scribe-status]'), null, 'the row gives way to the pill');
  assert.equal(el.querySelector('[data-scribe-strip]'), null);
  // Power test: however it ends (here a normal stop), nothing is written and the session returns to idle.
  const delivered: string[] = []; configureScribe({ onMinutes: async m => { delivered.push(m.title); } });   // titles: an earlier test's meeting may still be finishing
  const phases: string[] = []; const off = subscribeScribe(() => phases.push(scribeState().phase));
  assert.equal(await startScribe({ origin: 'tap', title: 'Power test (discarded)', discardAtEnd: true }), true);
  noteScribeEvent({ type: 'scribeStarted', wallStart: T0, capSec: 10800 }); noteScribeEvent({ type: 'scribeSegment', ...seg(1) });
  noteScribeEvent({ type: 'scribeStopped', reason: 'phrase', discarded: false });
  await until(() => scribeState().phase === 'idle', 'power test returns to idle'); off();
  // A repeated scribeStopped (two event paths) writes the minutes once.
  assert.equal(await startScribe({ origin: 'tap', title: 'Twice' }), true);
  noteScribeEvent({ type: 'scribeStarted', wallStart: T0, capSec: 10800 }); noteScribeEvent({ type: 'scribeSegment', ...seg(1) });
  noteScribeEvent({ type: 'scribeStopped', reason: 'phrase', discarded: false }); noteScribeEvent({ type: 'scribeStopped', reason: 'phrase', discarded: false });
  await until(() => scribeState().phase === 'done', 'done once'); await act(async () => { await new Promise(r => setTimeout(r, 30)); });
  assert.equal(delivered.filter(t => t === 'Twice').length, 1, 'minutes delivered once'); assert.equal(scribeState().error, null);
  assert.ok(!delivered.includes('Power test (discarded)'), 'no minutes from a power test'); assert.ok(!phases.includes('writing'));
  act(() => root.unmount());
});

await provesAsync({ claim: ['v6861.minutes_delivery'], id: 'v6861.d.full_transcript_from_minutes', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'MinutesCard Full transcript → loadTranscript → ScribePreview + Export transcript .md' }, async () => {
  resetMinutesDeliveryForTests();
  await createTranscript({ id: 'mtg-ui', title: 'Launch planning', startedAt: T0, mic: null });
  await appendSegments('mtg-ui', [seg(1, 'Dana will send the draft by Friday.'), seg(2, 'Priya mentioned the venue.')]);
  await finishTranscript('mtg-ui', { endedAt: T0 + 3600_000, reason: 'stop' });
  const record: MinutesRecord = { id: minutes.id, meetingId: 'mtg-ui', title: minutes.title, startedAt: T0, sessionId: null, projectId: 'p1', projectName: 'Meetings', fileId: 'f1', notes: null, savedAt: T0 };
  const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el);
  await act(async () => { root.render(<MinutesCard record={record} minutes={minutes} />); await new Promise(r => setTimeout(r, 50)); });
  await until(() => !!el.querySelector('[data-minutes-action="transcript"]'), 'a Full transcript button while the transcript is retained');
  const btn = el.querySelector('[data-minutes-action="transcript"]') as HTMLButtonElement;
  assert.ok(btn, 'a Full transcript button while the transcript is retained');
  await act(async () => { btn.click(); await new Promise(r => setTimeout(r, 50)); });
  const t = el.querySelector('[data-minutes-transcript]')!;
  assert.match(t.textContent!, /Full transcript/); assert.match(t.textContent!, /Dana will send the draft by Friday\./); assert.match(t.textContent!, /Priya mentioned the venue/);
  assert.ok([...t.querySelectorAll('button')].some(b => b.textContent === 'Export transcript .md'));
  assert.match(readFileSync('src/styles/73-v6861-scribe-voice.css', 'utf8'), /\.taui-minutes-transcript \.taui-scribe-pane \{ position: static;/, 'in the card the transcript is inline, not the strip popover');
  act(() => root.unmount());
});

void scribeState;
finishEvidenceSuite('v6861-scribe-ui');
