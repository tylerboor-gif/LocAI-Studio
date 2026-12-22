// ── MacReadScore.tsx (v6.8.8.8 session 8, Gate R3 and R4) — the on-device read, scored on his own sentences ──
// R3: Check-up › System & Spend, one line: "Mac commands read on this Mac", this week's numbers per kind and which kinds are on this
// Mac (his pills). R4: on Today, at most two ideas from the same numbers: a kind on this Mac that slipped (shown first), and
// kinds on the deep brain that have earned the read (scripts/tai-store/sleepRead.mjs readIdeas). Never a switch: each says
// where he changes it. Sleep scores; it turns nothing on or off.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead } from './ui';
import { sleepReadScore, type ReadWeek } from '../utils/tai/sleep/client';
import { commandKindsNow, commandKindsRevision, subscribeCommandKinds } from '../utils/tai/router/commandRead';
import { readIdeas } from '../../scripts/tai-store/sleepRead.mjs';
import { KIND_SAID } from './MacCommandPills';

const said = (k: string) => KIND_SAID[k as keyof typeof KIND_SAID] ?? k;
/** R3's line. Pure. */
export function readScoreLine(week: ReadWeek | null, onMac: readonly string[]): string {
  const live = onMac.length ? `On this Mac: ${onMac.map(said).join(', ')}.` : 'Every kind goes to the deep brain.';
  if (!week || !week.sentences) return `Mac commands read on this Mac: none of your sentences scored this week yet. ${live}`;
  const kinds = Object.entries(week.byKind).filter(([, v]) => v.right + v.wrong + v.falseStarts + v.missed > 0)
    .map(([k, v]) => `${said(k)} ${v.right} right${v.wrong ? `, ${v.wrong} wrong` : ''}${v.falseStarts ? `, ${v.falseStarts} false start${v.falseStarts === 1 ? '' : 's'}` : ''}${v.missed ? `, ${v.missed} missed` : ''}`);
  return `Mac commands read on this Mac, on ${week.sentences} of your sentences this week: ${kinds.join('; ') || 'no command'}; ${week.none.n} that must not act, ${week.none.falseStarts} acted on. ${live}`;
}
function useReadWeek(load = sleepReadScore): ReadWeek | null | undefined {
  const [week, setWeek] = useState<ReadWeek | null | undefined>(undefined);
  useEffect(() => { let live = true; void load().then(r => { if (live) setWeek(r.wired ? r.week : null); }, () => { if (live) setWeek(null); }); return () => { live = false; }; }, [load]);
  return week;
}
export function MacReadScoreLine({ load = sleepReadScore }: { load?: typeof sleepReadScore } = {}) {
  useSyncExternalStore(subscribeCommandKinds, commandKindsRevision, commandKindsRevision);
  const week = useReadWeek(load);
  if (week === undefined) return null;
  return <Surface data-ins-health-mac-read><SurfaceHead title="Mac commands read on this Mac" help="Scored on this Mac at night, on your own sentences a deep brain read." />
    <p className="ins-line-value" data-ins-mac-read-line>{readScoreLine(week, commandKindsNow())}</p></Surface>;
}
export function TaiReadIdeas({ load = sleepReadScore }: { load?: typeof sleepReadScore } = {}) {
  useSyncExternalStore(subscribeCommandKinds, commandKindsRevision, commandKindsRevision);
  const week = useReadWeek(load);
  const ideas = week ? readIdeas(week, commandKindsNow(), said) : [];
  if (!ideas.length) return null;
  return <Surface aria-labelledby="tai-today-read-ideas-h" data-tai-today-read-ideas><SurfaceHead id="tai-today-read-ideas-h" title="An idea about your Mac commands" />
    <ul className="ui-list">{ideas.map(i => <li key={i.kind} className="ui-list-row" data-tai-read-idea={i.kind}><span className="ui-list-meta">{i.text}</span></li>)}</ul></Surface>;
}
