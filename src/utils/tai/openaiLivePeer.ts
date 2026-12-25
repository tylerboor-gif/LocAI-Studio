// ── openaiLivePeer.ts (v6.8.8.13 session 5, Gate B2) — the browser's end of a GPT Live conversation ──
// One WebRTC connection: her voice comes in on an audio track, his goes out on another, and everything said about the
// conversation goes through one data channel. The outgoing track exists from the start and is silent: his microphone is
// joined to it when it is allowed, and taken off again. That way the offer never changes, no permission is asked before the
// session exists, and a conversation held by typing has the steady audio Live's clock runs on.
// Nothing here knows OpenAI's events, a key or a price (openaiLiveAdapter.ts). Nothing is opened until `offer()`.
import { abortable } from './abortable';

export type MicrophoneAnswer = 'granted' | 'denied' | 'unavailable';
export interface LivePeer {
  /** The offer for the launcher to post. */ offer(): Promise<string>;
  /** Takes the answer; done when the connection and its channel are open. */ accept(answer: string, signal: AbortSignal): Promise<void>;
  /** False when the channel is not open: nothing was sent. */ send(event: Record<string, unknown>): boolean;
  /** The largest message the other side takes, in bytes. */ messageMax(): number;
  microphoneOn(o: { signal: AbortSignal; onPermission?: () => void }): Promise<MicrophoneAnswer>;
  microphoneOff(): void;
  /** Her voice, here: off at once, whatever is still arriving. */ mute(on: boolean): void;
  onEvent(f: (event: Record<string, unknown>) => void): void;
  /** The connection was lost, or the microphone went away. Never called after `close()`. */ onLost(f: (what: 'connection' | 'microphone') => void): void;
  close(): void;
}
/** WebRTC's default when the other side names no limit. */
const MESSAGE_MAX = 64 * 1024;

export function createLivePeer(channelName: string): LivePeer {
  let peer: RTCPeerConnection | null = null, channel: RTCDataChannel | null = null, context: AudioContext | null = null, out: MediaStreamAudioDestinationNode | null = null;
  let mic: MediaStream | null = null, micNode: MediaStreamAudioSourceNode | null = null, micTry = 0, her: HTMLAudioElement | null = null, closed = false, muted = false;
  let onEvent: (e: Record<string, unknown>) => void = () => {}, onLost: (what: 'connection' | 'microphone') => void = () => {}, watch: (() => void) | null = null;
  const lost = (what: 'connection' | 'microphone') => { if (!closed) onLost(what); };
  const self: LivePeer = {
    async offer() {
      if (peer || closed) throw new Error('This connection was already used.');
      if (typeof RTCPeerConnection === 'undefined' || typeof AudioContext === 'undefined') throw new Error('This browser has no WebRTC, which GPT Live needs.');
      peer = new RTCPeerConnection();
      context = new AudioContext(); out = context.createMediaStreamDestination();
      if (context.state === 'suspended') void context.resume().catch(() => undefined);
      peer.addTrack(out.stream.getAudioTracks()[0]!, out.stream);
      peer.ontrack = e => { her ??= Object.assign(new Audio(), { autoplay: true }); her.muted = muted; her.srcObject = e.streams[0] ?? new MediaStream([e.track]); void her.play().catch(() => undefined); };
      peer.onconnectionstatechange = () => { watch?.(); if (peer?.connectionState === 'failed' || peer?.connectionState === 'closed') lost('connection'); };
      channel = peer.createDataChannel(channelName);
      channel.onopen = () => watch?.();
      channel.onclose = () => { watch?.(); lost('connection'); };
      channel.onmessage = m => { let e: unknown; try { e = JSON.parse(String(m.data)); } catch { return; } if (!closed && e && typeof e === 'object' && !Array.isArray(e)) onEvent(e as Record<string, unknown>); };
      await peer.setLocalDescription(await peer.createOffer());
      const sdp = peer.localDescription?.sdp;
      if (!sdp) throw new Error('The browser made no WebRTC offer.');
      return sdp;
    },
    async accept(answer, signal) {
      const p = peer, ch = channel;
      if (!p || !ch || closed) throw new Error('The connection was closed.');
      await abortable(p.setRemoteDescription({ type: 'answer', sdp: answer }), signal);
      await abortable(new Promise<void>((resolve, reject) => {
        watch = () => {
          if (p.connectionState === 'connected' && ch.readyState === 'open') { watch = null; resolve(); }
          else if (closed || p.connectionState === 'failed' || p.connectionState === 'closed' || ch.readyState === 'closed') { watch = null; reject(new Error('The WebRTC connection to OpenAI could not be opened.')); }
        };
        watch();
      }), signal);
    },
    send(event) { if (closed || channel?.readyState !== 'open') return false; try { channel.send(JSON.stringify(event)); return true; } catch { return false; } },
    messageMax: () => { const m = peer?.sctp?.maxMessageSize; return m && Number.isFinite(m) && m > 0 ? m : MESSAGE_MAX; },
    async microphoneOn({ signal, onPermission }) {
      self.microphoneOff();
      const mine = ++micTry, stale = () => signal.aborted || closed || mine !== micTry;
      if (stale() || !context || !out || !navigator.mediaDevices?.getUserMedia) return 'unavailable';
      // An unanswered prompt cannot hold the conversation (and its bill) open for ever.
      const attempt = new AbortController(), stop = () => attempt.abort(), late = setTimeout(stop, 60_000);
      signal.addEventListener('abort', stop, { once: true });
      let stream: MediaStream | null = null;
      try {
        const asked = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
          .then(s => { if (stale() || attempt.signal.aborted) { for (const t of s.getTracks()) t.stop(); throw new DOMException('Capture cancelled', 'AbortError'); } return s; });
        stream = await abortable(asked, attempt.signal);
        const got = stream;
        onPermission?.();
        if (context.state === 'suspended') await abortable(context.resume(), attempt.signal);
        if (stale()) { for (const t of got.getTracks()) t.stop(); return 'unavailable'; }
        mic = got; micNode = context.createMediaStreamSource(got); micNode.connect(out);
        for (const t of got.getAudioTracks()) t.onended = () => { if (mic === got) { self.microphoneOff(); lost('microphone'); } };
        return 'granted';
      } catch (e) {
        // given, but not joined (Stop, or no sound device, while it was being joined): never left on
        if (mic === stream) self.microphoneOff(); else for (const t of stream?.getTracks() ?? []) t.stop();
        return (e as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'unavailable';
      } finally { clearTimeout(late); signal.removeEventListener('abort', stop); }
    },
    microphoneOff() {
      micTry++;
      const s = mic; mic = null;
      micNode?.disconnect(); micNode = null;
      for (const t of s?.getTracks() ?? []) { t.onended = null; t.stop(); }
    },
    mute(on) { muted = on; if (her) her.muted = on; },
    onEvent(f) { onEvent = f; },
    onLost(f) { onLost = f; },
    close() {
      if (closed) return;
      closed = true; self.microphoneOff(); watch?.();
      if (her) { her.pause(); her.srcObject = null; her = null; }
      if (channel) { channel.onopen = channel.onclose = channel.onmessage = null; try { channel.close(); } catch { /* closed */ } }
      if (peer) { peer.ontrack = peer.onconnectionstatechange = null; try { peer.close(); } catch { /* closed */ } }
      for (const t of out?.stream.getTracks() ?? []) t.stop();
      if (context && context.state !== 'closed') void context.close().catch(() => undefined);
    },
  };
  return self;
}
