import type { ProviderKey } from '../types';
import type { ExecutionConfig } from './providerExecution';
import { resolveExecutionEnvironment, type TaskExecutionRequirements } from './executionEnvironment';
import { executionAllowance } from './executionAllowance';
import { antigravityCheckLine } from './antigravityAccountCheck';

export interface ExecutionReadiness {
  state:'ready'|'configuration-required'|'credential-required'|'unavailable'|'unknown';
  environmentId?:string; label:string; detail:string; localContractValid:boolean;
}
/** Local facts only. A valid request never proves a remote account has entitlement. */
export function executionReadiness(provider:ProviderKey,model:string,config:ExecutionConfig,requirements:TaskExecutionRequirements={},credentialPresent?:boolean):ExecutionReadiness {
  if(credentialPresent===false)return{state:'credential-required',label:'Credential required',detail:'Connect this provider in Accounts → Connections.',localContractValid:false};
  let allowance;try{allowance=executionAllowance(config.allowance);}catch(e){return{state:'configuration-required',label:'Configuration required',detail:String(e),localContractValid:false};}
  const resolved=resolveExecutionEnvironment(provider,model,'hub',requirements,config.environmentId,allowance.network);
  if(!resolved.environment)return{state:'unavailable',label:'Execution unavailable',detail:resolved.missing.join('; '),localContractValid:false};
  const id=resolved.environment.id;
  if(allowance.network==='allowlist'&&(!allowance.allowedDomains.length||allowance.allowedDomains.some(d=>!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(d))))return{state:'configuration-required',environmentId:id,label:'Approved destinations required',detail:'Choose dependency access or enter explicit domains in advanced controls.',localContractValid:false};
  const largeBuild = id==='openai-shell' && (requirements.node || requirements.packageInstall) ? ' Large npm/Vite compatibility is UNQUALIFIED: scratch/export separation does not exempt dependencies from provider file-count limits. A refusal blocks this route; switching to the contained repository runner needs its own approved source and required-check profile.' : '';
  const detail=id==='openai-shell'&&allowance.network==='allowlist'
    ? `OpenAI organization admins must allow these destinations before this request can use them: ${allowance.allowedDomains.join(', ')}. LocAI cannot introspect the organization allowlist.`
    :id==='anthropic-managed'?'Managed Agent request schema is checked locally. Account entitlement and provider limits are not introspectable here.'
    // v6.8.8.5 session 4 (Gate D): the one live account check (antigravityAccountCheck.ts) replaces "remains unverified".
    :id==='gemini-antigravity'?`Antigravity preview uses provider-managed networking. ${antigravityCheckLine()}`
    :'Local capability contract is valid; live provider account authority remains unverified.';
  return{state:'unknown',environmentId:id,label:'Unknown — live provider authority not introspectable',detail:detail+largeBuild,localContractValid:true};
}
