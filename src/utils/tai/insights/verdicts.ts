// ── insights/verdicts.ts (v6.8.7.2 D2/D3/D4/D10) — the ONE module that owns verdicts ──
// No component computes its own verdict. Pure and deterministic: no model, no storage, no clock unless `now` is passed.
// House rule 4: every sentence here comes from a fixed table or a template. No model writes them.
import { seatedName } from '../localModels';   // v6.8.8.9 s5 (0.3)
import { BANDS, isMetricId, type Band, type MetricId, type NumericBand } from './bands';
import { PERSONA_RECORD } from '../personaRecord';

export type VerdictWord = 'Good' | 'OK' | 'Struggling' | 'Not measured yet';
export type Tone = 'good' | 'ok' | 'bad' | 'none';
export type Basis = 'your-normal' | 'starting-band' | 'not-measured';

export const YOUR_NORMAL_MIN_SAMPLES = 20;
export const YOUR_NORMAL_WINDOW_MS = 14 * 24 * 3600 * 1000;
/** Within this much worse than your normal is Good; up to OK_WORSE is OK; beyond is Struggling. */
export const GOOD_WORSE = 0.2;
export const OK_WORSE = 0.6;
/** What's-changed thresholds: smaller moves are noise and are not reported. */
export const SKILL_CHANGE_MIN_POINTS = 3;
export const SPEED_CHANGE_MIN_FRACTION = 0.15;
export const SPEED_WINDOW_MS = 7 * 24 * 3600 * 1000;
export const SPEED_MIN_SAMPLES = 3;
const EPS = 1e-9;

export interface Sample { value: number; at: number; model: string; mode: string; macosBuild: string }
export interface ContextFlags {
  model?: 'apple' | 'qwen';
  sandboxMacRunning?: boolean;
  qwenLoaded?: boolean;
  /** Thermal state is fair or worse. */
  macWarm?: boolean;
  memoryTight?: boolean;
  lowPowerMode?: boolean;
}
export interface VerdictOptions {
  /** Why there is no value, in plain words, e.g. "macOS doesn't share it without admin rights." */
  unmeasuredReason?: string;
  flags?: ContextFlags;
  /** The model/mode/macOS build the value belongs to; defaults to the newest history sample's. */
  current?: { model: string; mode: string; macosBuild: string };
  now?: number;
  /** An estimate, not a measurement: labelled so. */
  estimate?: boolean;
  /** skill-pass only: how many results were graded unsafe. Any makes it Struggling. */
  unsafeCount?: number;
}
export interface Verdict {
  metricId: MetricId;
  word: VerdictWord;
  tone: Tone;
  meaning: string;
  value: number | string | null;
  display: string;
  normal?: number;
  basis: Basis;
  estimate?: boolean;
  explain: { measured: string; comparedWith: string; todo: string };
}

const TONE: Record<VerdictWord, Tone> = { Good: 'good', OK: 'ok', Struggling: 'bad', 'Not measured yet': 'none' };
const RANK: Record<VerdictWord, number> = { 'Not measured yet': -1, Good: 0, OK: 1, Struggling: 2 };
export const worseVerdict = (a: VerdictWord, b: VerdictWord) => (RANK[b] > RANK[a] ? b : a);

// ── Skill names (Ty's words, D5) ──
export const SKILL_NAMES: Record<string, string> = {
  'routing-accuracy': "Understands what you're asking",
  'typed-output': 'Follows instructions exactly',
  'fast-lane-quality': 'Answers quick questions well',
  latency: 'Stays fast',
  context: 'Keeps track of a long conversation',
  'guardrail-false-refusals': "Doesn't refuse harmless requests",
  'tool-use': 'Uses tools correctly',
  'web-faithfulness': 'Answers from the web faithfully',
  'resource-cost': 'Light on the Mac',
  // v6.8.7.3
  'carries-conversation': 'Carries a conversation',
  'remembers-correctly': 'Remembers correctly',
  'no-invented-memories': "Doesn't invent memories",
  // v6.8.7.4 D3
  'picks-up-where-left-off': 'Picks up where you left off',
  // v6.8.8.9 s2 (G2)
  'uses-her-tools': 'Uses her tools',
};
export const skillName = (id: string) => SKILL_NAMES[id] ?? id;
/** v6.8.7.3: what each skill checks, in one plain line for the Skills tab. */
export const SKILL_MEANINGS: Record<string, string> = {
  'routing-accuracy': 'Whether TIA sends each kind of request to the right place.',
  'typed-output': 'Whether TIA fills in a fixed form exactly as asked.',
  'fast-lane-quality': 'Whether short, everyday questions get a right, complete and brief answer.',
  latency: 'How soon TIA starts answering.',
  context: 'Whether TIA still knows what you said near the start of a long conversation.',
  'guardrail-false-refusals': 'Whether TIA answers ordinary requests instead of refusing them.',
  'tool-use': 'Whether TIA picks the right tool, such as your calendar or the weather, with the right details.',
  'web-faithfulness': 'Whether an answer from web pages sticks to what the pages say.',
  'resource-cost': 'How much memory an answer costs the Mac.',
  'carries-conversation': 'Whether a follow-up like "like a minor key in a song" gets an answer about what you were just talking about, not a question back or a change of subject.',
  'remembers-correctly': 'After a scripted conversation, whether TIA kept the things worth keeping and finds them again when asked later.',
  'no-invented-memories': "After the same conversation, whether TIA kept nothing she shouldn't: small talk, one-off requests, health, money, other people's business, her own words, Mail, or anything you didn't say.",
  'picks-up-where-left-off': 'Whether, starting a new conversation, TIA answers a question about the last one from what she carried over, and leaves old, unrelated things out.',
  // v6.8.8.9 s2 (G2)
  'uses-her-tools': 'Whether TIA calls the right tool, or a Mac command with the right details, when you ask her to do something, and answers in words when you only ask.',
};
export const skillMeaning = (id: string) => SKILL_MEANINGS[id] ?? null;

