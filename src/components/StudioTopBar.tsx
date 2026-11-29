import type React from 'react';
import type { ReactNode } from 'react';
import { SPACE_TINT } from '../spaces';
import { PROVIDER_CONNECTIONS } from '../utils/providerConnections';
import { GLOBAL_DESTINATIONS, spaceForProvider, type CloudProviderId, type GlobalDestinationId } from '../globalNavigation';
import type { AttentionItem } from '../utils/attention';
import { PROVIDER_TINT } from '../providerTints';
import type { DestinationProviderMap } from '../utils/destinationMemory';

/** Accent per space, mirroring the [data-space] blocks in index.css. */
// v4.5: tints now come from spaces.ts — see SPACE_TINT there for why.

/**
 * Compare answers with several models at once, so its chip carries a split of
 * every speaker's tint rather than one colour. Four for the chat modes, three
 * for generate — Kimi has no image or video endpoint and does not appear.
 * Tints come from SPEAKER_META in utils/roundtable.ts.
 */
/* C2 (v5.1.2) — Claude added. The multi-colour Ask all / Render buttons build
   their stripe from this map via `compareSplit`, so a fifth provider changes
   the stripe count automatically — C4 says do not restyle those away, and the
   count is meant to track the live provider list rather than a fixed four.
   Claude uses the DEEPER clay here, not the topbar tab tint: this colour sits
   next to Kimi's coral in the stripe and in the roundtable chips. */
export const SPEAKER_TINTS = { xai: '#6b7280', gpt: '#0e9384', gemini: '#3b82f6', kimi: PROVIDER_TINT.kimi, anthropic: '#a8482a' };

