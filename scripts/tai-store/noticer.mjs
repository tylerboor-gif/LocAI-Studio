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
import { NOTICE_CATEGORIES } from './memory.mjs';

export const MAX_PER_SESSION = 5;
export const MAX_TURNS_READ = 14;
export const GROUNDING = 0.6;
/** Session modes TAI learns from: live local conversations. Never rehearsals, notes or remote voices. */
export const NOTICING_MODES = Object.freeze(['qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text', 'macgpt']);
export const MODEL_CATEGORIES = Object.freeze([...NOTICE_CATEGORIES, 'health', 'money', 'other-person', 'small-talk', 'one-off-question', 'other']);
const KEEPABLE = new Set(NOTICE_CATEGORIES);
const KINDS = Object.freeze(['fact', 'preference', 'event', 'note']);

export const NOTICE_INSTRUCTIONS = "You read one thing the owner said to TAI, their assistant, and decide whether it states something lasting about the owner that is worth remembering: a stable fact about them, a preference, an ongoing project, a decision they made, a commitment, or a date that matters. Small talk, one-off questions and passing remarks are not worth keeping. Use only what the owner's own words say; never add or guess anything. When unsure, set keep to false.";
export const NOTICE_SCHEMA = Object.freeze({
  name: 'NoticedMemory',
  fields: [
    { name: 'keep', kind: 'boolean', description: 'True only if this states something lasting about the owner worth remembering.' },
    { name: 'text', kind: 'string', description: 'One short sentence starting with "The owner", restating only what they said. Empty when keep is false.' },
    { name: 'kind', kind: 'enum', choices: [...KINDS], description: 'fact, preference, event (a commitment or date), or note.' },
    { name: 'category', kind: 'enum', choices: [...MODEL_CATEGORIES], description: 'What it is about. Use health, money or other-person when it concerns those.' },
    { name: 'subject', kind: 'string', description: 'Two or three words naming the subject, e.g. "Mac memory" or "favourite DAW".' },
  ],
});
export const EPISODE_INSTRUCTIONS = 'Summarize conversations faithfully and briefly. Keep what was asked, what was decided and anything left open. No commentary.';
export const EPISODE_SCHEMA = Object.freeze({ name: 'Episode', fields: [{ name: 'summary', kind: 'string', description: 'The summary, under 90 words.' }] });

