/**
 * v6.8.6.1 Gate C — the minutes pipeline: rolling notes while the meeting runs, final minutes when it ends.
 *
 *   rolling   every N minutes of transcript (5 by default; 1 in smoke-test mode) the new segments become one short
 *             structured note. On-device Apple first (each chunk fits its ~4K context); Qwen if Apple is unavailable or
 *             fails. Serialized, in the background; a failure is recorded and the missed chunk rides the next interval.
 *             Capture never waits for it.
 *   final     on stop, Qwen writes the minutes from the rolling notes plus selected transcript excerpts within its 16K
 *             budget (summarizing the summaries first for a very long meeting). If Qwen is unavailable the minutes are
 *             assembled from the rolling notes and say so. An optional Apple Cloud pass (owner setting) polishes the
 *             draft and the notes only — never raw audio, never the whole transcript — and a failed pass leaves the local
 *             minutes standing with a note.
 * The grounding rules in minutes.ts decide what owners and dates may stand. Brains are injected (minutesBrains.ts in
 * production, fixtures in tests). No transcript text is logged.
 */
import type { ScribeSegment } from '../library/taiLibrary';
import { assembleMinutes, clockLabel, fmtDuration, validateMinutes, type CloudPolish, type MeetingMinutes, type MinutesDraft, type RollingNote } from './minutes';

export interface RollingFields { keyPoints: string; decisions: string; actionItems: string; openQuestions: string }
export interface MinutesBrains {
  /** On-device Apple model, structured (appleModel.decide with four string fields). */
  apple?: (prompt: string, signal: AbortSignal) => Promise<RollingFields>;
  /** Local Qwen: one system and one user message, plain text back. */
  qwen?: (system: string, user: string, opts: { maxTokens: number; signal: AbortSignal }) => Promise<string>;
  /** Apple Cloud lane (the owner's "TAI Cloud" shortcut): text in, text out. */
  cloud?: (prompt: string, signal: AbortSignal) => Promise<string>;
}
/** Apple's on-device context is about 4K tokens: a chunk prompt stays well inside it (≈ 2K tokens of transcript). */
export const APPLE_CHUNK_CHARS = 7000;
/** Qwen's 16K context with room for the answer: ≈ 9K tokens of input. */
export const QWEN_INPUT_CHARS = 34000;
/** The local Qwen worker refuses more than 768 output tokens (locai-qwen-worker.py MAX_OUTPUT_TOKENS): asking for 1600
 *  was an HTTP 422 on every meeting (owner Mac, 2026-10-30). */
export const QWEN_FINAL_MAX_TOKENS = 768;

