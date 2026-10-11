/** Session-only observations. Provider lifecycle registries are never mutated. */
const scopes = new Map<string, { identity: string; generation: number; models: Map<string, string> }>();
let revision = 0;
const listeners = new Set<() => void>();
const publish = () => { revision++; listeners.forEach(fn => fn()); };
export const subscribeAvailability = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const getAvailabilityRevision = () => revision;
const canonical = (p: string) => p === 'gpt' ? 'openai' : p === 'claude' ? 'anthropic' : p;
/** Identity is kept in memory only, never written to telemetry or storage. */
export function syncConnectionAvailability(provider: string, credential: string, config: Record<string, string> = {}) {
  provider = canonical(provider);
  const identity = JSON.stringify([credential, Object.entries(config).sort(([a], [b]) => a.localeCompare(b))]);
  const old = scopes.get(provider);
  if (old?.identity === identity) return;
  scopes.set(provider, { identity, generation: (old?.generation ?? 0) + 1, models: new Map() });
  publish();
}
export function clearConnectionAvailability(provider: string) {
  const scope = scopes.get(canonical(provider));
  if (scope) { scope.models.clear(); scope.generation++; publish(); }
}
export const connectionGeneration = (provider: string) => scopes.get(canonical(provider))?.generation;
export const modelConnectionIssue = (provider: string, model: string) => scopes.get(canonical(provider))?.models.get(model);
export function observeModelAvailability(provider: string, model: string | undefined, status: number, detail: string, generation: number | undefined) {
  if (!model || ![403, 404].includes(status)) return;
  // A bare route 404, expired credential or transient error says nothing about a model.
  const explicitModelFailure = /model[_ .-]?(?:not[_ .-]?found|not[_ .-]?available|access[_ .-]?denied)|(?:model.{0,100}(?:does not exist|not found|no access|not available|not authorized|not accessible))|(?:no access to|not authorized.{0,40}) model/i.test(detail);
  if (!explicitModelFailure) return;
  const scope = scopes.get(canonical(provider));
  if (!scope || scope.generation !== generation) return;
  const message = 'Unavailable on this connection. Check model access or reconnect to retry; this does not mean globally retired.';
  if (scope.models.get(model) !== message) { scope.models.set(model, message); publish(); }
}
export function observeModelSuccess(provider: string, model: string | undefined, generation: number | undefined) {
  if (!model) return;
  const scope = scopes.get(canonical(provider));
  if (!scope || scope.generation !== generation) return;
  if (!scope.models.has(model)) return;
  scope.models.delete(model);
  publish();
}
