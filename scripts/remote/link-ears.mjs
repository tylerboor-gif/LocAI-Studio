// ── scripts/remote/link-ears.mjs (v6.8.8.14 session 1, Gate B) — what he said into his phone becomes that phone's message ──
//
// link-voice.mjs gives a phone her ears and passes its sound to LocAI Voice, which hears it with the same recognizer and the same rule for when
// a sentence is over as its own microphone (Voice/VoiceModule.swift). What it hears comes back as events on the Mac's one speech stream, and
// that stream belongs to LocAI's window: with no conversation open there nobody took his words, and with one open the Mac answered
// him out loud in another room. So while a phone has her ears, the events that are his words come here instead. A finished sentence is
// handed on as that phone's own message (`submit`), under the same limits and rules as one he typed there.
//
// A sentence belongs to whoever had her ears when it began, whichever way they go meanwhile. One he began at the Mac stays the Mac's; one he
// said into the phone is never heard by the window, however late the recognizer settles it. LocAI Voice numbers its sentences for as long as it runs, so
// a sentence's number says whose it is.
//
// v6.9 session 6 (B2). Cause (Ty's iPhone, 12-30: `turnsReopened` 10, `provisionalCloses` 6; "… and coming back" and then "January 14th." as a message of its own, which stopped
// the answer to the first): two rules here were not the Mac's. A sentence closed on a pause was taken after 900 ms, while LocAI Voice itself settles it after 1,400 ms of
// quiet; and when he went on, only the new words were sent, as another message. Now LocAI Voice alone says when a sentence is over, as for its own
// microphone, and what he goes on to say before her answer has been heard belongs to the message he had begun: it is sent again whole, as one that takes the
// place of the first (`goesOn`; src/utils/tai/appleSpeechAdapter.ts keeps the same rule at the Mac, CONTINUATION_MS).
//
// What is not about his words (her own speech on the Mac, a device that changed) goes to the window as before. Nothing is kept or logged.
import { hasWords } from '../tai-native/has-words.mjs';

/** The events that say what he said. */
const WORDS = new Set(['speechStarted', 'partial', 'final', 'turnReopened', 'echoSuppressed', 'wordsConfidence', 'lateResultAbsorbed']);
/** A sentence closed on a pause is settled by LocAI Voice (BargeIn.swift settleWhenQuiet: after 1,400 ms of quiet, 4 s at most). This is only for one that stopped
 *  answering: longer than it can take. */
export const SETTLE_MS = 5000;
/** After he presses Done the last sentence is waited for this long, then what was heard of it is taken. */
export const LAST_WORDS_MS = 3000;
/** He had just been speaking and no word of it has come yet: its first word is waited for this long. */
export const FIRST_WORD_MS = 1500;
/** Louder than this (of 32768) is taken for speech when deciding whether to wait, and only for that. */
const LOUD = 330, JUST_NOW_MS = 2000, REMEMBERED = 400;
const wordsOf = (s) => s.split(/\s+/).filter(Boolean);
const keepIn = (set, id) => { set.add(id); if (set.size > REMEMBERED) set.delete(set.values().next().value); };

/** `submit(c, text, { aloud, goesOn })`: this phone's message; { ok, turn } or { ok: false, code, reason }. `goesOn`: the message these words take the place of (`text` is then all of it).
 *  `mayGoOn(c, turn, { same })`: is her answer to that message still so young that his words, beginning now, belong to it? `same`: LocAI Voice opened that very sentence again. */
