// v6.8.7.5 Gate 6a — which model ids a plan may name: the ones Squad can select on the owner's accounts right now.
// One test, used by the Lead's sheet (the list it is given), the plan check (a name not on it fails) and liveNeeds.
import { modelRoster } from './hubRoster';

const selectable = (e: ReturnType<typeof modelRoster>[number]) => e.status === 'selectable' && e.surfaces.includes('squad');

export function selectableRosterEntry(model: string): ReturnType<typeof modelRoster>[number] | undefined {
  return modelRoster().find(e => e.model === model && selectable(e));
}

/** Exact ids, in roster order, without repeats. */
export function selectableModelIds(): string[] {
  return [...new Set(modelRoster().filter(selectable).map(e => e.model))];
}
