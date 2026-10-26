import '../support/setup';
import { strict as assert } from 'node:assert';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { armAmbient, getAmbient, noteAmbientEngagement, resetAmbientForTests } from '../../src/utils/tai/ambient/ambient';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { TaiTurnV1, TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { horizonStateFor } from '../../src/components/tai/horizon/useTaiHorizon';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const pause = () => new Promise(r => setTimeout(r, 5));
async function until(f: () => boolean) { for (let i = 0; i < 400; i++) { if (f()) return; await pause(); } throw new Error('Timed out waiting for adapter'); }

for (const streaming of [false, true]) {
await provesAsync({ claim: undefined as never, id: `v6854.ambient.native_playback_context_and_revocation.${streaming ? 'streaming' : 'complete'}`, evidence: ['production-behavior', 'production-callsite'], sourceRef: 'Apple adapter + real session controller; scripted native events, real consent client; no microphone or acoustic claim' }, async () => {
  resetAmbientForTests();
  setNativeTransportForTests((async () => Response.json({ ok: true, consentRef: 'consent-ambient-1234', expiresAt: Date.now() + 120000 })) as typeof fetch);
  await armAmbient();
  let push: (e: HelperEvent) => void = () => {};
  const commands: Array<Record<string, unknown>> = [];
  const history: Array<readonly TaiTurnV1[]> = [], origins: unknown[] = [];
  const bridge: SpeechBridge = {
    get: async () => ({ ok: true, status: 200, body: {} }),
    post: async (path, body) => {
      const b = (body ?? {}) as Record<string, unknown>;
      if (path.endsWith('/command')) commands.push(b);
      if (b.cmd === 'hello') queueMicrotask(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }));
      if (b.cmd === 'start') queueMicrotask(() => push({ type: 'micStarted' }));
      if (b.cmd === 'speak') queueMicrotask(() => push({ type: 'ttsStarted', utteranceId: b.utteranceId }));
      return { ok: true, status: 200, body: {} };
    },
    events: async (fn, signal) => { push = fn; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
  };
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder: {
    source: 'fixture', model: 'local-test', streaming, respond: async (_text, context) => { history.push(context.history ?? []); origins.push(context.origin); if (streaming) context.onText?.('A complete local answer.'); return 'A complete local answer.'; },
  } }) } });
  try {
    await c.start('apple-local');
    assert.equal(commands.filter(b => b.cmd === 'start').length, 1);
    assert.ok(commands.find(b => b.cmd === 'start')?.ambient);
    push({ type: 'ambientEngagement', engaged: true, reason: 'wake', epoch: 1 });
    await until(() => commands.filter(b => b.cmd === 'speak').length === 1);
    const acknowledgment = commands.find(b => b.cmd === 'speak')!;
    assert.equal(acknowledgment.text, "What's up?");
    assert.equal(acknowledgment.ambientTurnId, undefined, 'acknowledgment cannot complete the actual question');
    assert.equal(history.length, 0, 'built-in acknowledgment makes no model call');
    push({ type: 'ambientEngagement', engaged: true, reason: 'wake', epoch: 1 });
    push({ type: 'final', turnId: 'ambient-u1', text: 'Question 1', ambient: true });
    await pause();
    assert.equal(history.length, 0, 'question waits for actual acknowledgment playback');
    assert.equal(commands.filter(b => b.cmd === 'speak').length, 1, 'duplicate state cannot replay the acknowledgment');
    push({ type: 'ttsEnded', utteranceId: acknowledgment.utteranceId, completed: true, heardText: "What's up?", heardMs: 200 });
    assert.equal(getAmbient().engaged, true);
    assert.equal(horizonStateFor('listening', getAmbient().armed && !getAmbient().engaged), 'listening');
    for (let i = 1; i <= 3; i++) {
      push({ type: 'final', turnId: `ambient-u${i}`, text: `Question ${i}`, ambient: true, engagedFollowUp: i > 1 });
      await until(() => commands.filter(b => b.cmd === 'speak').length === i + 1);
      const speech = commands.filter(b => b.cmd === 'speak').at(-1)!;
      assert.equal(speech.ambientTurnId, `ambient-u${i}`);
      assert.equal(commands.filter(b => b.cmd === 'replyEnd').length, i - 1, 'text completion and ttsStarted cannot open follow-up');
      push({ type: 'ttsEnded', utteranceId: speech.utteranceId, completed: true, heardText: speech.text, heardMs: 100 });
      await until(() => commands.filter(b => b.cmd === 'replyEnd').length === i);
      assert.equal(commands.filter(b => b.cmd === 'replyEnd').at(-1)?.ambientTurnId, `ambient-u${i}`);
    }
    assert.deepEqual(origins, ['ambient-wake', 'ambient-follow-up', 'ambient-follow-up']);
    assert.ok(history[2].some(t => t.role === 'user' && t.text === 'Question 1'), 'follow-ups retain the same conversation');
    const users = c.getSnapshot().turns.filter(t => t.role === 'user') as TaiUserTurnV1[];
    assert.equal(users.length, 3);
    assert.equal(users[2].transcriptionReceipt?.origin, 'ambient-follow-up');
    assert.equal(users[2].transcriptionReceipt?.nativeAmbientAuthorized, true);
    push({ type: 'ambientEngagement', engaged: false });
    assert.equal(horizonStateFor('listening', getAmbient().armed && !getAmbient().engaged), 'ambient');
    assert.equal(commands.filter(b => b.cmd === 'start').length, 1, 'visual transitions create no new capture');
    push({ type: 'ambientEngagement', engaged: true, reason: 'wake', epoch: 3 });
    await until(() => commands.filter(b => b.cmd === 'speak').length === 5);
    push({ type: 'ambientEngagement', engaged: true, reason: 'wake', epoch: 1 });
    push({ type: 'final', turnId: 'ambient-u4', text: 'Cancelled question', ambient: true });
    await c.stop();
    await pause();
    assert.equal(history.length, 3, 'Stop during acknowledgment prevents the queued model request');
    assert.equal(commands.filter(b => b.cmd === 'speak').length, 5, 'older epochs cannot replay the cue');
    noteAmbientEngagement(false);
    push({ type: 'ambientEngagement', engaged: true });
    assert.equal(getAmbient().engaged, false, 'stale native stream cannot revive engagement after Stop');
  } finally { await c.stop(); resetAmbientForTests(); setNativeTransportForTests(null); }
});
}
finishEvidenceSuite('v6.8.5.4 bounded ambient continuation — scripted native facts, not Mac acceptance');
