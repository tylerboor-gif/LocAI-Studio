// ── pocket/talk.ts (v6.8.8.14 session 1, Gate B) — talking to her on this phone, by the rule of one pair of ears (D56) ──
//
//   1. Home is asked first (`voice.start`). Until it answers `voice.go`, this phone's microphone is shut. When the Mac is already listening, he is told
//      through what, and nothing happens until he says "Talk here instead".
//   2. "Listening" is said only while it is true: every piece of sound is acknowledged by LocAI Voice, and when that stops for STALL_MS, or the
//      line breaks, or iOS takes the microphone, it is not said any more.
//   3. Mute closes the microphone. Her ears stay this phone's for as long as he is here (`voice.keepalive`).
//   4. While she speaks, what the microphone hears is not sent: it would be her own voice. A tap cuts in.
//   5. When the phone is locked or he goes to another app, it is over: the microphone is shut and the Mac has its own back.
import type { Ack } from '../utils/tai/link/client';
import type { LinkEvent } from '../utils/tai/link/protocol';
import { micError, pcmToBase64, type Mic, type MicError, type Sound } from './sound';

export type TalkPhase = 'off' | 'asking' | 'busy' | 'listening' | 'thinking' | 'speaking' | 'ending' | 'blocked' | 'lost';
export interface TalkState {
  phase: TalkPhase; muted: boolean; /** the microphone is open now, truly */ open: boolean;
  /** what the Mac has of the sentence he is saying */ hearing: string;
  /** his message she is answering (`asked`), and the reply being said */ asked: string | null; replyId: string | null;
  /** who has her ears, when it is not this phone. `kind`: the Mac's microphone in a conversation or for "Hey TIA", minutes, or another phone */ busy: { kind: 'mac' | 'ambient' | 'minutes' | 'phone'; owner: string; input: string; why: string } | null;
  /** why it is not going on, in words */ why: string | null; /** the microphone itself is what failed: he can dictate instead */ mic: MicError['kind'] | null;
  /** her words are shown and not heard, and why */ silent: string | null; level: number;
}
export const TALK_OFF: TalkState = Object.freeze({ phase: 'off', muted: false, open: false, hearing: '', asked: null, replyId: null, busy: null, why: null, mic: null, silent: null, level: 0 }) as TalkState;
export const RATE = 16_000, STALL_MS = 4000, KEEP_MS = 3000, NO_VOICE_MS = 15_000;   // her voice model may have to load first
type VoiceEvent = Extract<LinkEvent, { type: 'voice.go' | 'voice.busy' | 'voice.ack' | 'voice.heard' | 'voice.said' }>;
export interface TalkLink { send(type: 'voice.start' | 'voice.end', body: Record<string, unknown>): Promise<Ack>; tell(type: 'voice.sound' | 'voice.keepalive', body: Record<string, unknown>): boolean; spoken(text: string, asked: string, instead?: string): void; stopReply(responseId: string): Promise<Ack>; stopAsked(asked: string): Promise<Ack>; /** her reply to this message, once she began it */ replyOf(asked: string): string | null }
export interface TalkOptions { link: TalkLink; sound: () => Sound; onChange: () => void; /** The hardware check: nothing heard becomes a message (checks.ts). */ check?: boolean; onPiece?: (pcm: Int16Array, level: number) => void; onAck?: (seq: number) => void; now?: () => number; every?: (f: () => void, ms: number) => unknown; stopEvery?: (t: never) => void }

