// ── RoutingLab.tsx (v6.8.5 M5/M8; v6.8.7.2 D6) — who answers what, and the one place to pin a route ──
// Built on TAI's router: deterministic rules, then Apple's typed decision, then keyword rules as the labelled fallback;
// a fast set adapted by recorded outcomes; owner pins; every decision recorded. This view shows who answered in the
// range, how each kind of request is going, the changes the adaptation rules made from evidence (Keep or Undo), routing
// accuracy for Apple's decision beside the keyword rules, and replay: any past turn re-run through today's rules as a
// dry run (nothing is answered, recorded or changed).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { decisionRecords, routingRules, pinIntent, setAdaptationThresholds, type RoutingRules } from '../utils/tai/telemetry/client';
import { createTypedRouter, effectiveFastSet } from '../utils/tai/router/router';
import { INTENTS } from '../utils/tai/router/intents';
import type { RouteDecision } from '../utils/tai/brains/hybridBrain';
import { checkKeywordRouting } from '../utils/tai/insights/localChecker';
import { verdictFor } from '../utils/tai/insights/verdicts';
import { routingShares } from '../utils/tai/insights/view';
import type { InsightsSummary } from '../utils/tai/insights/client';
import { Button, ButtonRow, Disclosure, Field, Legend, PageColumns, Select, SettingRow, Surface, SurfaceHead, type LegendTone } from './ui';
import { Gap, VerdictLine } from './insights/parts';
import { PccQuotaLine } from './PccQuotaLine';
import { loadLocalBrainPreference, routingRuleInWords } from '../utils/tai/localBrain';
import { loadCloudPrefs } from '../utils/tai/cloudPrefs';

// The "Who answered" bar: one colour per answerer, each named in the legend beside it.
const shareKey = (label: string) => label.split(' ')[0].toLowerCase();
const SHARE_TONE: Record<string, LegendTone> = { apple: 'green', 'apple-assisted': 'green-accent', qwen: 'accent', looked: 'amber', sent: 'neutral' };

type Decision = { id: string; kind: string; at: number; choice?: string; tier?: string; reason?: string; inputs?: { text?: string }; typed?: { intent?: string | null }; timings?: { routeMs?: number } };
type Pin = 'auto' | 'apple' | 'qwen';

/** Kinds of request in Ty's words (the router's intents). */
export const INTENT_NAMES: Record<string, string> = {
  'small-talk': 'Small talk', 'quick-fact': 'Quick fact', definition: 'What a word means', math: 'Maths', 'unit-conversion': 'Unit conversion',
  'writing-help': 'Writing help', summarize: 'Summaries', advice: 'Advice', planning: 'Planning', technical: 'Technical questions',
  'music-studio': 'Music and the studio', calendar: 'Calendar', weather: 'Weather', news: 'News', 'locai-help': 'Help with LocAI',
  'model-advice': 'Which model to use', memory: 'Things TIA remembers', unknown: 'Not sure', web: 'Looked up on the web', 'browser-interact': 'LocAI Browser tasks',
};
export const intentName = (i: string) => INTENT_NAMES[i] ?? i;
const PINS: ReadonlyArray<{ value: Pin; label: string }> = [{ value: 'auto', label: 'Let TAI decide' }, { value: 'apple', label: 'Always Apple' }, { value: 'qwen', label: 'Always Qwen' }];
const TIER: Record<string, string> = { rules: 'fixed rules', 'apple-model': "Apple's decision", 'keyword-fallback': 'keyword rules' };
const ACK_KEY = 'locai:routing:kept-changes:v1';
const readAck = (): string[] => { try { return JSON.parse(localStorage.getItem(ACK_KEY) ?? '[]') ?? []; } catch { return []; } };

