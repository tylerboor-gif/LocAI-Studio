// ── RoleIconPicker.tsx (v6.6.4 §27, v6.6.4.2 compact popover) ───────────────
// Built-in LocAI glyphs, every glyph already used by a saved preset, and any
// safe custom glyph the owner adds (plain text only — never HTML or SVG), which
// then becomes available to later choices.
import { useEffect, useMemo, useRef, useState } from 'react';

export const BUILT_IN_ROLE_ICONS = ['◆', '▣', '⌂', '◐', '☑', '◎', '✎', '⚙', '⌗', '◈', '●', '▲', '✦', '⎈', '☍', '⌁'];

/** Plain-text glyph only: no markup, no control characters, at most 2 code points. */
export function sanitizeRoleIcon(raw: string): string {
  const text = [...String(raw ?? '')].filter(char => char.codePointAt(0)! > 31 && char !== '\u007F').join('').replace(/[<>&"'`\\]/g, '').trim();
  return [...text].slice(0, 2).join('');
}

export function RoleIconPicker({ value, used, onChange }: { value: string; used?: string[]; onChange: (icon: string) => void }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const options = useMemo(() => {
    const seen = new Set<string>();
    return [...BUILT_IN_ROLE_ICONS, ...(used ?? []), value]
      .map(sanitizeRoleIcon)
      .filter(g => g && !seen.has(g) && (seen.add(g), true));
  }, [used, value]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);
  const add = () => {
    const glyph = sanitizeRoleIcon(custom);
    if (!glyph) return;
    onChange(glyph);
    setCustom('');
    setOpen(false);
  };
  return (
    <div className="role-icon-picker" data-picker="compact" ref={box}>
      <button type="button" className="role-icon-preview" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen(o => !o)} title="Choose icon">
        <span className="role-icon-glyph">{value || '●'}</span>
        <span className="role-icon-caret" aria-hidden>▾</span>
      </button>
      {open && (
        <div className="role-icon-popover" role="dialog" aria-label="Choose a role icon">
          <div className="role-icon-grid" role="radiogroup" aria-label="Role icon">
            {options.map(g => (
              <button key={g} type="button" role="radio" aria-checked={g === value} aria-label={`Icon ${g}`}
                className={`role-icon ${g === value ? 'on' : ''}`} onClick={() => { onChange(g); setOpen(false); }}>{g}</button>
            ))}
          </div>
          <div className="role-icon-custom">
            <input value={custom} maxLength={4} placeholder="Custom glyph or emoji"
              onChange={e => setCustom(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={add} disabled={!sanitizeRoleIcon(custom)}>Use</button>
          </div>
        </div>
      )}
    </div>
  );
}
