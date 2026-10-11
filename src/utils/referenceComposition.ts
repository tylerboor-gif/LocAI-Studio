import type { CollectionDef, ReferenceSpec } from './collections';

/** Selection order is provider order. Never truncate; destinations validate. */
export function composeReferenceSets(sets: CollectionDef[], manualVoices: string[] = []) {
  const members = new Map<string, ReferenceSpec['members'][number]>();
  const inherited = new Set<string>();
  for (const set of sets) {
    for (const member of set.reference?.members ?? []) {
      if (!members.has(member.entryId)) members.set(member.entryId, member);
    }
    for (const id of set.reference?.voiceIds ?? []) inherited.add(id);
  }
  const voiceIds = [...new Set([...inherited, ...manualVoices])];
  const spec: ReferenceSpec = { members: [...members.values()], voiceIds, remoteCache: false, builtAt: 0, revision: 0 };
  return { spec, inherited: [...inherited], voiceIds,
    provenance: sets.map(s => ({ id: s.id, name: s.name, members: s.reference?.members.map(({ entryId, role, note }) => ({ entryId, role, note })) ?? [], voiceIds: s.reference?.voiceIds ?? [] })),
    bindings: voiceIds.map((voiceId, i) => ({ voiceId, tag: `AUDIO_${i}`, inherited: inherited.has(voiceId) })),
    capacityError: members.size > 7 ? 'At most 7 distinct reference images; remove a Set.' : voiceIds.length > 3 ? 'At most 3 distinct voices shared by Sets and manual selections.' : '',
  };
}
