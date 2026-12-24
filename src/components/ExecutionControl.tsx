import {executionReadiness} from '../utils/executionReadiness';
import {CapabilitySwitch} from './ChatConfigPanel';
import { executionReservation } from '../utils/executionReservation';
import { useEffect } from 'react';
import { executionAllowance, EXECUTION_PRESETS } from '../utils/executionAllowance';
import { executionEnvironments,resolveExecutionEnvironment,environmentChoiceLabel } from '../utils/executionEnvironment';
import type { ExecutionConfig } from '../utils/providerExecution';
import type { ProviderKey } from '../types';
import { Select, type SelectOption } from './ui';
/* v6.8.8.12 s2A (0.3): LocAI's own menus, opened on the app shell so the popover around them never clips the list. */
const PRESETS = ['lean','balanced','roomy','custom'].map(p => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }));
const MEMORY = ['1','4','16','64'].map(g => ({ value: g, label: `${g} GB · OpenAI only` }));
const NETWORK: SelectOption<'none'|'allowlist'>[] = [{ value: 'none', label: 'Contained · no outbound network' }, { value: 'allowlist', label: 'Approved destinations only' }];
function Choice<T extends string>({ text, label = text, ...rest }: { text: string; label?: string; value: T; options: ReadonlyArray<SelectOption<T>>; onChange: (v: T) => void }) {
  return <div className="execution-choice"><span>{text}</span><Select label={label} portal {...rest} /></div>;
}
export function ExecutionControl({ value, onChange, provider, model, surface, hideUnknownCost, detail = false }: { value?: ExecutionConfig; onChange: (value?: ExecutionConfig) => void; provider?: ProviderKey; model?: string; surface: 'hub'|'projects'|'roundtable'; /** v6.8.2.1 — Hub shows Unknown authority once, in Spending posture. */ hideUnknownCost?: boolean; /** v6.8.8.12 s1: the page has its own switch, so only what the allowance holds, with no fold. */ detail?: boolean }) {
  const allowance = executionAllowance(value?.allowance);
  const environments = provider && model ? executionEnvironments(provider,model,surface) : [];
  const selected = environments.find(e => e.id === value?.environmentId) ?? (value?.environmentId==='auto'&&provider&&model?resolveExecutionEnvironment(provider,model,surface).environment:undefined);
  const reservation=value&&selected&&provider&&model?executionReservation(provider,model,selected.id,allowance):undefined;
  useEffect(()=>{if(surface==='roundtable'&&value&&provider&&model&&value.environmentId!=='auto'&&!environments.some(e=>e.id===value.environmentId))onChange({...value,environmentId:'auto'});},[surface,provider,model,value,onChange,environments]);
  const Box = detail ? 'div' : 'details';
  return <Box className="execution-control">{!detail && <summary>Execution · {value ? `${allowance.preset} allowance` : 'Off'}</summary>}
    {surface==='projects'?<Choice text="Environment" value={value?.environmentId??''} onChange={id=>onChange(id?{...value,environmentId:id,allowance}:undefined)} options={[{value:'',label:'Off'},...environments.map(e=>({value:e.id,label:environmentChoiceLabel(e)}))]}/>:<>
      {!detail && <CapabilitySwitch glyph="⌘" label={surface==='roundtable'?'Allow Producer execution environment':'Allow provider execution environment'} blurb="Authorized workspace copies only" hint="Provider cost controls still apply" on={!!value} disabled={surface==='roundtable'&&!provider&&!value} onToggle={on=>onChange(on?{...value,environmentId:'auto',allowance}:undefined)}/>}{value&&surface==='hub'&&<div role="status" data-resolved-environment>Environments resolve per worker and task. Approving execution includes bounded dependency retrieval when required; offline verification stays isolated.</div>}
      {value&&surface==='roundtable'&&(environments.length>1?<Choice text="Environment" value={value.environmentId} onChange={id=>onChange({...value,environmentId:id})} options={[{value:'auto',label:'Automatic'},...environments.map(e=>({value:e.id,label:environmentChoiceLabel(e)}))]}/>:<div role="status">{environments[0]?.label??'No eligible Producer environment'}</div>)}
    </>}
    {value && <><Choice text="Allowance" value={allowance.preset as string} options={PRESETS} onChange={p => onChange({ ...value, allowance: p === 'custom' ? { ...allowance, preset: 'custom' } : {...EXECUTION_PRESETS[p as keyof typeof EXECUTION_PRESETS],network:allowance.network,allowedDomains:allowance.allowedDomains} })}/>
      {allowance.preset === 'custom' && <>{(['runtimeMinutes','maxSearchQueries','maxToolCalls','maxToolRounds','maxAgentTokens','maxRetrievalTokens'] as const).map(key=><label key={key}>{key.replace(/([A-Z])/g,' $1')}<input type="number" min="1" value={allowance[key]} onChange={e=>onChange({ ...value, allowance:{ ...allowance,[key]:Math.max(1,Number(e.target.value)||1) } })}/></label>)}<Choice text="Container memory" value={String(allowance.containerGb)} options={MEMORY} onChange={g=>onChange({...value,allowance:{...allowance,containerGb:Number(g) as 1|4|16|64}})}/></>}
      <div className="execution-cost-composition"><div>Expected total: Unknown until provider usage is reported</div><div>Worst-case reserve: {reservation?.reservedUsd!=null ? `$${reservation.reservedUsd.toFixed(4)} per bounded request` : value.allowUnknownCost ? 'Unknown approved · total unresolved' : 'Unknown — owner approval required'}</div>{reservation&&<div>Known component projection: ${reservation.knownReserveUsd.toFixed(4)}{reservation.reservedUsd==null?' · not an all-in ceiling':''}</div>}<div>Model tokens · runtime · hosted tools settle separately. A model estimate is not the total execution bill.</div></div>
      <p>{model ? `Underlying model: ${model}. ` : ''}Workspace files: allowed copies. Default network (task requirements may narrow or add approved dependency retrieval): {selected?.capabilities.outboundNetwork === 'provider-managed' ? `provider-managed; ${value.allowUnknownCost?'Unknown execution approved':'execution approval required'}` : allowance.network === 'allowlist' ? 'approved domains only' : 'off'}. Computer/browser actions require separate approval.</p>
      {selected && !selected.inputLimits.binaryFiles && <p>This environment cannot read binary source files.</p>}
      <Choice text="Network authority" label="Execution network authority" value={allowance.network === 'allowlist' ? 'allowlist' : 'none'} options={NETWORK} onChange={network=>onChange({...value,allowance:{...allowance,network,allowedDomains:network==='none'?[]:allowance.allowedDomains}})}/>
      {allowance.network==='allowlist'&&<><span className="hub-fine">Build tasks that require Node and package installation receive bounded npm dependency retrieval automatically. Offline verification uses a separate isolated environment. Artifact runtime networking stays off.</span><details><summary>Advanced destinations</summary><label>Approved domains<input value={allowance.allowedDomains.join(', ')} placeholder="example.com" onChange={e=>onChange({...value,allowance:{...allowance,allowedDomains:e.target.value.split(',')}})}/></label></details><p className="hub-fine">Hosted Shell additionally requires these destinations on your OpenAI organization allowlist. LocAI cannot verify that provider prerequisite.</p></>}
      {provider&&model&&(()=>{const readiness=executionReadiness(provider,model,value);return <div className="hub-fine" data-execution-readiness={readiness.state}><strong>{readiness.label}</strong><span>{readiness.detail}</span></div>;})()}
      <p>{allowance.runtimeMinutes} runtime minutes · {allowance.maxAgentTokens.toLocaleString()} agent tokens · {allowance.maxToolCalls} tool calls. Provider support differs; best-effort limits do not guarantee a dollar ceiling.</p>
      {!hideUnknownCost && <CapabilitySwitch glyph="!" label="Approve execution with unknown total cost" blurb="Hard ceiling cannot cover unbounded exposure" hint="Known dimensions remain separately recorded" on={!!value.allowUnknownCost} onToggle={on=>onChange({...value,allowUnknownCost:on})}/>}
      <p>Uses this workspace&rsquo;s authorized file copies. LocAI keeps returned deliverables. Accounts, credentials and broader network access require separate permission.</p>
    </>}
  </Box>;
}
