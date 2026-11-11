import { useState, useSyncExternalStore } from 'react';
import { SettingRow, Select } from './ui';
import { WORKING_MODES, loadWorkingMode, saveWorkingMode, subscribeWorkingMode, workingModeRevision } from '../utils/tai/workingMode';
export function TaiWorkingMode({ local }: { local: boolean }) {
  useSyncExternalStore(subscribeWorkingMode, workingModeRevision, workingModeRevision);
  const [error, setError] = useState('');
  return <div data-tai-working-mode>
    <SettingRow label="Working mode" help={local ? 'Guides the next local reply. Auto follows the task; permissions stay the same.' : 'Saved for local TAI. This session keeps its current settings.'} control={<Select label="Working mode" width="sm" disabled={!local} value={loadWorkingMode()} options={WORKING_MODES} onChange={value => { try { saveWorkingMode(value); setError(''); } catch { setError('The working mode could not be saved.'); } }} />} />
    {error && <p className="ui-alert" role="alert">{error}</p>}
  </div>;
}
