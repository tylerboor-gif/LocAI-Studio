// ── scripts/remote/link-ears.mjs (v6.8.8.14 session 1, Gate B) — what he said into his phone becomes that phone's message ──
//
// link-voice.mjs gives a phone her ears and passes its sound to LocAI Voice, which hears it with the same recognizer and the same rule for when
// a sentence is over as its own microphone (Voice/VoiceModule.swift). What it hears comes back as events on the Mac's one speech stream, and
// that stream belongs to LocAI's window: with no conversation open there nobody took his words, and with one open the Mac answered
// him out loud in another room. So while a phone has her ears, the events that are his words come here instead. A finished sentence is
// handed on as that phone's own message (`submit`), under the same limits and rules as one he typed there.
//
// What is not about his words (her own speech on the Mac, a device that changed) goes to the window as before. Nothing is kept or logged.

/** The events that say what he said. */
const WORDS = new Set(['speechStarted', 'partial', 'final', 'turnReopened', 'echoSuppressed', 'wordsConfidence', 'lateResultAbsorbed']);
/** A sentence closed on a pause is settled by the recognizer a moment later; one that never is, is taken as it stands after this. */
export const SETTLE_MS = 900;
/** After he presses Done the last sentence is waited for this long, then what was heard of it is taken. */
export const LAST_WORDS_MS = 3000;
const wordsOf = (s) => s.split(/\s+/).filter(Boolean);

/** `submit(c, text)`: this phone's message; { ok, turn } or { ok: false, code, reason }. */
export function createPhoneEars({ submit, settleMs = SETTLE_MS, lastWordsMs = LAST_WORDS_MS, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let h = null, remoteCapture = false;
  const mac = { listening: false, ambient: false, input: null };
  const stopTimer = () => { clearTimer(h?.timer); if (h) h.timer = null; };
  const settled = () => { if (h && !h.turn) for (const f of h.waiting.splice(0)) f(); };
  /** What of this sentence was not handed on yet. He may go on after a pause: the recognizer then opens the same sentence again. */
  function unsaid(id, text) {
    const was = h.said.get(id);
    if (!was) return text;
    if (text.startsWith(was.text)) return text.slice(was.text.length).trim();
    return was.reopened ? wordsOf(text).slice(wordsOf(was.text).length).join(' ') : '';   // the same words heard better are not said twice
  }
  function take() {
    stopTimer();
    const t = h.turn; h.turn = null;
    if (t) {
      const text = unsaid(t.id, t.text);
      h.said.set(t.id, { text: t.text, reopened: false }); while (h.said.size > 50) h.said.delete(h.said.keys().next().value);
      if (!text) h.c.send('voice.heard', { text: '', final: false });
      else if (h.check) h.c.send('voice.heard', { text, final: true, code: 'check' });
      else { const r = submit(h.c, text, { aloud: h.aloud }); h.c.send('voice.heard', { text, final: true, ...(r.ok ? { turn: r.turn } : { code: r.code, why: String(r.reason ?? '').slice(0, 400) }) }); }
    }
    settled();
  }
  function heard(e) {
    const id = String(e.turnId ?? ''), text = typeof e.text === 'string' ? e.text.trim() : '';
    switch (e.type) {
      case 'partial': if (!text) return; stopTimer(); h.turn = { id, text }; h.c.send('voice.heard', { text: unsaid(id, text), final: false }); return;
      case 'turnReopened': { stopTimer(); const was = h.said.get(id); if (was) was.reopened = true; return; }
      case 'echoSuppressed': if (h.turn?.id === id) { stopTimer(); h.turn = null; h.c.send('voice.heard', { text: '', final: false }); settled(); } return;
      case 'final': if (!text) return; h.turn = { id, text }; stopTimer(); if (e.provisional === true) h.timer = setTimer(take, settleMs); else take(); return;
      default:
    }
  }
  return {
    /** What the Mac's own microphone is doing, as LocAI Voice last said. */
    get mac() { return { ...mac }; },
    begin(c, { check = false, aloud = false } = {}) { stopTimer(); h = { c, check, aloud, turn: null, timer: null, said: new Map(), waiting: [] }; },
    /** He is done: resolves once his last sentence was taken. */
    async lastWords(c) {
      if (h?.c !== c) return;
      h.aloud = false;   // he put the phone down: her answer is in the conversation, not said to nobody
      if (!h.turn) return;
      const mine = h;
      await new Promise((done) => { const t = setTimer(done, lastWordsMs); mine.waiting.push(() => { clearTimer(t); done(); }); });
      if (h === mine) take();
    },
    /** The ears went back: half a sentence of a line that broke is not sent as if he had finished it. */
    end(c) { if (h?.c !== c) return; stopTimer(); const w = h.waiting.splice(0); h = null; for (const f of w) f(); },
    /** One event of LocAI Voice. True: it was his words from the phone, and the window is not told. */
    event(e) {
      switch (e?.type) {
        case 'remoteAudioAck': return true;   // the phone has its answer already (link-voice.mjs `sound`)
        case 'micStarted': if (e.remote === true) return (remoteCapture = true); Object.assign(mac, { listening: true, ambient: false, input: typeof e.input?.name === 'string' ? e.input.name.slice(0, 80) : null }); return false;
        case 'ambientArmed': mac.ambient = true; return false;
        case 'micStopped': if (remoteCapture) { remoteCapture = false; return true; } Object.assign(mac, { listening: false, ambient: false }); return false;
        case 'helperExited': Object.assign(mac, { listening: false, ambient: false }); remoteCapture = false; return false;
        default:
      }
      if (!h || !WORDS.has(e?.type)) return false;
      heard(e); return true;
    },
  };
}
