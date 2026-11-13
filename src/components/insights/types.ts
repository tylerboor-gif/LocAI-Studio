// v6.8.7.2 D1 — what every tab of the TAI's models lens receives. Tabs read; only the owner's clicks start anything.
import type { InsightsRange, InsightsSummary } from '../../utils/tai/insights/client';
import type { TaiTab } from '../../utils/tai/insights/labNav';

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
  open: (tab: TaiTab, context?: { model?: ModelChoice; prompt?: string; expected?: string }) => void;
  /** Context handed over by `open` (consumed by the receiving tab). */
  context?: { model?: ModelChoice; prompt?: string; expected?: string };
}
