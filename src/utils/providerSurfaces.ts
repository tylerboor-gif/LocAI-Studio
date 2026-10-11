// ── providerSurfaces.ts (v6.4.2 §4) ──────────────────────────────────────────
//
// WHICH PROVIDERS BELONG IN WHICH SPACE, AND WHAT THEY OFFER THERE.
//
// v6.4.1 built the consolidated Generate/Interact/Accounts nav by walking
// CLOUD_PROVIDER_ORDER and asking `navFor(space)` for a matching section. Any
// provider without one still rendered a parent row carrying a single
// "Connect to unlock" placeholder — so Anthropic and Kimi appeared under
// Generate as empty creative branches, and DeepSeek/Z.ai/Alibaba appeared
// everywhere at once. §4 says visibility is capability-driven: a provider is
// listed in a space only when it actually has surfaces there.
//
// The routes themselves still come from `nav.ts`. This module answers a
// different question — membership — and answers it from the routes, so a
// provider cannot be advertised in a space whose pages it does not have.
// Providers with no LocAI space yet (the v6.4.2 arrivals) declare their
// intended membership here until their pages land; `hasPages` stays false so
// the nav can say "connect" rather than offering a route that does not exist.

import { navFor, type NavItem } from '../nav';
import {
  CLOUD_PROVIDER_ORDER, spaceForProvider,
  type CloudProviderId, type GlobalDestinationId,
} from '../globalNavigation';
import { PROVIDER_CONNECTIONS } from './providerConnections';

/** The spaces a provider can appear in. Accounts is universal by §4. */
export type ProviderSpace = 'generate' | 'interact';

/**
 * Declared membership for providers whose pages do not exist yet.
 *
 * This is an INTENT table, not a capability claim: it says where a provider
 * will appear once wired, so the accordion can show a locked parent instead of
 * silently omitting a provider the user has a key for. Once a provider's pages
 * are registered in `nav.ts`, the derived answer below takes over and this
 * entry stops mattering.
 */
const PLANNED_MEMBERSHIP: Partial<Record<CloudProviderId, ProviderSpace[]>> = {
  // v6.4.2 §22 — DeepSeek is text-only. It must never appear under Generate.
  deepseek: ['interact'],
  // §27.2/§27.3 — GLM-Image and CogVideoX-3.
  zai: ['interact', 'generate'],
  // §19/§20 — Qwen Image 3.0 and Wan 3.0.
  alibaba: ['interact', 'generate'],
};

function sectionItems(provider: CloudProviderId, destination: GlobalDestinationId): NavItem[] {
  const space = spaceForProvider(provider);
  if (!space) return [];
  if (destination === 'gallery') return [];
  const groups = navFor(space);
  if (destination === 'accounts') {
    return groups.flatMap(g => g.items).filter(i => i.page === 'account' || i.page.endsWith('-account') || (provider === 'xai' && i.page === 'files'));
  }
  const label = destination === 'generate' ? 'Generate' : 'Interact';
  const section = groups.find(g => g.label === label);
  // `-home` pages are space landing screens, not workflows; they are not
  // children of a provider row.
  return section?.items.filter(i => !i.page.endsWith('-home')) ?? [];
}

export interface ProviderSurface {
  id: CloudProviderId;
  name: string;
  accent: string;
  /** Routes this provider offers in the requested space. May be empty. */
  items: NavItem[];
  /** True when real routes exist today (as opposed to planned membership). */
  hasPages: boolean;
  connected: boolean;
  locked: boolean;
}

/** Does this provider belong in this space at all? */
export function providerBelongsIn(provider: CloudProviderId, destination: GlobalDestinationId): boolean {
  // §4 — "Accounts may show every configurable provider."
  if (destination === 'accounts' || destination === 'gallery') return true;
  if (destination !== 'generate' && destination !== 'interact') return false;
  if (sectionItems(provider, destination).length > 0) return true;
  return (PLANNED_MEMBERSHIP[provider] ?? []).includes(destination);
}

/**
 * The provider rows for a consolidated space, already filtered by §4.
 *
 * A provider appears only where it has (or will have) surfaces, so Generate
 * never lists a text-only provider and Interact never lists an image-only one.
 */
export function providerSurfacesFor(
  destination: GlobalDestinationId,
  connected: Partial<Record<CloudProviderId, boolean>>,
): ProviderSurface[] {
  const out: ProviderSurface[] = [];
  for (const id of CLOUD_PROVIDER_ORDER) {
    if (!providerBelongsIn(id, destination)) continue;
    const descriptor = PROVIDER_CONNECTIONS.find(d => d.id === id);
    if (!descriptor) continue;
    const items = sectionItems(id, destination);
    out.push({
      id,
      name: descriptor.name,
      accent: descriptor.accent,
      items,
      hasPages: items.length > 0,
      connected: !!connected[id],
      locked: !connected[id],
    });
  }
  return out;
}

/**
 * Which provider a page belongs to, for the §5 top-bar accent.
 *
 * Derived from the same route tables the nav uses, so a page cannot tint the
 * chrome for one provider while living in another's section.
 */
export function providerForPage(page: string): CloudProviderId | null {
  for (const id of CLOUD_PROVIDER_ORDER) {
    const space = spaceForProvider(id);
    if (!space) continue;
    if (navFor(space).some(g => g.items.some(i => i.page === page))) return id;
  }
  return null;
}

/**
 * v6.6.4 §6 — which provider row is open for the CURRENT destination.
 *
 * The sidebar's accordion state is per-session, but it must never survive a
 * destination change that invalidates it: the previous space's provider is not
 * in this space's inventory, so its children (e.g. Interact's Chat) would be
 * hidden behind a row that no longer exists. One rule, used on every change:
 * keep a still-valid choice, otherwise open the provider that owns the current
 * page, otherwise the first provider with real pages.
 */
export function resolveExpandedProvider(
  surfaces: ProviderSurface[],
  page: string,
  previous: CloudProviderId | null,
  opts: { destinationChanged?: boolean } = {},
): CloudProviderId | null {
  const owner = surfaces.find(s => s.items.some(i => i.page === page))?.id ?? null;
  if (owner) return owner;
  if (!opts.destinationChanged && previous && surfaces.some(s => s.id === previous && s.hasPages)) return previous;
  if (previous && !opts.destinationChanged && surfaces.some(s => s.id === previous)) return previous;
  return surfaces.find(s => s.hasPages && s.connected)?.id ?? surfaces.find(s => s.hasPages)?.id ?? null;
}
