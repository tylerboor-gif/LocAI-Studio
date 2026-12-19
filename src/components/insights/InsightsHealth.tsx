// ── InsightsHealth (v6.8.7.2 D4) — "Is the Mac coping?" ──
// Main column: the four meters now, speed per model, memory and heat over time with model turns marked, and the
// check-ups saved on this Mac. Side column: what LocAI itself is running, Apple Intelligence, the native apps and Senses.
// Live values refresh once a second ONLY while this tab is visible: the timer is cleared the moment it is hidden or
// unmounted. Everything else is read once when the tab becomes visible. Nothing here starts work without Ty's click.
import { seatedName, localNameOfKey, localModelOf } from '../../utils/tai/localModels';   // v6.8.8.9 s5 (0.3)
import { FeelsFastCard } from './FeelsFast';
import { SleepHealth } from '../SleepHealth';
import { useWhatsRunning } from './WhatsRunning';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { PccQuotaLine } from '../PccQuotaLine';
import { NativeCapabilitiesLab } from '../NativeCapabilitiesLab';
import { PrivateCloudToday } from '../PrivateCloudToday';
import { PrivateCloudUse } from '../PrivateCloudUse';
import { MacReadScoreLine } from '../MacReadScore';
import { Button, ButtonRow, DetailPill, Legend, PageColumns, Readout, ReadoutGrid, Surface, SurfaceHead, Trend, Verdict as VerdictBlock, type VerdictLevel } from '../ui';
import { getStallSnapshot, startStallMonitor, subscribeStalls } from '../../utils/perf/stallMonitor';
import { liveHealth, type HardwareSample, type InsightsSummary, type ModelKey, type ProcessReading } from '../../utils/tai/insights/client';
import { contextFlags, macNowView, MODEL_NAMES, speedView } from '../../utils/tai/insights/view';
import { nativeStatus, type NativeStatus } from '../../utils/tai/nativeClient';
import { requestTestLabView } from '../../utils/tai/hostBridge';
import { AcceptancePanel, NativeAppsPanel, StallPanel } from '../TaiNativeRail';
import { TaiPerfPanel } from '../TaiPerfPanel';
import { recentStalls } from './InsightsOverview';
import { Gap, VerdictLine, VerdictMeter, WhatThisMeans, ago } from './parts';
import type { InsightsTabProps, ModelChoice } from './types';
import { TeachHer } from './TeachHer';
import { BrainRows, ALL_BRAINS } from './BrainRows';
import { brainList } from '../../utils/tai/brains/brainList';

export const LIVE_EVERY_MS = 1000;

// ── probe receipts (read only; the launcher's /tai/insights/receipts) ──
export interface ProbeReceiptRow { stage: string; at: number; valid: boolean; pass: number; fail: number; notRun: number; failing: Array<{ id: string; title: string; code: string | null }> }
export async function fetchProbeReceipts(signal?: AbortSignal, limit = 5): Promise<ProbeReceiptRow[]> {
  const r = await fetch(`/launcher/tai/insights/receipts?limit=${limit}`, { headers: { 'X-LocAI-Client': 'locai-app' }, signal });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as { error?: string }).error ?? `LocAI answered ${r.status}.`);
  return (body as { receipts?: ProbeReceiptRow[] }).receipts ?? [];
}
/** The words for a receipt: counts only. */
export function receiptWords(r: Pick<ProbeReceiptRow, 'pass' | 'fail' | 'notRun' | 'valid'>): { level: VerdictLevel; label: string } {
  if (r.fail > 0) return { level: 'struggling', label: `${r.fail} failed` };
  if (r.notRun > 0) return { level: 'ok', label: `${r.notRun} not run` };
  if (!r.valid) return { level: 'ok', label: 'Not trusted' };
  return { level: 'good', label: 'All passed' };
}

