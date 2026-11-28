// v6.8.7.1 D4 — "Show me", mounted: MiniTAI's live view (frames from the launcher, TAI's caption labelled as his
// summary, Pause / Stop / Take over, thumbnail brings the real window forward), the proof in TAI Activity (the frame LocAI
// captured, "Captured by LocAI from the page at HH:MM:SS", checked against its recorded hash), the Activity record of a
// browser step, and voice "hold on" / "stop" through the existing owner-utterance path. Scripted launcher; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserLiveView, TAKEOVER_LINE, WINDOW_GONE_NOTE, resetBrowserLiveViewForTests } from '../../src/components/BrowserLiveView';
import { BrowserEvidenceFrame } from '../../src/components/BrowserEvidenceFrame';
import { browserActivityEntry } from '../../src/utils/tai/browser/browserActivity';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { clearExecution, currentExecution, publishExecution } from '../../src/utils/tai/hands/events';
import { applyHandsOwnerUtterance } from '../../src/utils/tai/hands/pilot';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
import { withBrowserInteract, resetBrowserInteractForTests, setTelegraphMs } from '../../src/utils/tai/browser/browserInteract';
import { withBrowser } from '../../src/utils/tai/browser/browserIntent';
import { nativeConsentArm, nativeInvoke } from '../../src/utils/tai/nativeClient';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiActivityLedger } from '../../src/components/TaiActivityLedger';
import { recordBrowserActivity } from '../../src/utils/tai/browser/browserActivity';
import { setActivityTransportForTests, activityAppend } from '../../src/utils/tai/activity/client';

