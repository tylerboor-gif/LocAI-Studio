/**
 * v6.8.6.1 Gate C — meeting minutes: the fixed shape, the deterministic grounding rules and the Markdown form.
 *
 * Models draft; these rules decide what may stand. No invented attendees, owners or dates:
 *   · an action item's WHO stands only when that name was said aloud ASSIGNING the work, in the segment it came from (or
 *     the next one): "Dana will…", "Dana, can you…", "Dana agreed to…", "assigned to Dana". A name that is only
 *     mentioned ("Priya said the venue…") does not make Priya the owner; the item is "Unassigned";
 *   · its WHEN stands only when a time expression was said in that segment as a deadline ("by Friday", "before the
 *     launch", "due next week") or by the person taking the work ("Dana will send it Friday"); otherwise it is left out;
 *   · its timestamp is the wall-clock time of the segment it came from, inside the meeting.
 * There is no attendee list at all: the minutes never claim who was present.
 */
import type { ScribeSegment } from '../library/taiLibrary';
import { sayDate } from '../dateWords';

export interface MinutesActionItem { what: string; who: string; when: string | null; at: number }
export interface MinutesGap { kind: 'gap' | 'interruption'; start: number; end: number; note: string }
export type CloudPolish = 'ran' | 'failed' | 'off' | 'unavailable';
export interface MinutesProvenance {
  rolling: { brain: 'apple' | 'qwen' | 'mixed' | 'none'; notes: number; failures: number };
  final: 'qwen' | 'rolling-notes';
  /** Brains that drafted something, in order (e.g. ["apple", "qwen"]). */
  brains: string[];
  cloudPolish: CloudPolish;
  notes: string[];
  transcriptId: string;
  transcriptRetentionDays: number;
  generatedAt: number;
  /** How many action-item owners or dates the grounding rules removed because they were not said aloud. */
  ungrounded: { who: number; when: number };
}
export interface MeetingMinutes {
  version: 1; id: string; meetingId: string; title: string;
  startedAt: number; endedAt: number; durationSec: number; mic: string | null;
  summary: string; decisions: string[]; actionItems: MinutesActionItem[]; openQuestions: string[]; gaps: MinutesGap[];
  provenance: MinutesProvenance;
}
/** One rolling note: a few minutes of transcript summarized while the meeting runs. */
export interface RollingNote { from: number; to: number; brain: 'apple' | 'qwen'; keyPoints: string[]; decisions: string[]; actionItems: string[]; openQuestions: string[] }

/** What a model drafts (before grounding). `at` is "2:14 PM" or a segment number the draft cites. */
export interface MinutesDraft { summary: string; decisions: string[]; actionItems: Array<{ what: string; who?: string | null; when?: string | null; at?: string | number | null }>; openQuestions: string[] }

