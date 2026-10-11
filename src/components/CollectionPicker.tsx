import React, { useEffect, useState, useCallback } from 'react';
import { type CollectionDef, loadCollections, sortCollections, saveCollection, subscribeCollections } from '../utils/collections';

// ── Pre-designate a Gallery collection (v3.2.6) ──────────────────────────────
// Collection membership has always lived on the archive record, filed after the
// fact by dragging a card. This picks the destination BEFORE the generation, so
// a themed run — twenty attempts at one idea — files itself as it goes instead
// of leaving twenty cards to sort later.
//
// Definitions live at coll:<id> exactly as the Gallery writes them, so a
// collection created here shows up there and vice versa. No second source of
// truth, no migration.
//
// v4.10 — CollectionDef and its load/sort logic now come from
// utils/collections.ts. This file used to declare its own copy of both and sort
// by createdAt only, which is why dragging a chip to reorder it in the Gallery
// never showed up here — this picker never learned `order` existed.

interface Props {
  value: string;
  onChange: (id: string) => void;
  /** Bumped by the parent after a generation, to pick up collections made in the Gallery. */
  refreshKey?: number;
}

export function CollectionPicker({ value, onChange, refreshKey = 0 }: Props) {
  const [collections, setCollections] = useState<CollectionDef[]>([]);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState('');

  const load = useCallback(async () => {
    try {
      setCollections(await loadCollections());
    } catch { /* archive unavailable; the picker just stays empty */ }
  }, []);

  useEffect(() => { void load(); }, [load, refreshKey]);

  // v4.10.1 B3 — composer pages are keep-alive and never remount, so mounting
  // and `refreshKey` (bumped only after a generation) were the only two moments
  // this list ever refreshed. Reordering chips in the Gallery updated neither.
  // Subscribing means any collection change anywhere reaches every picker.
  useEffect(() => subscribeCollections(() => { void load(); }), [load]);

  async function create() {
    const name = draft.trim();
    if (!name) return;
    const def: CollectionDef = { id: crypto.randomUUID(), name, createdAt: Date.now() };
    // v4.10.1 — via saveCollection, not a raw idbPut: writing the record
    // directly skipped the change notification, so a collection created here
    // appeared in this picker and nowhere else until the next reload.
    await saveCollection(def);
    setCollections(prev => sortCollections([...prev, def]));
    onChange(def.id);
    setDraft('');
    setCreating(false);
  }

  const selectStyle: React.CSSProperties = {
    fontSize: 11.5, padding: '4px 8px', borderRadius: 8,
    border: '1px solid var(--border)', background: 'var(--bg2)',
    color: value ? 'var(--accent-text)' : 'var(--text-dim)',
    maxWidth: 190,
  };

  if (creating) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <input
          autoFocus value={draft} onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') void create(); if (e.key === 'Escape') setCreating(false); }}
          placeholder="Collection name…"
          style={{ fontSize: 11.5, padding: '4px 8px', width: 150 }} />
        <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={!draft.trim()} onClick={() => void create()}>✓</button>
        <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setCreating(false)}>✕</button>
      </span>
    );
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <select
        value={value}
        title="Every generation from this page joins this collection automatically"
        onChange={e => {
          if (e.target.value === '__new') { setCreating(true); return; }
          onChange(e.target.value);
        }}
        style={selectStyle}>
        <option value="">▦ No collection</option>
        {collections.map(c => <option key={c.id} value={c.id}>▦ {c.name}</option>)}
        <option value="__new">＋ New collection…</option>
      </select>
    </span>
  );
}
