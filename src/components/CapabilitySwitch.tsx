/** Shared Interact capability control, extracted unchanged for TAI reuse. */
export function CapabilitySwitch({ glyph, label, blurb, hint, on, onToggle, disabled }: {
  glyph: string; label: string; blurb: string; hint: string;
  on: boolean; onToggle: (next: boolean) => void; disabled?:boolean;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
      padding: '8px 10px', borderRadius: 'var(--radius)', marginBottom: 6,
      background: 'var(--bg3)', border: '1px solid var(--border)',
    }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 500, fontSize: 12 }}>
          <span aria-hidden>{glyph}</span> {label}
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 1, lineHeight: 1.45 }}>
          {blurb}
        </div>
        <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginTop: 3, fontStyle: 'italic' }}>
          {hint}
        </div>
      </div>
      <button
        role="switch"
        aria-checked={on}
        disabled={disabled}
        aria-label={`${label}: ${blurb}`}
        onClick={() => onToggle(!on)}
        style={{
          width: 36, height: 20, borderRadius: 10, flexShrink: 0,
          background: on ? 'var(--accent)' : 'var(--bg)',
          outline: `1.5px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
          border: 'none', cursor: 'pointer', position: 'relative', transition: 'all .15s',
        }}
      >
        <div style={{
          width: 14, height: 14, borderRadius: '50%',
          background: on ? 'var(--accent-contrast)' : 'var(--text-dimmer)',
          position: 'absolute', top: 2, left: on ? 18 : 2, transition: 'left .15s',
        }} />
      </button>
    </div>
  );
}
