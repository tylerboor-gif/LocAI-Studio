/* ── CandidateSpeeds (v6.8.7.5 Gate 10 item 5) — reading and writing speed per model, side by side ─────────────────────────
   Decision Lab › Governor › Candidates. The numbers come from the turn receipts LocAI already keeps (the launcher's insights
   summary, last 30 days): reading speed is how fast a model takes in its prompt, writing speed how fast it writes, both in
   tokens a second, the middle value of the receipts. A model whose receipts do not carry a number says so and why; nothing
   is borrowed from another model. Read once when the Candidates tab opens; nothing polls. */
import { DEFAULT_LOCAL_MODEL, LOCAL_MODEL_PROFILES, nameOf } from '../utils/tai/localModels';   // v6.8.8.9 s5 (0.4)
import { useEffect, useState } from 'react';
import { insightsSummary, type InsightsSummary, type ModelKey, type SpeedPoint } from '../utils/tai/insights/client';
import { median } from '../utils/tai/insights/verdicts';
import { Surface, SurfaceHead, Readout, ReadoutGrid } from './ui';

/* v6.8.8.9 s5 (0.4): one row per local model (its own receipts, keyed by profile; an older record is Qwen's), then Apple. */
const localRows = (): ReadonlyArray<{ key: string; local: true; name: string; noReading: string; noWriting: string }> => LOCAL_MODEL_PROFILES.map(p => ({ key: p.key, local: true as const, name: p.label, noReading: `No ${nameOf(p)} turn with a prompt-read time in the last 30 days.`, noWriting: `No ${nameOf(p)} turn reported a writing rate in the last 30 days.` }));
const MODELS: ReadonlyArray<{ key: ModelKey; name: string; noReading: string; noWriting: string }> = [
  { key: 'apple', name: 'Apple Intelligence', noReading: 'Not measured: Apple reports no prompt token count.', noWriting: 'No Apple turn with timings in the last 30 days.' },
];

export function speedLine(points: ReadonlyArray<SpeedPoint> | undefined): { value: number; n: number; estimate: boolean } | null {
  const xs = (points ?? []).filter(p => Number.isFinite(p.value) && p.value > 0);
  return xs.length ? { value: Math.round(median(xs.map(p => p.value))), n: xs.length, estimate: xs.some(p => p.estimate) } : null;
}

export function CandidateSpeeds({ load = (signal: AbortSignal) => insightsSummary('30d', signal) }: { load?: (signal: AbortSignal) => Promise<InsightsSummary> }) {
  const [summary, setSummary] = useState<InsightsSummary | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const ac = new AbortController();
    load(ac.signal).then(setSummary, e => { if (!ac.signal.aborted) setError(e instanceof Error ? e.message : String(e)); });
    return () => ac.abort();
  }, []);
  return (
    <Surface className="dl-candidate-speeds" data-candidate-speeds>
      <SurfaceHead title="Reading and writing speed" help="From the turn receipts LocAI keeps on this Mac, the last 30 days. Tokens a second, the middle value. Reading: how fast a model takes in its prompt. Writing: how fast it writes its answer." />
      {error && <p className="gp-why" data-speeds-error>Could not read the receipts: {error}</p>}
      {!summary && !error && <p className="gp-why">Reading the receipts…</p>}
      {summary && [...localRows(), ...MODELS].map(m => {
        // an older launcher keeps no per-model series: Qwen's row reads the local seat as a whole (only Qwen existed)
        const agg = 'local' in m ? (summary.localModels ? summary.localModels[m.key] : m.key === DEFAULT_LOCAL_MODEL.key ? summary.models.qwen : undefined) : summary.models[m.key as ModelKey];
        const read = speedLine(agg?.readingTokensPerSecond), write = speedLine(agg?.writingTokensPerSecond);
        return (
          <div key={m.key} data-speeds-model={m.key}>
            <h4>{m.name}</h4>
            <ReadoutGrid>
              <Readout label="Reading speed" value={read ? read.value : 'Not measured'} unit={read ? 'tokens/s' : undefined}
                hint={read ? `${read.n} turn${read.n === 1 ? '' : 's'}${read.estimate ? ' · estimate' : ''}` : m.noReading} data-speed="reading" />
              <Readout label="Writing speed" value={write ? write.value : 'Not measured'} unit={write ? 'tokens/s' : undefined}
                hint={write ? `${write.n} turn${write.n === 1 ? '' : 's'}${write.estimate ? ' · estimate' : ''}` : m.noWriting} data-speed="writing" />
            </ReadoutGrid>
          </div>
        );
      })}
      {summary && <p className="gp-why">Luna runs in the cloud: its receipts carry a whole-call time, not separate reading and writing times, so it is not shown here.</p>}
    </Surface>
  );
}
