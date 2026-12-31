// ── scripts/remote/link-speech.mjs (v6.8.8.14 session 1, Gate B) — her voice, where he spoke to her ──
//
// He talked to her on his phone, so she answers there (D15, D56). Her mind says each finished sentence of that reply (`response.sentence`,
// link/mindEvents.ts); this makes it sound in her own voice, with the voice model that is on this Mac already, and gives it to that one phone
// in pieces as they are made. The Mac says none of it aloud (appleSpeechAdapter.ts).
//
// She never uses another voice in place of her own (Ty, 18 December). One of Apple's voices can only be played by the Mac itself, so with
// one of those chosen the phone is told why it hears nothing, and shows her words. Sound is for now: it carries no number, is not
// kept, and is not sent again to a phone that was away.
export const SENTENCE_MAX = 400;   // locai-pocket-service.mjs POCKET_MAX_TEXT
const CAN_SEND = /^pocket:[a-z][a-z0-9_-]{0,39}$/;
export const APPLE_VOICE = 'Her voice on your Mac is one of Apple’s, and only the Mac can play it. Her words are here.';
export const NO_VOICE = 'Your Mac could not make her voice just now. Her words are here.';
/** At most SENTENCE_MAX characters a piece, cut between words. */
export function pieces(text) {
  const out = []; let rest = String(text ?? '').trim();
  while (rest.length > SENTENCE_MAX) { const at = rest.lastIndexOf(' ', SENTENCE_MAX), cut = at > 0 ? at : SENTENCE_MAX; out.push(rest.slice(0, cut)); rest = rest.slice(cut).trim(); }
  if (rest) out.push(rest);
  return out;
}

/** `synthesize({ voiceId, text }, onChunk, signal, info)`: the Mac's own voice model; each chunk is { sampleRate, pcm16 }. */
export function createLinkSpeech({ synthesize = null, log = () => {}, now = () => Date.now() } = {}) {
  const sounded = new Map();   // v6.9 s6 (B2): his message → when her answer to it first sounded on his phone
  const asked = new Map(), turns = new Map(), replies = new Map();   // his message → phone; her turn → phone; her reply → what is said of it
  const names = new Map();   // her turn → his message
  const bound = (m, n = 50) => { while (m.size > n) m.delete(m.keys().next().value); };
  function over(r, more = {}) { if (r.over) return; r.over = true; r.ac.abort('over'); r.queue.length = 0; r.c.send('voice.said', { responseId: r.id, index: r.index, over: true, ...more }); replies.delete(r.id); }
  async function pump(r) {
    if (r.busy) return; r.busy = true;
    while (!r.over && r.queue.length) {
      const s = r.queue.shift(); r.index = s.index;
      if (!CAN_SEND.test(s.voice ?? '')) { over(r, { why: s.voice ? APPLE_VOICE : NO_VOICE }); break; }
      let part = 0;
      try {
        for (const text of pieces(s.text)) {
          if (r.over) break;
          await synthesize({ voiceId: s.voice, text }, (chunk) => { if (r.asked && !sounded.has(r.asked) && !r.over) { sounded.set(r.asked, now()); bound(sounded); } if (!r.over && r.c.send('voice.said', { responseId: r.id, index: s.index, part: ++part, sampleRate: chunk.sampleRate, pcm: chunk.pcm16 }) === false) over(r); }, r.ac.signal, { purpose: 'phone' });
        }
        if (!r.over) r.c.send('voice.said', { responseId: r.id, index: s.index, last: true });
      } catch (e) { if (!r.over) { log(`[link] her voice for the phone was not made: ${e?.code ?? e?.message ?? e}`); over(r, { why: NO_VOICE }); } }
    }
    r.busy = false;
    if (!r.over && r.whole && !r.queue.length) over(r);
  }
  return {
    /** The reply to this message is said on this phone. */
    expect(turn, c) { if (synthesize) { asked.set(turn, c); bound(asked); } },
    /** v6.9 s6 (B2): how long her answer to this message has been sounding on his phone, in milliseconds; null: nothing of it has. */
    /** Is it still to be heard there? */
    awaited(turn) { return asked.has(turn) || [...replies.values()].some((r) => r.asked === turn && !r.over); },
    soundedMs(turn) { const at = sounded.get(turn); return at === undefined ? null : now() - at; },
    /** What her mind said happened, as it is passed on to everyone. */
    event(type, b) {
      if (type === 'turn.user') { const c = b.asked ? asked.get(b.asked) : null; if (c) { asked.delete(b.asked); turns.set(b.turnId, c); names.set(b.turnId, b.asked); bound(turns); bound(names); } return; }
      if (type === 'response.started') { const c = b.turnId ? turns.get(b.turnId) : null; if (c && !replies.has(b.responseId)) replies.set(b.responseId, { id: b.responseId, c, asked: names.get(b.turnId) ?? null, queue: [], index: 0, busy: false, whole: false, over: false, ac: new AbortController() }); return; }
      const r = b.responseId ? replies.get(b.responseId) : null; if (!r) return;
      if (type === 'response.sentence') { r.queue.push({ index: b.index, text: b.text, voice: b.voice ?? null }); void pump(r); }
      else if (type === 'response.completed') { r.whole = true; void pump(r); }
      else if (type === 'response.cancelled') over(r);
    },
    /** She stops talking on this phone, this reply or all of it. True: she was. */
    hush(c, responseId = null) {
      let any = false;
      if (!responseId) for (const m of [asked, turns]) for (const [k, v] of m) if (v === c) m.delete(k);   // also one that has not begun
      for (const r of [...replies.values()]) if (r.c === c && (!responseId || r.id === responseId)) { over(r); any = true; }
      return any;
    },
    /** Its line ended: nothing more is made for it. */
    gone(c) { for (const r of [...replies.values()]) if (r.c === c) { r.over = true; r.ac.abort('gone'); replies.delete(r.id); } for (const m of [asked, turns]) for (const [k, v] of m) if (v === c) m.delete(k); },
  };
}
