// v6.8.7.1 D4 — "Show me", mounted: MiniTAI's live view (frames from the launcher, TAI's caption labelled as his
// summary, Pause / Stop / Take over, thumbnail brings the real window forward), the proof in TAI Activity (the frame LocAI
// captured, "Captured by LocAI from the page at HH:MM:SS", checked against its recorded hash), the Activity record of a
// browser step, and voice "hold on" / "stop" through the existing owner-utterance path. Scripted launcher; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserLiveView, TAKEOVER_LINE } from '../../src/components/BrowserLiveView';
import { BrowserEvidenceFrame } from '../../src/components/BrowserEvidenceFrame';
import { browserActivityEntry } from '../../src/utils/tai/browser/browserActivity';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { clearExecution, currentExecution, publishExecution } from '../../src/utils/tai/hands/events';
import { applyHandsOwnerUtterance } from '../../src/utils/tai/hands/pilot';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let shown = 0, frameN = 0, sha = 'a'.repeat(64);
setNativeTransportForTests((async (input: RequestInfo | URL) => {
  const path = String(input);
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
  assert.match(host.querySelector('.tai-live-caption')!.textContent!, /^TAI’s summary: Opened Example$/, 'what TAI says is labelled as his summary');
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

setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.7.1 D4 Show me (scripted launcher; no Mac)');