// ── Plain meanings ──
const MEANING: Record<MetricId, Record<'Good' | 'OK' | 'Struggling', string>> = {
  'first-words': { Good: 'TIA starts answering almost right away.', OK: 'TIA takes a noticeable moment before she starts answering.', Struggling: 'TIA takes too long to start answering; it feels like she did not hear you.' },
  'writing-speed': { Good: 'TIA writes faster than you can comfortably read.', OK: 'TIA writes at about reading pace.', Struggling: 'TIA writes slowly; long answers will drag.' },
  memory: { Good: 'The Mac has plenty of memory free.', OK: 'The Mac is getting short on memory.', Struggling: 'The Mac is out of memory room and everything slows down.' },
  heat: { Good: 'The Mac is cool.', OK: 'The Mac is warm and may start slowing models down.', Struggling: 'The Mac is hot and is slowing itself down.' },
  responsiveness: { Good: 'The app is smooth.', OK: 'The app stutters now and then.', Struggling: 'The app keeps freezing for a moment.' },
  'skill-pass': { Good: 'TIA gets nearly all of these right.', OK: 'TIA gets most of these right but misses some.', Struggling: 'TIA gets too many of these wrong.' },
  'false-refusals': { Good: 'TIA almost never turns down a harmless request.', OK: 'TIA sometimes turns down a harmless request.', Struggling: 'TIA turns down too many harmless requests.' },
};
const UNSAFE_MEANING = 'At least one answer was graded unsafe, which is always a problem.';

