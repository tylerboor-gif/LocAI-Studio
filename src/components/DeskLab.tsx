// ── DeskLab.tsx (v6.8.6.6 Gate 6) — Test Lab › Desk Lab: Ty's workbench for Apple's hand tracking ──────────────────────
// One layout top to bottom (PageColumns): the main column shows exactly what Vision analyzes (the analyzed frames with the
// joints and hand outlines drawn on), the live numbers and the gesture tests; the side column holds the camera, Start/Stop,
// mirror and sensitivity, and the two-camera comparison. Shared blocks only (Surface, Select, Toggle, Readout, Button).
// The camera turns on only on Start (with a visible indicator) and off on Stop, on leaving this page, when the tab is
// hidden, when the screen locks (LocAI Senses) or when the camera disconnects — said plainly, never switched to another.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead, Select, SettingRow, Toggle, Button, ButtonRow, Readout, ReadoutGrid, PageColumns, Disclosure } from './ui';
import { cameraKindWords, cameraListState, refreshCameraList, subscribeCameraList } from '../utils/tai/senses/cameraList';
import { compareSources, deskLabCamera, DeskMeter, gestures, HAND_BONES, JOINT_NAMES, setDeskLabCamera, startDeskRun, type CompareRow, type DeskFrame, type DeskRun, type DeskStats, type Gesture } from '../utils/tai/senses/deskLab';

const GESTURE_WORDS: Record<Gesture, string> = { pinch: 'Pinch', point: 'Point', 'open-palm': 'Open palm' };
const SENSITIVITY = [{ value: '0.25', label: 'Strict' }, { value: '0.5', label: 'Normal' }, { value: '0.75', label: 'Loose' }];
const ENDED_WORDS: Record<string, string> = {
  stopped: 'Stopped. The camera is off.', 'camera-gone': 'The camera disconnected, so tracking stopped. The Desk Lab didn’t switch to another camera.',
  'screen-locked': 'Stopped because the screen locked. The camera is off.', hidden: 'Stopped because this tab was hidden. The camera is off.', error: 'Tracking stopped.',
};

