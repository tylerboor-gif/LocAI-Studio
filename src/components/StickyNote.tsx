// ── Sticky note (v4.3) ───────────────────────────────────────────────────────
// One note per tab, floating over the canvas, always editable.
//
// Geometry is stored as PERCENTAGES of the viewport rather than pixels. A note
// dragged to the right edge of a wide window and stored at x:1400 would sit
// outside a narrower one, and there is no way to drag back something you cannot
// see. Percentages also mean it lands somewhere sensible on a different screen.
//
// Pointer events (not mouse) so a trackpad, pen and touch all work, with
// setPointerCapture so a fast drag that outruns the cursor does not drop the
// note. It never covers the composer: a bottom clamp keeps it above the bar,
// and it collapses into the settings rail when it is in the way.

import { useEffect, useRef, useState } from 'react';
import type { Note } from '../utils/notes';

const MIN_W = 180, MIN_H = 120;

interface Props {
  scope: string;
  label: string;
  note: Note | undefined;
  onChange: (patch: Partial<Note>) => void;
  /** Collapse target lives in the rail; this just flips the flag. */
  onCollapse: () => void;
  /** Discard the note entirely. Distinct from collapsing: collapse keeps the
   *  text, dismiss throws it away. Without both, the only way to remove a note
   *  was to select-all-delete and hope. */
  onDismiss: () => void;
}

export function StickyNote({ label, note, onChange, onCollapse, onDismiss }: Props) {
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [resize, setResize] = useState<{ w: number; h: number; x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(note?.text ?? '');

  // Follow the store when the tab changes, but do not fight the user's typing.
  useEffect(() => { setText(note?.text ?? ''); }, [note?.scope]);

  // Debounced write. Every keystroke hitting localStorage would serialise the
  // whole map on each character.
  useEffect(() => {
    if (text === (note?.text ?? '')) return;
    const t = window.setTimeout(() => onChange({ text }), 400);
    return () => window.clearTimeout(t);
    /* eslint-disable-next-line */
  }, [text]);

  const x = note?.x ?? 62;
  const y = note?.y ?? 16;
  const w = note?.w ?? 250;
  const h = note?.h ?? 190;

  useEffect(() => {
    if (!drag && !resize) return;
    const move = (e: PointerEvent) => {
      if (drag) {
        // Clamp inside the viewport, leaving room for the composer so the note
        // can never be parked underneath it.
        const px = ((e.clientX - drag.dx) / window.innerWidth) * 100;
        const py = ((e.clientY - drag.dy) / window.innerHeight) * 100;
        onChange({
          x: Math.min(96 - (w / window.innerWidth) * 100, Math.max(0, px)),
          y: Math.min(78, Math.max(6, py)),
        });
      } else if (resize) {
        onChange({
          w: Math.max(MIN_W, resize.w + (e.clientX - resize.x)),
          h: Math.max(MIN_H, resize.h + (e.clientY - resize.y)),
        });
      }
    };
    const up = () => { setDrag(null); setResize(null); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [drag, resize, w, onChange]);

  return (
    <div
      ref={ref}
      className="sticky-note"
      style={{ left: `${x}%`, top: `${y}%`, width: w, height: h }}
      role="complementary"
      aria-label={`Notes for ${label}`}
    >
      <div
        className="sticky-head"
        onPointerDown={e => {
          const r = ref.current?.getBoundingClientRect();
          if (!r) return;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          setDrag({ dx: e.clientX - r.left, dy: e.clientY - r.top });
        }}
      >
        <span className="sticky-grip" aria-hidden>⋮⋮</span>
        <span className="sticky-label">{label}</span>
        {note?.provenance && <span className="hub-fine" title={`${note.provenance.session} · ${new Date(note.provenance.createdAt).toLocaleString()}${note.provenance.turnId ? ` · ${note.provenance.turnId}` : ''}`}>Created by {note.provenance.createdBy}{note.provenance.turnId ? ` · turn ${note.provenance.turnId}` : ''}</span>}
        <button
          className="sticky-btn"
          onClick={onCollapse}
          title="Collapse into the settings rail"
          aria-label="Collapse note"
        >–</button>
        <button
          className="sticky-btn"
          onClick={() => { if (!text.trim() || window.confirm('Discard this note?')) onDismiss(); }}
          title="Discard this note"
          aria-label="Discard note"
        >×</button>
      </div>

      <textarea
        className="sticky-body"
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="What did you learn about this tab? e.g. doesn't handle perspective well"
        aria-label={`Note for ${label}`}
      />

      <span
        className="sticky-resize"
        aria-hidden
        onPointerDown={e => {
          e.stopPropagation();
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          setResize({ w, h, x: e.clientX, y: e.clientY });
        }}
      />
    </div>
  );
}

/** The collapsed form, shown in the settings rail. */
export function StickyWidget(
  { text, onExpand }: { text: string; onExpand: () => void },
) {
  return (
    <button className="sticky-widget" onClick={onExpand} title="Open this tab's note">
      <span className="sticky-widget-icon" aria-hidden>▤</span>
      <span className="sticky-widget-text">{text || 'Add a note for this tab'}</span>
      <span className="sticky-widget-cta" aria-hidden>↗</span>
    </button>
  );
}