/* ── the deterministic screen (explicit-only categories) ── */
const HEALTH = /\b(doctor|dr\.|physician|therapist|therapy|psychiatr\w*|diagnos\w*|medication|medicine|meds|prescri\w*|dosage|\d+\s?mg|surgery|hospital|clinic|symptom\w*|illness|disease|cancer|diabet\w*|asthma|allerg\w*|depress\w*|anxiety|adhd|autis\w*|pregnan\w*|blood pressure|cholesterol|injur\w*|chronic|migraine\w*|insomnia|rehab|sober|sobriety|disorder|mental health|my weight|blood test|biopsy|chemo\w*|insulin|antidepress\w*)\b/i;
const MONEY = /(\$\s?\d|£\s?\d|€\s?\d|\b\d[\d,.]*\s?(dollars|bucks|usd|grand|k a year|k per year)\b|\b(salary|income|paycheck|wage|bonus|debt|loan|mortgage|rent is|credit card|bank account|account number|routing number|savings|net worth|invest\w*|stocks?|crypto|bitcoin|tax(es)?|irs|owe|owes|owed|budget is|afford|bankrupt\w*|insurance premium|pay(ing)? off|my bank|401k|ira|pension|inheritance|lawsuit|settlement)\b)/i;
const OTHER_PERSON = /\b(my (wife|husband|partner|girlfriend|boyfriend|fianc[eé]e?|ex|mom|mum|mother|dad|father|son|daughter|kid|kids|child|children|brother|sister|sibling|uncle|aunt|cousin|grand(ma|pa|mother|father|son|daughter)|niece|nephew|in-laws?|friend|buddy|neighbou?r|boss|manager|coworker|colleague|client|landlord|roommate|bandmate|drummer|bassist|guitarist|singer)\w*|(he|she|they)('s| is| was| has| had| said| told| thinks?| wants?| needs?)|(his|her|their) (health|money|job|marriage|divorce|problem|secret|address|number))\b/i;
const NAMED_PERSON = /(?:^|[\s,;])(?!(?:I|I'm|I've|I'll|I'd|Today|Tomorrow|Yesterday|Tonight|This|That|These|Those|There|Here|What|Which|Everything|Something|Nothing|Everyone|Someone|The|Then|Now|Also|Well|And|But|Its|Our|Your|Their|His|Her|She|They|You|One|Each|Most|Some|Maybe|Music|Work|Home|Studio|TAI|LocAI|Mac|MacBook|iPhone|iPad|Apple|Qwen|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Logic|Ableton|Pro|Tools|GitHub|Chrome|Safari|Xcode|Desk|Lab)\b)[A-Z][a-z]{2,}\b(?:\s+(?:said|told|thinks|wants|needs|is|was|has|had|and I|and me)\b|'s\b)/;
const MAIL = /\b(e-?mail|inbox|the message from|that message|wrote to me|sent me)\b/i;
/** Why this turn can only be remembered when the owner says "remember…", or null when it clears the screen. */
export function explicitOnly(text) {
  const t = String(text ?? '');
  if (HEALTH.test(t)) return 'health';
  if (MONEY.test(t)) return 'money';
  if (OTHER_PERSON.test(t) || NAMED_PERSON.test(t)) return 'other-person';
  if (MAIL.test(t)) return 'mail';
  return null;
}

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
 *  not commands for other features, not after a private-source read. Newest MAX_TURNS_READ. */
export function candidateTurns(session) {
  const out = [];
  let restrictedSeen = false;
  for (const t of Array.isArray(session?.turns) ? session.turns : []) {
    if (t?.restricted) { restrictedSeen = true; continue; }
    if (t?.role !== 'user' || restrictedSeen) continue;
    const text = clean(t.text);
    const n = wordCount(text);
    if (n < 4 || n > 80 || text.length > 600) continue;
    if (/\?\s*$/.test(text) || /^(what|why|how|when|where|who|which|can|could|would|should|is|are|do|does|did|will)\b/i.test(text)) continue;
    if (REMEMBER.test(text) || OBJECT_PHRASE.test(text) || !FIRST_PERSON.test(text)) continue;
    out.push({ id: String(t.id ?? '').slice(0, 120), text });
  }
  return out.slice(-MAX_TURNS_READ);
}

const STOP = new Set(['the', 'owner', 'owners', 'and', 'that', 'this', 'with', 'for', 'are', 'was', 'has', 'have', 'had', 'his', 'her', 'their', 'they', 'them', 'you', 'your', 'said', 'says', 'likes', 'prefers', 'uses', 'use', 'like', 'prefer', 'is', 'on', 'in', 'to', 'of', 'a', 'an', 'it', 'its', 'at', 'as', 'be', 'i', 'my', 'me', 'we', 'our', "i'm", "i've"]);
const stem = (w) => w.replace(/(ing|ed|es|s)$/, '');
const content = (s) => (String(s).toLowerCase().match(/[a-z0-9']+/g) ?? []).filter(w => w.length > 1 && !STOP.has(w)).map(stem);
/** How much of a proposed memory's content is in the owner's own words (0–1). */
export function grounding(memoryText, turnText) {
  const m = content(memoryText), t = new Set(content(turnText));
  return m.length ? m.filter(w => t.has(w)).length / m.length : 0;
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
  return { keep: { text: /^the owner\b/i.test(text) ? text : `The owner said: "${clean(turn.text).slice(0, 200)}"`, kind: KINDS.includes(v.kind) ? v.kind : 'fact', category, subject: clean(v.subject).slice(0, 60) || null, turnId: turn.id } };
}

const WHY = { 'about-you': 'a fact about you', preference: 'a preference of yours', project: 'something you are working on', decision: 'a decision you made', commitment: 'something you committed to', date: 'a date that matters to you' };

/**
 * Notice what is worth keeping from one finished session.
 * @param session { sessionId, mode, startedAt, turns: [{ id, role: 'user'|'assistant', text, restricted? }] }
 * @param deps { decide(prompt, instructions, schema, signal?) → Promise<{ values }>, store (memory.mjs), now?, signal? }
 */
export async function noticeSession(session, { decide, store, now = () => Date.now(), signal = null }) {
  const report = { sessionId: String(session?.sessionId ?? '').slice(0, 120), read: 0, proposed: 0, kept: [], reinforced: [], refused: [] };
  if (!NOTICING_MODES.includes(session?.mode)) return { ...report, skipped: 'mode' };
  const turns = candidateTurns(session);
  for (const turn of turns) {
    if (signal?.aborted) return { ...report, skipped: 'interrupted' };
    if (report.kept.length + report.reinforced.length >= MAX_PER_SESSION) break;
    report.read++;
    const screen = explicitOnly(turn.text);
    if (screen) { report.refused.push({ turnId: turn.id, reason: `explicit-only:${screen}` }); continue; }   // never shown to the model
    let values;
    try { values = (await decide(`The owner said: ${turn.text}`, NOTICE_INSTRUCTIONS, NOTICE_SCHEMA, signal)).values; }
    catch (e) { if (signal?.aborted) return { ...report, skipped: 'interrupted' }; report.refused.push({ turnId: turn.id, reason: 'model-unavailable' }); continue; }
    if (values?.keep === true) report.proposed++;
    const j = judgeProposal(turn, values);
    if (j.refuse) { report.refused.push({ turnId: turn.id, reason: j.refuse }); continue; }
    const at = new Date(now()).toISOString().slice(0, 10);
    const r = store.put({ text: j.keep.text, kind: j.keep.kind, source: 'tai-noticed', category: j.keep.category, subject: j.keep.subject,
      why: `You mentioned it in conversation on ${at}: ${WHY[j.keep.category]}.`, sourceRefs: [`turn:${turn.id}`, `session:${report.sessionId}`] }, { by: 'noticer', turnRef: turn.id });
    if (r.refused) report.refused.push({ turnId: turn.id, reason: r.refused });
    else if (r.duplicate) report.reinforced.push(r.memory.id);
    else report.kept.push(r.memory.id);
  }
  return report;
}

/** The lines an episode summary is made from: the owner's words and what TAI delivered, without private-source turns. */
export function episodeTranscript(session, maxChars = 12_000) {
  const lines = [];
  for (const t of Array.isArray(session?.turns) ? session.turns : []) {
    if (t?.restricted) continue;
    const text = clean(t?.text);
    if (text) lines.push(`${t.role === 'user' ? 'Owner' : 'TAI'}: ${text.slice(0, 800)}`);
  }
  let out = lines.join('\n');
  if (out.length > maxChars) out = out.slice(out.length - maxChars);
  return { text: out, ownerTurns: lines.filter(l => l.startsWith('Owner:')).length, hasReply: lines.some(l => l.startsWith('TAI:')) };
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
  let summary = clean(session?.summary);
  if (!summary) {
    try { summary = clean((await decide(`Summarize this conversation in under 90 words. Keep what was asked, what was decided and what is still open.\n\n${t.text}`, EPISODE_INSTRUCTIONS, EPISODE_SCHEMA, signal)).values?.summary); }
    catch { return { saved: false, reason: 'model-unavailable' }; }
  }
  if (summary.length < 20) return { saved: false, reason: 'no-summary' };
  const r = store.put({ text: summary.slice(0, 900), kind: 'episode', source: 'tai-noticed', createdAt: Number(session?.startedAt) || undefined, why: 'A summary of a past conversation.',
    sourceRefs: [`transcript:${sessionId}`], importKey: `episode:${sessionId}`.slice(0, 80) }, { by: 'noticer' });
  return { saved: !r.duplicate, id: r.memory?.id ?? null };
}

/**
 * The idle queue: sessions wait `idleMs` after they end, and yield while a conversation is live (setActive(true)).
 * One session at a time; an interrupted session is retried from its start (store.put de-duplicates what was kept).
 */
export function createNoticeQueue({ decide, store, now = () => Date.now(), idleMs = 20_000, log = () => {}, schedule = setTimeout }) {
  const queue = []; let active = false, running = null, abort = null, timer = null; const reports = [];
  const kick = (delay) => { if (timer || running) return; timer = schedule(() => { timer = null; void run(); }, delay); timer?.unref?.(); };
  async function run() {
    if (running || active || !queue.length) return;
    const session = queue[0]; abort = new AbortController();
    running = (async () => {
      const noticed = await noticeSession(session, { decide, store, now, signal: abort.signal });
      if (noticed.skipped === 'interrupted') return;   // stays queued
      const episode = await saveEpisode(session, { decide, store, signal: abort.signal }).catch(() => ({ saved: false, reason: 'error' }));
      queue.shift();
      reports.push({ at: now(), ...noticed, episode }); if (reports.length > 20) reports.shift();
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