export function createTalk(o: TalkOptions) {
  const now = o.now ?? (() => Date.now()), every = o.every ?? ((f, ms) => setInterval(f, ms)), stopEvery = o.stopEvery ?? ((t: never) => clearInterval(t));
  let s: TalkState = TALK_OFF, sound: Sound | null = null, mic: Mic | null = null, turn = 0, seq = 0, acked = 0, waitingSince = 0, refused = 0, keptAt = 0, watch: unknown = null, busy: TalkState['busy'] = null, saidAt = 0, held = false, /** v6.9 s7 (B2): a word of hers while she works is being heard */ cueing = false, opening = 0, isOpening = false, heardAt = 0;
  const set = (p: Partial<TalkState>) => { s = { ...s, ...p }; o.onChange(); };
  /** Shut, and an opening that is still under way will shut its own as soon as it has it. */
  const shutMic = () => { opening++; isOpening = false; const m = mic; mic = null; m?.close(); };
  const stopWatch = () => { if (watch !== null) stopEvery(watch as never); watch = null; };
  /** It is over on this side: the microphone shut, her voice quiet, and Home told unless it said so itself. */
  function over(p: Partial<TalkState>, { told = true } = {}) {
    turn++; stopWatch(); shutMic(); sound?.close(); sound = null; cueing = false;
    if (held && told) void o.link.send('voice.end', {});
    held = false; set({ ...TALK_OFF, ...p });
  }
  const TAKEN = 'iOS took the microphone away (a call, or another app). Tap to talk again.';
  async function openMic(mine: number): Promise<boolean> {
    shutMic(); const n = opening, now0 = () => mine === turn && n === opening; isOpening = true;
    try {
      const m = await sound!.openMic((pcm, level) => { if (now0()) piece(pcm, level); }, () => { if (now0()) over({ phase: 'lost', why: TAKEN }); });
      if (!now0()) { m.close(); return false; }
      isOpening = false; mic = m; waitingSince = 0; heardAt = now(); set({ open: true, muted: false }); return true;
    } catch (e) {
      if (!now0()) return false;
      const x = micError(e); over({ phase: 'blocked', why: x.message, mic: x.kind }); return false;
    }
  }
  function piece(pcm: Int16Array, level: number) {
    if (!mic) return;
    heardAt = now();
    if (s.phase === 'speaking' || cueing) { set({ level: sound?.level() ?? 0 }); return; }   // rule 4
    seq++;
    if (!o.link.tell('voice.sound', { seq, pcm: pcmToBase64(pcm) })) { over({ phase: 'lost', why: 'The line to your Mac broke, so nobody was listening. Tap to talk again.' }, { told: false }); return; }
    waitingSince ||= now(); keptAt = now(); o.onPiece?.(pcm, level);
    if (Math.abs(level - s.level) > 0.004) set({ level });
  }
  function look() {
    if (s.phase === 'off') return;
    if (s.open && now() - heardAt > STALL_MS) { over({ phase: 'lost', why: TAKEN }); return; }   // open, and giving nothing
    if (waitingSince && now() - waitingSince > STALL_MS) { over({ phase: 'lost', why: 'Your Mac stopped answering, so it was not hearing you. Tap to try again.' }); return; }
    if (now() - keptAt >= KEEP_MS && (s.muted || s.phase === 'speaking' || cueing)) { keptAt = now(); if (!o.link.tell('voice.keepalive', {})) { over({ phase: 'lost', why: 'The line to your Mac broke. Tap to talk again.' }, { told: false }); return; } }
    if (s.phase === 'speaking' || cueing) set({ level: sound?.level() ?? 0 });
    if (s.phase === 'thinking' && saidAt && now() - saidAt > NO_VOICE_MS) { saidAt = 0; set({ phase: 'listening', replyId: null }); }   // her words came, and no sound of them
  }
  const listenAgain = () => { waitingSince = 0; cueing = false; set({ phase: 'listening', asked: null, replyId: null, level: 0 }); };

  return {
    state: () => s,
    /** From a tap. `take`: he was told the Mac is listening, and wants to talk here. */
    async start({ take = false } = {}): Promise<void> {
      if (!['off', 'busy', 'blocked', 'lost'].includes(s.phase)) return;
      const mine = ++turn; busy = null; seq = acked = refused = 0; waitingSince = saidAt = 0; held = false;
      sound?.close(); sound = o.sound(); sound.unlock();   // still inside his tap; the microphone is not touched yet
      set({ ...TALK_OFF, phase: 'asking' });
      const a = await o.link.send('voice.start', { sampleRate: RATE, channels: 1, ...(o.check ? { check: true } : { aloud: true }), ...(take ? { take: true } : {}) });
      if (mine !== turn) { if (a.ok && !held && s.phase !== 'asking') void o.link.send('voice.end', {}); return; }   // he ended it meanwhile; a newer talk has taken its place at Home already
      if (!a.ok) { over(busy ? { phase: 'busy', busy } : { phase: 'blocked', why: a.reason ?? 'Your Mac did not answer.' }, { told: false }); return; }
      held = true; keptAt = now(); watch = every(look, 250);
      if (s.muted) { set({ phase: 'listening' }); return; }
      await openMic(mine); if (mine === turn) set({ phase: 'listening' });   // with the microphone, or muted while it was opening
    },
    /** Mute closes the microphone; unmuting opens it again. */
    async mute(on: boolean): Promise<void> {
      if (!held) { if (s.phase === 'asking') set({ muted: on }); return; }   // Home has not answered yet: it stays shut when it does
      if (on) { shutMic(); waitingSince = 0; keptAt = 0; set({ muted: true, open: false, level: 0 }); look(); return; }
      if (s.muted && !isOpening) await openMic(turn);
    },
    /** She stops, and he can speak. */
    cut(): void { const id = s.replyId, asked = s.asked; sound?.quiet(); if (id) void o.link.stopReply(id); else if (asked) void o.link.stopAsked(asked); if (s.phase === 'speaking' || s.phase === 'thinking') listenAgain(); },
    /** He is done. His last sentence is still taken; her answer is then in the conversation, not spoken. */
    async end(): Promise<Ack | null> { if (!held) { over({}, { told: false }); return null; } shutMic(); stopWatch(); held = false; const p = o.link.send('voice.end', {}); over({}, { told: false }); return p; },
    /** Locked, or another app is in front. */
    hidden(): void { if (s.phase === 'off' || s.phase === 'busy' || s.phase === 'blocked') return; over({ phase: 'lost', why: 'TIA stopped listening when the phone was locked or another app opened. Tap to talk again.' }); },
    /** The line went down. */
    broke(): void { if (held || s.phase === 'asking') over({ phase: 'lost', why: 'The line to your Mac broke. Tap to talk again.' }, { told: false }); },
    /** The message she was answering came to nothing. */
    failed(asked: string, why: string): void { if (s.asked === asked) { listenAgain(); set({ silent: why }); } },
    /** Her whole reply is on the screen. */
    replyDone(asked: string): void { if (s.asked === asked && s.phase === 'thinking' && !saidAt) saidAt = now(); },
    voice(e: VoiceEvent): void {
      switch (e.type) {
        case 'voice.go': return;
        case 'voice.busy': {
          const b = e.body;
          if (s.phase === 'asking') { busy = { kind: b.owner !== 'mac' ? 'phone' : b.input === 'minutes' ? 'minutes' : b.code === 'mac-ambient' ? 'ambient' : 'mac', owner: b.owner, input: b.input, why: b.why ?? '' }; return; }
          if (!held) return;
          if (b.code === 'timeout' || b.code === 'taken' || b.code === 'not-held') { held = false; over({ phase: 'lost', why: b.why ?? 'Your Mac has her ears again.' }, { told: false }); return; }
          if (++refused >= 3) over({ phase: 'lost', why: b.why ?? 'Your Mac did not take the sound from this phone.' });
          return;
        }
        case 'voice.ack': acked = Math.max(acked, e.body.seq); refused = 0; waitingSince = acked >= seq ? 0 : now(); o.onAck?.(e.body.seq); return;
        case 'voice.heard': {
          if (!held) { if (e.body.final && e.body.turn) o.link.spoken(e.body.text, e.body.turn, e.body.instead); return; }   // his last sentence, after he pressed End
          if (!e.body.final) { set({ hearing: e.body.text }); return; }
          if (e.body.turn) { o.link.spoken(e.body.text, e.body.turn, e.body.instead); sound?.quiet(); saidAt = 0; cueing = false; set({ hearing: '', asked: e.body.turn, replyId: null, silent: null, phase: 'thinking' }); }
          else set({ hearing: o.check ? e.body.text : '', silent: e.body.why ?? null });
          return;
        }
        case 'voice.said': {
          const b = e.body;
          /* v6.9 session 7 (B2): she says a word while she works on what he said ("One sec, opening that up."). She is still thinking: it is no answer, and no message of hers. What is there of it
             is heard to its end, and her answer comes after it. */
          if (b.cue) {
            if (!held || !sound || !s.asked || s.phase !== 'thinking' || b.responseId !== `cue:${s.asked}`) return;
            if (b.pcm && b.sampleRate) { if (sound.play(b.pcm, b.sampleRate)) cueing = true; return; }
            if (b.over && cueing) sound.whenHeard(() => { cueing = false; if (s.phase === 'thinking') set({ level: 0 }); });
            return;
          }
          if (!held || !sound || !s.asked || (s.phase !== 'thinking' && s.phase !== 'speaking') || o.link.replyOf(s.asked) !== b.responseId) return;   // it is not for now: his phone was away, or he went on and this is the answer before
          if (b.pcm && b.sampleRate) {
            if (!sound.play(b.pcm, b.sampleRate)) return;
            saidAt = 0; cueing = false; if (s.phase !== 'speaking') set({ phase: 'speaking', replyId: b.responseId, silent: null }); return;
          }
          if (b.over) { if (b.why) set({ silent: b.why }); const id = b.responseId; sound.whenHeard(() => { if (held && (s.replyId === id || s.replyId === null)) listenAgain(); }); }
          return;
        }
      }
    },
  };
}
export type Talk = ReturnType<typeof createTalk>;
