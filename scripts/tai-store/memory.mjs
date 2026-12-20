// ── scripts/tai-store/memory.mjs (v6.8.5 M7) — TAI's one master memory, launcher-side ──
//
// `.locai/tai/memory/memory.sqlite` (node:sqlite) implements MemoryContract v1 (src/utils/tai/contracts/memory.ts):
// TAI's own memory family, independent of any brain, so it survives clearing Chrome's site data. Every change is also
// journalled to `memory.export.jsonl` (the fallback while node:sqlite is experimental); deleting a memory rewrites the
// journal without its text, so a delete is a delete.
//
// Embeddings are model-tagged. Ranking uses only vectors from the current model; changing the backend (or a macOS
// update changing the Apple model's revision) re-indexes instead of mixing vectors. The "apple-nl" backend is computed
// here through LocAI Senses (under the owner's Language consent); "keyword" needs nothing; a browser backend posts its
// own vectors. Search falls back to keywords, labelled as such, whenever vectors are missing.
//
// The "TAI learned" log records what TAI learned and every correction and deletion; a deletion scrubs the text there too.
import { inWindows, testRunOf, memoryFromTestRun } from './testRun.mjs';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { openStore } from './sqlite.mjs';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';

export const MEMORY_KINDS = Object.freeze(['fact', 'preference', 'person', 'event', 'note', 'episode']);
export const MEMORY_SOURCES = Object.freeze(['owner', 'tai-learned', 'imported', 'tai-verified', 'tai-noticed']);
// v6.8.7.3 D2 — tiers. `core`: the owner said "remember…" (or added it himself): never fades, first in line for the
// budget. `known`: earned its place (or imported, a verified record, a past conversation). `noticed`: TAI picked it up
// from the owner's own words; it fades after NOTICED_TTL_MS unless reinforced PROMOTE_AFTER times, each reinforcement
// resetting the clock. An expired memory is deleted, text included. `episode` (a kind) is a past conversation's summary.
export const MEMORY_TIERS = Object.freeze(['core', 'known', 'noticed']);
export const NOTICED_TTL_MS = 30 * 86_400_000;
export const PROMOTE_AFTER = 2;
/** Categories TAI may keep by himself. Health, money, other people's private details and anything from Mail are
 *  explicit-only: the owner can still say "remember…" for them (noticer.mjs screens them out). */
export const NOTICE_CATEGORIES = Object.freeze(['about-you', 'preference', 'project', 'decision', 'commitment', 'date']);
const MAX_EPISODES = 500;
// v6.8.6.2 Gate E: a `tai-verified` memory is a verified outcome. Only LocAI's verifier writes one (`by: 'verifier'`), and
// only citing an Activity Ledger entry whose current outcome is verified (`isVerifiedActivity`). Anything else is refused.
export const MEMORY_BACKENDS = Object.freeze(['apple-nl', 'keyword', 'browser']);
const MAX_TEXT = 2000, MAX_MEMORIES = 10000, EMBED_BATCH = 32;
/* v6.8.8 Gate M (item 1) — scripted windows. Cause (Ty's transcripts of 2026-11-21): TAI's memory learned from LocAI's
   own scripted runs and repeated them as Ty's words ("three shelves above the studio desk for the small synths…" is
   sentence 16 of the speed check). Nothing marked a scripted conversation: the speed check types through the real
   composer and the voice probes have Ty speak scripted lines into a real conversation, so the noticer kept their turns
   and a summary (an episode, 'known', never fading), and every use TAI made of a memory during them reinforced it.
   The probe kit and the speed check now open a window (who opened it and when; timestamps only, never text) and close
   it when they end; an open window closes itself after SCRIPTED_MAX_MS. For a conversation that started inside one:
   session-ended queues nothing for the noticer, and 'used' with reinforce or confirmed is refused; while one is open,
   a put by 'tai' is refused. Each refusal is one "TAI learned" line. Ty's own actions (an owner put, an edit, a delete,
   a correction) are never refused. The memory probe's own marked records (PROBE_MARKER) are exempt. */
/* v6.8.8.7 session 1 (Gate R): a `replay` window (TIA › Check-up › Conversation replay) is a scripted window like the
   others, with one difference: the replay measures whether she keeps what he tells her to keep ("I need you to remember
   that…", a made-up fact), so inside it a put by 'tai' of his explicit ask (source tai-learned: the in-turn keep or
   learner.ts) is stored, and the window records the id of each memory it let in. Closing the window removes each of them
   again, so a replay leaves nothing behind. A memory that was already there (a duplicate) is not recorded and stays. The
   noticer, reinforcement and every other put by 'tai' are refused as in any scripted window. */
export const SCRIPTED_BY = Object.freeze(['probe-kit', 'speed-check', 'replay']);
/** At most this many memories one replay window lets in (the replay asks for one). */
export const REPLAY_KEEPS_MAX = 8;
export const SCRIPTED_MAX_MS = 2 * 3_600_000;
/* v6.8.8.7 session 1 follow-up (F3): every scripted window closes itself, by the same path as its own close (so a replay
   window still removes what it let in): after its kind's time limit, and when the launcher starts (the store is opened
   once per launcher process, before any window of that process can exist, so a window still open then was left by an
   earlier run that never closed it: LocAI quit or crashed mid-run). The limits, about three times the longest run of
   each kind: the speed check (its longest part, continuity, waits up to five minutes for her note; about 7 minutes) and
   the conversation replay (about 8 minutes) 30 minutes; the probe kit 2 hours (a stage can wait on Ty, or up to 50
   minutes on the CI Mac in build-1). */
export const SCRIPTED_LIMIT_MS = Object.freeze({ 'probe-kit': SCRIPTED_MAX_MS, 'speed-check': 30 * 60_000, replay: 30 * 60_000 });
export const SCRIPTED_SKIPPED = 'Skipped: a scripted run';
const SCRIPTED_KEEP = 50;
// v6.8.7.4 D3 — the handover note: one row of its own kind ('handover') in this store, not a memory. TAI writes it for
// himself after a conversation (src/utils/tai/memory/handoverNote.ts); it READS memories and is never one: list, search,
// recall, the counts, noticing and the generic edit routes never see it. Only /tai/memory/handover reads and writes it.
export const HANDOVER_KIND = 'handover';
export const HANDOVER_ID = 'tai-handover-note';
export const HANDOVER_SCHEMA = 'locai-tai-handover/1';
// v6.8.8.2 Gate S (S3): 'private-cloud', the about-Ty lines the sleep pass had Apple's private cloud rewrite from the cleaned set.
export const HANDOVER_BY = Object.freeze(['apple-model', 'template', 'owner-edit', 'private-cloud']);
const HANDOVER_SECTIONS = Object.freeze(['about', 'inProgress', 'lately']);
const HANDOVER_MAX_LINES = 12, HANDOVER_MAX_LINE = 300;
/** The note as the store keeps it, or null when what was sent is not a note. Lines are plain text; nothing else is kept. */
export function sanitizeHandoverNote(n) {
  if (!n || typeof n !== 'object' || !HANDOVER_BY.includes(n.by) || !Number.isFinite(n.writtenAt) || !n.sections || typeof n.sections !== 'object') return null;
  const sections = {};
  for (const k of HANDOVER_SECTIONS) {
    const lines = Array.isArray(n.sections[k]) ? n.sections[k] : [];
    sections[k] = lines.slice(0, HANDOVER_MAX_LINES).map(l => ({ text: String(l?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, HANDOVER_MAX_LINE), ...(l?.pinned === true ? { pinned: true } : {}), ...(l?.edited === true ? { edited: true } : {}), ...(Number.isFinite(l?.at) ? { at: Math.floor(l.at) } : {}) })).filter(l => l.text);
  }
  return { schema: HANDOVER_SCHEMA, writtenAt: Math.floor(n.writtenAt), by: n.by, sections };
}

/* v6.8.8.3 corrective G1: every migration can run twice (a test rolls user_version back to re-run one, and an
   interrupted run can leave a column behind). A column is added only when `PRAGMA table_info` lacks it; tables and
   indexes are created IF NOT EXISTS; the rewrites are idempotent on their own output. */
