// ── memory/handoverNote.ts (v6.8.7.4 D3) — the note TAI writes for himself between conversations ──
//
// Three parts: About Ty (his core memories), In progress (projects and commitments TAI picked up; open loops plug in at
// `openLoops` in a later gate) and Lately (the last three to five conversations, one dated line each, from the saved
// conversation summaries). It is kept in the launcher's memory store as its own kind ('handover'), one row, and it is
// NOT a memory: it only reads memories, nothing in it is ever written back, and recall never returns it
// (scripts/tai-store/memory.mjs keeps it out of list, search and the counts).
//
//   · Written after a conversation ends, in idle time, by Apple's on-device model on the background lane
//     (workPriority.ts: it yields to Ty), from lines LocAI chose. Every line the model writes must be grounded in those
//     lines and pass the explicit-only screen, or the note is LocAI's plain template instead (no model). The note says
//     which wrote it, and when (house rule 4): 'apple-model', 'template' or 'owner-edit'.
//   · Never from the explicit-only categories (health, money, other people, Mail: explicit-screen.mjs), never from a
//     verified action record, never from a conversation that touched a private source (its summary is marked
//     `restricted:session` by the noticer).
//   · Ty can edit it and pin a line. Pinned (and edited) lines survive a rewrite verbatim; the rest is regenerated.
//   · Bounded: about 350 tokens for Qwen and 120 for Apple (4 characters a token), cut at whole lines.
//   · On this Mac only: it reaches the local brains as `context.handoverNote` (withHandoverNote.ts); the cloud lanes pack
//     persona, recalled memory and history, never this field.
import { taiJobs } from '../jobs/client';
import type { JobQueue } from '../jobs/queue';
import { explicitOnly, noteEligible as eligibleRow } from '../../../../scripts/tai-store/explicit-screen.mjs';
import type { TaiMemory } from '../contracts';
import { briefingGet, handoverGet, handoverPut, memoryList, memoryNoticeStatus } from './client';
import { briefingTopicsLine, renderBriefing, type BriefingCard } from './briefingCard';
import { announceConversationNote, announceIdleNote } from './conversationNote';
import { withPriority, RESOURCES } from '../../knowing/workPriority';
import { nativeInvoke } from '../nativeClient';
import { ownerWords, OWNER_FRAME } from './packer';
import { replayRunning } from '../telemetry/replayGate';
import { sayDate } from '../dateWords';

/** v6.8.8.2 Gate S (S3): 'private-cloud', the sleep pass's rewrite of the about-Ty lines from the cleaned memories. */
export type HandoverBy = 'apple-model' | 'template' | 'owner-edit' | 'private-cloud';
export type HandoverSection = 'about' | 'inProgress' | 'lately';
export interface HandoverLine { text: string; pinned?: true; edited?: true; /** Lately: the conversation's date */ at?: number }
export interface HandoverNote { schema: 'locai-tai-handover/1'; writtenAt: number; by: HandoverBy; sections: Record<HandoverSection, HandoverLine[]> }
export const HANDOVER_SECTIONS: readonly HandoverSection[] = ['about', 'inProgress', 'lately'];
/** The parts as Ty reads them in TAI Memory ("About Ty" in the plan). */
export const SECTION_TITLE: Readonly<Record<HandoverSection, string>> = { about: 'About you', inProgress: 'In progress', lately: 'Lately' };
/** The parts as the model reads them. */
const PROMPT_TITLE: Readonly<Record<HandoverSection, string>> = { about: 'About Ty:', inProgress: 'In progress:', lately: 'Lately:' };

