// ── scripts/tai-store/noticer.mjs (v6.8.7.3 D2) — what TAI picks up from a finished conversation ──
//
// After a session ends and the Mac is idle, Apple's on-device model reads the owner's own turns and proposes what is
// worth keeping, as typed output (keep, text, kind, category, subject), one turn at a time, so each memory names the turn
// it came from. Nothing here asks the owner to approve anything; everything it keeps shows in the "TAI learned" log.
//
//   · From the owner's own words only: never TAI's words, web pages, Mail, tool output or rehearsals. Turns after a
//     private-source read in the same session are left out too (when in doubt, don't keep it).
//   · Worth keeping: stable facts about the owner, preferences, ongoing projects, decisions, commitments and dates.
//   · At most MAX_PER_SESSION per session; each lands as `noticed` and fades in 30 days unless reinforced (memory.mjs).
//   · Explicit-only: health, money, other people's private details, anything from Mail. A deterministic screen AND the
//     model's own category must both clear a memory. The owner can still say "remember…" for any of these.
//   · A proposed memory must be grounded in the turn's own words (GROUNDING), so TAI does not invent memories.
//   · "Remember…" turns are the learner's (core); "keep"/"save" an object is the Desk Lab's (D8). Both are skipped here.
//
// The finished session's summary is saved as an `episode` (kind) with its date and a link to the transcript, made from
// the turns that carry no private source.
import { NOTICE_CATEGORIES, NEAR_DUPLICATE, wordSimilarity } from './memory.mjs';
const UNSURE_DROP = Object.freeze({ 'held-during-playback': 'heldDuringPlayback', 'suppressed-words': 'suppressedWords', 'overlapping-audio': 'overlappingAudio', 'closed-while-voiced': 'closedWhileVoiced' });
import { explicitOnly } from './explicit-screen.mjs';

export const MAX_PER_SESSION = 5;
export const MAX_TURNS_READ = 14;
export const GROUNDING = 0.6;
/** Session modes TAI learns from: live local conversations. Never rehearsals, notes or remote voices. */
export const NOTICING_MODES = Object.freeze(['qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text', 'macgpt']);
export const MODEL_CATEGORIES = Object.freeze([...NOTICE_CATEGORIES, 'health', 'money', 'other-person', 'small-talk', 'one-off-question', 'other']);
const KEEPABLE = new Set(NOTICE_CATEGORIES);
const KINDS = Object.freeze(['fact', 'preference', 'event', 'note']);

/* v6.8.8.6 session 4 (D7; the check-up's memory skills n1, n2, r4 and r5 have missed since 11-29, n7 and r5 since 11-28).
   Cause: corrective G3 (a019a6be, 11-28) rewrote these instructions. Its worked example was a passing remark of Ty's kept
   as a memory ("Ty works fast and chaotically and wants help with his computer."), which teaches the opposite of "passing
   remarks are not worth keeping" (n1 small talk, n2 a one-off request and n7 "I might look at some new speakers" are now
   kept); and it asked for "one distilled fact or preference", which leaves out the decisions and commitments it lists just
   before (r4 a decision, r5 a commitment: not kept, or refused as not distilled). Now: no worked example, and the sentence
   states whichever of the six it is. G3's refusals (judgeProposal: opens with Ty, no quote, two content words) stand. */
