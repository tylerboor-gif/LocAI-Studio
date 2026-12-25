/** Frozen list authorities, 2026-10-01. Account quotas never lower reservations. */
export interface ServicePrice {
  id: string; provider: string; label: string; kind: 'runtime' | 'tool' | 'storage';
  unit: string; usd: number | null; effectiveDate: string; source: string;
  billableSuccess?: 'search-results' | 'nonblank-markdown';
  verifiedAt?: string;
  nativeCurrency?: { currency: string; amount: number }; note?: string; preview?: boolean;
}
/** v6.8.8.5 session 5 (Q20): what an Antigravity receipt is priced on, said on the receipt. Ty (12-04): the model charge stays
 *  as it is. Google's Antigravity agent page (aistudio.google.com/docs/antigravity-agent, read 2026-12-04): "Pricing follows a
 *  pay-as-you-go model based on the underlying Gemini model tokens and the tools the agent uses." No environment charge was
 *  found on it; the page was not read to its end, and whether one follows the preview could not be confirmed. */
export const ANTIGRAVITY_BASIS = "Model tokens priced at the seat's model (Antigravity does not report which model its agent ran). Environment: Google's page (read Dec 4, 2026) bills model tokens and the agent's tools and names no environment charge; none is reported back, and a charge after the preview could not be confirmed.";
const row = (provider: string, id: string, label: string, kind: ServicePrice['kind'], unit: string, usd: number | null, note?: string): ServicePrice => ({
  provider, id, label, kind, unit, usd, note, effectiveDate: id.startsWith('xai.x_') ? '2026-09-21' : '2026-10-01',
  source: provider === 'openai' ? 'https://developers.openai.com/api/docs/pricing' : provider === 'anthropic' ? 'https://platform.claude.com/docs/en/about-claude/pricing' : provider === 'gemini' ? 'https://ai.google.dev/gemini-api/docs/pricing' : provider === 'xai' ? 'https://docs.x.ai/docs/models' : provider === 'alibaba' ? 'https://www.alibabacloud.com/help/en/model-studio/web-search' : 'Frozen build plan; fee unresolved',
});
export const SERVICE_PRICES: readonly ServicePrice[] = [
  ...([1,4,16,64] as const).map((gb,i) => row('openai',`openai.container.${gb}`,`${gb} GB hosted container`,'runtime','20-minute session',[.03,.12,.48,1.92][i],'Eligible minute billing has a 5-minute minimum; reserve full sessions unless eligibility is known.')),
  row('openai','openai.web_search','Web Search','tool','call',.01,'Search content also consumes model tokens.'),
  row('openai','openai.file_search','File Search','tool','call',.0025),
  row('openai','openai.file_storage','File Search storage','storage','GB-day',.10,'First 1 GB may be free; remaining quota is not assumed.'),
  row('anthropic','anthropic.code','Code Execution','runtime','container-hour',.05,'5-minute minimum; 1,550 organization hours/month may be free. Qualifying current Search/Fetch pairing has no extra execution fee.'),
  row('anthropic','anthropic.managed','Managed Agent','runtime','running-hour',.08,'Running time only; replaces separate code-container billing.'),
  row('anthropic','anthropic.web_search','Web Search','tool','search',.01),
  row('anthropic','anthropic.web_fetch','Web Fetch','tool','call',0,'Retrieved content is billed input; max_content_tokens must bound it.'),
  {...row('gemini','gemini.antigravity','Antigravity compute','runtime','environment-hour',0,ANTIGRAVITY_BASIS),preview:true},
  row('gemini','gemini.google_search','Google Search','tool','query',.014,'5,000 shared monthly requests may be free; reserve paid list rate.'),
  row('gemini','gemini.google_maps','Google Maps','tool','query',.014,'5,000 shared monthly requests may be free; reserve paid list rate.'),
  row('gemini','gemini.file_index','File Search indexing','tool','million tokens',.15,'Storage/query embeddings currently free; retrieved tokens are billed input.'),
  row('gemini','gemini.url_context','URL Context','tool','call',0,'Retrieved content is billed input.'),
  row('gemini','gemini.computer','Computer Use','tool','call',0,'Regular model tokens; consequential actions remain approval-gated.'),
  row('gemini','gemini.code','Code Execution','tool','call',0,'Regular model tokens; no separately listed tool fee.'),
  row('xai','xai.web_search','Web Search','tool','successful call',.005),
  row('xai','xai.code','Code Execution / Interpreter','tool','successful call',.005),
  row('xai','xai.attachment_search','Attachment Search','tool','successful call',.01),
  row('xai','xai.file_search','Collections Search','tool','successful call',.0025),
  row('xai','xai.mcp','Remote MCP','tool','call',0,'Token-only provider fee; external service fees remain outside this rate.'),
  row('xai','xai.x_posts','X posts fetched','tool','post',.005),
  row('xai','xai.x_users','X profiles fetched','tool','profile',.01),
  row('alibaba','alibaba.web_search.agent','Built-in Web Search · Tokyo/Global agent policy','tool','call',.000573411,'Only the validated existing built-in wire; retrieved content consumes model tokens.'),
  {...row('alibaba','alibaba.web_search.mcp','Web Search MCP','tool','1,000 calls',null,'CNY 29/1,000 after 2,000 free calls; not the built-in search service.'),nativeCurrency:{currency:'CNY',amount:29}},
  ...([
    ['kimi.search','Search Basic',.002,'search-results'],
    ['kimi.search_pro','Search Pro',.003,'search-results'],
    ['kimi.fetch','URL Fetch',.002,'nonblank-markdown'],
  ] as const).map(([id,label,usd,billableSuccess]) => ({ ...row('kimi',id,label,'tool','call',usd), effectiveDate:'2026-10-09', verifiedAt:'2026-10-09', source:'https://platform.kimi.ai/docs/pricing/websearch.md', billableSuccess, note:'HTTP 200 with data only. Effective snapshot date; provider does not publish a start date. Failed/empty calls free; lost outcomes stay unresolved.' })),
  row('zai','zai.web_search','Web Search','tool','call',null,'Tool fee unresolved; exact-model/transport qualification still required.'),
  /* v6.8.3 Gate B — Grok Voice speech-to-speech. Owner-supplied model/rate screen + official docs, 2026-10-10.
     Billed per session minute (server VAD bills elapsed session time, silence included); enabled tools are billed
     separately at their own rows. Re-verify at the paid owner gate; this is not a promise prices cannot change. */
  { ...row('xai','xai.voice.speech_to_speech','Grok Voice speech-to-speech','runtime','session minute',.08,'Session elapsed time with server VAD; tool calls billed separately; 120-minute max session; not an account entitlement proof.'), effectiveDate:'2026-10-10', source:'https://docs.x.ai/developers/models/speech-to-speech (owner-supplied rate screen 2026-10-10)' },
  /* v6.8.8.13 s5 (Gate B2): GPT Live 1.2, billed per second of session time at a rate per minute, 15 seconds at least; its
     tool model's tokens are billed on their own. Rates as Ty gave them from OpenAI's model page, read 2026-12-24. */
  ...([
    ['openai.live.audio','GPT Live 1.2 · active audio',.05,'Session time from the moment it is made, silence included; 15 seconds at least.'],
    ['openai.live.video','GPT Live 1.2 · active audio and video',.07,'Only while live video is shared. LocAI shares none: a look is one photo in a tool result.'],
    ['openai.live.standby','GPT Live 1.2 · standby',.02,'While OpenAI has paused the session.'],
  ] as const).map(([id,label,usd,note]) => ({ ...row('openai',id,label,'runtime','session minute',usd,note), effectiveDate:'2026-12-18', verifiedAt:'2026-12-24', source:'https://developers.openai.com/api/docs/models/gpt-live-1.2 (owner-supplied, read 2026-12-24)' })),
];
export function servicePrice(id: string): ServicePrice | undefined { return SERVICE_PRICES.find(r => r.id === id); }
export function serviceCost(id: string, quantity: number): number | null {
  const p=servicePrice(id); return p?.usd != null && Number.isFinite(quantity) && quantity >= 0 ? p.usd*quantity : null;
}
export function containerCost(gb: 1|4|16|64, minutes: number, minuteEligible=false): number | null {
  const p=servicePrice(`openai.container.${gb}`); if(p?.usd==null || !Number.isFinite(minutes) || minutes<0)return null;
  return p.usd*(minuteEligible ? Math.max(5,Math.ceil(minutes))/20 : Math.max(1,Math.ceil(minutes/20)));
}
export interface BillableService { authorityId: string; quantity: number; usd: number | null; effectiveDate: string; environmentId?: string; reused?: boolean; runningMs?: number; containerGb?: number; idleMs?: number; toolId?: string; successfulCalls?: number; items?: Record<string,number>; kind?: string; provider?: string; invocationCount?: number; outcome?: 'success'|'empty'|'failed'|'unknown'; source?: string; toolCallId?: string }
export interface BillingBreakdown {
  executionReservation?: import('./executionReservation').ExecutionReservation;
  unknownApprovals?: { general: boolean; execution: boolean };
  aggregateBounded?: boolean; knownReserveUsd?: number; reconciliationStatus?: 'provider-actual'|'derived'|'partial'; model?: string; longContextTier?: string;
  knownSubtotalUsd?: number; providerActualPending?: boolean;
  expectedUsd?: number; reservedUsd?: number; releasedReservationUsd?: number;
  derivedUsd?: number; providerReportedUsd?: number; settledUsd?: number; reconciliationDeltaUsd?: number;
  pricingConfidence?: 'actual'|'derived'|'estimated'|'unknown'|'local-zero';
  modelUsd?: number; runtimeUsd?: number; toolUsd?: number; regionalMultiplier?: number;
  services?: BillableService[];
}
/** Preserve native item dimensions even when provider total wins settlement. */
export function xaiToolUsage(usage: Record<string, unknown>, requireDetails=false): { units: Record<string,number>; usd: number | null } {
  if(requireDetails && (!usage.server_side_tool_usage_details || typeof usage.server_side_tool_usage_details!=='object'))return {units:{},usd:null};
  const d=(usage.server_side_tool_usage_details ?? {}) as Record<string,unknown>;
  const keys: Record<string,string>={web_search_calls:'xai.web_search',code_execution_calls:'xai.code',code_interpreter_calls:'xai.code',attachment_search_calls:'xai.attachment_search',file_search_calls:'xai.file_search',collections_search_calls:'xai.file_search',x_posts_fetched:'xai.x_posts',x_users_fetched:'xai.x_users'};
  const units:Record<string,number>={}; let usd=0;
  for(const [key,id] of Object.entries(keys)) { const n=d[key]; if(typeof n==='number' && n>=0){units[key]=n;usd+=serviceCost(id,n)!;} }
  for (const key of ['view_image_calls','view_x_video_calls']) if(typeof d[key]==='number')units[key]=d[key] as number;
  if(typeof d.x_search_calls==='number')units.x_search_calls=d.x_search_calls;
  if (typeof d.code_execution_calls === 'number' && typeof d.code_interpreter_calls === 'number') usd -= serviceCost('xai.code', Number(d.code_interpreter_calls))!; // Alternate spelling of the same native dimension.
  if (typeof d.file_search_calls === 'number' && typeof d.collections_search_calls === 'number') usd -= serviceCost('xai.file_search', Number(d.collections_search_calls))!;
  const unbounded=Number(d.x_search_calls)>0 && (typeof d.x_posts_fetched!=='number'||typeof d.x_users_fetched!=='number');
  return {units,usd:unbounded?null:usd};
}
