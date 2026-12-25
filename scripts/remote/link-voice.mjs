// ── scripts/remote/link-voice.mjs (v6.8.8.13 session 4, Gate A2) — a phone's voice into her one pair of ears (D56) ──
//
// LocAI Voice holds the rule (session 1: Voice/InputChoice.swift, and its twin tai-native/remote-ears.mjs): while a phone has her ears
// the Mac's microphone rests, and they go back at once when it ends, or after 12 s with nothing from it. This is the door to those
// operations: one phone at a time, its pieces in order, and the ears given back whenever its connection goes, whatever the reason.
import { REMOTE_AUDIO_CHANNELS, REMOTE_AUDIO_MAX_CHUNK_BYTES, REMOTE_AUDIO_RATE, REMOTE_EARS_TIMEOUT_MS } from '../tai-native/remote-ears.mjs';

//
// v6.8.8.14 session 1: asked first, taken only when he says so. While the Mac's own microphone is listening (a conversation, or for "Hey TIA"), a
// phone is told which one, and nothing changes until it asks again with `take` (D56). What he then says is link-ears.mjs's.

/** `invoke(op, args, { quiet })`: LocAI Voice's own operation, through the launcher's supervisor (`quiet`: one of many a second, not worth a receipt). `floor(holder, device)`: told who has her ears.
 *  `ears`: his words (link-ears.mjs). `macListening()`: { input, ambient } while the Mac's own microphone is open, else null. */
export function createLinkVoice({ invoke, floor = () => {}, ears = null, macListening = async () => null, timeoutMs = REMOTE_EARS_TIMEOUT_MS, log = () => {}, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let owner = null, timer = null, tail = Promise.resolve(), talk = 0;   // `talk`: which of his talks this is, so an old one's end cannot end a new one
  const inOrder = (f) => { const p = tail.then(f); tail = p.catch(() => undefined); return p; };
  const alive = () => { clearTimer(timer); timer = owner ? setTimer(() => { const c = owner; if (!c) return; void release(c, 'timeout').then(() => c.send('voice.busy', { owner: 'mac', input: 'microphone', code: 'timeout', why: 'Nothing was heard from your phone for 12 seconds, so your Mac is listening again.' })); }, timeoutMs) : null; timer?.unref?.(); };
  /** Hers again: first in what everyone sees, then at LocAI Voice, which waits for nothing else. */
  async function release(c, why) {
    if (!c || owner !== c) return false;
    owner = null; clearTimer(timer); timer = null;
    ears?.end(c); floor('mac', null);
    const facts = await invoke('releaseFromRemote', {}).catch((e) => { log(`[link] her ears could not be given back (${why}): ${e?.message ?? e}`); return null; });   // LocAI Voice gives them back by itself after 12 s
    return facts && typeof facts === 'object' ? facts : true;
  }
  return {
    get owner() { return owner; }, release,
    /** Her ears for this phone: `voice.go`, or `voice.busy` with who has them. */
    async start(c, { sampleRate, channels, take = false, aloud = false, check = false }) {
      if (sampleRate !== REMOTE_AUDIO_RATE || channels !== REMOTE_AUDIO_CHANNELS) return { ok: false, code: 'invalid', reason: 'Her ears take 16 kHz sound, one channel.' };
      const other = () => { if (!owner || owner === c) return null; c.send('voice.busy', { owner: owner.name, input: 'phone', why: `${owner.name} is talking to her.` }); return { ok: false, code: 'busy' }; };
      { const taken = other(); if (taken) return taken; }
      if (!take && !owner) {
        const m = await macListening().catch(() => null);
        if (m) { c.send('voice.busy', { owner: 'mac', input: String(m.input || 'its microphone').slice(0, 80), code: m.ambient ? 'mac-ambient' : 'mac-listening', why: m.ambient ? 'Your Mac is listening for “Hey TIA”.' : 'Your Mac is in a conversation with her.' }); return { ok: false, code: 'busy' }; }
        const taken = other(); if (taken) return taken;   // another phone, while the Mac was asked
      }
      owner = c; const mine = ++talk, still = () => owner === c && talk === mine; ears?.begin(c, { aloud, check }); alive();
      return inOrder(async () => {
        try {
          await invoke('holdForRemote', { reason: `phone ${c.name}`.slice(0, 60) });
          if (!still()) { if (!owner) await invoke('releaseFromRemote', {}).catch(() => undefined); return { ok: false, code: 'gone' }; }   // it left, or began anew, while she was being asked
          await invoke('remoteAudioStart', { sampleRate, channels });
        } catch (e) {
          if (still()) await release(c, 'could not start');
          const why = String(e?.message ?? 'LocAI Voice did not answer.').slice(0, 300);
          // Only minutes are somebody having her ears. A LocAI Voice that could not start is said as that.
          if (e?.code !== 'scribing') return { ok: false, code: 'failed', reason: `LocAI Voice on your Mac could not listen: ${why}` };
          c.send('voice.busy', { owner: 'mac', input: 'minutes', code: 'scribing', why });
          return { ok: false, code: 'busy' };
        }
        if (!still()) return { ok: false, code: 'gone' };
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
        const give = () => invoke('remoteAudioChunk', { seq, pcmBase64: pcm }, { quiet: true });
        // LocAI Voice ends a capture by itself after five minutes (VoiceModule.swift remoteAudioStart). He is still talking: it is begun again, once.
        const again = async (e) => { if (e?.code !== 'not-started' || owner !== c) throw e; await invoke('remoteAudioStart', { sampleRate: REMOTE_AUDIO_RATE, channels: REMOTE_AUDIO_CHANNELS }); await give(); };
        try { await give().catch(again); } catch (e) { if (owner === c) c.send('voice.busy', { owner: c.name, input: 'phone', code: String(e?.code ?? 'failed').slice(0, 40), why: String(e?.message ?? 'That piece of sound was not taken.').slice(0, 300) }); return; }
        if (owner === c) { alive(); ears?.sound(c, pcm); c.send('voice.ack', { seq }); }
      });
    },
    /** He is quiet but still there: holding again is LocAI Voice's own sign of life. */
    keepalive(c) { if (owner !== c) return; return inOrder(async () => { if (owner !== c) return; await invoke('holdForRemote', { reason: `phone ${c.name}`.slice(0, 60) }, { quiet: true }).then(() => { if (owner === c) alive(); }, () => undefined); }); },
    /** He is done: what he said is finished, and the Mac has its microphone back now, not after a wait. */
    async end(c) {
      if (owner !== c) return { ok: true };
      const mine = talk;
      await inOrder(async () => { await invoke('remoteAudioEnd', {}).catch(() => undefined); });
      await ears?.lastWords(c);   // the recognizer still has his last sentence; without one this waits for nothing
      if (talk !== mine) return { ok: true };   // he is talking again already: her ears stay with him
      const facts = await release(c, 'ended'); return { ok: true, ...(typeof facts?.next === 'string' ? { result: { next: facts.next, macWas: String(facts.macWas ?? '') } } : {}) };
    },
  };
}