export function createPhoneEars({ submit, mayGoOn = () => false, settleMs = SETTLE_MS, lastWordsMs = LAST_WORDS_MS, firstWordMs = FIRST_WORD_MS, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  let h = null, remoteCapture = false;
  const mac = { listening: false, ambient: false, input: null }, macs = new Set(), phones = new Set();   // whose each sentence is
  const stopTimer = () => { clearTimer(h?.timer); if (h) h.timer = null; };
  const changed = (of) => { for (const look of [...of.looks]) look(); };
  /** Waits until `f` holds for this talk, or it is over, or `ms` went by. */
  const until = (of, f, ms) => new Promise((done) => { if (of.over || f()) return done(); const end = () => { clearTimer(t); of.looks.delete(look); done(); }, look = () => { if (of.over || f()) end(); }, t = setTimer(end, ms); of.looks.add(look); });
  /** What of this sentence was not handed on yet. He may go on after a pause: the recognizer then opens the same sentence again. */
  function unsaid(id, text) {
    const was = h.said.get(id);
    if (!was) return text;
    if (text.startsWith(was.text) && !/^[\p{L}\p{N}]/u.test(text.slice(was.text.length))) return text.slice(was.text.length).trim();
    return was.reopened ? wordsOf(text).slice(wordsOf(was.text).length).join(' ') : '';   // the same words heard better are not said twice
  }
  /** He began, or went on with, this sentence: whether it belongs to his last message is decided now, not when he has finished it. By then her answer may long have been said. */
  function begins(id) {
    const last = h.last; if (h.joins?.id === id && !h.joins.done) return;
    h.joins = { id, done: false, ok: !!last && !h.check && mayGoOn(h.c, last.turn, { same: last.id === id }) === true };
  }
  /** His last message with these words in it: the sentence again, better heard and longer, or the next one after it. */
  const wholeOf = (t, more) => { const last = h.last; return last.id === t.id && last.whole ? [last.lead, t.text].filter(Boolean).join(' ') : `${last.text} ${more}`; };
  function take() {
    stopTimer();
    const mine = h, t = h.turn; h.turn = null; h.loudAt = 0;
    if (t) {
      begins(t.id); const joins = h.joins.ok, first = !h.said.has(t.id), more = unsaid(t.id, t.text); h.joins.done = true;
      h.said.set(t.id, { text: t.text, reopened: false }); while (h.said.size > 50) h.said.delete(h.said.keys().next().value);
      if (!hasWords(more)) h.c.send('voice.heard', { text: '', final: false });
      else if (h.check) h.c.send('voice.heard', { text: more, final: true, code: 'check' });
      else {
        const last = h.last, text = joins ? wholeOf(t, more) : more, r = submit(h.c, text, { aloud: h.aloud, ...(joins ? { goesOn: last.turn } : {}) });
        if (r.ok) h.last = { id: t.id, turn: r.turn, text, lead: joins ? (last.id === t.id ? last.lead : last.text) : '', whole: first || (joins && last.id === t.id && last.whole) };
        h.c.send('voice.heard', { text, final: true, ...(r.ok ? { turn: r.turn, ...(joins ? { instead: last.turn } : {}) } : { code: r.code, why: String(r.reason ?? '').slice(0, 400) }) });
      }
    }
    changed(mine);
  }
  function heard(e) {
    // B3: a result with no letter and no digit ("." for a breath) is never a message; one that closes a sentence with words leaves his words as they were.
    const id = String(e.turnId ?? ''), said = typeof e.text === 'string' && hasWords(e.text) ? e.text.trim() : '', text = said || (e.type === 'final' && h.turn?.id === id ? h.turn.text : ''), mine = h;
    switch (e.type) {
      case 'partial': if (!text) return; stopTimer(); begins(id); h.turn = { id, text }; h.c.send('voice.heard', { text: unsaid(id, text), final: false }); break;
      case 'turnReopened': { stopTimer(); const was = h.said.get(id); if (was) { was.reopened = true; begins(id); } return; }
      case 'echoSuppressed': if (h.turn?.id === id) { stopTimer(); h.turn = null; h.loudAt = 0; h.c.send('voice.heard', { text: '', final: false }); } break;
      case 'final': if (!text) return; h.turn = { id, text }; stopTimer(); if (e.provisional === true && !h.done) h.timer = setTimer(take, settleMs); else take(); break;   // he pressed Done: nothing more of it is coming
      default:
    }
    changed(mine);
  }
  function finish(of) { stopTimer(); of.over = true; if (h === of) h = null; changed(of); }
  return {
    /** What the Mac's own microphone is doing, as LocAI Voice last said. */
    get mac() { return { ...mac }; },
    /** A new talk. The one before it, if he only just ended it, gives its last sentence first. */
    begin(c, { check = false, aloud = false } = {}) { if (h) { if (h.turn) take(); finish(h); } h = { c, check, aloud, last: null, joins: null, done: false, turn: null, timer: null, loudAt: 0, over: false, said: new Map(), looks: new Set() }; },
    /** A piece of his sound was taken: was he speaking just now? */
    sound(c, pcm) { if (h?.c !== c) return; const b = Buffer.from(pcm, 'base64'); let sum = 0, n = 0; for (let i = 0; i + 1 < b.length; i += 8) { const v = b.readInt16LE(i); sum += v * v; n++; } if (n && Math.sqrt(sum / n) > LOUD) h.loudAt = now(); },
    /** He is done: resolves once his last sentence was taken. */
    async lastWords(c) {
      if (h?.c !== c) return;
      const mine = h; mine.aloud = false; mine.done = true;   // he put the phone down: her answer is in the conversation, not said to nobody
      if (!mine.turn && mine.loudAt && now() - mine.loudAt < JUST_NOW_MS) await until(mine, () => !!mine.turn || !mine.loudAt, firstWordMs);
      if (mine.turn) await until(mine, () => !mine.turn, lastWordsMs);
      if (h === mine && mine.turn) take();
    },
    /** The ears went back: half a sentence of a line that broke is not sent as if he had finished it. */
    end(c) { if (h?.c === c) finish(h); },
    /** One event of LocAI Voice. True: it was his words from the phone, and the window is not told. */
    event(e) {
      switch (e?.type) {
        case 'remoteAudioAck': return true;   // the phone has its answer already (link-voice.mjs `sound`)
        case 'micStarted': if (e.remote === true) return (remoteCapture = true); remoteCapture = false; Object.assign(mac, { listening: true, ambient: false, input: typeof e.input?.name === 'string' ? e.input.name.slice(0, 80) : null }); return false;
        case 'ambientArmed': mac.ambient = true; return false;
        case 'micStopped': if (remoteCapture) { remoteCapture = false; return true; } Object.assign(mac, { listening: false, ambient: false }); return false;
        case 'helperExited': Object.assign(mac, { listening: false, ambient: false }); remoteCapture = false; macs.clear(); phones.clear(); return false;   // the next one numbers from the beginning
        default:
      }
      if (!WORDS.has(e?.type)) return false;
      const id = e.turnId === undefined ? null : String(e.turnId);
      if (id === null) return !!h;
      if (macs.has(id)) return false;
      if (!phones.has(id)) { if (!h) { keepIn(macs, id); return false; } keepIn(phones, id); }
      if (h) heard(e);
      return true;
    },
  };
}
