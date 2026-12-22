// v6.8.7.2 D2 — how every tab of the TAI's models lens shows a measured thing: a verdict word, one sentence of meaning,
// then the number, with "What this means" behind a Disclosure. Verdicts come only from insights/verdicts.ts.
import type { ReactNode } from 'react';
import { DetailPill, Meter, Verdict as VerdictBlock, type VerdictLevel } from '../ui';
import { BANDS } from '../../utils/tai/insights/bands';
import type { Verdict } from '../../utils/tai/insights/verdicts';

export const levelOf = (v: Pick<Verdict, 'tone'>): VerdictLevel => (v.tone === 'good' ? 'good' : v.tone === 'ok' ? 'ok' : v.tone === 'bad' ? 'struggling' : 'unknown');

/** `plain` prints the explanation in the page, under its heading, with nothing to open (the Skills cards). */
export function WhatThisMeans({ v, plain = false }: { v: Verdict; plain?: boolean }) {
  if (plain) return (
    <div className="ins-why ins-why-plain" data-ins-why={v.metricId}>
      <h4 className="ins-sub">What this means</h4>
      <p>{v.explain.measured}</p>
      <p>Compared with {v.explain.comparedWith}.</p>
      <p>{v.explain.todo}</p>
    </div>
  );
  return (
    <DetailPill title="What this means" className="ins-why" data-ins-why={v.metricId}>
      <p>{v.explain.measured}</p>
      <p>Compared with {v.explain.comparedWith}.</p>
      <p>{v.explain.todo}</p>
    </DetailPill>
  );
}

/** Verdict word, meaning, then the number (never a number alone). */
/** `plain` (v6.8.8.11 s5): the line without its "What this means" (the Scoreboard says it once, in a skill's detail). */
export function VerdictLine({ label, v, extra, plain = false }: { label: ReactNode; v: Verdict; extra?: ReactNode; plain?: boolean }) {
  return (
    <div className="ins-line" data-ins-metric={v.metricId} data-ins-verdict={v.word}>
      <div className="ins-line-head"><span className="ins-line-label">{label}</span><VerdictBlock verdict={levelOf(v)} /></div>
      <p className="ins-line-meaning">{v.meaning}</p>
      <p className="ins-line-value">{v.basis === 'not-measured' ? 'Not measured' : v.display}{v.estimate ? ' · estimate' : ''}{extra}</p>
      {!plain && <WhatThisMeans v={v} />}
    </div>
  );
}

const ORDINAL: Record<string, number> = { normal: 0.5, nominal: 0.5, warning: 1.5, fair: 1.5, critical: 2.5, serious: 2.5 };
/** A Meter for a verdict, with the band's zones and "your normal" marked. */
export function VerdictMeter({ label, v }: { label: string; v: Verdict }) {
  const band = BANDS[v.metricId];
  const level = levelOf(v);
  if (band.direction === 'categorical') {
    const value = typeof v.value === 'string' ? ORDINAL[v.value] ?? null : null;
    return <Meter label={label} value={value} min={0} max={3} zones={{ good: [0, 1], ok: [1, 2], struggling: [2, 3] }} verdict={level}
      valueText={v.basis === 'not-measured' ? 'Not measured' : `${v.word}: ${v.display}`} meaning={v.meaning} data-ins-meter={v.metricId} />;
  }
  const lower = band.direction === 'lower-is-better';
  const max = lower ? band.ceiling * 1.25 : Math.max(band.good * 1.5, 1);
  const zones = lower
    ? { good: [0, band.good] as [number, number], ok: [band.good, band.ok] as [number, number], struggling: [band.ok, max] as [number, number] }
    : { struggling: [0, band.ok] as [number, number], ok: [band.ok, band.good] as [number, number], good: [band.good, max] as [number, number] };
  const value = typeof v.value === 'number' ? Math.min(v.value, max) : null;
  return <Meter label={label} value={value} min={0} max={max} zones={zones} normal={v.normal ?? null} verdict={level}
    valueText={v.basis === 'not-measured' ? 'Not measured' : `${v.word}: ${v.display}${v.normal != null ? ` (your normal ${Math.round(v.normal * 10) / 10} ${band.units})` : ''}`} meaning={v.meaning} data-ins-meter={v.metricId} />;
}

export const ago = (t: number | null | undefined, now = Date.now()) => {
  if (!t) return 'never';
  const m = Math.round((now - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

/** A plain empty or error state for a tab. */
export function Gap({ children }: { children: ReactNode }) {
  return <p className="ins-gap" role="status">{children}</p>;
}
