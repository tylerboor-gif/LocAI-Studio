// ── BrainRows.tsx (v6.8.8.9 session 9, Gate B1) — every brain shown the way three were, and picked the same way ──
// [Ty, 12-18: "sensibly"] Wherever Qwen, Apple on this Mac and the private cloud were shown (Today, Activity, the Check-up's
// tabs, the use pane), every brain he uses is shown the same way: one row per brain from the one list (brains/brainList.ts),
// each in its own tint, picked with one row of chips. A brain with nothing in the period shows its name with no numbers,
// never an empty chart. Today and Activity mount these too (their own files place them).
import type { ReactNode } from 'react';
import { ChipFilter } from '../ui';
import { brainList, countByBrain, type BrainEntry, type BrainListInputs } from '../../utils/tai/brains/brainList';
import { paidChoice } from '../../utils/tai/brains/paidChoice';

export const ALL_BRAINS = 'all';
/** A brain's hue key for the shared chart and chip blocks: its tint (79-insights.css `tint-*`). */
export const brainHue = (b: Pick<BrainEntry, 'tint'>) => `tint-${b.tint}`;

/** The one list for a period's turn records (those at or after `since`), with what is installed and chosen. Pure but for
 *  the paid choice, read now when not given. */
export function brainsOfRecords(records: ReadonlyArray<Parameters<typeof countByBrain>[0][number] & { at?: number }>, o: Omit<BrainListInputs, 'counts'> & { since?: number } = {}): BrainEntry[] {
  const inPeriod = o.since == null ? records : records.filter(r => typeof r.at !== 'number' || r.at >= o.since!);
  return brainList({ ...o, counts: countByBrain(inPeriod), paidChosen: o.paidChosen === undefined ? paidChoice()?.model ?? null : o.paidChosen });
}
/** Whether a record belongs to a pick ('all', or a brain id). */
export const pickHas = (pick: string, id: string | null) => pick === ALL_BRAINS || pick === id;

/** One row of chips: All, then each brain with its turns (none shown for a brain with nothing in the period). */
export function BrainChips({ brains, value, onChange, label = 'Brain', total }: { brains: readonly BrainEntry[]; value: string; onChange: (id: string) => void; label?: string; /** All's count when the rows are not turns (a conversation two brains answered counts once) */ total?: number }) {
  const chips = [{ id: ALL_BRAINS, label: 'All', count: total ?? brains.reduce((n, b) => n + b.turns, 0) }, ...brains.map(b => ({ id: b.id, label: b.name, ...(b.hasNumbers ? { count: b.turns } : {}), hue: brainHue(b) }))];
  return <div className="ins-brain-chips" data-brain-chips={value}><ChipFilter label={label} chips={chips} value={brains.some(b => b.id === value) ? value : ALL_BRAINS} onChange={onChange} /></div>;
}

/** One row per brain (the picked one alone when one is picked): its name in its tint, then its numbers, or none. `numbers`
 *  draws a brain's numbers; a brain with nothing in the period gets no numbers and no chart. */
export function BrainRows({ brains, pick = ALL_BRAINS, numbers, label = 'Every brain', empty = 'Nothing in this period.' }: { brains: readonly BrainEntry[]; pick?: string; numbers?: (b: BrainEntry) => ReactNode; label?: string; empty?: string }) {
  const shown = brains.filter(b => pickHas(pick, b.id));
  return (
    <ul className="ins-brain-rows" aria-label={label} data-brain-rows={shown.length}>
      {shown.map(b => (
        <li key={b.id} className="ins-brain-row" data-brain-row={b.id} data-brain-kind={b.kind} data-brain-numbers={b.hasNumbers ? 'yes' : 'no'} data-provider={b.tint}>
          <span className="ui-dot" data-hue={brainHue(b)} aria-hidden="true" />
          <span className="ins-brain-row-name">{b.name}</span>
          {b.hasNumbers
            ? <span className="ins-brain-row-numbers">{numbers ? numbers(b) : `${b.turns} turn${b.turns === 1 ? '' : 's'}`}</span>
            : <span className="ins-fine" data-brain-row-empty>{empty}</span>}
        </li>
      ))}
    </ul>
  );
}