export function RoutingLab({ summary = null }: { summary?: InsightsSummary | null } = {}) {
  const [rules, setRules] = useState<RoutingRules | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [replays, setReplays] = useState<Record<string, RouteDecision | { error: string }>>({});
  const [kept, setKept] = useState<string[]>(readAck);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try { const [r, d] = await Promise.all([routingRules(), decisionRecords(100, 'route')]); setRules(r); setDecisions(d.decisions as Decision[]); setError(''); }
    catch (e) { setError(`LocAI isn't answering, so routing can't be read right now (${(e as Error).message}).`); }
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
  const keep = (id: string) => { const next = [...new Set([...kept, id])]; setKept(next); try { localStorage.setItem(ACK_KEY, JSON.stringify(next)); } catch { /* remembered for this visit */ } };
  const fast = effectiveFastSet(rules);
  const thr = rules?.thresholds;
  const shares = summary ? routingShares(summary) : null;
  const keyword = useMemo(() => checkKeywordRouting('quick'), []);
  const appleRouting = summary?.skills.find(s => s.skillId === 'routing-accuracy' && s.subject === 'router-apple')?.runs.slice().sort((a, b) => b.at - a.at)[0];
  const rate = (passed: number, n: number) => (n ? Math.round((passed / n) * 1000) / 10 : null);
  const adaptations = (rules?.changes ?? []).filter(c => c.by === 'adaptation' && !kept.includes(c.id));
  const pinned = new Map((rules?.rules ?? []).map(r => [r.intent, r]));

  const main = (
    <>
      <Surface data-routing-rule>
        <SurfaceHead title="The rule in force" />
        <p className="ui-setting-help">{routingRuleInWords(loadLocalBrainPreference(), loadCloudPrefs())}</p>
        <PccQuotaLine />
      </Surface>
      <Surface data-routing-who>
        <SurfaceHead title="Who answered" help={summary ? `${summary.turns} turn${summary.turns === 1 ? '' : 's'} in this period` : undefined} />
        {shares && shares.some(s => s.count) ? (
          <>
            <div className="ins-stack" role="img" aria-label={shares.map(s => `${s.label}: ${s.count}`).join(', ')}>
              {shares.filter(s => s.count).map(s => <span key={s.label} className={`ins-stack-seg is-${shareKey(s.label)}`} data-series={shareKey(s.label)} style={{ width: `${(s.share ?? 0) * 100}%` }} />)}
            </div>
            <Legend label="Who answered, by colour" data-routing-who-legend
              items={shares.map(s => ({ id: shareKey(s.label), label: s.label, tone: SHARE_TONE[shareKey(s.label)] ?? 'neutral', value: s.count, detail: s.share == null ? '' : `${Math.round(s.share * 100)}%` }))} />
          </>
        ) : <Gap>No turns in this period yet.</Gap>}
      </Surface>
      <Surface data-routing-kinds>
        <SurfaceHead title="By kind of request" help="Who answers by default, how it's going, and your pin. This is the only place a route is pinned." />
        <table className="ins-table">
          <thead><tr><th>Kind of request</th><th>Answered by default</th><th>How it's going</th><th>Pin</th></tr></thead>
          <tbody>{INTENTS.filter(i => i !== 'unknown').map(i => {
            const r = pinned.get(i), stats = summary?.byIntent?.[i];
            const going = !stats?.n ? 'No turns yet' : `${stats.n} turn${stats.n === 1 ? '' : 's'} · re-asked ${Math.round((stats.reasked / stats.n) * 100)}%${stats.rated ? ` · your rating ${(stats.ratingSum / stats.rated).toFixed(1)} of 5` : ''}`;
            return (
              <tr key={i} data-routing-intent={i}>
                <td>{intentName(i)}</td>
                <td>{r?.pin ? (r.pin === 'apple' ? 'Apple (your pin)' : 'Qwen (your pin)') : fast.has(i) ? 'Apple may answer' : 'Qwen'}{r?.demoted && !r.pin ? ' · moved to Qwen by results' : ''}</td>
                <td>{going}</td>
                <td><Select label={`Route for ${intentName(i)}`} width="sm" value={(r?.pin ?? 'auto') as Pin} options={PINS} onChange={p => void pinIntent(i, p).then(setRules)} /></td>
              </tr>);
          })}</tbody>
        </table>
      </Surface>
      <Surface data-routing-suggested>
        <SurfaceHead title="Changes from results" help="When Apple's quick answers about something are often re-asked, corrected or rated low, TAI hands that kind of request to Qwen. Keep the change, or undo it so Apple answers again." />
        {adaptations.length ? (
          <ul className="ins-suggestions">{adaptations.map(c => (
            <li key={c.id} data-routing-suggestion={c.intent}>
              <p><strong>{intentName(c.intent)}</strong>: now answered by Qwen.</p>
              <p className="ins-fine">{c.reason}</p>
              <ButtonRow>
                <Button size="sm" variant="secondary" onClick={() => keep(c.id)}>Keep</Button>
                <Button size="sm" variant="quiet" onClick={() => void pinIntent(c.intent, 'apple', 'You undid a change made from results').then(r => { setRules(r); keep(c.id); })}>Undo: always Apple</Button>
              </ButtonRow>
            </li>))}</ul>
        ) : <Gap>No changes waiting for you.</Gap>}
      </Surface>
      <Surface data-routing-accuracy>
        <SurfaceHead title="Routing accuracy" help="From the check-up's labelled questions: does the right model get each kind of request?" />
        <VerdictLine label="Apple's decision" v={verdictFor('skill-pass', appleRouting ? rate(appleRouting.passed, appleRouting.samples) : null, undefined, { unmeasuredReason: 'Run a check-up to measure it.' })} />
        <VerdictLine label="Keyword rules (the fallback)" v={verdictFor('skill-pass', rate(keyword.summary.passed, keyword.summary.samples))} extra={` · scored by LocAI's own checker on ${keyword.summary.samples} questions`} />
      </Surface>
      <Surface data-routing-replay>
        <SurfaceHead title="Replay a past turn" help="Runs a past request through today's rules. Nothing is answered, recorded or changed." actions={<Button size="sm" variant="quiet" onClick={() => void refresh()}>Refresh</Button>} />
        {decisions.length ? (
          <table className="ins-table" data-routing-history>
            <thead><tr><th>When</th><th>What you asked</th><th>Kind</th><th>Went to</th><th>Decided by</th><th>Today's rules</th></tr></thead>
            <tbody>{decisions.map(d => { const r = replays[d.id]; return (
              <tr key={d.id}><td>{new Date(d.at).toLocaleString()}</td><td>{(d.inputs?.text ?? '').slice(0, 60)}</td><td>{d.typed?.intent ? intentName(d.typed.intent) : 'Not sure'}</td><td>{d.choice}</td>
                <td>{TIER[d.tier ?? ''] ?? d.tier}{d.timings?.routeMs != null ? ` · ${d.timings.routeMs} ms` : ''}</td>
                <td>{r ? ('error' in r ? r.error : `${r.answer}${r.intent ? ` (${intentName(r.intent)})` : ''}${r.answer !== d.choice ? ' · would change' : ' · same'}`) : <Button size="sm" variant="quiet" onClick={() => void replay(d)}>Replay</Button>}</td></tr>); })}</tbody>
          </table>
        ) : <Gap>No recorded decisions yet.</Gap>}
      </Surface>
    </>
  );
  const side = (
    <>
      <Surface data-rule-changes-card>
        <SurfaceHead title="Every rule change" help="Yours and the ones made from results, newest first." />
        <ol className="ins-change-log" data-rule-changes>{(rules?.changes ?? []).map(c => <li key={c.id} data-change-by={c.by}><strong>{c.intent} · {c.change}</strong><span>{c.by === 'adaptation' ? 'Adaptation' : 'You'}: {c.reason}</span><time>{new Date(c.at).toLocaleString()}</time></li>)}
          {!rules?.changes.length && <li><span>No rule changes yet.</span></li>}</ol>
      </Surface>
      {thr && (
        <Surface data-routing-thresholds>
          <Disclosure title="When results move a request to Qwen">
            <SettingRow label="Minimum turns" help="How many Apple answers are needed before results count." control={<Field width="sm" type="number" min={3} max={500} defaultValue={thr.minSamples} aria-label="Minimum turns" onBlur={e => void setAdaptationThresholds({ minSamples: Number(e.target.value) }).then(setRules)} />} />
            <SettingRow label="Move above (%)" help="Share re-asked, corrected or rated low." control={<Field width="sm" type="number" min={5} max={95} defaultValue={Math.round(thr.demoteRate * 100)} aria-label="Move above percent" onBlur={e => void setAdaptationThresholds({ demoteRate: Number(e.target.value) / 100 }).then(setRules)} />} />
            <SettingRow label="Look back (turns)" help="How many recent Apple answers are counted." control={<Field width="sm" type="number" min={10} max={500} defaultValue={thr.windowTurns} aria-label="Look back turns" onBlur={e => void setAdaptationThresholds({ windowTurns: Number(e.target.value) }).then(setRules)} />} />
          </Disclosure>
        </Surface>
      )}
    </>
  );
  return (
    <section className="ins-routing" data-routing-lab aria-label="Routing">
      {error && <p role="alert">{error}</p>}
      <PageColumns main={main} side={side} />
    </section>
  );
}
