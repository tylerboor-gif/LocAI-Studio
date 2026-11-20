import { Toggle } from './ui';

/** Shared Interact capability control, extracted for TAI reuse. v6.8.8 D2: its switch is the shared Toggle (a pure view
 *  from ./ui); the card around it is unchanged. */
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
      {/* v6.8.8 D2 (Ty, 2026-11-20): the shared Toggle, one drawing and one size on TAI's panels (was its own 36 x 20 drawing) */}
      <Toggle className="capsw-toggle" checked={on} disabled={disabled} label={`${label}: ${blurb}`} onChange={onToggle} />
    </div>
  );
}
