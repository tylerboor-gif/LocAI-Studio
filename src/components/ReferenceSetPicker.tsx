import React from 'react';
import type { CollectionDef } from '../utils/collections';
import { loadCollections, ROLE_LABELS, subscribeCollections } from '../utils/collections';

interface Props {
  value?: string;
  onChange: (id: string, def?: CollectionDef) => void;
  label?: string;
  includeNone?: boolean;
  maxMembers?: number;
}

/** Compact reader for the Reference recipes already attached to Gallery
 * Collections. It creates no new storage concept; it merely exposes the recipe
 * to consumers beyond Reference → Video. */
export function ReferenceSetPicker({ value = '', onChange, label = 'Reference Set', includeNone = true, maxMembers }: Props) {
  const [sets, setSets] = React.useState<CollectionDef[]>([]);
  const reload = React.useCallback(async () => {
    const defs = await loadCollections();
    setSets(defs.filter(c => !!c.reference && c.reference.members.length > 0));
  }, []);
  React.useEffect(() => { void reload(); return subscribeCollections(() => { void reload(); }); }, [reload]);

  const selected = sets.find(s => s.id === value);
  const tooLarge = !!selected && maxMembers != null && (selected.reference?.members.length ?? 0) > maxMembers;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 10, color: 'var(--text-dimmer)', fontWeight: 650 }}>{label}</span>
      <select value={value} onChange={e => {
        const id = e.target.value;
        onChange(id, sets.find(s => s.id === id));
      }} style={{ fontSize: 11, padding: '5px 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)' }}>
        {includeNone && <option value="">None</option>}
        {sets.length === 0 && !includeNone && <option value="">No built Reference Sets</option>}
        {sets.map(s => <option key={s.id} value={s.id}>{s.name} · {s.reference?.members.length ?? 0} refs</option>)}
      </select>
      {selected?.reference && (
        <span style={{ fontSize: 10, color: tooLarge ? 'var(--danger, #c33)' : 'var(--text-dimmer)' }}>
          {selected.reference.members.map((m, i) => `${i + 1}:${ROLE_LABELS[m.role]}`).join(' · ')}
          {tooLarge ? ` · max ${maxMembers} here` : ''}
        </span>
      )}
    </div>
  );
}
