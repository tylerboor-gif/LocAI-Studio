import type { ReactNode } from 'react';
import { GenerationShell } from './GenerationShell';
import { FloatingCommandBar } from './FloatingCommandBar';
import { LoadingOverlay } from './LoadingOverlay';
import { ResultPanel } from './ResultPanel';

/**
 * CloudStudio — every cloud generation tab (image and video) (v3.6, rebuilt on the xAI shell in v3.9.2).
 *
 * WHY THIS IS NOW A THIN WRAPPER. Until 3.9.2 this component implemented its own
 * layout: a static prompt card at the top, a wrapping control row, a loading
 * block shoved above everything, result below. Meanwhile the eight xAI generate
 * tabs used GenerationShell + FloatingCommandBar — glass bar pinned to the
 * viewport, canvas-first, loading veil ON the result pane. Two implementations
 * of the same idea, and the better one was not the shared one.
 *
 * Every image generation tab now uses ONE shell. The differences between spaces
 * are carried by accent, wordmark, sidebar contents, copy and capability — not
 * by moving the prompt box, which is the single control you touch on every
 * generation and therefore the worst possible thing to relocate between spaces.
 *
 * A new provider still supplies option chips, an adapter and an accent. It does
 * not supply a layout.
 */

/** The compact pill style every cloud option control uses. Kept exported at the
 *  same name — GptImage and GeminiImage import it, and the chips now sit in the
 *  command bar's chip row rather than a card. */
/* ── v6.4.3 (§13) — ONE GEOMETRY FOR CONTROLS THAT MEAN THE SAME THING ───────
   `cloudPill` (12px / 6px 10px) and `Chip` (11px / 5px 12px / weight 500) were
   two different pills for the same job. A model picker on a GPT page and a model
   picker on an xAI page sat side by side in the same composer row at different
   heights and text sizes — nothing was broken, it just read as two products.

   These values are COPIED FROM `Chip` deliberately, so the shared control
   language has one definition and a change to it reaches both. Capabilities and
   workflows are untouched: this is what the control looks like, not what it
   does or which options it offers.

   `maxWidth` is retained because a native <select> renders its longest option
   inline and some provider model ids are very long. */
export const cloudPill: React.CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 11,
  fontWeight: 500,
  lineHeight: 1.2,
  padding: '5px 12px',
  borderRadius: 999,
  background: 'var(--bg3)',
  color: 'var(--text-dim)',
  border: '1px solid transparent',
  maxWidth: 220,
  cursor: 'pointer',
};

/** Numeric count/outputs fields — same pill, sized for a short number. */
export const cloudCount: React.CSSProperties = {
  ...cloudPill,
  width: 58,
  cursor: 'text',
  textAlign: 'center',
};

/** The label that introduces a control, matching the pill's density. */
export const cloudLabel: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  fontFamily: 'var(--font-sans)',
  fontSize: 11,
  fontWeight: 500,
  color: 'var(--text-dim)',
  whiteSpace: 'nowrap',
};

interface Props {
  /** Small header line above the canvas, e.g. ✦ / "Text → Image" */
  headerIcon?: string;
  headerLabel: string;
  /** v6.4.3 (§16.6) — a compact status pill beside the header label. Used for
   *  lifecycle facts that would otherwise become a second full-width notice. */
  headerAside?: ReactNode;
  /** v6.4.4 (§3.1) — provider accent, from the registry that paints the space. */
  accent?: string;
  /** v6.4.4 (§5) — 'inline' flows multi-source wells; default stacks. */
  sourcesLayout?: 'inline' | 'stacked';
  /** Compatibility marker; the central workspace owns result scrolling. */
  boundedResult?: boolean;
  loading: boolean;
  loadingMessage: string;
  /** Real percentage where a backend reports one (Sora polls return it); -1 for
   *  an indeterminate spinner. */
  loadingProgress?: number;
  /** A persistent warning shown above the canvas — e.g. a deprecation notice.
   *  Deliberately NOT the error slot: this is true before you press anything. */
  notice?: ReactNode;
  estimatedWait?: string;
  onCancel: () => void;

  tips?: ReactNode;
  tipsRevision?: string;
  sources?: ReactNode;

