import type { HTMLAttributes, ReactNode } from 'react';

/** v6.8.8 Gate C — the card behind CapabilitySwitch (Ambient listening's look), generalised so TAI's settings rail can draw
 *  other settings the same way: a glyph and label, an optional blurb and italic hint, an optional control on the right,
 *  and optional content under it at the card's full width (Apple Cloud's three-way choice, Wake phrases and time).
 *  `note` is one line in the blurb's style under that content. The surface is the one CapabilitySwitch always had. */
export function CapabilityCard({ glyph, label, blurb, hint, control, note, children, ...rest }: {
  glyph?: string; label: ReactNode; blurb?: ReactNode; hint?: ReactNode; control?: ReactNode; note?: ReactNode; children?: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, 'children'>) {
  return (
    <div {...rest} style={{ padding: '8px 10px', borderRadius: 'var(--radius)', marginBottom: 6, background: 'var(--bg3)', border: '1px solid var(--border)', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 500, fontSize: 12 }}>
            {glyph && <><span aria-hidden>{glyph}</span> </>}{label}
          </div>
          {blurb != null && <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 1, lineHeight: 1.45 }}>{blurb}</div>}
          {hint != null && <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginTop: 3, fontStyle: 'italic' }}>{hint}</div>}
        </div>
        {control}
      </div>
      {children != null && <div className="capsw-body">{children}</div>}
      {note != null && <div className="capsw-note">{note}</div>}
    </div>
  );
}

/** Shared Interact capability control, extracted unchanged for TAI reuse. */
export function CapabilitySwitch({ glyph, label, blurb, hint, on, onToggle, disabled }: {
  glyph: string; label: string; blurb: string; hint: string;
  on: boolean; onToggle: (next: boolean) => void; disabled?:boolean;
}) {
  return (
    <CapabilityCard glyph={glyph} label={label} blurb={blurb} hint={hint} control={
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
    } />
  );
}
