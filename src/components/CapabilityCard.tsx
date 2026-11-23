import type { HTMLAttributes, ReactNode } from 'react';

/** v6.8.8 Gate C — the card CapabilitySwitch draws (Ambient listening's look), generalised so TAI's settings rail can draw
 *  other settings the same way: a glyph and label, an optional blurb and italic hint, an optional control on the right,
 *  and optional content under it at the card's full width (Apple Cloud's three-way choice, Wake phrases and time).
 *  `note` is one line in the blurb's style under that content. The surface (padding, radius, --bg3, --border) and the type sizes are CapabilitySwitch's own, copied: CapabilitySwitch.tsx
 *  stays a module with no imports at all (tests/mounted-ui/tai-companion.tsx pins it as a pure supplied-callback view). */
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

