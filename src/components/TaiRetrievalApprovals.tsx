/** Uses the existing provider-neutral approval broker. Narrow read-only tools have no app action executor. */
import { useState, useSyncExternalStore } from 'react';
import { getPendingApprovals, subscribeApprovals, settleApproval, type ApprovalRequest } from '../utils/toolApproval';
import { WEATHER_TOOL_ID, WEATHER_DISCLOSURE } from '../utils/tai/freeWeather';
import { SPOTLIGHT_TOOL_ID } from '../utils/tai/senses/spotlight';
function Approval({ request: r }: { request: ApprovalRequest }) {
  const [args, setArgs] = useState(r.args);
  const weather = r.name === WEATHER_TOOL_ID, spotlight = r.name === SPOTLIGHT_TOOL_ID;
  return <article className="toolcard" data-tai-tool-approval={r.name}>
    <strong>{r.name}</strong><p className="tai-fine">{r.providerLabel}</p>
    {weather ? <><p>{WEATHER_DISCLOSURE}</p>{(['latitude','longitude'] as const).map(k => <label key={k}>{k}<input aria-label={k} type="number" min={k === 'latitude' ? -90 : -180} max={k === 'latitude' ? 90 : 180} step="any" value={String(args[k])} onChange={e => setArgs(a => ({ ...a, [k]: e.target.value === '' ? '' : Number(e.target.value) }))}/></label>)}
      <label><input type="checkbox" checked={args.nonCommercial === true} onChange={e => setArgs(a => ({ ...a, nonCommercial: e.target.checked }))}/>This request is eligible non-commercial use; send only these coordinates to Open-Meteo.</label></>
      : spotlight ? <>
        <p>Search file <strong>names and details</strong> on this Mac, only in the folders you chose. File contents are never read, and nothing leaves this Mac.</p>
        <label>Name to look for<input aria-label="Name to look for" type="text" maxLength={100} value={String(args.query ?? '')} onChange={e => setArgs(a => ({ ...a, query: e.target.value }))}/></label>
        <p className="tai-fine">Folders (from your Spotlight setting, not editable here): {(Array.isArray(args.folders) ? args.folders as string[] : []).join(' · ') || 'None'}</p></>
      : <details open><summary>Exact read-only scope / parameters</summary><pre>{JSON.stringify(args,null,2)}</pre></details>}
    <div className="toolcard-actions"><button className="toolcard-btn" onClick={() => settleApproval(r.id,{approved:false,args})}>Decline</button>
      <button className="toolcard-btn primary" disabled={(weather && (typeof args.latitude !== 'number' || typeof args.longitude !== 'number' || args.nonCommercial !== true)) || (spotlight && String(args.query ?? '').trim().length < 2)} onClick={() => settleApproval(r.id,{approved:true,args})}>Approve this read</button></div>
  </article>;
}
export function TaiRetrievalApprovals() {
  const pending = useSyncExternalStore(subscribeApprovals,getPendingApprovals);
  return <div aria-label="TAI read-only retrieval approvals">{pending.filter(r => r.provider === 'tai-local').map(r => <Approval key={r.id} request={r}/>)}</div>;
}
