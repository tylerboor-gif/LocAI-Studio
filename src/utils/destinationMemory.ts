// ── destinationMemory.ts (v6.4.3 §10) ────────────────────────────────────────
//
// GENERATE AND INTERACT REMEMBER THEMSELVES.
//
// RC10: `switchGlobalDestination` resolved its provider from
// `activeCloudProvider`, which is derived from the single global `activeSpace`.
// One value served both destinations, so choosing GPT in Interact moved
// Generate to GPT as well — and coming back to Generate landed on whichever
// provider Interact had last touched, not the one the user left there.
//
// Generate and Interact are different places doing different work. A provider
// choice in one says nothing about the other.
//
// Two facts per destination:
//   · `activeProvider`     — whose tab is selected there
//   · `lastPageByProvider` — the child the user last had open under each
//
// The second is what removes the two-click tax (§10): selecting a provider
// restores where you were rather than dropping you on its first child.
//
// Deliberately NOT stored for Projects/Roundtable/Hub/Accounts: those are single
// destinations with no provider tab strip, so a provider memory would be a
// value nothing reads.

import type { CloudProviderId, GlobalDestinationId } from '../globalNavigation';

/** The destinations that have a provider tab strip. */
export type ScopedDestination = 'generate' | 'interact' | 'accounts';

export function isScopedDestination(d: GlobalDestinationId | string): d is ScopedDestination {
  /* v6.4.4 (§6.3) — Accounts joined the map. It has a provider tab strip like
     the other two, so painting it from a globally shared "current provider" had
     the same fault: opening Accounts after using Generate showed Generate's
     provider. Projects stays out deliberately — it is responder-driven, and
     forcing it into this map would make the Answering picker fight the nav. */
  return d === 'generate' || d === 'interact' || d === 'accounts';
}

export interface DestinationState {
  activeProvider?: CloudProviderId;
  lastPageByProvider: Partial<Record<CloudProviderId, string>>;
}

export type DestinationMemory = Record<ScopedDestination, DestinationState>;
export type DestinationProviderMap = Record<ScopedDestination, CloudProviderId | null>;

export const EMPTY_DESTINATION_MEMORY: DestinationMemory = {
  generate: { lastPageByProvider: {} },
  interact: { lastPageByProvider: {} },
  accounts: { lastPageByProvider: {} },
};

/** Provider identity rendered by each scoped topbar destination.
 *
 * Only the destination currently on screen may use the live page provider;
 * the other two retain their own memory. This is deliberately pure so the
 * topbar cannot mutate navigation state while deciding how to paint itself. */
export function resolveDestinationProviders(
  memory: DestinationMemory,
  activeDestination: GlobalDestinationId,
  liveProvider: CloudProviderId | null,
): DestinationProviderMap {
  return {
    generate: activeDestination === 'generate' && liveProvider ? liveProvider : (memory.generate.activeProvider ?? null),
    interact: activeDestination === 'interact' && liveProvider ? liveProvider : (memory.interact.activeProvider ?? null),
    accounts: activeDestination === 'accounts' && liveProvider ? liveProvider : (memory.accounts.activeProvider ?? null),
  };
}

const KEY = 'locai-destination-memory';

export function readDestinationMemory(): DestinationMemory {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY_DESTINATION_MEMORY;
    const parsed = JSON.parse(raw) as Partial<DestinationMemory>;
    return {
      generate: {
        activeProvider: parsed.generate?.activeProvider,
        lastPageByProvider: parsed.generate?.lastPageByProvider ?? {},
      },
      interact: {
        activeProvider: parsed.interact?.activeProvider,
        lastPageByProvider: parsed.interact?.lastPageByProvider ?? {},
      },
      accounts: {
        activeProvider: parsed.accounts?.activeProvider,
        lastPageByProvider: parsed.accounts?.lastPageByProvider ?? {},
      },
    };
  } catch {
    return EMPTY_DESTINATION_MEMORY;
  }
}

export function writeDestinationMemory(memory: DestinationMemory): void {
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* storage unavailable */ }
}

/**
 * Record a visit. Pure — the caller owns the state.
 *
 * Only the destination being visited changes, which is the whole point: a
 * Generate visit must leave Interact's memory byte-identical.
 */
export function rememberVisit(
  memory: DestinationMemory,
  destination: GlobalDestinationId | string,
  provider: CloudProviderId | null,
  page: string,
): DestinationMemory {
  if (!isScopedDestination(destination) || !provider) return memory;
  const current = memory[destination];
  if (current.activeProvider === provider && current.lastPageByProvider[provider] === page) return memory;
  return {
    ...memory,
    [destination]: {
      activeProvider: provider,
      lastPageByProvider: { ...current.lastPageByProvider, [provider]: page },
    },
  };
}

export interface RestoreTarget {
  provider: CloudProviderId;
  page?: string;
}

/**
 * Where a destination should resume.
 *
 * Prefers the destination's own remembered provider, then its remembered child
 * under that provider. Falls back to the first eligible provider — never to
 * whatever the *other* destination happens to be showing, which is the bug.
 */
export function resolveDestinationTarget(
  memory: DestinationMemory,
  destination: GlobalDestinationId | string,
  eligible: CloudProviderId[],
): RestoreTarget | null {
  if (!isScopedDestination(destination) || eligible.length === 0) return null;
  const state = memory[destination];
  const remembered = state.activeProvider && eligible.includes(state.activeProvider)
    ? state.activeProvider
    : undefined;
  const provider = remembered ?? eligible[0];
  return { provider, page: state.lastPageByProvider[provider] };
}

/**
 * Where selecting a provider within a destination should land (§10).
 *
 * One click selects the provider AND restores its remembered child; the default
 * child is used only when there is nothing remembered. Returning `undefined` for
 * the page means "use the provider's default".
 */
export function resolveProviderTarget(
  memory: DestinationMemory,
  destination: GlobalDestinationId | string,
  provider: CloudProviderId,
  availablePages: string[],
): string | undefined {
  if (!isScopedDestination(destination)) return availablePages[0];
  const remembered = memory[destination].lastPageByProvider[provider];
  // A remembered page that no longer exists (a route removed between releases)
  // must not strand the user on a dead id.
  if (remembered && availablePages.includes(remembered)) return remembered;
  return availablePages[0];
}
