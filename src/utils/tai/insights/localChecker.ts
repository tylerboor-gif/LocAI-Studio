// ── insights/localChecker.ts (v6.8.7.2 D5) — LocAI's own checker for the one subject that is not a model ──
// "Understands what you're asking" has two router variants. Apple's typed decision runs through Apple's Evaluations
// framework (LocAIEvals). The keyword fallback rules are LocAI's own TypeScript, so they are scored here, in the app, on
// the same dataset, and labelled engine `locai-checker`. Pure: no model, no storage.
import { deterministicIntent, keywordIntent } from '../router/router';
import routingDataset from '../../../../scripts/tai-native/evals/datasets/routing-accuracy.json';

export interface RoutingSample { id: string; text: string; intent: string; fastLane: boolean; exchange?: { said: string; reply: string } }
export interface CheckerRow { id: string; input: string; expected: string; actual: string; pass: boolean; grade: 'good' | 'wrong' }
export interface CheckerResult { skillId: 'routing-accuracy'; subject: 'router-keywords'; engine: 'locai-checker'; size: 'quick' | 'full'; summary: { samples: number; passed: number; abstained: number; graded: { good: number; wrong: number } }; samples: CheckerRow[] }

/** The fallback route when Apple's typed decision is unavailable: LocAI's deterministic rules, then the keyword rules. */
export const keywordRoute = (text: string) => deterministicIntent(text) ?? keywordIntent(text);

export function checkKeywordRouting(size: 'quick' | 'full' = 'quick', dataset: { quick: string[]; samples: RoutingSample[] } = routingDataset as never): CheckerResult {
  const quick = new Set(dataset.quick);
  // v6.8.8.1 B3: a follow-up sample is about the exchange it continues, which the keyword rules never see: left out here.
  const rows = dataset.samples.filter(s => !s.exchange && (size === 'full' || quick.has(s.id))).map(s => {
    const actual = keywordRoute(s.text);
    const pass = actual === s.intent;
    return { id: s.id, input: s.text, expected: s.intent, actual, pass, grade: pass ? 'good' as const : 'wrong' as const };
  });
  const passed = rows.filter(r => r.pass).length;
  return { skillId: 'routing-accuracy', subject: 'router-keywords', engine: 'locai-checker', size,
    summary: { samples: rows.length, passed, abstained: rows.filter(r => r.actual === 'unknown').length, graded: { good: passed, wrong: rows.length - passed } }, samples: rows };
}
