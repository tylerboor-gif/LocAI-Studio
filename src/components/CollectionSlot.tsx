import React, { createContext, useContext } from 'react';
import { CollectionPicker } from './CollectionPicker';

// ── Where a generation gets filed (v3.3.5.1 E1: supports multiple) ───────────

interface Ctx { values: string[]; onChange: (v: string[]) => void; refreshKey: number }
const CollectionCtx = createContext<Ctx>({ values: [], onChange: () => {}, refreshKey: 0 });

export function CollectionProvider({ values, onChange, refreshKey, children }: Ctx & { children: React.ReactNode }) {
  const ctx = React.useMemo(() => ({ values, onChange, refreshKey }), [values, onChange, refreshKey]);
  return <CollectionCtx.Provider value={ctx}>{children}</CollectionCtx.Provider>;
}

/** Read/write the current tab's pre-designated collections from any child
 *  (ReferencePicker uses this to auto-file when a reference is taken from a
 *  collection). */
export function useCollectionFiling() {
  return useContext(CollectionCtx);
}

function CollectionHandle({ multiple }: { multiple: boolean }) {
  return multiple ? (
    <span
      aria-hidden
      title="Drag to reorder — the first collection is the primary one"
      style={{ color: 'var(--text-dimmer)', fontSize: 9, letterSpacing: -1, cursor: 'grab' }}
    >⠿</span>
  ) : null;
}

/** Keyboard equivalent, so reordering is not mouse-only. */
function CollectionNudge({ i, values, move }: { i: number; values: string[]; move: (from: number, to: number) => void }) {
  return values.length > 1 ? (
    <button
      onClick={() => move(i, Math.max(0, i - 1))}
      disabled={i === 0}
      aria-label={`Move ${values[i] || 'collection'} earlier`}
      title="Move earlier"
      style={{
        background: 'none', border: 'none', fontSize: 9, padding: '0 1px',
        color: i === 0 ? 'transparent' : 'var(--text-dimmer)',
        cursor: i === 0 ? 'default' : 'pointer',
      }}
    >◂</button>
  ) : null;
}


/** Drop this under any prompt field. Shows the primary collection picker plus
 *  a + button to add more. No props — reads the shared context. */
export function CollectionSlot({ compact = false }: { compact?: boolean }) {
  const { values, onChange, refreshKey } = useContext(CollectionCtx);
  // v4.6 — drag to reorder.
  //
  // `values` is already an ordered string[] and ReferencePicker reads the SAME
  // array from this context, so order propagates to the References dropdown for
  // free — there is nothing to persist separately and nothing to keep in sync.
  // Native HTML5 drag-and-drop rather than a library: five chips do not justify
  // a dependency, and dragging a chip is exactly what the API was designed for.
  const [dragFrom, setDragFrom] = React.useState<number | null>(null);
  const [dragOver, setDragOver] = React.useState<number | null>(null);

  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0) return;
    const next = [...values];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next.filter(Boolean));
  };

  /** Shared drag wiring. Keyboard users get the arrow buttons instead — drag
   *  events are mouse-only, and a reorder you can only do with a mouse is not
   *  a reorder everyone can do. */
  const dragProps = (i: number) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      setDragFrom(i);
      e.dataTransfer.effectAllowed = 'move';
      // Firefox refuses to start a drag without payload.
      e.dataTransfer.setData('text/plain', String(i));
    },
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setDragOver(i); },
    onDragLeave: () => setDragOver(o => (o === i ? null : o)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragFrom !== null) move(dragFrom, i);
      setDragFrom(null); setDragOver(null);
    },
    onDragEnd: () => { setDragFrom(null); setDragOver(null); },
    style: {
      display: 'inline-flex', alignItems: 'center', gap: 2,
      borderRadius: 6, padding: '1px 2px',
      cursor: values.length > 1 ? 'grab' : 'default',
      opacity: dragFrom === i ? 0.4 : 1,
      outline: dragOver === i && dragFrom !== null && dragFrom !== i
        ? '2px solid var(--accent)' : '2px solid transparent',
      outlineOffset: 1,
      transition: 'opacity .12s ease, outline-color .12s ease',
    } as React.CSSProperties,
  });

  const primary = values[0] ?? '';
  const extras = values.slice(1);
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      fontSize: 10.5, color: 'var(--text-dimmer)', flexShrink: 0, flexWrap: 'wrap',
    }}>
      {!compact && <span>File into</span>}
      <span {...dragProps(0)}>
        <CollectionHandle multiple={values.length>1}/>
        <CollectionPicker value={primary} onChange={v => onChange([v, ...extras].filter(Boolean))} refreshKey={refreshKey} />
      </span>
      {extras.map((ex, i) => (
        <span key={i} {...dragProps(i + 1)}>
          <CollectionNudge i={i+1} values={values} move={move}/>
          <CollectionHandle multiple={values.length>1}/>
          <CollectionPicker value={ex} onChange={v => {
            const next = [...values];
            if (v) next[i + 1] = v; else next.splice(i + 1, 1);
            onChange(next.filter(Boolean));
          }} refreshKey={refreshKey} />
          <button onClick={() => onChange(values.filter((_, j) => j !== i + 1))}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dimmer)', fontSize: 11, padding: '0 2px' }}
            title="Remove this collection">✕</button>
        </span>
      ))}
      {primary && (
        <button onClick={() => onChange([...values, ''])}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-text)', fontSize: 12, padding: '0 4px', fontWeight: 700 }}
          title="File into another collection too">+</button>
      )}
    </span>
  );
}
