// ── scripts/remote/link-speech.mjs (v6.8.8.14 session 1, Gate B) — her voice, where he spoke to her ──
//
// He talked to her on his phone, so she answers there (D15, D56). Her mind says each finished sentence of that reply (`response.sentence`,
// link/mindEvents.ts); this makes it sound in her own voice, with the voice model that is on this Mac already, and gives it to that one phone
// in pieces as they are made. The Mac says none of it aloud (appleSpeechAdapter.ts).
//
// She never uses another voice in place of her own (Ty, 18 December). One of Apple's voices can only be played by the Mac itself, so with
// one of those chosen the phone is told why it hears nothing, and shows her words. Sound is for now: it carries no number, is not
// kept, and is not sent again to a phone that was away.
//
// v6.9 session 7 (B2): a word of hers while she works (`cue`). Ty spoke to her from his iPhone on 1 January, her browser opened, and for ten to twenty seconds he heard nothing. When she is
// still working on his spoken message CUE_AFTER_MS after it was sent, and nothing of her answer has been made yet, she says one short true line, in her own voice, chosen by her mind from
// the Mac's own table (floor/acknowledgment.ts). Once a message. It is no part of her answer: it is in no conversation, counts for nothing that is counted about when her answer sounded, and
// nothing more of it is made once her answer begins, he speaks, or it is stopped.
export const SENTENCE_MAX = 400;   // locai-pocket-service.mjs POCKET_MAX_TEXT
const CAN_SEND = /^pocket:[a-z][a-z0-9_-]{0,39}$/;
export const CUE_AFTER_MS = 2200;
/** The name a cue goes by on his phone: his message's. */
export const cueId = (turn) => `cue:${turn}`;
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
export function createLinkSpeech({ synthesize = null, log = () => {}, now = () => Date.now(), cueAfterMs = CUE_AFTER_MS } = {}) {
  const sounded = new Map();   // v6.9 s6 (B2): his message → when her answer to it first sounded on his phone
  const asked = new Map(), turns = new Map(), replies = new Map();   // his message → phone; her turn → phone; her reply → what is said of it
  const names = new Map();   // her turn → his message
  const bound = (m, n = 50) => { while (m.size > n) m.delete(m.keys().next().value); };
  /* His spoken messages that have had no cue: { c, turn, working, due, saying, ac, timer }. */
  const cues = new Map();
  function endCue(turn) { const q = cues.get(turn); if (!q) return; cues.delete(turn); clearTimeout(q.timer); q.ac.abort('over'); if (q.saying) q.c.send('voice.said', { responseId: cueId(turn), index: 0, over: true, cue: true }); }
  async function sayCue(q) {
    if (!q.due || q.saying || !q.working?.cue || !CAN_SEND.test(q.working.voice ?? '') || cues.get(q.turn) !== q) return;
    if (sounded.has(q.turn) || [...replies.values()].some((r) => r.asked === q.turn && (r.busy || r.queue.length || r.index))) { endCue(q.turn); return; }   // her answer is being made: nothing is said before it
    q.saying = true; let part = 0;
    try { await synthesize({ voiceId: q.working.voice, text: q.working.cue.slice(0, 120) }, (chunk) => { if (cues.get(q.turn) === q && q.c.send('voice.said', { responseId: cueId(q.turn), index: 0, part: ++part, sampleRate: chunk.sampleRate, pcm: chunk.pcm16, cue: true }) === false) endCue(q.turn); }, q.ac.signal, { purpose: 'phone' }); }
    catch (e) { if (cues.get(q.turn) === q) log(`[link] her word for the phone was not made: ${e?.code ?? e?.message ?? e}`); }
    endCue(q.turn);
  }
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
    expect(turn, c) {
      if (!synthesize) return; asked.set(turn, c); bound(asked);
      const q = { c, turn, working: null, due: false, saying: false, ac: new AbortController(), timer: null }; cues.set(turn, q);
      q.timer = setTimeout(() => { q.due = true; void sayCue(q); }, cueAfterMs); q.timer.unref?.();
      while (cues.size > 20) endCue(cues.keys().next().value);
    },
    /** v6.9 s6 (B2): how long her answer to this message has been sounding on his phone, in milliseconds; null: nothing of it has. */
    /** Is it still to be heard there? */
    awaited(turn) { return asked.has(turn) || [...replies.values()].some((r) => r.asked === turn && !r.over); },
    soundedMs(turn) { const at = sounded.get(turn); return at === undefined ? null : now() - at; },
    /** What her mind said happened, as it is passed on to everyone. */
    event(type, b) {
      if (type === 'mind.working') {
        if (!b.label) { for (const t of b.asked ? [b.asked] : [...cues.keys()]) if (cues.get(t)?.working) endCue(t); return; }   // her words have begun, or it is over
        const q = b.asked ? cues.get(b.asked) : null; if (q) { q.working = b; void sayCue(q); } return;
      }
      if (type === 'turn.user') { const c = b.asked ? asked.get(b.asked) : null; if (c) { asked.delete(b.asked); turns.set(b.turnId, c); names.set(b.turnId, b.asked); bound(turns); bound(names); } return; }
      if (type === 'response.started') { const c = b.turnId ? turns.get(b.turnId) : null; if (c && !replies.has(b.responseId)) replies.set(b.responseId, { id: b.responseId, c, asked: names.get(b.turnId) ?? null, queue: [], index: 0, busy: false, whole: false, over: false, ac: new AbortController() }); return; }
      const r = b.responseId ? replies.get(b.responseId) : null; if (!r) return;
      if (r.asked && ['response.delta', 'response.sentence', 'response.completed', 'response.cancelled'].includes(type)) endCue(r.asked);
      if (type === 'response.sentence') { r.queue.push({ index: b.index, text: b.text, voice: b.voice ?? null }); void pump(r); }
      else if (type === 'response.completed') { r.whole = true; void pump(r); }
      else if (type === 'response.cancelled') over(r);
    },
    /** She stops talking on this phone, this reply or all of it. True: she was. */
    hush(c, responseId = null) {
      let any = false;
      if (!responseId) for (const m of [asked, turns]) for (const [k, v] of m) if (v === c) m.delete(k);   // also one that has not begun
      for (const q of [...cues.values()]) if (q.c === c && (!responseId || cueId(q.turn) === responseId || replies.get(responseId)?.asked === q.turn)) { any ||= q.saying; endCue(q.turn); }
      for (const r of [...replies.values()]) if (r.c === c && (!responseId || r.id === responseId)) { over(r); any = true; }
      return any;
    },
    /** Its line ended: nothing more is made for it. */
    gone(c) { for (const q of [...cues.values()]) if (q.c === c) { q.saying = false; endCue(q.turn); } for (const r of [...replies.values()]) if (r.c === c) { r.over = true; r.ac.abort('gone'); replies.delete(r.id); } for (const m of [asked, turns]) for (const [k, v] of m) if (v === c) m.delete(k); },
  };
}
