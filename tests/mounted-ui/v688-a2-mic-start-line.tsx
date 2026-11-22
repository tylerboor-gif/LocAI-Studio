// v6.8.8 Gate A2 (A2-5) — a mic start that cannot start says why, where Ty pressed. On 11-22 Mini TIA's mic showed a
// start and went back to resting every time (a typed start worked: the same controller.start, connect and responder with
// capture off, so the failure was at the microphone). Mini TIA showed only a muted settle. Now the controller's error (its
// own message, one bounded line) is shown by the mic control in Mini TIA, a start the host could not make is shown the
// same way, and a start that failed before the microphone ever started is one row in TIA Activity (codes and numbers plus
// that line), written by the host's controller observer (here the same observer function, wired as the host wires it).
// Real controller and reducer, real TaiCompanion; fake adapter and fake Activity transport. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCompanion, __resetTaiSessionForTests, micStartLine, MIC_START_LINE_MAX } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import type { TaiConversationProps } from '../../src/components/tai/TaiConversation';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiVoiceAdapter, TaiAdapterConnectContext } from '../../src/utils/tai/voiceAdapter';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { VOICE_START_CAPABILITY, __resetVoiceStartFailureForTests, observeVoiceStartFailure } from '../../src/utils/tai/voiceStartFailure';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
setStandingTransportForTests((async () => ok({}, 404)) as typeof fetch);
setNativeTransportForTests((async () => ok({ capabilities: [] })) as typeof fetch);
globalThis.fetch = (async () => ok({}, 404)) as typeof fetch;
const appended: Array<Record<string, unknown>> = [];
setActivityTransportForTests((async (url: string, init?: RequestInit) => {
  if (String(url).endsWith('/append') && init?.body) { const entry = JSON.parse(String(init.body)).entry; appended.push(entry); return ok({ entry: { ...entry, outcome: null, outcomeReason: null, evidenceRefs: [], events: [] } }); }
  return ok({ entries: [] });
}) as typeof fetch);
const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

/** A local voice option whose microphone cannot start (the 11-22 shape: connect works, the microphone does not). */
const MIC_FAIL = 'The microphone could not start: LocAI Voice reported input-not-bound for the chosen input.\nChoose another microphone or System default, then start again.';
function adapter(o: { failCapture: string | null }): TaiVoiceAdapter {
  let ctx!: TaiAdapterConnectContext;
  return { mode: 'qwen-local', label: 'fixture', capabilities: { capture: true, playback: true, responder: 'qwen-local', remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: true, onDevice: true, bargeIn: 'natural' },
    disclosure: { egress: 'none', billing: 'Local', privacy: 'Local', ratePerMinuteUsd: null, rateSource: null, rateAsOf: null },
    async availability() { return { available: true }; }, async voices() { return []; },
    async connect(c) { ctx = c; c.sink.emit({ type: 'session.connected', at: Date.now() }); },
    async startCapture() { if (o.failCapture) throw new Error(o.failCapture); ctx.sink.emit({ type: 'mic.started', at: Date.now() }); },
    async stopCapture() {}, async sendText() {}, async interrupt() {}, async stop() {}, dispose() {} } as TaiVoiceAdapter;
}
const conversation = (session: TaiSessionV1): TaiConversationProps => ({ session, transports: [], voices: {}, voiceIds: {}, onVoice: () => {}, onLoadVoices: () => {}, onStart: () => {}, onStop: () => {}, onInterrupt: () => {}, composer: null });

