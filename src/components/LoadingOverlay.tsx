import { ResultAction } from './ResultAction';
interface LoadingOverlayProps {
  message: string;
  progress: number;
  estimatedWait: string;
  mode: string;
  onCancel: () => void;
  /** v6.4 (A2) — provider accent; defaults to the space accent. */
  accent?: string;
}

const MODE_LABELS: Record<string, string> = {
  'text-to-video': 'Video generation',
  'text-to-image': 'Text → Image',
  'image-to-image': 'Image editing',
  'multi-image-edit': 'Multi-image edit',
  'image-to-video': 'Video generation',
  'video-edit': 'Video editing',
  'video-extend': 'Video continuation',
  'reference-to-video': 'Reference → Video',
};

export function LoadingOverlay({ message, progress, estimatedWait, mode, onCancel, accent }: LoadingOverlayProps) {
  const modeLabel = MODE_LABELS[mode] ?? 'Generation';
  const hasProgress = Number.isFinite(progress) && progress >= 0;

  return (
    <div className="loading-overlay" role="status" aria-live="polite"
      style={{ borderRadius: 22, padding: 24, border: '1px solid var(--border)', ['--gen-accent' as string]: accent ?? 'var(--accent)' }}>
      {/* v6.4 (A2) — a real animation again. The v6.3.1 static dot read as a
          stalled page. Motion only; progress text stays whatever the provider
          genuinely reports, and reduced motion gets a restrained pulse. */}
      <div className="gen-wave" aria-hidden>
        {Array.from({ length: 7 }, (_, i) => <span key={i} style={{ ['--i' as string]: i }} />)}
      </div>

      <div className="loading-title">{modeLabel}</div>
      <div className="loading-status">{message}</div>

      {hasProgress ? (
        <>
          <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, progress)}>
            <div className="progress-fill" style={{ width: `${Math.min(100, progress)}%` }} />
          </div>
          <div className="progress-label">{progress}% · {estimatedWait}</div>
        </>
      ) : (
        <div className="progress-label">{estimatedWait}</div>
      )}

      <ResultAction onClick={onCancel} style={{ marginTop: 12 }}>
        ✕ Cancel
      </ResultAction>
      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 14, opacity: 0.8 }}>
        Scroll up to prepare your next prompt while this runs
      </div>
    </div>
  );
}