/** 4 characters a token: about 350 tokens for Qwen, 120 for Apple. */
export const QWEN_NOTE_CHARS = 350 * 4, APPLE_NOTE_CHARS = 120 * 4;
export const LATELY_MIN = 3, LATELY_MAX = 5;
const ABOUT_MAX = 6, IN_PROGRESS_MAX = 5, LINE_MAX = 160;
/** Memory categories that feed "In progress" until open loops exist (D6). */
export const IN_PROGRESS_CATEGORIES: readonly string[] = ['project', 'commitment'];
/** The one instruction that travels with the note (in the same block), not a global rule. */
// v6.8.8.1 B4 (F15, the planner's default wording): the old line invited her to bring a fact up unasked.
export const NOTE_GUIDANCE = "Use a line only when Ty's message is about it; never bring one up otherwise, recite it or list it.";
const BY_WORDS: Readonly<Record<HandoverBy, string>> = { 'apple-model': "Apple's on-device model", template: "LocAI's plain template (no model)", 'owner-edit': 'Ty, who edited it', 'private-cloud': "Apple's private cloud, while she slept" };

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
const cut = (s: string, n = LINE_MAX) => { const t = tidy(s); if (t.length <= n) return t; const w = t.slice(0, n - 1); return `${w.slice(0, Math.max(w.lastIndexOf(' '), n * 0.6))}…`; };
const firstSentence = (s: string) => { const t = tidy(s); const m = /^(.{20,}?[.!?])\s/.exec(t); return cut(m ? m[1]! : t); };
// v6.8.8.8 s7 Gate S: the note's days are the one way she says a date (dateWords.ts). `now` is for tests.
export const noteDay = (at: number, now?: number) => sayDate(at, { now });
export const clockTime = (at: number) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();

/* ── what may go in ─────────────────────────────────────────────────────────────────────────────────────────────── */
/** A memory may feed the note: not deleted, not a verified action record, not learned from a test run, not explicit-only (by its category or its
 *  words), not Mail-derived, and not the summary of a conversation that touched a private source. v6.8.8.11 s4: the rule is
 *  explicit-screen.mjs's, so the launcher's Briefing Card reads the very same one. */
export const noteEligible = (m: TaiMemory): boolean => eligibleRow(m);
export interface NoteSources { about: string[]; inProgress: string[]; lately: Array<{ at: number; text: string }> }
/** The lines LocAI lets into the note, from the memory list (and open loops, when they exist). */
export function noteSources(memories: readonly TaiMemory[], openLoops: readonly string[] = []): NoteSources {
  const ok = memories.filter(noteEligible);
  // v6.8.8 close (F15): a memory Ty added himself keeps his frame here too (packer.ts ownerWords), as recall gives it.
  const about = ok.filter(m => m.kind !== 'episode' && m.tier === 'core').sort((a, b) => b.updatedAt - a.updatedAt).map(m => cut(ownerWords(m, tidy(m.text))));
  const inProgress = [...openLoops.filter(l => tidy(l) && !explicitOnly(l)).map(l => cut(l)),
    ...ok.filter(m => m.kind !== 'episode' && m.tier !== 'core' && m.category && IN_PROGRESS_CATEGORIES.includes(m.category)).sort((a, b) => b.updatedAt - a.updatedAt).map(m => cut(ownerWords(m, tidy(m.text))))];
  const lately = ok.filter(m => m.kind === 'episode').sort((a, b) => b.createdAt - a.createdAt).slice(0, LATELY_MAX).map(m => ({ at: m.createdAt, text: tidy(m.text) }));
  return { about: [...new Set(about)].slice(0, ABOUT_MAX), inProgress: [...new Set(inProgress)].slice(0, IN_PROGRESS_MAX), lately };
}

/* ── the plain template (no model) ─────────────────────────────────────────────────────────────────────────────── */
export const latelyLine = (at: number, text: string, now?: number) => `${noteDay(at, now)}: ${text}`;
export function templateSections(src: NoteSources, now?: number): Record<HandoverSection, HandoverLine[]> {
  return { about: src.about.map(text => ({ text })), inProgress: src.inProgress.map(text => ({ text })), lately: src.lately.map(e => ({ text: latelyLine(e.at, firstSentence(e.text), now), at: e.at })) };
}

