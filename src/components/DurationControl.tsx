import { useId } from 'react';

/* ── v6.4 (A4) — THE xAI DURATION CONTROL, ONCE ─────────────────────────────
   Text → Video, Image → Video and Reference → Video each carried the same
   pill (timer, value, slider, second ticks) typed out three times, and Video
   Composer shipped a bare range input beside them. One component now, so the
   four surfaces cannot drift apart again. Range comes from the caller: the
   provider decides what a clip may be. */
export interface DurationControlProps {
  value: number;
  onChange: (seconds: number) => void;
  min?: number;
  max?: number;
  /** Tick labels under the track, in seconds. Defaults to every 5s within range. */
  ticks?: number[];
  label?: string;
}

export function durationTicks(min: number, max: number): number[] {
  const out: number[] = [];
  for (let v = 5; v <= max; v += 5) if (v >= min) out.push(v);
  return out;
}

export function DurationControl({ value, onChange, min = 1, max = 15, ticks, label = 'Video duration' }: DurationControlProps) {
  const listId = `dur-ticks-${useId().replace(/:/g, '')}`;
  const marks = ticks ?? durationTicks(min, max);
  const span = Math.max(1, max - min);
  return (
    <span className="duration-control" style={{
      display: 'inline-flex', alignItems: 'center', gap: 8,
      background: 'var(--bg3)', borderRadius: 999, padding: '4px 12px',
      fontSize: 11, color: 'var(--text-dim)', fontWeight: 500, flexShrink: 0,
    }} title={`Clip length in seconds (${min}–${max}). Longer clips cost more.`}>
      <span aria-hidden>⏱</span> {value}s
      <span style={{ position: 'relative', width: 210, display: 'inline-block', paddingBottom: 10 }}>
        <input type="range" min={min} max={max} step={1} value={value} aria-label={label}
          onChange={e => onChange(Number(e.target.value))}
          list={listId}
          style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer', display: 'block' }} />
        <datalist id={listId}>
          {marks.map(v => <option key={v} value={v} />)}
        </datalist>
        {marks.map(v => (
          <span key={v} className="duration-control-tick" style={{ position: 'absolute', bottom: -2, left: `${((v - min) / span) * 100}%`, transform: 'translateX(-50%)', fontSize: 8, color: 'var(--text-dimmer)', lineHeight: 1 }}>{v}s</span>
        ))}
      </span>
    </span>
  );
}
