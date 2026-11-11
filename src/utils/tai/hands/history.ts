import type { ActivityEntry } from '../activity/client';

/** A view over immutable receipts, including pre-run-card simulation records. */
export function handsRunKey(entry: ActivityEntry): string | null {
  if (entry.method === 'macos-accessibility' && entry.evidence?.simulation === true && entry.capabilityId.startsWith('hands.native.') && typeof entry.evidence.taskId === 'string') return entry.evidence.taskId;
  if (entry.method !== 'simulation' || entry.evidence?.simulation !== true || entry.capabilityId !== 'hands.fixture.commit') return null;
  if (typeof entry.evidence.taskId === 'string' && entry.evidence.taskId) return entry.evidence.taskId;
  const action = entry.evidence.actionId;
  return typeof action === 'string' && action.startsWith('hands-fixture:') ? action.split(':')[1] || null : null;
}
export function groupHandsHistory(entries: ActivityEntry[]) {
  const groups = new Map<string, { id: string; run: string | null; entries: ActivityEntry[] }>();
  for (const entry of entries) {
    const run = handsRunKey(entry), id = run ? `hands-run:${run}` : entry.id;
    const group = groups.get(id) ?? { id, run, entries: [] };
    if (!group.entries.some(e => e.id === entry.id)) group.entries.push(entry);
    groups.set(id, group);
  }
  return [...groups.values()].map(g => ({ ...g, entries: g.entries.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)) }))
    .sort((a, b) => b.entries.at(-1)!.createdAt - a.entries.at(-1)!.createdAt);
}