/* ── Apple's on-device model, grounded ─────────────────────────────────────────────────────────────────────────── */
const STOP = new Set(['the', 'owner', "owner's", 'owners', 'boss', "boss's", 'ty', "ty's", 'and', 'that', 'this', 'with', 'from', 'about', 'they', 'them', 'their', 'have', 'been', 'were', 'will', 'would', 'into', 'what', 'when', 'which', 'said', 'says', 'some', 'there', 'then', 'than', 'also', 'just', 'over', 'your', 'tai', 'conversation', 'talked', 'discussed']);
const words = (s: string) => (s.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter(w => w.length > 3 && !STOP.has(w)).map(w => w.replace(/(ing|ed|es|s)$/, ''));
/** A model line is kept only when most of its content words are in the lines it was given (it invents nothing). */
export function grounded(line: string, source: string, min = 0.6): boolean {
  const lw = words(line); if (!lw.length) return false;
  const sw = new Set(words(source));
  return lw.filter(w => sw.has(w)).length / lw.length >= min;
}
export type NoteDecide = (prompt: string, instructions: string, schema: unknown, signal?: AbortSignal) => Promise<Record<string, unknown>>;
export const NOTE_INSTRUCTIONS = 'You write short private notes for TIA, an assistant, about Ty. Use only the facts given. Never add, guess or combine facts. Plain short lines, no commentary.';
export const NOTE_SCHEMA = Object.freeze({ name: 'HandoverNote', fields: [
  { name: 'about', kind: 'string', description: 'One short line per fact about Ty, from the About list only, separated by new lines.' },
  { name: 'inProgress', kind: 'string', description: 'One short line per project or commitment, from the In progress list only, separated by new lines.' },
  { name: 'lately', kind: 'string', description: 'One short line per numbered conversation, starting with its number and a colon, separated by new lines.' },
] });
const lines = (v: unknown) => String(v ?? '').split(/\n+/).map(l => tidy(l.replace(/^[-•*]\s*/, ''))).filter(Boolean);
/** Ask Apple's model to condense the chosen lines. Throws when the model fails or any part comes back ungrounded. */
export async function appleSections(src: NoteSources, decide: NoteDecide, signal?: AbortSignal, now?: number): Promise<Record<HandoverSection, HandoverLine[]>> {
  const prompt = [
    'Rewrite these notes as TIA\'s handover note. Keep each line short (under 20 words).',
    `About (at most ${ABOUT_MAX}):\n${src.about.map(l => `- ${l}`).join('\n') || '(none)'}`,
    `In progress (at most ${IN_PROGRESS_MAX}):\n${src.inProgress.map(l => `- ${l}`).join('\n') || '(none)'}`,
    `Recent conversations (one line each, keep the number):\n${src.lately.map((e, i) => `${i + 1}: ${e.text}`).join('\n') || '(none)'}`,
  ].join('\n\n');
  const v = await decide(prompt, NOTE_INSTRUCTIONS, NOTE_SCHEMA, signal);
  const keep = (from: unknown, source: readonly string[]) => lines(from).filter(l => !explicitOnly(l) && grounded(l, source.join('\n'))).map(l => ({ text: cut(l) }));
  const about = keep(v.about, src.about).slice(0, ABOUT_MAX), inProgress = keep(v.inProgress, src.inProgress).slice(0, IN_PROGRESS_MAX);
  const seen = new Set<number>(), lately: HandoverLine[] = [];
  for (const l of lines(v.lately)) {
    const m = /^(\d+)\s*[:.)-]\s*(.+)$/.exec(l), i = m ? Number(m[1]) - 1 : -1, e = src.lately[i];
    if (!e || seen.has(i) || explicitOnly(m![2]) || !grounded(m![2]!, e.text)) continue;
    seen.add(i); lately.push({ text: latelyLine(e.at, cut(m![2]!), now), at: e.at });
  }
  lately.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  // Every part that had something to say must come back grounded, or the note is LocAI's template (never half model).
  if ((src.about.length && !about.length) || (src.inProgress.length && !inProgress.length) || (src.lately.length && lately.length < Math.min(src.lately.length, LATELY_MIN)))
    throw Object.assign(new Error('The model\'s note was not grounded in the lines it was given.'), { code: 'ungrounded' });
  return { about, inProgress, lately };
}

