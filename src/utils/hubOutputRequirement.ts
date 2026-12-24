import {resolveHubRequest,hubModelContract} from './hubModelContract';
import {registryKeyFor} from './providerNames';
import {taskNeedsExecution,hubExecutionContract} from './executionEnvironment';
import {executionAllowance} from './executionAllowance';
import {BudgetExceededError} from './budgetErrors';
import type {HubJob,HubRole,HubTask} from './hub';
export interface OutputRequirement {minimumTokens:number;basis:string;channel:'response'|'execution'}
const DEFAULT_ALLOWANCE_BASIS='Selected model resolved response allowance before wallet shaping';
/** v6.8.8.12 Gate Z.0: the output one step in the middle of a tool loop may use: a tool call, or a short report. */
export const TOOL_STEP_OUTPUT_TOKENS=16_384;
/** ... never below what the plan itself said the task needs. The allowance LocAI fills in by default is not such a need. */
export const toolStepOutputTokens=(task:Pick<HubTask,'outputRequirement'>|undefined):number=>{
 const need=task?.outputRequirement;
 return Math.max(TOOL_STEP_OUTPUT_TOKENS,need&&need.channel==='response'&&need.basis!==DEFAULT_ALLOWANCE_BASIS?need.minimumTokens:0);
};
/** Preserve the approved task envelope; no subject-specific/global token floor.
 * A planner may specify a smaller justified task requirement. Otherwise use
 * the exact selected model's resolved response allowance or approved execution
 * resource allowance, before wallet shaping. Freeze this at plan approval. */
export function taskOutputRequirement(job:HubJob,role:HubRole,task:HubTask):OutputRequirement|undefined {
 if(task.outputRequirement)return task.outputRequirement;
 if(!role.canWrite||!(task.artifactExpectation||task.expectedArtifact?.kind==='file'||taskNeedsExecution(job,task)))return;
 const key=registryKeyFor(role.provider),native=hubModelContract(key,role.model).limits.maxOutput;
 const execution=taskNeedsExecution(job,task);
 // v6.8.8.4 Gate C (C7): the writer's minimum follows the task's class (a code edit is medium; a generation may use the model's whole allowance), not the model's whole allowance.
 const intended=execution?executionAllowance(hubExecutionContract(job,role,task).config?.allowance).maxAgentTokens:resolveHubRequest(key,role.model,role.requestedModelConfig,undefined,{taskClass:job.codeJob?'code-edit':'generation'}).production.maxTokens??native;
 if(intended==null||!Number.isFinite(intended)||intended<1)return;
 return {minimumTokens:Math.min(intended,native??Infinity),channel:execution?'execution':'response',basis:execution?'Approved execution token allowance, capped by the exact model limit':DEFAULT_ALLOWANCE_BASIS};
}
export class OutputAllowanceError extends BudgetExceededError {
 constructor(public requiredTokens:number,public admittedTokens:number,remainingUsd:number,requiredUsd:number,ceilingUsd:number,budgetId:string,basis:string){
  super(remainingUsd,requiredUsd,ceilingUsd,budgetId);this.name='OutputAllowanceError';this.message=`Output allowance blocked before dispatch: task requires ${requiredTokens} tokens (${basis}); wallet shaping admits ${admittedTokens}. Required reservation $${requiredUsd.toFixed(4)}; remaining $${remainingUsd.toFixed(4)}. Choose an eligible cheaper seat, revise/decompose the task or change approved spend authority.`;
 }
}
