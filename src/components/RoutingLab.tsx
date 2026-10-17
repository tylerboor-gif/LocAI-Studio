// ── RoutingLab.tsx (v6.8.5 M5/M8) — Decision Lab's routing view ──
// History of router decisions with their records, the current adaptation rules and every rule change (owner or
// adaptation, with the evidence), owner pins per intent, and replay: any past turn re-run through today's rules as a
// dry run (nothing is answered, recorded or changed).
import { useCallback, useEffect, useState } from 'react';
import { decisionRecords, routingRules, pinIntent, setAdaptationThresholds, type RoutingRules } from '../utils/tai/telemetry/client';
import { createTypedRouter, effectiveFastSet } from '../utils/tai/router/router';
import { INTENTS } from '../utils/tai/router/intents';
import type { RouteDecision } from '../utils/tai/brains/hybridBrain';

type Decision = { id: string; kind: string; at: number; choice?: string; tier?: string; reason?: string; inputs?: { text?: string }; typed?: { intent?: string | null }; timings?: { routeMs?: number } };

export function RoutingLab() {
  const [rules, setRules] = useState<RoutingRules | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [replays, setReplays] = useState<Record<string, RouteDecision | { error: string }>>({});
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try { const [r, d] = await Promise.all([routingRules(), decisionRecords(100, 'route')]); setRules(r); setDecisions(d.decisions as Decision[]); setError(''); }
    catch (e) { setError(`The LocAI launcher is not reachable or the routing store is unavailable: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const replay = async (d: Decision) => {
    const text = d.inputs?.text ?? '';
    try {
      const router = createTypedRouter({ record: () => undefined });   // dry run: no record is written
      const out = await router(text, { turnIndex: 0 }, { appleReady: true });
      setReplays(r => ({ ...r, [d.id]: out }));
    } catch (e) { setReplays(r => ({ ...r, [d.id]: { error: String((e as Error).message ?? e) } })); }
  };
  const fast = effectiveFastSet(rules);
  const thr = rules?.thresholds;
  return (
    <section className="dl-surface" data-routing-lab>
      <h2>Routing</h2>
      <p>How TAI decides who answers each turn in "Qwen + Apple Intelligence". Rules change only with recorded evidence or your pin, and every change is listed here.</p>
      {error && <p role="alert">{error}</p>}
      <h3>Rule changes</h3>
      <ol className="tn-list" data-rule-changes>{(rules?.changes ?? []).map(c => <li key={c.id} data-change-by={c.by}><strong>{c.intent} · {c.change}</strong><span>{c.by === 'adaptation' ? 'Adaptation' : 'You'}: {c.reason}</span><time>{new Date(c.at).toLocaleString()}</time></li>)}
        {!rules?.changes.length && <li><span>No rule changes yet.</span></li>}</ol>
      <h3>Adaptation thresholds</h3>
      {thr && <div className="tn-row">
        <label>Minimum turns <input type="number" min={3} max={500} defaultValue={thr.minSamples} onBlur={e => void setAdaptationThresholds({ minSamples: Number(e.target.value) }).then(setRules)} /></label>
        <label>Demote above (re-ask, correction or low rating) <input type="number" min={5} max={95} defaultValue={Math.round(thr.demoteRate * 100)} onBlur={e => void setAdaptationThresholds({ demoteRate: Number(e.target.value) / 100 }).then(setRules)} />%</label>
        <label>Window (turns) <input type="number" min={10} max={500} defaultValue={thr.windowTurns} onBlur={e => void setAdaptationThresholds({ windowTurns: Number(e.target.value) }).then(setRules)} /></label>
      </div>}
      <h3>Pins and overrides</h3>
      <table className="tn-table"><tbody>{INTENTS.filter(i => i !== 'unknown').map(i => { const r = rules?.rules.find(x => x.intent === i); return (
        <tr key={i}><td>{i}</td><td>{fast.has(i) ? 'Apple may answer' : 'Qwen answers'}{r?.demoted && !r.pin ? ' (demoted by outcomes)' : ''}</td>
          <td><select aria-label={`Route ${i}`} value={r?.pin ?? 'auto'} onChange={e => void pinIntent(i, e.target.value as 'apple' | 'qwen' | 'auto').then(setRules)}><option value="auto">Evidence decides</option><option value="apple">Pin: Apple</option><option value="qwen">Pin: Qwen</option></select></td></tr>); })}</tbody></table>
      <h3>Decision history</h3>
      <table className="tn-table" data-routing-history><thead><tr><th>When</th><th>Turn</th><th>Intent</th><th>Choice</th><th>Tier · ms</th><th>Replay with today's rules</th></tr></thead>
        <tbody>{decisions.map(d => { const r = replays[d.id]; return (
          <tr key={d.id}><td>{new Date(d.at).toLocaleString()}</td><td>{(d.inputs?.text ?? '').slice(0, 60)}</td><td>{d.typed?.intent ?? '—'}</td><td>{d.choice}</td><td>{d.tier}{d.timings?.routeMs != null ? ` · ${d.timings.routeMs}` : ''}</td>
            <td>{r ? ('error' in r ? r.error : `${r.answer} (${r.intent ?? '—'}, ${r.tier})${r.answer !== d.choice ? ' · changed' : ''}`) : <button type="button" className="btn btn-ghost" onClick={() => void replay(d)}>Dry run</button>}</td></tr>); })}</tbody></table>
      <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
    </section>
  );
}