/* ── putting it together, within the bounds ────────────────────────────────────────────────────────────────────── */
const keyOf = (t: string) => tidy(t).toLowerCase();
/** Pinned and edited lines from the previous note stay verbatim, first in their part; the new lines fill in after them. */
export function mergeKept(prev: HandoverNote | null, fresh: Record<HandoverSection, HandoverLine[]>): Record<HandoverSection, HandoverLine[]> {
  const out = {} as Record<HandoverSection, HandoverLine[]>;
  for (const k of HANDOVER_SECTIONS) {
    const kept = (prev?.sections[k] ?? []).filter(l => l.pinned || l.edited).map(l => ({ ...l }));
    const have = new Set(kept.map(l => keyOf(l.text)));
    out[k] = [...kept, ...fresh[k].filter(l => !have.has(keyOf(l.text)))];
  }
  return out;
}
/* v6.8.8 close (F15). Cause (Ty's run a, tai-mwtclhl7-yr9bzc: Qwen said "My desk faces the window" as hers): the note is
   headed "Your notes about Ty (… not his words …)" (persona.ts HANDOVER_HEADER), and a line of it could still be Ty's
   own first-person sentence, bare: a memory he added himself ("My studio monitors are Mackie Thump Pro XLs", source
   owner) went in as its text, and Apple's rewrite may drop a "Ty said:" frame and keep his "my" (grounded() counts content
   words only). Under that header a bare "my" reads as hers. An About or In progress line in the first person (the
   first-person pronouns: a closed grammatical class, not a phrase list) is his words, so it is given as his, with the
   frame recall uses (packer.ts OWNER_FRAME), when the note is rendered: notes already stored are framed too. */