// ── small helpers ──
const gb = (bytes: number | null | undefined) => (bytes == null ? null : bytes < 5e7 ? 'under 0.1 GB' : `${(bytes / 1e9).toFixed(1)} GB`);
const PROCESSES: ReadonlyArray<readonly [keyof NonNullable<HardwareSample['processes']>, string]> = [['qwen', `${seatedName()} (local model)`], ['voice', 'LocAI Voice'], ['senses', 'LocAI Senses'], ['browser', 'LocAI Browser']];
const fixed = (n: number) => String(Math.round(n * 10) / 10);
const sum = (xs: number[], unit: string, noun: string) => {
  if (!xs.length) return `No ${noun} in this period.`;
  const sorted = [...xs].sort((a, b) => a - b), mid = sorted[Math.floor(sorted.length / 2)];
  return `${xs.length} ${noun}: from ${fixed(xs[0])} to ${fixed(xs[xs.length - 1])} ${unit}, middle ${fixed(mid)} ${unit}.`;
};

/** Content mounted only after it is first opened, so reading starts when Ty opens it. */
function LazyDisclosure({ title, hint, children, ...rest }: { title: string; hint?: string; children: ReactNode; 'data-ins-acceptance'?: boolean; 'data-ins-speed-pass'?: boolean }) {
  return <DetailPill title={title} hint={hint} {...rest}>{children}</DetailPill>;
}