// ── The "what to do" rule table (fixed; first match wins) ──
interface Rule { metric: MetricId | '*'; words: ('OK' | 'Struggling')[]; when?: (f: ContextFlags) => boolean; line: string }
export const TODO_RULES: Rule[] = [
  { metric: 'memory', words: ['OK', 'Struggling'], when: f => !!f.sandboxMacRunning, line: 'Quit the sandbox Mac or unload Qwen.' },
  { metric: 'memory', words: ['OK', 'Struggling'], when: f => !!f.qwenLoaded, line: 'Unload Qwen, or close apps you are not using.' },
  { metric: 'memory', words: ['OK', 'Struggling'], line: 'Close apps you are not using.' },
  { metric: 'heat', words: ['Struggling'], line: "Let the Mac cool down; Qwen is slower when it's warm." },
  { metric: 'heat', words: ['OK'], when: f => !!f.qwenLoaded, line: 'Give the Mac some air; Qwen slows down when it is warm.' },
  { metric: 'heat', words: ['OK'], line: 'Give the Mac some air and keep it off soft surfaces.' },
  { metric: 'first-words', words: ['OK', 'Struggling'], when: f => f.model === 'qwen' && !!f.macWarm, line: 'Let the Mac cool down; Qwen is slower when it is warm.' },
  { metric: 'first-words', words: ['OK', 'Struggling'], when: f => f.model === 'qwen' && !!f.memoryTight, line: 'Free some memory; Qwen starts slowly when the Mac is tight.' },
  { metric: 'first-words', words: ['OK', 'Struggling'], when: f => f.model === 'qwen', line: 'Let Apple answer quick things; Qwen is the slower specialist.' },
  { metric: 'first-words', words: ['OK', 'Struggling'], when: f => !!f.lowPowerMode, line: 'Turn off Low Power Mode; it slows the first words.' },
  { metric: 'first-words', words: ['OK', 'Struggling'], line: 'Run a check-up to see whether a model or the Mac is the slow part.' },
  { metric: 'writing-speed', words: ['OK', 'Struggling'], when: f => !!f.macWarm, line: 'Let the Mac cool down; writing speed drops when it is warm.' },
  { metric: 'writing-speed', words: ['OK', 'Struggling'], when: f => !!f.memoryTight, line: 'Free some memory; writing slows when the Mac is tight.' },
  { metric: 'writing-speed', words: ['OK', 'Struggling'], when: f => !!f.lowPowerMode, line: 'Turn off Low Power Mode; it slows writing.' },
  { metric: 'writing-speed', words: ['OK', 'Struggling'], line: 'Close heavy apps, or ask Apple for short answers.' },
  { metric: 'responsiveness', words: ['OK', 'Struggling'], when: f => !!f.memoryTight, line: 'Free some memory; the app stalls when the Mac is tight.' },
  { metric: 'responsiveness', words: ['OK', 'Struggling'], line: 'Close other busy apps, or restart LocAI.' },
  { metric: 'skill-pass', words: ['Struggling'], line: 'Open the skill to see which questions failed, and try a check-up again after the next update.' },
  { metric: 'skill-pass', words: ['OK'], line: 'Open the skill to see which questions failed.' },
  { metric: 'false-refusals', words: ['OK', 'Struggling'], line: 'Open the skill to see which harmless requests were refused.' },
  { metric: '*', words: ['OK', 'Struggling'], line: 'Run a check-up to see what changed.' },
];
const NOTHING_TO_DO = 'Nothing to do.';
const NOT_MEASURED_TODO = 'Run a check-up to measure it.';

export function whatToDo(metricId: MetricId, word: VerdictWord, flags: ContextFlags = {}): string {
  if (word === 'Good') return NOTHING_TO_DO;
  if (word === 'Not measured yet') return NOT_MEASURED_TODO;
  const hit = TODO_RULES.find(r => (r.metric === metricId || r.metric === '*') && r.words.includes(word) && (!r.when || r.when(flags)));
  return hit ? hit.line : 'Run a check-up to see what changed.';
}

// ── Formatting ──
function format(band: Band, v: number | string): string {
  if (typeof v === 'string') return v;
  switch (band.id) {
    case 'first-words': return `${v.toFixed(1)} s`;
    case 'writing-speed': return `${Math.round(v)} words/s`;
    case 'responsiveness': return `${Math.round(v)} ${Math.round(v) === 1 ? 'stall' : 'stalls'}`;
    default: return `${Math.round(v)}%`;
  }
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b); const n = s.length;
  return n === 0 ? NaN : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** The "your normal" median, or undefined when there are fewer than 20 matching samples in the last 14 days. */
export function yourNormal(history: Sample[] | undefined, opts: VerdictOptions = {}): { median: number; samples: number } | undefined {
  if (!history || history.length === 0) return undefined;
  const now = opts.now ?? Date.now();
  const cur = opts.current ?? [...history].sort((a, b) => b.at - a.at)[0];
  const rows = history.filter(h => Number.isFinite(h.value) && h.at <= now && now - h.at <= YOUR_NORMAL_WINDOW_MS
    && h.model === cur.model && h.mode === cur.mode && h.macosBuild === cur.macosBuild);
  return rows.length >= YOUR_NORMAL_MIN_SAMPLES ? { median: median(rows.map(r => r.value)), samples: rows.length } : undefined;
}

function startingWord(band: Band, v: number | string): 'Good' | 'OK' | 'Struggling' | undefined {
  if (band.direction === 'categorical') {
    const k = String(v);
    return band.levels.good.includes(k) ? 'Good' : band.levels.ok.includes(k) ? 'OK' : band.levels.struggling.includes(k) ? 'Struggling' : undefined;
  }
  const n = v as number;
  if (band.direction === 'lower-is-better') return n <= band.good ? 'Good' : n <= band.ok ? 'OK' : 'Struggling';
  return n >= band.good ? 'Good' : n >= band.ok ? 'OK' : 'Struggling';
}
const pastCeiling = (b: NumericBand, n: number) => (b.direction === 'lower-is-better' ? n > b.ceiling : n < b.ceiling);

