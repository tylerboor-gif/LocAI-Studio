// v6.8.7.2 D6 — the Routing tab: TAI's router, read in plain words (RoutingLab), with the range's turn counts.
// v6.8.8.9 s9 (Gates B1, K4): above it, one row per brain from the one list: who answered how many turns in this period (the
// picked brain alone when one is picked); a brain with nothing in the period is its name alone.
import { useMemo } from 'react';
import { RoutingLab } from '../RoutingLab';
import { Surface, SurfaceHead } from '../ui';
import { brainList } from '../../utils/tai/brains/brainList';
import { BrainRows, ALL_BRAINS } from './BrainRows';
import type { InsightsTabProps } from './types';

export function InsightsRouting({ summary, error, brains: given, brain = ALL_BRAINS }: InsightsTabProps) {
  const brains = useMemo(() => given ?? brainList(), [given]);
  return (
    <div data-ins-routing>
      {error && <p role="status" className="ins-gap">{error}</p>}
      <Surface data-ins-routing-brains>
        <SurfaceHead title="Who answered" help="Turns each brain answered in this period" />
        <BrainRows brains={brains} pick={brain} label="Turns per brain" />
      </Surface>
      <RoutingLab summary={summary} />
    </div>
  );
}
