// ── TelemetryData.tsx (v6.8.7.2 D7) — "Data on this Mac": how long turn records are kept, export, and clear ──
// Built from the shared blocks: Select for retention, a confirm step made of a Surface and two Buttons (no browser confirm()).
// Reads the retention once when opened; changes and clears happen only on Ty's click.
import { useEffect, useState } from 'react';
import { Button, ButtonRow, SettingRow, Select, Surface } from '../ui';
import { clearTelemetry, downloadTelemetryExport, setTelemetryRetention, telemetryRetention } from '../../utils/tai/telemetry/client';

type Pending = 'turns' | 'bench' | null;
const KEEP = [30, 90, 180, 365];
const CONFIRM: Record<'turns' | 'bench', { ask: string; go: string }> = {
  turns: { ask: 'This deletes every turn record on this Mac: what you asked, what TIA answered, and the timings. It cannot be undone.', go: 'Delete turn records' },
  bench: { ask: 'This deletes every benchmark run kept on this Mac. It cannot be undone.', go: 'Delete benchmark data' },
};

export function TelemetryData() {
  const [days, setDays] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<Pending>(null);
  useEffect(() => { let live = true; telemetryRetention().then(r => { if (live) setDays(r.days); }).catch(e => { if (live) setNote(String((e as Error).message ?? e)); }); return () => { live = false; }; }, []);
  const stamp = new Date().toISOString().slice(0, 10);
  const act = (fn: () => Promise<unknown>, done: string) => { setPending(null); return fn().then(() => setNote(done)).catch(e => setNote(String((e as Error).message ?? e))); };
  const options = [...new Set([...KEEP, ...(days != null ? [days] : [])])].sort((a, b) => a - b).map(d => ({ value: String(d), label: `${d} days` }));
  return (
    <div className="ins-data" data-telemetry-data>
      <p className="ins-fine">Turn records keep the full prompt and reply text on this Mac only. Raw audio is never stored.</p>
      <SettingRow label="Keep turn records for" help="Older records are deleted automatically."
        control={<Select label="Keep turn records for" value={days == null ? '' : String(days)} options={days == null ? [{ value: '', label: 'Reading…' }] : options} disabled={days == null}
          onChange={v => { const d = Number(v); void act(() => setTelemetryRetention(d).then(r => setDays(r.days)), `Keeping turn records for ${d} days.`); }} />} />
      <ButtonRow>
        <Button onClick={() => void act(() => downloadTelemetryExport('turns', 'json', `locai-tai-turns-${stamp}.json`), 'Turn records saved (JSON).')}>Export turns (JSON)</Button>
        <Button onClick={() => void act(() => downloadTelemetryExport('turns', 'csv', `locai-tai-turns-${stamp}.csv`), 'Turn records saved (CSV).')}>Export turns (CSV)</Button>
        <Button onClick={() => void act(() => downloadTelemetryExport('bench', 'csv', `locai-tai-bench-${stamp}.csv`), 'Benchmark runs saved (CSV).')}>Export benchmarks (CSV)</Button>
        <Button onClick={() => void act(() => downloadTelemetryExport('checkup', 'csv', `locai-tai-checkups-${stamp}.csv`), 'Check-up results saved (CSV).')} data-export-checkups>Export check-up results (CSV)</Button>
      </ButtonRow>
      <ButtonRow>
        <Button variant="danger" onClick={() => setPending('bench')} data-clear-bench>Clear benchmark data</Button>
        <Button variant="danger" onClick={() => setPending('turns')} data-clear-turns>Clear turn records</Button>
      </ButtonRow>
      {pending && (
        <Surface level={2} role="alertdialog" aria-label="Confirm deleting" data-clear-confirm={pending}>
          <p>{CONFIRM[pending].ask}</p>
          <ButtonRow>
            <Button variant="danger" onClick={() => void act(() => clearTelemetry(pending), pending === 'turns' ? 'Turn records deleted.' : 'Benchmark data deleted.')} data-clear-confirm-go>{CONFIRM[pending].go}</Button>
            <Button variant="quiet" onClick={() => setPending(null)} data-clear-confirm-cancel>Keep them</Button>
          </ButtonRow>
        </Surface>
      )}
      {note && <p className="ins-fine" role="status" data-telemetry-note>{note}</p>}
    </div>
  );
}
