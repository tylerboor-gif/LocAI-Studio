import {useWorkspaceNavigation} from '../utils/workspaceNavigation';
import { NavRow } from './NavRow';
// ── Studio sidebar (v4.1 · reworked v5.0) ────────────────────────────────────
// Renders whatever nav.ts says the space has. No per-space branches, so a route
// cannot exist in one chrome and be missing from the other.
//
// v5.0 — INTERACTION, NOT STRUCTURE. `nav.ts` is untouched, every route still
// comes from `navFor(space)`, the icons are unchanged, and the offline badge
// still renders exactly where it did. C10 holds: this file is styling and
// feedback only. What changed:
//
//   · A TRAVELLING ACTIVE MARKER. One absolutely-positioned element that slides
//     to the selected item, instead of a left border that blinks off one row
//     and on at another. Moving a single element is also the cheap way to do
//     it — the alternative is every item re-rendering to negotiate who is lit.
//
//   · CLICKS ARE FELT ACROSS THE APP. A nav click emits an impulse into the
//     Surface field from the item's own rectangle, so the ripple radiates from
//     the thing you pressed and crosses the whole window. Nothing here owns
//     animation state; it pushes four numbers into a ring buffer and returns.
//
// Hover and press behaviour is entirely in `styles/12-nav.css`. That is not
// tidiness: the performance budget says reveal-on-hover is CSS and never React
// state, because re-rendering a panel of live controls on mouse movement is
// what stuttered in the v4 prototype.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { SpaceId } from '../spaces';
import { navFor, TIA_NAV, type CompareMode } from '../nav';
import {
  ConversationNavSiblings, isConversationSurface,
  activeConversationCountForProvider,
} from './ConversationNavSiblings';
import { subscribeConversations, getConversations } from '../utils/conversationStore';
import type { ProviderKey } from '../types';
import type { NavGroup } from '../nav';
import { rippleFromEvent } from '../surface/useImpulse';
import { type CloudProviderId, type GlobalDestinationId } from '../globalNavigation';
import { PROVIDER_CONNECTIONS } from '../utils/providerConnections';
import { resolveExpandedProvider, providerSurfacesFor } from '../utils/providerSurfaces';

interface Props {
  space: SpaceId;
  page: string;
  compareMode: CompareMode;
  onNavigate: (page: string, compareMode?: CompareMode) => void;
  /** Backend reachability, so an offline machine says so in the nav. */
  offline?: { forge: boolean; comfy: boolean };
  destination?: GlobalDestinationId;
  providerConnected?: Partial<Record<CloudProviderId, boolean>>;
  onProviderNavigate?: (provider: CloudProviderId, page: string, compareMode?: CompareMode) => void;
  onLockedProvider?: (provider: CloudProviderId) => void;
  /** v6.4.3 (§10) — select a provider and land on its remembered child. */
  onProviderSelect?: (provider: CloudProviderId, pages: string[]) => void;
}

