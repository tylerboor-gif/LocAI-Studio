// ── InsightsLab.tsx (v6.8.8.11 session 5, Gate C4; Ty 12-22, locked) — Check-up › Lab: the tools behind the numbers ──
// One area at a time: the Workbench, Routing and Turns (each was a tab of Check-up), the Mac's acceptance checks and LocAI's stalls
// (they were folds inside Health), and the two memory settings only a tuner needs (they were in Memory › Storage).
import { lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Card, CardGrid, Segmented, Surface, SurfaceHead, Tabs, Toggle } from '../ui';
import { LAB_AREAS, type LabArea } from '../../utils/tai/insights/labNav';
import { memorySetBackend, memorySetProbeAging, memoryStatus, type MemoryStatus } from '../../utils/tai/memory/client';
import { NativeCapabilitiesLab } from '../NativeCapabilitiesLab';
import { AcceptancePanel, StallPanel } from '../TaiNativeRail';
import type { InsightsTabProps } from './types';

const InsightsRouting = lazy(() => import('./InsightsRouting').then(m => ({ default: m.InsightsRouting })));
const InsightsTurns = lazy(() => import('./InsightsTurns').then(m => ({ default: m.InsightsTurns })));
const InsightsWorkbench = lazy(() => import('./InsightsWorkbench').then(m => ({ default: m.InsightsWorkbench })));

/** How her memories are matched, and whether the memory probe may age its own test memory. Read when shown; nothing polls. */
export function MemoryTuning() {
  const [status, setStatus] = useState<MemoryStatus | null>(null), [said, setSaid] = useState('');
  const read = useCallback(async () => { try { const s = await memoryStatus(); if (!s?.manifest) throw new Error('LocAI answered without a memory status'); setStatus(s); } catch (e) { setSaid(`TIA memory is not reachable: ${(e as Error).message}`); } }, []);
  useEffect(() => { void read(); }, [read]);
  const act = async (f: () => Promise<unknown>, done: string) => { try { await f(); setSaid(done); } catch (e) { setSaid((e as Error).message); } await read(); };
  if (!status) return <p className="ins-gap" role="status">{said || 'Reading her memory’s settings…'}</p>;
  const embedding = status.manifest.embedding;
  return <div data-lab-memory>
    <CardGrid>
      <Card title="Match memories by" description={`${embedding?.backend === 'apple-nl' ? `Apple NaturalLanguage${embedding.model ? ` (${embedding.model})` : ''}` : embedding?.backend === 'keyword' ? 'Keywords only' : 'Browser embeddings'}${status.pending ? ` · ${status.pending} waiting to be indexed` : ''}. Changing it re-indexes every memory on this Mac.`}>
        <Segmented label="Match memories by" tabs={[{ id: 'apple-nl', label: 'Apple NaturalLanguage' }, { id: 'keyword', label: 'Keywords only' }]} value={(embedding?.backend === 'apple-nl' ? 'apple-nl' : 'keyword') as 'apple-nl' | 'keyword'}
          onChange={v => void act(() => memorySetBackend(v), 'Changed; memories are re-indexed.')} />
      </Card>
      <Card title="Memory probe ageing" control={<Toggle label="Let the memory probe age its own test memory" checked={status.probeAging !== false} showState={false} data-tai-probe-aging
          onChange={on => void act(() => memorySetProbeAging(on), on ? 'The memory probe may age its own test memory.' : 'LocAI now refuses to age a memory for the probe.')} />}
        description="The probe makes one memory of its own fade early to prove fading works; it can never touch yours. Off: LocAI refuses, and that step is reported as not run." />
    </CardGrid>
    {said && <p className="ins-fine" role="status">{said}</p>}
  </div>;
}

export function InsightsLab({ area, onArea, ...props }: InsightsTabProps & { area: LabArea; onArea: (a: LabArea) => void }) {
  const body: Record<LabArea, () => ReactNode> = {
    workbench: () => <InsightsWorkbench {...props} />, routing: () => <InsightsRouting {...props} />, turns: () => <InsightsTurns {...props} />,
    acceptance: () => <><Surface data-ins-acceptance><SurfaceHead title="Mac acceptance checks" help="What only this Mac can prove, one check at a time" /><AcceptancePanel /></Surface><Surface data-ins-health-model-tests><NativeCapabilitiesLab only="model-tests" /></Surface></>,
    stalls: () => <Surface data-ins-stalls><SurfaceHead title="Stalls" help="When LocAI's page froze for a moment, and what ran then" /><StallPanel /></Surface>,
    memory: () => <MemoryTuning />,
  };
  return <div className="ins-lab" data-ins-lab={area}>
    <Tabs label="Lab" tabs={LAB_AREAS} value={area} onChange={onArea} />
    <div className="ins-lab-body">{body[area]()}</div>
  </div>;
}