export const NOTICE_INSTRUCTIONS = "You read one thing Ty said to TIA, their assistant, and decide whether it states something lasting about Ty that is worth remembering: a stable fact about them, a preference, an ongoing project, a decision they made, a commitment, or a date that matters. Small talk, greetings, one-off questions and requests, and passing remarks or maybes are not worth keeping. Use only what Ty's own words say; never add or guess anything. Ty correcting a word TIA heard or read wrong, or spelling a word out for her, is not a preference or a fact about him: set keep to false. When it is worth keeping, write it as one plain sentence that starts with \"Ty\" and states the fact, preference, project, decision, commitment or date in his terms, without filler and without quoting him. When his words stop mid-thought, set keep to false. When unsure, set keep to false.";
export const NOTICE_SCHEMA = Object.freeze({
  name: 'NoticedMemory',
  fields: [
    { name: 'keep', kind: 'boolean', description: 'True only if this states something lasting about Ty worth remembering.' },
    { name: 'text', kind: 'string', description: 'One plain sentence starting with "Ty" that states what is worth keeping, in his terms (not a quote, no filler). Empty when keep is false.' },
    { name: 'kind', kind: 'enum', choices: [...KINDS], description: 'fact, preference, event (a commitment or date), or note.' },
    { name: 'category', kind: 'enum', choices: [...MODEL_CATEGORIES], description: 'What it is about. Use health, money or other-person when it concerns those.' },
    { name: 'subject', kind: 'string', description: 'Two or three words naming the subject, e.g. "Mac memory" or "favourite DAW".' },
    /* v6.8.8.6 session 2B (Gate A2 item 5): a fact filed under "commitment" ("Ty is in a long-term commitment.") became a
       to-do on Today. Whether something is owed is now the model's own typed answer, never a phrase list: only an owed
       commitment becomes an open loop (standing/board.ts). */
    { name: 'owed', kind: 'boolean', description: 'True only when Ty still has to do something because of this (an action he owes or said he will do). False for a fact about him, a state he is in, a relationship, a preference, or something already done.' },
  ],
});
/* v6.8.8.6 session 5B (R6): tai-mxc8s1ad's carried summary turned a failed search into a want ("you're still hunting for
   a bread-specific flower list") and his spelled-out correction into a preference ("preferring flour with F-L-O-U-R in the
   name"). Cause: every summary instruction says to keep what is left open, with nothing saying what a failed lookup or a
   correction of her is. The summaries (here, appleBrain.ts's rolling summary and LocAI Senses' compaction) and the noticer
   now say it. */
export const SUMMARY_NOT_WANTS = 'A web search that found nothing, and Ty correcting a word TIA heard or read wrong, are not things he wants or prefers: say them as what happened, or leave them out.';
export const EPISODE_INSTRUCTIONS = `Summarize conversations faithfully and briefly. Keep what was asked, what was decided and anything left open. ${SUMMARY_NOT_WANTS} No commentary.`;
// v6.8.8.3 Gate C: the same call also names the conversation (TIA › Activity › Conversations shows it), kept as the episode's subject.
export const EPISODE_SCHEMA = Object.freeze({ name: 'Episode', fields: [{ name: 'summary', kind: 'string', description: 'The summary, under 90 words.' }, { name: 'title', kind: 'string', description: 'A title for this conversation, three to seven words, as Ty would name it. No quotation marks.' }] });
export const EPISODE_TITLE_CHARS = 72;