// ── memory and heat over time, with model turns marked ──
const LANES = [
  { id: 'memory', label: 'Memory', levels: { normal: 0, warning: 1, critical: 2 } as Record<string, number>, words: ['normal', 'tight', 'critical'] },
  { id: 'heat', label: 'Heat', levels: { nominal: 0, fair: 1, serious: 2, critical: 2 } as Record<string, number>, words: ['cool', 'warm', 'hot'] },
] as const;
export function laneSummary(samples: readonly HardwareSample[], lane: (typeof LANES)[number]): string {
  const key = lane.id === 'memory' ? 'memoryPressure' : 'thermalState';
  const known = samples.filter(s => s[key] in lane.levels);
  if (!known.length) return `${lane.label}: not measured in this period.`;
  const counts = lane.words.map((w, i) => `${w} ${known.filter(s => lane.levels[s[key]] === i).length}`);
  return `${lane.label}, ${known.length} readings: ${counts.join(', ')}.`;
}
const deskRunRate = (runs: ReadonlyArray<{ rates: number[] }>) => {
  const all = runs.flatMap(r => r.rates).sort((a, b) => a - b);
  return all.length ? `, about ${Math.round(all[all.length >> 1]!)} frames analysed a second` : '';
};
export function OverTime({ summary, models }: { summary: InsightsSummary; models: ModelKey[] }) {
  const samples = useMemo(() => summary.hardware.filter(s => s.at >= summary.since).sort((a, b) => a.at - b.at), [summary]);
  const turns = useMemo(() => models.flatMap(m => {
    const at = new Set<number>(); for (const p of [...summary.models[m].firstWordsMs, ...summary.models[m].wholeTurnMs]) if (p.at >= summary.since) at.add(p.at);
    return [...at].map(t => ({ at: t, model: m }));
  }), [summary, models]);
  // v6.8.7.4 D0: a Desk Lab run (its five-second readings share a run id) is marked as a band behind the rows.
  const deskRuns = useMemo(() => {
    const by = new Map<string, { from: number; to: number; n: number; rates: number[] }>();
    for (const s of samples) if (s.source === 'desk-lab' && s.refId) {
      const r = by.get(s.refId) ?? { from: s.at, to: s.at, n: 0, rates: [] };
      r.from = Math.min(r.from, s.at); r.to = Math.max(r.to, s.at); r.n++; if (typeof s.analysisPerSecond === 'number') r.rates.push(s.analysisPerSecond);
      by.set(s.refId, r);
    }
    return [...by.values()];
  }, [samples]);
  if (samples.length < 2) return <Gap>Not enough readings yet. LocAI saves a reading of the Mac each time you use TIA, so this fills in as you go.</Gap>;
  const t0 = Math.min(summary.since, samples[0].at), t1 = Math.max(summary.generatedAt, samples[samples.length - 1].at), span = Math.max(1, t1 - t0);
  const W = 600, LH = 44, pad = 6, x = (t: number) => pad + ((t - t0) / span) * (W - 2 * pad);
  const H = LANES.length * LH + 22;
  const anyCritical = LANES.some(lane => samples.some(s => lane.levels[lane.id === 'memory' ? s.memoryPressure : s.thermalState] === 2));
  const text = [...LANES.map(l => laneSummary(samples, l)), `${turns.length} model turn${turns.length === 1 ? '' : 's'} marked.`,
    ...(deskRuns.length ? [`${deskRuns.length} Desk Lab run${deskRuns.length === 1 ? '' : 's'} marked (${deskRuns.reduce((n, r) => n + r.n, 0)} readings${deskRunRate(deskRuns)}).`] : [])].join(' ');
  return (
    <div className="ins-overtime" data-ins-overtime>
      <svg viewBox={`0 0 ${W} ${H}`} className="ins-overtime-svg" role="img" aria-label={text} preserveAspectRatio="none" focusable="false">
        <g className="ins-ot-runs" data-ins-desk-runs>
          {deskRuns.map(r => <rect key={r.from} x={x(r.from)} y={0} width={Math.max(2, x(r.to) - x(r.from))} height={LANES.length * LH} className="ins-ot-run" data-series="desk-lab" />)}
        </g>
        {LANES.map((lane, li) => {
          const key = lane.id === 'memory' ? 'memoryPressure' : 'thermalState';
          const known = samples.filter(s => s[key] in lane.levels);
          const y = (lvl: number) => li * LH + LH - pad - (lvl / 2) * (LH - 2 * pad);
          const d = known.map((s, i) => { const lv = lane.levels[s[key]]; return `${i ? `H${x(s.at).toFixed(1)}V` : 'M'}${i ? '' : x(s.at).toFixed(1) + ' '}${y(lv).toFixed(1)}`; }).join('');
          return (
            <g key={lane.id} className={`ins-ot-lane is-${lane.id}`} data-ins-lane={lane.id} data-series={lane.id}>
              <line x1={pad} x2={W - pad} y1={li * LH + LH - pad} y2={li * LH + LH - pad} className="ins-ot-base" />
              {d && <path d={d} className="ins-ot-line" fill="none" vectorEffect="non-scaling-stroke" />}
              {known.map(s => <circle key={s.at} cx={x(s.at)} cy={y(lane.levels[s[key]])} r="2" className={`ins-ot-dot is-level-${lane.levels[s[key]]}`} data-series={lane.levels[s[key]] === 2 ? 'critical' : undefined} />)}
            </g>
          );
        })}
        <g className="ins-ot-turns" data-ins-turn-marks>
          {turns.map(t => t.model === 'apple'
            ? <circle key={`a${t.at}`} cx={x(t.at)} cy={LANES.length * LH + 10} r="3" className="ins-ot-turn is-apple" data-series="turns-apple" />
            : <rect key={`q${t.at}`} x={x(t.at) - 3} y={LANES.length * LH + 7} width="6" height="6" transform={`rotate(45 ${x(t.at)} ${LANES.length * LH + 10})`} className="ins-ot-turn is-qwen" data-series="turns-qwen" />)}
        </g>
      </svg>
      <Legend label="How to read this chart" data-ins-overtime-legend items={[
        { id: 'memory', mark: 'line', tone: 'accent', label: 'Memory (top row): normal, tight or critical' },
        { id: 'heat', mark: 'line', tone: 'amber', label: 'Heat (bottom row): cool, warm or hot' },
        ...(anyCritical ? [{ id: 'critical', mark: 'dot' as const, tone: 'red' as const, label: 'A critical reading: memory critical or the Mac hot' }] : []),
        ...(deskRuns.length ? [{ id: 'desk-lab', mark: 'square' as const, tone: 'neutral' as const, label: 'The Desk Lab was running (shaded)' }] : []),
        ...models.map(m => ({ id: `turns-${m}`, mark: m === 'apple' ? 'dot' as const : 'diamond' as const, tone: m === 'apple' ? 'text' as const : 'green' as const, label: `${MODEL_NAMES[m]} turns (marks along the bottom)` })),
      ]} />
      <p className="ins-fine">Higher in a row means more strain.</p>
      <p className="ins-fine" data-ins-overtime-text>{text}</p>
    </div>
  );
}