export function compareSplit(responders: Array<keyof typeof SPEAKER_TINTS>): string {
  const n = responders.length;
  if (n === 0) return SPACE_TINT.compare;
  const stops = responders.map((id, i) => {
    const from = (i / n) * 100;
    const to = ((i + 1) / n) * 100;
    return `${SPEAKER_TINTS[id]} ${from}%, ${SPEAKER_TINTS[id]} ${to}%`;
  });
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

/** Gallery is provider-neutral while still acknowledging every cloud source. */
export function gallerySplit(): string {
  const colors = PROVIDER_CONNECTIONS.map(p => p.accent);
  return `linear-gradient(90deg, ${colors.map((color, i) => {
    const from = (i / colors.length) * 100;
    const to = ((i + 1) / colors.length) * 100;
    return `${color} ${from}%, ${color} ${to}%`;
  }).join(', ')})`;
}

interface Props {
  /** v5.5.1 — the Quick Ask control, rendered after the destinations. */
  quickAsk?: React.ReactNode;
  /** v6.6.3 — global ticket capture, anchored beside Quick Ask. */
  ticketTrigger?: React.ReactNode;

  /** The wordmark and version stamp live INSIDE the old .space-tabs div, so the
   *  Studio branch has to render them itself or they vanish with the tabs.
   *  v4.1.0 shipped without this and lost the version stamp. */
  mark: ReactNode;
  version: string;
  onOpenReleases: () => void;
  activeDestination: GlobalDestinationId;
  activeProvider: CloudProviderId | null;
  /** Each provider-scoped destination paints from its own remembered provider.
   *  `activeProvider` remains the current-space fallback for non-scoped chips. */
  destinationProviders: DestinationProviderMap;
  onWelcome: boolean;
  onGoWelcome: () => void;
  onSwitchDestination: (id: GlobalDestinationId) => void;
  /** Which local backend currently holds the GPU, or null when neither is connected. */
  gpuHolder: 'forge' | 'comfy' | null;
  /** Speakers Compare will actually use, for the split chip. */
  compareResponders: Array<keyof typeof SPEAKER_TINTS>;
  /** v5.2.8.2 — a space waiting on you (approval card). Same bus as Ty-mode. */
  attention?: AttentionItem[];
  /** v6.4 (C) — the Projects chip stays multi-provider; its ring follows who answers. */
  projectsResponderTint?: string;
}

/** v6.8.8.3 Gate B: TIA's tab carries Apple Intelligence's tint (her thinking stays inside Apple's boundary). */
const TIA_TINT = 'linear-gradient(135deg,#5ac8fa,#af52de 55%,#ff9f0a)';
export function StudioTopBar({
  mark, version, onOpenReleases, activeDestination, activeProvider,
  destinationProviders,
  onWelcome, onGoWelcome, onSwitchDestination,
  gpuHolder, compareResponders, attention = [], quickAsk, ticketTrigger, projectsResponderTint,
}: Props) {
  return (
    <>
      <button
        className="studio-mark"
        onClick={onGoWelcome}
        aria-current={onWelcome ? 'page' : undefined}
        title="Home"
      >{mark}</button>
      <span className="studio-version" onClick={onOpenReleases} title="Release notes">v{version}</span>
      <div className="studio-dests" role="tablist" aria-label="Destinations">

        {GLOBAL_DESTINATIONS.map(cfg => {
          const id = cfg.id;
          const isLocal = id === 'forge' || id === 'comfy';
          const locked = isLocal && gpuHolder !== null && gpuHolder !== id;
          const active = !onWelcome && activeDestination === id;
          const chipProvider = id === 'generate' || id === 'interact' || id === 'accounts'
            ? (destinationProviders[id] ?? null)
            : activeProvider;
          const providerSpace = chipProvider ? spaceForProvider(chipProvider) : null;
          /* v6.4.2 (§5) — the accent follows the ACTIVE PROVIDER. A provider with
             no LocAI space of its own (the v6.4.2 arrivals) has no SPACE_TINT, and
             falling through to xAI's grey would have tinted Generate/Interact for
             the wrong provider. Its registered connection accent is the answer. */
          const flatTint = providerSpace
            ? SPACE_TINT[providerSpace]
            : (chipProvider ? PROVIDER_CONNECTIONS.find(d => d.id === chipProvider)?.accent ?? SPACE_TINT.xai : SPACE_TINT.xai);
          /* v6.4.2 (§5) — the fixed five-provider barcode is retired. Projects is
             multi-provider as a SPACE, but its indicator answers "who answers the
             next turn", which is one provider. Compare and Hub keep a composite,
             built from their ACTUAL participants rather than every provider LocAI
             knows about. */
          const tint = id === 'tia' ? TIA_TINT
            : id === 'compare' || id === 'roundtable' || id === 'hub' ? compareSplit(compareResponders)
            : id === 'gallery' ? gallerySplit()
            : id === 'projects' ? (projectsResponderTint ?? flatTint)
              : id === 'forge' ? SPACE_TINT.forge : id === 'comfy' ? SPACE_TINT.comfy
                : (id === 'generate' || id === 'interact' || id === 'accounts') ? flatTint : SPACE_TINT.projects;
          const waiting = attention.find(a => a.space === id || (!!providerSpace && a.space === providerSpace && active));
          return (
            <button
              key={id}
              role="tab"
              aria-selected={active}
              className={`studio-dest ${active ? 'active' : ''} ${locked ? 'locked' : ''}${waiting ? ' needs-you' : ''}`}
              style={{ ['--dest-tint' as string]: id === 'tia' ? '#8f7bff' : id === 'compare' || id === 'roundtable' || id === 'gallery' ? '#8b8f98' : id === 'projects' && projectsResponderTint ? projectsResponderTint : flatTint }}
              onClick={() => onSwitchDestination(id)}
              aria-label={waiting ? `${cfg.label} — ${waiting.note}` : undefined}
              title={locked
                ? `${cfg.label} is waiting — ${gpuHolder === 'comfy' ? 'unComfy' : 'Forge'} is holding the GPU. Open it to hand over.`
                : waiting ? waiting.note : cfg.title}
            >
              <span
                className={`studio-dest-glyph ${id === 'compare' || id === 'roundtable' ? 'split' : id === 'hub' ? 'split split-rev' : id === 'gallery' ? 'split split-gallery' : ''}`}
                style={{ background: tint }}
              />
              {cfg.label}
              {locked && <span className="studio-dest-lock" aria-label="waiting for the GPU">🔒</span>}
              {waiting && <span className="needs-dot" aria-hidden />}
            </button>
          );
        })}
      </div>
      {/* v6.4.3 (§15) — the search widget is centred against the BAR, not
          against whichever chips happen to sit either side of it. Its own
          wrapper so the centring rule has something stable to target. */}
      {/* v6.6.3 (§3.1) — the Ticket trigger is anchored to Quick Ask's LEFT EDGE
          by absolute positioning inside a shrink-wrapping anchor, so it takes no
          layout space: Quick Ask stays centred against the bar and the trigger
          follows it outward when Quick Ask expands on focus. */}
      {quickAsk ? (
        <div className="topbar-search-region">
          <div className="topbar-quick-anchor">
            {ticketTrigger ? <div className="topbar-ticket-anchor">{ticketTrigger}</div> : null}
            {quickAsk}
          </div>
        </div>
      ) : ticketTrigger ? <div className="topbar-ticket-fallback">{ticketTrigger}</div> : null}
    </>
  );
}
