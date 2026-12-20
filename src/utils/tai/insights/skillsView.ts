// ── insights/skillsView.ts (v6.8.7.2 D5) — what the Skills tab shows per skill, from the launcher's list and summary ──
// Pure apart from the keyword checker, which scores LocAI's own rules in the browser (localChecker.ts). Verdicts come from
// view.ts → verdicts.ts; nothing here decides one.
import { seatedName, seatedLocalModel, localModelOf, nameOf, LEGACY_LOCAL_KEY } from '../localModels';   // v6.8.8.9 s5 (0.3); s6 (0b.6)
import type { EvalSkill, EvalsList, InsightsSummary, SkillHistory, SkillRun } from './client';
import { skillName } from './verdicts';
import { skillView, speedSkillView, SPEED_SKILL, type SkillView } from './view';
import { checkKeywordRouting, type CheckerResult } from './localChecker';

/** v6.8.8.9 s6 (0b.6): `qwen` is the seated local model's column; `qwen:<key>` another local model's, when it has runs. */
/** v6.8.8.9 s9 (Gate K4): `pcc` is the private cloud's column (its check-up results were lines under the run buttons only). */
export type ColumnId = 'apple' | 'qwen' | 'keywords' | 'pcc' | `qwen:${string}`;
export const COLUMN_NAMES: Record<'apple' | 'qwen' | 'keywords' | 'pcc', string> = { apple: 'Apple', get qwen() { return seatedName(); }, keywords: 'Keyword fallback rules', pcc: 'Private cloud' };
/** 0b.6: a local run's model (a run with none is Qwen's). Pure. */
export const localKeyOfRun = (r: SkillRun): string => (typeof r.localModel === 'string' && localModelOf(r.localModel) ? r.localModel : LEGACY_LOCAL_KEY);
const nameOfColumn = (id: ColumnId): string => (id.startsWith('qwen:') ? (localModelOf(id.slice(5)) ? nameOf(localModelOf(id.slice(5))!) : id.slice(5)) : COLUMN_NAMES[id as 'apple' | 'qwen' | 'keywords' | 'pcc']);
export const ROUTING_SKILL = 'routing-accuracy';
export const MIN_RATED_TURNS = 10;

export const engineLabel = (engine: string | undefined) =>
  engine === 'locai-checker' ? "LocAI's own checker" : engine === 'locai-memory-check' ? "LocAI's own checker (Apple's model chose what to keep)" : engine === 'fixture' ? 'A stand-in scorer (not Apple\'s)' : engine ? "Apple's Evaluations" : null;

/** The honesty figure for judged skills: how often Apple's judge agreed with Ty's own rating of the same turn. */
export interface JudgeAgreement { agreed: number; rated: number }
export function agreementLine(a: JudgeAgreement | null | undefined): string {
  if (!a || !(a.rated >= MIN_RATED_TURNS)) return 'Not enough of your ratings yet';
  return `Agrees with your ratings ${Math.round((a.agreed / a.rated) * 10)} times in 10, from ${a.rated} rated turns`;
}
/** The launcher's summary may carry the figure; nothing in it does yet, so today this is null. */
export const judgeAgreementOf = (s: InsightsSummary | null): JudgeAgreement | null => (s as (InsightsSummary & { judgeAgreement?: JudgeAgreement | null }) | null)?.judgeAgreement ?? null;

export function keywordHistory(r: CheckerResult, at: number): SkillHistory {
  const run: SkillRun = { runId: 'locai-checker', at, size: r.size, engine: r.engine, judge: null, samples: r.summary.samples, passed: r.summary.passed, graded: r.summary.graded, osBuild: null,
    failures: r.samples.filter(s => !s.pass).map(s => ({ id: s.id, input: s.input, expected: s.expected, actual: s.actual, grade: s.grade })) };
  return { skillId: ROUTING_SKILL, subject: 'router-keywords', runs: [run] };
}

export interface SkillColumn { id: ColumnId; name: string; view: SkillView }
export interface SkillRow { skillId: string; name: string; judged: boolean; columns: SkillColumn[]; qwenNote: string | null }

