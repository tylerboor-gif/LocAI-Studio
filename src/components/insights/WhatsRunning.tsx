// ── WhatsRunning.tsx (v6.8.7.4 Gate 5) — Health's "What's running" card and its one setting ──
// What the Mac is doing right now: memory, swap, disk, power, heat, and (only when Ty allows it) the apps using the most
// memory and processor. Read once when Health is shown and again on "Read again"; no timer. Built from the shared blocks.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Readout, ReadoutGrid, SettingRow, Surface, SurfaceHead, Toggle } from '../ui';
import { macReading, standingPrefsGet, standingPrefsSave, type MacApp, type MacReading } from '../../utils/tai/standing/client';
import { Gap } from './parts';

/** 3.1 GB, 640 MB. */
export function bytesWords(b: number | null | undefined): string {
  if (b == null || !Number.isFinite(b)) return '—';
  if (b >= 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  return `${Math.max(0, Math.round(b / 1e6))} MB`;
}
const HEAT: Record<string, string> = { nominal: 'Cool', fair: 'Warm', serious: 'Hot', critical: 'Very hot' };
const PRESSURE: Record<string, string> = { normal: 'Normal', warning: 'Tight', critical: 'Critical' };
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
export function powerWords(p: MacReading['power'], low: boolean | null): { value: string; hint?: string } {
  const lp = low ? 'Low Power Mode is on' : undefined;
  if (p.source === 'battery') return { value: p.batteryPercent == null ? 'Battery' : `Battery ${Math.round(p.batteryPercent)}%`, hint: lp };
  if (p.source === 'ac') return { value: 'Plugged in', hint: [p.batteryPercent != null ? `Battery ${Math.round(p.batteryPercent)}%${p.charging ? ', charging' : ''}` : null, lp].filter(Boolean).join(' · ') || undefined };
  return { value: 'Not known', hint: lp };
}
const row = (a: MacApp, n: number, kind: 'mem' | 'cpu') => (
  <li key={`${kind}-${n}`} data-wr-app={kind}>
    {a.name ?? 'An app'}{a.ours ? <span className="ins-fine"> · part of LocAI</span> : null}: {kind === 'mem' ? bytesWords(a.bytes) : `${Math.round(a.percent ?? 0)}%`}
  </li>
);

export interface WhatsRunning { card: ReactNode; setting: ReactNode }
/** The card and its setting share one state, so the Health page can place them in its two columns. */
export function useWhatsRunning(visible: boolean): WhatsRunning {
  const [reads, setReads] = useState(0);
  const [reading, setReading] = useState<MacReading | null>(null), [failed, setFailed] = useState(false);
  const [seeApps, setSeeApps] = useState<boolean | null>(null), [saveNote, setSaveNote] = useState<string | null>(null);
  const ac = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!visible) return;
    let live = true;
    standingPrefsGet().then(p => { if (live) setSeeApps(p.seeApps !== false); }, () => undefined);
    return () => { live = false; };
  }, [visible]);
  useEffect(() => {
    if (!visible) return;
    const c = new AbortController(); ac.current = c;
    macReading(c.signal).then(r => { if (!c.signal.aborted) { setReading(r); setFailed(false); } }, () => { if (!c.signal.aborted) setFailed(true); });
    return () => c.abort();
  }, [visible, reads]);
  const again = useCallback(() => setReads(n => n + 1), []);
  const save = (next: boolean) => {
    const was = seeApps; setSeeApps(next); setSaveNote(null);
    standingPrefsSave({ seeApps: next }).then(p => { setSeeApps(p.seeApps !== false); setReads(n => n + 1); }, () => { setSeeApps(was); setSaveNote('Couldn’t save that just now.'); });
  };

  const showApps = !!reading && reading.seeApps !== false && seeApps !== false;
  const head = <SurfaceHead title="What's running" help="What this Mac is doing right now" actions={<Button variant="quiet" size="sm" onClick={again} data-wr-again>Read again</Button>} />;
  const fine = <p className="ins-fine" data-wr-honest>Read on this Mac only. Nothing here leaves this Mac.</p>;
  let body: ReactNode;
  if (failed && !reading) body = <Gap>Couldn’t read this Mac just now.</Gap>;
  else if (!reading) body = <Gap>Reading this Mac…</Gap>;
  else {
    const power = powerWords(reading.power, reading.lowPowerMode);
    const swapHint = reading.swapTotalBytes ? `of ${bytesWords(reading.swapTotalBytes)}` : undefined;
    body = (
      <>
        {failed && <Gap>Couldn’t read this Mac just now.</Gap>}
        <ReadoutGrid>
          <Readout data-wr-measure="memory" label="Memory pressure" value={PRESSURE[reading.memoryPressure] ?? cap(reading.memoryPressure)} tone={reading.memoryPressure === 'critical' ? 'bad' : reading.memoryPressure === 'warning' ? 'warn' : undefined}
            hint={reading.availableMemBytes != null && reading.totalMemBytes ? `${bytesWords(reading.availableMemBytes)} of ${bytesWords(reading.totalMemBytes)} available` : undefined} />
          <Readout data-wr-measure="swap" label="Swap in use" value={bytesWords(reading.swapUsedBytes)} hint={swapHint} />
          <Readout data-wr-measure="disk" label="Free disk" value={bytesWords(reading.freeDiskBytes)} />
          <Readout data-wr-measure="power" label="Power" value={power.value} hint={power.hint} />
          <Readout data-wr-measure="heat" label="Heat" value={HEAT[reading.thermalState] ?? cap(reading.thermalState)} tone={reading.thermalState === 'serious' || reading.thermalState === 'critical' ? 'bad' : reading.thermalState === 'fair' ? 'warn' : undefined} />
        </ReadoutGrid>
        {showApps ? (
          <div data-wr-apps>
            <h4 className="ins-sub">Most memory</h4>
            <ul className="ins-feels-waits">{reading.topByMemory.slice(0, 5).map((a, i) => row(a, i, 'mem'))}</ul>
            <h4 className="ins-sub">Most processor</h4>
            <ul className="ins-feels-waits">{reading.topByCpu.slice(0, 5).map((a, i) => row(a, i, 'cpu'))}</ul>
          </div>
        ) : <p className="ins-fine" data-wr-hidden>App names are hidden (Let TIA see which apps are running is off).</p>}
      </>
    );
  }
  const card = <Surface data-wr-card>{head}{body}{fine}</Surface>;
  const setting = (
    <Surface data-wr-setting>
      <SettingRow label="Let TIA see which apps are running" help="TIA can name the apps using the most memory and processor, and offer to quit one (she always asks first)."
        control={<Toggle label="Let TIA see which apps are running" checked={seeApps !== false} disabled={seeApps === null} onChange={save} data-wr-see-apps />} />
      {saveNote && <p className="ins-fine is-bad" role="status">{saveNote}</p>}
    </Surface>
  );
  return { card, setting };
}
