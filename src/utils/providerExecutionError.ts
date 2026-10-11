import type { ProviderKey } from '../types';

export interface ExecutionErrorEvidence {
  provider: ProviderKey; environmentId: string; stage: string; status?: number;
  type?: string; code?: string; message: string; requestId?: string;
  failureClass: 'invalid-config'|'credential-required'|'usage-limit'|'provider-unavailable'|'transport'|'waiting-authority'|'provider-account-config'|'execution-allowance'|'execution-budget'|'runtime-terminated'|'stale-runtime'|'adapter-defect'|'provider-file-limit'|'unknown';
  retryable: boolean; requestStarted?:boolean; providerStatus?:string; recoveryAction?:string; retryAfterMs?:number;
}
/** Only provider error fields are retained: never request bodies, auth or file contents. */
export function safeProviderMessage(value: unknown, secrets: string[] = []): string {
  let text = typeof value === 'string' ? value.slice(0, 1200) : '';
  for (const secret of secrets.filter(Boolean)) text = text.split(secret).join('[redacted]');
  return text.replace(/(?:Bearer\s+|(?:sk|key)-)[\w.-]+/gi, '[redacted]')
    .replace(/(?:api[_-]?key|authorization|x-api-key)\s*[:=]\s*[^\s,;]+/gi, '[redacted]');
}
export class ProviderExecutionError extends Error {
  constructor(public readonly evidence: ExecutionErrorEvidence) {
    super(`${evidence.environmentId} · ${evidence.stage}${evidence.status ? ` · HTTP ${evidence.status}` : ''}: ${evidence.message}${evidence.requestId ? ` (request ${evidence.requestId})` : ''}`);
    this.name = 'ProviderExecutionError';
  }
}
export async function executionResponseError(response: Response, context: {provider:ProviderKey;environmentId:string;stage:string;secrets?:string[]}): Promise<ProviderExecutionError> {
  let parsed: Record<string, unknown> = {};
  try { const value=JSON.parse(await response.text()); parsed=value?.error && typeof value.error==='object' ? value.error : value; } catch { /* Unstructured bodies may contain secrets or echoed inputs: do not export them. */ }
  const status=response.status;
  const fileLimit=context.environmentId==='openai-shell' && /too many files|(?:at most|maximum|limit of)\s+\d+\s+files/i.test(String(parsed.message??''));
  const networkConfig=/network[_ -]?(?:policy|mode)|allowed_domains|data controls|container network/i.test(String(parsed.message??'')+' '+String(parsed.code??''));
  // HTTP authentication, quota and upstream failures are authoritative even
  // when an error message happens to mention a network setting.
  const failureClass=status===401?'credential-required':status===429?'usage-limit':status>=500?'transport':fileLimit?'provider-file-limit':networkConfig?'provider-account-config':status===403?'credential-required':status===404?'provider-unavailable':'invalid-config';
  const clean=(v:unknown)=>safeProviderMessage(v,context.secrets);
  const retryHint=response.headers.get('retry-after');
  const retryAfterMs=retryHint==null?undefined:/^\d+(?:\.\d+)?$/.test(retryHint)?Number(retryHint)*1000:Math.max(0,Date.parse(retryHint)-Date.now());
  return new ProviderExecutionError({provider:context.provider,environmentId:context.environmentId,stage:context.stage,status,
    type:clean(parsed.type)||undefined,code:clean(parsed.code)||undefined,
    message:clean(parsed.message)||`Provider rejected ${context.stage}; no safe structured error message supplied.`,
    requestId:clean(response.headers.get('x-request-id')??response.headers.get('request-id')??response.headers.get('x-goog-request-id')??parsed.request_id)||undefined,
    failureClass,...(fileLimit?{recoveryAction:'Hosted Shell rejected its provider-visible file count. Scratch is not proven exempt. Do not retry this tree or silently switch runtimes. Inspect retained outputs; use a separately approved contained repository runner only after its required profile is qualified.'}:{}),requestStarted:context.stage==='model-dispatch'||context.stage==='execution-poll',retryable:status===429||status>=500,retryAfterMs:Number.isFinite(retryAfterMs)?retryAfterMs:undefined});
}

/** Provider terminal status is evidence, not an authority prompt inferred from prose. */
export function executionTerminalError(result:Record<string,unknown>,context:{provider:ProviderKey;environmentId:string;secrets?:string[]}):ProviderExecutionError|undefined {
 const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'?x as Record<string,unknown>:{};
 const status=String(result.status??'');const stop=String(obj(result.stopReason).type??result.stop_reason??result.stopReason??'');
 const err=obj(result.error);const message=safeProviderMessage(err.message,context.secrets);const code=safeProviderMessage(err.code,context.secrets);
 const fileLimit=context.environmentId==='openai-shell' && /too many files|(?:at most|maximum|limit of)\s+\d+\s+files/i.test(message+' '+code);
 let failureClass:ExecutionErrorEvidence['failureClass']|undefined;
 if(['requires_action','tool_confirmation','requires_confirmation'].includes(status)||['tool_confirmation','requires_confirmation'].includes(stop))failureClass='waiting-authority';
 else if(stop==='budget_reached')failureClass='execution-budget';
 else if(status==='terminated')failureClass='runtime-terminated';
 else if(['running','in_progress','queued','pending','incomplete'].includes(status)||stop==='max_tokens')failureClass='execution-allowance';
 else if(status==='failed')failureClass=fileLimit?'provider-file-limit':/quota|rate.?limit|429/i.test(code+' '+message)?'usage-limit':/network[_ -]?policy|allowed_domains|data controls/i.test(code+' '+message)?'provider-account-config':/network|timeout|5\d\d/i.test(code+' '+message)?'transport':/credential|unauthori/i.test(code+' '+message)?'credential-required':'unknown';
 if(!failureClass)return;
 const action=failureClass==='provider-file-limit'?'Hosted Shell rejected its provider-visible file count. Scratch is not proven exempt. Do not retry this tree or silently switch runtimes. Inspect retained outputs; use a separately approved contained repository runner only after its required profile is qualified.':failureClass==='waiting-authority'?'Owner confirmation of the reported consequential action':failureClass==='execution-budget'?'New reservation within existing approved wallets':failureClass==='execution-allowance'?'Bounded continuation from the checkpoint':failureClass==='runtime-terminated'?'Recreate disposable runtime from the LocAI checkpoint':'Classify provider failure before recovery';
 return new ProviderExecutionError({provider:context.provider,environmentId:context.environmentId,stage:'execution',failureClass,requestStarted:true,providerStatus:stop||status,code:code||undefined,type:safeProviderMessage(err.type,context.secrets)||undefined,requestId:safeProviderMessage(result.request_id,context.secrets)||undefined,message:message||`Execution stopped: ${stop||status}. Checkpoint retained.`,retryable:['execution-allowance','runtime-terminated','transport','usage-limit'].includes(failureClass),recoveryAction:action});
}
