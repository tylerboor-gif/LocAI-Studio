// ── desklab/DeskReadouts.tsx (v6.8.7.3 D6) — the Desk Lab's numbers and gesture cards, refreshed twice a second ──
// Both read the session's readings snapshot (one small update every READOUT_MS), never the per-frame stream. Accepted
// gestures come from the session's state, which changes at once when a gesture is accepted.
import { useSyncExternalStore } from 'react';
import { Readout, ReadoutGrid, Disclosure } from '../ui';
import { JOINT_NAMES, type Gesture } from '../../utils/tai/senses/deskLab';
import type { DeskGestureAction } from '../../utils/tai/senses/deskGestures';
import type { DeskSession } from '../../utils/tai/senses/deskSession';

const pct = (x: number | null | undefined) => x == null ? '—' : `${Math.round(x * 100)}`;

export function DeskReadouts({ session }: { session: DeskSession }) {
  const r = useSyncExternalStore(session.subscribeReadings, session.readings, session.readings);
  const { previewFallback } = useSyncExternalStore(session.subscribe, session.state, session.state).picture;
  const s = r.stats;
  return <>
    <ReadoutGrid data-desk-readouts>
      <Readout label="Picture" value={r.videoFps ?? '—'} unit="fps" hint={previewFallback ? 'Preview from LocAI Senses' : 'Live video in this page'} data-desk-video-fps />
      <Readout label="Frame rate" value={s ? s.fps : '—'} unit="fps" hint={r.analysisRate ? `Analyzed by Vision · aiming for ${r.analysisRate}` : 'Analyzed by Vision'} />
      <Readout label="Delay" value={s?.delayMs ?? '—'} unit="ms" hint="Camera to this page, for the joints" />
      <Readout label="Vision time" value={s?.analyzeMs ?? '—'} unit="ms" hint="Per frame" />
      <Readout label="CPU" value={s?.cpuPercent ?? '—'} unit="%" hint="LocAI Senses, one core = 100" />
      <Readout label="Hands found" value={s ? pct(s.detectionRate) : '—'} unit="%" hint="Of recent frames" />
      <Readout label="Confidence" value={s ? pct(s.meanConfidence) : '—'} unit="%" hint="Mean, per hand" />
    </ReadoutGrid>
    {r.hand && <Disclosure title="Per-joint confidence" data-desk-joints>
      <ul className="ui-note">{JOINT_NAMES.map(n => <li key={n}>{n}: {r.hand!.joints[n] ? `${Math.round(r.hand!.joints[n]![2] * 100)}%` : 'not found'}</li>)}</ul>
    </Disclosure>}
  </>;
}

const POSE_WORDS: Record<Gesture, string> = { pinch: 'Pinch', point: 'Pointer', 'open-palm': 'Open palm', 'middle-finger': 'Middle finger' };
export const ACTIONS: ReadonlyArray<{ action: DeskGestureAction; title: string }> = [
  { action: 'swipe-right', title: 'Swipe right' }, { action: 'swipe-left', title: 'Swipe left' }, { action: 'expand', title: 'Expand' }, { action: 'collapse', title: 'Collapse' }, { action: 'stop-camera', title: 'Stop camera' },
];

export function DeskGestureCards({ session }: { session: DeskSession }) {
  const r = useSyncExternalStore(session.subscribeReadings, session.readings, session.readings);
  const { completed } = useSyncExternalStore(session.subscribe, session.state, session.state);
  return <ReadoutGrid>
    {(Object.keys(POSE_WORDS) as Gesture[]).map(k => {
      const on = !!r.pose?.[k], value = k === 'middle-finger' && completed.includes('stop-camera') ? 'Accepted · camera stopped' : r.pose ? (on ? 'Detected' : 'Not detected') : '—';
      return <Readout key={k} data-gesture={k} data-gesture-state={on ? 'detected' : 'not-detected'} label={POSE_WORDS[k]} value={value} hint="Pose" tone={on ? 'ok' : undefined} />;
    })}
    {ACTIONS.filter(a => a.action !== 'stop-camera').map(({ action, title }) => {
      const done = completed.includes(action), tracking = !done && r.candidate === action;
      return <Readout key={action} data-gesture={action} data-desk-step={action} data-desk-step-state={done ? 'complete' : 'waiting'} data-gesture-state={done ? 'accepted' : tracking ? 'tracking' : 'waiting'} label={title} value={done ? 'Accepted' : tracking ? `${Math.round(r.progress * 100)}%` : 'Waiting'} hint="Action" tone={done ? 'ok' : undefined} />;
    })}
  </ReadoutGrid>;
}
