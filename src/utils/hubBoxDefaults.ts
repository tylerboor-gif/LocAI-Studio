// v6.8.7.5 Gate 6a — what a job started from the "What do you want?" box will use, stated in one line under the crew line.
//
// The box used to take these silently: where the files live (Standalone unless a Project is chosen), how many tasks run at
// once, and the spending posture with its target. The line names them; "change" opens the existing job settings as a sheet.
import type { JobSettings } from './hub';
import { DEFAULT_HUB_TARGET_USD, newDefaultPosture } from './spendPosture';
import { formatUsd } from './hubCost';

/** The settings a job from the box starts with, unless changed. */
export function boxDefaultSettings(): Partial<JobSettings> {
  return { maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: DEFAULT_HUB_TARGET_USD, spendPosture: newDefaultPosture(DEFAULT_HUB_TARGET_USD) };
}

/** "Standalone · 1 task at a time · Advisory spending, target $2.00". */
export function boxDefaultsLine(s: Partial<JobSettings>, projectName?: string | null): string {
  const where = projectName ? `Project ${projectName}` : 'Standalone';
  const n = s.maxParallel ?? 1;
  const posture = s.spendPosture;
  const target = posture?.targetUsd ?? s.jobCeilingUsd ?? 0;
  const spend = posture?.mode === 'hard' ? `Hard stop at ${formatUsd(target)}`
    : posture?.mode === 'advisory' ? `Advisory spending, target ${formatUsd(target)}`
      : target > 0 ? `spend ceiling ${formatUsd(target)}` : 'no spend ceiling';
  return `${where} · ${n} task${n === 1 ? '' : 's'} at a time · ${spend}`;
}
