import { isLocalName } from '../utils/tai/brains/deepBrainNames';
import { seatedName } from '../utils/tai/localModels';
import type {TaiSessionV1} from '../utils/tai/sessionProtocol';
import {geminiLiveRatesLabel} from '../utils/tai/geminiLiveProtocol';
import {brainOfTurn} from '../utils/tai/conversationBrains';
import {TRANSPORT_LABEL} from '../utils/tai/host';
import {DetailPill} from './ui';
import {paidSpend,paidSpendWords,paidSpendOfConversation,usdWords,paidToolWord} from '../utils/tai/brains/paidBrain';
const money=(n:number|null|undefined)=>n==null?'Unknown':`$${n.toFixed(n>0&&n<.01?6:2)}`;
const elapsed=(ms:number)=>`${Math.floor(ms/60000)}:${String(Math.floor(ms%60000/1000)).padStart(2,'0')}`;
/** Read-only projection of this controller session. No second ledger, inferred invoice or usage aggregation. */
export function TaiSessionUsage({session:s}:{session:TaiSessionV1}) {
  const active=!['idle','stopped','error'].includes(s.state)&&s.mode!=='text';
  const local=s.mode==='qwen-local'||s.mode==='qwen-text'||s.mode==='qwen-apple'||s.mode==='apple-intelligence'||s.mode==='macgpt',google=s.mode.startsWith('gemini-live-');
  const last=s.turns.filter(t=>t.role==='assistant').at(-1),r=last?.role==='assistant'?last.generationReceipt:undefined;
  const observations=s.providerUsage??[];
  /* v6.8.8.3 corrective G2: the fields of the brain that answered the last reply (brainOfTurn: route.answeredBy and
     deepBrain). MLX's memory belongs to Qwen only; a private-cloud or Apple reply never shows "MLX peak allocation". */
  const brain=last?brainOfTurn(last):null,qwen=isLocalName(brain)||(!brain&&(s.mode==='qwen-local'||s.mode==='qwen-text'));
  const who=brain==='Private cloud'?'Apple\u2019s private cloud':brain==='Apple on device'?'Apple\u2019s model on this Mac':brain??(s.mode==='qwen-apple'?'TIA':TRANSPORT_LABEL[s.mode]??s.mode);
  return <section className="srail-group tai-session-usage" aria-label="TIA session usage" data-tai-usage-session={s.sessionId}>
    <h3 className="srail-group-head">TIA session usage</h3>
    {!active?<p className="srail-fine">Idle / No current TIA usage. Previous session records remain in local history.</p>:<>
      <p className="srail-fine" data-tai-usage-brain>Last answered by {who}</p>
      {/* v6.8.8.7 s3 (L1.4): a reply the paid brain gave costs money: its model, tokens and cost, and the session's spend. */}
      {local&&(last?.route as {deepBrain?:string}|undefined)?.deepBrain==='paid'
        ?<><strong data-tai-usage-paid>{brain} · on your own key · {money(r?.paid?.costUsd)}</strong><p className="srail-fine">{r?.paid?`${r.paid.inputTokens??'Unknown'} tokens in${r.paid.cachedTokens?` (${r.paid.cachedTokens} read from the cache)`:''}, ${r.paid.outputTokens??'Unknown'} out for the last reply. `:''}{r?.paid?.tools?.used.length?`Its tools: ${r.paid.tools.used.map(t=>`${paidToolWord(t.tool)} ×${t.count}`).join(', ')}, ${r.paid.tools.usd==null?'their cost not reported':money(r.paid.tools.usd)}. `:''}Paid deep brain: {paidSpendWords(paidSpend())}.</p></>
      :local?(brain==='Private cloud'
        ?<><strong>Apple’s private cloud · $0 to LocAI</strong><p className="srail-fine">Apple’s daily limit applies; its quota and status are in Check-up › System & Spend.</p></>
        :qwen?<><strong>{brain && isLocalName(brain) ? brain : seatedName()} on this Mac · zero external inference API charge</strong><p className="srail-fine">Hardware energy/compute costs are not measured or claimed free.</p><dl><dt>Output tokens</dt><dd>{r?.outputTokens??'Unknown'}</dd><dt>First generated token</dt><dd>{r?.firstGeneratedTokenMs==null?'Unknown':`${r.firstGeneratedTokenMs} ms`}</dd><dt>Completion</dt><dd>{r?.completionMs==null?'Unknown':`${r.completionMs} ms`}</dd><dt>MLX peak allocation</dt><dd data-tai-usage-mlx>{r?.mlxPeakMemoryGb==null?'Unknown':`${r.mlxPeakMemoryGb} GB`}</dd></dl></>
        :<><strong>On this Mac · zero external inference API charge</strong><p className="srail-fine">Hardware energy/compute costs are not measured or claimed free.</p></>):
        s.mode==='xai-realtime'?<><strong>{money(s.spend.estimateUsd)} · derived base estimate</strong><p className="srail-fine">{elapsed(s.spend.elapsedMs)} elapsed · {money(s.spend.ratePerMinuteUsd)}/minute. Rate × elapsed time, not an actual invoice.</p><p className="srail-fine">Tools {s.spend.toolsEnabled.length?s.spend.toolsEnabled.join(', '):'off'} · separate tool charges: {money(s.spend.toolChargesUsd)}. Duration limit is not a billing ceiling.</p></>:
        s.mode==='openai-live'?<><strong>{money(s.spend.estimateUsd)} · derived estimate</strong><p className="srail-fine">{elapsed(s.spend.elapsedMs)} elapsed · {money(s.spend.ratePerMinuteUsd)}/minute by the second, 15 seconds at least. Not an actual invoice.</p><p className="srail-fine">Tools {s.spend.toolsEnabled.length?s.spend.toolsEnabled.join(', '):'off'} · of the total, {money(s.spend.toolChargesUsd)} is the tool model’s tokens. Duration limit is not a billing ceiling.</p></>:
        google?<><strong>Session total: Unknown</strong><p className="srail-fine">{s.billing?.tier==='free'?'Dedicated Free profile · entitlement unverified':'Paid profile · invoice unreconciled'}. {geminiLiveRatesLabel(s.billing?.tier==='free'?'free':'paid')}</p><p className="srail-fine">{observations.length} provider-reported usage observations. Snapshots may be cumulative; no sum is presented as a session charge. Duration is a resource limit, not a billing ceiling.</p>
          <DetailPill title="Provider usage and receipt references">{observations.map((u,i)=><div key={i}><p className="srail-fine">Observation {i+1} · {new Date(u.at).toLocaleTimeString()} · {u.responseId??'Session observation'} · per-observation estimate {money(u.estimatedUsd)} (not an invoice)</p><pre>{JSON.stringify(u.raw,null,2)}</pre><p className="srail-fine">{u.provenance}</p></div>)}{!observations.length&&<p className="srail-fine">No provider usage reported yet; missing values are Unknown.</p>}<p className="srail-fine">Canonical economic reference: {s.economicRequestId??'Not recorded yet'}. Actual reconciled invoice: Unknown.</p></DetailPill></>:
        <p className="srail-fine">Local/rehearsal speech · no external inference request. Hardware cost unmeasured.</p>}
      {/* v6.8.8.7 s4 (P9): whoever answered last, a conversation a paid model answered in says what it cost so far. */}
      {(()=>{const c=paidSpendOfConversation(s.sessionId);return c?<p className="srail-fine" data-tai-usage-conversation-paid>This conversation: {usdWords(c.usd)} on your own key for the paid deep brain ({c.turns} call{c.turns===1?'':'s'}{c.unpriced?`, ${c.unpriced} without a price`:''}).</p>:null;})()}
    </>}
  </section>;
}
