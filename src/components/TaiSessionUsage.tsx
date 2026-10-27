import type {TaiSessionV1} from '../utils/tai/sessionProtocol';
import {geminiLiveRatesLabel} from '../utils/tai/geminiLiveProtocol';
const money=(n:number|null|undefined)=>n==null?'Unknown':`$${n.toFixed(n>0&&n<.01?6:2)}`;
const elapsed=(ms:number)=>`${Math.floor(ms/60000)}:${String(Math.floor(ms%60000/1000)).padStart(2,'0')}`;
/** Read-only projection of this controller session. No second ledger, inferred invoice or usage aggregation. */
export function TaiSessionUsage({session:s}:{session:TaiSessionV1}) {
  const active=!['idle','stopped','error'].includes(s.state)&&s.mode!=='text';
  const local=s.mode==='qwen-local'||s.mode==='qwen-text'||s.mode==='qwen-apple'||s.mode==='apple-intelligence'||s.mode==='macgpt',google=s.mode.startsWith('gemini-live-');
  const last=s.turns.filter(t=>t.role==='assistant').at(-1),r=last?.role==='assistant'?last.generationReceipt:undefined;
  const observations=s.providerUsage??[];
  return <section className="srail-group tai-session-usage" aria-label="TAI session usage" data-tai-usage-session={s.sessionId}>
    <h3 className="srail-group-head">TAI session usage</h3>
    {!active?<p className="srail-fine">Idle / No current TAI usage. Previous session records remain in local history.</p>:<>
      <p className="srail-fine">{s.mode} · {s.billing?.profileId??s.model?.resolved??s.model?.requested??'Local/rehearsal transport'}</p>
      {local?<><strong>Local intelligence · zero external inference API charge</strong><p className="srail-fine">Hardware energy/compute costs are not measured or claimed free.</p><dl><dt>Output tokens</dt><dd>{r?.outputTokens??'Unknown'}</dd><dt>First generated token</dt><dd>{r?.firstGeneratedTokenMs==null?'Unknown':`${r.firstGeneratedTokenMs} ms`}</dd><dt>Completion</dt><dd>{r?.completionMs==null?'Unknown':`${r.completionMs} ms`}</dd><dt>MLX peak allocation</dt><dd>{r?.mlxPeakMemoryGb==null?'Unknown':`${r.mlxPeakMemoryGb} GB`}</dd></dl></>:
        s.mode==='xai-realtime'?<><strong>{money(s.spend.estimateUsd)} · derived base estimate</strong><p className="srail-fine">{elapsed(s.spend.elapsedMs)} elapsed · {money(s.spend.ratePerMinuteUsd)}/minute. Rate × elapsed time, not an actual invoice.</p><p className="srail-fine">Tools {s.spend.toolsEnabled.length?s.spend.toolsEnabled.join(', '):'off'} · separate tool charges: {money(s.spend.toolChargesUsd)}. Duration limit is not a billing ceiling.</p></>:
        google?<><strong>Session total: Unknown</strong><p className="srail-fine">{s.billing?.tier==='free'?'Dedicated Free profile · entitlement unverified':'Paid profile · invoice unreconciled'}. {geminiLiveRatesLabel(s.billing?.tier==='free'?'free':'paid')}</p><p className="srail-fine">{observations.length} provider-reported usage observations. Snapshots may be cumulative; no sum is presented as a session charge. Duration is a resource limit, not a billing ceiling.</p>
          <details><summary>Provider usage &amp; receipt references</summary>{observations.map((u,i)=><div key={i}><p className="srail-fine">Observation {i+1} · {new Date(u.at).toLocaleTimeString()} · {u.responseId??'Session observation'} · per-observation estimate {money(u.estimatedUsd)} (not an invoice)</p><pre>{JSON.stringify(u.raw,null,2)}</pre><p className="srail-fine">{u.provenance}</p></div>)}{!observations.length&&<p className="srail-fine">No provider usage reported yet; missing values are Unknown.</p>}<p className="srail-fine">Canonical economic reference: {s.economicRequestId??'Not recorded yet'}. Actual reconciled invoice: Unknown.</p></details></>:
        <p className="srail-fine">Local/rehearsal speech · no external inference request. Hardware cost unmeasured.</p>}
    </>}
  </section>;
}
