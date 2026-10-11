import { profileFor, type ModelLifecycle } from './modelProfile';
import type { CloudProviderId } from '../globalNavigation';

/** Overlay only. Does not become a second registry. One failure never writes retirement. */
const overlay = new Map<string, ModelLifecycle>();
const keyOf = (provider: string, model: string) => `${provider}::${model}`;

export function setLifecycleOverride(provider: string, model: string, lifecycle: ModelLifecycle): void {
  overlay.set(keyOf(provider, model), lifecycle);
}

export function clearLifecycleOverride(provider: string, model: string): void {
  overlay.delete(keyOf(provider, model));
}

export function authoritativeLifecycle(provider: CloudProviderId | string, model: string, region?: string): ModelLifecycle {
  const over = overlay.get(keyOf(provider, model));
  if (over) return over;
  return profileFor(provider as CloudProviderId, model, region)?.lifecycle ?? 'ga';
}

export function newlySelectable(lifecycle: ModelLifecycle): boolean {
  return lifecycle === 'ga' || lifecycle === 'preview' || lifecycle === 'deprecated';
}

export function historicalOnly(lifecycle: ModelLifecycle): boolean {
  return lifecycle === 'retired';
}