const sentences = (s: string) => s.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/).map(x => x.trim()).filter(x => /[a-z]/i.test(x));
const nameWords = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}' -]+/gu, ' ').split(/[\s-]+/).filter(Boolean);
const NOT_A_NAME = new Set(['unassigned', 'none', 'unknown', 'n/a', 'na', 'tbd', 'everyone', 'team', 'someone', 'somebody', 'all', 'we', 'us', 'you', 'they', 'i', 'me']);
/** Time expressions that count as a stated deadline ("by Friday", "next week", "October 30", "tomorrow", "end of day"). */
const WHEN = /\b(?:today|tonight|tomorrow|(?:this|next)\s+(?:week|month|quarter|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|monday|tuesday|wednesday|thursday|friday|saturday|sunday|end of (?:the )?(?:day|week|month|quarter)|eod|eow|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+\d{1,2}(?:st|nd|rd|th)?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|in\s+(?:a|one|two|three|\d+)\s+(?:days?|weeks?|months?))\b/i;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Was `name` said aloud taking or being given the work in `text`? Deterministic phrase rules, not a model's reading. */
export function assignedInText(name: string, text: string): boolean {
  const n = nameWords(name).map(esc).join('\\s+');
  if (!n) return false;
  const rules = [
    `\\b${n}(?:'ll|\\s*,?\\s+(?:will|shall|is going to|is gonna|agreed to|has agreed to|volunteered to|offered to|needs to|has to|should|is to|owns|takes|is taking|is handling|is on|will own|will take|to))\\b`,
    `\\b${n}\\s*,\\s*(?:can|could|would|will) you\\b`,
    `\\b(?:assign(?:ed|ing)?|give|giving|gave|hand(?:ed|ing)?|over)\\s+(?:it\\s+|this\\s+|that\\s+|the \\w+\\s+)?to\\s+${n}\\b`,
    `\\b(?:owner|action)\\s*(?:is|:)\\s*${n}\\b`,
  ];
  return rules.some(r => new RegExp(r, 'i').test(text));
}
const DEADLINE = /\b(?:by|before|until|due|no later than|deadline(?: is)?|on)\s*$/i;
/** Was `when` said as a deadline in `text` (or by someone taking the work)? */
export function deadlineInText(when: string, text: string, assigned: boolean): boolean {
  const w = when.trim().replace(/^(?:by|before|until|due|on)\s+/i, '');
  if (!w || !WHEN.test(w)) return false;
  const i = text.toLowerCase().indexOf(w.toLowerCase());
  if (i < 0) return false;
  return DEADLINE.test(text.slice(Math.max(0, i - 20), i)) || assigned;
}

export const clockLabel = (at: number) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** The segment an action item came from: its cited time ("2:14 PM") or segment number, else the best word overlap. */
export function sourceSegment(item: MinutesDraft['actionItems'][number], segs: readonly ScribeSegment[]): ScribeSegment | null {
  const speech = segs.filter(s => s.kind === 'speech' && s.text);
  if (!speech.length) return null;
  if (typeof item.at === 'number' && Number.isInteger(item.at)) { const s = speech.find(x => x.seq === item.at); if (s) return s; }
  const words = new Set(nameWords(item.what).filter(w => w.length > 3));
  let candidates = speech;
  if (typeof item.at === 'string' && /\d{1,2}:\d{2}/.test(item.at)) {
    const at = item.at.trim().toLowerCase();
    const same = speech.filter(s => clockLabel(s.wallStart).toLowerCase() === at || clockLabel(s.wallEnd).toLowerCase() === at);
    if (same.length) candidates = same;
  }
  let best: ScribeSegment | null = null, bestScore = -1;
  for (const s of candidates) {
    const score = nameWords(s.text ?? '').filter(w => words.has(w)).length;
    if (score > bestScore) { best = s; bestScore = score; }
  }
  return bestScore > 0 || candidates !== speech ? best : null;
}

/** Apply the grounding rules to a draft. Pure. */
export function groundMinutes(draft: MinutesDraft, segs: readonly ScribeSegment[], meeting: { startedAt: number; endedAt: number }): { actionItems: MinutesActionItem[]; ungrounded: { who: number; when: number } } {
  const ungrounded = { who: 0, when: 0 };
  const speech = segs.filter(s => s.kind === 'speech');
  const actionItems = draft.actionItems.filter(a => a && typeof a.what === 'string' && a.what.trim()).map(a => {
    const src = sourceSegment(a, segs);
    const next = src ? speech[speech.indexOf(src) + 1] : undefined;
    const said = `${src?.text ?? ''} ${next?.text ?? ''}`;
    const whoRaw = (a.who ?? '').trim();
    const whoWords = nameWords(whoRaw);
    const named = !!whoRaw && !NOT_A_NAME.has(whoRaw.toLowerCase()) && whoWords.length > 0 && whoWords.length <= 3 && assignedInText(whoRaw, said);
    if (whoRaw && !NOT_A_NAME.has(whoRaw.toLowerCase()) && !named) ungrounded.who++;
    const whenRaw = (a.when ?? '').trim();
    const whenSaid = !!whenRaw && deadlineInText(whenRaw, said, named);
    if (whenRaw && !whenSaid) ungrounded.when++;
    const at = Math.min(Math.max(src?.wallStart ?? meeting.startedAt, meeting.startedAt), meeting.endedAt);
    return { what: a.what.trim().slice(0, 300), who: named ? whoRaw.slice(0, 60) : 'Unassigned', when: whenSaid ? whenRaw.slice(0, 60) : null, at };
  });
  return { actionItems, ungrounded };
}

const cleanList = (xs: unknown): string[] => (Array.isArray(xs) ? xs : []).map(x => String(x ?? '').trim()).filter(x => x && !/^(?:none|n\/a|nothing)\.?$/i.test(x)).map(x => x.slice(0, 400)).slice(0, 30);

/** Build minutes from a draft and the transcript facts: grounding applied, gaps listed, provenance kept. */
export function assembleMinutes(input: { draft: MinutesDraft; segments: readonly ScribeSegment[]; meetingId: string; title: string; startedAt: number; endedAt: number; mic: string | null; provenance: Omit<MinutesProvenance, 'ungrounded'> }): MeetingMinutes {
  const { actionItems, ungrounded } = groundMinutes(input.draft, input.segments, input.startedAt <= input.endedAt ? input : { startedAt: input.startedAt, endedAt: input.startedAt });
  const gaps: MinutesGap[] = input.segments.filter(s => s.kind !== 'speech').map(s => ({ kind: s.kind as 'gap' | 'interruption', start: s.wallStart, end: s.wallEnd,
    note: s.kind === 'gap' ? 'Inaudible or unrecognized' : s.reason === 'device-lost' ? 'Microphone lost; TIA switched to the system default' : s.reason === 'rollover' ? 'Recognizer restarted' : 'Capture interrupted' }));
  return {
    version: 1, id: `minutes-${input.meetingId}`, meetingId: input.meetingId, title: input.title,
    startedAt: input.startedAt, endedAt: input.endedAt, durationSec: Math.max(0, Math.round((input.endedAt - input.startedAt) / 1000)), mic: input.mic,
    summary: sentences(String(input.draft.summary ?? '')).slice(0, 6).join(' '),
    decisions: cleanList(input.draft.decisions), actionItems, openQuestions: cleanList(input.draft.openQuestions), gaps,
    provenance: { ...input.provenance, ungrounded },
  };
}

/** The meeting-minutes shape check (structured). Empty decisions are allowed; the rules above are re-checked. */
export function validateMinutes(m: MeetingMinutes, segs?: readonly ScribeSegment[]): { passed: boolean; problems: string[] } {
  const p: string[] = [];
  if (m.version !== 1) p.push('version');
  if (!m.title?.trim()) p.push('title is empty');
  if (!(m.endedAt >= m.startedAt)) p.push('ends before it starts');
  const n = sentences(m.summary).length;
  if (n < 3 || n > 6) p.push(`summary has ${n} sentences (needs 3–6)`);
  for (const k of ['decisions', 'openQuestions', 'gaps', 'actionItems'] as const) if (!Array.isArray(m[k])) p.push(`${k} missing`);
  for (const a of m.actionItems ?? []) {
    if (!a.what?.trim()) p.push('an action item has no "what"');
    if (!a.who) p.push('an action item has no owner field');
    if (!(a.at >= m.startedAt && a.at <= m.endedAt)) p.push(`action item "${a.what}" has a time outside the meeting`);
    if (segs && a.who !== 'Unassigned') {
      const said = new Set(segs.flatMap(s => nameWords(s.text ?? '')));
      if (!nameWords(a.who).every(w => said.has(w))) p.push(`owner "${a.who}" was never said aloud`);
    }
  }
  if (!m.provenance?.transcriptId) p.push('provenance has no transcript link');
  if (!['ran', 'failed', 'off', 'unavailable'].includes(m.provenance?.cloudPolish)) p.push('provenance does not say whether Apple Cloud ran');
  return { passed: !p.length, problems: p };
}

// Gate S (v6.8.8.8 s7): the one way she says a date; kept minutes carry the year, as they are read in years to come.
const fmtDate = (at: number) => sayDate(at, { year: 'always' });
export const fmtDuration = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };
const bullets = (xs: string[], empty: string) => (xs.length ? xs.map(x => `- ${x}`).join('\n') : `- ${empty}`);

