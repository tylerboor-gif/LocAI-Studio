import { realtimeToolsProblem, type RealtimeToolDeclaration } from '../../../scripts/tai-native/realtime-tools.mjs';   // v6.8.8.10 s3 (Gate B3)
/**
 * v6.8.3 Gate B — xAI Grok Voice (Realtime) wire contract, as supplied by the owner (2026-10-10 speech-to-speech
 * guide) and the official docs. Pure: no sockets, no audio, no timers.
 *
 * xAI is OpenAI-Realtime-compatible but NOT event-for-event identical:
 *   · input transcription arrives as `conversation.item.input_audio_transcription.updated` — CUMULATIVE (it may
 *     correct earlier text), never an incremental `.delta`; it is emitted only when transcription is enabled;
 *   · `conversation.item.done`, `…transcription.failed/.segment`, `rate_limits.updated` and
 *     `output_audio_buffer.*` are not emitted over WebSocket;
 *   · the client event `output_audio_buffer.clear` is WebRTC/SIP-only and is never sent here — local playback is
 *     cleared locally and the in-flight response is cancelled with `response.cancel`;
 *   · audio deltas may be named `response.output_audio.delta` or `response.audio.delta`.
 */
export const XAI_REALTIME_URL = 'wss://api.x.ai/v1/realtime';
/** Pinned for reproducible qualification; `grok-voice-latest` is documented as an alias of this model. v6.8.8.11 s3 [Ty, 12-22]:
 *  from `grok-voice-think-fast-2.0`; xAI's docs that day: the same endpoint, session parameters, events and price ($0.08 a minute). */
export const XAI_VOICE_MODEL = 'grok-voice-3.0';
export const XAI_SAMPLE_RATE = 24000;

export type XaiServerHandling = 'handled' | 'ignored-known' | 'not-emitted-by-xai';
/** Every server event type LocAI recognizes, and what it does with it. Anything else is counted as unexpected. */
export const XAI_SERVER_EVENTS: Record<string, XaiServerHandling> = {
  'session.created': 'handled',
  'session.updated': 'handled',
  'conversation.created': 'handled',
  'input_audio_buffer.speech_started': 'handled',
  'input_audio_buffer.speech_stopped': 'ignored-known',
  'input_audio_buffer.committed': 'ignored-known',
  'input_audio_buffer.cleared': 'ignored-known',
  'conversation.item.created': 'ignored-known',
  'conversation.item.added': 'ignored-known',
  'conversation.item.input_audio_transcription.updated': 'handled',
  'conversation.item.input_audio_transcription.completed': 'handled',
  'response.created': 'handled',
  'response.output_item.added': 'ignored-known',
  'response.output_item.done': 'ignored-known',
  'response.content_part.added': 'ignored-known',
  'response.content_part.done': 'ignored-known',
  'response.output_audio.delta': 'handled',
  'response.audio.delta': 'handled',
  'response.output_audio.done': 'ignored-known',
  'response.audio.done': 'ignored-known',
  'response.output_audio_transcript.delta': 'handled',
  'response.audio_transcript.delta': 'handled',
  'response.output_audio_transcript.done': 'handled',
  'response.audio_transcript.done': 'handled',
  'response.function_call_arguments.delta': 'ignored-known',   // v6.8.8.10 s3 (B3): the whole call is read on .done
  'response.function_call_arguments.done': 'handled',
  'response.done': 'handled',
  error: 'handled',
  // OpenAI events xAI documents as not emitted on WebSocket; seeing one is recorded, never relied on.
  'conversation.item.done': 'not-emitted-by-xai',
  'conversation.item.input_audio_transcription.delta': 'not-emitted-by-xai',
  'conversation.item.input_audio_transcription.failed': 'not-emitted-by-xai',
  'conversation.item.input_audio_transcription.segment': 'not-emitted-by-xai',
  'output_audio_buffer.started': 'not-emitted-by-xai',
  'output_audio_buffer.stopped': 'not-emitted-by-xai',
  'output_audio_buffer.cleared': 'not-emitted-by-xai',
  'rate_limits.updated': 'not-emitted-by-xai',
};

/** Client events this adapter may send. Notably absent: output_audio_buffer.clear, conversation.item.truncate (unverified), tools. */
export const XAI_CLIENT_EVENTS = ['session.update', 'input_audio_buffer.append', 'conversation.item.create', 'response.create', 'response.cancel'] as const;
export type XaiClientEvent = (typeof XAI_CLIENT_EVENTS)[number];

/** v6.8.8.10 s3 (Gate B3): her tools as xAI's session takes them (client functions), from the bridge's declarations; the
 *  names are checked against the one list (realtime-tools.mjs). Empty while his Tools in cloud voice sessions switch is off. Pure. */
export function xaiTools(tools: ReadonlyArray<RealtimeToolDeclaration>): Array<{ type: 'function'; name: string; description: string; parameters: Record<string, unknown> }> {
  const problem = tools.length ? realtimeToolsProblem(tools) : null;
  if (problem) throw new Error(`Grok tools: ${problem}`);
  return tools.map(t => ({ type: 'function' as const, name: t.name, description: t.description, parameters: t.parameters as Record<string, unknown> }));
}
export function sessionUpdate(opts: { voice: string; instructions: string; transcribeInput: boolean; tools?: ReadonlyArray<RealtimeToolDeclaration> }) {
  return {
    type: 'session.update' as const,
    session: {
      voice: opts.voice,
      instructions: opts.instructions,
      turn_detection: { type: 'server_vad' },
      /* v6.8.3 — no server-side tools (web/X/collections/MCP). v6.8.8.10 s3 (B3): her own tools as client functions, only
         when his Tools in cloud voice sessions switch is on and the session's consent names them; LocAI runs each call. */
      tools: xaiTools(opts.tools ?? []),
      audio: {
        input: { format: { type: 'audio/pcm', rate: XAI_SAMPLE_RATE }, transport: 'json', ...(opts.transcribeInput ? { transcription: { model: 'grok-transcribe' } } : {}) },
        output: { format: { type: 'audio/pcm', rate: XAI_SAMPLE_RATE }, transport: 'json' },
      },
    },
  };
}

/* v6.8.5 M2: TIA's instructions come from the single persona (persona.ts), rendered realtime-voice for Grok. */

/** PCM16 little-endian ⇄ base64 (JSON transport). Never base64 float audio. */
export function pcm16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function base64ToPcm16(b64: string): Int16Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
}
export const pcm16DurationMs = (samples: number, rate = XAI_SAMPLE_RATE) => (samples / rate) * 1000;

/**
 * Without word timestamps the heard boundary of streamed provider audio is an ESTIMATE: the transcript prefix
 * proportional to audio actually played, cut back to a word boundary. Recorded as `proportional-estimate`.
 */
export function proportionalHeard(transcript: string, playedMs: number, receivedMs: number): string {
  if (!transcript || playedMs <= 0 || receivedMs <= 0) return '';
  if (playedMs >= receivedMs) return transcript;
  const cut = Math.floor((transcript.length * playedMs) / receivedMs);
  const prefix = transcript.slice(0, cut);
  const lastSpace = prefix.lastIndexOf(' ');
  return lastSpace > 0 ? prefix.slice(0, lastSpace) : '';
}
