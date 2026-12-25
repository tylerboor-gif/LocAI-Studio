// ── scripts/remote/link-voice.mjs (v6.8.8.13 session 4, Gate A2) — a phone's voice into her one pair of ears (D56) ──
//
// LocAI Voice holds the rule (session 1: Voice/InputChoice.swift, and its twin tai-native/remote-ears.mjs): while a phone has her ears
// the Mac's microphone rests, and they go back at once when it ends, or after 12 s with nothing from it. This is the door to those
// operations: one phone at a time, its pieces in order, and the ears given back whenever its connection goes, whatever the reason.
import { REMOTE_AUDIO_CHANNELS, REMOTE_AUDIO_MAX_CHUNK_BYTES, REMOTE_AUDIO_RATE, REMOTE_EARS_TIMEOUT_MS } from '../tai-native/remote-ears.mjs';

/** `invoke(op, args)`: LocAI Voice's own operation, through the launcher's supervisor. `floor(holder, device)`: told who has her ears. */
export function createLinkVoice({ invoke, floor = () => {}, timeoutMs = REMOTE_EARS_TIMEOUT_MS, log = () => {}, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let owner = null, timer = null, tail = Promise.resolve();
  const inOrder = (f) => { const p = tail.then(f); tail = p.catch(() => undefined); return p; };
  const alive = () => { clearTimer(timer); timer = owner ? setTimer(() => { const c = owner; if (!c) return; void release(c, 'timeout').then(() => c.send('voice.busy', { owner: 'mac', input: 'microphone', code: 'timeout', why: 'Nothing was heard from your phone for 12 seconds, so your Mac is listening again.' })); }, timeoutMs) : null; timer?.unref?.(); };
  /** Hers again: first in what everyone sees, then at LocAI Voice, which waits for nothing else. */
  async function release(c, why) {
    if (!c || owner !== c) return false;
    owner = null; clearTimer(timer); timer = null;
    floor('mac', null);
    await invoke('releaseFromRemote', {}).catch((e) => log(`[link] her ears could not be given back (${why}): ${e?.message ?? e}`));   // LocAI Voice gives them back by itself after 12 s
    return true;
  }
  return {
    get owner() { return owner; }, release,
    /** Her ears for this phone: `voice.go`, or `voice.busy` with who has them. */
    async start(c, { sampleRate, channels }) {
      if (sampleRate !== REMOTE_AUDIO_RATE || channels !== REMOTE_AUDIO_CHANNELS) return { ok: false, code: 'invalid', reason: 'Her ears take 16 kHz sound, one channel.' };
      if (owner && owner !== c) { c.send('voice.busy', { owner: owner.name, input: 'phone', why: `${owner.name} is talking to her.` }); return { ok: false, code: 'busy' }; }
      owner = c; alive();
      return inOrder(async () => {
        try {
          await invoke('holdForRemote', { reason: `phone ${c.name}`.slice(0, 60) });
          if (owner !== c) { await invoke('releaseFromRemote', {}).catch(() => undefined); return { ok: false, code: 'gone' }; }   // it left while she was being asked
          await invoke('remoteAudioStart', { sampleRate, channels });
        } catch (e) {
          await release(c, 'could not start');
          const minutes = e?.code === 'scribing';
          c.send('voice.busy', { owner: 'mac', input: minutes ? 'minutes' : 'microphone', code: String(e?.code ?? 'failed').slice(0, 40), why: String(e?.message ?? 'LocAI Voice did not answer.').slice(0, 300) });
          return { ok: false, code: 'busy' };
        }
        if (owner !== c) return { ok: false, code: 'gone' };
        alive(); floor('phone', c.name);
        c.send('voice.go', { sampleRate: REMOTE_AUDIO_RATE, channels: REMOTE_AUDIO_CHANNELS, maxChunkBytes: REMOTE_AUDIO_MAX_CHUNK_BYTES, timeoutMs, input: 'phone' });
        return { ok: true };
      });
    },
    /** One piece of sound; `voice.ack` once LocAI Voice took it. A piece it refuses is not a sign of life. */
    sound(c, { seq, pcm }) {
      if (owner !== c) return c.send('voice.busy', { owner: owner?.name ?? 'mac', input: owner ? 'phone' : 'microphone', code: 'not-held', why: 'Your phone does not have her ears.' });
      return inOrder(async () => {
        if (owner !== c) return;
        try { await invoke('remoteAudioChunk', { seq, pcmBase64: pcm }); } catch (e) { if (owner === c) c.send('voice.busy', { owner: c.name, input: 'phone', code: String(e?.code ?? 'failed').slice(0, 40), why: String(e?.message ?? 'That piece of sound was not taken.').slice(0, 300) }); return; }
        if (owner === c) { alive(); c.send('voice.ack', { seq }); }
      });
    },
    /** He is quiet but still there: holding again is LocAI Voice's own sign of life. */
    keepalive(c) { if (owner !== c) return; return inOrder(async () => { if (owner !== c) return; await invoke('holdForRemote', { reason: `phone ${c.name}`.slice(0, 60) }).then(() => { if (owner === c) alive(); }, () => undefined); }); },
    /** He is done: what he said is finished, and the Mac has its microphone back now, not after a wait. */
    async end(c) {
      if (owner !== c) return { ok: true };
      await inOrder(async () => { await invoke('remoteAudioEnd', {}).catch(() => undefined); });
      await release(c, 'ended'); return { ok: true };
    },
  };
}
