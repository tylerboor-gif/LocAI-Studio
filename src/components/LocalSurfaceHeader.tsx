import { Children, type ReactNode } from 'react';
import { usePublishBanner } from './TipsSlot';

/* ── v6.6.6.8 UI-01/02 — PAGE-HEADER LOCAL NAVIGATION SLOT ───────────────────
   The page header row (StudioRail `StudioPageHeader`: `.studio-pagehead-row`)
   owns the page title and — through the one BannerSlot — the page's local
   navigation. v6.6.6.7 rendered this nav as a second sticky slab in the page
   BODY under the title (the owner's red box). Squad and Global Ledger now
   PUBLISH their nav into the header row beside the title; nothing renders in
   the body. Publishing happens in an effect (usePublishBanner), never during
   render, and only while the page is visible (`active`). */
export function PageHeaderNav({ label, surface, children }: { label: string; surface: string; children: ReactNode }) {
  // A page with no local tabs (v6.8.8.3 Gate B: TIA's pages, whose navigation is the sidebar) still publishes the slot,
  // because the header's readout is placed against it; an empty slot is not a tab list.
  const tabs = Children.toArray(children).length > 0;
  return <nav className="page-header-nav" role={tabs ? 'tablist' : undefined} aria-label={label} aria-hidden={tabs ? undefined : true} data-page-header-nav={surface}>{children}</nav>;
}

/** Publishes the page's local nav into the canonical page-header row. Renders nothing in place. */
export function LocalSurfaceHeader({ label, children, surface, active, readout, lead }: { title?: string; label: string; children: ReactNode; surface: string; active: boolean; readout?: ReactNode;
  /** v6.8.7.2 D1: a control that sits left of the tabs (the Decision Lab's lens). */ lead?: ReactNode }) {
  usePublishBanner(`local-nav:${surface}`, <>{lead}<PageHeaderNav label={label} surface={surface}>{children}</PageHeaderNav>{readout}</>, active);
  return null;
}
