/**
 * TIA's working mode, in her settings rail: Auto and the six working states.
 * v6.8.8 P1b (item 5): one shared Segmented (fill form) in place of the caret menu (the shared Select) it was. Choosing a
 * state pins it; Auto unpins. With Auto, the state the last reply ran in carries a mark and the help line names it.
 * The layout's cause: the rail's content is 245 px wide (a 272 px rail with 13 px each side). Seven choices on one line
 * get about 22 px of text each there, which not even "Auto" fits, so they are an even grid of four a row (4 + 3). A cell
 * holds about 48 px of text, which the full names ("Conversation", "Review sources") do not fit either: the visible labels
 * are short forms and each choice's full name is its hover text and spoken name. The saved values are unchanged.
 */
import { useState, useSyncExternalStore } from 'react';
import { SettingRow, Segmented } from './ui';
import { WORKING_MODES, loadWorkingMode, saveWorkingMode, lastWorkingStateRan, subscribeWorkingMode, workingModeRevision, type WorkingMode } from '../utils/tai/workingMode';

/** The visible labels, beside the full names in WORKING_MODES (which name the states everywhere else). */
export const WORKING_MODE_SHORT: Readonly<Record<WorkingMode, string>> = {
  auto: 'Auto', conversation: 'Talk', research: 'Sources', planning: 'Plan', inspection: 'Inspect', execution: 'Do', verification: 'Verify',
};
const CHOICES = WORKING_MODES.map(m => ({ id: m.value, label: WORKING_MODE_SHORT[m.value], ...(WORKING_MODE_SHORT[m.value] === m.label ? {} : { title: m.label }) }));
const nameOf = (mode: WorkingMode) => WORKING_MODES.find(m => m.value === mode)!.label;

export function TaiWorkingMode({ local }: { local: boolean }) {
  useSyncExternalStore(subscribeWorkingMode, workingModeRevision, workingModeRevision);
  const [error, setError] = useState('');
  const mode = loadWorkingMode();
  // Only with Auto, on a local session: a pinned state is the state the next reply runs in, and other sessions take no working state.
  const ran = local && mode === 'auto' ? lastWorkingStateRan() : null;
  const help = !local ? 'Saved for local TIA. This session keeps its current settings.'
    : mode !== 'auto' ? `Pinned to ${nameOf(mode)}. Auto lets TIA pick. Permissions stay the same.`
    : ran ? `Auto · last reply ran as ${nameOf(ran)}.`
    : 'Auto follows what TIA is doing.';
  return <div data-tai-working-mode data-working-mode={mode} data-working-ran={ran ?? undefined}>
    <SettingRow label="Working mode" helpFull help={<span data-tai-working-help>{help}</span>}
      control={<Segmented fill columns={4} label="Working mode" tabs={CHOICES} value={mode} disabled={!local} mark={ran ? { id: ran, note: 'last reply ran as this' } : null}
        onChange={value => { try { saveWorkingMode(value); setError(''); } catch { setError('The working mode could not be saved.'); } }} />} />
    {error && <p className="ui-alert" role="alert">{error}</p>}
  </div>;
}
