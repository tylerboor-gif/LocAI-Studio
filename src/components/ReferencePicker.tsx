import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { idbGet, idbKeys } from '../utils/idb';
import { toggleFavorite } from '../utils/stars';
import { useCollectionFiling } from './CollectionSlot';
import { type CollectionDef, loadCollections, subscribeCollections } from '../utils/collections';

// ── Reference picker (v3.3.6 E2 → v3.4 B1/B2) ────────────────────────────────
// Pick an image from a Gallery collection and drop it into a source pane.
// Selecting a member also pre-designates that collection for the next
// generation (so themed iteration files itself).
//
// v3.4: the popover is portaled to document.body with fixed positioning so
// neighbouring SourcePanels (overflow:hidden) can no longer clip it. Click-
// outside closes it.
//
// v4.10 — CollectionDef and its load/sort logic now come from
// utils/collections.ts, replacing a local copy that sorted by createdAt only
// and so never reflected a Gallery chip reorder.

interface Member {
  id: string;
  prompt: string;
  thumb: string;
  collectionIds: string[];
  starred?: boolean;
}

interface Props {
  /** Called with a data URI the source pane can display and send. */
  onPick: (dataUri: string, meta: { entryId: string; collectionId?: string }) => void;
  /** Optional label override for the trigger button. */
  label?: string;
  /** Compact trigger for tight toolbars. */
  compact?: boolean;
}

/** Starred first, otherwise untouched. A stable partition rather than a sort, so
 *  the recency order inside each group survives. */
function sortMembers(list: Member[]): Member[] {
  return [...list.filter(m => m.starred), ...list.filter(m => !m.starred)];
}

