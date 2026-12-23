// v6.8.7.2 D1 — what every tab of the TAI's models lens receives. Tabs read; only the owner's clicks start anything.
import type { InsightsRange, InsightsSummary } from '../../utils/tai/insights/client';
import type { LegacyTab, TaiTab } from '../../utils/tai/insights/labNav';
import type { TaiTurnRecord } from '../../utils/tai/telemetry/types';
import type { BrainEntry } from '../../utils/tai/brains/brainList';
import type { CheckRun } from './useCheckRun';

export type ModelChoice = 'apple' | 'qwen' | 'both';
export interface InsightsTabProps {
  /** The launcher's raw summary for the range, or null while loading / when LocAI isn't answering. */
  summary: InsightsSummary | null;
  /** Why there is no summary, in plain words (LocAI not running, …). */
  error: string | null;
  /** Read the summary again (after a check-up finishes, a rating, a pin). */
  reload: () => void;
  model: ModelChoice;
  range: InsightsRange;
  /** True only while this tab is the one on screen and the Decision Lab is the active page. */
  visible: boolean;
  /** Open another tab, optionally with context (e.g. a failure's prompt for the Workbench, a model for Health). */
  open: (tab: TaiTab | LegacyTab, context?: { model?: ModelChoice; prompt?: string; expected?: string }) => void;
  /** Context handed over by `open` (consumed by the receiving tab). */
  context?: { model?: ModelChoice; prompt?: string; expected?: string };
  /** v6.8.8.9 s9 (Gate B1): the one list of brains for the period (brains/brainList.ts), the brain picked ('all' or its id),
   *  and how to pick one. Absent (an older caller): every brain, none picked. */
  brains?: readonly BrainEntry[];
  brain?: string;
  pickBrain?: (id: string) => void;
  /** v6.8.8.9 s9 (Gate K4): the Check-up's run (its results land in each tab, one row or card per brain). */
  checkRun?: CheckRun;
  /** v6.8.8.11 s5 (Gate C4): the turn records the page read, for every brain's numbers side by side. */
  records?: ReadonlyArray<Pick<TaiTurnRecord, 'at'> & Partial<TaiTurnRecord>>;
}
