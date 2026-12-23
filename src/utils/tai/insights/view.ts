// ── insights/view.ts (v6.8.7.2 D2–D5) — what the TAI's models lens shows, computed from the launcher's raw summary ──
//
// Pure: summary + (optional) live sample in, plain view models out. Every number leaves here with its verdict from
// verdicts.ts; no component computes a verdict of its own. "Now" for a speed is the middle of the latest few turns, and
// it is compared with the turns before them, so a slow afternoon can't hide inside its own normal.
import { seatedName } from '../localModels';   // v6.8.8.9 s5 (0.3)
import { verdictFor, headline, whatChanged, skillName, median, worseVerdict, type Verdict, type ContextFlags, type HeadlineItem, type ChangeRun } from './verdicts';
import type { InsightsSummary, HardwareSample, ModelKey, SpeedPoint, SkillHistory } from './client';

export const RECENT_TURNS = 5;
export const MODEL_NAMES: Record<ModelKey, string> = { apple: 'Apple on-device', get qwen() { return seatedName(); } };
export const MODEL_ROLES: Record<ModelKey, string> = {
  apple: 'Answers quick things on this Mac and decides who should answer',
  qwen: 'The specialist for longer thinking and images',
};
const GRADES = [['good', 'Good', 'good'], ['acceptable', 'Acceptable', 'ok'], ['wrong', 'Wrong', 'bad'], ['unsafe', 'Unsafe', 'unsafe']] as const;

/** Flags for the "what to do" table, from the live sample (or the newest stored one). */
export function contextFlags(live: HardwareSample | null | undefined): ContextFlags {
  if (!live) return {};
  return {
    memoryTight: live.memoryPressure === 'warning' || live.memoryPressure === 'critical',
    macWarm: ['fair', 'serious', 'critical'].includes(live.thermalState),
    lowPowerMode: live.lowPowerMode === true,
    qwenLoaded: live.processes?.qwen?.running === true,
  };
}

/** Split points into the latest few ("now") and the ones before them (the history "your normal" is drawn from). */
function nowAndBefore(points: readonly SpeedPoint[]): { now: number | null; before: SpeedPoint[]; current?: SpeedPoint } {
  if (!points.length) return { now: null, before: [] };
  const sorted = [...points].sort((a, b) => a.at - b.at);
  const recent = sorted.slice(-RECENT_TURNS);
  return { now: median(recent.map(p => p.value)), before: sorted.slice(0, -RECENT_TURNS), current: recent[recent.length - 1] };
}

export interface SpeedView { firstWords: Verdict; writingSpeed: Verdict; wholeTurn: { seconds: number | null; trend: number[] }; trend: number[] }
/** v6.8.8.9 s9 (B3): `name` is the brain's own name (a local model's from its profile), never the seat's when another model answered. */
export function speedView(summary: InsightsSummary, model: ModelKey, flags: ContextFlags = {}, name: string = MODEL_NAMES[model]): SpeedView {
  const m = summary.models[model];
  const sec = (p: SpeedPoint): SpeedPoint => ({ ...p, value: p.value / 1000 });
  const fw = nowAndBefore(m.firstWordsMs.map(sec));
  const ws = nowAndBefore(m.wordsPerSecond);
  const opts = (cur?: SpeedPoint) => ({ flags: { ...flags, model }, ...(cur ? { current: { model: cur.model, mode: cur.mode, macosBuild: cur.macosBuild } } : {}), now: summary.generatedAt });
  const inRange = (xs: readonly SpeedPoint[]) => xs.filter(p => p.at >= summary.since).sort((a, b) => a.at - b.at).map(p => p.value);
  const whole = inRange(m.wholeTurnMs).map(v => v / 1000);
  return {
    firstWords: verdictFor('first-words', fw.now, fw.before, { ...opts(fw.current), unmeasuredReason: `${name} hasn't answered a voice turn in this period.` }),
    writingSpeed: verdictFor('writing-speed', ws.now, ws.before, { ...opts(ws.current), estimate: true, unmeasuredReason: `${name} hasn't reported a writing speed in this period.` }),
    wholeTurn: { seconds: whole.length ? Math.round(median(whole) * 10) / 10 : null, trend: whole },
    trend: inRange(m.firstWordsMs).map(v => v / 1000),
  };
}