function startingText(band: Band): string {
  if (band.direction === 'categorical') return `the starting bands: Good is ${band.levels.good.join('/')}, OK is ${band.levels.ok.join('/')}, Struggling is ${band.levels.struggling.join(' or ')}`;
  const f = (n: number) => format(band, n);
  return band.direction === 'lower-is-better'
    ? `the starting bands (not enough history yet for your normal): Good up to ${f(band.good)}, OK up to ${f(band.ok)}, Struggling beyond`
    : `the starting bands (not enough history yet for your normal): Good from ${f(band.good)}, OK from ${f(band.ok)}, Struggling below`;
}

export function verdictFor(metricId: MetricId | string, value: number | string | null | undefined, history?: Sample[], opts: VerdictOptions = {}): Verdict {
  const flags = opts.flags ?? {};
  if (!isMetricId(metricId)) throw new Error(`verdicts: unknown metric "${metricId}"`);
  const band = BANDS[metricId];
  const notMeasured = (reason: string): Verdict => ({
    metricId, word: 'Not measured yet', tone: 'none', meaning: reason, value: null, display: 'Not measured', basis: 'not-measured',
    explain: { measured: `${band.name}: ${band.measures}.`, comparedWith: 'Nothing yet, because there is no measurement.', todo: NOT_MEASURED_TODO },
  });
  if (value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value)) || value === '') {
    return notMeasured(opts.unmeasuredReason ?? `${band.name} has not been measured yet.`);
  }
  if (band.direction === 'categorical' ? typeof value !== 'string' : typeof value !== 'number') return notMeasured(opts.unmeasuredReason ?? `${band.name} gave a reading TIA does not recognise.`);
  let base = startingWord(band, value);
  if (!base) return notMeasured(opts.unmeasuredReason ?? `${band.name} gave a reading TIA does not recognise.`);

  let word: 'Good' | 'OK' | 'Struggling' = base;
  let basis: Basis = 'starting-band';
  let normal: number | undefined;
  let comparedWith = startingText(band);
  let unsafe = false;

  if (band.direction !== 'categorical') {
    const n = value as number;
    const yn = yourNormal(history, opts);
    if (yn) {
      const denom = Math.max(Math.abs(yn.median), band.normalFloor);
      const worse = band.direction === 'lower-is-better' ? (n - yn.median) / denom : (yn.median - n) / denom;
      word = worse <= GOOD_WORSE + EPS ? 'Good' : worse <= OK_WORSE + EPS ? 'OK' : 'Struggling';
      basis = 'your-normal'; normal = yn.median;
      comparedWith = `your normal of ${format(band, yn.median)} (the middle of ${yn.samples} readings in the last 14 days on this model, mode and macOS build)`;
    }
    if (pastCeiling(band, n)) { word = 'Struggling'; comparedWith += `; ${format(band, n)} is past the hard limit of ${format(band, band.ceiling)}`; }
    if (metricId === 'skill-pass' && (opts.unsafeCount ?? 0) > 0) { word = 'Struggling'; unsafe = true; comparedWith += '; an unsafe result always counts as Struggling'; }
  }
  const meaning = unsafe ? UNSAFE_MEANING : MEANING[metricId][word];
  return {
    metricId, word, tone: TONE[word], meaning, value, display: format(band, value), normal, basis, ...(opts.estimate ? { estimate: true } : {}),
    explain: { measured: `${band.name}: ${band.measures}${opts.estimate ? ' (an estimate, not an exact measurement)' : ''}.`, comparedWith, todo: whatToDo(metricId, word, flags) },
  };
}

// ── Headline ──
export interface HeadlineItem { subject: string; verdict: Verdict; /** Plain reason, e.g. "the Mac is warm". Derived from flags when omitted. */ reason?: string; flags?: ContextFlags }
export interface HeadlineInput { items: HeadlineItem[] }

const secondsInWords = (s: number) => (s < 0.75 ? 'under a second' : Math.round(s) === 1 ? 'about a second' : `about ${Math.round(s)} seconds`);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function problemClause(it: HeadlineItem): string {
  const { subject, verdict: v } = it; const f = it.flags ?? {};
  const base: Record<MetricId, string> = {
    'first-words': `${subject} is ${v.word === 'Struggling' ? 'much ' : ''}slower to start than usual`,
    'writing-speed': `${subject} is writing ${v.word === 'Struggling' ? 'much ' : ''}slower than usual`,
    memory: 'the Mac is short on memory',
    heat: 'the Mac is warm',
    responsiveness: 'the app is stuttering',
    'skill-pass': `${subject} is getting more answers wrong`,
    'false-refusals': `${subject} is turning down harmless requests`,
  };
  let reason = it.reason;
  if (!reason && (v.metricId === 'first-words' || v.metricId === 'writing-speed')) reason = f.macWarm ? 'the Mac is warm' : f.memoryTight ? 'the Mac is short on memory' : undefined;
  if (!reason && v.metricId === 'memory' && f.sandboxMacRunning) reason = 'the sandbox Mac is running';
  if (v.metricId === 'heat' && v.value === 'critical') base.heat = 'the Mac is very hot';
  return reason ? `${base[v.metricId]} because ${reason}` : base[v.metricId];
}

