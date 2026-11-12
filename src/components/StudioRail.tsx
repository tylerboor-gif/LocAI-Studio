import {useWorkspaceNavigation} from '../utils/workspaceNavigation';
import { ConversationHeader } from './ConversationHeader';
import { isConversationSurface } from './ConversationNavSiblings';
// ── Studio settings rail (v4.1.1) ────────────────────────────────────────────
// v4.1.0's rail wrapped the OLD rail chain, which on a generate page terminated
// in HistoryPanel. Retiring HistoryPanel from Studio therefore left the entire
// right side of the app empty — the rail did not become a settings rail, it
// stopped existing. This owns its own content instead, so it can never resolve
// to nothing.
//
// Order is deliberate: the page's own controls first, because that is what you
// came for, then spend, then the queue. Spend lives here rather than only in
// the topbar because a per-space figure needs the space's own context around it.

import { SettingsRail } from './SettingsRail';
import { useState } from 'react';
import { IconButton } from './ui';
import { LockedThumb } from './GalleryLock';
import { useGalleryLock } from '../utils/galleryLock';

/** v6.8.7.1 D6: "Recent on this tab" with Show / Hide remembered per tab; a locked Gallery shows a placeholder. */
const recentKey = (tab: string) => `locai.recent-on-tab.hidden.${tab}`;
function readHidden(tab: string) { try { return globalThis.localStorage?.getItem(recentKey(tab)) === '1'; } catch { return false; } }
function RecentOnThisTab({ tab, children }: { tab: string; children: React.ReactNode }) {
  const [hidden, setHidden] = useState(() => readHidden(tab));
  const [forTab, setForTab] = useState(tab);
  if (forTab !== tab) { setForTab(tab); setHidden(readHidden(tab)); }
  const lock = useGalleryLock();
  const toggle = () => { const next = !hidden; setHidden(next); try { globalThis.localStorage?.setItem(recentKey(tab), next ? '1' : '0'); } catch { /* private mode: remembered for this view only */ } };
  return (
    <div className="srail-group srail-history" data-recent-on-tab={hidden ? 'hidden' : 'shown'}>
      <div className="srail-group-head srail-group-head--action">
        <span>Recent on this tab</span>
        <IconButton icon={hidden ? 'eye' : 'eye-off'} label={hidden ? 'Show recent on this tab' : 'Hide recent on this tab'} aria-pressed={!hidden} onClick={toggle} data-recent-toggle />
      </div>
      {hidden ? null : lock.locked ? <div className="srail-history-locked"><LockedThumb /> <span>Gallery locked</span></div> : children}
    </div>
  );
}
import { TipsPill, BannerSlot } from './TipsSlot';

export interface SpendChip {
  label: string;
  value: string;
  /** Local backends are free; saying so is more useful than showing $0.00. */
  free?: boolean;
  title?: string;
}

interface Props {
  pageLabel: string;
  pinned: boolean;
  onTogglePin: (next: boolean) => void;
  /** The page's existing config panel chain. Rendered verbatim — the model
   *  pickers, temperature and backend settings live here and must not be lost
   *  just because the chrome changed. */
  children?: React.ReactNode;
  spend: SpendChip[];
  spendOverride?:React.ReactNode;
  queueCount: number;
  /** Shown when a page has no controls of its own, so the rail explains itself. */
  emptyNote?: string;
  /** Accounts retain the rail slot without unrelated generation controls. */
  quiet?: boolean;
  /** Receives the rail's controls mount node once it exists. Generative
   *  image/video pages mirror their composer controls into it. */
  onControlsSlot?: (el: HTMLDivElement | null) => void;
  /** Collapsed tab note. Sits at the top of the rail: it is an observation
   *  about the page, so it belongs above the page's settings. */
  noteWidget?: React.ReactNode;
  /** Last five generations on this tab. Sits below settings and spend: it is a
   *  recap, not a control. */
  history?: React.ReactNode;
}