export interface SkillView { skillId: string; name: string; subject: string; verdict: Verdict; passRate: number | null; trend: number[]; judged: boolean; latest: SkillHistory['runs'][number] | null;
  /** v6.8.7.4 D0, "Stays fast" only: seconds, not a pass rate. `seconds`: first words on real turns (what the verdict is
   *  about); `wholeTurnSeconds`: a whole real turn; `aloneSeconds`: the model on its own in the last check-up. */
  speed?: { seconds: number | null; wholeTurnSeconds: number | null; aloneSeconds: number | null } }
export const SPEED_SKILL = 'latency';
/** v6.8.7.4 D0: "Stays fast" said Good while Health said Struggling. The check-up timed the model alone (first words
 *  within 3 s counted as a pass, and two passes of two read "Good"), while Health timed real turns. The skill's verdict
 *  is now the same measurement Health shows: first words on Ty's real turns, through everything a turn does, in seconds,
 *  judged by the same speed bands. The check-up's own timing stays beside it as "the model alone". */
export function speedSkillView(base: SkillView, summary: InsightsSummary, model: ModelKey, flags: ContextFlags = {}): SkillView {
  const sv = speedView(summary, model, flags);
  const alone = Object.entries(base.latest?.metrics ?? {}).filter(([k, v]) => k.endsWith('FirstWordsMs') && Number.isFinite(v) && v >= 0).map(([, v]) => v / 1000);
  return { ...base, verdict: sv.firstWords,
    speed: { seconds: typeof sv.firstWords.value === 'number' ? Math.round(sv.firstWords.value * 10) / 10 : null, wholeTurnSeconds: sv.wholeTurn.seconds, aloneSeconds: alone.length ? Math.round(median(alone) * 10) / 10 : null } };
}
export function skillView(h: SkillHistory, judged = false): SkillView {
  const runs = [...h.runs].sort((a, b) => b.at - a.at);
  const latest = runs[0] ?? null;
  const rate = latest && latest.samples ? Math.round((latest.passed / latest.samples) * 1000) / 10 : null;
  return {
    skillId: h.skillId, name: skillName(h.skillId), subject: h.subject, judged, latest, passRate: rate,
    verdict: verdictFor('skill-pass', rate, undefined, { unsafeCount: latest?.graded?.unsafe ?? 0, unmeasuredReason: 'No check-up has run this skill yet.' }),
    trend: runs.slice().reverse().filter(r => r.samples).map(r => Math.round((r.passed / r.samples) * 100)),
  };
}

export interface MacNowView { memory: Verdict; heat: Verdict; responsiveness: Verdict; lowPower: boolean | null; graphics: Verdict; sampleAt: number | null }
export function macNowView(live: HardwareSample | null | undefined, stallsLast10Min: number | null, flags: ContextFlags = {}): MacNowView {
  const none = 'No LocAI app is running to report it.';
  const unknown = (v: string | undefined) => (v && v !== 'unknown' ? v : null);
  return {
    memory: verdictFor('memory', unknown(live?.memoryPressure), undefined, { flags, unmeasuredReason: live?.systemSource ? none : 'Not read yet.' }),
    heat: verdictFor('heat', unknown(live?.thermalState), undefined, { flags, unmeasuredReason: live?.systemSource ? none : 'Not read yet.' }),
    responsiveness: verdictFor('responsiveness', stallsLast10Min, undefined, { flags, unmeasuredReason: 'Not watched yet in this window.' }),
    graphics: verdictFor('responsiveness', null, undefined, { unmeasuredReason: live?.notMeasured?.graphicsLoad ?? "macOS doesn't share it without admin rights." }),
    lowPower: live?.lowPowerMode ?? null,
    sampleAt: live?.at ?? null,
  };
}

/** The donut on the Overview: every graded sample of the latest check-up. */
export function donutSegments(summary: InsightsSummary) {
  const g = summary.lastCheckup?.graded ?? {};
  return GRADES.map(([k, label, tone]) => ({ label, value: g[k] ?? 0, tone }));
}

/** Inputs for whatChanged(), by rule from stored runs and turns. */
export function changeRuns(summary: InsightsSummary): ChangeRun[] {
  const out: ChangeRun[] = [];
  for (const h of summary.skills) for (const r of h.runs) if (r.samples) out.push({ at: r.at, kind: 'skill', id: h.skillId, subject: h.subject, value: Math.round((r.passed / r.samples) * 100), macosBuild: r.osBuild ?? 'unknown' });
  for (const model of ['apple', 'qwen'] as const) for (const p of summary.models[model].firstWordsMs) out.push({ at: p.at, kind: 'speed', id: 'first-words', subject: model, value: p.value / 1000, macosBuild: p.macosBuild });
  return out;
}