// ── the tab ──
export function InsightsHealth({ summary, error, model, range, visible, context, brains: given, brain = ALL_BRAINS, checkRun }: InsightsTabProps) {
  const brains = useMemo(() => given ?? brainList(), [given]);
  // v6.8.8.9 s9 (B1): a local model picked on the Check-up shows its own speed alone; a brain with no speed record (the
  // private cloud, Cloud Pro, a paid brain, a realtime voice) is a row with its turns, or its name alone.
  const pickedLocal = brain.startsWith('local:') ? brain.slice(6) : null;
  const whats = useWhatsRunning(visible);
  const [focus, setFocus] = useState<ModelChoice>(context?.model ?? model);
  useEffect(() => { setFocus(model); }, [model]);
  useEffect(() => { if (context?.model) setFocus(context.model); }, [context]);

  // Live reading: once a second, only while visible. One request at a time; the timer and any request in flight stop when hidden.
  const [live, setLive] = useState<HardwareSample | null>(null);
  useEffect(() => {
    if (!visible) return;
    startStallMonitor();
    const ac = new AbortController(); let busy = false;
    const read = () => { if (busy || ac.signal.aborted) return; busy = true; liveHealth(ac.signal).then(s => { if (!ac.signal.aborted) setLive(s); }).catch(() => undefined).finally(() => { busy = false; }); };
    read();
    const timer = setInterval(read, LIVE_EVERY_MS);
    return () => { clearInterval(timer); ac.abort(); };
  }, [visible]);
  useSyncExternalStore(subscribeStalls, getStallSnapshot);

  // Read once each time the tab opens: the saved check-up receipts and LocAI Senses' status.
  const [receipts, setReceipts] = useState<ProbeReceiptRow[] | null>(null);
  const [receiptsError, setReceiptsError] = useState<string | null>(null);
  const [native, setNative] = useState<NativeStatus | null>(null);
  const [nativeError, setNativeError] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const ac = new AbortController();
    fetchProbeReceipts(ac.signal).then(r => { setReceipts(r); setReceiptsError(null); }).catch(e => { if (!ac.signal.aborted) setReceiptsError(String(e?.message ?? e)); });
    nativeStatus().then(s => { if (!ac.signal.aborted) { setNative(s); setNativeError(null); } }).catch(e => { if (!ac.signal.aborted) setNativeError(String(e?.message ?? e)); });
    return () => ac.abort();
  }, [visible, reads]);

  const sample = live ?? summary?.hardware[summary.hardware.length - 1] ?? null;
  const flags = useMemo(() => contextFlags(sample), [sample]);
  const mac = macNowView(sample, recentStalls(), flags);
  const shown: ModelKey[] = brain === 'apple' ? ['apple'] : pickedLocal ? ['qwen'] : brain !== ALL_BRAINS ? [] : focus === 'both' ? ['apple', 'qwen'] : [focus];
  const speeds = useMemo(() => (summary ? Object.fromEntries((['apple', 'qwen'] as const).map(m => [m, speedView(summary, m, flags)])) as Record<ModelKey, ReturnType<typeof speedView>> : null), [summary, flags]);
  /* v6.8.8.9 s5 (0.4): the local seat's speed is one series per local model, each in its tint (an older launcher: the deep
     seat as a whole). */
  const localSeries = useMemo(() => (summary?.localModels ? Object.entries(summary.localModels).filter(([, a]) => a.turns > 0 || a.firstWordsMs.length > 0).map(([key, a]) => ({ key, name: localNameOfKey(key), tint: localModelOf(key)?.tint ?? 'qwen', agg: a, speed: speedView({ ...summary, models: { ...summary.models, qwen: a } }, 'qwen', flags, localNameOfKey(key)) })) : null), [summary, flags]);
  const [openedSenses, setOpenedSenses] = useState(false);

  if (error) return <Gap>{error}</Gap>;
  if (!summary || !speeds) return <Gap>Reading how the Mac is coping…</Gap>;

  const speedFor: ModelKey = shown[0] ?? 'apple';
  const meters: Array<[string, ReactNode]> = [
    ['memory', <VerdictMeter key="m" label="Memory" v={mac.memory} />],
    ['heat', <VerdictMeter key="h" label="Heat" v={mac.heat} />],
    ['speed', <VerdictMeter key="s" label={`Speed (${MODEL_NAMES[speedFor]}'s first words)`} v={speeds[speedFor].firstWords} />],
    ['responsiveness', <VerdictMeter key="r" label="Responsiveness" v={mac.responsiveness} />],
  ];
  const whys = { memory: mac.memory, heat: mac.heat, speed: speeds[speedFor].firstWords, responsiveness: mac.responsiveness } as const;

  const running = (key: (typeof PROCESSES)[number][0]): ProcessReading | undefined => sample?.processes?.[key];
  const appleModule = native?.apps?.senses?.manifest?.find(m => m.id === 'appleModel') ?? null;
  const sensesApp = native?.apps?.senses ?? null;
  const osBuild = sensesApp?.hello?.os?.build ?? sample?.osBuild ?? null;

  const main = (
    <>
      <Surface data-ins-health-now>
        <SurfaceHead title="Now" help={mac.sampleAt ? `Read ${ago(mac.sampleAt)}${live ? ' · refreshes every second while you are here' : ''}${mac.lowPower ? ' · Low Power Mode is on' : ''}` : 'Not read yet'} />
        <div className="ins-health-meters">
          {meters.map(([id, meter]) => <div key={id} className="ins-health-meter" data-ins-health-meter={id}>{meter}<WhatThisMeans v={whys[id as keyof typeof whys]} /></div>)}
        </div>
      </Surface>

      <FeelsFastCard visible={visible} />

      {whats.card}

      <Surface data-ins-health-speed>
        <SurfaceHead title="Speed, per model" help="From your own turns in this period" />
        {shown.flatMap(m => m === 'qwen' && localSeries?.length ? localSeries.filter(l => !pickedLocal || l.key === pickedLocal).map(l => ({ m, key: l.key, name: l.name, tint: l.tint, sv: l.speed, mm: l.agg })) : [{ m, key: m as string, name: MODEL_NAMES[m], tint: m as string, sv: speeds[m], mm: summary.models[m] }]).map(({ m, key, name, tint, sv, mm }) => {
          const words = mm.wordsPerSecond.filter(p => p.at >= summary.since).sort((a, b) => a.at - b.at).map(p => p.value);
          return (
            <div key={key} className="ins-health-model" data-ins-health-model={m} data-ins-health-local={m === 'qwen' ? key : undefined} data-tint={tint}>
              <h4 className="ins-health-model-name">{name}</h4>
              <div className="ins-health-speed-row">
                <VerdictLine label="Time to first words" v={sv.firstWords} />
                <Trend label={`${name} time to first words`} points={sv.trend} summary={sum(sv.trend, 's', 'turns')} data-ins-trend="first-words" />
              </div>
              <div className="ins-health-speed-row">
                <VerdictLine label="Writing speed" v={sv.writingSpeed} />
                <Trend label={`${name} writing speed`} points={words} summary={sum(words, 'words/s', 'turns')} data-ins-trend="writing-speed" />
              </div>
              <div className="ins-health-speed-row" data-ins-whole-turn>
                <div className="ins-line">
                  <div className="ins-line-head"><span className="ins-line-label">Whole-turn time</span><VerdictBlock verdict="unknown" label="Not scored" /></div>
                  <p className="ins-line-meaning">How long a whole answer takes, from your question to the last word. There is no good or poor line for it yet, so read it against its own trend.</p>
                  <p className="ins-line-value">{sv.wholeTurn.seconds == null ? 'Not measured' : `Typically ${fixed(sv.wholeTurn.seconds)} s`}</p>
                </div>
                <Trend label={`${name} whole-turn time`} points={sv.wholeTurn.trend} summary={sum(sv.wholeTurn.trend, 's', 'turns')} data-ins-trend="whole-turn" />
              </div>
              <p className="ins-fine">{mm.turns} turn{mm.turns === 1 ? '' : 's'} in this period · last used {ago(mm.lastUsed)}</p>
            </div>
          );
        })}
        <BrainRows brains={brains.filter(b => b.kind !== 'on-device' && b.kind !== 'local')} pick={brain} label="The other brains in this period" empty="Nothing in this period." />
      </Surface>

      {/* v6.8.8.9 s9 (K4): "Teach her" is its own card here (it sat in the check-up row). */}
      <Surface data-ins-health-teach>
        <SurfaceHead title="Teach her" help="A lesson you start: a paid brain answers a few of her hard cases, and she learns from them at her next sleep pass." />
        <TeachHer disabled={checkRun?.running === true} />
      </Surface>

      <Surface data-ins-health-over-time>
        <SurfaceHead title="Over time" help={range === 'today' ? 'Today' : range === '7d' ? 'The last 7 days' : 'The last 30 days'} />
        <OverTime summary={summary} models={shown} />
      </Surface>

      <MacReadScoreLine />{/* v6.8.8.8 s8 (R3) */}
      <Surface data-ins-health-checkups>
        <SurfaceHead title="Check-ups on this Mac" actions={<Button variant="quiet" size="sm" onClick={() => setReads(n => n + 1)} data-ins-receipts-refresh>Read again</Button>} />
        {receiptsError ? <Gap>{receiptsError}</Gap>
          : !receipts ? <Gap>Reading saved check-ups…</Gap>
          : receipts.length === 0 ? <Gap>No check-ups have been saved on this Mac yet. They show here once one has run.</Gap>
          : (
            <ul className="ins-receipts" aria-label="Latest check-ups on this Mac">
              {receipts.map(r => {
                const w = receiptWords(r);
                return (
                  <li key={`${r.stage}:${r.at}`} data-ins-receipt={r.stage}>
                    <div className="ins-line-head"><span className="ins-line-label">{r.stage}</span><VerdictBlock verdict={w.level} label={w.label} /></div>
                    <p className="ins-line-value">{ago(r.at)} · {r.pass} passed, {r.fail} failed{r.notRun ? `, ${r.notRun} not run` : ''}</p>
                    {r.failing.length > 0 && <ul className="ins-receipt-fails" aria-label="What failed">{r.failing.map(f => <li key={f.id}>{f.title}{f.code ? <span className="ins-fine"> · {f.code}</span> : null}</li>)}</ul>}
                  </li>
                );
              })}
            </ul>
          )}
        <LazyDisclosure title="Mac acceptance checks" data-ins-acceptance><AcceptancePanel /></LazyDisclosure>
      </Surface>

      <Surface data-ins-health-details>
        <SurfaceHead title="More detail" />
        <DetailPill title="Stall details" data-ins-stalls><StallPanel /></DetailPill>
        <LazyDisclosure title="Speed pass" data-ins-speed-pass><TaiPerfPanel /></LazyDisclosure>
      </Surface>
    </>
  );

  const side = (
    <>
      {whats.setting}

      <Surface data-ins-health-running>
        <SurfaceHead title="LocAI's own parts" help="What LocAI itself is running" />
        {sample ? (
          <ReadoutGrid>
            {PROCESSES.map(([key, label]) => {
              const p = running(key);
              return <Readout key={key} data-ins-process={key} label={label} value={p ? (p.running ? 'Running' : 'Not running') : 'Not measured'} hint={p?.running ? (gb(p.residentBytes) ?? 'Memory not measured') : undefined} />;
            })}
          </ReadoutGrid>
        ) : <Gap>Not read yet.</Gap>}
        {sample && <p className="ins-fine" data-ins-available>{sample.availableMemBytes == null ? 'Memory available to apps: not measured.' : `Memory available to apps: about ${gb(sample.availableMemBytes)}${sample.totalMemBytes ? ` of ${gb(sample.totalMemBytes)}` : ''}, counting what macOS can free up at once.`}</p>}
        {sample && <p className="ins-fine" data-ins-everything-else>{sample.otherBytes == null ? `Everything else on this Mac: not measured${sample.notMeasured?.otherBytes ? `. ${sample.notMeasured.otherBytes}` : ''}.` : `Everything else on this Mac: about ${gb(sample.otherBytes)}.`}</p>}
      </Surface>

      <SleepHealth />

      {/* v6.8.8.3 Gate C (D7): the model and integration tests, moved here from This Mac. */}
      <Surface data-ins-health-model-tests><NativeCapabilitiesLab only="model-tests" /></Surface>

      <Surface data-ins-health-apple>
        <SurfaceHead title="Apple Intelligence" />
        <PccQuotaLine />
        <PrivateCloudToday />
        {nativeError ? <Gap>{`LocAI Senses can't be reached: ${nativeError}`}</Gap>
          : !native ? <Gap>Reading Apple Intelligence…</Gap>
          : !appleModule ? <Gap>{sensesApp?.state === 'ready' ? 'LocAI Senses did not report Apple Intelligence.' : 'LocAI Senses is not running, so Apple Intelligence cannot be checked.'}</Gap>
          : (
            <ReadoutGrid>
              <Readout label="Apple's on-device model" data-ins-apple-ready value={appleModule.readiness === 'ready' ? 'Ready' : appleModule.readiness.replace(/-/g, ' ')} hint={appleModule.readiness === 'ready' ? undefined : appleModule.readinessReason} tone={appleModule.readiness === 'ready' ? 'ok' : 'warn'} />
              <Readout label="macOS build" value={osBuild ?? 'Not measured'} />
              <Readout label="Low Power Mode" value={mac.lowPower == null ? 'Not measured' : mac.lowPower ? 'On' : 'Off'} hint={mac.lowPower ? 'The Mac may slow TIA down to save power.' : undefined} />
            </ReadoutGrid>
          )}
      </Surface>

      {/* v6.8.8.7 s3 (F4): every private-cloud and Cloud Pro call, day by day and conversation by conversation. */}
      {visible ? <PrivateCloudUse /> : null}

      <Surface data-ins-health-native>
        <SurfaceHead title="Native apps" help="LocAI Voice, LocAI Senses and LocAI Browser" />
        {visible ? <NativeAppsPanel /> : null}
      </Surface>

      <Surface data-ins-health-senses>
        <SurfaceHead title="Senses" />
        <p className="ins-line-meaning" data-ins-senses-line>
          {sensesApp ? `LocAI Senses is ${sensesApp.state === 'ready' ? 'running' : 'not running'}${sensesApp.manifest ? `, ${sensesApp.manifest.filter(m => m.readiness === 'ready').length} of ${sensesApp.manifest.length} abilities ready` : ''}.` : 'LocAI Senses has not been read yet.'}
          {' '}Smoke results for each sense are kept on the This Mac page, not here.
        </p>
        <ButtonRow>
          <Button variant="secondary" size="sm" data-ins-open-senses onClick={() => { requestTestLabView('tai-native'); setOpenedSenses(true); }}>Open This Mac</Button>
        </ButtonRow>
        {openedSenses && <p className="ins-fine" role="status" data-ins-senses-note>Opening This Mac.</p>}
      </Surface>
    </>
  );

  return <PageColumns className="ins-health" data-ins-health main={main} side={side} />;
}