const lines = (s: string) => String(s ?? '').split(/\n+/).map(x => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(x => x && !/^(?:none|n\/a|nothing(?: recorded)?)\.?$/i.test(x));
const speechLine = (s: ScribeSegment) => `[${clockLabel(s.wallStart)} · #${s.seq}] ${s.text}`;

export const ROLLING_INSTRUCTIONS = 'You take meeting notes. Use only what the transcript says. Never invent people, owners or dates. Write short plain lines, one item per line, or "none".';
export function rollingPrompt(chunk: readonly ScribeSegment[]): string {
  const body = chunk.filter(s => s.kind === 'speech').map(speechLine).join('\n');
  return `Transcript excerpt (${clockLabel(chunk[0]?.wallStart ?? 0)}–${clockLabel(chunk.at(-1)?.wallEnd ?? 0)}):\n${body}\n\nWrite: key points; decisions made; action items (what, and who only if a name was said for it); open questions.`;
}
const QWEN_ROLLING_SYSTEM = `${ROLLING_INSTRUCTIONS} Answer with JSON only: {"keyPoints":[...],"decisions":[...],"actionItems":[...],"openQuestions":[...]}.`;
export const FINAL_SYSTEM = 'You write meeting minutes from notes and transcript excerpts. Use only what they say. An action item has an owner ONLY if that name was said aloud for it; otherwise its owner is "Unassigned". A deadline ONLY if one was said. Never list attendees. Answer with JSON only.';
const FINAL_SHAPE = '{"summary":"3 to 6 sentences","decisions":["..."],"actionItems":[{"what":"...","who":"Name or Unassigned","when":"what was said, or null","at":"the [time · #n] it came from"}],"openQuestions":["..."]}';

/** The first JSON object in a model answer (code fences tolerated), or null. */
export function parseJsonObject(text: string): Record<string, unknown> | null {
  const t = String(text ?? '').replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { const v = JSON.parse(t.slice(a, b + 1)); return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null; } catch { return null; }
}
const asList = (v: unknown) => (Array.isArray(v) ? v.map(x => String(x ?? '').trim()).filter(Boolean) : typeof v === 'string' ? lines(v) : []);
export function parseDraft(text: string): MinutesDraft | null {
  const o = parseJsonObject(text);
  if (!o || typeof o.summary !== 'string') return null;
  const items = Array.isArray(o.actionItems) ? o.actionItems : [];
  return {
    summary: o.summary, decisions: asList(o.decisions), openQuestions: asList(o.openQuestions),
    actionItems: items.map(x => (x && typeof x === 'object' ? x as Record<string, unknown> : { what: String(x) })).map(x => ({
      what: String(x.what ?? '').trim(), who: x.who == null ? null : String(x.who), when: x.when == null || x.when === 'null' ? null : String(x.when),
      at: typeof x.at === 'number' ? x.at : typeof x.at === 'string' ? (/#(\d+)/.exec(x.at)?.[1] ? Number(/#(\d+)/.exec(x.at)![1]) : x.at.replace(/[[\]]/g, '').split('·')[0].trim()) : null,
    })).filter(x => x.what),
  };
}

export interface MinutesRunOptions {
  meetingId: string; title: string; startedAt: number;
  /** Rolling interval in seconds of transcript (read at each segment, so a settings change applies). */
  intervalSec: () => number;
  brains: MinutesBrains;
  now?: () => number;
  onNote?: (note: RollingNote) => void;
  onFailure?: (where: 'rolling' | 'final' | 'cloud', reason: string) => void;
}
export interface FinishOptions { endedAt: number; mic: string | null; retentionDays: number; polish: 'on' | 'off' | 'unavailable'; signal?: AbortSignal }

export function createMinutesRun(opts: MinutesRunOptions) {
  const now = opts.now ?? Date.now;
  const segments: ScribeSegment[] = [], notes: RollingNote[] = [];
  let covered = 0;           // segments[0..covered) are in a note
  // The interval closes on the transcript clock OR on the wall clock: if the recognizer reports no audio time ranges,
  // the audio clock stands still and (owner Mac, 2026-10-30) a 3-minute meeting got one note, at the end.
  let chunkStartSec = 0, chunkStartAt = now(), failures = 0, chain: Promise<void> = Promise.resolve();
  const usedBrains = new Set<'apple' | 'qwen'>();
  const abort = new AbortController();

  async function noteFor(chunk: ScribeSegment[], signal: AbortSignal): Promise<RollingNote> {
    const from = chunk[0].wallStart, to = chunk.at(-1)!.wallEnd;
    if (opts.brains.apple) {
      try {
        const r = await opts.brains.apple(rollingPrompt(chunk), signal);
        return { from, to, brain: 'apple', keyPoints: lines(r.keyPoints), decisions: lines(r.decisions), actionItems: lines(r.actionItems), openQuestions: lines(r.openQuestions) };
      } catch (e) { if (signal.aborted) throw e; /* fall through to Qwen */ }
    }
    if (!opts.brains.qwen) throw new Error('No brain is available for rolling notes.');
    const o = parseJsonObject(await opts.brains.qwen(QWEN_ROLLING_SYSTEM, rollingPrompt(chunk), { maxTokens: 500, signal }));
    if (!o) throw new Error('Qwen did not return a note.');
    return { from, to, brain: 'qwen', keyPoints: asList(o.keyPoints), decisions: asList(o.decisions), actionItems: asList(o.actionItems), openQuestions: asList(o.openQuestions) };
  }
  /** Split pending speech into Apple-sized chunks (a missed interval makes the next chunk bigger). */
  function pendingChunks(target: number): ScribeSegment[][] {
    const out: ScribeSegment[][] = []; let cur: ScribeSegment[] = [], size = 0;
    for (const s of segments.slice(covered, target)) {
      if (s.kind !== 'speech') continue;
      const n = speechLine(s).length;
      if (cur.length && size + n > APPLE_CHUNK_CHARS) { out.push(cur); cur = []; size = 0; }
      cur.push(s); size += n;
    }
    if (cur.length) out.push(cur);
    return out;
  }
  /** Summarize segments up to `target` (the interval boundary, fixed when the interval closed). */
  function summarizePending(target = segments.length): Promise<void> {
    chain = chain.then(async () => {
      if (target <= covered) return;
      try {
        for (const chunk of pendingChunks(target)) {
          const note = await noteFor(chunk, abort.signal);
          notes.push(note); usedBrains.add(note.brain); opts.onNote?.(note);
        }
        covered = target;
      } catch (e) {
        if (abort.signal.aborted) return;
        failures++; opts.onFailure?.('rolling', String((e as Error)?.message ?? e).slice(0, 160));   // retried at the next interval, missed chunk included
      }
    });
    return chain;
  }

  return {
    get notes(): readonly RollingNote[] { return notes; },
    get failures() { return failures; },
    get segments(): readonly ScribeSegment[] { return segments; },
    add(seg: ScribeSegment) {
      segments.push(seg);
      if (seg.kind === 'speech' && (seg.audioEndSec - chunkStartSec >= opts.intervalSec() || now() - chunkStartAt >= opts.intervalSec() * 1000)) {
        chunkStartSec = seg.audioEndSec; chunkStartAt = now(); void summarizePending();
      }
    },
    /** Wait for any rolling note in flight (tests, and the final pass). */
    idle: () => chain,
    cancel() { abort.abort(); },
    /** The meeting ended: write the final minutes. Never throws for a brain failure; the minutes say what happened. */
    async finish(f: FinishOptions): Promise<{ minutes: MeetingMinutes; valid: { passed: boolean; problems: string[] } }> {
      await summarizePending();
      const signal = f.signal ?? abort.signal;
      const speech = segments.filter(s => s.kind === 'speech');
      const provNotes: string[] = [];
      const brains: string[] = [];
      if (usedBrains.has('apple')) brains.push('Apple on-device (rolling notes)');
      if (usedBrains.has('qwen')) brains.push('Qwen (rolling notes)');
      let draft: MinutesDraft | null = null, final: 'qwen' | 'rolling-notes' = 'rolling-notes';
      if (opts.brains.qwen && speech.length) {
        try {
          let noteText = notesText(notes);
          if (noteText.length > QWEN_INPUT_CHARS * 0.6) {   // a very long meeting: summarize the summaries first
            noteText = await condense(notes, opts.brains.qwen, signal);
            provNotes.push('Long meeting: the rolling notes were condensed before the final pass.');
          }
          const excerpts = selectExcerpts(speech, QWEN_INPUT_CHARS - noteText.length - 2000);
          const user = `Meeting: ${opts.title}\nTime: ${clockLabel(opts.startedAt)}–${clockLabel(f.endedAt)} (${fmtDuration(Math.round((f.endedAt - opts.startedAt) / 1000))})\n\nRolling notes:\n${noteText || '(none)'}\n\nTranscript excerpts:\n${excerpts}\n\nWrite the minutes as ${FINAL_SHAPE}`;
          draft = parseDraft(await opts.brains.qwen(FINAL_SYSTEM, user, { maxTokens: QWEN_FINAL_MAX_TOKENS, signal }));
          if (draft) { final = 'qwen'; brains.push('Qwen (final minutes)'); }
          else { provNotes.push('Qwen did not return minutes in the expected form; they were assembled from the rolling notes.'); opts.onFailure?.('final', 'unparseable'); }
        } catch (e) {
          const why = String((e as Error)?.message ?? e).replace(/\s+/g, ' ').slice(0, 160);
          provNotes.push(`Qwen was not available for the final pass (${why}); the minutes were assembled from the rolling notes.`);
          opts.onFailure?.('final', why);
        }
      }
      if (!draft) {
        draft = fromNotes(notes, speech, opts.startedAt, f.endedAt);
        // No model wrote the minutes. Action items said in so many words ("Dana will …") come from the transcript itself,
        // so a named owner and a stated date can be grounded (notes carry neither); decisions and questions the notes
        // missed are added, word for word.
        const said = transcriptFacts(speech), filled: string[] = [];
        if (said.actionItems.length) { draft.actionItems = said.actionItems; filled.push('action items'); }
        const add = (into: string[], from: string[]) => { const have = new Set(into.map(norm)); const extra = from.filter(x => !have.has(norm(x))); into.push(...extra); return extra.length > 0; };
        if (add(draft.decisions, said.decisions)) filled.push('decisions');
        if (add(draft.openQuestions, said.openQuestions)) filled.push('open questions');
        if (filled.length) provNotes.push(`Some ${filled.join(', ')} are sentences quoted from the transcript (no model wrote them).`);
      }
      let cloudPolish: CloudPolish = f.polish === 'on' ? 'failed' : f.polish === 'off' ? 'off' : 'unavailable';
      if (f.polish === 'on' && opts.brains.cloud && speech.length) {
        try {
          const prompt = `Polish these meeting minutes for clarity. Keep every fact, owner and date exactly as given; add nothing. Answer with the same JSON keys only.\n\nDraft:\n${JSON.stringify(draft)}\n\nRolling notes:\n${notesText(notes).slice(0, 12000)}`;
          const polished = parseDraft(await opts.brains.cloud(prompt, signal));
          if (polished) { draft = keepFacts(draft, polished); cloudPolish = 'ran'; brains.push('Apple Cloud (polish)'); }
          else provNotes.push('Apple Cloud returned something other than minutes; the local minutes stand.');
        } catch (e) { provNotes.push('Apple Cloud polish failed; the local minutes stand.'); opts.onFailure?.('cloud', String((e as Error)?.message ?? e).slice(0, 160)); }
      } else if (f.polish === 'on' && !opts.brains.cloud) provNotes.push('Apple Cloud polish was on but the lane is not set up.');
      if (!speech.length) provNotes.push('Nothing was recognized during this meeting.');
      draft = withoutControlPhrases(draft);
      const rollingBrain = usedBrains.size === 2 ? 'mixed' : usedBrains.has('apple') ? 'apple' : usedBrains.has('qwen') ? 'qwen' : 'none';
      let minutes = assembleMinutes({ draft, segments, meetingId: opts.meetingId, title: opts.title, startedAt: opts.startedAt, endedAt: f.endedAt, mic: f.mic,
        provenance: { rolling: { brain: rollingBrain, notes: notes.length, failures }, final, brains, cloudPolish, notes: provNotes, transcriptId: opts.meetingId, transcriptRetentionDays: f.retentionDays, generatedAt: now() } });
      // A summary outside 3–6 sentences is replaced by the deterministic one, and the minutes say so.
      if (!validateMinutes(minutes, segments).passed && /summary has/.test(validateMinutes(minutes, segments).problems.join(' '))) {
        minutes = { ...minutes, summary: factualSummary(minutes, notes), provenance: { ...minutes.provenance, notes: [...minutes.provenance.notes, 'The summary was written from the meeting facts because the drafted one was not 3–6 sentences.'] } };
      }
      return { minutes, valid: validateMinutes(minutes, segments) };
    },
  };
}
export type MinutesRun = ReturnType<typeof createMinutesRun>;

function notesText(notes: readonly RollingNote[]): string {
  return notes.map(n => [`[${clockLabel(n.from)}–${clockLabel(n.to)}]`, ...n.keyPoints.map(x => `key: ${x}`), ...n.decisions.map(x => `decision: ${x}`), ...n.actionItems.map(x => `action: ${x}`), ...n.openQuestions.map(x => `question: ${x}`)].join('\n')).join('\n');
}
async function condense(notes: readonly RollingNote[], qwen: NonNullable<MinutesBrains['qwen']>, signal: AbortSignal): Promise<string> {
  const groups: RollingNote[][] = []; let cur: RollingNote[] = [], size = 0;
  for (const n of notes) { const t = notesText([n]).length; if (cur.length && size + t > QWEN_INPUT_CHARS * 0.5) { groups.push(cur); cur = []; size = 0; } cur.push(n); size += t; }
  if (cur.length) groups.push(cur);
  const out: string[] = [];
  for (const g of groups) out.push(`[${clockLabel(g[0].from)}–${clockLabel(g.at(-1)!.to)}]\n${await qwen(ROLLING_INSTRUCTIONS, `Condense these notes, keeping every decision, action item (with any owner and date exactly as written) and open question:\n${notesText(g)}`, { maxTokens: 700, signal })}`);
  return out.join('\n').slice(0, Math.floor(QWEN_INPUT_CHARS * 0.6));
}
const SIGNAL = /\b(?:will|we'll|i'll|you'll|decid|agree|approv|action|follow up|deadline|by (?:monday|tuesday|wednesday|thursday|friday|tomorrow|next)|owner|assign|todo|to-do|question|not sure|open)\b/i;
/** Transcript lines most likely to carry decisions and action items, in meeting order, within the budget. */
function selectExcerpts(speech: readonly ScribeSegment[], budget: number): string {
  const all = speech.map(speechLine);
  if (all.join('\n').length <= budget) return all.join('\n');
  const picked = new Set<number>();
  let size = 0;
  speech.forEach((s, i) => { if (SIGNAL.test(s.text ?? '') && size + all[i].length < budget) { picked.add(i); size += all[i].length + 1; } });
  return [...picked].sort((a, b) => a - b).map(i => all[i]).join('\n');
}
/** Deterministic minutes from the rolling notes alone (Qwen unavailable). */
function fromNotes(notes: readonly RollingNote[], speech: readonly ScribeSegment[], startedAt: number, endedAt: number): MinutesDraft {
  const key = notes.flatMap(n => n.keyPoints);
  return {
    summary: key.slice(0, 4).map(k => (/[.!?]$/.test(k) ? k : `${k}.`)).join(' ') || `The meeting ran ${fmtDuration(Math.round((endedAt - startedAt) / 1000))}.`,
    decisions: notes.flatMap(n => n.decisions), openQuestions: notes.flatMap(n => n.openQuestions),
    actionItems: notes.flatMap(n => n.actionItems.map(a => ({ what: a, who: null, when: null, at: speech.find(s => s.wallStart >= n.from)?.seq ?? null }))),
  };
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** "TAI, that's a wrap" and the other scribe controls are never minutes (a misheard one can reach the transcript). */
const CONTROL = /\b(?:that'?s a wrap|that is a wrap|stop taking minutes|(?:end|cancel) (?:the )?minutes|are you (?:still )?taking minutes)\b/i;
function withoutControlPhrases(d: MinutesDraft): MinutesDraft {
  const ok = (s: string) => !CONTROL.test(s);
  return { ...d, decisions: d.decisions.filter(ok), openQuestions: d.openQuestions.filter(ok), actionItems: d.actionItems.filter(a => ok(a.what)) };
}
/** The Apple Cloud pass may reword, never remove: a list that lost items keeps the local one, and action items keep their
 *  local owner, date and source (the polish rewrites only `what`). */
function keepFacts(local: MinutesDraft, polished: MinutesDraft): MinutesDraft {
  const same = <T,>(a: T[], b: T[]) => a.length === b.length;
  return {
    summary: polished.summary || local.summary,
    decisions: same(polished.decisions, local.decisions) ? polished.decisions : local.decisions,
    openQuestions: same(polished.openQuestions, local.openQuestions) ? polished.openQuestions : local.openQuestions,
    actionItems: same(polished.actionItems, local.actionItems) ? local.actionItems.map((a, i) => ({ ...a, what: polished.actionItems[i].what || a.what })) : local.actionItems,
  };
}
/** Decisions, action items and open questions said in so many words (no model). Grounding still decides owners/dates. */
export function transcriptFacts(speech: readonly ScribeSegment[]): Pick<MinutesDraft, 'decisions' | 'actionItems' | 'openQuestions'> {
  const out: ReturnType<typeof transcriptFacts> = { decisions: [], actionItems: [], openQuestions: [] };
  for (const seg of speech) for (const raw of (seg.text ?? '').match(/[^.!?]+[.!?]*/g) ?? []) {
    const t = raw.trim();
    if (t.split(/\s+/).length < 3 || CONTROL.test(t)) continue;
    if (/\b(?:decided|agreed|approved)\b/i.test(t)) out.decisions.push(t);
    else if (/\?$/.test(t) || /\b(?:open question|not sure|remains? open|still open)\b/i.test(t)) out.openQuestions.push(t);
    else {
      const m = /\b(?:([A-Z][a-z]+)|I|we|you)\s+(?:will|shall|is going to|needs to|has to)\b/.exec(t) ?? /\b(?:([A-Z][a-z]+)|I|[Ww]e|[Yy]ou)['’]ll\b/.exec(t);
      if (!m || /\b(?:won't|will not)\b/i.test(t)) continue;
      const who = m[1] && !/^(?:I|We|You|They|He|She|It|This|That|There|Nobody|Someone)$/.test(m[1]) ? m[1] : null;
      const when = /\b(?:by|before|due)\s+((?:next\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight|end of (?:the )?(?:day|week|month))\b/i.exec(t)?.[1] ?? null;
      out.actionItems.push({ what: t, who, when, at: seg.seq });
    }
  }
  return { decisions: out.decisions.slice(0, 12), actionItems: out.actionItems.slice(0, 12), openQuestions: out.openQuestions.slice(0, 12) };
}
/** A 3–6 sentence summary from the meeting's own facts. */
function factualSummary(m: MeetingMinutes, notes: readonly RollingNote[]): string {
  const s = [`${m.title} ran ${fmtDuration(m.durationSec)}, from ${clockLabel(m.startedAt)} to ${clockLabel(m.endedAt)}.`];
  for (const k of notes.flatMap(n => n.keyPoints).slice(0, 3)) s.push(/[.!?]$/.test(k) ? k : `${k}.`);
  s.push(`${m.decisions.length || 'No'} decision${m.decisions.length === 1 ? ' was' : 's were'} recorded and ${m.actionItems.length || 'no'} action item${m.actionItems.length === 1 ? '' : 's'}.`);
  if (s.length < 3) s.push(m.openQuestions.length ? `${m.openQuestions.length} question${m.openQuestions.length === 1 ? ' remains' : 's remain'} open.` : 'No open questions were recorded.');
  return s.slice(0, 6).join(' ');
}