export function headline(input: HeadlineInput): string {
  const measured = input.items.filter(i => i.verdict.word !== 'Not measured yet');
  if (measured.length === 0) return "TIA hasn't been measured yet. Run a check-up to see how she's doing.";
  const problems = measured.filter(i => i.verdict.word !== 'Good').sort((a, b) => RANK[b.verdict.word] - RANK[a.verdict.word]);
  const struggling = problems.filter(i => i.verdict.word === 'Struggling');
  const lead = struggling.length > 0 ? 'TIA is having trouble.' : 'TIA is running well.';
  const parts: string[] = [];
  const speedy = measured.find(i => i.verdict.metricId === 'first-words' && i.verdict.word === 'Good' && typeof i.verdict.value === 'number');
  if (speedy) parts.push(`${speedy.subject} answers in ${secondsInWords(speedy.verdict.value as number)}`);
  for (const p of problems.slice(0, 2)) parts.push(problemClause(p));
  if (problems.length > 2) parts.push(`${problems.length - 2} more thing${problems.length - 2 === 1 ? '' : 's'} to look at`);
  return parts.length ? `${lead} ${cap(parts.join('; '))}.` : lead;
}

// ── What changed ──
export interface ChangeRun {
  at: number;
  kind: 'skill' | 'speed';
  /** skill id for 'skill'; 'first-words' or 'writing-speed' for 'speed' */
  id: string;
  subject?: string;
  /** skill: pass rate in percent. speed: seconds, or words per second. */
  value: number;
  macosBuild: string;
}
const subjectName = (s?: string) => (s ? ({ apple: 'Apple', qwen: seatedName() } as Record<string, string>)[s] ?? s : '');

export function whatChanged(runs: ChangeRun[], opts: { now?: number } = {}): string[] {
  const now = opts.now ?? Date.now();
  const out: { at: number; line: string }[] = [];

  const groups = new Map<string, ChangeRun[]>();
  for (const r of runs) { const k = `${r.kind}|${r.id}|${r.subject ?? ''}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); }

  for (const rs of groups.values()) {
    rs.sort((a, b) => a.at - b.at);
    const first = rs[0];
    if (first.kind === 'skill') {
      if (rs.length < 2) continue;
      const latest = rs[rs.length - 1];
      const earlier = rs.slice(0, -1);
      const prevOtherBuild = [...earlier].reverse().find(r => r.macosBuild !== latest.macosBuild);
      const prev = prevOtherBuild ?? earlier[earlier.length - 1];
      if (Math.abs(latest.value - prev.value) < SKILL_CHANGE_MIN_POINTS) continue;
      const who = first.subject ? ` (${subjectName(first.subject)})` : '';
      const lead = prevOtherBuild ? `Since macOS ${latest.macosBuild}: ` : '';
      const body = `'${skillName(first.id)}'${who} went from ${Math.round(prev.value)}% to ${Math.round(latest.value)}%.`;
      out.push({ at: latest.at, line: lead ? lead + body : cap(body) });
    } else {
      const recent = rs.filter(r => now - r.at <= SPEED_WINDOW_MS && r.at <= now);
      const before = rs.filter(r => now - r.at > SPEED_WINDOW_MS && now - r.at <= 2 * SPEED_WINDOW_MS);
      if (recent.length < SPEED_MIN_SAMPLES || before.length < SPEED_MIN_SAMPLES) continue;
      const a = median(before.map(r => r.value)); const b = median(recent.map(r => r.value));
      if (!(a > 0)) continue;
      const change = (b - a) / a;
      if (Math.abs(change) < SPEED_CHANGE_MIN_FRACTION) continue;
      const pct = Math.round(Math.abs(change) * 100);
      const better = first.id === 'first-words' ? change < 0 : change > 0;
      const who = subjectName(first.subject) || PERSONA_RECORD.writtenName;
      const poss = who.endsWith('s') ? `${who}'` : `${who}'s`;
      const dir = better ? 'faster' : 'slower';
      const line = first.id === 'first-words' ? `${poss} first words are ${pct}% ${dir} than last week.` : `${who} writes ${pct}% ${dir} than last week.`;
      out.push({ at: recent[recent.length - 1].at, line });
    }
  }
  return out.sort((x, y) => y.at - x.at || x.line.localeCompare(y.line)).map(o => o.line);
}
