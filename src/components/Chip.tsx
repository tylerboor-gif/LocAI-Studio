import { useState, useRef, useEffect, type ReactNode } from 'react';

interface ChipProps {
  /** Chip content — text, icon+text, etc. */
  children: ReactNode;
  /** Called when chip is clicked */
  onClick?: () => void;
  /** Whether the chip is currently in "active" state (e.g. selected option) */
  active?: boolean;
  /** Shows dropdown chevron if the chip opens a dropdown */
  hasDropdown?: boolean;
  /** Optional icon before text */
  icon?: ReactNode;
  /** Small size (for chips inside dropdowns) */
  small?: boolean;
  title?: string;
}

/** Pill-shaped chip button — universal control language for Direction 3 aesthetic */
export function Chip({ children, onClick, active, hasDropdown, icon, small, title }: ChipProps) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        background: active ? 'var(--accent-bg)' : 'var(--bg3)',
        color: active ? 'var(--accent-text)' : 'var(--text-dim)',
        border: 'none',
        padding: small ? '3px 8px' : '5px 12px',
        borderRadius: 999,
        fontSize: small ? 10 : 11,
        fontWeight: 500,
        cursor: onClick ? 'pointer' : 'default',
        display: 'inline-flex', alignItems: 'center',
        gap: 5, whiteSpace: 'nowrap',
        transition: 'background 0.12s, color 0.12s',
        fontFamily: 'var(--font-sans)',
        lineHeight: 1.2,
        flexShrink: 0,
      }}
    >
      {icon && <span style={{ fontSize: small ? 11 : 12, display: 'inline-flex' }}>{icon}</span>}
      {children}
      {hasDropdown && <span style={{ fontSize: 9, opacity: 0.7 }}>▾</span>}
    </button>
  );
}

interface DropdownChipProps {
  /** Text/icon shown on the chip */
  label: ReactNode;
  /** Options to show in the dropdown */
  options: Array<{ value: string; label: ReactNode; sublabel?: string; graphic?: ReactNode; disabled?: boolean }>;
  /** Currently selected value */
  value: string;
  /** Called when a new value is selected */
  onChange: (value: string) => void;
  icon?: ReactNode;
  title?: string;
}

/** Chip that opens a small dropdown menu when clicked */
export function DropdownChip({ label, options, value, onChange, icon, title }: DropdownChipProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  return (
    <div ref={wrapperRef} style={{ position: 'relative', display: 'inline-block' }}>
      <Chip
        onClick={() => setOpen(o => !o)}
        active={open}
        hasDropdown
        icon={icon}
        title={title}
      >{label}</Chip>
      {open && (
        <div style={{
          position: 'absolute', bottom: '100%', left: 0,
          marginBottom: 6, minWidth: 180,
          background: 'var(--bg2)',
          borderRadius: 12,
          boxShadow: '0 6px 24px rgba(0,0,0,0.16), 0 2px 6px rgba(0,0,0,0.08)',
          border: '0.5px solid var(--border)',
          padding: 4, zIndex: 100,
          maxHeight: 240, overflowY: 'auto',
        }}>
          {options.map(opt => (
            <button
              key={opt.value}
              disabled={opt.disabled}
              aria-disabled={opt.disabled || undefined}
              onClick={() => { if(opt.disabled)return; onChange(opt.value); setOpen(false); }}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                gap: 1, width: '100%',
                background: opt.value === value ? 'var(--accent-bg)' : 'transparent',
                border: 'none', cursor: opt.disabled ? 'not-allowed' : 'pointer', opacity: opt.disabled ? 0.5 : 1,
                padding: '7px 10px', borderRadius: 8,
                textAlign: 'left', fontFamily: 'var(--font-sans)',
                color: opt.value === value ? 'var(--accent-text)' : 'var(--text)',
                fontSize: 12,
              }}
              onMouseEnter={e => {
                if (!opt.disabled && opt.value !== value) e.currentTarget.style.background = 'var(--bg3)';
              }}
              onMouseLeave={e => {
                if (!opt.disabled && opt.value !== value) e.currentTarget.style.background = 'transparent';
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {opt.graphic}
                <span style={{ fontWeight: opt.value === value ? 600 : 400 }}>{opt.label}</span>
              </span>
              {opt.sublabel && (
                <span style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>{opt.sublabel}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}


// Small grey swatch whose shape mirrors a 'W:H' aspect ratio (max dimension 14px).
// Non-ratio values (e.g. 'auto') get a dashed neutral square.
export function aspectGraphic(value: string): ReactNode {
  const m = /^(\d+):(\d+)$/.exec(value);
  if (!m) {
    return <span style={{ width: 12, height: 12, borderRadius: 3, border: '1.5px dashed var(--text-dimmer)', display: 'inline-block', opacity: 0.7, flexShrink: 0 }} />;
  }
  const w = Number(m[1]);
  const h = Number(m[2]);
  const s = 14 / Math.max(w, h);
  return (
    <span style={{
      width: Math.max(4, Math.round(w * s)),
      height: Math.max(4, Math.round(h * s)),
      background: 'var(--text-dimmer)',
      borderRadius: 2.5, display: 'inline-block', opacity: 0.8, flexShrink: 0,
    }} />
  );
}

