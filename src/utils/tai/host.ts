/**
 * v6.8.3 Gate C — build a TAI Session Controller with the v6.8.3 transports. Host-agnostic: the caller injects
 * the observer (Test Lab passes testLabObserver(); v6.9 Welcome will pass its own) and the xAI credential source.
 * The credential is used only by the loopback secret broker request; it never reaches TAI components or a socket.
 */
import { TaiSessionController } from './sessionController';
import type { TaiSessionEvent, TaiSessionMode, TaiSessionV1 } from './sessionProtocol';
import type { TaiVoiceAdapter } from './voiceAdapter';
import { createFixtureAdapter } from './fixtureAdapter';
import { createAppleSpeechAdapter } from './appleSpeechAdapter';
import { createXaiRealtimeAdapter, launcherBrokerStatus, launcherSecretMinter } from './xaiRealtimeAdapter';
import { createBrowserAudio } from './browserAudio';
import { recordVoiceReceipt } from './voiceReceipt';
import { createQwenResponder } from './qwenResponder';
import { createQwenConductor } from './qwenConductor';
import type { EvidenceContext } from '../governor/evidence';

export const TRANSPORT_ORDER: TaiSessionMode[] = ['text', 'qwen-local', 'xai-realtime', 'apple-local', 'fixture'];
export const TRANSPORT_LABEL: Record<TaiSessionMode, string> = { text: 'Type only', fixture: 'Rehearsal (no audio)', 'apple-local': 'Apple voice · fixture dialogue', 'qwen-local': 'Local Qwen + Apple voice', 'xai-realtime': 'Grok voice · paid' };

export function createTaiController(opts: { observe?: (e: TaiSessionEvent, s: TaiSessionV1) => void; getXaiApiKey?: () => string | undefined; getEvidenceContext?: () => EvidenceContext }) {
  const factories: Partial<Record<TaiSessionMode, () => TaiVoiceAdapter>> = {
    fixture: () => createFixtureAdapter(),
    'apple-local': () => createAppleSpeechAdapter(),
    'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', responder: opts.getEvidenceContext ? createQwenConductor({ getEvidenceContext: opts.getEvidenceContext }) : createQwenResponder() }),
    'xai-realtime': () => createXaiRealtimeAdapter({
      mintSecret: launcherSecretMinter(opts.getXaiApiKey),
      brokerStatus: launcherBrokerStatus(() => !!opts.getXaiApiKey?.()),
      socket: (url, protocols) => new WebSocket(url, protocols) as unknown as import('./xaiRealtimeAdapter').MinimalSocket,
      audio: createBrowserAudio(),
    }),
  };
  return new TaiSessionController({ adapters: factories, observe: opts.observe, onClosed: recordVoiceReceipt });
}
