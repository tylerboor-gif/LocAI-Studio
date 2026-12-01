import { useState, useRef, useEffect, useLayoutEffect, useId, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  type ExportBundle, type ExportFormat, downloadConversation,
} from '../utils/conversationExport';

// ── Export button (v4.8) ─────────────────────────────────────────────────────
// One control for Chat, Code, Projects and Roundtable. `bundle` is a thunk so
// the transcript is only walked when the menu is actually opened — on a long
// conversation, building it on every render would be real work for a button
// nobody pressed.

const FORMATS: Array<{ id: ExportFormat; label: string; hint: string }> = [
  { id: 'markdown', label: 'Markdown', hint: 'For reading or pasting elsewhere' },
  { id: 'text', label: 'Plain text', hint: 'No formatting at all' },
  { id: 'json', label: 'JSON', hint: 'Everything, for processing' },
];

export function ExportButton({ bundle, disabled, compact, formats, onExport, label = 'Export transcript', note }: {
  bundle?: () => ExportBundle;
  /** Other existing transcript engines can reuse this menu without converting or losing their evidence schema. */
  onExport?: (format: ExportFormat) => void | string | Promise<void | string>;
  formats?: readonly ExportFormat[];
  label?: string;
  note?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  /* v6.8.8.4 Gate H (H1): the formats in the order the caller lists them; the first is the default. */
  const shown = formats ? formats.flatMap(id => FORMATS.filter(f => f.id === id)) : FORMATS;
  const menuId = useId();
  const [open, setOpen] = useState(false);
  // v6.8.5.1 #61 — the outcome of the last press, shown beside the trigger. "Download started" is
  // the honest claim: the file was handed to the browser; whether it was saved is the browser's.
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    // ⚠️ v6.8.5.1 #61 — the menu is portaled (below), so it is NOT inside hostRef. Checking only
    // the host made a press on a menu item count as "outside": mousedown closed and unmounted the
    // menu before the item's click could fire, and no file was ever produced.
    const inside = (t: EventTarget | null) => !!t && [hostRef.current, menuRef.current].some(el => el?.contains(t as Node));
    const onDown = (e: MouseEvent) => { if (!inside(e.target)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!status?.ok) return;
    const t = setTimeout(() => setStatus(null), 6000);
    return () => clearTimeout(t);
  }, [status]);

  const exportAs = async (format: ExportFormat) => {
    setOpen(false);
    triggerRef.current?.focus();
    try {
      const filename = onExport ? await onExport(format) : downloadConversation(bundle!(), format);
      setStatus({ ok: true, text: `Download started${filename ? `: ${filename}` : ''}` });
    } catch (e) {
      setStatus({ ok: false, text: `Export failed: ${(e as Error)?.message || String(e)}` });
    }
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); triggerRef.current?.focus(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
  };

  // The menu is anchored to the trigger every time it opens and again on scroll and resize. It is `position: fixed`, but
  // inside a sheet or panel (backdrop-filter / transform) "fixed" is measured from that panel, not the screen. So the
  // menu is first set to 0,0 and its own box says where that origin really is; the target is then converted to it.
  // Below the button when it fits, above when it does not, and always kept inside the window.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const menu = menuRef.current, trigger = triggerRef.current;
      if (!menu || !trigger || typeof trigger.getBoundingClientRect !== 'function') return;
      const vw = window.innerWidth || 1024, vh = window.innerHeight || 768, gap = 6, edge = 8;
      menu.style.top = '0px'; menu.style.left = '0px';
      const origin = menu.getBoundingClientRect();
      const r = trigger.getBoundingClientRect();
      const w = menu.offsetWidth || 232, h = menu.offsetHeight || 0;
      const below = r.bottom + gap, above = r.top - gap - h;
      const top = below + h <= vh - edge ? below : above >= edge ? above : Math.max(edge, vh - edge - h);
      const left = Math.max(edge, Math.min(r.right - w, vw - w - edge));
      menu.style.top = `${Math.round(top - origin.top)}px`;
      menu.style.left = `${Math.round(left - origin.left)}px`;
    };
    place();
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); document.removeEventListener('scroll', place, true); };
  }, [open]);

  return (
    <div ref={hostRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(o => !o)}
        disabled={disabled}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-haspopup="menu"
        aria-label={label}
        title={disabled ? 'Nothing to export yet' : `${label} — ${shown.map(f => f.label).join(', ')}`}
        className={compact ? 'btn btn-ghost btn-icon' : undefined}
        style={compact ? { fontSize: 13 } : {
          fontSize: 11, padding: '4px 9px', borderRadius: 999,
          border: '1px solid var(--border)', background: 'var(--bg3)',
          color: 'var(--text-dim)', cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.5 : 1,
        }}
      >{compact ? '⭳' : label === 'Export transcript' ? '⭳ Export' : `⭳ ${label}`}</button>

      {/* ⚠️ v5.1.8 — PORTALED, because this menu opens inside scroll regions.
          In the Roundtable's session list it was rendered `position: absolute`
          inside a column that scrolls and clips, so the menu came out cropped
          to a sliver — the exact symptom Ty screenshotted. `absolute` escapes
          layout flow but not an ancestor's `overflow`, and no z-index can beat
          a clip.
          This is the house pattern the filter menus took in v4.9.2 and the
          lightbox took in v5.1.4: anything that must leave its parent's box is
          portaled to `document.body` and positioned from the trigger's
          `getBoundingClientRect()`. */}
      {status && (
        <span
          role={status.ok ? 'status' : 'alert'}
          style={{
            position: 'absolute', top: '100%', right: 0, marginTop: 4, zIndex: 5,
            whiteSpace: 'nowrap', fontSize: 10, padding: '2px 7px', borderRadius: 6,
            background: 'var(--bg2)', border: '1px solid var(--border)',
            color: status.ok ? 'var(--text-dim)' : 'var(--danger, #e5484d)',
          }}
        >{status.text}</span>
      )}

      {open && createPortal((
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Export format"
          onKeyDown={onMenuKey}
          style={{
            position: 'fixed',
            // top/left are set from the trigger's box by the layout effect above.
            top: 0, left: 0,
            zIndex: 1400,
            maxWidth: 'calc(100vw - 16px)', maxHeight: 'calc(100dvh - 16px)', overflowY: 'auto',
            width: 232, padding: 6, borderRadius: 11,
            background: 'var(--bg2)', border: '1px solid var(--border)',
            boxShadow: '0 18px 44px -16px rgba(0,0,0,.55)',
          }}
        >
          {shown.map(f => (
            <button
              key={f.id}
              type="button"
              role="menuitem"
              onClick={() => void exportAs(f.id)}
              style={{
                display: 'block', width: '100%', textAlign: 'left',
                padding: '7px 9px', borderRadius: 8, marginBottom: 2,
                background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg3)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
            >
              <span style={{ display: 'block', fontSize: 11.5, fontWeight: 600 }}>{f.label}</span>
              <span style={{ display: 'block', fontSize: 10, color: 'var(--text-dimmer)', marginTop: 1 }}>{f.hint}</span>
            </button>
          ))}
          <div style={{
            fontSize: 10, color: 'var(--text-dimmer)', padding: '6px 7px 2px',
            borderTop: '1px solid var(--border)', marginTop: 4, lineHeight: 1.45,
          }}>
            {note ?? 'Images are left out — they are already in the Gallery, and inlining them would make a file no editor opens comfortably. Attachments are listed by name.'}
          </div>
        </div>
      ), hostRef.current?.closest('[role="dialog"]') ?? document.body)}
    </div>
  );
}