const FIRST_PERSON = /\bI(?:['’](?:m|ve|ll|d))?\b|\b(?:me|my|mine|myself|we|our|ours|ourselves)\b/i;
const TY_FIRST = /^(?:ty|the (?:boss|owner))\b/i;
/** A note line as the model reads it: his own first-person words are framed as his. */
export const asHis = (text: string): string => (FIRST_PERSON.test(text) && !TY_FIRST.test(text.trim()) ? `${OWNER_FRAME}"${text.trim()}"` : text);
const shown = (k: HandoverSection, l: HandoverLine) => (k === 'lately' ? l.text : asHis(l.text));
// The persona labels the block as TAI's own note (persona.ts HANDOVER_HEADER); this line says when and by what it was
// written (house rule 4), and carries the one instruction that goes with it.
const header = (note: Pick<HandoverNote, 'writtenAt' | 'by'>, now?: number) => `(Written ${sayDate(note.writtenAt, { time: true, now })} by ${BY_WORDS[note.by]}. Background from earlier conversations: maybe out of date, never the current state. ${NOTE_GUIDANCE})`;
const compactHeader = (note: Pick<HandoverNote, 'writtenAt' | 'by'>, now?: number) => `(${noteDay(note.writtenAt, now)}, by ${note.by === 'apple-model' ? "Apple's model" : note.by === 'template' ? 'a template' : note.by === 'private-cloud' ? "Apple's private cloud" : 'Ty'}; background only. A fresh conversation's first reply may use one fact naturally; never recite it.)`;
/** Qwen's form: every part, cut at whole lines to QWEN_NOTE_CHARS (latest-first parts keep their newest lines). */
export function renderNote(note: HandoverNote, max = QWEN_NOTE_CHARS, now?: number): string {
  const out = [header(note, now)];
  let used = out[0]!.length;
  for (const k of HANDOVER_SECTIONS) {
    const ls = note.sections[k]; if (!ls.length) continue;
    const title = PROMPT_TITLE[k];
    const block: string[] = [];
    let cost = title.length + 1;
    for (const l of ls) { const line = `- ${shown(k, l)}`; if (used + cost + line.length + 1 > max) break; block.push(line); cost += line.length + 1; }
    if (block.length) { out.push(title, ...block); used += cost; }
  }
  return out.length > 1 ? out.join('\n') : '';
}
/** Apple's form: pinned lines first, then About Ty, then the newest Lately line, cut at whole lines to APPLE_NOTE_CHARS.
 *  v6.8.8.11 s4 (B2): with the Briefing Card, its one line of topics comes right after the header, inside the same bound. */
export function renderCompactNote(note: HandoverNote, max = APPLE_NOTE_CHARS, now?: number, card: BriefingCard | null = null): string {
  const head = compactHeader(note, now);
  const all = HANDOVER_SECTIONS.flatMap(k => note.sections[k].map(l => ({ k, l })));
  const order = [...all.filter(x => x.l.pinned), ...note.sections.about.filter(l => !l.pinned).map(l => ({ k: 'about' as const, l })), ...note.sections.lately.filter(l => !l.pinned).slice(0, 1).map(l => ({ k: 'lately' as const, l }))];
  const topics = briefingTopicsLine(card), out: string[] = topics && head.length + topics.length + 1 <= max ? [topics] : [];
  let used = head.length + (out[0] ? out[0].length + 1 : 0);
  for (const { k, l } of order) { const line = `- ${shown(k, l)}`; if (used + line.length + 1 > max) break; out.push(line); used += line.length + 1; }
  return out.length ? [head, ...out].join('\n') : '';
}
/** The stored note itself is held to Qwen's bound: unpinned lines go, oldest Lately first, then In progress, then About. */
export function fitNote(note: HandoverNote, max = QWEN_NOTE_CHARS): HandoverNote {
  const n: HandoverNote = { ...note, sections: { about: [...note.sections.about], inProgress: [...note.sections.inProgress], lately: [...note.sections.lately] } };
  const full = () => [header(n), ...HANDOVER_SECTIONS.flatMap(k => n.sections[k].length ? [PROMPT_TITLE[k], ...n.sections[k].map(l => `- ${l.text}`)] : [])].join('\n').length;
  const dropFrom = (k: HandoverSection) => { const i = n.sections[k].map(l => !l.pinned && !l.edited).lastIndexOf(true); if (i < 0) return false; n.sections[k].splice(i, 1); return true; };
  while (full() > max) {
    if (n.sections.lately.filter(l => !l.pinned && !l.edited).length > LATELY_MIN && dropFrom('lately')) continue;
    if (dropFrom('inProgress') || dropFrom('about') || dropFrom('lately')) continue;
    break;
  }
  return n;
}

/* ── writing it ────────────────────────────────────────────────────────────────────────────────────────────────── */
export interface HandoverDeps {
  list?: () => Promise<TaiMemory[]>;
  get?: () => Promise<HandoverNote | null>;
  put?: (note: HandoverNote) => Promise<HandoverNote>;
  /** Apple's on-device model (background lane). null: no model (the template). */
  decide?: NoteDecide | null;
  /** Open loops (D6, a later gate). The seam: lines for "In progress". */
  openLoops?: () => Promise<string[]>;
  now?: () => number;
  signal?: AbortSignal;
}
/** The default model call: Apple's on-device model, on the background lane (it waits for and yields to Ty). */
export const appleNoteDecide: NoteDecide = (prompt, instructions, schema, signal) =>
  withPriority(RESOURCES.appleModel, 'background', s => nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide', { prompt, instructions, schema, temperature: 0 }, { signal: s, deadlineMs: 20000, trace: false }), { signal }).then(r => r.result.values ?? {});

/** Write the note once: read memory, choose the lines, ask the model (or use the template), keep pinned lines, store. */
export async function writeHandoverNote(deps: HandoverDeps = {}): Promise<HandoverNote> {
  const now = deps.now ?? Date.now;
  const [memories, prev, loops] = await Promise.all([(deps.list ?? (() => memoryList({ limit: 2000 })))(), (deps.get ?? handoverGet)().catch(() => null), (deps.openLoops ?? (async () => []))().catch(() => [])]);
  const src = noteSources(memories, loops);
  const decide = deps.decide === undefined ? appleNoteDecide : deps.decide;
  let by: HandoverBy = 'template', fresh = templateSections(src, now());
  if (decide && (src.about.length || src.inProgress.length || src.lately.length)) {
    try { fresh = await appleSections(src, decide, deps.signal, now()); by = 'apple-model'; }
    catch { if (deps.signal?.aborted) throw deps.signal.reason ?? new Error('cancelled'); fresh = templateSections(src, now()); by = 'template'; }   // the model failed or was unavailable: the plain template
  }
  const note = fitNote({ schema: 'locai-tai-handover/1', writtenAt: now(), by, sections: mergeKept(prev, fresh) });
  return (deps.put ?? handoverPut)(note);
}

/** Ty's own change (an edit, a pin): kept and marked `owner-edit`. An edited line is kept on later rewrites, like a pin. */
export async function saveOwnerEdit(note: HandoverNote, deps: Pick<HandoverDeps, 'put' | 'now'> = {}): Promise<HandoverNote> {
  return (deps.put ?? handoverPut)(fitNote({ ...note, schema: 'locai-tai-handover/1', by: 'owner-edit', writtenAt: (deps.now ?? Date.now)() }));
}

/* ── when it is written: idle time after a conversation ends ───────────────────────────────────────────────────── */
/** Wait until the Mac-side noticer has saved the finished conversation's summary and no conversation is live (the
 *  noticer is told when one starts: memory/observer.ts). True once that is confirmed; false when it could not be (the
 *  launcher did not answer, or it stayed busy): then nothing is written this time. */
export async function noticerIdle(signal?: AbortSignal, maxMs = 5 * 60_000, everyMs = 5000): Promise<boolean> {
  const end = Date.now() + maxMs;
  while (Date.now() < end && !signal?.aborted) {
    const s = await memoryNoticeStatus().catch(() => null);
    if (s && typeof s === 'object' && !s.queued && !s.running && !s.active) return true;
    await new Promise(r => setTimeout(r, everyMs));
  }
  return false;
}
/* v6.8.8 Gate A2 (A2-7): what the note's job says. Cause: on 11-22 "Writing my note for next time" showed for 7+ minutes
   while nothing was written: the job waited in noticerIdle (polls every 5 s, up to 5 minutes) for the Mac-side noticer,
   and a conversation that ended meanwhile set `again`, so a second pass waited again. Why the noticer stayed busy that
   long (scripts/tai-store/noticer.mjs createNoticeQueue): each conversation that starts aborts the summary being made
   (setActive(true); it stays queued and is redone from its start 20 s after that conversation ends), and each one that
   ends adds a session; with several short test conversations in a row (Ty's echo runs) the queue was never empty for long,
   and `active` is true for as long as a conversation is open. The note was waiting, not writing, and not holding any
   conversation up (a turn stops it and puts it back: jobs/queue.ts rules 2 and 6). So the job is named for the note, not
   the writing, and its progress line says what it waits for; "Writing the note." only once it writes. */
export const HANDOVER_JOB_TITLE = 'My note for next time';
export const HANDOVER_WAIT_LINE = "Waiting for the last conversation's summary to be saved.";
let inFlight: Promise<HandoverNote | null> | null = null, again = false;
export const handoverStats = { scheduled: 0, written: 0, failed: 0, lastBy: null as HandoverBy | null };
/**
 * Rewrite the note in idle time, after a conversation ends: once the conversation's summary is saved and nothing is live,
 * on the background lane. One at a time; a call while one runs asks for one more pass. One function, so a later gate can
 * run it as a job. Resolves the note written, or null (nothing written: an error, or cancelled).
 */
export function scheduleHandoverNote(deps: HandoverDeps & { idle?: (signal?: AbortSignal) => Promise<boolean | void>;
  /** v6.8.7.4 D4: the queue this runs on as a job (default: TAI's own; null: run directly, no job). */
  jobs?: Pick<JobQueue, 'submit'> | null;
  /** v6.8.7.4 (the close): Ty pressed "Rewrite now". The job is one he asked for: it does not wait for two idle minutes
   *  or the governor (TAI's own idle work does), a turn holds it and it resumes, and its result is delivered. */
  asked?: boolean } = {}): Promise<HandoverNote | null> {
  handoverStats.scheduled++;
  // The close: "Rewrite now" never joins TAI's own pass, which may be waiting for two idle minutes; it is a job of its own.
  if (inFlight && !deps.asked) { again = true; return inFlight; }
  const pass = async (signal: AbortSignal | undefined, say?: (line: string) => void): Promise<HandoverNote | null> => {
    let note: HandoverNote | null = null;
    do {
      again = false;
      try {
        say?.(HANDOVER_WAIT_LINE);
        const idle = await (deps.idle ?? noticerIdle)(signal);
        if (signal?.aborted || idle === false) return note;   // not idle (or not known to be): nothing is written now
        say?.('Writing the note.');
        note = await writeHandoverNote({ ...deps, signal }); handoverStats.written++; handoverStats.lastBy = note.by;
        void rereadIdle();
      }
      catch { handoverStats.failed++; note = null; }
    } while (again && !signal?.aborted);
    return note;
  };
  // v6.8.7.4 D4: the first thing wrapped as a job. Heavy (Apple's on-device model writes it) and TAI's own idle work, so
  // it never starts while a conversation turn is in progress and is put back if one begins; its insides are unchanged.
  const queue = deps.jobs === undefined ? taiJobs : deps.jobs;
  const running = queue
    ? queue.submit<HandoverNote | null>({ kind: 'handover-note', title: HANDOVER_JOB_TITLE, origin: deps.asked ? 'conversation' : 'heartbeat', heavy: true, signal: deps.signal },
        ctl => pass(ctl.signal, ctl.progress), { result: n => (n ? `Note written (${n.by === 'apple-model' ? "Apple's on-device model" : 'template'}).` : 'Nothing to write yet.') }).done.catch(() => null)
    : pass(deps.signal);
  inFlight = running.finally(() => { inFlight = null; });
  return inFlight;
}

/* ── reading it at the start of a conversation ─────────────────────────────────────────────────────────────────── */
export interface LoadedNote { qwen: string; apple: string; by: HandoverBy; writtenAt: number; chars: number;
  /** v6.8.8.11 s4 (B2): the Briefing Card's text for a deep brain: the same all conversation long (briefingCard.ts). */ card?: string }
/** v6.8.8.8 s1 (B1): while the conversation replay runs, no note is read: its conversations start with nothing of Ty's
 *  (withHandoverNote.ts, and Apple's sessions opened at warm-up, appleBrain.ts). */
export async function loadHandoverNote(get: () => Promise<HandoverNote | null> = handoverGet, replay: () => boolean = replayRunning, getCard: () => Promise<BriefingCard | null> = briefingGet): Promise<LoadedNote | null> {
  if (replay()) return null;
  // The card is read beside the note; an older launcher without it, or a card that cannot be read, leaves the note as it was.
  const [note, made] = await Promise.all([get(), getCard().catch(() => null)]), card = renderBriefing(made);
  if (!note) return card ? { qwen: '', apple: briefingTopicsLine(made), by: 'template', writtenAt: 0, chars: 0, card } : null;
  const qwen = renderNote(note), apple = renderCompactNote(note, APPLE_NOTE_CHARS, undefined, made);
  return qwen || card ? { qwen, apple, by: note.by, writtenAt: note.writtenAt, chars: qwen.length, ...(card ? { card } : {}) } : null;
}
/** v6.8.8.11 s4 (B2): the Briefing Card's text now, for the read of a local model's start before any conversation. */
export async function loadBriefing(get: () => Promise<BriefingCard | null> = briefingGet, replay: () => boolean = replayRunning): Promise<string | undefined> {
  return replay() ? undefined : renderBriefing(await get().catch(() => null)) || undefined;
}
/* v6.8.8.11 s4 (B2): a conversation that ends changes the card (its own line is on it), and the local model's kept start ends
   with the card. It is read again now, in the same idle time the note was written in, so the next conversation finds it read
   and no turn waits for it. */
async function rereadIdle(): Promise<void> {
  const n = await loadHandoverNote().catch(() => null);
  if (!n) return;
  announceConversationNote(n.qwen, n.card);
  announceIdleNote();
}