export function ReferencePicker({ onPick, label = 'From collection', compact = false }: Props) {
  const { values, onChange, refreshKey } = useCollectionFiling();
  const [open, setOpen] = useState(false);
  const [collections, setCollections] = useState<CollectionDef[]>([]);
  const [activeColl, setActiveColl] = useState<string>('');
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  // v3.6.1 B3: starred references. Stored as star:<entryId> in IDB rather than
  // localStorage so the archive backup carries them (star is a tier in
  // archiveExport). Starring is per-ENTRY and global, so a reference you rely on
  // sits at the top of every collection it belongs to.
  const [, setStarred] = useState<Set<string>>(new Set());
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const loadCollectionDefs = useCallback(async () => {
    try {
      const defs = await loadCollections();
      setCollections(defs);
      if (!activeColl && defs.length) setActiveColl(defs[0].id);
    } catch { /* archive unavailable */ }
  }, [activeColl]);

  const loadStars = useCallback(async () => {
    try {
      const keys = await idbKeys('star:');
      setStarred(new Set(keys.map(k => k.slice('star:'.length))));
    } catch { /* archive unavailable — ordering just falls back to recency */ }
  }, []);

  const toggleStar = useCallback(async (entryId: string) => {
    const { starred: now } = await toggleFavorite(entryId, activeColl || undefined);
    setStarred(prev => {
      const next = new Set(prev);
      if (now) next.add(entryId); else next.delete(entryId);
      return next;
    });
    // Unstar removes from this menu (favorites-only list).
    setMembers(prev => now
      ? sortMembers(prev.map(m => m.id === entryId ? { ...m, starred: true } : m))
      : prev.filter(m => m.id !== entryId));
  }, [activeColl]);


  const loadMembers = useCallback(async (collId: string) => {
    if (!collId) { setMembers([]); return; }
    setLoading(true);
    try {
      const keys = await idbKeys('meta:');
      const vals = await Promise.all(keys.map(k => idbGet(k)));
      // v4.7 — two passes instead of one, and the thumbnails are BATCHED.
      //
      // This used to `await idbGet` twice per member inside the loop, serialised.
      // On an archive with a few hundred entries that is a few hundred sequential
      // IndexedDB round-trips every time the popover opens or the collection
      // changes — and the metas two lines above were already using Promise.all,
      // so the file contradicted itself. Found by Kimi.
      //
      // Filtering to starred entries FIRST also means thumbnails are only read
      // for rows that will actually be shown, which on a 200-image collection
      // with 12 stars is a 94% reduction in reads on top of the batching.
      const starKeys = await idbKeys('star:');
      const starSet = new Set(starKeys.map(k => k.slice('star:'.length)));

      const candidates: Array<{ id: string; prompt: string; collectionIds: string[] }> = [];
      for (let i = 0; i < keys.length; i++) {
        const raw = vals[i];
        if (typeof raw !== 'string' || !raw) continue;
        try {
          const meta = JSON.parse(raw) as {
            id?: string; prompt?: string; collections?: string[];
          };
          const id = meta.id || keys[i].replace(/^meta:/, '');
          const colls = meta.collections ?? [];
          if (!colls.includes(collId)) continue;
          if (!starSet.has(id)) continue;
          candidates.push({ id, prompt: (meta.prompt || '').slice(0, 80), collectionIds: colls });
        } catch { /* skip corrupt */ }
      }

      const thumbs = await Promise.all(
        candidates.map(async c => (await idbGet(`thumb:${c.id}`)) || (await idbGet(`prev:${c.id}`))),
      );
      const found: Member[] = candidates
        .map((c, i) => ({ ...c, thumb: thumbs[i] }))
        .filter((c): c is Member & { thumb: string } => typeof c.thumb === 'string' && !!c.thumb)
        .map(c => ({ id: c.id, prompt: c.prompt, thumb: c.thumb, collectionIds: c.collectionIds }));
      found.reverse();
      setStarred(starSet);
      // Already filtered to starred above, so every row carries the flag.
      const favorited = found.map(m => ({ ...m, starred: true }));
      setMembers(sortMembers(favorited).slice(0, 120));
    } finally {
      setLoading(false);
    }
  }, []);

  // Position the portaled popover under the trigger, clamped to the viewport.
  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const width = 340;
    const pad = 12;
    let left = r.left;
    if (left + width > window.innerWidth - pad) left = window.innerWidth - width - pad;
    if (left < pad) left = pad;
    let top = r.bottom + 6;
    // If it would fall off the bottom, open upward.
    if (top + 380 > window.innerHeight - pad) {
      top = Math.max(pad, r.top - 380 - 6);
    }
    setPos({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    void loadCollectionDefs();
    void loadStars();
  }, [open, loadCollectionDefs, loadStars, refreshKey]);

  // v4.10.1 — this picker already refreshed on `open`, which is why it stayed
  // current when the composer's dropdown did not. Subscribing as well keeps it
  // correct even while held open during a reorder, and means every collection
  // reader now updates by the same mechanism rather than by circumstance.
  useEffect(() => subscribeCollections(() => { void loadCollectionDefs(); }), [loadCollectionDefs]);

  useEffect(() => {
    if (!open || !activeColl) return;
    void loadMembers(activeColl);
  }, [open, activeColl, loadMembers]);

  // Click-outside + Escape to close.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(false); }
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  async function pick(m: Member) {
    setLoadingId(m.id);
    try {
      const full =
        (await idbGet(`prev:${m.id}`)) ||
        (await idbGet(`out:${m.id}`)) ||
        m.thumb;
      if (typeof full !== 'string' || !full) return;

      if (activeColl && !values.includes(activeColl)) {
        onChange([...values.filter(Boolean), activeColl]);
      }

      onPick(full, { entryId: m.id, collectionId: activeColl || undefined });
      setOpen(false);
    } finally {
      setLoadingId(null);
    }
  }

  const popover = open && createPortal(
    <div
      ref={popRef}
      role="dialog"
      className="ref-picker-pop"
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        zIndex: 9000,
        width: 340,
        maxHeight: 380,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg2)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        boxShadow: '0 16px 48px rgba(0,0,0,0.22), 0 4px 12px rgba(0,0,0,0.08)',
      }}
    >
      <div style={{
        padding: '12px 14px 10px',
        borderBottom: '0.5px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <span style={{
          fontSize: 10, fontWeight: 700, color: 'var(--text-dimmer)',
          textTransform: 'uppercase', letterSpacing: '0.06em',
        }}>Reference from</span>
        <select
          value={activeColl}
          onChange={e => setActiveColl(e.target.value)}
          style={{
            flex: 1, fontSize: 12, padding: '5px 8px', borderRadius: 8,
            border: '1px solid var(--border)', background: 'var(--bg)',
            color: 'var(--text)',
          }}
        >
          {collections.length === 0 && <option value="">No collections yet</option>}
          {collections.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setOpen(false)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--text-dimmer)', fontSize: 14, padding: '2px 4px',
          }}
        >✕</button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
        {loading && (
          <div style={{ fontSize: 12, color: 'var(--text-dimmer)', padding: 16, textAlign: 'center' }}>
            Loading…
          </div>
        )}
        {!loading && members.length === 0 && (
          <div style={{ fontSize: 12, color: 'var(--text-dimmer)', padding: 16, textAlign: 'center', lineHeight: 1.5 }}>
            {/* v4.7 — this said "This collection is empty" for a collection
                holding 200 unstarred images, because since v4.3.6 loadMembers
                filters to starred entries only. That is not a wording nit: it
                told the user their data was gone. The three states are now
                distinguished. Found by Kimi. */}
            {collections.length === 0
              ? 'Create a collection in the Gallery, then drag images into it.'
              : 'Nothing starred in this collection yet. This list shows starred entries only — '
                + 'open the Gallery and star the ones you want to reach from here.'}
          </div>
        )}
        {!loading && members.length > 0 && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
          }}>
            {members.map(m => (
              <div key={m.id} style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => void pick(m)}
                  disabled={loadingId === m.id}
                  title={m.prompt || m.id}
                  className="ref-picker-thumb"
                  style={{
                    padding: 0, border: 'none', cursor: 'pointer',
                    borderRadius: 10, overflow: 'hidden',
                    background: 'var(--bg3)',
                    aspectRatio: '1',
                    width: '100%',
                    display: 'block',
                    opacity: loadingId === m.id ? 0.6 : 1,
                  }}
                >
                  <img
                    src={m.thumb}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </button>
                <button
                  type="button"
                  onClick={e => { e.stopPropagation(); void toggleStar(m.id); }}
                  // v4.7 — the tooltip described pre-v4.3.6 behaviour. Unstarring
                  // does not demote any more; toggleStar removes the entry from
                  // this list outright.
                  title={m.starred
                    ? 'Unstar — removes it from this list (the image stays in the Gallery)'
                    : 'Star — keeps this reference available here'}
                  style={{
                    position: 'absolute', top: 4, right: 4,
                    width: 22, height: 22, borderRadius: 999, border: 'none', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, lineHeight: 1, padding: 0,
                    background: m.starred ? 'rgba(245,158,11,0.92)' : 'rgba(0,0,0,0.45)',
                    color: m.starred ? '#1a1300' : '#fff',
                  }}
                >{m.starred ? '★' : '☆'}</button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{
        padding: '9px 14px',
        borderTop: '0.5px solid var(--border)',
        fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.45,
      }}>
        Picking a reference also files the next generation into this collection.
      </div>
    </div>,
    document.body,
  );

  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        ref={btnRef}
        type="button"
        className="btn btn-ghost ref-picker-trigger"
        onClick={() => setOpen(o => !o)}
        title="Fill this source from a Gallery collection"
        style={{
          fontSize: compact ? 11 : 12,
          padding: compact ? '3px 8px' : '4px 10px',
          color: 'var(--accent-text)',
          background: open ? 'var(--accent-bg)' : undefined,
        }}
      >
        ▦ {label}
      </button>
      {popover}
    </span>
  );
}
