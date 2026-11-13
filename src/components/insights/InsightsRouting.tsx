// v6.8.7.2 D6 — the Routing tab: TAI's router, read in plain words (RoutingLab), with the range's turn counts.
import { RoutingLab } from '../RoutingLab';
import type { InsightsTabProps } from './types';

export function InsightsRouting({ summary, error }: InsightsTabProps) {
  return <div data-ins-routing>{error && <p role="status" className="ins-gap">{error}</p>}<RoutingLab summary={summary} /></div>;
}
