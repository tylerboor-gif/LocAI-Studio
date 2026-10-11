import { idbGet, idbGetAll } from './idb';

export interface EditSessionNode {
  id: string;
  parentId?: string;
  sequence: number;
  timestamp: number;
  prompt: string;
  model?: string;
  aspectRatio?: string;
  imageResolution?: string;
  imageQuality?: 'auto' | 'low' | 'medium';
  referenceCollectionId?: string;
  referenceGuidance?: string;
  outputUri: string;
}

export interface EditSessionSnapshot {
  id: string;
  title: string;
  rootUri: string;
  nodes: EditSessionNode[];
}

async function valueToDataUri(value: string | Blob | ''): Promise<string> {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(value);
  });
}

async function imageTier(id: string, kind: 'output' | 'input'): Promise<string> {
  const keys = kind === 'output'
    ? [`out:${id}`, `prev:${id}`, `thumb:${id}`]
    : [`in:${id}`, `prev-in:${id}`];
  for (const key of keys) {
    const uri = await valueToDataUri(await idbGet(key));
    if (uri) return uri;
  }
  return '';
}

/**
 * Reconstructs an Edit Session entirely from the existing Gallery archive.
 * There is deliberately no separate session database: every child is an
 * ordinary image generation whose lightweight relationship metadata is enough
 * to rebuild the lineage. The first child's archived input is the root image.
 */
export async function loadEditSession(sessionId: string): Promise<EditSessionSnapshot | null> {
  if (!sessionId) return null;
  const rows = await idbGetAll('meta:');
  const metas: Array<Record<string, unknown>> = [];
  for (const row of rows) {
    if (typeof row.value !== 'string' || !row.value) continue;
    try {
      const meta = JSON.parse(row.value) as Record<string, unknown>;
      if (meta.editSessionId === sessionId) metas.push(meta);
    } catch { /* corrupt archive rows are already fail-soft everywhere else */ }
  }
  if (!metas.length) return null;
  metas.sort((a, b) => Number(a.editSequence ?? a.timestamp ?? 0) - Number(b.editSequence ?? b.timestamp ?? 0));

  const firstId = String(metas[0].id ?? '');
  const rootUri = firstId ? await imageTier(firstId, 'input') : '';
  const nodes: EditSessionNode[] = [];
  for (const meta of metas) {
    const id = String(meta.id ?? '');
    if (!id) continue;
    const outputUri = await imageTier(id, 'output');
    if (!outputUri) continue;
    nodes.push({
      id,
      parentId: typeof meta.editParentId === 'string' ? meta.editParentId : undefined,
      sequence: Number(meta.editSequence ?? nodes.length + 1),
      timestamp: Number(meta.timestamp ?? 0),
      prompt: String(meta.prompt ?? ''),
      model: typeof meta.model === 'string' ? meta.model : undefined,
      aspectRatio: typeof meta.aspectRatio === 'string' ? meta.aspectRatio : undefined,
      imageResolution: typeof meta.imageResolution === 'string' ? meta.imageResolution : undefined,
      imageQuality: meta.imageQuality === 'auto' || meta.imageQuality === 'low' || meta.imageQuality === 'medium' ? meta.imageQuality : undefined,
      referenceCollectionId: typeof meta.editReferenceCollectionId === 'string' ? meta.editReferenceCollectionId : undefined,
      referenceGuidance: typeof meta.referenceGuidance === 'string' ? meta.referenceGuidance : undefined,
      outputUri,
    });
  }
  const title = String(metas.find(m => typeof m.editSessionTitle === 'string')?.editSessionTitle ?? 'Edit session');
  return { id: sessionId, title, rootUri, nodes };
}

export async function listEditSessions(): Promise<Array<{ id: string; title: string; count: number; timestamp: number; representativeId: string }>> {
  const rows = await idbGetAll('meta:');
  const grouped = new Map<string, { id: string; title: string; count: number; timestamp: number; representativeId: string }>();
  for (const row of rows) {
    if (typeof row.value !== 'string' || !row.value) continue;
    try {
      const m = JSON.parse(row.value) as Record<string, unknown>;
      const id = typeof m.editSessionId === 'string' ? m.editSessionId : '';
      if (!id) continue;
      const ts = Number(m.timestamp ?? 0);
      const prev = grouped.get(id);
      if (!prev) grouped.set(id, {
        id,
        title: typeof m.editSessionTitle === 'string' && m.editSessionTitle ? m.editSessionTitle : 'Edit session',
        count: 1,
        timestamp: ts,
        representativeId: String(m.id ?? ''),
      });
      else {
        prev.count++;
        if (ts >= prev.timestamp) { prev.timestamp = ts; prev.representativeId = String(m.id ?? prev.representativeId); }
      }
    } catch { /* skip */ }
  }
  return [...grouped.values()].sort((a, b) => b.timestamp - a.timestamp);
}