const columnOf = (subject: string): ColumnId | null => (subject === 'apple' || subject === 'router-apple' ? 'apple' : subject === 'qwen' ? 'qwen' : subject === 'router-keywords' ? 'keywords' : subject === 'pcc' ? 'pcc' : null);
/** v6.8.8.9 s9 (Gate B1): the brain picked on the Check-up as the older filter values read it: 'both' (or 'all') every
 *  column; 'apple' Apple and the keyword rules; 'qwen' the seated local model; 'pcc'; `local:<key>` that local model; any
 *  other brain (a paid brain, a realtime voice) has no check-up column. */
export type SkillPick = 'apple' | 'qwen' | 'both' | 'all' | 'pcc' | (string & {});
const brainNameOfPick = (pick: string): string => (pick === 'pcc' ? 'The private cloud' : pick.startsWith('local:') ? (localModelOf(pick.slice(6)) ? nameOf(localModelOf(pick.slice(6))!) : pick.slice(6)) : pick === 'qwen' ? seatedName() : pick.startsWith('paid:') ? 'The paid brain' : 'This brain');

/** The skills to show: the launcher's list when it answered, else whatever the stored runs name. */
export function skillRows(summary: InsightsSummary, list: EvalsList | null, model: SkillPick, keywords: CheckerResult | null): SkillRow[] {
  const seat0 = seatedLocalModel().key, all = model === 'both' || model === 'all';
  const pickLocal = model === 'qwen' ? seat0 : model.startsWith('local:') ? model.slice(6) : null;
  const wantCol = (c: ColumnId): boolean => all || (model === 'apple' && (c === 'apple' || c === 'keywords')) || (model === 'pcc' && c === 'pcc')
    || (pickLocal != null && (c === 'qwen' ? pickLocal === seat0 : c === `qwen:${pickLocal}`));
  const skills: EvalSkill[] = list?.skills?.length ? list.skills
    : [...new Set(summary.skills.map(h => h.skillId))].map(id => ({ id, name: skillName(id), judged: false, quickMs: 0, fullMs: 0, subjects: [...new Set(summary.skills.filter(h => h.skillId === id).map(h => h.subject))] }));
  return skills.map(s => {
    const judged = s.judged;
    const base0 = [...new Set(s.subjects.map(columnOf).filter((c): c is ColumnId => !!c))];
    /* v6.8.8.9 s6 (0b.6): the local column is one per local model: the seated one's (`qwen`), and each other with runs. */
    const seat = seatedLocalModel().key, localStored = summary.skills.find(h => h.skillId === s.id && h.subject === 'qwen');
    const otherKeys = base0.includes('qwen') ? [...new Set([...(localStored?.runs ?? []).map(localKeyOfRun), ...(pickLocal && pickLocal !== seat ? [pickLocal] : [])])].filter(k => k !== seat) : [];
    const others = otherKeys.map(k => `qwen:${k}` as ColumnId);
    const wanted: ColumnId[] = [...base0.flatMap(c => (c === 'qwen' ? ['qwen' as ColumnId, ...others] : [c]))].filter(wantCol);
    const columns = wanted.map(id => {
      const local = id === 'qwen' || id.startsWith('qwen:'), key = id === 'qwen' ? seat : id.slice(5);
      const subject = id === 'keywords' ? 'router-keywords' : s.id === ROUTING_SKILL && id === 'apple' ? 'router-apple' : local ? 'qwen' : id;
      const stored = summary.skills.find(h => h.skillId === s.id && h.subject === subject);
      const mine = stored && local ? { ...stored, runs: stored.runs.filter(r => localKeyOfRun(r) === key) } : stored;
      const history: SkillHistory = id === 'keywords' && keywords ? keywordHistory(keywords, summary.generatedAt) : mine ?? { skillId: s.id, subject, runs: [] };
      const base = skillView(history, judged);
      return { id, name: s.id === ROUTING_SKILL && id === 'apple' ? "Apple's decision" : nameOfColumn(id), view: s.id === SPEED_SKILL && (id === 'apple' || id === 'qwen') ? speedSkillView(base, summary, id) : base };
    });
    const qwenNote = !all && model !== 'apple' && !columns.length ? `${brainNameOfPick(model)} isn't part of this skill.` : null;
    return { skillId: s.id, name: skillName(s.id), judged, columns, qwenNote };
  });
}

export const keywordResult = (size: 'quick' | 'full') => checkKeywordRouting(size);
