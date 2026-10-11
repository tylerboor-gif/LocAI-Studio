/** Resource policy, not a second wallet. Unknown provider bounds stay unknown. */
export interface ExecutionAllowance {
  preset: 'lean' | 'balanced' | 'roomy' | 'custom';
  containerGb: 1 | 4 | 16 | 64;
  runtimeMinutes: number;
  maxSearchQueries: number;
  maxToolCalls: number;
  maxToolRounds: number;
  maxAgentTokens: number;
  maxRetrievalTokens: number;
  network: 'none' | 'allowlist';
  allowedDomains: string[];
}
const preset = (name: ExecutionAllowance['preset'], minutes: number, calls: number, tokens: number): ExecutionAllowance => ({
  preset: name, containerGb: 1, runtimeMinutes: minutes, maxSearchQueries: calls,
  maxToolCalls: calls * 2, maxToolRounds: calls, maxAgentTokens: tokens,
  maxRetrievalTokens: tokens / 2, network: 'none', allowedDomains: [],
});
export const EXECUTION_PRESETS = {
  lean: preset('lean', 5, 3, 12000), balanced: preset('balanced', 20, 8, 50000),
  roomy: { ...preset('roomy', 40, 20, 100000), containerGb: 4 as const },
};
export function executionAllowance(value?: Partial<ExecutionAllowance>): ExecutionAllowance {
  const base = EXECUTION_PRESETS[value?.preset === 'lean' || value?.preset === 'roomy' ? value.preset : 'balanced'];
  const next = { ...base, ...value };
  for (const key of ['runtimeMinutes', 'maxSearchQueries', 'maxToolCalls', 'maxToolRounds', 'maxAgentTokens', 'maxRetrievalTokens'] as const) {
    if (!Number.isFinite(next[key]) || next[key] < 1) throw new Error(`Invalid execution allowance: ${key}`);
    next[key] = Math.floor(next[key]);
  }
  if (![1,4,16,64].includes(next.containerGb)) throw new Error('Invalid container class');
  next.allowedDomains = [...new Set(next.allowedDomains.map(d => d.trim().toLowerCase()).filter(Boolean))];
  if (next.network === 'none') next.allowedDomains = [];
  return next;
}
