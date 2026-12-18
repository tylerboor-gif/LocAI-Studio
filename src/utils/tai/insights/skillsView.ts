// ── insights/skillsView.ts (v6.8.7.2 D5) — what the Skills tab shows per skill, from the launcher's list and summary ──
// Pure apart from the keyword checker, which scores LocAI's own rules in the browser (localChecker.ts). Verdicts come from
// view.ts → verdicts.ts; nothing here decides one.
import { seatedName } from '../localModels';   // v6.8.8.9 s5 (0.3)
import type { EvalSkill, EvalsList, InsightsSummary, SkillHistory, SkillRun } from './client';
import { skillName } from './verdicts';
import { skillView, speedSkillView, SPEED_SKILL, type SkillView } from './view';
import { checkKeywordRouting, type CheckerResult } from './localChecker';

export type ColumnId = 'apple' | 'qwen' | 'keywords';
export const COLUMN_NAMES: Record<ColumnId, string> = { apple: 'Apple', get qwen() { return seatedName(); }, keywords: 'Keyword fallback rules' };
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

const columnOf = (subject: string): ColumnId | null => (subject === 'apple' || subject === 'router-apple' ? 'apple' : subject === 'qwen' ? 'qwen' : subject === 'router-keywords' ? 'keywords' : null);

/** The skills to show: the launcher's list when it answered, else whatever the stored runs name. */
export function skillRows(summary: InsightsSummary, list: EvalsList | null, model: 'apple' | 'qwen' | 'both', keywords: CheckerResult | null): SkillRow[] {
  const skills: EvalSkill[] = list?.skills?.length ? list.skills
    : [...new Set(summary.skills.map(h => h.skillId))].map(id => ({ id, name: skillName(id), judged: false, quickMs: 0, fullMs: 0, subjects: [...new Set(summary.skills.filter(h => h.skillId === id).map(h => h.subject))] }));
  return skills.map(s => {
    const judged = s.judged;
    const wanted = [...new Set(s.subjects.map(columnOf).filter((c): c is ColumnId => !!c))]
      .filter(c => model === 'both' || c === model || (c === 'keywords' && model !== 'qwen'));
    const columns = wanted.map(id => {
      const subject = id === 'keywords' ? 'router-keywords' : s.id === ROUTING_SKILL && id === 'apple' ? 'router-apple' : id;
      const stored = summary.skills.find(h => h.skillId === s.id && h.subject === subject);
      const history: SkillHistory = id === 'keywords' && keywords ? keywordHistory(keywords, summary.generatedAt) : stored ?? { skillId: s.id, subject, runs: [] };
      const base = skillView(history, judged);
      return { id, name: s.id === ROUTING_SKILL && id === 'apple' ? "Apple's decision" : COLUMN_NAMES[id], view: s.id === SPEED_SKILL && (id === 'apple' || id === 'qwen') ? speedSkillView(base, summary, id) : base };
    });
    const qwenNote = model === 'qwen' && !columns.length ? `${seatedName()} isn't part of this skill.` : null;
    return { skillId: s.id, name: skillName(s.id), judged, columns, qwenNote };
  });
}

export const keywordResult = (size: 'quick' | 'full') => checkKeywordRouting(size);