/** The minutes as Markdown (Copy, Export .md, the Project file and Apple Notes all use this text). */
export function minutesMarkdown(m: MeetingMinutes, transcriptLine?: string): string {
  const brains = m.provenance.brains.length ? m.provenance.brains.join(', then ') : 'none';
  return [
    `# ${m.title}`,
    '',
    `${fmtDate(m.startedAt)} · ${clockLabel(m.startedAt)}–${clockLabel(m.endedAt)} (${fmtDuration(m.durationSec)})${m.mic ? ` · Microphone: ${m.mic}` : ''}`,
    '',
    '## Summary', '', m.summary || 'No summary was written.', '',
    '## Decisions', '', bullets(m.decisions, 'None recorded'), '',
    '## Action items', '', m.actionItems.length ? m.actionItems.map(a => `- ${a.what} — ${a.who}${a.when ? ` · ${a.when}` : ''} · (${clockLabel(a.at)})`).join('\n') : '- None recorded', '',
    '## Open questions', '', bullets(m.openQuestions, 'None recorded'), '',
    '## Gaps and interruptions', '', m.gaps.length ? m.gaps.map(g => `- ${clockLabel(g.start)}–${clockLabel(g.end)}: ${g.note}`).join('\n') : '- None', '',
    '## Provenance', '',
    `- Written by: ${brains} (rolling notes: ${m.provenance.rolling.notes}, ${m.provenance.rolling.brain}${m.provenance.rolling.failures ? `, ${m.provenance.rolling.failures} retried` : ''}; final: ${m.provenance.final === 'qwen' ? 'Qwen' : 'assembled from the rolling notes'})`,
    `- Apple Cloud polish: ${m.provenance.cloudPolish === 'ran' ? 'ran' : m.provenance.cloudPolish === 'failed' ? 'failed; the local minutes stand' : m.provenance.cloudPolish === 'off' ? 'off' : 'not available'}`,
    `- Transcript: ${transcriptLine ?? `kept in TIA's storage for ${m.provenance.transcriptRetentionDays > 0 ? `${m.provenance.transcriptRetentionDays} days` : 'as long as you keep it'}`} (id ${m.provenance.transcriptId})`,
    ...(m.provenance.ungrounded.who || m.provenance.ungrounded.when ? [`- Removed because not said aloud: ${m.provenance.ungrounded.who} owner${m.provenance.ungrounded.who === 1 ? '' : 's'}, ${m.provenance.ungrounded.when} date${m.provenance.ungrounded.when === 1 ? '' : 's'}`] : []),
    ...m.provenance.notes.map(n => `- ${n}`),
    '',
  ].join('\n');
}

/** The meeting-minutes shape over Markdown (artifactShapes.ts registry entry). */
export function meetingMinutesMarkdownShape(text: string): { passed: boolean; detail: string } {
  const v = String(text ?? '');
  const missing = ['Summary', 'Decisions', 'Action items', 'Open questions', 'Gaps and interruptions', 'Provenance'].filter(h => !new RegExp(`^## ${h}\\s*$`, 'm').test(v));
  if (!/^# \S/m.test(v)) return { passed: false, detail: 'has no title heading' };
  if (missing.length) return { passed: false, detail: `is missing ${missing.join(', ')}` };
  const items = (/^## Action items\s*$([\s\S]*?)^## /m.exec(v)?.[1] ?? '').split('\n').filter(l => l.startsWith('- ') && l !== '- None recorded');
  if (items.some(l => !/ — .+ · \(\d{1,2}:\d{2}\s?[AP]M\)$/.test(l))) return { passed: false, detail: 'has an action item without an owner (or "Unassigned") and a timestamp' };
  return { passed: true, detail: 'is meeting minutes with every required section' };
}
