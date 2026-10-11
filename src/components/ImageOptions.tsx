import { ASPECT_RATIOS, ULTRAWIDE_RATIOS } from '../types';

interface ImageOptionsProps {
  aspectRatio: string;
  onAspectRatioChange: (v: string) => void;
  imageResolution: '1k' | '2k';
  onImageResolutionChange: (v: '1k' | '2k') => void;
  count: number;
  onCountChange: (v: number) => void;
  isQualityModel: boolean; // true if grok-imagine-image-quality is selected
  showCount?: boolean;     // hide count for image editing if you want
}

export function ImageOptions({
  aspectRatio, onAspectRatioChange,
  imageResolution, onImageResolutionChange,
  count, onCountChange,
  isQualityModel,
  showCount = true,
}: ImageOptionsProps) {
  // Quality model supports ultrawide ratios in addition to standard ones
  const ratios = isQualityModel
    ? [...ASPECT_RATIOS, ...ULTRAWIDE_RATIOS]
    : ASPECT_RATIOS;

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: showCount ? '1fr 1fr 1fr' : '1fr 1fr',
      gap: 12,
      marginBottom: 14,
    }}>
      <div className="field" style={{ marginBottom: 0 }}>
        <div className="field-label">Aspect ratio</div>
        <select
          value={aspectRatio}
          onChange={e => onAspectRatioChange(e.target.value)}
          style={{
            width: '100%',
            padding: '8px 10px',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--border)',
            background: 'var(--bg)',
            color: 'var(--text)',
            fontSize: 13,
            fontFamily: 'var(--font-sans)',
          }}
        >
          {ratios.map(r => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <div className="field-label">Resolution</div>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['1k', '2k'] as const).map(r => (
            <button
              key={r}
              className={`btn ${imageResolution === r ? 'btn-primary' : 'btn-ghost'}`}
              style={{ flex: 1, padding: '6px 0', fontSize: 12 }}
              onClick={() => onImageResolutionChange(r)}
            >{r}</button>
          ))}
        </div>
      </div>

      {showCount && (
        <div className="field" style={{ marginBottom: 0 }}>
          <div className="field-label">Outputs · {count}</div>
          <input
            type="range"
            min={1}
            max={4}
            value={count}
            onChange={e => onCountChange(Number(e.target.value))}
            style={{ width: '100%' }}
          />
        </div>
      )}
    </div>
  );
}