const C = { claim: undefined as never };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let shown = 0, frameN = 0, sha = 'a'.repeat(64), frameMissing = false;
setNativeTransportForTests((async (input: RequestInfo | URL) => {
  const path = String(input);
  if (path.includes('/browser/frame') && frameMissing) return Response.json({ frame: null });
  if (path.includes('/browser/frame')) { frameN++; return Response.json({ frame: { frameId: `live-${Math.min(frameN, 2)}`, at: Date.now(), data: '/9j/AAAA', width: 640, height: 400, url: 'https://example.org/', title: 'Example', format: 'jpeg' } }); }
  if (path.includes('/browser/show')) { shown++; return Response.json({ shown: true }); }
  if (path.includes('/browser/evidence?')) return new Response(PNG, { headers: { 'Content-Type': 'image/png', 'X-LocAI-Sha256': sha } });
  return Response.json({});
}) as typeof fetch);
(globalThis.URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL ??= () => 'blob:locai-test';
(globalThis.URL as unknown as { revokeObjectURL: (u: string) => void }).revokeObjectURL ??= () => {};
const host = document.createElement('div'); document.body.appendChild(host);
const settle = async (ms = 0) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

await provesAsync({ ...C, id: 'v6871.d4.live_view_controls', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'BrowserLiveView ← hands/events execution view + nativeClient.browserLiveFrame / showBrowserWindow' }, async () => {
  const root = createRoot(host);
  clearExecution();
  await act(async () => root.render(<BrowserLiveView pollMs={20} />));
  assert.equal(host.querySelector('[data-tai-live-view]'), null, 'nothing shown without a browser task');
  await act(async () => { publishExecution({ taskId: 'browse-t1', environment: 'browser', state: 'working', step: 1, caption: 'Opened Example', origin: 'https://example.org', title: 'Example', goal: 'Open example.org' }); });
  await settle(80);
  const img = host.querySelector('[data-tai-live-thumb] img') as HTMLImageElement;
  assert.ok(img, 'the live frame is shown');
  assert.match(img.src, /^data:image\/jpeg;base64,/);
  assert.match(host.querySelector('.tai-live-caption')!.textContent!, /^TIA’s summary: Opened Example$/, 'what TIA says is labelled as her summary');
  await act(async () => (host.querySelector('[data-tai-live-thumb]') as HTMLButtonElement).click());
  assert.equal(shown, 1, 'clicking the thumbnail brings the real window forward');
  await act(async () => (host.querySelector('[data-tai-live-pause]') as HTMLButtonElement).click());
  assert.equal(currentExecution()?.state, 'paused');
  await act(async () => (host.querySelector('[data-tai-live-takeover]') as HTMLButtonElement).click());
  assert.equal(currentExecution()?.caption, TAKEOVER_LINE); assert.equal(shown, 2);
  await act(async () => (host.querySelector('[data-tai-live-stop]') as HTMLButtonElement).click());
  assert.equal(currentExecution()?.state, 'stopped');
  for (const b of host.querySelectorAll('[data-tai-live-view] button[aria-label]')) assert.ok(b.getAttribute('title'), 'each control has a tooltip');
  await act(async () => root.unmount());
});

await provesAsync({ ...C, id: 'v6871.d4.voice_hold_on_and_stop', evidence: ['production-behavior'], sourceRef: 'hands/pilot applyHandsOwnerUtterance → browserTask.pauseBrowserTaskForOwner' }, async () => {
  publishExecution({ taskId: 'browse-t2', environment: 'browser', state: 'working', step: 1, caption: 'Reading', origin: 'https://example.org', title: 'Example' });
  await applyHandsOwnerUtterance('hold on');
  assert.equal(currentExecution()?.state, 'paused');
  publishExecution({ taskId: 'browse-t2', state: 'working' });
  await applyHandsOwnerUtterance('stop');
  assert.equal(currentExecution()?.state, 'stopped');
});

await provesAsync({ ...C, id: 'v6871.d4.proof_is_locai_captured_and_hash_checked', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'BrowserEvidenceFrame ← nativeClient.browserEvidenceImage (X-LocAI-Sha256)' }, async () => {
  const root = createRoot(host);
  const at = new Date(2026, 10, 11, 14, 5, 9).getTime();
  await act(async () => root.render(<BrowserEvidenceFrame taskId="browse-t1" frameId="frame-0123456789abcdef" sha256={sha} capturedAt={at} title="Example" />));
  await settle(20);
  const cap = host.querySelector('[data-browser-evidence] figcaption')!.textContent!;
  assert.equal(cap, 'Captured by LocAI from the page at 14:05:09 · matches the hash recorded when it was captured');
  assert.ok(host.querySelector('[data-browser-evidence] img'));
  sha = 'b'.repeat(64);
  await act(async () => root.render(<BrowserEvidenceFrame taskId="browse-t1" frameId="frame-0123456789abcdee" sha256={'a'.repeat(64)} capturedAt={at} title="Example" />));
  await settle(20);
  assert.match(host.querySelector('[data-browser-evidence] figcaption')!.textContent!, /does NOT match the hash/);
  await act(async () => root.unmount());
});

proves({ ...C, id: 'v6871.d4.activity_record_carries_the_frame_not_tai_words', evidence: 'production-behavior', sourceRef: 'browserActivity.browserActivityEntry' }, () => {
  const frame = { frameId: 'frame-0123456789abcdef', sha256: 'c'.repeat(64), at: 1, purpose: 'outcome' as const, step: 1, url: 'https://example.org/', title: 'Example', origin: 'https://example.org', width: 1180, height: 820, bytes: 9, capturedBy: 'locai' as const };
  const e = browserActivityEntry({ taskId: 'browse-t1', step: 1, capabilityId: 'browser.open', title: 'Opened Example', taiSummary: 'Opened Example', status: 'ran', reason: 'Loaded.', goal: 'Open example.org', frame, origin: 'https://example.org', url: 'https://example.org/', pageTitle: 'Example' });
  assert.equal(e.effect, 'read'); assert.equal(e.method, 'locai-browser');
  assert.deepEqual([e.evidence!.capturedBy, e.evidence!.frameId, e.evidence!.sha256, e.evidence!.capturedAt, e.evidence!.frameUrl, e.evidence!.frameTitle], ['locai', frame.frameId, frame.sha256, 1, frame.url, 'Example']);
  assert.equal(e.evidence!.taiSummary, 'Opened Example', 'TAI\'s words are kept as his summary, separate from the proof');
  const none = browserActivityEntry({ taskId: 'browse-t1', step: 2, capabilityId: 'browser.open', title: 't', taiSummary: 's', status: 'failed', reason: 'r', goal: 'g', frame: null, frameError: 'not open', origin: '', url: '', pageTitle: '' });
  assert.equal(none.evidence!.capturedBy, null); assert.equal(none.evidence!.frameError, 'not open');
});

// v6.8.7.1.1 (Ty, Checkpoint B): the preview has a Close button; a finished task keeps its last frame and says "Done",
// never "Waiting for the page…"; a closed preview stays closed for that task when MiniTAI and the full stage switch (each
// mounts its own copy), and a new task shows it again.
await provesAsync({ ...C, id: 'v68711.live_view_close_done_and_dismissal', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'BrowserLiveView module state (last frame per task, dismissed task) shared by MiniTAI and the full stage' }, async () => {
  resetBrowserLiveViewForTests(); clearExecution();
  const mount = async () => { const el = document.createElement('div'); document.body.appendChild(el); const r = createRoot(el); await act(async () => r.render(<BrowserLiveView pollMs={20} />)); return { el, r }; };
  const mini = await mount();
  await act(async () => { publishExecution({ taskId: 'browse-c1', environment: 'browser', state: 'working', step: 1, caption: 'Reading', origin: 'https://example.org', title: 'Example' }); });
  await settle(80);
  assert.ok(mini.el.querySelector('[data-tai-live-thumb] img'), 'a live frame while working');
  const asked = frameN;
  await act(async () => { publishExecution({ taskId: 'browse-c1', state: 'done', caption: 'Answered from 2 pages' }); });
  await settle(120);
  assert.ok(frameN - asked <= 1, 'a finished task stops asking for frames');
  assert.ok(mini.el.querySelector('[data-tai-live-thumb] img'), 'the finished task keeps its last frame');
  assert.match(mini.el.querySelector('[data-tai-live-state]')!.textContent!, /^Done/);
  assert.doesNotMatch(mini.el.textContent!, /Waiting for the page/);
  assert.equal(mini.el.querySelector('[data-tai-live-stop]'), null, 'no Stop for a finished task');
  // The full stage mounts its own copy: it shows the same last frame and "Done", never "Waiting for the page…".
  await act(async () => mini.r.unmount());
  const stage = await mount();
  assert.ok(stage.el.querySelector('[data-tai-live-thumb] img'), 'the last frame survives the switch');
  assert.doesNotMatch(stage.el.textContent!, /Waiting for the page/);
  // Close: gone here, and still gone in the next copy (switching back to MiniTAI).
  const close = stage.el.querySelector('[data-tai-live-close]') as HTMLButtonElement;
  assert.ok(close && close.getAttribute('title'), 'a Close button with a tooltip');
  await act(async () => close.click());
  assert.equal(stage.el.querySelector('[data-tai-live-view]'), null, 'closed');
  await act(async () => stage.r.unmount());
  const back = await mount();
  assert.equal(back.el.querySelector('[data-tai-live-view]'), null, 'stays closed across MiniTAI ↔ full stage');
  await act(async () => { publishExecution({ taskId: 'browse-c1', state: 'done', caption: 'still done' }); });
  assert.equal(back.el.querySelector('[data-tai-live-view]'), null, 'stays closed when the same task updates');
  // A finished task that never had a frame says "Done", not "Waiting for the page…".
  frameMissing = true;
  await act(async () => { publishExecution({ taskId: 'browse-c2', environment: 'browser', state: 'done', step: 3, caption: 'Done.', origin: 'https://example.org', title: 'Example' }); });
  await settle(40);
  assert.ok(back.el.querySelector('[data-tai-live-view]'), 'a new task shows the preview again');
  assert.equal(back.el.querySelector('[data-tai-live-placeholder]')!.textContent, 'Done');
  frameMissing = false;
  await act(async () => back.r.unmount());
  resetBrowserLiveViewForTests(); clearExecution();
});

// v6.8.7.1.1 (house rule 3; Checkpoint B: Ty pressed Mini's Stop and "search this site" kept going). The button used to
// repaint the view only. Now: Mini Stop during a real step (twin LocAI Browser, telegraph delay) → the step is cancelled
// in the app, the task's approval ends in the launcher, nothing is typed or pressed, and no further act is sent.
await provesAsync({ ...C, id: 'v68711.mini_stop_stops_the_browser_task', evidence: ['mounted-ui', 'production-callsite', 'production-behavior'], sourceRef: 'BrowserLiveView Stop → browserTask.pauseBrowserTaskForOwner → browserInteract stop listener (abort the step, endInteractTask → /browser/end-task) → launcher cancels act in LocAI Browser' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1' });
  const acts: number[] = []; let endTasks = 0;
  setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.includes('/native/invoke') && typeof init?.body === 'string' && JSON.parse(init.body).op === 'act') acts.push(Date.now());
    if (path.includes('/browser/end-task')) endTasks++;
    return L.fetcher(input, init);
  }) as typeof fetch);
  resetBrowserInteractForTests(); setTelegraphMs(0);
  const brain = { source: 'qwen-local', respond: async () => 'model' } as unknown as TaiResponder;
  const tai = withBrowserInteract(withBrowser(brain));
  const turn = (text: string) => tai.respond(text, { turnIndex: 1, sessionId: 'mini-stop' } as TaiResponderContext);
  const root = createRoot(host);
  try {
    clearExecution();
    await nativeConsentArm('browser-read', { standing: true });
    await turn(`open ${fixtures.url('form-get')}`);
    await act(async () => root.render(<BrowserLiveView pollMs={50} />));
    assert.match(await turn('search this site for tolls'), /May I, for this task\?/);
    setTelegraphMs(1500);
    const run = turn('go ahead');
    const t0 = Date.now();
    while (!acts.length && Date.now() - t0 < 5000) await settle(20);
    assert.equal(acts.length, 1, 'the first step is in its telegraph delay');
    await settle(200);
    const stop = host.querySelector('[data-tai-live-stop]') as HTMLButtonElement;
    assert.ok(stop && !stop.disabled, "Mini's Stop is shown during the task");
    await act(async () => stop.click());
    const said = await run;
    assert.match(said, /^Stopped\. Nothing more was done\./, 'the running task answers Stop');
    assert.ok(endTasks >= 1, "the task's approval ended in the launcher");
    await settle(1800);   // longer than the telegraph delay: nothing happens afterwards
    assert.equal(acts.length, 1, 'no further act after Stop');
    assert.ok(!fixtures.hits.includes('/search'), 'nothing was pressed');
    const field = (await nativeInvoke<{ elements: Array<{ name: string; value?: string }> }>('browser', 'browser', 'observe')).result.elements.find(e => /^Search this site/.test(e.name));
    assert.equal(field?.value ?? '', '', 'nothing was typed');
    assert.equal(currentExecution()?.state, 'stopped');
  } finally { await act(async () => root.unmount()); setTelegraphMs(0); resetBrowserInteractForTests(); setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

// v6.8.7.1.3 (Ty, Checkpoint B smoke 3): after a pause, Pause becomes Play; Play resumes with the same words as voice
// ("go ahead", sent by the host as the owner's turn) and the search finishes. Twin LocAI Browser, scripted launcher.
await provesAsync({ ...C, id: 'v68713.pause_becomes_play_and_resumes', evidence: ['mounted-ui', 'production-callsite', 'production-behavior'], sourceRef: 'BrowserLiveView Pause → pauseBrowserTaskForOwner → browserInteract paused; Play (browserInteractResumable) → onResume → "go ahead" → runSearch' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1' });
  setNativeTransportForTests(L.fetcher);
  resetBrowserInteractForTests(); setTelegraphMs(0);
  const brain = { source: 'qwen-local', respond: async () => 'model' } as unknown as TaiResponder;
  const tai = withBrowserInteract(withBrowser(brain));
  const turn = (text: string) => tai.respond(text, { turnIndex: 1, sessionId: 'mini-resume' } as TaiResponderContext);
  let resumed: Promise<string> | null = null;
  const root = createRoot(host);
  try {
    clearExecution();
    await nativeConsentArm('browser-read', { standing: true });
    await turn(`open ${fixtures.url('form-get')}`);
    await act(async () => root.render(<BrowserLiveView pollMs={50} onResume={() => { resumed = turn('go ahead'); }} />));
    assert.match(await turn('search within the page for a specific reference to a bridge'), /type “bridge” into .*May I, for this task\?/, "Ty's wording is a site search");
    await settle(50);
    assert.equal(host.querySelector('[data-tai-live-resume]'), null, 'no Play before a pause');
    await act(async () => (host.querySelector('[data-tai-live-pause]') as HTMLButtonElement).click());
    assert.equal(currentExecution()?.state, 'paused');
    const play = host.querySelector('[data-tai-live-resume]') as HTMLButtonElement;
    assert.ok(play && play.getAttribute('title'), 'Pause became Play, with a tooltip');
    assert.equal(host.querySelector('[data-tai-live-pause]'), null);
    await act(async () => play.click());
    assert.ok(resumed, 'Play sends "go ahead" through the host');
    assert.match(await resumed!, /^Done\. I searched .* for “bridge”/, 'the task resumed and finished');
    assert.ok(fixtures.hits.some(h => h.startsWith('/search')), 'the search was pressed after Play');
  } finally { await act(async () => root.unmount()); resetBrowserInteractForTests(); setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

// v6.8.7.1.3 (Ty, Checkpoint B smoke 1): clicking the picture did nothing visible when LocAI Browser had already quit.
await provesAsync({ ...C, id: 'v68713.thumbnail_says_when_the_window_is_gone', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'BrowserLiveView thumbnail → nativeClient.showBrowserWindow (launcher /browser/show {shown:false}) → note' }, async () => {
  let gone = true;
  setNativeTransportForTests((async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path.includes('/browser/frame')) return Response.json({ frame: { frameId: 'live-x', at: Date.now(), data: '/9j/AAAA', width: 640, height: 400, url: 'https://example.org/', title: 'Example', format: 'jpeg' } });
    if (path.includes('/browser/show')) return Response.json(gone ? { shown: false, reason: 'no-window' } : { shown: true, reason: 'shown' });
    return Response.json({});
  }) as typeof fetch);
  resetBrowserLiveViewForTests(); clearExecution();
  const root = createRoot(host);
  try {
    await act(async () => root.render(<BrowserLiveView pollMs={50} />));
    await act(async () => { publishExecution({ taskId: 'browse-gone', environment: 'browser', state: 'done', step: 2, caption: 'Done.', origin: 'https://example.org', title: 'Example' }); });
    await settle(60);
    await act(async () => (host.querySelector('[data-tai-live-thumb]') as HTMLButtonElement).click()); await settle(20);
    assert.equal(host.querySelector('[data-tai-live-note]')?.textContent, WINDOW_GONE_NOTE, 'says the window is closed and will open again');
    gone = false;
    await act(async () => (host.querySelector('[data-tai-live-thumb]') as HTMLButtonElement).click()); await settle(20);
    assert.equal(host.querySelector('[data-tai-live-note]'), null, 'no note when the window came forward');
  } finally { await act(async () => root.unmount()); resetBrowserLiveViewForTests(); clearExecution(); setNativeTransportForTests(null); }
});

// v6.8.7.1.1 (Ty, Checkpoint B: "Opened Apple" stayed "Checking…" in TAI Activity). A browser Read step with a frame
// LocAI captured resolves at once to a final outcome; and no outcome stays "Checking…" past the fixed deadline.
await provesAsync({ ...C, id: 'v68711.activity_read_step_resolves', evidence: ['mounted-ui', 'production-callsite', 'production-behavior'], sourceRef: 'recordBrowserActivity → activityAppend + activityEvent(verification) → activity.mjs; TaiActivityLedger CHECKING_DEADLINE_MS' }, async () => {
  const realFetch = globalThis.fetch, realNow = Date.now;
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k] });
  const server = createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
    if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  setActivityTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el);
  try {
    const at = realNow();
    const frame = { frameId: 'frame-00aa11bb22cc33dd', sha256: 'd'.repeat(64), at, purpose: 'outcome' as const, step: 1, url: 'https://www.apple.com/', title: 'Apple', origin: 'https://www.apple.com', width: 1180, height: 820, bytes: 9, capturedBy: 'locai' as const };
    const opened = await recordBrowserActivity({ taskId: 'browse-apple', step: 1, capabilityId: 'browser.open', title: 'Opened Apple', taiSummary: 'Opened Apple', status: 'ran', reason: 'Loaded.', goal: 'Open apple.com', frame, origin: 'https://www.apple.com', url: 'https://www.apple.com/', pageTitle: 'Apple' }, 'done');
    assert.ok(opened, 'recorded');
    const waiting = await activityAppend({ id: 'act-still-checking', capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran',
      why: { turnId: 't', sessionId: 's', paraphrase: 'Save', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'TAI Save to Notes', module: 'shortcuts' }, approval: { policy: 'free', by: 'policy', at: at, what: 'text' },
      inputs: 'text', verification: { spec: 'notes.read · text-match', channel: 'independent' }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [] });
    await act(async () => root.render(<TaiActivityLedger />)); await settle(100);
    const chip = (id: string) => el.querySelector(`[data-tai-activity-entry="${id}"] [data-tai-activity-outcome]`)?.textContent;
    // v6.8.8.3 Gate C: a read that ran carries no outcome chip at all (neither Checking… nor Verified); the record itself still resolved at once.
    assert.equal(chip(opened!), undefined, 'a Read step shows no outcome chip');
    // v6.8.8.3 corrective G2: a row opens the inspector; the full detail is the Receipt popover.
    const receiptOf = async (id: string) => {
      await act(async () => (el.querySelector(`[data-tai-activity-entry="${id}"] .tai-activity-summary`) as HTMLButtonElement).click());
      await act(async () => (el.querySelector('[data-tai-activity-receipt]') as HTMLButtonElement).click());
      return el.querySelector(`[data-tai-activity-detail="${id}"]`)!.textContent!;
    };
    const closeReceipt = () => act(async () => (el.querySelector('[data-tai-activity-receipt-popover] button[aria-label="Close"]') as HTMLButtonElement).click());
    const readDetail = await receiptOf(opened!); await closeReceipt();
    assert.match(readDetail, /evidence frame-00aa11bb22cc33dd/, 'the detail still names LocAI\'s own frame as the evidence'); assert.doesNotMatch(readDetail, /Unverified · no verifier/);
    assert.equal(chip(waiting.id), 'Checking…', 'a fresh check is still Checking…');
    // Two minutes later with nothing written, it is no longer "Checking…".
    Date.now = () => realNow() + 2 * 60_000 + 1000;
    await activityAppend({ id: 'act-nudge', capabilityId: 'shortcut:x', title: 'x', method: 'shortcut', effect: 'spend', status: 'refused', reason: 'r', why: { turnId: null, sessionId: null, paraphrase: 'x', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'x', module: 'shortcuts' }, approval: null, inputs: '', verification: { spec: null, channel: null }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [] });
    await settle(100);
    assert.equal(chip(waiting.id), 'Uncertain · check it', 'no outcome stays Checking… past the deadline');
    assert.match(await receiptOf(waiting.id), /no outcome was recorded within two minutes\./); await closeReceipt();
    assert.equal(chip(opened!), undefined, 'and still none after the deadline: a read is never Uncertain');
  } finally { Date.now = realNow; await act(async () => root.unmount()); setActivityTransportForTests(null); services.shutdown(); await services.tai?.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
});

setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.7.1 D4 Show me (scripted launcher; no Mac)');