await provesAsync({ claim: 'v688.a2.mic_start_says_why', id: 'v688.a2.mini_tia_shows_why_the_mic_did_not_start', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiSessionController.start (dispatch error) → TaiCompanion dock [data-tai-dock-start-error] (micStartLine, micStartError); controller observe → voiceStartFailure.observeVoiceStartFailure → activity/client append' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests(); __resetVoiceStartFailureForTests(); appended.length = 0;
  const failing = { failCapture: MIC_FAIL as string | null };
  const c = new TaiSessionController({ adapters: { 'qwen-local': () => adapter(failing) }, observe: (e, s) => observeVoiceStartFailure(e, s) });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  let hostError = '';
  const render = () => act(async () => { root.render(<TaiCompanion active selected={false} stageVisible={false} webgl={false} micStartError={hostError} conversation={conversation(c.getSnapshot())} />); });
  const line = () => host.querySelector('[data-tai-dock] [data-tai-dock-start-error]');
  try {
    await render(); await settle();
    assert.ok(host.querySelector('[data-tai-dock]'), 'TIA rests as the Mini');
    assert.equal(host.querySelector('[data-tai-dock]')!.getAttribute('aria-label'), 'TIA docked', 'she reads TIA (decision 6)');
    assert.equal(line(), null, 'nothing to say before a start');
    // Ty presses the mic: the session starts, connects, and the microphone does not start.
    await c.start('qwen-local'); await render(); await settle();
    const s = c.getSnapshot();
    assert.ok(['stopped', 'error'].includes(s.state), `back to resting (${s.state})`); assert.equal(s.microphoneStartedAt, undefined, 'the microphone never started');
    assert.ok(line(), 'one line by the mic control says why');
    assert.equal(line()!.getAttribute('role'), 'alert');
    assert.equal(line()!.textContent, MIC_FAIL.replace(/\s+/g, ' '), 'the error’s own message, on one line');
    assert.equal(host.querySelectorAll('[data-tai-dock-start-error]').length, 1);
    // ... and one row in TIA Activity: the short line, codes and numbers, nothing Ty said.
    assert.equal(appended.length, 1, 'one Activity row');
    const row = appended[0] as { id: string; capabilityId: string; status: string; effect: string; reason: string; why: { sessionId: string; turnId: null }; evidence: Record<string, unknown> };
    assert.match(row.id, /^act-[a-z0-9-]{4,80}$/, 'an id the ledger accepts');
    assert.equal(row.capabilityId, VOICE_START_CAPABILITY); assert.equal(row.status, 'failed'); assert.equal(row.effect, 'read');
    assert.equal(row.reason, line()!.textContent); assert.equal(row.why.sessionId, s.sessionId); assert.equal(row.why.turnId, null);
    assert.equal(row.evidence.micStarted, false); assert.equal(row.evidence.connected, true); assert.equal(row.evidence.mode, 'qwen-local');
    assert.equal(typeof row.evidence.msToError, 'number'); assert.equal(typeof row.evidence.errorCode, 'string');
    await render(); await settle();
    assert.equal(appended.length, 1, 'recorded once, not on every render');
    // A long message stays one bounded line.
    failing.failCapture = `The microphone could not start. ${'Core Audio said no. '.repeat(30)}`;
    await c.start('qwen-local'); await render(); await settle();
    assert.ok(line()!.textContent!.length <= MIC_START_LINE_MAX, `bounded (${line()!.textContent!.length})`); assert.match(line()!.textContent!, /…$/);
    assert.equal(appended.length, 2, 'a second failed start is its own row');
    // A start that works clears the line; nothing more is recorded.
    failing.failCapture = null;
    await c.start('qwen-local'); await render(); await settle();
    assert.equal(c.getSnapshot().captureActive, true); assert.equal(line(), null, 'a working start leaves no line');
    // The mic turned on in a typed session could not start (the host's own message, onVoiceOn): the same one line.
    hostError = 'The microphone is already in use by another app.'; await render(); await settle();
    assert.equal(line()!.textContent, 'The microphone is already in use by another app.');
    assert.equal(appended.length, 2, 'a live session is not a failed start; Activity unchanged');
    hostError = ''; await render(); await settle();
    assert.equal(line(), null);
  } finally { await act(async () => root.unmount()); host.remove(); await c.stop(); __resetTaiSessionForTests(); __resetTaiDockForTests(); }
  // No conversation, or a typed one: nothing to say.
  assert.equal(micStartLine(undefined), null);
});

finishEvidenceSuite('v6.8.8 Gate A2 (A2-5) — a mic start that cannot start says why: Mini TIA and TIA Activity');