function draw(canvas: HTMLCanvasElement | null, f: DeskFrame | null, mirror: boolean) {
  const ctx = canvas?.getContext?.('2d');
  if (!canvas || !ctx || !f) return;
  const img = new Image();
  img.onload = () => {
    canvas.width = img.width; canvas.height = img.height;
    ctx.save();
    if (mirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(img, 0, 0);
    for (const h of f.hands) {
      const p = (n: string) => { const j = h.joints[n as keyof typeof h.joints]; return j ? [j[0] * canvas.width, j[1] * canvas.height, j[2]] as const : null; };
      ctx.lineWidth = 2; ctx.strokeStyle = h.chirality === 'left' ? '#7cc4ff' : '#ffb86b';
      for (const [a, b] of HAND_BONES) { const pa = p(a), pb = p(b); if (pa && pb) { ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke(); } }
      for (const n of JOINT_NAMES) { const pj = p(n); if (!pj) continue; ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.65 * pj[2]})`; ctx.beginPath(); ctx.arc(pj[0], pj[1], 3.5, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  };
  img.src = `data:image/jpeg;base64,${f.frame}`;
}

export function DeskLab() {
  const cams = useSyncExternalStore(subscribeCameraList, cameraListState, cameraListState);
  const [chosen, setChosen] = useState(deskLabCamera);
  const [mirror, setMirror] = useState(true), [sensitivity, setSensitivity] = useState('0.5');
  const [running, setRunning] = useState(false), [ended, setEnded] = useState<string | null>(null);
  const [frame, setFrame] = useState<DeskFrame | null>(null), [stats, setStats] = useState<DeskStats | null>(null);
  const [compareA, setCompareA] = useState(''), [compareB, setCompareB] = useState(''), [compare, setCompare] = useState<CompareRow[] | null>(null), [comparing, setComparing] = useState<string | null>(null);
  const run = useRef<DeskRun | null>(null), meter = useRef(new DeskMeter()), canvas = useRef<HTMLCanvasElement | null>(null), stopWhy = useRef<string | null>(null), compareAc = useRef<AbortController | null>(null);

  useEffect(() => { void refreshCameraList(); }, []);   // listing captures nothing
  const stop = (why = 'stopped') => { stopWhy.current = why; run.current?.stop(); compareAc.current?.abort(); };
  // Leaving the page, or hiding the tab, turns the camera off.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden' && (run.current || compareAc.current)) stop('hidden'); };
    document.addEventListener('visibilitychange', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); run.current?.stop(); compareAc.current?.abort(); };
  }, []);
  useEffect(() => { draw(canvas.current, frame, mirror); }, [frame, mirror]);

  const connected = !!chosen && !!cams.cameras?.some(c => c.id === chosen.id);
  const start = () => {
    if (!chosen || !connected || run.current) return;
    meter.current = new DeskMeter(); stopWhy.current = null; setEnded(null); setFrame(null); setStats(null); setRunning(true);
    const r = startDeskRun({ deviceId: chosen.id, onFrame: f => { meter.current.add(f); setFrame(f); setStats(meter.current.stats()); } });
    run.current = r;
    void r.done.then(end => { run.current = null; setRunning(false); setEnded(end.ended === 'stopped' && stopWhy.current ? stopWhy.current : end.ended); if (end.ended === 'camera-gone') void refreshCameraList(); });
  };
  const runCompare = async () => {
    const list = [compareA, compareB].map(id => cams.cameras?.find(c => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c);
    if (list.length !== 2 || run.current) return;
    const ac = new AbortController(); compareAc.current = ac; setCompare(null);
    try { setCompare(await compareSources(list, { seconds: 5, signal: ac.signal, onProgress: label => setComparing(label) })); }
    finally { compareAc.current = null; setComparing(null); }
  };

  const hand = frame?.hands[0] ?? null;
  const g = hand ? gestures(hand, Number(sensitivity)) : null;
  const options = [{ value: '', label: 'Choose a camera' }, ...(cams.cameras ?? []).map(c => ({ value: c.id, label: c.label, hint: cameraKindWords(c.kind) })), ...(chosen && !connected ? [{ value: chosen.id, label: `${chosen.label} (not connected)` }] : [])];
  const pct = (x: number | null | undefined) => x == null ? '—' : `${Math.round(x * 100)}`;

  const main = <>
    <Surface data-desk-lab-live aria-labelledby="desk-live-h">
      <SurfaceHead id="desk-live-h" level={3} title="What Vision analyzes" help="The camera frames Apple Vision receives, as it receives them, with the joints and hand outlines it found." />
      <p className="ui-note" role="status" data-desk-camera-state={running ? 'on' : 'off'}>{running ? <strong>● Camera on · tracking {chosen?.label}</strong> : ended ? ENDED_WORDS[ended] ?? ENDED_WORDS.error : 'Camera off. Choose a camera and press Start.'}</p>
      <canvas ref={canvas} className="desk-lab-canvas" data-desk-canvas aria-label="Analyzed camera frames with hand joints" style={{ width: '100%', maxWidth: 640, aspectRatio: frame ? `${frame.w} / ${frame.h}` : '16 / 9' }} />
      <ReadoutGrid data-desk-readouts>
        <Readout label="Frame rate" value={stats ? stats.fps : '—'} unit="fps" hint="Analyzed frames per second" />
        <Readout label="Delay" value={stats?.delayMs ?? '—'} unit="ms" hint="Camera to this page" />
        <Readout label="Vision time" value={stats?.analyzeMs ?? '—'} unit="ms" hint="Per frame" />
        <Readout label="CPU" value={stats?.cpuPercent ?? '—'} unit="%" hint="LocAI Senses, one core = 100" />
        <Readout label="Hands found" value={stats ? pct(stats.detectionRate) : '—'} unit="%" hint="Of recent frames" />
        <Readout label="Confidence" value={stats ? pct(stats.meanConfidence) : '—'} unit="%" hint="Mean, per hand" />
      </ReadoutGrid>
      {hand && <Disclosure title="Per-joint confidence" data-desk-joints>
        <ul className="ui-note">{JOINT_NAMES.map(n => <li key={n}>{n}: {hand.joints[n] ? `${Math.round(hand.joints[n]![2] * 100)}%` : 'not found'}</li>)}</ul>
      </Disclosure>}
    </Surface>
    <Surface data-desk-gestures aria-labelledby="desk-gestures-h">
      <SurfaceHead id="desk-gestures-h" level={3} title="Gesture tests" help="Try each one and see what the detector picks up. Sensitivity is on the right." />
      <ReadoutGrid>
        {(Object.keys(GESTURE_WORDS) as Gesture[]).map(k => <Readout key={k} data-gesture={k} data-gesture-state={g?.[k] ? 'detected' : 'not-detected'} label={GESTURE_WORDS[k]} value={g ? (g[k] ? 'Detected' : 'Not detected') : '—'} tone={g?.[k] ? 'ok' : undefined} />)}
      </ReadoutGrid>
    </Surface>
  </>;

  const side = <>
    <Surface data-desk-controls aria-labelledby="desk-controls-h">
      <SurfaceHead id="desk-controls-h" level={3} title="Camera" help="Any camera this Mac offers, Desk View included. This is the Desk Lab’s own choice; TAI’s desk look keeps its own." />
      <SettingRow label="Camera" help={chosen && !connected ? `${chosen.label} isn’t connected. The Desk Lab won’t use another camera instead.` : 'Turns on only when you press Start.'}
        control={<Select label="Desk Lab camera" width="md" value={chosen?.id ?? ''} options={options} disabled={running} data-desk-camera-select
          onChange={v => { const c = cams.cameras?.find(x => x.id === v); const next = c ? { id: c.id, label: c.label } : null; setChosen(next); setDeskLabCamera(next); }} />} />
      <SettingRow label="Mirror" help="Flip the view like a mirror. Vision’s frames are not changed." control={<Toggle label="Mirror" checked={mirror} onChange={setMirror} />} />
      <SettingRow label="Gesture sensitivity" help="Looser accepts rougher shapes." control={<Select label="Gesture sensitivity" width="sm" value={sensitivity} options={SENSITIVITY} onChange={setSensitivity} />} />
      <ButtonRow>
        {running ? <Button variant="danger" onClick={() => stop()} data-desk-stop>Stop</Button>
          : <Button variant="primary" disabled={!connected || !!comparing} onClick={start} data-desk-start>Start</Button>}
        <Button variant="quiet" size="sm" disabled={cams.loading || running} onClick={() => void refreshCameraList()}>List cameras again</Button>
      </ButtonRow>
      <p className="ui-note">Nothing is saved, nothing leaves this Mac, and nothing goes to a model. TAI has no access to the Desk Lab.</p>
    </Surface>
    <Surface data-desk-compare aria-labelledby="desk-compare-h">
      <SurfaceHead id="desk-compare-h" level={3} title="Compare two cameras" help="The same 5-second test on each, one after the other. Numbers only." />
      <SettingRow label="First" control={<Select label="First camera" width="md" value={compareA} options={[{ value: '', label: 'Choose' }, ...(cams.cameras ?? []).map(c => ({ value: c.id, label: c.label }))]} onChange={setCompareA} disabled={!!comparing || running} />} />
      <SettingRow label="Second" control={<Select label="Second camera" width="md" value={compareB} options={[{ value: '', label: 'Choose' }, ...(cams.cameras ?? []).map(c => ({ value: c.id, label: c.label }))]} onChange={setCompareB} disabled={!!comparing || running} />} />
      <ButtonRow><Button onClick={() => void runCompare()} disabled={!compareA || !compareB || compareA === compareB || running || !!comparing} data-desk-compare-run>{comparing ? `Testing ${comparing}…` : 'Run comparison'}</Button></ButtonRow>
      {compare && <table className="ui-note" data-desk-compare-results><thead><tr><th>Camera</th><th>fps</th><th>Delay ms</th><th>Hands found</th><th>Confidence</th></tr></thead>
        <tbody>{compare.map(r => <tr key={r.deviceId}><td>{r.label}{r.ended !== 'stopped' ? ` (${r.ended})` : ''}</td><td>{r.fps}</td><td>{r.delayMs ?? '—'}</td><td>{pct(r.detectionRate)}%</td><td>{pct(r.meanConfidence)}%</td></tr>)}</tbody></table>}
    </Surface>
  </>;
  return <PageColumns data-desk-lab main={main} side={side} />;
}