function addColumns(db, table, cols) {
  const have = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name));
  for (const [name, decl] of cols) if (!have.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${decl}`);
}

export const MIGRATIONS = [
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS memories (id TEXT PRIMARY KEY, text TEXT NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL, created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL, deleted_at INTEGER, source_refs TEXT NOT NULL DEFAULT '[]', import_key TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS vectors (memory_id TEXT NOT NULL, model TEXT NOT NULL, dim INTEGER NOT NULL, vector TEXT NOT NULL, text_hash TEXT NOT NULL, PRIMARY KEY (memory_id, model));
    CREATE TABLE IF NOT EXISTS learned (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, memory_id TEXT NOT NULL, before TEXT, after TEXT, by TEXT NOT NULL, turn_ref TEXT);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS memories_live ON memories(deleted_at, updated_at);`),
  // v6.8.7.3 D2: tiers and fading. What the owner told TAI to remember (or wrote himself) becomes core; the rest known.
  (db) => {
    const fresh = !db.prepare('PRAGMA table_info(memories)').all().some(c => c.name === 'tier');
    addColumns(db, 'memories', [['tier', "TEXT NOT NULL DEFAULT 'known'"], ['reinforced_count', 'INTEGER NOT NULL DEFAULT 0'], ['last_used_at', 'INTEGER'],
      ['expires_at', 'INTEGER'], ['superseded_by', 'TEXT'], ['category', 'TEXT'], ['subject', 'TEXT'], ['why', 'TEXT'], ['confirmed_at', 'INTEGER']]);
    // Only when the tier column is new: a second run must not lift a memory that has faded to `known` since.
    if (fresh) db.exec(`UPDATE memories SET tier = 'core' WHERE source IN ('owner', 'tai-learned');`);
    db.exec(`CREATE INDEX IF NOT EXISTS memories_fading ON memories(tier, expires_at);`);
  },
  // v6.8.8 M2b: each memory's content words, from Apple's NaturalLanguage tagger (LocAI Senses), for the text they were
  // tagged from (text_hash: an edited memory is tagged again). `own`: the memory's own words; `frame`: the words of the
  // store's framing ("The owner said:"), which never count and tell recall which words name Ty or TAI.
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS words (memory_id TEXT PRIMARY KEY, text_hash TEXT NOT NULL, own TEXT NOT NULL, frame TEXT NOT NULL DEFAULT '[]', tagger TEXT);`),
  // v6.8.8 Gate T (item 4): Ty is "the boss" to her, never "the owner", and she is TIA. The frames the store wrote on what
  // she learned ("The owner said: …", "The owner's name is …", "The owner prefers …", the noticer's "The owner …" sentences,
  // "The owner corrected TAI: …") are rewritten once, here. Only the frame changes; Ty's own memories (source `owner`) and
  // his words inside a frame are untouched. The changed text is embedded and tagged again by its hash, as an edit is.
  (db) => db.exec(`
    UPDATE memories SET text = 'The boss' || substr(text, 10) WHERE source = 'tai-learned' AND substr(text, 1, 10) IN ('The owner ', 'The owner''');
    UPDATE memories SET text = 'The boss corrected TIA:' || substr(text, 24) WHERE source = 'tai-learned' AND substr(text, 1, 23) = 'The boss corrected TAI:';`),
  // v6.8.8 Gate T corrective (item 1): "boss" is how she addresses Ty, never a title, so a frame that read "The boss
  // said: …" made her say "your boss" (Ty's check, 11-22). In a frame he is Ty. Rewritten once more; frames from before
  // Gate T that an interrupted run left as "The owner …" are covered too. Only the frame changes.
  (db) => db.exec(`
    UPDATE memories SET text = 'Ty' || substr(text, 9) WHERE source = 'tai-learned' AND substr(text, 1, 9) IN ('The boss ', 'The boss''');
    UPDATE memories SET text = 'Ty' || substr(text, 10) WHERE source = 'tai-learned' AND substr(text, 1, 10) IN ('The owner ', 'The owner''');
    UPDATE memories SET text = 'Ty corrected TIA:' || substr(text, 18) WHERE source = 'tai-learned' AND substr(text, 1, 17) = 'Ty corrected TAI:';`),
  // v6.8.7.5 Gate A (item 5): every stored frame and summary names Ty. Cause (Ty's check): the migration above rewrote
  // only `tai-learned` rows, so noticed memories ("The boss said: …", "The owner …"), saved conversation summaries
  // ("the owner", "Owner:", "Boss:") and the stored note's lines kept the old role words, and Qwen answered "the owner is
  // still unsure about the build" from a Lately line. The rules are tyInMemory / tyInHandoverNote below.
  migrateToTy,   // by reference: the Ty tests roll user_version back to this one's index
  // v6.8.8.3 Gate E1: why a memory was retired, kept on the row from now on (before, it could only be inferred from the
  // learned log: g0-memory-life `reasonColumn: false`), and the noticer's decisions per session (counts and reason
  // codes only: never a word Ty said), which were kept in memory for the last 20 sessions and lost at every restart.
  (db) => {
    addColumns(db, 'memories', [['retired_reason', 'TEXT'], ['retired_by', 'TEXT']]);
    db.exec(`
    CREATE TABLE IF NOT EXISTS notice_sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, session_id TEXT NOT NULL, mode TEXT, user_turns INTEGER NOT NULL DEFAULT 0,
      candidates INTEGER NOT NULL DEFAULT 0, read INTEGER NOT NULL DEFAULT 0, proposed INTEGER NOT NULL DEFAULT 0, kept INTEGER NOT NULL DEFAULT 0, reinforced INTEGER NOT NULL DEFAULT 0,
      refused TEXT NOT NULL DEFAULT '{}', dropped TEXT NOT NULL DEFAULT '{}', skipped TEXT, episode TEXT);
    CREATE INDEX IF NOT EXISTS notice_sessions_at ON notice_sessions(at);`);
  },
  // v6.8.8.6 session 2B (Gate A2 item 5): whether a memory says Ty still owes an action (the noticer's typed `owed`):
  // 1 owed, 0 not, NULL not judged (every memory before this build). Only an owed commitment becomes an open loop.
  (db) => { addColumns(db, 'memories', [['owed', 'INTEGER']]); },
];

/* ── v6.8.7.5 Gate A (item 5): the rewrite of what the system itself wrote about Ty, to "Ty" ─────────────────────────
   Not a list deciding behaviour: these are the fixed frames and role nouns LocAI's own writers used for him across
   builds ("The owner …" to v6.8.8 Gate T, "The boss …" to the T corrective; labels "Owner:"/"Boss:" and "TAI:"). What
   is rewritten, exactly:
   · tyFrame (a frame the store or learner wrote; `tai-learned`): a leading "The owner" or "The boss" followed by a space
     or an apostrophe ("The owner said: …", "The owner's name is …", "The boss prefers …", "The owner told you: …",
     "The owner corrected TAI: …") becomes "Ty"; "Ty corrected TAI:" becomes "Ty corrected TIA:". The rest is Ty's own
     words and is never touched.
   · tyInModelText (a sentence or summary a model wrote; `tai-noticed`): outside quotation marks only (Ty's or her quoted
     words stay as they are), the role word the text uses for him (the first of "owner"/"boss" found as a role noun) is
     rewritten wherever it is a role noun: "the owner" / "The boss" → "Ty", "the owner's" → "Ty's", and a capitalised
     "Owner"/"Boss" at the start of the text or of a sentence or clause, or as a label ("Owner:") → "Ty". Never: a bare
     "boss" (how she addresses him), "boss"/"owner" after any other word ("my boss", "the studio owner"), "the owner
     of …" / "the boss of …", longer words ("ownership", "bossa"), or the other role word in a text that uses one
     (in a summary that calls Ty "the owner", "the boss" is someone else), and nothing in a text that already names
     "Ty" before any role noun (it was written calling him Ty, so a role noun there is someone else).
   · tyInSummary (a saved conversation summary, an episode): tyInModelText on the summary; in the part the app appends
     after " After that: " (turns as they were said), only the labels: "Owner:"/"Boss:" → "Ty:", "TAI:" → "TIA:".
   · The note (one row, kind 'handover'): a line Ty edited is his and stays; a line that is a memory's text (or its
     start, cut) gets that memory's rule, and a line from Ty's own memory stays; any other line (the model's rewrite) gets
     tyInModelText; Lately lines get tyInSummary.
   Idempotent: none of the results contains a pattern it rewrites. Runs once, as the store's migration (user_version). */
const QUOTED = /"[^"]*(?:"|$)|“[^”]*(?:”|$)/g;
const outsideQuotes = (text, f) => { let out = '', at = 0; for (const m of text.matchAll(QUOTED)) { out += f(text.slice(at, m.index)) + m[0]; at = m.index + m[0].length; } return out + f(text.slice(at)); };
const ROLE_LEAD = /^The (?:owner|boss)(?=['’\s])/;
export function tyFrame(text) {
  return String(text).replace(ROLE_LEAD, 'Ty').replace(/^Ty corrected TAI:/, 'Ty corrected TIA:');
}
// A role noun: "the owner"/"the boss" (any case of "the" and of the noun), or a capitalised "Owner"/"Boss" opening the text,
// a sentence or a clause; never followed by "of", a hyphen or more letters.
const roleRe = (noun, flags) => new RegExp(`\\b[Tt]he (?:${noun}|${noun[0].toUpperCase()}${noun.slice(1)})(?![\\w-])(?!\\s+of\\b)|(^|[.!?:]\\s+|\\n\\s*)${noun[0].toUpperCase()}${noun.slice(1)}(?![\\w-])(?!\\s+of\\b)`, flags);
const ROLE_RES = { owner: roleRe('owner', 'g'), boss: roleRe('boss', 'g') };
export function tyInModelText(text) {
  const s = String(text);
  // The role word this text uses for Ty: whichever role noun comes first outside quotation marks. A text that names
  // "Ty" before any role noun already calls him Ty (so a later "the boss" is someone else); that also makes the rewrite
  // idempotent.
  let role = null, decided = false;
  outsideQuotes(s, (seg) => {
    if (decided) return seg;
    const at = (re) => { const m = re.exec(seg); return m ? m.index + (m[1]?.length ?? 0) : Infinity; };
    const o = at(new RegExp(ROLE_RES.owner.source)), b = at(new RegExp(ROLE_RES.boss.source)), t = at(/\bTy\b/);
    const first = Math.min(o, b, t);
    if (first !== Infinity) { decided = true; role = first === t ? null : first === o ? 'owner' : 'boss'; }
    return seg;
  });
  return role ? outsideQuotes(s, (seg) => seg.replace(ROLE_RES[role], (_all, lead) => `${lead ?? ''}Ty`)) : s;
}
const AFTER_THAT = ' After that: ';
export function tyInSummary(text) {
  const s = String(text), i = s.indexOf(AFTER_THAT);
  if (i < 0) return tyInModelText(s);
  return tyInModelText(s.slice(0, i)) + s.slice(i).replace(/(\s)(?:Owner|Boss):(?=\s|$)/g, '$1Ty:').replace(/(\s)TAI:(?=\s|$)/g, '$1TIA:');
}
/** The rule for one stored memory, by who wrote it. Ty's own memories (`owner`), imported files and verified records stay. */
export function tyInMemory(m) {
  const text = String(m?.text ?? '');
  if (m?.kind === HANDOVER_KIND) return text;
  if (m?.source === 'tai-learned') return tyFrame(text);
  if (m?.source === 'tai-noticed') return m.kind === 'episode' ? tyInSummary(text) : tyInModelText(text);
  return text;
}
/** The stored note, its lines rewritten (see above). `memories`: the live memories as they were before the rewrite. */
export function tyInHandoverNote(note, memories) {
  if (!note || typeof note !== 'object' || !note.sections || typeof note.sections !== 'object') return note;
  const lineRule = (text) => {
    const body = text.endsWith('…') ? text.slice(0, -1) : null;
    const m = memories.find(r => r.text === text || (body && body.length >= 20 && r.text.startsWith(body)));
    if (m) return m.source === 'tai-learned' ? tyFrame(text) : m.source === 'tai-noticed' ? (m.kind === 'episode' ? tyInSummary(text) : tyInModelText(text)) : text;
    return tyInModelText(text);
  };
  const sections = {};
  for (const [k, lines] of Object.entries(note.sections)) {
    sections[k] = Array.isArray(lines) ? lines.map(l => {
      if (!l || typeof l.text !== 'string' || l.edited === true) return l;
      return { ...l, text: k === 'lately' ? tyInSummary(l.text) : lineRule(l.text) };
    }) : lines;
  }
  return { ...note, sections };
}
export function migrateToTy(db) {
  const rows = db.prepare('SELECT id, text, kind, source FROM memories WHERE deleted_at IS NULL').all();
  const set = db.prepare('UPDATE memories SET text = ? WHERE id = ?');
  const memories = rows.filter(r => r.kind !== HANDOVER_KIND);
  for (const r of memories) { const t = tyInMemory(r); if (t !== r.text) set.run(t, r.id); }
  for (const r of rows.filter(r => r.kind === HANDOVER_KIND)) {
    let note; try { note = JSON.parse(r.text); } catch { continue; }
    const t = JSON.stringify(tyInHandoverNote(note, memories));
    if (t !== r.text) set.run(t, r.id);
  }
}

const sha = (s) => createHash('sha256').update(s).digest('hex');
const words = (s) => String(s).toLowerCase().match(/[a-z0-9']+/g)?.filter(w => w.length > 2 && !STOP.has(w)) ?? [];
const STOP = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'you', 'your', 'are', 'was', 'what', 'who', 'how', 'when', 'where', 'his', 'her', 'its', 'our', 'has', 'have', 'did', 'does', 'boss', 'said', 'tia', 'ty']);
const cosine = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? d / Math.sqrt(na * nb) : 0; };
const invalid = (m) => Object.assign(new Error(m), { code: 'invalid' });
const SIM_STOP = new Set([...STOP, 'is', 'on', 'in', 'to', 'of', 'a', 'an', 'it', 'at', 'as', 'be', 'i', 'my', 'me', 'we']);
const simWords = (s) => (String(s).toLowerCase().match(/[a-z0-9']+/g) ?? []).filter(w => w.length > 1 && !SIM_STOP.has(w)).map(w => w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);
/** How alike two memories are by their content words (0–1): the larger of overlap-over-union and overlap-over-smaller. */
export function wordSimilarity(a, b) {
  const A = new Set(simWords(a)), B = new Set(simWords(b));
  if (!A.size || !B.size) return 0;
  let both = 0; for (const w of A) if (B.has(w)) both++;
  return Math.max(both / (A.size + B.size - both), both / Math.min(A.size, B.size) * (Math.min(A.size, B.size) >= 3 ? 1 : 0.5));
}
/** v6.8.8 Gate M2 (item 1): whether a memory and the turn share at least one content word, by the store's own stemmed
 *  tokenizer (simWords, which drops stop words). Cause (Ty's export of 2026-11-21, apple-nl/sentence/en/r1): raw
 *  similarity does not separate relevant from unrelated. The speed-check shelves memory scored 0.53 for "What am I
 *  building above my desk?" and 0.51 for "How long should I preheat a cast iron pan?"; unrelated verified records scored
 *  0.39 to 0.41; Ty's own monitors memory scored 0.33 for the monitors question. No floor separates those; a shared word
 *  does. A relevance check on the two texts, not a list of trigger words. A word counts when it is longer than two
 *  letters, the store's keyword rule (`words`): simWords keeps "am", "do" and "pm", and "What am I building…" shared
 *  "am" with every verified record's time ("9:00 AM"). */
export const gateWords = (s) => new Set(simWords(s).filter(w => w.length > 2));
export function sharesContentWord(turnWords, memoryText) {
  if (!turnWords.size) return false;
  for (const w of gateWords(memoryText)) if (turnWords.has(w)) return true;
  return false;
}
/** v6.8.8 M2b: a memory TAI learned is framed by the store ("The owner said: \"…\"", "The owner corrected TAI: …"; after
 *  Block T "Ty said: …"). Only the memory's own words are tagged; the frame's words are kept apart. Structural: a
 *  short lead clause (at most six words, no quote) ending in a colon, on a tai-learned memory only. */
const FRAME = /^([^:"“”\n]{1,60}):\s*([\s\S]+)$/;
export function memoryParts(m) {
  const text = String(m?.text ?? '');
  const x = m?.source === 'tai-learned' ? FRAME.exec(text) : null;
  if (!x || x[1].trim().split(/\s+/).length > 6) return { own: text, frame: '' };
  return { own: x[2].trim().replace(/^["“]([\s\S]*)["”]\.?$/, '$1').trim(), frame: x[1].trim() };
}
/** A new memory this close to an existing one says the same thing again: it reinforces instead of adding a row. */
export const NEAR_DUPLICATE = 0.72;
export const subjectKey = (s) => words(String(s ?? '')).sort().join(' ').slice(0, 80);

/** Entries of a browser memory file: paragraphs or bullets, without the app's header and signatures. */
export function memoryFileEntries(body) {
  const clean = String(body).replace(/<!--[\s\S]*?-->/g, '').replace(/^#.*$/gm, '');
  return clean.split(/\n\s*\n|\n(?=\s*[-*•]\s)/).map(e => e.replace(/^\s*[-*•]\s*/, '').replace(/\n\s*[—-]\s*\S.*\d{4}-\d{2}-\d{2}.*$/m, '').replace(/\s+/g, ' ').trim())
    .filter(e => e.length >= 3 && e.length <= MAX_TEXT && !/^\*?\(empty\)\*?$/i.test(e));
}

/**
 * @param embedder optional { embed(sentences, signal?) → Promise<{ vectors, model }> } (apple-nl through LocAI Senses).
 */
/** v6.8.6.5 Gate 5: how long recall waits for its query embedding before answering by keyword (and saying so).
 *  v6.8.8 Gate M2 (item 3): 600 → 350. Cause (Ty's round A, 2026-11-21): the app gives up on recall after 500 ms
 *  (withMemory.ts MEMORY_WAIT_MS), so a store that waited 600 ms for a slow embedding (Ty's p95 was 1,095 ms) never got
 *  to answer by keyword in time and the turn recalled nothing. The store's wait now ends at least 150 ms before the
 *  app's, so the keyword answer arrives inside it. */
export const QUERY_EMBED_WAIT_MS = 350;
/** How long background indexing yields between batches while a query waits (its fairness bound: indexing still finishes). */
export const INDEX_YIELD_MAX_MS = 2000;
export function createMemoryStore({ dir, now = () => Date.now(), embedder = null, log = () => {}, isVerifiedActivity = () => false, queryWaitMs = QUERY_EMBED_WAIT_MS, indexYieldMaxMs = INDEX_YIELD_MAX_MS }) {
  const store = openStore(dir, 'memory', MIGRATIONS);
  const { db } = store;
  const setting = (k, d) => { const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; };
  const setSetting = (k, v) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v));
  const row = (r) => r && ({ id: r.id, text: r.text, kind: r.kind, source: r.source, createdAt: r.created_at, updatedAt: r.updated_at, sourceRefs: JSON.parse(r.source_refs), ...(r.deleted_at ? { deletedAt: r.deleted_at } : {}),
    tier: r.tier ?? 'known', reinforcedCount: r.reinforced_count ?? 0, lastUsedAt: r.last_used_at ?? null, expiresAt: r.expires_at ?? null, ...(r.superseded_by ? { supersededBy: r.superseded_by } : {}),
    category: r.category ?? null, subject: r.subject ?? null, why: r.why ?? null, confirmedAt: r.confirmed_at ?? null, owed: r.owed == null ? null : r.owed === 1 });
  const journal = (op, data) => store.jsonl({ at: now(), op, ...data });
  const backend = () => setting('backend', embedder ? 'apple-nl' : 'keyword');
  const currentModel = () => setting('model', null);
  let indexing = null;

  function get(id) { return row(db.prepare('SELECT * FROM memories WHERE id = ?').get(String(id))) ?? null; }
  function list({ includeDeleted = false, limit = 500 } = {}) {
    return db.prepare(`SELECT * FROM memories WHERE kind != '${HANDOVER_KIND}' ${includeDeleted ? '' : 'AND deleted_at IS NULL'} ORDER BY updated_at DESC LIMIT ?`).all(Math.max(1, Math.min(Number(limit) || 500, MAX_MEMORIES))).map(row);
  }
  /** The "TAI learned" log. Each entry also carries the memory's tier now, why it was kept and when it fades. */
  function learnedLog(limit = 100, { tier = null } = {}) {
    return db.prepare(`SELECT l.*, m.tier AS m_tier, m.why AS m_why, m.expires_at AS m_expires, m.deleted_at AS m_deleted, m.category AS m_category, m.kind AS m_kind, m.reinforced_count AS m_reinforced FROM learned l LEFT JOIN memories m ON m.id = l.memory_id ${MEMORY_TIERS.includes(tier) ? 'WHERE m.tier = ? AND m.deleted_at IS NULL' : ''} ORDER BY l.id DESC LIMIT ?`)
      .all(...(MEMORY_TIERS.includes(tier) ? [tier] : []), Math.max(1, Math.min(limit, 1000)))
      .map(r => ({ id: r.id, at: r.at, action: r.action, memoryId: r.memory_id, before: r.before, after: r.after, by: r.by, turnRef: r.turn_ref,
        tier: r.m_deleted ? null : r.m_tier ?? null, why: r.m_deleted ? null : r.m_why ?? null, expiresAt: r.m_deleted ? null : r.m_expires ?? null, category: r.m_category ?? null, kind: r.m_kind ?? null, reinforcedCount: r.m_reinforced ?? 0 }));
  }
  /** v6.8.8.3 Gate 0 (G0.3, g0-memory-life): the learned log's retiring and noticing rows, newest last, for counts only.
   *  `reason` is carried only for `consolidated` rows, where it is the sleep pass's own sentence (sleep.mjs REASONS),
   *  never memory text; every other row's text columns stay unread. */
  /** v6.8.8.3 Gate E1: retired memories by the reason on the row (rows retired before this build have none). */
  function retiredByReason({ since = 0 } = {}) {
    const out = { notRecorded: 0 };
    for (const r of db.prepare('SELECT retired_reason AS reason, COUNT(*) AS n FROM memories WHERE deleted_at IS NOT NULL AND deleted_at >= ? GROUP BY retired_reason').all(since)) out[r.reason ?? 'notRecorded'] = r.n;
    return out;
  }
  /** v6.8.8.3 Gate E1: one finished session's noticing, as counts and reason codes (noticer.mjs report). Bounded to 500 rows. */
  function logNotice(report, { episode = null, mode = null } = {}) {
    const tally = (list) => { const o = {}; for (const x of Array.isArray(list) ? list : []) { const k = String(x?.reason ?? 'unknown').replace(/[^a-z0-9:-]/gi, '').slice(0, 48) || 'unknown'; o[k] = (o[k] ?? 0) + 1; } return o; };
    const n = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    const dropped = {}; for (const [k, v] of Object.entries(report?.dropped ?? {})) if (/^[a-zA-Z]{1,32}$/.test(k) && n(v)) dropped[k] = n(v);
    db.prepare('INSERT INTO notice_sessions (at, session_id, mode, user_turns, candidates, read, proposed, kept, reinforced, refused, dropped, skipped, episode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(now(), String(report?.sessionId ?? '').slice(0, 120), mode ? String(mode).slice(0, 40) : null, n(report?.userTurns), n(report?.candidates), n(report?.read), n(report?.proposed), (report?.kept ?? []).length, (report?.reinforced ?? []).length,
        JSON.stringify(tally(report?.refused)), JSON.stringify(dropped), report?.skipped ? String(report.skipped).slice(0, 24) : null, episode ? String(episode).slice(0, 24) : null);
    db.prepare('DELETE FROM notice_sessions WHERE id NOT IN (SELECT id FROM notice_sessions ORDER BY id DESC LIMIT 500)').run();
  }
  /** The stored noticing rows, newest first. No session id leaves here: counts and codes only. */
  function noticeLog({ limit = 50, since = 0 } = {}) {
    return db.prepare('SELECT at, mode, user_turns, candidates, read, proposed, kept, reinforced, refused, dropped, skipped, episode FROM notice_sessions WHERE at >= ? ORDER BY id DESC LIMIT ?').all(since, Math.max(1, Math.min(500, limit)))
      .map(r => ({ at: r.at, mode: r.mode, userTurns: r.user_turns, candidates: r.candidates, read: r.read, proposed: r.proposed, kept: r.kept, reinforced: r.reinforced, refused: JSON.parse(r.refused), dropped: JSON.parse(r.dropped), skipped: r.skipped, episode: r.episode }));
  }
  /** v6.8.8.6 session 4 (Gate M, night-1): conversations skipped as scripted since `since`, by who skipped them (counts only). */
  function scriptedSkips({ since = 0 } = {}) {
    const out = { noticer: 0, tai: 0 };
    for (const r of db.prepare("SELECT by, COUNT(*) AS n FROM learned WHERE action = 'skipped' AND after = ? AND at >= ? GROUP BY by").all(SCRIPTED_SKIPPED, Math.max(0, Number(since) || 0))) if (r.by === 'noticer' || r.by === 'tai') out[r.by] = r.n;
    return out;
  }
  function lifeRows({ since = 0 } = {}) {
    return db.prepare("SELECT at, action, memory_id, by, CASE WHEN action = 'consolidated' THEN after ELSE NULL END AS reason FROM learned WHERE at >= ? AND action IN ('expired', 'deleted', 'superseded', 'consolidated', 'noticed', 'learned', 'reinforced', 'promoted', 'restored') ORDER BY id")
      .all(Math.max(0, Number(since) || 0)).map(r => ({ at: r.at, action: r.action, memoryId: r.memory_id, by: r.by, ...(r.reason != null ? { reason: r.reason } : {}) }));
  }
  const logLearned = (action, memoryId, before, after, by, turnRef = null) => db.prepare('INSERT INTO learned (at, action, memory_id, before, after, by, turn_ref) VALUES (?, ?, ?, ?, ?, ?, ?)').run(now(), action, memoryId, before, after, by, turnRef);
  /** v6.8.8.3 Gate E1: the retirement reason, on the row. A code, never text: `fade` (a noticed memory's 30 days ran out),
   *  `superseded` (the same subject said differently, or a correction), `consolidated` (the sleep pass merged or retired
   *  it), `deleted` (the delete route: Ty's own Delete, or LocAI's verifier forgetting a verified event), `forgotten`
   *  (the forget-everything-picked-up button). `by` says who. */
  const RETIRED_REASONS = Object.freeze(['fade', 'superseded', 'consolidated', 'deleted', 'forgotten']);
  const retire = (id, reason, by) => db.prepare('UPDATE memories SET retired_reason = ?, retired_by = ? WHERE id = ?').run(RETIRED_REASONS.includes(reason) ? reason : 'deleted', String(by ?? '').slice(0, 40) || null, id);

  function validate(m) {
    const text = String(m?.text ?? '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > MAX_TEXT) throw invalid(`A memory needs 1–${MAX_TEXT} characters.`);
    const kind = MEMORY_KINDS.includes(m?.kind) ? m.kind : 'note';
    const source = MEMORY_SOURCES.includes(m?.source) ? m.source : null;
    if (!source) throw invalid(`source must be one of ${MEMORY_SOURCES.join(', ')}.`);
    const refs = Array.isArray(m?.sourceRefs) ? m.sourceRefs.filter(r => typeof r === 'string' && r.length <= 200).slice(0, 20) : [];
    const short = (x, n) => typeof x === 'string' && x.trim() ? x.replace(/\s+/g, ' ').trim().slice(0, n) : null;
    return { text, kind, source, refs, category: short(m?.category, 40), subject: short(m?.subject, 80), why: short(m?.why, 200), owed: typeof m?.owed === 'boolean' ? (m.owed ? 1 : 0) : null };
  }
  /** The tier a new memory lands in: who wrote it decides, never the caller's say-so alone. */
  function tierFor(v, by) {
    if (v.kind === 'episode') return 'known';
    if (by === 'noticer' || v.source === 'tai-noticed') return 'noticed';
    if (v.source === 'owner' || v.source === 'tai-learned') return 'core';   // the owner's own words: "remember…", or typed in himself
    return 'known';
  }

  function put(m, { by = 'owner', turnRef = null } = {}) {
    const v = validate(m);
    // Gate M: what TAI would learn by himself while a scripted run is going on is not learned (never the owner's own put).
    const replay = by === 'tai' && !probeRef(turnRef) ? replayLetIn(v) : null;
    if (by === 'tai' && !replay && scriptedOpenNow() && !probeRef(turnRef)) { skipScripted('tai', turnRef); return { memory: null, duplicate: false, skipped: 'scripted-run' }; }
    if (v.source === 'tai-verified') {
      if (by !== 'verifier') throw invalid('Only LocAI’s verifier writes a verified-outcome memory.');
      const cited = v.refs.filter(r => r.startsWith('activity:')).map(r => r.slice('activity:'.length));
      if (!cited.length || !cited.every(id => isVerifiedActivity(id) === true)) throw invalid('A verified-outcome memory must cite an Activity entry that was verified.');
    } else if (by === 'verifier') throw invalid('The verifier writes only verified-outcome memories.');
    if ((v.source === 'tai-noticed') !== (by === 'noticer')) throw invalid('Only LocAI’s noticer writes a noticed memory, and it writes nothing else.');
    expire();
    const tier = tierFor(v, by);
    if (db.prepare('SELECT COUNT(*) AS n FROM memories WHERE deleted_at IS NULL').get().n >= MAX_MEMORIES) throw invalid('TIA memory is full (10,000 memories).');
    const importKey = typeof m?.importKey === 'string' ? m.importKey.slice(0, 80) : null;
    if (importKey) { const dup = db.prepare('SELECT id FROM memories WHERE import_key = ?').get(importKey); if (dup) return { memory: get(dup.id), duplicate: true }; }
    // The same words already remembered (and not deleted) are not stored twice.
    const same = db.prepare(`SELECT id FROM memories WHERE deleted_at IS NULL AND kind != '${HANDOVER_KIND}' AND lower(text) = lower(?)`).get(v.text);
    if (same) {
      // Said again in so many words: an explicit "remember…" makes it core; a noticed repeat reinforces it.
      if (tier === 'core') promoteToCore(same.id, by, turnRef);
      else if (tier === 'noticed') reinforce(same.id, 'said-again', { by, turnRef });
      return { memory: get(same.id), duplicate: true };
    }
    if (v.kind !== 'episode' && (tier === 'noticed' || tier === 'core')) {
      const live = db.prepare("SELECT * FROM memories WHERE deleted_at IS NULL AND kind NOT IN ('episode', 'handover') AND source != 'tai-verified'").all();
      // A near-duplicate reinforces instead of adding a row (D2).
      const near = live.map(r => ({ r, sim: wordSimilarity(r.text, v.text) })).filter(x => x.sim >= NEAR_DUPLICATE).sort((a, b) => b.sim - a.sim)[0];
      if (near && tier === 'noticed') { reinforce(near.r.id, 'said-again', { by, turnRef }); return { memory: get(near.r.id), duplicate: true, reinforced: true }; }
      if (near && tier === 'core' && near.r.tier !== 'core') { supersede(near.r.id, null, by, turnRef, v.text); }
      // The same subject said differently: the new memory supersedes the old one, which stays only in the log.
      // A noticed memory never overrides what the owner told TAI to remember.
      const key = subjectKey(v.subject);
      if (key) for (const r of live) if (r.id !== near?.r.id && subjectKey(r.subject) === key && (r.category ?? null) === (v.category ?? null) && !(tier === 'noticed' && r.tier === 'core')) pendingSupersede.push(r.id);
      if (tier === 'noticed' && live.some(r => r.tier === 'core' && key && subjectKey(r.subject) === key)) return { memory: null, duplicate: false, refused: 'core-memory-on-this-subject' };
    }
    const id = typeof m?.id === 'string' && /^[\w-]{6,64}$/.test(m.id) && m.id !== HANDOVER_ID ? m.id : `mem-${randomBytes(8).toString('hex')}`, t = now();
    const createdAt = v.kind === 'episode' && Number.isFinite(m?.createdAt) && m.createdAt > 0 && m.createdAt <= t ? Math.floor(m.createdAt) : t;
    db.prepare('INSERT INTO memories (id, text, kind, source, created_at, updated_at, source_refs, import_key, tier, expires_at, category, subject, why, owed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, v.text, v.kind, v.source, createdAt, t, JSON.stringify(v.refs), importKey, tier, tier === 'noticed' ? t + NOTICED_TTL_MS : null, v.category, v.subject, v.why, v.owed);
    if (v.source === 'tai-learned' || v.source === 'tai-verified' || v.source === 'tai-noticed') logLearned(tier === 'noticed' ? 'noticed' : 'learned', id, null, v.text, by, turnRef);
    for (const old of pendingSupersede.splice(0)) supersede(old, id, by, turnRef, v.text);
    if (v.kind === 'episode') trimEpisodes();
    const memory = get(id);
    journal('put', { memory });
    scheduleIndex([memory]);
    if (replay) noteReplayKeep(replay, id);
    return { memory, duplicate: false };
  }

  // ── v6.8.7.3 D2: earning a place, letting go ─────────────────────────────────────────────────────
  const pendingSupersede = [];
  /** One reinforcement: the owner said it again, or TAI used it and the owner's next turn was not a correction. Resets
   *  the 30 days; after PROMOTE_AFTER a noticed memory becomes known and no longer fades. */
  function reinforce(id, reason, { by = 'tai', turnRef = null } = {}) {
    const m = get(id);
    if (!m || m.deletedAt || m.kind === HANDOVER_KIND) return null;
    if (m.tier !== 'noticed') { db.prepare('UPDATE memories SET last_used_at = ? WHERE id = ?').run(now(), id); return get(id); }
    const count = m.reinforcedCount + 1, promoted = count >= PROMOTE_AFTER;
    db.prepare('UPDATE memories SET reinforced_count = ?, expires_at = ?, tier = ?, updated_at = ? WHERE id = ?').run(count, promoted ? null : now() + NOTICED_TTL_MS, promoted ? 'known' : 'noticed', now(), id);
    logLearned(promoted ? 'promoted' : 'reinforced', id, null, reason === 'said-again' ? 'You said it again.' : 'TIA used it and you did not correct it.', by, turnRef);
    journal('reinforce', { id, count, promoted });
    return get(id);
  }
  function promoteToCore(id, by, turnRef) {
    const m = get(id);
    if (!m || m.deletedAt || m.tier === 'core') return;
    db.prepare("UPDATE memories SET tier = 'core', expires_at = NULL, updated_at = ? WHERE id = ?").run(now(), id);
    logLearned('promoted', id, null, 'You asked TIA to remember it.', by, turnRef);
  }
  /** The old memory leaves the store (text scrubbed there); the "TAI learned" log keeps what it said and what replaced it. */
  function supersede(oldId, newId, by, turnRef, newText) {
    const old = get(oldId);
    if (!old || old.deletedAt) return;
    tx(() => {
      db.prepare("UPDATE memories SET text = '', deleted_at = ?, updated_at = ?, superseded_by = ? WHERE id = ?").run(now(), now(), newId, oldId);
      db.prepare('DELETE FROM vectors WHERE memory_id = ?').run(oldId);
      logLearned('superseded', oldId, old.text, newText, by, turnRef); retire(oldId, 'superseded', by);
    });
    scrubJournal(oldId); journal('supersede', { id: oldId, by: newId });
  }
  const tx = (fn) => { db.exec('BEGIN'); try { fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } };

  /* ── v6.8.8.2 Gate D (the sleep pass, D3): consolidation that can be undone ─────────────────────────────────────────
     The sleep pass merges, supersedes, re-grounds and demotes on its own (Ty: "let her rip"), so every change keeps the
     whole row it changed. `restore` puts that row back exactly. Each change and each undo is in the "TIA learned" log
     with its reason. The snapshot holds the memory's text and lives only on this Mac (the sleep pass's change log). */
  const COLUMNS = ['text', 'kind', 'source', 'created_at', 'updated_at', 'deleted_at', 'source_refs', 'import_key', 'tier', 'reinforced_count', 'last_used_at', 'expires_at', 'superseded_by', 'category', 'subject', 'why', 'confirmed_at', 'owed'];
  const rawRow = (id) => db.prepare('SELECT * FROM memories WHERE id = ?').get(String(id)) ?? null;
  const snapshotOf = (r) => ({ id: r.id, ...Object.fromEntries(COLUMNS.map(c => [c, r[c] ?? null])) });
  /** Retire one memory for a reason (a duplicate, outdated, not in Ty's words, a scripted run, LocAI's own text). Its row
   *  stays, text blanked, as supersede leaves it; `keptId` names the memory that holds what it said, when one does. */
  function sleepRetire(id, { reason, keptId = null, by = 'sleep' } = {}) {
    const r = rawRow(id);
    if (!r || r.deleted_at || r.kind === HANDOVER_KIND) return null;
    const snapshot = snapshotOf(r);
    tx(() => {
      db.prepare("UPDATE memories SET text = '', deleted_at = ?, updated_at = ?, superseded_by = ? WHERE id = ?").run(now(), now(), keptId, r.id);
      db.prepare('DELETE FROM vectors WHERE memory_id = ?').run(r.id);
      logLearned('consolidated', r.id, r.text, String(reason ?? 'consolidated').slice(0, 300), by, null); retire(r.id, 'consolidated', by);
    });
    scrubJournal(r.id); journal('consolidate', { id: r.id, by: keptId });
    return snapshot;
  }
  /** v6.8.8.2 Gate S (S3): a memory's text replaced by the one better sentence the private cloud wrote for it and a
   *  duplicate (checked against both, and judged by Apple on device). The whole row is kept for Undo; indexed again. */
  function sleepRewrite(id, text, { reason, by = 'sleep' } = {}) {
    const r = rawRow(id), t = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!r || r.deleted_at || r.kind === HANDOVER_KIND || !t || t.length > 300) return null;
    const snapshot = snapshotOf(r);
    tx(() => {
      db.prepare('UPDATE memories SET text = ?, updated_at = ? WHERE id = ?').run(t, now(), r.id);
      db.prepare('DELETE FROM vectors WHERE memory_id = ?').run(r.id);
      logLearned('consolidated', r.id, r.text, String(reason ?? 'merged').slice(0, 300), by, null);
    });
    const memory = get(r.id);
    journal('put', { memory }); scheduleIndex([memory]);
    return snapshot;
  }
  /** Demote a known memory to noticed: it fades in 30 days unless used again uncorrected. Never one Ty asked for (core). */
  function sleepDemote(id, { reason, by = 'sleep' } = {}) {
    const r = rawRow(id);
    if (!r || r.deleted_at || r.kind === HANDOVER_KIND || r.tier !== 'known') return null;
    const snapshot = snapshotOf(r);
    db.prepare("UPDATE memories SET tier = 'noticed', reinforced_count = 0, expires_at = ?, updated_at = ? WHERE id = ?").run(now() + NOTICED_TTL_MS, now(), r.id);
    logLearned('demoted', r.id, null, String(reason ?? 'demoted').slice(0, 300), by, null);
    journal('demote', { id: r.id });
    return snapshot;
  }
  /** Undo: the row exactly as the snapshot holds it, indexed again. Refused when the memory was changed since by
   *  something else (its updated_at moved past the change), so an undo never overwrites a newer edit. */
  function sleepRestore(snapshot, { changedAt = null, by = 'owner', reason = 'Undone.' } = {}) {
    if (!snapshot || typeof snapshot.id !== 'string') throw invalid('A snapshot to restore is needed.');
    const r = rawRow(snapshot.id);
    if (!r) throw invalid('That memory is no longer in the store.');
    if (Number.isFinite(changedAt) && r.updated_at > changedAt + 1000) return { restored: false, reason: 'changed-since' };
    tx(() => {
      db.prepare(`UPDATE memories SET ${COLUMNS.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...COLUMNS.map(c => snapshot[c] ?? null), snapshot.id);
      logLearned('restored', snapshot.id, null, String(reason).slice(0, 300), by, null);
    });
    const memory = get(snapshot.id);
    if (!memory.deletedAt) { journal('put', { memory }); scheduleIndex([memory]); }
    return { restored: true, memory };
  }
  function scrubJournal(id) {
    if (!existsSync(store.jsonlPath)) return;
    const kept = readFileSync(store.jsonlPath, 'utf8').split('\n').filter(Boolean).filter(l => { try { return JSON.parse(l).memory?.id !== id; } catch { return true; } });
    writeFileSync(store.jsonlPath, kept.map(l => l + '\n').join(''), { mode: 0o600 });
  }
  /** Unreinforced noticed memories past their date are deleted, text included (a delete is a delete). */
  function expire() {
    const due = db.prepare("SELECT id FROM memories WHERE deleted_at IS NULL AND tier = 'noticed' AND expires_at IS NOT NULL AND expires_at <= ?").all(now());
    for (const r of due) remove(r.id, { by: 'fade', action: 'expired' });
    return due.length;
  }
  /* v6.8.8 Gate M (item 2) — the forget button forgets everything TAI picked up by himself. Cause: it removed tier
     'noticed' only, so a noticed memory that had been reinforced twice (now 'known', never fading) and every conversation
     summary (an episode, 'known' from the start) survived it; both are source 'tai-noticed'. Now every live memory of
     that source goes, whatever its tier, episodes included, except one Ty himself asked TAI to remember in so many
     words (a noticed memory he then said "remember…" about is promoted to 'core', and no 'tai-learned' copy is made of
     it: promoteToCore). 'owner', 'tai-learned', 'imported' and 'tai-verified' memories stay. */
  const PICKED_UP = "deleted_at IS NULL AND source = 'tai-noticed' AND tier != 'core' AND kind != 'handover'";
  /** What the forget button would remove: noticed, now counted as known, and conversation summaries. */
  function pickedUpCounts() {
    const r = db.prepare(`SELECT SUM(kind != 'episode' AND tier = 'noticed') AS noticed, SUM(kind != 'episode' AND tier != 'noticed') AS known, SUM(kind = 'episode') AS episodes FROM memories WHERE ${PICKED_UP}`).get();
    return { noticed: r.noticed ?? 0, known: r.known ?? 0, episodes: r.episodes ?? 0 };
  }
  /** One button: forget everything TAI picked up by himself (Gate M). */
  function forgetNoticed({ by = 'owner' } = {}) {
    const counts = pickedUpCounts();
    const all = db.prepare(`SELECT id FROM memories WHERE ${PICKED_UP}`).all();
    let removed = 0;
    for (const r of all) if (remove(r.id, { by, reason: 'forgotten' }).removed) removed++;
    return { removed, ...counts };
  }

  // ── v6.8.8 Gate M (item 1): scripted windows (see SCRIPTED_BY) ─────────────────────────────────────────────
  /** The windows kept (newest last). An open window past its kind's limit (SCRIPTED_LIMIT_MS) is closed at that limit,
   *  here, as closeScripted would close it. */
  function scriptedWindows() {
    const t = now(), kept = setting('scriptedWindows', []);
    let changed = false;
    const ws = (Array.isArray(kept) ? kept : []).filter(w => w && typeof w.id === 'string' && Number.isFinite(w.startedAt));
    for (const w of ws) {
      const limit = SCRIPTED_LIMIT_MS[w.by] ?? SCRIPTED_MAX_MS;
      if (w.endedAt == null && t - w.startedAt >= limit) { endWindow(w, w.startedAt + limit, 'time-limit'); changed = true; }
    }
    if (changed) setSetting('scriptedWindows', ws);
    return ws;
  }
  /** F3: the one way a window ends (closed by its run, at its time limit, or at the launcher's start): its end time and
   *  how, and for a replay window the removal of every memory it let in (`removed`: how many). Mutates `w`. */
  function endWindow(w, at, how) {
    w.endedAt = at; w.endedBy = how;
    if (how === 'time-limit') w.timedOut = true;
    if (w.by === 'replay') w.removed = (Array.isArray(w.kept) ? w.kept : []).filter(k => remove(k, { by: 'tai', reason: 'scripted-run' }).removed).length;
  }
  /** F3: at the launcher's start (the store opens), every window still open was left by an earlier run: closed now. */
  function closeLeftOpen() {
    const ws = scriptedWindows(), open = ws.filter(w => w.endedAt == null);
    for (const w of open) endWindow(w, now(), 'launcher-start');
    if (open.length) setSetting('scriptedWindows', ws);
    return open.length;
  }
  function openScripted(by) {
    if (!SCRIPTED_BY.includes(by)) throw invalid(`by must be one of ${SCRIPTED_BY.join(', ')}.`);
    const w = { id: `sw-${randomBytes(6).toString('hex')}`, by, startedAt: now(), endedAt: null };
    setSetting('scriptedWindows', [...scriptedWindows(), w].slice(-SCRIPTED_KEEP));
    return w;
  }
  /** Close one window by its id (closing a closed or unknown one changes nothing). A replay window removes the memories
   *  it let in (`removed`: how many). */
  function closeScripted(id) {
    const ws = scriptedWindows(), w = ws.find(x => x.id === String(id ?? ''));
    if (!w) return null;
    if (w.endedAt == null) { endWindow(w, now(), 'closed'); setSetting('scriptedWindows', ws); }
    return w;
  }
  /** Session 1 (Gate R): the open replay window a put by 'tai' of his explicit ask may go into, or null. Only when every
   *  open window is a replay window (any other scripted run refuses as before) and it has room. */
  function replayLetIn(v) {
    if (v.source !== 'tai-learned' || v.kind === 'episode') return null;
    const open = scriptedWindows().filter(w => w.endedAt == null);
    if (!open.length || open.some(w => w.by !== 'replay')) return null;
    const w = open.at(-1);
    return (w.kept?.length ?? 0) < REPLAY_KEEPS_MAX ? w.id : null;
  }
  function noteReplayKeep(windowId, memoryId) {
    const ws = scriptedWindows(), w = ws.find(x => x.id === windowId);
    if (!w || w.endedAt != null) return;
    w.kept = [...(Array.isArray(w.kept) ? w.kept : []), memoryId].slice(0, REPLAY_KEEPS_MAX);
    setSetting('scriptedWindows', ws);
  }
  const scriptedOpenNow = () => scriptedWindows().some(w => w.endedAt == null);
  /** Whether a conversation that started at `at` started inside a window (it is a scripted conversation). */
  function startedScripted(at) { return inWindows(at, scriptedWindows()); }   // v6.8.8.8 s2 (S1): testRun.mjs's one test
  const CORRECTION_UNCLEAR = 'You corrected something TIA said, but not which memory, so nothing was changed.';
  const probeRef = (ref) => typeof ref === 'string' && ref.startsWith(PROBE_MARKER);
  /** One "TAI learned" line per refusal: no memory, no text but the fixed line. */
  const skipScripted = (by, ref = null) => logLearned('skipped', '', null, SCRIPTED_SKIPPED, by, typeof ref === 'string' ? ref.slice(0, 120) : null);
  /** A finished conversation for the noticer: skipped (and logged) when it started inside a window. The memory probe's
   *  own marked session is never skipped. */
  function scriptedSession(session) {
    const id = String(session?.sessionId ?? '');
    // v6.8.8.8 s2 (S1): a conversation of the replay is skipped by its own mark too, wherever it started.
    if (probeRef(id) || !(session?.replay === true || startedScripted(session?.startedAt))) return false;
    skipScripted('noticer', `session:${id.slice(0, 110)}`);
    return true;
  }
  /** TAI used these memories in a reply. `reinforce`: the owner's next turn was not a correction. `confirmed`: TAI
   *  checked a noticed memory in passing (he does that once). */
  /* v6.8.8.6 session 4 (D2): credit is keyed by conversation and turn. The page sends the turn the memory was used on
     (`turnRef`) and its conversation (`sessionId`); the log keeps both (`<turn>@<conversation>`, the probe's marker stays in
     front), and a memory is reinforced at most once for one turn of one conversation, however often the page reports it. */
  const creditRef = (turnRef, sessionId) => (typeof turnRef === 'string' && turnRef ? (sessionId ? `${turnRef}@${String(sessionId).slice(0, 60)}` : turnRef) : null)?.slice(0, 120) ?? null;
  const creditedOn = (id, ref) => !!ref && !!db.prepare("SELECT 1 FROM learned WHERE memory_id = ? AND turn_ref = ? AND action IN ('reinforced', 'promoted') LIMIT 1").get(id, ref);
  function noteUse(ids, { reinforce: doReinforce = false, confirmed = false, turnRef: turn = null, sessionStartedAt = null, sessionId = null } = {}) {
    const out = [], turnRef = creditRef(turn, sessionId);
    // Gate M: no reinforcement and no confirming from a scripted conversation (it never corrects TAI). Without the
    // conversation's start, the safer reading: refused while a window is open. The memory probe's own turns are exempt.
    if ((doReinforce || confirmed) && !probeRef(turnRef) && (sessionStartedAt != null && Number.isFinite(Number(sessionStartedAt)) ? startedScripted(sessionStartedAt) : scriptedOpenNow())) {
      skipScripted('tai', turnRef);
      return Object.assign(out, { skipped: 'scripted-run' });
    }
    for (const id of (Array.isArray(ids) ? ids : []).slice(0, 24)) {
      const m = get(String(id));
      if (!m || m.deletedAt || m.kind === HANDOVER_KIND) continue;
      db.prepare('UPDATE memories SET last_used_at = ?, confirmed_at = COALESCE(confirmed_at, ?) WHERE id = ?').run(now(), confirmed ? now() : null, m.id);
      out.push(doReinforce && !creditedOn(m.id, turnRef) ? reinforce(m.id, 'used-uncorrected', { turnRef }) : get(m.id));
    }
    return out.filter(Boolean);
  }
  /** "That's wrong" / "forget that" deletes on the spot; "no, it's …" replaces: the correction is kept as the owner's
   *  own words (known), and the wrong memory stays only in the log. Core memories are changed only by the owner's hand. */
  function correct(id, { replacement = null, turnRef: turn = null, sessionStartedAt = null, sessionId = null, unclear = null } = {}) {
    const turnRef = creditRef(turn, sessionId);
    // v6.8.8 Gate M2 (item 2): typed turns now correct too, and the speed check types its sentences. A correction from a
    // conversation that started inside a scripted window is not Ty's: skipped and logged, like reinforcement. Without the
    // conversation's start (not sent by the page's observer) a correction is never refused (Gate M: Ty's own).
    if (sessionStartedAt != null && Number.isFinite(Number(sessionStartedAt)) && !probeRef(turnRef) && startedScripted(sessionStartedAt)) {
      skipScripted('tai', turnRef);
      return { corrected: false, skipped: 'scripted-run' };
    }
    /* v6.8.8.6 session 4 (D3): his words did not say which of the memories the reply used was wrong. Nothing is changed
       (never all of them, never the first); the log says so, with the candidates. */
    if (!id && Array.isArray(unclear) && unclear.length) {
      logLearned('unclear', '', unclear.map(String).slice(0, 12).join(' '), CORRECTION_UNCLEAR, 'owner-correction', turnRef);
      return { corrected: false, reason: 'unclear-which' };
    }
    const old = get(String(id));
    if (!old || old.deletedAt || old.kind === HANDOVER_KIND) return { corrected: false };
    if (old.tier === 'core' || old.source === 'tai-verified') return { corrected: false, reason: 'core' };
    const text = typeof replacement === 'string' ? replacement.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    if (!text) { remove(old.id, { by: 'owner-correction' }); return { corrected: true, removed: true }; }
    const id2 = `mem-${randomBytes(8).toString('hex')}`, t = now(), newText = `Ty corrected TIA: ${text}`;
    db.prepare('INSERT INTO memories (id, text, kind, source, created_at, updated_at, source_refs, tier, category, subject, why) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id2, newText, old.kind, 'tai-learned', t, t, JSON.stringify(turnRef ? [`turn:${turnRef}`] : []), 'known', old.category, old.subject, 'You corrected what TIA had picked up.');
    logLearned('learned', id2, null, newText, 'owner-correction', turnRef);
    supersede(old.id, id2, 'owner-correction', turnRef, newText);
    const memory = get(id2); journal('put', { memory }); scheduleIndex([memory]);
    return { corrected: true, memory };
  }
  /* v6.8.8.6 session 6B (C3): his correction right after she kept something he told her ("no, Durham"). Only the memory
     she kept on his turn just before is changed this way (noticer.mjs keepTold): one TAI wrote from his ask (tai-learned)
     less than KEPT_CORRECT_MS ago. A replacement is his own words again (core, the same category and subject); the old one
     stays only in the log (superseded). No replacement: removed. Any other memory, or an older one, is refused here and
     changes only by his hand or `correct`. */
  const KEPT_CORRECT_MS = 10 * 60_000;
  function replaceKept(id, replacement, { turnRef = null, sessionId = null } = {}) {
    const old = get(String(id ?? '')), ref = creditRef(turnRef, sessionId);
    if (!old || old.deletedAt || old.source !== 'tai-learned' || old.kind === 'episode' || old.kind === HANDOVER_KIND) return { replaced: false, reason: 'not-just-kept' };
    if (!(now() - Number(old.createdAt) <= KEPT_CORRECT_MS)) return { replaced: false, reason: 'not-just-kept' };
    if (scriptedOpenNow() && !probeRef(turnRef)) { skipScripted('tai', turnRef); return { replaced: false, reason: 'scripted-run' }; }
    const text = typeof replacement === 'string' ? replacement.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    if (!text) { remove(old.id, { by: 'owner-correction' }); return { replaced: true, removed: true }; }
    const id2 = `mem-${randomBytes(8).toString('hex')}`, t = now();
    db.prepare('INSERT INTO memories (id, text, kind, source, created_at, updated_at, source_refs, tier, category, subject, why) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id2, text, old.kind, 'tai-learned', t, t, JSON.stringify(ref ? [`turn:${ref}`] : []), old.tier ?? 'core', old.category ?? null, old.subject ?? null, 'You corrected what TIA had just kept for you.');
    logLearned('learned', id2, null, text, 'owner-correction', ref);
    supersede(old.id, id2, 'owner-correction', ref, text);
    const memory = get(id2); journal('put', { memory }); scheduleIndex([memory]);
    return { replaced: true, memory };
  }
  /** v6.8.7.3 Checkpoint B (Ty: "leave it in and also add a setting"): whether the probe may age its own memory at
   *  all. Kept here on the Mac (this store's settings table), so the launcher refuses the route by itself, whatever
   *  the page does. Allowed until the owner turns it off. */
  const probeAgingAllowed = () => setting('probeAging', true) !== false;
  function setProbeAging(allowed) {
    if (typeof allowed !== 'boolean') throw invalid('allowed must be true or false.');
    setSetting('probeAging', allowed);
    journal('probe-aging', { allowed });
    return status();
  }
  /** v6.8.7.3 pickup-memory probe only: the store's clock can't be moved over HTTP, so the probe asks for one of ITS OWN
   *  noticed memories to be due now, then expires it. Refused for anything without the probe's marker (a source ref of a
   *  probe session or turn): the owner's memories can never be aged by this. Refused for everything, with its own code,
   *  while the owner has the setting off. */
  function probeExpire(id) {
    if (!probeAgingAllowed()) throw Object.assign(new Error('Aging a probe’s memory is switched off in TIA memory’s settings.'), { code: PROBE_AGING_OFF });
    const m = get(String(id));
    if (!m || m.deletedAt) return { expired: false, reason: 'no-such-memory' };
    if (!isProbeMarked(m)) throw invalid('Only a probe’s own memory can be aged.');
    if (m.tier !== 'noticed') return { expired: false, reason: 'not-noticed' };
    db.prepare('UPDATE memories SET expires_at = ? WHERE id = ?').run(now() - 1, m.id);
    const n = expire();
    return { expired: !!(get(m.id)?.deletedAt), due: n };
  }
  function trimEpisodes() {
    const extra = db.prepare("SELECT id FROM memories WHERE deleted_at IS NULL AND kind = 'episode' ORDER BY created_at DESC LIMIT -1 OFFSET ?").all(MAX_EPISODES);
    for (const r of extra) remove(r.id, { by: 'episode-limit' });
  }

  function update(id, patch, { by = 'owner' } = {}) {
    const before = get(id);
    if (!before || before.deletedAt || before.kind === HANDOVER_KIND) throw invalid('No such memory.');
    if (before.source === 'tai-verified') throw invalid('A verified outcome is not edited; delete it instead (its Activity entry stays).');
    const v = validate({ ...before, ...patch, source: before.source });
    db.prepare('UPDATE memories SET text = ?, kind = ?, updated_at = ? WHERE id = ?').run(v.text, v.kind, now(), id);
    if (v.text !== before.text) db.prepare('DELETE FROM vectors WHERE memory_id = ?').run(id);
    logLearned('corrected', id, before.text, v.text, by);
    const memory = get(id);
    journal('update', { memory });
    scheduleIndex([memory]);
    return memory;
  }

  /** A delete is a delete: the text leaves the store, the vectors, the learned log and the journal. */
  function remove(id, { by = 'owner', action = 'deleted', reason = null } = {}) {
    const before = get(id);
    if (!before || before.deletedAt || before.kind === HANDOVER_KIND) return { removed: false };
    db.exec('BEGIN');
    try {
      db.prepare("UPDATE memories SET text = '', deleted_at = ?, updated_at = ? WHERE id = ?").run(now(), now(), id);   // import_key kept: re-importing never brings it back
      db.prepare('DELETE FROM vectors WHERE memory_id = ?').run(id);
      db.prepare('UPDATE learned SET before = NULL, after = NULL WHERE memory_id = ?').run(id);
      logLearned(action, id, null, null, by); retire(id, reason ?? (action === 'expired' ? 'fade' : 'deleted'), by);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    if (existsSync(store.jsonlPath)) {
      const kept = readFileSync(store.jsonlPath, 'utf8').split('\n').filter(Boolean).filter(l => { try { return JSON.parse(l).memory?.id !== id; } catch { return true; } });
      writeFileSync(store.jsonlPath, kept.map(l => l + '\n').join(''), { mode: 0o600 });
    }
    journal('delete', { id });
    return { removed: true };
  }

  // ── embeddings ──────────────────────────────────────────────────────────────────────────────────
  function vectorsFor(model) {
    const out = new Map();
    for (const r of db.prepare('SELECT v.memory_id, v.vector FROM vectors v JOIN memories m ON m.id = v.memory_id WHERE v.model = ? AND m.deleted_at IS NULL').all(model)) out.set(r.memory_id, JSON.parse(r.vector));
    return out;
  }
  function putVectors(model, items) {
    if (typeof model !== 'string' || !model || model.length > 120) throw invalid('Vectors need a model tag.');
    const ins = db.prepare('INSERT INTO vectors (memory_id, model, dim, vector, text_hash) VALUES (?, ?, ?, ?, ?) ON CONFLICT(memory_id, model) DO UPDATE SET dim = excluded.dim, vector = excluded.vector, text_hash = excluded.text_hash');
    let n = 0;
    for (const it of items ?? []) {
      const m = get(it?.id);
      if (!m || m.deletedAt || !Array.isArray(it.vector) || !it.vector.length || it.vector.length > 4096 || !it.vector.every(Number.isFinite)) continue;
      ins.run(m.id, model, it.vector.length, JSON.stringify(it.vector), sha(m.text)); n++;
    }
    return n;
  }
  /* v6.8.6.5 Gate 5 — live recall beats background indexing on the one shared embedder (LocAI Senses).
     · A query embedding is shared by identical concurrent queries (deduplicated).
     · Indexing yields between batches while a query is waiting (bounded by indexYieldMaxMs, so indexing still finishes).
     · Recall waits at most queryWaitMs for its query embedding; then it answers by keyword and says so. A batch already
       sent to the embedder is never cut off halfway. */
  let queriesWaiting = 0;
  const queryInflight = new Map();
  const prio = { queries: 0, queryWaitMs: [], keywordFallbacks: 0, indexYields: 0, indexYieldMs: 0 };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  function embedQuery(q) {
    let p = queryInflight.get(q);
    if (!p) {
      queriesWaiting++;
      p = embedder.embed([q]).finally(() => { queriesWaiting--; queryInflight.delete(q); });
      queryInflight.set(q, p);
    }
    return p;
  }
  async function yieldToQueries() {
    if (!queriesWaiting) return;
    const t0 = now(); prio.indexYields++;
    while (queriesWaiting && now() - t0 < indexYieldMaxMs) await sleep(5);
    prio.indexYieldMs += now() - t0;
  }
  const priorityStats = () => {
    const w = [...prio.queryWaitMs].sort((a, b) => a - b), pct = (q) => w.length ? w[Math.min(w.length - 1, Math.floor(q * w.length))] : null;
    return { queries: prio.queries, queryWaitP50Ms: pct(0.5), queryWaitP95Ms: pct(0.95), keywordFallbacks: prio.keywordFallbacks, indexYields: prio.indexYields, indexYieldMs: prio.indexYieldMs, queryWaitBoundMs: queryWaitMs };
  };

  /** Embed what the current apple-nl model has not embedded yet. A new model tag re-indexes everything. */
  async function index(memories = null) {
    if (backend() !== 'apple-nl' || !embedder) return { indexed: 0 };
    const model = currentModel();
    const todo = (memories ?? list({ limit: MAX_MEMORIES })).filter(m => !m.deletedAt && (!model || !db.prepare('SELECT 1 FROM vectors WHERE memory_id = ? AND model = ?').get(m.id, model)));
    let indexed = 0;
    for (let i = 0; i < todo.length; i += EMBED_BATCH) {
      const batch = todo.slice(i, i + EMBED_BATCH);
      await yieldToQueries();
      const out = await embedder.embed(batch.map(m => m.text));
      if (out.model !== currentModel()) {
        const had = currentModel();
        setSetting('model', out.model);
        if (had) { setSetting('reindexedAt', now()); return index(); }   // a new model (for example after a macOS update) re-indexes everything
      }
      indexed += putVectors(out.model, batch.map((m, j) => ({ id: m.id, vector: out.vectors[j] })));
    }
    await indexWords(memories).catch((e) => log(`[tai-memory] content words skipped: ${e.message}`));
    return { indexed };
  }
  // ── v6.8.8 M2b: content words (Apple's NaturalLanguage tagger through LocAI Senses) ─────────────────────────────
  const canTag = () => backend() === 'apple-nl' && typeof embedder?.contentWords === 'function';
  function storedWords() {
    const out = new Map();
    for (const r of db.prepare('SELECT w.memory_id, w.text_hash, w.own, w.frame FROM words w JOIN memories m ON m.id = w.memory_id WHERE m.deleted_at IS NULL').all())
      out.set(r.memory_id, { hash: r.text_hash, own: JSON.parse(r.own), frame: JSON.parse(r.frame) });
    return out;
  }
  const cleanWords = (ws) => (Array.isArray(ws) ? ws : []).filter(w => typeof w === 'string').map(w => w.toLowerCase().trim()).filter(w => w && w.length <= 60).slice(0, 64);
  /** Tag what has not been tagged for its current text: each memory's own words and its frame's, in batches. */
  async function indexWords(memories = null) {
    if (!canTag()) return { tagged: 0 };
    const rows = storedWords();
    const todo = (memories ?? list({ limit: MAX_MEMORIES })).filter(m => m && !m.deletedAt && rows.get(m.id)?.hash !== sha(m.text));
    const ins = db.prepare('INSERT INTO words (memory_id, text_hash, own, frame, tagger) VALUES (?, ?, ?, ?, ?) ON CONFLICT(memory_id) DO UPDATE SET text_hash = excluded.text_hash, own = excluded.own, frame = excluded.frame, tagger = excluded.tagger');
    let tagged = 0;
    for (let i = 0; i < todo.length; i += EMBED_BATCH) {
      const batch = todo.slice(i, i + EMBED_BATCH), texts = [], at = [];
      for (const m of batch) { const p = memoryParts(m); at.push([texts.push(p.own.slice(0, 2000)) - 1, p.frame ? texts.push(p.frame) - 1 : -1]); }
      await yieldToQueries();
      const out = await embedder.contentWords(texts);
      batch.forEach((m, j) => {
        const cur = get(m.id);
        if (!cur || cur.deletedAt || cur.text !== m.text || !Array.isArray(out?.words?.[at[j][0]])) return;
        ins.run(m.id, sha(m.text), JSON.stringify(cleanWords(out.words[at[j][0]])), JSON.stringify(at[j][1] >= 0 ? cleanWords(out.words[at[j][1]]) : []), typeof out.tagger === 'string' ? out.tagger.slice(0, 80) : null); tagged++;
      });
    }
    return { tagged };
  }
  /** The words that name Ty or TAI, which never count: the tagged words of the store's own frames ("owner", "tai";
   *  "boss" after Block T), and the names in the owner's setting (`selfNames`). Read from data, not a list in code. */
  function selfWords(rows) {
    const out = new Set();
    for (const r of rows.values()) for (const w of r.frame) out.add(w);
    for (const n of setting('selfNames', [])) { const t = String(n).toLowerCase().trim(); if (t) { out.add(t); for (const w of t.split(/\s+/)) out.add(w); } }
    return out;
  }
  function setSelfNames(names) {
    if (!Array.isArray(names) || names.length > 20 || !names.every(n => typeof n === 'string' && n.trim() && n.length <= 60)) throw invalid('names must be up to 20 short names.');
    setSetting('selfNames', names.map(n => n.trim()));
    return { names: setting('selfNames', []) };
  }
  /** v6.8.8 Gate T (item 4): the app sends the persona record's names with each recall; kept when valid and different. */
  function noteSelfNames(names) {
    if (!Array.isArray(names)) return;
    try { const have = setting('selfNames', []); if (have.length !== names.length || have.some((n, i) => n !== names[i])) setSelfNames(names); } catch { /* names that are not valid change nothing */ }
  }
  /** The turn's content words, asked for alongside its embedding (null when tagging is not available here). */
  function tagTurn(text) {
    if (!canTag() || !String(text).trim()) return null;
    const p = Promise.resolve().then(() => embedder.contentWords([String(text).slice(0, 2000)])).then(out => (Array.isArray(out?.words?.[0]) ? cleanWords(out.words[0]) : Promise.reject(new Error('no words'))));
    p.catch(() => undefined);   // a late failure after recall moved on is not an error
    return p;
  }
  /** Which check decides what is related for this turn. `tagger`: the turn's and each memory's content words (a memory
   *  not tagged yet is read by the word rule). `words`: the M2 word rule, when tagging is not available, failed or was
   *  late; the result says so. */
  async function turnGate(aboutText, q, tagging, t0) {
    let tagged = null, tagFailed = null;
    if (tagging) {
      let timer;
      try { tagged = await Promise.race([tagging, new Promise(r => { timer = setTimeout(() => r(null), Math.max(0, queryWaitMs - (now() - t0))); })]); if (tagged === null) tagFailed = 'timeout'; }
      catch (e) { tagFailed = 'error'; log(`[tai-memory] content words unavailable: ${e.message}`); }
      finally { clearTimeout(timer); }
    }
    if (Array.isArray(tagged)) {
      const rows = storedWords(), self = selfWords(rows);
      const turn = new Set(tagged.filter(w => !self.has(w)));
      if (!turn.size) return { name: 'tagger', noContentWords: true, keeps: () => false };
      const wordsOf = (m) => { const r = rows.get(m.id); return r && r.hash === sha(m.text) ? r.own : [...gateWords(memoryParts(m).own)]; };
      return { name: 'tagger', keeps: (m) => wordsOf(m).some(w => !self.has(w) && turn.has(w)) };
    }
    const own = gateWords(aboutText);
    const turnWords = own.size ? own : gateWords(q);
    return { name: 'words', ...(tagFailed ? { tagFailed } : {}), keeps: (m) => sharesContentWord(turnWords, m.text) };
  }
  function scheduleIndex(memories) {
    if (backend() !== 'apple-nl' || !embedder) return;
    indexing = (indexing ?? Promise.resolve()).then(() => index(memories)).catch((e) => { log(`[tai-memory] embedding skipped: ${e.message}`); return { indexed: 0 }; });
  }

  async function search({ text, limit = 8, kinds = null, vector = null, model = null, recent = false, about = null } = {}) {
    const q = String(text ?? '').slice(0, 2000);
    expire();
    // v6.8.8 Gate M2 (item 1): ordinary recall keeps only memories that share a content word with the turn. `about` is
    // the turn's own sentence (the query also carries the conversation's topic line, recallTopic.ts); a sentence with no
    // content word of its own (a pointing sentence recalled by its topic) is checked against the whole query. Memories
    // asked for by kind (`kinds`, `recent`: past conversations) are unchanged.
    // v6.8.8 M2b: the check uses Apple's tagger (the turn is tagged alongside its embedding, inside the same wait); when
    // it cannot tag, the M2 word rule runs, and the result names which one did (`gate`).
    const aboutText = String(about ?? q).slice(0, 2000);
    // Past conversations (episodes) are recalled only when asked for by kind; ordinary recall never mixes them in.
    const all = list({ limit: MAX_MEMORIES }).filter(m => kinds ? kinds.includes(m.kind) : m.kind !== 'episode');
    const cap = Math.max(1, Math.min(Number(limit) || 8, 50));
    const t0 = now(), tagging = kinds ? null : tagTurn(aboutText);
    // v6.8.7.3 Checkpoint A: "what did we talk about last time?" names no topic, so similarity finds nothing useful.
    // `recent` (only with `kinds`) returns the newest of those kinds by date; no embedding is needed.
    if (recent === true && kinds) return { basis: 'recent', model: null, hits: [...all].sort((x, y) => y.createdAt - x.createdAt).slice(0, cap).map(m => ({ memory: m, score: 1, basis: 'recent' })) };
    let qv = Array.isArray(vector) && model ? { v: vector, model } : null;
    let slow = false, helperDown = false;
    if (!qv && backend() === 'apple-nl' && embedder && q.trim()) {
      // v6.8.6.4 Gate 4 (TAI10): recall never waits behind indexing (a full re-index after a macOS update can take minutes).
      // The query is embedded now; memories not yet embedded are still found by keyword, below.
      const t0 = now(); prio.queries++;
      let timer;
      try {
        const out = await Promise.race([embedQuery(q), new Promise((resolve) => { timer = setTimeout(() => resolve(null), queryWaitMs); })]);
        if (out === null) { prio.keywordFallbacks++; slow = true; }
        else if (out.model === currentModel()) qv = { v: out.vectors[0], model: out.model };
      } catch (e) { helperDown = true; log(`[tai-memory] query embedding unavailable: ${e.message}`); }   // v6.8.8.6 B6: recorded (embedder-unavailable)
      finally { clearTimeout(timer); prio.queryWaitMs.push(now() - t0); if (prio.queryWaitMs.length > 200) prio.queryWaitMs.shift(); }
    }
    const gate = kinds ? null : await turnGate(aboutText, q, tagging, t0);
    const said = gate ? { gate: gate.name, ...(gate.tagFailed ? { tagFailed: gate.tagFailed } : {}), ...(gate.noContentWords ? { noContentWords: true } : {}) } : {};
    const live = gate ? all.filter(gate.keeps) : all;
    if (qv) {
      const vecs = vectorsFor(qv.model);
      if (vecs.size) {
        const embedded = live.filter(m => vecs.has(m.id)).map(m => ({ memory: m, score: cosine(qv.v, vecs.get(m.id)), basis: 'embedding' })).filter(h => h.score > 0.2);
        const pending = live.filter(m => !vecs.has(m.id));
        const extra = pending.length ? keywordHits(q, pending) : [];
        return { basis: 'embedding', model: qv.model, hits: rank([...embedded, ...extra]).slice(0, cap), ...(pending.length ? { notYetIndexed: pending.length } : {}), ...said };
      }
    }
    /* v6.8.8.6 session 2 (B6): the language helper (LocAI Senses' embedder) not answering at all was only logged; the
       turn record could not tell it from an ordinary keyword recall. Now it says `embedder-unavailable` (probe recall-0). */
    return { basis: 'keyword', model: null, hits: rank(keywordHits(q, live)).slice(0, cap), ...(helperDown ? { fallback: 'embedder-unavailable' } : slow ? { fallback: 'query-embedding-slow', waitedMs: queryWaitMs } : {}), ...said };
  }
  /** v6.8.7.3 D2: core first, then similarity weighted by tier and recency (a memory used or updated lately counts a
   *  little more). `score` stays the raw similarity; `rank` is what ordered the hits. */
  function rank(hits) {
    const t = now(), weight = { core: 1, known: 1, noticed: 0.8 };
    const recency = (m) => 0.85 + 0.15 * Math.exp(-Math.max(0, t - Math.max(m.updatedAt ?? 0, m.lastUsedAt ?? 0)) / (90 * 86_400_000));
    return hits.map(h => ({ ...h, rank: h.score * (weight[h.memory.tier] ?? 1) * recency(h.memory) }))
      .sort((a, b) => (a.memory.tier === 'core' ? 0 : 1) - (b.memory.tier === 'core' ? 0 : 1) || b.rank - a.rank);
  }
  function keywordHits(q, live) {
    const qw = new Set(words(q));
    return live.map(m => { const mw = words(m.text); const overlap = mw.filter(w => qw.has(w)).length; return { memory: m, score: qw.size ? overlap / Math.sqrt(qw.size * Math.max(1, mw.length)) : 0, basis: 'keyword' }; })
      .filter(h => h.score > 0).sort((a, b) => b.score - a.score);
  }

  function setBackend(b) {
    if (!MEMORY_BACKENDS.includes(b)) throw invalid(`backend must be one of ${MEMORY_BACKENDS.join(', ')}.`);
    const was = backend();
    setSetting('backend', b);
    if (b !== was) { setSetting('model', null); setSetting('reindexedAt', now()); }
    scheduleIndex(null);   // a backend change re-indexes; vectors of other models stay but are never ranked
    return status();
  }

  /** One-time, idempotent copy of the browser's memory files. The browser copy is never written. */
  function importFiles(files) {
    let imported = 0, skipped = 0;
    const summary = [];
    for (const f of Array.isArray(files) ? files.slice(0, 50) : []) {
      if (typeof f?.path !== 'string' || typeof f?.body !== 'string' || f.body.length > 500000) continue;
      const entries = memoryFileEntries(f.body);
      let n = 0;
      entries.forEach((text, i) => {
        const r = put({ text, kind: 'note', source: 'imported', sourceRefs: [`browser:${f.path}#${i + 1}`], importKey: sha(`${f.path}\n${text}`).slice(0, 40) }, { by: 'import' });
        if (r.duplicate) skipped++; else { imported++; n++; }
      });
      summary.push({ path: f.path, entries: entries.length, imported: n });
    }
    const prior = setting('import', null);
    const record = { at: prior?.at ?? now(), lastAt: now(), files: summary, imported: (prior?.imported ?? 0) + imported };
    setSetting('import', record);
    journal('import', { files: summary.map(s => ({ path: s.path, entries: s.entries, imported: s.imported })) });
    return { imported, skipped, record };
  }

  function status() {
    const counts = db.prepare("SELECT source, COUNT(*) AS n FROM memories WHERE deleted_at IS NULL AND kind != 'handover' GROUP BY source").all();
    const byModel = db.prepare("SELECT v.model, COUNT(*) AS n FROM vectors v JOIN memories m ON m.id = v.memory_id WHERE m.deleted_at IS NULL AND m.kind != 'handover' GROUP BY v.model").all();
    const live = counts.reduce((n, r) => n + r.n, 0), model = currentModel();
    return { manifest: { contract: 1, id: 'tai-memory-launcher', version: '1', location: 'launcher', authority: 'canonical', embedding: { backend: backend(), model } },
      memories: live, bySource: Object.fromEntries(counts.map(r => [r.source, r.n])),
      byTier: Object.fromEntries(db.prepare("SELECT tier, COUNT(*) AS n FROM memories WHERE deleted_at IS NULL AND kind NOT IN ('episode', 'handover') GROUP BY tier").all().map(r => [r.tier, r.n])),
      episodes: db.prepare("SELECT COUNT(*) AS n FROM memories WHERE deleted_at IS NULL AND kind = 'episode'").get().n, vectors: Object.fromEntries(byModel.map(r => [r.model, r.n])),
      pending: model ? Math.max(0, live - (byModel.find(r => r.model === model)?.n ?? 0)) : (backend() === 'keyword' ? 0 : live),
      probeAging: probeAgingAllowed(), import: setting('import', null), reindexedAt: setting('reindexedAt', null), path: store.path, journal: store.jsonlPath, embedderAvailable: !!embedder, priority: priorityStats() };
  }
  function exportAll() { return { schema: 'locai-tai-memory-export/1', exportedAt: new Date(now()).toISOString(), status: status(), memories: list({ limit: MAX_MEMORIES }), learned: learnedLog(1000), handover: handoverGet() }; }

  // ── v6.8.7.4 D3: the handover note (one row, kind 'handover'; see HANDOVER_KIND) ──
  function handoverGet() {
    const r = db.prepare('SELECT * FROM memories WHERE id = ? AND kind = ? AND deleted_at IS NULL').get(HANDOVER_ID, HANDOVER_KIND);
    if (!r) return null;
    try { return sanitizeHandoverNote(JSON.parse(r.text)); } catch { return null; }
  }
  /** Replace the note (TAI's rewrite or the owner's edit). Writes nothing else: no memory, no vector, no "TAI learned" entry. */
  function handoverPut(n) {
    const note = sanitizeHandoverNote(n);
    if (!note) throw invalid('That is not a handover note.');
    const text = JSON.stringify(note), t = now();
    if (text.length > 16000) throw invalid('The handover note is too long.');
    if (db.prepare('SELECT id FROM memories WHERE id = ?').get(HANDOVER_ID)) db.prepare('UPDATE memories SET text = ?, kind = ?, source = ?, updated_at = ?, deleted_at = NULL WHERE id = ?').run(text, HANDOVER_KIND, 'tai-handover', t, HANDOVER_ID);
    else db.prepare("INSERT INTO memories (id, text, kind, source, created_at, updated_at, source_refs, tier) VALUES (?, ?, ?, ?, ?, ?, '[]', 'known')").run(HANDOVER_ID, text, HANDOVER_KIND, 'tai-handover', t, t);
    journal('handover', { by: note.by, writtenAt: note.writtenAt });   // the journal records that it changed, not its text
    return note;
  }

  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/memory/')) return false;
    const isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.slice('/tai/memory/'.length);
    try {
      if (isGet) {
        if (p === 'status') { json(200, status()); return true; }
        if (p === 'list') { json(200, { memories: markTestRuns(list({ includeDeleted: url.searchParams.get('deleted') === '1', limit: Number(url.searchParams.get('limit')) || 500 })) }); return true; }
        if (p === 'learned') { json(200, { log: learnedLog(Number(url.searchParams.get('limit')) || 100, { tier: url.searchParams.get('tier') }) }); return true; }
        if (p === 'export') { json(200, exportAll()); return true; }
        if (p === 'handover') { json(200, { note: handoverGet() }); return true; }
        if (p === 'scripted') { json(200, { windows: scriptedWindows(), open: scriptedOpenNow() }); return true; }
        if (p === 'forget-noticed') { json(200, pickedUpCounts()); return true; }
        if (p === 'test-era') { json(200, testEraCounts()); return true; }   // v6.8.8.10 s2 (B2): the count, nothing changed
        if (p === 'self-names') { json(200, { names: setting('selfNames', []) }); return true; }
        json(404, { error: 'unknown memory route' }); return true;
      }
      const { body, error } = await readBoundedJson(req, 6 * 1024 * 1024);
      if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
      if (p === 'handover') { json(200, { note: handoverPut(body?.note) }); return true; }
      if (p === 'put') { json(200, put(body?.memory, { by: body?.by === 'tai' ? 'tai' : body?.by === 'verifier' ? 'verifier' : 'owner', turnRef: typeof body?.turnRef === 'string' ? body.turnRef.slice(0, 120) : null })); return true; }
      if (p === 'update') { json(200, { memory: update(String(body?.id ?? ''), { text: body?.text, kind: body?.kind }) }); return true; }
      if (p === 'remove') { json(200, remove(String(body?.id ?? ''))); return true; }
      if (p === 'search') { noteSelfNames(body?.selfNames); json(200, await search({ text: body?.text, limit: body?.limit, kinds: Array.isArray(body?.kinds) ? body.kinds.filter(k => MEMORY_KINDS.includes(k)) : null, recent: body?.recent === true, vector: body?.vector ?? null, model: typeof body?.model === 'string' ? body.model : null, about: typeof body?.about === 'string' ? body.about : null })); return true; }
      if (p === 'used') { const memories = noteUse(body?.ids, { reinforce: body?.reinforce === true, confirmed: body?.confirmed === true, turnRef: typeof body?.turnRef === 'string' ? body.turnRef.slice(0, 120) : null, sessionStartedAt: Number.isFinite(body?.sessionStartedAt) ? body.sessionStartedAt : null, sessionId: typeof body?.sessionId === 'string' ? body.sessionId : null }); json(200, { memories: [...memories], ...(memories.skipped ? { skipped: memories.skipped } : {}) }); return true; }
      // Gate M: the probe kit and the speed check open a window when they start and close it when they end.
      if (p === 'scripted') {
        if (body?.action === 'open') { json(200, { window: openScripted(body?.by) }); return true; }
        if (body?.action === 'close') { json(200, { window: closeScripted(body?.id) }); return true; }
        throw invalid('action must be open or close.');
      }
      if (p === 'correct') { json(200, correct(body?.id == null ? null : String(body.id), { replacement: body?.replacement ?? null, turnRef: typeof body?.turnRef === 'string' ? body.turnRef.slice(0, 120) : null, sessionStartedAt: Number.isFinite(body?.sessionStartedAt) ? body.sessionStartedAt : null, sessionId: typeof body?.sessionId === 'string' ? body.sessionId : null, unclear: Array.isArray(body?.unclear) ? body.unclear : null })); return true; }
      if (p === 'forget-noticed') { json(200, forgetNoticed()); return true; }
      if (p === 'test-era') { json(200, pruneTestEra()); return true; }   // v6.8.8.10 s2 (B2): only his press
      if (p === 'self-names') { json(200, setSelfNames(body?.names)); return true; }
      if (p === 'probe-expire') { json(200, probeExpire(String(body?.id ?? ''))); return true; }
      if (p === 'probe-aging') { json(200, setProbeAging(body?.allowed)); return true; }
      if (p === 'import') { json(200, importFiles(body?.files)); return true; }
      if (p === 'backend') { json(200, setBackend(body?.backend)); return true; }
      if (p === 'vectors') { json(200, { stored: putVectors(body?.model, body?.items) }); return true; }
      if (p === 'reindex') { json(200, await index()); return true; }
      json(404, { error: 'unknown memory route' }); return true;
    } catch (e) { json(e.code === 'invalid' ? 422 : e.code === PROBE_AGING_OFF ? 403 : 500, { error: String(e?.message ?? e), code: e.code ?? 'error' }); return true; }
  }

  /* v6.8.8.8 s2 (S2): the launcher's turn records (setTurnSource), so a memory learned from a test run is marked on the
     list Ty sees (`testRun: true`; testRun.mjs memoryFromTestRun). Nothing is removed here: he undoes it from Today. */
  let turnSource = () => [];
  function setTurnSource(f) { turnSource = typeof f === 'function' ? f : () => []; }
  function testRunNow() { let turns = []; try { turns = turnSource() ?? []; } catch { turns = []; } return testRunOf({ turns, windows: scriptedWindows() }); }
  function markTestRuns(rows) { const test = testRunNow(); return rows.map(m => (memoryFromTestRun(test, m) ? { ...m, testRun: true } : m)); }
  /* v6.8.8.10 s2 (B2): the test era's memories, for TIA › Memory's "Prune test-era memories" (a count first, then his one
     press). A memory is of the test era when a test run taught it (memoryFromTestRun), it carries the memory probe's own
     marker (isProbeMarked: a `locai-probe-` conversation or turn), or a conversation replay kept it (a replay window's
     `kept`) and it was never withdrawn. What Ty wrote or imported, and her note, are never touched, whatever they carry. */
  function testEraMemories() {
    const test = testRunNow(), replayKept = new Set(scriptedWindows().filter(w => w.by === 'replay').flatMap(w => (Array.isArray(w.kept) ? w.kept : [])));
    const out = [];
    for (const m of list({ limit: 10_000 })) {
      if (!m || m.deletedAt || m.kind === HANDOVER_KIND || m.source === 'owner' || m.source === 'imported') continue;
      const why = memoryFromTestRun(test, m) ? 'testRun' : isProbeMarked(m) ? 'probe' : replayKept.has(m.id) ? 'replayKeep' : null;
      if (why) out.push({ m, why });
    }
    return out;
  }
  /** B2: how many test-era memories there are, by why (nothing is changed). */
  function testEraCounts() {
    const rows = testEraMemories(), by = { testRun: 0, probe: 0, replayKeep: 0 };
    for (const r of rows) by[r.why]++;
    return { count: rows.length, by };
  }
  /** B2: his one press: every test-era memory removed (retired as `test-era`, kept for Undo as any removal). */
  function pruneTestEra({ by = 'owner' } = {}) {
    const rows = testEraMemories(), counts = testEraCounts();
    let removed = 0;
    for (const r of rows) if (remove(r.m.id, { by, reason: 'test-era' }).removed) removed++;
    journal('prune-test-era', { removed, ...counts.by });
    return { removed, ...counts };
  }

  closeLeftOpen();   // F3: the launcher has just started (the store opens once per launcher process)
  return { handle, setSelfNames, setTurnSource, testRunNow, markTestRuns, /** B2 */ testEraCounts, pruneTestEra, closeLeftOpen, indexWords, handoverGet, handoverPut, put, get, list, update, remove, search, reinforce, noteUse, correct, replaceKept, expire, forgetNoticed, pickedUpCounts, openScripted, closeScripted, scriptedWindows, scriptedOpenNow, startedScripted, scriptedSession, probeExpire, setProbeAging, setBackend, importFiles, status, exportAll, learnedLog, lifeRows, scriptedSkips, retiredByReason, logNotice, noticeLog, sleepRetire, sleepDemote, sleepRestore, sleepRewrite, index, idle: () => indexing ?? Promise.resolve(), close: () => store.close(), path: store.path, jsonlPath: store.jsonlPath };
}

/** The marker the pickup-memory probe puts on its scripted session and turn ids (and so on the source refs of every
 *  memory and episode noticed from them). Only memories carrying it can be aged by `/tai/memory/probe-expire`. */
export const PROBE_MARKER = 'locai-probe-';
/** The code `/tai/memory/probe-expire` answers with (HTTP 403) while the owner has probe aging switched off. */
export const PROBE_AGING_OFF = 'probe-aging-off';
const PROBE_REF = new RegExp(`^(session|turn|transcript):${PROBE_MARKER}`);
export const isProbeMarked = (m) => Array.isArray(m?.sourceRefs) && m.sourceRefs.some(r => typeof r === 'string' && PROBE_REF.test(r));

export const memoryDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'memory');