  prompt: string;
  onPromptChange: (v: string) => void;
  promptPlaceholder?: string;
  secondaryPrompt?: string;
  onSecondaryPromptChange?: (v: string) => void;
  secondaryPromptPlaceholder?: string;
  onSaveSecondaryPrompt?: () => void;

  /** Provider-specific option pills — rendered in the bar's chip row */
  options?: ReactNode;
  onSavePrompt?: (text: string) => void;

  /** Jobs from this tab in flight */
  queuedCount?: number;

  generateLabel: string;
  onGenerate: () => void;
  generateDisabled?: boolean;

  /** Model id, price, or the reason Generate is off — sits right of the chips */
  caption?: string;

  error?: string;

  hasResult: boolean;
  resultLabel?: string;
  resultMinHeight?: number;
  children?: ReactNode;
}

export function CloudStudio({
  headerIcon = '✦', headerLabel, headerAside, accent, sourcesLayout, boundedResult,
  loading, loadingMessage, loadingProgress = -1, estimatedWait = '~25s', onCancel, notice,
  tips, tipsRevision, sources,
  prompt, onPromptChange, promptPlaceholder = 'Describe the image to generate…',
  secondaryPrompt, onSecondaryPromptChange, secondaryPromptPlaceholder, onSaveSecondaryPrompt,
  options, onSavePrompt, queuedCount = 0,
  generateLabel, onGenerate, generateDisabled = false,
  caption, error,
  hasResult, resultLabel = 'Result', resultMinHeight = 280,
  children,
}: Props) {
  return (
    <GenerationShell
      sourcesLayout={sourcesLayout}
      tipsRevision={tipsRevision}
      header={{
        icon: headerIcon,
        label: headerAside
          ? (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>{headerLabel}{headerAside}</span>) as unknown as string
          : headerLabel,
      }}
      tips={
        <>
          {notice && (
            <div style={{
              fontSize: 11.5, lineHeight: 1.5, color: 'var(--red, #dc2626)',
              background: 'color-mix(in srgb, #dc2626 8%, transparent)',
              border: '0.5px solid color-mix(in srgb, #dc2626 28%, transparent)',
              borderRadius: 10, padding: '8px 12px',
            }}>{notice}</div>
          )}
          {tips}
        </>
      }
      sources={<>{notice && <div role="note" className="pane-glass" style={{padding:12,color:'var(--text)'}}>{notice}</div>}{sources}</>}
      // The veil belongs ON the pane it is filling, whether that pane is empty
      // or still showing the previous run. This is the single change that most
      // separates the xAI pages from the old cloud layout.
      loading={loading ? (
        <LoadingOverlay
          message={loadingMessage}
          progress={loadingProgress}
          estimatedWait={estimatedWait}
          mode={/video|veo|sora|omni/i.test(headerLabel) ? 'text-to-video' : 'text-to-image'}
          onCancel={onCancel}
          /* v6.4.4 (§3.1) — the overlay has accepted an accent since v6.4, and
             this shell never supplied one: every Z.ai and Alibaba generation
             animated in the default accent while the rest of the space carried
             the provider's colour. The accent comes from the provider registry
             that paints the space, not a literal typed in here. */
          accent={accent}
        />
      ) : null}
      result={
        <ResultPanel hasResults={hasResult} loading={loading} label={resultLabel} minHeight={resultMinHeight} bounded={boundedResult}>
          {children}
        </ResultPanel>
      }
      commandBar={
        <FloatingCommandBar
          prompt={prompt}
          onPromptChange={onPromptChange}
          onSubmit={onGenerate}
          submitDisabled={generateDisabled}
          submitLoading={loading}
          submitLabel={generateLabel}
          placeholder={promptPlaceholder}
          secondaryPrompt={secondaryPrompt}
          onSecondaryPromptChange={onSecondaryPromptChange}
          secondaryPlaceholder={secondaryPromptPlaceholder}
          onSaveSecondaryPrompt={onSaveSecondaryPrompt}
          chips={options}
          costHint={caption}
          errorText={error}
          queuedCount={queuedCount}
          onCancel={onCancel}
          onSavePrompt={onSavePrompt ? () => onSavePrompt(prompt.trim()) : undefined}
        />
      }
    />
  );
}
