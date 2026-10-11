// v6.6.6.3 read-only disclosure — since v6.6.6.4 a VIEW over hubModelContract,
// so the role-card summary and the planner can never disagree.
import { hubModelContract } from './hubModelContract';
import type { Provider } from './modelCapabilities';

export type CapabilityKnowledge = 'explicit' | 'unknown';

export interface HubModelPolicy {
  provider: string;
  model: string;
  knowledge: CapabilityKnowledge;
  reasoning: string;
  thinking: string;
  temperature: string;
  hostedTools: string;
}

const providerKey = (provider: string): Provider => (provider === 'gpt' ? 'openai' : provider === 'claude' ? 'anthropic' : provider) as Provider;

export function hubModelPolicy(provider: string, model: string): HubModelPolicy {
  const c = hubModelContract(providerKey(provider), model);
  const { temperature: t, effort: e, thinking: th } = c.controls;
  /* Transport facts (e.g. "thinking is an Anthropic control") are true of every
     id on that provider, so they say nothing about THIS model. */
  const modelFact = (state: string, basis: string) => state !== 'unknown' && basis !== 'transport';
  const known = c.profiled || modelFact(t.state, t.basis) || modelFact(e.state, e.basis) || modelFact(th.state, th.basis);
  return {
    provider: c.provider, model,
    knowledge: known ? 'explicit' : 'unknown',
    reasoning: e.state === 'ladder' ? e.levels.join(', ') : e.state === 'none' ? 'not exposed' : 'unknown',
    thinking: th.state === 'unknown' ? 'unknown' : th.state === 'none' ? 'not exposed' : th.state,
    temperature: t.state === 'adjustable' ? 'supported' : t.state === 'fixed' ? `fixed ${t.fixed}` : t.state === 'rejected' ? 'not accepted' : 'unknown',
    hostedTools: c.hostedTools.length ? c.hostedTools.map(x => x.label).join(', ') : 'none registered',
  };
}
