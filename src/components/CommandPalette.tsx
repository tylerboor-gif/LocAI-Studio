// ── CommandPalette.tsx (v6.9 session 4, Gate C3) — Cmd+K: go to any space or room by typing part of its name ────────────
// The places come from the registries the top bar and the side lists are drawn from (globalNavigation.ts, nav.ts, hostBridge.ts),
// so a room that is added or renamed there is right here too. It only goes places; it never sends or starts anything.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GLOBAL_DESTINATIONS, type GlobalDestinationId } from '../globalNavigation';
import { navFor } from '../nav';
import { TIA_PAGES } from '../utils/tai/hostBridge';
import { firstLight } from '../utils/firstLight';
import { Surface, Field } from './ui';

export type PaletteTarget = { kind: 'page'; page: string } | { kind: 'destination'; id: GlobalDestinationId } | { kind: 'action'; id: 'replay-first-light' | 'toggle-focus-stage' };
export interface PaletteItem { id: string; label: string; hint?: string; target: PaletteTarget }

const places = (ids: GlobalDestinationId[]): PaletteItem[] => ids.map(id => GLOBAL_DESTINATIONS.find(d => d.id === id)!).map(d => ({ id: `to-${d.id}`, label: d.label, hint: d.title, target: { kind: 'destination', id: d.id } }));
/** Every place, in the top bar's order, then the two actions. */
export const PALETTE_ITEMS: readonly PaletteItem[] = Object.freeze([
  ...TIA_PAGES.map((p): PaletteItem => ({ id: p.page, label: `TIA ${p.label}`, hint: p.hint, target: { kind: 'page', page: p.page } })),
  ...places(['generate', 'interact', 'projects', 'roundtable']),
  ...navFor('hub').flatMap(g => g.items).filter(i => i.page.startsWith('hub')).map((i): PaletteItem => ({ id: i.page, label: `Hub · ${i.label}`, ...(i.hint ? { hint: i.hint } : {}), target: { kind: 'page', page: i.page } })),
  ...places(['gallery', 'accounts']),
  { id: 'about-locai', label: 'About LocAI', hint: 'What LocAI is, and how it chooses', target: { kind: 'page', page: 'about-locai' } },
  { id: 'replay-first-light', label: 'Replay First Light', hint: 'The film LocAI opens with', target: { kind: 'action', id: 'replay-first-light' } },
  { id: 'toggle-focus-stage', label: 'Toggle Focus stage', hint: 'TIA with or without the sidebars', target: { kind: 'action', id: 'toggle-focus-stage' } },
]);
/** Those whose name holds what he typed, wherever it is; a name that starts with it (or has a word that does) comes first. Pure. */
export function filterPalette(query: string, items: readonly PaletteItem[] = PALETTE_ITEMS): PaletteItem[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' '); if (!q) return [...items];
  const rank = (l: string) => { const n = l.toLowerCase(), i = n.indexOf(q); return i < 0 ? -1 : i === 0 ? 0 : /[\s·]/.test(n[i - 1]!) ? 1 : 2; };
  return items.map((item, i) => ({ item, i, r: rank(item.label) })).filter(x => x.r >= 0).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.item);
}
/** Cmd+K on a Mac, Ctrl+K elsewhere (on a Mac Ctrl+K cuts to the end of the line in a text box). Pure. */
export const isPaletteKey = (e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>, mac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '')): boolean =>
  e.key.toLowerCase() === 'k' && !e.altKey && !e.shiftKey && (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);

export function CommandPalette({ onPick, onClose }: { onPick: (t: PaletteTarget) => void; onClose: () => void }) {
  const [query, setQuery] = useState(''), [at, setAt] = useState(0), list = useRef<HTMLUListElement | null>(null);
  const items = useMemo(() => filterPalette(query), [query]), index = Math.min(at, items.length - 1);
  /* The keyboard goes back to where it was (read as this first draws: the box takes it on the way in), unless First Light has it now. */
  const [was] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => () => { const p = firstLight().phase; if (was?.isConnected && p !== 'gate' && p !== 'film') was.focus?.({ preventScroll: true }); }, [was]);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' }); }, [index, items]);
  const pick = (i: PaletteItem | undefined) => { if (!i) return; onClose(); onPick(i.target); };
  const step = (d: number) => { if (items.length) setAt((index + d + items.length) % items.length); };
  return createPortal(
    <div className="palette-backdrop" data-palette onMouseDown={e => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }}
      onKeyDown={e => {
        if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowDown') step(1); else if (e.key === 'ArrowUp') step(-1); else if (e.key === 'Enter') pick(items[index]);
        else if (e.key !== 'Tab') { e.stopPropagation(); return; }
        e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation?.();
      }}>
      <Surface as="div" level={1} className="palette" role="dialog" aria-modal="true" aria-label="Go to">
        <Field width="full" autoFocus value={query} onChange={e => { setQuery(e.target.value); setAt(0); }} placeholder="Go to…" spellCheck={false} autoComplete="off"
          role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list" aria-label="Go to a space or a room" aria-activedescendant={items[index] ? `palette-${items[index]!.id}` : undefined} />
        <ul ref={list} id="palette-list" role="listbox" aria-label="Places" className="palette-list">
          {items.map((i, n) => <li key={i.id} id={`palette-${i.id}`} role="option" aria-selected={n === index} className="palette-item" data-palette-item={i.id}
            onMouseMove={() => { if (n !== index) setAt(n); }} onMouseDown={e => e.preventDefault()} onClick={() => pick(i)}><span>{i.label}</span>{i.hint && <small>{i.hint}</small>}</li>)}
          {!items.length && <li className="palette-none" role="presentation">Nothing in LocAI is called that.</li>}
        </ul>
      </Surface>
    </div>, document.body);
}
