import {taskOutputRequirement} from './hubOutputRequirement';
import { executionReservation,executionInputUpperBound } from './executionReservation';
import { taskNeedsExecution,resolveExecutionEnvironment,hubExecutionContract } from './executionEnvironment';
import { canonicalTextRates } from './exactPricing';
import { registryKeyFor } from './providerNames';
import { resolveHubRequest, hubModelContract } from './hubModelContract';
import type { HubJob, HubRole } from './hub';
/** Full-context, uncached input across the existing sender's bounded seven requests. */
export function failoverReservation(job: HubJob, role: HubRole, provider: string, model: string, task?:import('./hub').HubTask): number | null {
  const key = registryKeyFor(provider), context = hubModelContract(key, model).limits.contextWindow;
  const output = resolveHubRequest(key, model, role.requestedModelConfig).production.maxTokens ?? hubModelContract(key,model).limits.maxOutput;
  if(taskNeedsExecution(job,task)&&role.canWrite)return executionFailoverProjection(job,role,provider,model,task).reservationUsd??null;

  if (!context || !output || Object.entries(role.tools ?? {}).some(([id, enabled]) => enabled === true && id !== 'memory')) return null;
  const exact = canonicalTextRates(key, model, context);
  if (!exact) return null;
  const rate = exact.rates, inputRate = Math.max(rate.input, ('cacheWrite' in rate?rate.cacheWrite:0)??0,('cacheWrite1h' in rate?rate.cacheWrite1h:0)??0);
  return 7 * (context * inputRate + output * rate.output) / 1e6;
}

/** Candidate projection; actual dispatch re-shapes supplied files/wire against live wallets. */
export function executionFailoverProjection(job:HubJob,role:HubRole,provider:string,model:string,task?:import('./hub').HubTask,remainingUsd=job.settings.jobCeilingUsd>0?Math.max(0,job.settings.jobCeilingUsd-job.totalUsd):Infinity) {
  const config=hubExecutionContract(job,role,task).config;
  if(!config)return {reservationUsd:failoverReservation(job,role,provider,model)};
  const key=registryKeyFor(provider),requirements=hubExecutionContract(job,role,task).requirements;
  // A per-role explicit selection is portable only on that provider; otherwise resolve anew.
  const choice=provider===role.provider?(role.executionEnvironmentId??'auto'):'auto';
  const resolution=resolveExecutionEnvironment(key,model,'hub',requirements,choice,hubExecutionContract(job,role,task).config?.allowance?.network);
  if(!resolution.environment)return {reservationUsd:null,blocked:`Missing execution capabilities: ${resolution.missing.join(', ')}`,requirements,missingCapabilities:resolution.missing};
  const input=executionInputUpperBound({model,system:role.brief,goal:job.goal,task:task?{title:task.title,detail:task.detail,result:task.result}:undefined,tools:requirements});
  const reserve=executionReservation(key,model,resolution.environment.id,config.allowance,{}, {inputTokenUpperBound:input,remainingUsd,inputBasis:'Candidate task/goal/brief; actual dispatch validates mounted inputs'});
  const approved=!!job.settings.allowUnknownSpend&&!!config.allowUnknownCost;
  const minimum=reserve.diagnostics?.shapedMaxTokens;
  const requirement=task?taskOutputRequirement(job,role,task):undefined;
  return {reservationUsd:reserve.reservedUsd,knownReserveUsd:reserve.knownReserveUsd,aggregateBounded:reserve.reservedUsd!=null,environmentId:resolution.environment.id,requirements,unknownDimensions:reserve.unknown,diagnostics:reserve.diagnostics,unknownApproved:approved,
    blocked:requirement&&minimum!=null&&minimum<requirement.minimumTokens?`Task requires ${requirement.minimumTokens} output tokens; this seat admits ${minimum}`:reserve.knownReserveUsd>remainingUsd+1e-9||minimum===0?'Known minimum execution request exceeds remaining wallet':reserve.reservedUsd==null&&!approved?'Both general and execution Unknown approvals are required':undefined};
}