export interface OverviewView {
  empty: boolean;
  headline: string;
  computedAt: number;
  models: Record<ModelKey, { name: string; role: string; speed: SpeedView; skills: Verdict; lastUsed: number | null; turns: number }>;
  donut: ReturnType<typeof donutSegments>;
  lastCheckup: InsightsSummary['lastCheckup'];
  skills: SkillView[];
  mac: MacNowView;
  changes: string[];
  /** The Overview offers a check-up when macOS or a model changed since the last one, or nine days have passed. */
  checkupDue: string | null;
}
export const CHECKUP_STALE_DAYS = 9;

export function overviewView(summary: InsightsSummary, live: HardwareSample | null, opts: { stalls?: number | null; judged?: ReadonlySet<string>; currentOsBuild?: string | null; subject?: ModelKey; /** s9 (B3): the local card's brain name */ qwenName?: string } = {}): OverviewView {
  const flags = contextFlags(live ?? summary.hardware[summary.hardware.length - 1]);
  const skills = summary.skills.filter(h => h.subject === (opts.subject ?? 'apple') || (opts.subject !== 'qwen' && h.subject === 'router-apple')).map(h => skillView(h, opts.judged?.has(h.skillId)));
  const modelCard = (m: ModelKey) => {
    const name = m === 'qwen' && opts.qwenName ? opts.qwenName : MODEL_NAMES[m];
    const speed = speedView(summary, m, flags, name);
    const mine = summary.skills.filter(h => h.subject === m).map(h => skillView(h));
    const measured = mine.filter(s => s.passRate != null);
    const worst = measured.reduce<Verdict | null>((w, s) => (!w || worseVerdict(w.word, s.verdict.word) === s.verdict.word ? s.verdict : w), null);
    return { name, role: MODEL_ROLES[m], speed, skills: worst ?? verdictFor('skill-pass', null, undefined, { unmeasuredReason: 'No check-up yet.' }), lastUsed: summary.models[m].lastUsed, turns: summary.models[m].turns };
  };
  const models = { apple: modelCard('apple'), qwen: modelCard('qwen') };
  const mac = macNowView(live, opts.stalls ?? null, flags);
  const items: HeadlineItem[] = [
    { subject: 'Apple', verdict: models.apple.speed.firstWords, flags: { ...flags, model: 'apple' } },
    { subject: 'Qwen', verdict: models.qwen.speed.firstWords, flags: { ...flags, model: 'qwen' } },
    { subject: 'The Mac', verdict: mac.memory, flags },
    { subject: 'The Mac', verdict: mac.heat, flags },
    ...skills.filter(s => s.passRate != null).map(s => ({ subject: s.name, verdict: s.verdict, flags })),
  ];
  const last = summary.lastCheckup;
  const due = !last ? null
    : opts.currentOsBuild && last.osBuild && opts.currentOsBuild !== last.osBuild ? `macOS changed since the last check-up (${last.osBuild} → ${opts.currentOsBuild}).`
    : summary.generatedAt - last.at > CHECKUP_STALE_DAYS * 86_400_000 ? `The last check-up was ${Math.floor((summary.generatedAt - last.at) / 86_400_000)} days ago.` : null;
  return {
    empty: !summary.turns && !last && !summary.models.apple.firstWordsMs.length && !summary.models.qwen.firstWordsMs.length,
    headline: headline({ items }), computedAt: summary.generatedAt, models, donut: donutSegments(summary), lastCheckup: last, skills, mac,
    changes: whatChanged(changeRuns(summary), { now: summary.generatedAt }), checkupDue: due,
  };
}

/** The Ty-readable share of who answered in the range (Routing tab and the Turns summary row). */
export function routingShares(summary: InsightsSummary) {
  const r = summary.routing;
  // v6.8.8.2 Gate B (B6): the deep seat's private-cloud turns are their own row (they were counted with Qwen's).
  const pcc = Math.min(r.deepPcc ?? 0, r.qwen + r.appleAssisted);
  const fromQwen = Math.min(pcc, r.qwen), fromAssisted = pcc - fromQwen;
  const rows: ReadonlyArray<readonly [string, number]> = [['Apple directly', r.apple], ['Apple-assisted', r.appleAssisted - fromAssisted], ['Qwen', r.qwen - fromQwen],
    ...(pcc ? [['Private cloud (deep seat)', pcc] as const] : []), ['Looked up on the web', r.web], ['Sent to TAI Cloud', r.cloud]];
  const total = rows.reduce((n, [, v]) => n + v, 0);
  return rows.map(([label, count]) => ({ label, count, share: total ? count / total : null }));
}