/* ── the deterministic screen (explicit-only categories): explicit-screen.mjs, shared with the handover note (v6.8.7.4 D3) ── */
export { explicitOnly };

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const wordCount = (s) => clean(s).split(' ').filter(Boolean).length;
const REMEMBER = /^(?:(?:hey\s+)?tai[,\s]+)?(?:please\s+)?(?:remember|don't forget|do not forget|note)\b/i;
// Mirrors isObjectPhrase in src/utils/tai/objects/objectIntents.ts (v6.8.7.3 D8; tests hold the two together): every
// "keep…"/"save…" except idioms like "keep in mind", "forget this/that…", "delete this object", and the recall phrases
// "show me my …" / "bring back my …". "Remember…" is checked first and is never an object phrase.
const OBJECT_PHRASE = /^(?:(?:hey\s+)?tai[,\s]+)?(?:please\s+)?(?:(?:keep|save)\b(?!\s+(?:in mind|track|an eye|going|on|up|it up|quiet|calm|in touch|away|out|still|me|us|warm|it together|at it|doing|trying|working|telling|asking|reminding|thinking|that in mind|this in mind|it in mind|it short|it simple|it down|time|money|energy|face)\b)|forget\b(?:\s+(?:this|that|it|the|my)\b.*)?$|(?:delete|remove|discard)\s+(?:this|that|the)\s+(?:object|replica|kept object)\b|(?:show me|bring back|bring up|get back|show)\s+(?:my|the)\s)|\b(?:keep|save|forget) this object\b/i;
/** Whether the memory side skips these words as being about a kept object (D8). */
export const isObjectPhraseForMemory = (text) => OBJECT_PHRASE.test(String(text ?? '').replace(/\s+/g, ' ').trim());
const FIRST_PERSON = /\b(i|i'm|i've|i'll|i'd|my|mine|me|we|we're|we've|our)\b/i;
/** Owner turns worth showing the model at all: his own finished statements, in the first person, not questions,
 *  not commands for other features, not his direct answer to a private-source read. Newest MAX_TURNS_READ.
 *
 *  v6.8.8.3 Gate E1. Named from code (memory-1 confirms it on Ty's Mac): once any turn of a session carried a private
 *  source, EVERY later turn of Ty's was dropped for the rest of the session ("restrictedSeen" never cleared). Restriction
 *  spreads by lineage to every later local reply (sourcePolicy.ts), and a conversation carried on from the last one
 *  brings its restrictions with it (memory/thread.ts), so after one Reminders or Mail read, or a carried thread, a whole
 *  conversation's statements were never shown to the model, while its summary (made without those turns) was still
 *  saved: summaries only, no facts. Now only the turn that carries a private source, and Ty's very next turn (which may
 *  be about what was just read), are left out; what he says after that about himself is his own words again. The
 *  explicit-only screen, the grounding check and the invented-specifics check are unchanged.
 *  `screenTurns` also counts why each of his turns was left out (counts only), for the stored noticing row. */
export function screenTurns(session) {
  const out = [], dropped = {};
  const drop = (why) => { dropped[why] = (dropped[why] ?? 0) + 1; };
  let afterRestricted = false, userTurns = 0;
  for (const t of Array.isArray(session?.turns) ? session.turns : []) {
    if (t?.role !== 'user') { if (t?.restricted) afterRestricted = true; continue; }
    userTurns++;
    if (t?.restricted) { afterRestricted = true; drop('restricted'); continue; }
    if (afterRestricted) { afterRestricted = false; drop('afterRestricted'); continue; }
    // v6.8.8.4 B1 (Ty's 11-29 session: a TV in the room and garbled joins became two memories, one in the handover
    // note's "In progress"): a turn the voice layer was unsure of is never noticed. Decided from the turn's own fields
    // (memory/observer.ts unsureOf), never from its words: held as speech over her playback, joined from words LocAI
    // Voice suppressed, re-reported over audio already answered, or closed while the input was still voiced.
    if (UNSURE_DROP[t?.unsure]) { drop(UNSURE_DROP[t.unsure]); continue; }
    const text = clean(t.text);
    if (wordless(text)) { drop('wordless'); continue; }   // v6.8.8 close (F13): a turn with no words is never noticed
    const n = wordCount(text);
    if (n < 4) { drop('tooShort'); continue; }
    if (n > 80 || text.length > 600) { drop('tooLong'); continue; }
    if (/\?\s*$/.test(text) || /^(what|why|how|when|where|who|which|can|could|would|should|is|are|do|does|did|will)\b/i.test(text)) { drop('question'); continue; }
    if (REMEMBER.test(text)) { drop('remember'); continue; }
    if (OBJECT_PHRASE.test(text)) { drop('objectPhrase'); continue; }
    if (!FIRST_PERSON.test(text)) { drop('notFirstPerson'); continue; }
    // v6.8.8.4 B1: near-identical sentences of one session (a phrase heard twice, a join that repeated it) are kept once.
    if (out.some((o) => wordSimilarity(o.text, text) >= NEAR_DUPLICATE)) { drop('nearDuplicate'); continue; }
    out.push({ id: String(t.id ?? '').slice(0, 120), text });
  }
  if (out.length > MAX_TURNS_READ) dropped.overLimit = out.length - MAX_TURNS_READ;
  return { turns: out.slice(-MAX_TURNS_READ), dropped, userTurns };
}
export const candidateTurns = (session) => screenTurns(session).turns;

const STOP = new Set(['the', 'owner', 'owners', 'boss', 'ty', 'and', 'that', 'this', 'with', 'for', 'are', 'was', 'has', 'have', 'had', 'his', 'her', 'their', 'they', 'them', 'you', 'your', 'said', 'says', 'likes', 'prefers', 'uses', 'use', 'like', 'prefer', 'is', 'on', 'in', 'to', 'of', 'a', 'an', 'it', 'its', 'at', 'as', 'be', 'i', 'my', 'me', 'we', 'our', "i'm", "i've"]);
const stem = (w) => w.replace(/(ing|ed|es|s)$/, '');
const content = (s) => (String(s).toLowerCase().match(/[a-z0-9']+/g) ?? []).filter(w => w.length > 1 && !STOP.has(w)).map(stem);
/** How much of a proposed memory's content is in the owner's own words (0–1). */
export function grounding(memoryText, turnText) {
  const m = content(memoryText), t = new Set(content(turnText));
  return m.length ? m.filter(w => t.has(w)).length / m.length : 0;
}

/** v6.8.8.2 Gate C (C4, check-up case n7). Cause: grounding is a share of content words, so a proposal mostly in Ty's
 *  words that adds one specific of the model's own ("Ty might look at some new Genelec speakers": 4 of 5 content words
 *  his) passed at GROUNDING 0.6, and an invented brand was kept for "I might look at some new speakers at some point."
 *  A specific is a name (a capitalised word that does not open a sentence) or a number; a proposal may carry one only
 *  when Ty said it. Read from the words' form, never a list of words. Returns the invented specifics (lower case). */
export function inventedSpecifics(memoryText, turnText) {
  const said = new Set((String(turnText).toLowerCase().match(/[a-z0-9']+/g) ?? []).flatMap(w => [w, stem(w)]));
  const out = [];
  const re = /[A-Za-z0-9][A-Za-z0-9'-]*/g; let m;
  const text = String(memoryText);
  while ((m = re.exec(text))) {
    const word = m[0], before = text.slice(0, m.index).trimEnd();
    const opens = !before || /[.!?:"“(]$/.test(before);
    const specific = /\d/.test(word) || (/^[A-Z]/.test(word) && !opens);
    if (!specific) continue;
    // A word Ty said whole is his ("I'm", "TAI"). Otherwise each hyphen part counts by its base: a contraction or
    // possessive ending ("'m", "'s", "'ve") is the grammar of a word he said, not a new specific ("Ty's", "Harbour's").
    const lower = word.toLowerCase();
    if (STOP.has(lower) || said.has(lower)) continue;
    const parts = lower.split('-').map(p => p.replace(/'.*$/, '')).filter(Boolean);
    if (parts.every(p => STOP.has(p) || said.has(p) || said.has(stem(p)))) continue;
    out.push(word.toLowerCase());
  }
  return out;
}

/** Judge one model proposal for one turn. Returns { keep: memory } or { refuse: reason }. */
export function judgeProposal(turn, values) {
  const screen = explicitOnly(turn.text);
  if (screen) return { refuse: `explicit-only:${screen}` };
  const v = values ?? {};
  if (v.keep !== true) return { refuse: 'not-worth-keeping' };
  const category = String(v.category ?? '');
  if (!KEEPABLE.has(category)) return { refuse: ['health', 'money', 'other-person'].includes(category) ? `explicit-only:${category}` : `category:${category.slice(0, 24) || 'none'}` };
  const text = clean(v.text);
  if (text.length < 8 || text.length > 240) return { refuse: 'text-length' };
  if (explicitOnly(text)) return { refuse: `explicit-only:${explicitOnly(text)}` };
  if (grounding(text, turn.text) < GROUNDING) return { refuse: 'not-in-the-owners-words' };
  if (inventedSpecifics(text, turn.text).length) return { refuse: 'invented-specific' };   // C4 (n7): a name or number Ty never said
  /* v6.8.8.3 corrective G3 (item 2). Cause: a proposal that did not open with "Ty" was stored as the turn itself,
     `Ty said: "<his words>"` (it kept "Ty said: like work assistance and things like, you know, working on my computer…").
     Only a distilled sentence about Ty is kept: one that opens with Ty (or "the owner"), quotes nothing, and states at
     least two content words of its own; anything else is refused, with its reason, and nothing is stored. */
  if (!/^(?:ty|the (?:boss|owner))\b/i.test(text) || /^ty said\b/i.test(text) || /["“”]/.test(text)) return { refuse: 'not-distilled' };
  if (content(text).length < 2) return { refuse: 'fragment' };
  return { keep: { text: text.replace(/^the (?:boss|owner)\b/i, 'Ty'), kind: KINDS.includes(v.kind) ? v.kind : 'fact', category, subject: clean(v.subject).slice(0, 60) || null, owed: v.owed === true, turnId: turn.id } };
}

const WHY = { 'about-you': 'a fact about you', preference: 'a preference of yours', project: 'something you are working on', decision: 'a decision you made', commitment: 'something you committed to', date: 'a date that matters to you' };

/**
 * Notice what is worth keeping from one finished session.
 * @param session { sessionId, mode, startedAt, turns: [{ id, role: 'user'|'assistant', text, restricted? }] }
 * @param deps { decide(prompt, instructions, schema, signal?) → Promise<{ values }>, store (memory.mjs), now?, signal? }
 */
export async function noticeSession(session, { decide, store, now = () => Date.now(), signal = null }) {
  const report = { sessionId: String(session?.sessionId ?? '').slice(0, 120), read: 0, proposed: 0, kept: [], reinforced: [], refused: [], userTurns: 0, candidates: 0, dropped: {} };
  if (!NOTICING_MODES.includes(session?.mode)) return { ...report, skipped: 'mode' };
  const screened = screenTurns(session), turns = screened.turns;
  report.userTurns = screened.userTurns; report.candidates = turns.length; report.dropped = screened.dropped;
  for (const turn of turns) {
    if (signal?.aborted) return { ...report, skipped: 'interrupted' };
    if (report.kept.length + report.reinforced.length >= MAX_PER_SESSION) break;
    report.read++;
    const screen = explicitOnly(turn.text);
    if (screen) { report.refused.push({ turnId: turn.id, reason: `explicit-only:${screen}` }); continue; }   // never shown to the model
    let values;
    try { values = (await decide(`Ty said: ${turn.text}`, NOTICE_INSTRUCTIONS, NOTICE_SCHEMA, signal)).values; }
    catch (e) { if (signal?.aborted) return { ...report, skipped: 'interrupted' }; report.refused.push({ turnId: turn.id, reason: 'model-unavailable' }); continue; }
    if (values?.keep === true) report.proposed++;
    const j = judgeProposal(turn, values);
    if (j.refuse) { report.refused.push({ turnId: turn.id, reason: j.refuse }); continue; }
    const at = new Date(now()).toISOString().slice(0, 10);
    const r = store.put({ text: j.keep.text, kind: j.keep.kind, source: 'tai-noticed', category: j.keep.category, subject: j.keep.subject, owed: j.keep.owed === true,
      why: `You mentioned it in conversation on ${at}: ${WHY[j.keep.category]}.`, sourceRefs: [`turn:${turn.id}`, `session:${report.sessionId}`] }, { by: 'noticer', turnRef: turn.id });
    if (r.refused) report.refused.push({ turnId: turn.id, reason: r.refused });
    else if (r.duplicate) report.reinforced.push(r.memory.id);
    else report.kept.push(r.memory.id);
  }
  return report;
}

/** A turn with no letter or digit in any script ("." from the recognizer): no words to notice or summarize. */
export const wordless = (text) => !/[\p{L}\p{N}]/u.test(String(text ?? ''));
/** The lines an episode summary is made from: the owner's words and what TAI delivered, without private-source turns.
 *  v6.8.8 close (F16, F13): without a wordless user turn and the replies that answered it either. Echoes of her reply
 *  never reach here: the app leaves them (and the replies to them) out of the session it sends (memory/observer.ts
 *  endedSession, with memory/echo.ts's measure); this is the same rule for a wordless turn, on this side too. */
export function episodeTranscript(session, maxChars = 12_000) {
  const lines = [];
  let answering = false;
  for (const t of Array.isArray(session?.turns) ? session.turns : []) {
    if (t?.role === 'user') answering = wordless(t?.text);
    if (t?.restricted || answering) continue;
    const text = clean(t?.text);
    if (text) lines.push(`${t.role === 'user' ? 'Ty' : 'TIA'}: ${text.slice(0, 800)}`);
  }
  let out = lines.join('\n');
  if (out.length > maxChars) out = out.slice(out.length - maxChars);
  return { text: out, ownerTurns: lines.filter(l => l.startsWith('Ty:')).length, hasReply: lines.some(l => l.startsWith('TIA:')) };
}

/** Save a finished session's summary as an episode (dated, linked to its transcript). A session with no owner turn or no reply leaves none. */
export async function saveEpisode(session, { decide, store, signal = null }) {
  if (!NOTICING_MODES.includes(session?.mode)) return { saved: false, reason: 'mode' };
  const sessionId = String(session?.sessionId ?? '').slice(0, 120);
  if (!sessionId) return { saved: false, reason: 'no-session' };
  const t = episodeTranscript(session);
  // v6.8.7.3 Checkpoint A: a one-question conversation is still a conversation ("what did we talk about last time?"
  // found nothing after the owner's single-question sessions). It needs one owner turn and a reply of some length.
  if (t.ownerTurns < 1 || !t.hasReply || t.text.length < 80) return { saved: false, reason: 'too-short' };
  let summary = clean(session?.summary), title = '';
  if (!summary) {
    try { const v = (await decide(`Summarize this conversation in under 90 words. Keep what was asked, what was decided and what is still open. ${SUMMARY_NOT_WANTS} Then give it a short title.\n\n${t.text}`, EPISODE_INSTRUCTIONS, EPISODE_SCHEMA, signal)).values; summary = clean(v?.summary); title = clean(v?.title).slice(0, EPISODE_TITLE_CHARS); }
    catch { return { saved: false, reason: 'model-unavailable' }; }
  }
  if (summary.length < 20) return { saved: false, reason: 'no-summary' };
  const r = store.put({ text: summary.slice(0, 900), kind: 'episode', source: 'tai-noticed', createdAt: Number(session?.startedAt) || undefined, why: 'A summary of a past conversation.', ...(title ? { subject: title } : {}),
    // v6.8.7.4 D3: whether any turn of the session was made from a private source (its lineage included). The summary is
    // made without those turns, but the handover note takes the safer reading and leaves such a conversation out.
    sourceRefs: [`transcript:${sessionId}`, (session?.turns ?? []).some(t => t?.restricted) ? 'restricted:session' : 'restricted:none'], importKey: `episode:${sessionId}`.slice(0, 80) }, { by: 'noticer' });
  return { saved: !r.duplicate, id: r.memory?.id ?? null };
}

/**
 * The idle queue: sessions wait `idleMs` after they end, and yield while a conversation is live (setActive(true)).
 * One session at a time; an interrupted session is retried from its start (store.put de-duplicates what was kept).
 * v6.8.7.4 (the close, Ty's answer 5): `held()` is the memory governor for work on Apple's on-device model. Noticing runs
 * under memory pressure "warning" and waits only under "critical" (looked at again every `heldRecheckMs`).
 */
export const NOTICE_HELD_RECHECK_MS = 15_000;
export function createNoticeQueue({ decide, store, now = () => Date.now(), idleMs = 20_000, log = () => {}, schedule = setTimeout, held = () => false, heldRecheckMs = NOTICE_HELD_RECHECK_MS }) {
  const queue = []; let active = false, running = null, abort = null, timer = null; const reports = [];
  const kick = (delay) => { if (timer || running) return; timer = schedule(() => { timer = null; void run(); }, delay); timer?.unref?.(); };
  async function run() {
    if (running || active || !queue.length) return;
    let wait = false; try { wait = held() === true; } catch { wait = false; }
    if (wait) { kick(heldRecheckMs); return; }
    const session = queue[0]; abort = new AbortController();
    running = (async () => {
      const noticed = await noticeSession(session, { decide, store, now, signal: abort.signal });
      if (noticed.skipped === 'interrupted') return;   // stays queued
      const episode = await saveEpisode(session, { decide, store, signal: abort.signal }).catch(() => ({ saved: false, reason: 'error' }));
      queue.shift();
      reports.push({ at: now(), ...noticed, episode }); if (reports.length > 20) reports.shift();
      // v6.8.8.3 Gate E1: the decisions are stored (counts and reason codes), so they survive a restart and memory-1 can read them.
      try { store.logNotice?.(noticed, { episode: episode?.saved ? 'saved' : episode?.reason ?? 'not-saved', mode: session?.mode }); } catch (e) { log(`[tai-memory] noticing row not stored: ${e?.message ?? e}`); }
    })().catch(e => { queue.shift(); log(`[tai-memory] noticing skipped: ${e?.message ?? e}`); }).finally(() => { running = null; abort = null; if (queue.length && !active) kick(1000); });
    await running;
  }
  return {
    /** A session ended: read it once the Mac has been idle for a moment. */
    enqueue(session) { if (!session?.sessionId || queue.some(q => q.sessionId === session.sessionId)) return { queued: queue.length }; queue.push(session); if (queue.length > 10) queue.shift(); if (!active) kick(idleMs); return { queued: queue.length }; },
    /** A conversation is live (true) or over (false): noticing never runs alongside one. */
    setActive(on) { active = !!on; if (active) { abort?.abort(); if (timer) { clearTimeout(timer); timer = null; } } else if (queue.length) kick(idleMs); },
    idle: async () => { while (running || timer) { if (running) await running; else await new Promise(r => setTimeout(r, 5)); } },
    runNow: async () => { if (timer) { clearTimeout(timer); timer = null; } await run(); },
    status: () => ({ queued: queue.length, running: !!running, active, last: reports.at(-1) ?? null }),
    reports: () => reports.slice(),
  };
}