export function StudioRail({
  pageLabel, pinned, onTogglePin, children, spend, queueCount, emptyNote, onControlsSlot, noteWidget, history, quiet, spendOverride,
}: Props) {
  const hasPanel = Boolean(children);
  return (
    <SettingsRail title={pageLabel} pinned={pinned} onTogglePin={onTogglePin}>
      {noteWidget && <div className="srail-note">{noteWidget}</div>}

      <div className="srail-panel" hidden={!hasPanel}>{children}</div>

      {/* Generative pages portal their controls in here. Rendered unconditionally
          so the mount node exists before the composer looks for it; it collapses
          to nothing when no page fills it. */}
      {onControlsSlot && <div className="srail-controls-slot" ref={onControlsSlot} />}

      {!hasPanel && emptyNote && <p className="srail-empty">{emptyNote}</p>}

      {!quiet && (spendOverride??<div className="srail-group">
        <div className="srail-group-head">Spend this session</div>
        <div className="srail-chips">
          {spend.map(c => (
            <span key={c.label} className={`srail-chip ${c.free ? 'free' : ''}`} title={c.title}>
              <span className="srail-chip-label">{c.label}</span>
              <span className="srail-chip-value">{c.free ? 'free' : c.value}</span>
            </span>
          ))}
        </div>
        <p className="srail-fine">
          Local renders cost nothing but your own GPU time. Cloud figures are this
          session only and reset when the app restarts.
        </p>
      </div>)}

      {!quiet && history && <RecentOnThisTab tab={pageLabel}>{history}</RecentOnThisTab>}

      {!quiet && queueCount > 0 && (
        <div className="srail-group">
          <div className="srail-group-head">Queue</div>
          <div className="srail-chips">
            <span className="srail-chip">
              <span className="srail-chip-label">Waiting</span>
              <span className="srail-chip-value">{queueCount}</span>
            </span>
          </div>
        </div>
      )}
    </SettingsRail>
  );
}

// ── Page header ──────────────────────────────────────────────────────────────
// Every Studio page opens the same way: who is answering, what this page does.
// Rendered once in App's <main> rather than added to thirty-nine page
// components, so a page cannot end up without one.

export function StudioPageHeader({
  space, page, hint, surfaceKey,
}: { space: string; page: string; hint?: string; surfaceKey?: string }) {
  const workspaceNav=useWorkspaceNavigation(surfaceKey==='projects'?'projects':surfaceKey==='roundtable'?'roundtable':undefined);
  return (
    <div className="studio-pagehead">
      <div className="studio-eyebrow">{space}</div>
      {/* v5.3.1 — the tips pill sits INSIDE the h1 line rather than beside the
          block, so it reads as part of the heading and cannot reflow the hint.
          It renders nothing at all unless the visible page has published tips,
          which is why every page that has none is unchanged. */}
      {/* v6.1.2 — the title row can carry a page's own readout beside the
          heading and the pill. The Hub puts its spend scoreboard here; the row
          wraps rather than truncating, because a number cut in half is worse
          than a number on the next line. */}
      <div className="studio-pagehead-row">
        {surfaceKey && isConversationSurface(surfaceKey) ? <ConversationHeader key={surfaceKey} surfaceKey={surfaceKey} fallback={page}/> : <h1 className="studio-pagetitle">{workspaceNav?.parentTitle??page}<TipsPill /></h1>}
        {workspaceNav?.headerActions && <div className="workspace-header-actions">{workspaceNav.headerActions}</div>}
        {workspaceNav?.headerMeta && <span className="workspace-header-meta">{workspaceNav.headerMeta}</span>}
        <BannerSlot />
      </div>
      {hint && <p className="studio-pagehint">{hint}</p>}
    </div>
  );
}

/**
 * One rail, two chromes. Ty Mode gets the panel chain exactly as v4.0.3 renders
 * it; Studio gets the same chain inside the hover rail with spend beneath it.
 * The chain is written once, so a panel cannot exist in one mode and vanish in
 * the other — which is precisely how v4.1.0 lost the chat config panel.
 */
export function StudioRailHost({
  studio, hide, pageLabel, pinned, onTogglePin, spend, queueCount, emptyNote, onControlsSlot, noteWidget, history, quiet, spendOverride, children,
}: Omit<Props, 'children'> & { studio: boolean; hide?: boolean; children?: React.ReactNode }) {
  // v4.1.2: `hide` exists because the Welcome page has no settings, and the
  // previous build expressed that by passing studio={false} — which fell
  // straight through to the raw panel chain and painted an unstyled chat config
  // panel across the page. "No rail here" and "not in Studio" are different
  // questions and must not share a flag.
  if (hide) return null;
  if (!studio) return <>{children}</>;
  return (
    <StudioRail
      pageLabel={pageLabel}
      pinned={pinned}
      onTogglePin={onTogglePin}
      spend={spend}
      spendOverride={spendOverride}
      queueCount={queueCount}
      emptyNote={emptyNote}
      onControlsSlot={onControlsSlot}
      noteWidget={noteWidget}
      history={history}
      quiet={quiet}
    >{children}</StudioRail>
  );
}