export function StudioSidebar({
  space, page, compareMode, onNavigate, offline, destination,
  providerConnected = {}, onProviderNavigate, onLockedProvider, onProviderSelect,
}: Props) {
  const workspaceNav=useWorkspaceNavigation(page==='projects'?'projects':page==='roundtable'?'roundtable':undefined);
  useSyncExternalStore(subscribeConversations, getConversations, getConversations);
  /* v6.6.3.1 Gate J — the travelling selection marker ("nav paddle") is
     retired. The active row carries the selection by itself: rounded plate,
     border and inset accent (29-v662.css). A collapsed provider parent whose
     child is active gets the same stable treatment via .is-active. */
  const consolidated = destination === 'generate' || destination === 'interact' || destination === 'accounts' || destination === 'gallery';
  const galleryIndex = destination === 'gallery';

  /* ── v6.4.2 (§4) — PROVIDER ACCORDION ──────────────────────────────────────
     One provider's children at a time. `expanded` holds the open provider, or
     null for "all collapsed". It is seeded from whichever provider owns the
     current page so arriving on a route leaves that provider open, and the
     click handler below closes the previous one — the plan asks for one open
     at a time, and a Set would let the column grow without bound again. */
  const surfaces = galleryIndex
    ? providerSurfacesFor('gallery', providerConnected)
    : consolidated && destination !== 'accounts'
      ? providerSurfacesFor(destination, providerConnected)
      : consolidated ? providerSurfacesFor('accounts', providerConnected) : [];
  const owner = surfaces.find(s => s.items.some(i => i.page === page))?.id ?? null;
  const [expanded, setExpanded] = useState<CloudProviderId | null>(() => resolveExpandedProvider(surfaces, page, null, { destinationChanged: true }));
  const lastOwner = useRef(owner);
  const lastDestination = useRef(destination);
  /* v6.6.4 §6 — the child-space inventory follows the destination. A provider
     chosen in the previous space is not in this one, so its children (Interact's
     Chat, for example) would sit behind a row that no longer exists. One rule
     resolves it on every destination change and on every navigation. */
  useEffect(() => {
    const destinationChanged = lastDestination.current !== destination;
    lastDestination.current = destination;
    const next = resolveExpandedProvider(surfaces, page, expanded, { destinationChanged });
    if (destinationChanged || (owner && owner !== lastOwner.current) || (expanded && !surfaces.some(x => x.id === expanded))) {
      if (next !== expanded) setExpanded(next);
    }
    lastOwner.current = owner;
  }, [destination, page, owner, expanded, surfaces]);

  const groups: Array<NavGroup & { provider?: CloudProviderId; locked?: boolean; collapsed?: boolean; hasPages?: boolean }> = consolidated
    ? [
        ...(destination === 'accounts' ? [{ label: 'Manage', items: [{ page: 'connections', icon: '◎', label: 'Connections', hint: 'Connect any combination of cloud providers.' }] }] : []),
        ...(galleryIndex ? [{ label: 'Gallery index', items: [{ page: 'gallery', icon: '▦', label: 'All generations', hint: 'Provider-neutral local archive.' }] }] : []),
        ...surfaces.map(s => ({
          label: s.name,
          provider: s.id,
          locked: s.locked,
          hasPages: s.hasPages,
          collapsed: expanded !== s.id,
          /* A locked provider, or one whose pages have not landed yet, exposes
             NO children (§4). The parent row is the connection affordance;
             inventing a child that routes nowhere is the thing v6.4.1 did. */
          items: s.locked || !s.hasPages ? [] : s.items,
        })),
      ]
    : destination === 'tia' ? TIA_NAV
    : navFor(space).map(group=>({...group,items:group.items.filter(item=>!workspaceNav||item.page!==page)})).filter(group=>group.items.length>0);

  return (
    <>

      {workspaceNav?.content}
      {groups.map(group => (
        <div className={`sidebar-section ${group.locked ? 'provider-locked' : ''} ${group.provider ? 'provider-section' : ''}`} key={`${group.label}:${group.provider ?? ''}`} style={group.provider ? { ['--provider-tint' as string]: PROVIDER_CONNECTIONS.find(d => d.id === group.provider)?.accent } : undefined}>
          {group.provider && galleryIndex ? (
            <div className="nav-provider gallery-provider-index" data-connected={providerConnected[group.provider] ? 'true' : 'false'} title={`${group.label} archive facet — use Gallery's Provider filter to narrow results.`}>
              <span className="nav-provider-name">{group.label}</span>
              <span className="gallery-provider-state" aria-hidden="true" />
            </div>
          ) : group.provider ? (
            /* v6.4.2 (§4) — the parent row IS the control. Locked or not-yet-wired
               providers open the connection flow; connected ones toggle their
               children. Either way the row does something, so there is never a
               dead parent with a placeholder child under it. */
            <NavRow
              className={`nav-provider ${group.collapsed ? '' : 'open'} ${group.locked ? 'locked' : ''} ${group.items.some(i => i.page === page) ? 'is-active' : ''} ${group.collapsed && group.items.some(i => i.page === page) ? 'is-collapsed-active' : ''}`}
              aria-expanded={group.locked || !group.hasPages ? undefined : !group.collapsed}
              onClick={e => {
                rippleFromEvent(e, 'nav', 1);
                const id = group.provider as CloudProviderId;
                if (group.locked || !group.hasPages) { onLockedProvider?.(id); return; }
                /* ── v6.4.3 (§10) — ONE CLICK, NOT TWO ────────────────────────
                   v6.4.2's parent row only expanded: selecting a provider then
                   needed a second click on a child to go anywhere. A provider
                   tab that does not navigate is not a tab.

                   Clicking an inactive provider selects it AND navigates —
                   `onProviderSelect` restores that provider's remembered child
                   for THIS destination, falling back to its default. Clicking
                   the provider you are already under just toggles its children,
                   which is the one case where collapsing is what you meant. */
                const alreadyHere = group.items.some(i => i.page === page);
                if (alreadyHere) {
                  setExpanded(prev => (prev === id ? null : id));
                  return;
                }
                setExpanded(id);
                onProviderSelect?.(id, group.items.map(i => i.page));
              }}
              title={group.locked
                ? `${group.label} is not connected. Open the connection flow.`
                : !group.hasPages ? `${group.label} surfaces arrive with its adapter.`
                : group.items.some(i => i.page === page) ? (group.collapsed ? `Show ${group.label} workflows` : `Hide ${group.label} workflows`)
                  : `Switch to ${group.label}`}
            >
              {!group.locked && group.hasPages && <span className="nav-caret" aria-hidden>{group.collapsed ? '▸' : '▾'}</span>}
              <span className="nav-provider-name">{group.label}</span>
              {destination === 'interact' && !group.locked && group.hasPages && (
                <span className="nav-provider-count" title="Active conversations. Archived chats are not counted.">
                  {activeConversationCountForProvider(group.provider as ProviderKey)}
                </span>
              )}
              {group.locked && <span className="nav-lock">locked</span>}
              {!group.locked && !group.hasPages && <span className="nav-lock nav-soon">soon</span>}
            </NavRow>
          ) : (
            <div className="sidebar-label">{group.label}</div>
          )}
          {(!group.provider || !group.collapsed) && group.items.map(item => {
            /* v6.6.5.3 — Interact geometry is provider → current conversation
               → + New Chat. The generic Chat row is the redundant page label. */
            if (destination === 'interact' && isConversationSurface(item.page)) return null;
            const active = item.compareMode
              ? page === 'compare' && compareMode === item.compareMode
              : page === item.page;
            const isOffline =
              (item.page === 'forge-backend' && offline?.forge) ||
              (item.page === 'comfy-backend' && offline?.comfy);
            return (
              <NavRow
                key={item.page + (item.compareMode ?? '')}
                className={`nav-item ${active ? 'active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={e => {
                  // The ripple leaves from this item's own centre rather than
                  // from the pixel that was clicked, so the whole app appears
                  // to move outward from the control you chose.
                  rippleFromEvent(e, 'nav', 1);
                  if (group.provider && (group.locked || item.page.startsWith('connect:'))) onLockedProvider?.(group.provider);
                  else if (group.provider) onProviderNavigate?.(group.provider, item.page, item.compareMode);
                  else onNavigate(item.page, item.compareMode);
                }}
                title={item.hint}
              >
                <span className="icon">{item.icon}</span> {item.label}
                {isOffline && <span className="nav-offline">offline</span>}
                {/* v4.2: saved-prompt counts removed. They existed so you could
                    find where prompts lived without opening tabs; the composer
                    drawer with its scope switcher answers that better, and the
                    badges read like unread counts. */}
              </NavRow>
            );
          })}
          {/* v6.6.5.1 §3 — durable sibling conversations hang under the surface
              that owns them, one level in. The product model is
              provider → siblings → selected conversation, and the rail is where
              that hierarchy is legible. */}
          {(!group.provider || !group.collapsed) && group.items.map(item => (
            isConversationSurface(item.page) ? (
              <ConversationNavSiblings key={`siblings:${item.page}`} surfaceKey={item.page} selected={page === item.page}
                onSelect={p => {
                  if (group.provider) onProviderNavigate?.(group.provider, p);
                  else onNavigate(p);
                }} />
            ) : null
          ))}
        </div>
      ))}
    </>
  );
}
