import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button, ButtonRow, Disclosure, SettingRow } from './ui';
import { NATIVE_DUMMY_PLAN, nativeExecutionPresence, subscribeNativeExecution, runNativeRehearsal, stopNativeExecution, recoverNativeExecution } from '../utils/tai/hands/nativeExecution';
import { pauseHandsForOwnerAction } from '../utils/tai/hands/pilot';

export function NativeHandsRehearsal({ target }: { target: string }) {
  const task = useSyncExternalStore(subscribeNativeExecution, nativeExecutionPresence, nativeExecutionPresence);
  const [error, setError] = useState('');
  useEffect(() => { recoverNativeExecution(); const hide=()=>{if(document.hidden)stopNativeExecution();};document.addEventListener('visibilitychange',hide);return () => { document.removeEventListener('visibilitychange',hide);if (nativeExecutionPresence()?.state === 'running') stopNativeExecution(); }; }, []);
  const running = task?.state === 'running';
  const resume = task && task.target === target && (task.state === 'paused' || task.state === 'uncertain');
  async function run() {
    setError(''); pauseHandsForOwnerAction();
    try { await runNativeRehearsal(target, `${location.origin}/hands-native-simulation.html`, resume ? task.id : undefined); }
    catch (e) { setError((e as Error).message); }
  }
  return <Disclosure title="Supervised native rehearsal">
    <SettingRow label="Local Chrome fixture" help="Open the dummy page in Chrome, refresh windows above and choose that window. These steps cannot run on other websites." control={<Button size="sm" onClick={() => window.open('/hands-native-simulation.html', 'locai-native-rehearsal', 'width=680,height=760')}>Open dummy page</Button>} />
    <p className="ui-note">Approval covers these exact five dummy steps. Keep your mouse and keyboard still while TAI runs; your input or Stop ends the lease. No credentials, account, reservation or charge.</p>
    <ol>{NATIVE_DUMMY_PLAN.map((step, i) => <li key={i}>{step.operation} · {step.label}{'value' in step ? ` · ${step.value}` : ''}</li>)}</ol>
    <ButtonRow><Button size="sm" variant="primary" disabled={!target || running} onClick={() => void run()}>{resume ? 'Inspect & resume approved steps' : 'Approve five dummy steps & run'}</Button><Button size="sm" variant="danger" disabled={!running} onClick={stopNativeExecution}>Stop native rehearsal</Button></ButtonRow>
    {task && <p className="ui-note" role="status">{task.state} · Step {task.currentStep}/5 · {task.detail}</p>}
    {error && <p className="ui-alert" role="alert">{error}</p>}
  </Disclosure>;
}
