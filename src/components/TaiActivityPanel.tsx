// ── TaiActivityPanel.tsx (v6.8.5 M5) — what TAI decided, why, and what happened (Test Lab) ──
// Decision records with their reasons and timings, the routing rule per intent (pin or let the evidence decide),
// and a rating for recent turns. Reads the launcher store when opened; writes only on the owner's click.
import { useCallback, useEffect, useState } from 'react';
import { decisionRecords, routingRules, pinIntent, telemetryTurns, queueTurnRecord, type RoutingRules } from '../utils/tai/telemetry/client';
import { INTENTS, DEFAULT_FAST_SET } from '../utils/tai/router/intents';
import { effectiveFastSet } from '../utils/tai/router/router';
import type { TaiTurnRecord } from '../utils/tai/telemetry/types';

type Decision = Record<string, unknown> & { id: string; kind: string; at: number; reason?: string; choice?: string; tier?: string; typed?: { intent?: string }; timings?: { routeMs?: number }; change?: string; intent?: string; by?: string };

export function TaiActivityPanel({ onRate }: { onRate?: (turnId: string, rating: number) => boolean }) {
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [rules, setRules] = useState<RoutingRules | null>(null);
  const [turns, setTurns] = useState<TaiTurnRecord[]>([]);
  const [error, setError] = useState('');
  const [rated, setRated] = useState<Record<string, number>>({});
  const refresh = useCallback(async () => {
    try {
      const [d, r, t] = await Promise.all([decisionRecords(30), routingRules(), telemetryTurns(10)]);
      setDecisions(d.decisions as Decision[]); setRules(r); setTurns(t.turns); setError('');
    } catch (e) { setError(String((e as Error).message ?? e)); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const fast = effectiveFastSet(rules);
  const pin = (intent: string, value: 'apple' | 'qwen' | 'auto') => void pinIntent(intent, value).then(setRules).catch(e => setError(String(e.message ?? e)));
  if (error) return <p className="tai-fine" role="status">{error}</p>;
  return (
    <div className="tn-panel" data-tai-activity>
      <p className="tai-fine">TAI records every routing decision instead of explaining it aloud. Ratings and re-asks feed the routing rules.</p>
      <details open><summary>Recent decisions</summary>
        <ol className="tn-list tn-decisions">{decisions.map(d => (
          <li key={d.id} data-decision-kind={d.kind}>
            <strong>{d.kind === 'adaptation' ? `Rule change · ${d.intent}` : `${d.choice === 'apple' ? 'Apple' : 'Qwen'} · ${d.typed?.intent ?? '—'}`}</strong>
            <span>{d.kind === 'adaptation' ? `${d.change} (${d.by}). ${d.reason}` : `${d.tier}${d.timings?.routeMs != null ? ` · ${d.timings.routeMs} ms` : ''} · ${d.reason ?? ''}`}</span>
            <time>{new Date(d.at).toLocaleTimeString()}</time>
          </li>))}
          {!decisions.length && <li><span>No decisions recorded yet.</span></li>}
        </ol>
      </details>
      <details><summary>Rate recent turns</summary>
        <ol className="tn-checks">{turns.filter(t => t.answeredBy !== 'none').map(t => (
          <li key={t.turnId} data-rate-turn={t.turnId}>
            <span className="tai-fine">{t.answeredBy} · {t.text.prompt.slice(0, 80)}</span>
            <div className="tn-row">{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" className={`btn btn-ghost${(rated[t.turnId] ?? t.outcome.ownerRating) === n ? ' is-active' : ''}`} aria-label={`Rate ${n} of 5`} onClick={() => { onRate?.(t.turnId, n); queueTurnRecord({ ...t, outcome: { ...t.outcome, ownerRating: n } }); setRated(r => ({ ...r, [t.turnId]: n })); }}>{n}</button>)}</div>
          </li>))}
        </ol>
      </details>
      <details><summary>Routing rules by intent</summary>
        <p className="tai-fine">Fast lane today: {[...fast].join(', ') || 'none'}. Default: {DEFAULT_FAST_SET.join(', ')}. A rule changes when Apple-answered turns about an intent are re-asked, corrected or rated low more than {Math.round((rules?.thresholds.demoteRate ?? 0.3) * 100)}% of the time (at least {rules?.thresholds.minSamples ?? 10} turns).</p>
        <table className="tn-table"><tbody>{INTENTS.filter(i => i !== 'unknown').map(i => {
          const r = rules?.rules.find(x => x.intent === i);
          return <tr key={i} data-rule-intent={i}><td>{i}</td><td>{fast.has(i) ? 'Apple may answer' : 'Qwen answers'}{r?.demoted && !r.pin ? ' (demoted by outcomes)' : ''}</td>
            <td><select aria-label={`Route ${i}`} value={r?.pin ?? 'auto'} onChange={e => pin(i, e.target.value as 'apple' | 'qwen' | 'auto')}><option value="auto">Evidence decides</option><option value="apple">Pin: Apple</option><option value="qwen">Pin: Qwen</option></select></td></tr>;
        })}</tbody></table>
      </details>
      <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
    </div>
  );
}
