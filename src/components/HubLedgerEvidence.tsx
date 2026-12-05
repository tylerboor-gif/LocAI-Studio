import {LeaderboardEvidenceConstellation} from './LeaderboardEvidenceConstellation';
import { ModeEligibilityLabels } from './EconomicsReadouts';
import { subscribePrices, getPriceVersion } from '../utils/pricingRegistry';
import { SERVICE_PRICES } from '../utils/servicePricing';
import { seedFor } from '../data/modelLifecycleRegistry';
/* ── HubLedgerEvidence (v6.6.6.4 Gate M) — Leaderboard + Published Pricing ────
   Two Global Ledger views beside Spend and Lessons Learned, in the same visual
   language.

   LEADERBOARD — LocAI-observed evidence, not a benchmark and not a verdict.
   Scoped (task class / role / provider / window); every dimension is its own
   column; the one sortable composite is shown as performance × confidence;
   calls are traffic, never quality. A hard need (writes files / hears audio /
   structured output) is a SEPARATE gate column from the model contract:
   evidence never makes an ineligible model eligible.

   PUBLISHED PRICING — list rates from LocAI's existing tables, each row with
   its official source, as-of date, computed freshness and exact/derived/unknown
   status. Units are never mixed; Unknown is never $0; re-checking a page is an
   audited event; corrected rates keep their history (priceChangeLog). */
import { Fragment, useMemo, useState, useSyncExternalStore } from 'react';
import { LEADERBOARD_AXES, LEADERBOARD_SIZES, readLeaderboardSize, saveLeaderboardSize, PriceCompareChart, CreativeUnitCharts, type LeaderboardAxes, type LeaderboardSize, type PriceBasis } from './LedgerCharts';
import { LocalSurfaceHeader } from './LocalSurfaceHeader';
import { aggregateLessons, observedTaskClasses, type getTelemetrySnapshot } from '../utils/telemetry';
import { leaderboardRows, sortLeaderboard, type LeaderboardSort, type RecommendationNeed } from '../utils/recommendations';
import {
  PRICE_SOURCES, effectiveSource, freshnessOf, publishedTextPrices, recordPriceVerification, sortPriceRows,
  type PriceSortKey, type PriceUnit, pricingCoverage, publishedCreativePrice,
} from '../utils/pricingProvenance';
import { PRICE_CHANGES } from '../data/priceChangeLog';
import { modelRoster, subscribeRoster, getRosterVersion } from '../utils/hubRoster';
import { exactContractFor } from '../data/exactModelContracts';
import { fmtUsd } from '../utils/hubCost';
import type { PriceProvider } from '../utils/pricing';

export type LedgerView = 'spend' | 'lessons' | 'leaderboard' | 'pricing';

/* v6.6.6.8 UI-02 — the Ledger's local nav is published ONCE by HubGlobalLedger
   into the page-header row. Views no longer render their own nav row; this
   stays as a no-op so older call sites cannot resurrect a body slab. */
export function LedgerTabs(_: { view: LedgerView; onView: (view: LedgerView) => void }): null { return null; }

/** The Global Ledger's header-row nav (published by HubGlobalLedger). */
export function LedgerHeaderNav({ view, onView, active }: { view: LedgerView; onView: (view: LedgerView) => void; active: boolean }) {
  const tab = (id: LedgerView, label: string) => <button key={id} role="tab" aria-selected={view === id} className={view === id ? 'on' : ''} data-ledger-tab={id} onClick={() => onView(id)}>{label}</button>;
  return <LocalSurfaceHeader title="Global Ledger" label="Global Ledger views" surface="ledger" active={active}>
    {tab('spend', 'Spend')}{tab('lessons', 'Lessons Learned')}{tab('leaderboard', 'Leaderboard')}{tab('pricing', 'Published Pricing')}
  </LocalSurfaceHeader>;
}

const pct = (n: number | null) => (n == null ? 'Unknown' : `${Math.round(n * 100)}%`);
const secs = (n: number | null) => (n == null ? 'Unknown' : `${Math.round(n / 1000)}s`);
const STRENGTH_LABEL = { none: 'no outcomes', provisional: 'provisional', moderate: 'moderate', settled: 'settled' } as const;
type Need = 'none' | 'write' | 'audio' | 'structured';
const NEED: Record<Need, RecommendationNeed['requires'] | undefined> = {
  none: undefined, write: { workspaceWrite: true }, audio: { audioInput: true }, structured: { structuredOutput: true },
};

export function LeaderboardView({ executions, onView }: { executions: ReturnType<typeof getTelemetrySnapshot>['executions']; onView: (v: LedgerView) => void }) {
  const [taskClass, setTaskClass] = useState('');
  const [role, setRole] = useState('');
  const [provider, setProvider] = useState('');
  const [windowDays, setWindowDays] = useState<'30' | '90' | 'all'>('90');
  const [need, setNeed] = useState<Need>('none');
  const [sort, setSort] = useState<LeaderboardSort>('evidence');
  /* v6.6.6.6 Gate G2 — chart + table share `rows`; selection is shared too. */
  const [axes, setAxes] = useState<LeaderboardAxes>('confidence-performance');
  const [picked, setPicked] = useState<string | undefined>(undefined);
  /* v6.6.6.8 LB-01 — size preference (pure read on mount; written only on change). */
  const [chartSize, setChartSize] = useState<LeaderboardSize>(() => readLeaderboardSize());
  const [evidenceExpanded,setEvidenceExpanded] = useState(false);
  const since = windowDays === 'all' ? undefined : Date.now() - Number(windowDays) * 86_400_000;
  const classes = useMemo(() => observedTaskClasses(), [executions]);
  const roles = useMemo(() => aggregateLessons('role', { since }).map(r => r.key), [executions, since]);
  const providers = useMemo(() => aggregateLessons('provider', { since }).map(r => r.key), [executions, since]);
  const rows = useMemo(() => sortLeaderboard(
    leaderboardRows(aggregateLessons('model', { since, taskClass: taskClass || undefined, roleId: role || undefined, provider: provider || undefined }), NEED[need]),
    sort,
  ), [executions, since, taskClass, role, provider, need, sort]);
  const gated = NEED[need] !== undefined;
  return <div className="hub-global ll-root lb-root" data-evidence-size={evidenceExpanded?'expanded':chartSize} data-ledger-view="leaderboard">
    <LedgerTabs view="leaderboard" onView={onView} />
    <div className="ledger-panel ledger-intro" data-ledger-panel="intro">
      <div className="hub-kicker">Leaderboard</div>
      <div className="hub-fine">LocAI-observed outcomes within the scope you choose — not a benchmark and not one universal “best”. Calls are traffic, never quality. A small sample is promising, not proven.</div>
    </div>
    <div className="ledger-panel ll-controls" data-ledger-panel="controls">
      <label className="hub-field"><span>Task class</span><select value={taskClass} onChange={e => setTaskClass(e.target.value)} data-lb-taskclass><option value="">All task classes</option>{classes.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
      <label className="hub-field"><span>Role</span><select value={role} onChange={e => setRole(e.target.value)}><option value="">All roles</option>{roles.map(r => <option key={r} value={r}>{r}</option>)}</select></label>
      <label className="hub-field"><span>Provider</span><select value={provider} onChange={e => setProvider(e.target.value)}><option value="">All providers</option>{providers.map(p => <option key={p} value={p}>{p}</option>)}</select></label>
      <label className="hub-field"><span>Window</span><select value={windowDays} onChange={e => setWindowDays(e.target.value as typeof windowDays)}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All observed</option></select></label>
      <label className="hub-field"><span>Must be able to</span><select value={need} onChange={e => setNeed(e.target.value as Need)} data-lb-need><option value="none">(no hard need)</option><option value="write">Write workspace files</option><option value="audio">Hear audio</option><option value="structured">Structured output (Hub)</option></select></label>
      <label className="hub-field"><span>Sort by</span><select value={sort} onChange={e => setSort(e.target.value as LeaderboardSort)} data-lb-sort>
        <option value="evidence">Evidence (performance × confidence)</option><option value="completion">Completion</option><option value="firstPass">First pass</option>
        <option value="costToSuccess">Cost to success (low first)</option><option value="timeToSuccess">Time to success (fast first)</option><option value="tasks">Sample size</option>
      </select></label>
    </div>
    {rows.length > 0 && (
      <div className="ledger-panel lb-visual" data-ledger-panel="leaderboard-visual">
        <div className="lb-display-controls"><label className="lb-control-pill"><span>View</span><select value={axes} onChange={e => setAxes(e.target.value as LeaderboardAxes)} data-lb-axes>
          {(Object.keys(LEADERBOARD_AXES) as LeaderboardAxes[]).map(k => <option key={k} value={k}>{LEADERBOARD_AXES[k].label}</option>)}
        </select></label>
        <label className="lb-control-pill"><span>Size</span><select value={chartSize} data-lb-size onChange={e => { const v = e.target.value as LeaderboardSize; setChartSize(v); saveLeaderboardSize(v); }}>
          {(Object.keys(LEADERBOARD_SIZES) as LeaderboardSize[]).map(k => <option key={k} value={k}>{LEADERBOARD_SIZES[k].label}</option>)}
        </select></label>
        </div>
        <LeaderboardEvidenceConstellation rows={rows} axes={axes} selected={picked} onSelect={setPicked} size={chartSize} onExpand={setEvidenceExpanded} />
        {rows.find(r => r.key === picked) && <div className="ledger-panel" data-lb-detail={picked}>
          {(() => { const r = rows.find(row => row.key === picked)!; return <>
            <b>{r.model}</b> · {r.provider} · {STRENGTH_LABEL[r.strength]}
            <div className="hub-fine">{r.tasks} observed tasks · {r.calls} calls · performance {r.performance == null ? 'Unknown' : r.performance.toFixed(2)} · confidence {r.confidence.toFixed(2)} · {r.explanation}</div>
            <div className="hub-fine">Completion {pct(r.completionRate)} · artifacts {pct(r.artifactSuccessRate)} · repairs {r.repairRounds} · retries {r.retries} · fallbacks {r.fallbacks} · time/success {secs(r.timePerSuccessMs)} · spend {fmtUsd(r.totalSpendUsd)}</div>
            <div className="hub-fine">Verifier {pct(r.verifierPassRate)} · accepted {pct(r.userAcceptanceRate)} · first pass {pct(r.firstPassRate)} · cost/success {r.costPerSuccessUsd == null ? 'Unknown' : fmtUsd(r.costPerSuccessUsd)} · {r.unpricedCalls} unpriced calls</div>
          </>; })()}
        </div>}
      </div>
    )}
    {rows.length ? <div className="ll-table-wrap" data-lb-table-size={evidenceExpanded?'expanded':chartSize} style={{height:`${({compact:360,standard:560,expanded:760} as const)[evidenceExpanded?'expanded':chartSize]}px`}}><table className="hub-table ll-table lb-table">
      <thead><tr>
        <th>model</th>{gated && <th>eligible</th>}<th>sample</th><th>evidence</th><th>completion</th><th>first pass</th><th>verifier</th><th>accepted</th><th>artifacts</th><th>repairs</th><th>retries · fallbacks</th><th>time / success</th><th>cost / success</th><th>spend</th>
      </tr></thead>
      <tbody>{rows.map(r => (
        <tr key={r.key} data-lb-row={r.key} data-lb-selected={picked === r.key ? 'yes' : undefined} onClick={() => setPicked(picked === r.key ? undefined : r.key)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(picked === r.key ? undefined : r.key); } }} tabIndex={0} aria-label={`${r.model} evidence details`} className={`${r.eligibility && !r.eligibility.eligible ? 'lb-ineligible' : ''} ${picked === r.key ? 'lb-selected' : ''}`} title={r.explanation}>
          <td><b>{r.model}</b><div className="hub-fine">{r.provider}</div></td>
          {gated && <td data-lb-eligible={String(!!r.eligibility?.eligible)}>{r.eligibility?.eligible ? <span className="lb-gate is-yes">Eligible</span> : <span className="lb-gate is-no" title={r.eligibility?.reason}>No — {r.eligibility?.reason}</span>}</td>}
          <td><span className={`lb-strength is-${r.strength}`}>{STRENGTH_LABEL[r.strength]}</span><div className="hub-fine">{r.tasks} task{r.tasks === 1 ? '' : 's'} · {r.calls} call{r.calls === 1 ? '' : 's'}</div></td>
          <td data-lb-evidence>{r.evidenceScore == null ? 'Unknown' : <span title="performance × confidence">{r.performance!.toFixed(2)} × {r.confidence.toFixed(2)} = <b>{r.evidenceScore.toFixed(2)}</b></span>}</td>
          <td>{pct(r.completionRate)}</td><td>{pct(r.firstPassRate)}</td><td>{pct(r.verifierPassRate)}</td><td>{pct(r.userAcceptanceRate)}</td><td>{pct(r.artifactSuccessRate)}</td>
          <td>{r.repairRounds}</td><td>{r.retries} · {r.fallbacks}</td><td>{secs(r.timePerSuccessMs)}</td>
          <td>{r.costPerSuccessUsd == null ? 'Unknown' : fmtUsd(r.costPerSuccessUsd)}</td>
          <td>{fmtUsd(r.totalSpendUsd)}{r.unpricedCalls ? <div className="hub-fine">{r.unpricedCalls} unpriced</div> : null}</td>
        </tr>
      ))}</tbody>
    </table></div> : <div className="ledger-panel hub-empty" data-ledger-panel="empty">No LocAI-observed outcomes in this scope yet. Evidence appears after real receipts and task outcomes exist.</div>}
    {gated && <div className="ledger-panel hub-fine" data-ledger-panel="gate-note">Eligibility comes from each model's capability contract, not from its record. An ineligible model stays ineligible however well it did elsewhere.</div>}
  </div>;
}

const FRESH_LABEL = { fresh: 'fresh', aging: 'aging', stale: 'stale', unverified: 'unverified' } as const;
const money = (n: number | undefined) => (n === undefined ? 'Unknown' : `$${n.toFixed(n < 1 ? 3 : 2)}`);
const priceKey = (p: string): PriceProvider => (p === 'openai' ? 'gpt' : p) as PriceProvider;

export function PublishedPricingView({ onView, now = Date.now() }: { onView: (v: LedgerView) => void; now?: number }) {
  const [sort, setSort] = useState<PriceSortKey>('input');
  const [providerFilter, setProviderFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'exact' | 'derived' | 'unknown'>('');
  const [search, setSearch] = useState('');
  const [pickedPrice, setPickedPrice] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<string | null>(null);
  /* v6.6.6.5 Gate F — the roster is READ each render against its version, so a
     live catalog that registers after this view mounts still appears. */
  const pricingVersion=useSyncExternalStore(subscribePrices,getPriceVersion,getPriceVersion);
  const rosterVersion = useSyncExternalStore(subscribeRoster, getRosterVersion, getRosterVersion);
  const roster = useMemo(() => modelRoster().filter(e => e.status === 'selectable' && seedFor(e.provider, e.model)?.state !== 'retired' && e.model !== 'gemini-2.5-flash-image'), [rosterVersion]);
  const allRows = useMemo(() => publishedTextPrices(
    roster.filter(e => e.kinds.some(k => k === 'text' || k === 'code')).map(e => ({ provider: priceKey(e.provider), model: e.model })), now,
  ), [roster, tick, now, pricingVersion]);
  const providers = useMemo(() => [...new Set(allRows.map(r => r.provider))].sort(), [allRows]);
  const rows = useMemo(() => sortPriceRows(allRows.filter(r => (!providerFilter || r.provider === providerFilter) && (!statusFilter || r.status === statusFilter) && (!search || `${r.provider} ${r.model}`.toLowerCase().includes(search.toLowerCase()))), sort), [allRows, providerFilter, statusFilter, search, sort]);
  const [basis, setBasis] = useState<PriceBasis>('input');
  const creative = roster.filter(e => e.kinds.every(k => k === 'image' || k === 'video' || k === 'audio'));
  const sources = PRICE_SOURCES.map(s => ({ s: effectiveSource(s), f: freshnessOf(effectiveSource(s).asOf, now) }));
  /* v6.6.6.6 Gate F5 — rate COVERAGE per provider, separate from source freshness. */
  const coverage = useMemo(() => {
    const out: Record<string, ReturnType<typeof pricingCoverage>> = {};
    for (const p of new Set([...allRows.map(r => r.provider), ...creative.map(e => priceKey(e.provider))])) {
      const text = allRows.filter(r => r.provider === p).map(r => ({ model: r.model, status: r.status, note: r.note }));
      const media = creative.filter(e => priceKey(e.provider) === p).map(e => { const c = publishedCreativePrice(p, e.model); return { model: e.model, status: c.status, lifecycle: c.lifecycle }; });
      const src = sources.find(x => x.s.provider === p && x.s.unit === 'text-tokens');
      out[p] = pricingCoverage([...text, ...media], src?.s.label ?? p, src?.f.freshness === 'fresh');
    }
    return out;
  }, [allRows, creative, sources]);
  return <div className="hub-global ll-root pp-root" data-ledger-view="pricing">
    <LedgerTabs view="pricing" onView={onView} />
    <div className="ledger-panel ledger-intro" data-ledger-panel="intro">
      <div className="hub-kicker">Published Pricing</div>
      <div className="hub-fine">Providers' list rates as held by LocAI, each with its source and age. This is the published price — not what LocAI settled (Spend) and not a provider balance. Unknown is never $0.</div>
    </div>
    <section className="ledger-panel pp-sources-panel" data-ledger-panel="sources" aria-label="Pricing sources and freshness">
      <div className="hub-kicker">Sources &amp; freshness</div>
      <div className="pp-sources">
      {sources.map(({ s, f }) => {
        const key = `${s.provider}:${s.unit}`;
        return <div key={key} className="pp-source" data-price-source={key} data-freshness={f.freshness}>
          <div className="pp-source-head">
            <b>{s.label}</b>
            <span className={`pp-fresh is-${f.freshness}`}>{FRESH_LABEL[f.freshness]}{f.ageDays != null ? ` · ${f.ageDays}d` : ''}</span>
          </div>
          {/* v6.6.6.6 Gate G4 — ONE clear hierarchy per card: labelled facts,
              then a single action whose emphasis follows need. Only a source
              that is stale, aging or unverified gets a primary button, so a
              page of fresh sources no longer shows a wall of primaries. */}
          <dl className="pp-facts">
            <div><dt>Source</dt><dd><a className="pp-link" href={s.sourceUrl} target="_blank" rel="noreferrer noopener" data-source-link={key}>Official page ↗</a></dd></div>
            {allRows.some(r=>r.provider===s.provider&&r.source.asOfBasis==='provider-api')&&<div><dt>API refresh</dt><dd data-api-price-freshness={s.provider}>{allRows.filter(r=>r.provider===s.provider&&r.source.asOfBasis==='provider-api').sort((a,b)=>(b.source.fetchedAt??'').localeCompare(a.source.fetchedAt??''))[0]?.source.fetchedAt} · exact refreshed rows show their own authority below</dd></div>}
            <div><dt>Checked</dt><dd data-source-checked={key}>{s.asOf ? <>{s.asOf} <span className="hub-fine">· {s.asOfBasis === 'owner-verified' ? 're-checked by you' : 'recorded in source'}</span></> : <span className="hub-fine">never recorded</span>}</dd></div>
            {s.unit === 'text-tokens' && coverage[s.provider] && (
              <div><dt>Coverage</dt><dd className="pp-coverage" data-price-coverage={s.provider} title="Freshness says the page was checked; coverage says how many of LocAI's models actually have a rate.">{coverage[s.provider].summary.replace(/^.*? pricing source (?:verified|not re-verified) · /, '')}</dd></div>
            )}
          </dl>
          {s.notes && (s.notes.length > 140
            ? <details className="pp-note-more"><summary className="hub-fine pp-note" title={s.notes}>{s.notes}</summary><div className="hub-fine">{s.notes}</div></details>
            : <div className="hub-fine pp-note">{s.notes}</div>)}
          {confirming === key ? (
            <div className="pp-confirm" data-recheck-confirm={key}>
              <input value={notes[key] ?? ''} onChange={e => setNotes(n => ({ ...n, [key]: e.target.value }))} placeholder="What changed? (optional)" aria-label={`Re-check note for ${s.label}`} />
              <div className="pp-actions">
                <button type="button" className="btn btn-primary btn-sm" data-record-verification={key}
                  title="Records that you re-checked the official page today. Rates are not edited here; a changed rate is corrected in code with its old value kept in the change record."
                  onClick={() => { recordPriceVerification(s.provider, s.unit as PriceUnit, notes[key] ?? '', Date.now()); setNotes(n => ({ ...n, [key]: '' })); setConfirming(null); setTick(t => t + 1); }}>Save re-check</button>
                <button type="button" className="hub-linkbtn" onClick={() => setConfirming(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="pp-actions">
              <button type="button" data-recheck-open={key} data-emphasis={f.freshness === 'fresh' ? 'quiet' : 'needed'}
                className={f.freshness === 'fresh' ? 'btn btn-ghost btn-sm pp-recheck' : 'btn btn-primary btn-sm pp-recheck'}
                title={f.freshness === 'fresh' ? 'This source is fresh. Record a re-check only if you just verified the page.' : 'This source needs a re-check: open the official page, then record it.'}
                onClick={() => setConfirming(key)}>Mark re-checked</button>
            </div>
          )}
        </div>;
      })}
      </div>
    </section>
    <div className="ledger-panel ll-controls" data-ledger-panel="text-controls">
      <div className="hub-kicker">Text &amp; code models · USD per 1M tokens</div>
      <label className="hub-field"><span>Find model</span><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Model ID or provider" data-price-search /></label>
      <label className="hub-field"><span>Provider</span><select value={providerFilter} onChange={e => setProviderFilter(e.target.value)} data-price-provider>
        <option value="">All providers</option>{providers.map(p => <option key={p} value={p}>{PRICE_SOURCES.find(x => x.provider === p)?.label ?? p}</option>)}
      </select></label>
      <label className="hub-field"><span>Status</span><select value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)} data-price-status-filter>
        <option value="">Any</option><option value="exact">Exact</option><option value="unknown">Unknown</option>
      </select></label>
      <label className="hub-field"><span>Cheapest → most expensive by</span><select value={sort} onChange={e => setSort(e.target.value as PriceSortKey)} data-price-sort>
        <option value="input">Input</option><option value="cached">Cached input</option><option value="output">Output</option>
      </select></label>
      <span className="hub-fine" data-price-count>{rows.length} of {allRows.length} models</span>
    </div>

    {/* v6.6.6.6 Gate G3 — a comparison VIEW of the same filtered text rows; exact table kept below. */}
      <div className="ledger-panel pp-visual" data-ledger-panel="pricing-visual">
        <label className="hub-field"><span>Compare</span><select value={basis} onChange={e => setBasis(e.target.value as PriceBasis)} data-pp-basis>
          <option value="input">Input</option><option value="output">Output</option><option value="cached">Cached input</option>
        </select></label>
        <PriceCompareChart rows={rows} basis={basis} />
      </div>    <div className="ll-table-wrap"><table className="hub-table ll-table pp-table">
      <thead><tr><th>model</th><th>provider</th><th>input</th><th>cached input</th><th>output</th><th>status</th><th>freshness</th><th>source</th></tr></thead>
      <tbody>{rows.map(r => (
        <Fragment key={`${r.provider}:${r.model}`}><tr data-price-row={`${r.provider}:${r.model}`} data-price-status={r.status} data-price-selected={pickedPrice === `${r.provider}:${r.model}` ? 'yes' : undefined} onClick={() => setPickedPrice(pickedPrice === `${r.provider}:${r.model}` ? null : `${r.provider}:${r.model}`)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPickedPrice(pickedPrice === `${r.provider}:${r.model}` ? null : `${r.provider}:${r.model}`); } }} tabIndex={0} aria-expanded={pickedPrice === `${r.provider}:${r.model}`} aria-label={`${r.model} published pricing details`}>
          <td><b>{r.model}</b>{exactContractFor(r.provider, r.model) ? <div className="hub-fine">exact contract</div> : null}</td><td>{r.source.label}</td>
          <td>{money(r.inputPerM)}</td><td>{money(r.cachedInputPerM)}</td><td>{money(r.outputPerM)}</td>
          <td title={r.status === 'unknown' ? 'No published rate is recorded for this exact id in LocAI\'s pricing tables.' : r.note}><span className={`pp-status is-${r.status}`}>{r.status}</span>{r.status === 'derived' ? <div className="hub-fine">{r.match} match</div> : null}</td>
          <td><span className={`pp-fresh is-${r.freshness}`}>{FRESH_LABEL[r.freshness]}</span></td>
          <td className="hub-fine">{r.source.asOf ?? '—'}</td>
        </tr>
        {pickedPrice === `${r.provider}:${r.model}` && <tr className="pp-expanded" data-price-detail={pickedPrice}><td colSpan={8}>
          <strong>{r.model}</strong> · {r.provider} · {r.status} {r.match !== 'none' ? `(${r.match} match)` : ''}
          <div className="hub-fine">Input {money(r.inputPerM)} · cached input {money(r.cachedInputPerM)} · output {money(r.outputPerM)} per million tokens. {r.note}</div>
          <ModeEligibilityLabels provider={r.provider} model={r.model} />
          <div className="hub-fine">{r.source.label} · {r.source.asOfBasis==='provider-api'?`provider API ${r.source.sourceEndpoint} · fetched ${r.source.fetchedAt}`:`checked ${r.source.asOf ?? 'Unknown'}`} · {r.freshness}. <a href={r.source.sourceUrl} target="_blank" rel="noreferrer noopener">Official source ↗</a></div>
        </td></tr>}</Fragment>
      ))}</tbody>
    </table></div>
    <section className="ledger-panel pp-units" data-ledger-panel="units" aria-label="Other billing units">
      <div className="hub-kicker">Image, video &amp; audio services</div>
      <div className="hub-fine">Billed in their own units (per image, per second), so they are never sorted against text rates. Rates held by LocAI are shown; anything not held stays Unknown and links to its provider page.</div>
      <CreativeUnitCharts items={creative.map(e => ({ model: e.model, price: publishedCreativePrice(priceKey(e.provider), e.model) }))} />
      <div className="ll-table-wrap"><table className="hub-table pp-units-table">
        <thead><tr><th>model</th><th>provider</th><th>kind</th><th>billing unit</th><th>rate</th><th>source</th></tr></thead>
        <tbody>{creative.map(e => {
          const src = PRICE_SOURCES.find(x => x.provider === priceKey(e.provider));
          const cp = publishedCreativePrice(priceKey(e.provider), e.model);
          const unit = cp.status === 'exact' ? cp.unit : e.kinds.includes('video') ? 'per second of output' : e.kinds.includes('image') ? 'per image / image tokens' : 'audio tokens';
          return <tr key={`${e.provider}:${e.model}`} data-unit-row={`${e.provider}:${e.model}`} data-unit-status={cp.status}>
            <td><b>{e.model}</b>{cp.lifecycle === 'deprecated' ? <div className="hub-fine pp-deprecated">deprecated</div> : null}</td><td>{src?.label ?? e.provider}</td><td>{e.kinds.join(' / ')}</td><td>{unit}</td>
            <td>{cp.status === 'exact'
              ? <><span className="pp-unit-points">{cp.points.map(pt => `${pt.label === 'any' ? '' : `${pt.label} `}$${pt.usd}`).join(' · ')}</span>{(cp.unsupported?.length || cp.note) ? <details className="pp-unit-detail"><summary>Rate details</summary><div className="hub-fine">{cp.note}{cp.unsupported?.length ? ` · ${cp.unsupported.join(', ')} unsupported` : ''}</div></details> : null}</>
              : <span className="pp-status is-unknown" title={cp.note ?? 'No exact rate is recorded for this model and billing unit.'}>Unknown{cp.note ? ` · ${cp.note}` : ''}</span>}</td>
            <td>{src ? <a href={src.sourceUrl} target="_blank" rel="noreferrer noopener">provider page</a> : '—'}</td>
          </tr>;
        })}</tbody>
      </table></div>
    </section>
    <section className="ledger-panel" aria-label="Hosted runtime and tool pricing">
      <div className="hub-kicker">Hosted runtimes &amp; tools</div>
      <div className="hub-fine">Paid list rates are used for hard-ceiling reservations. Provider credits and remaining free quotas are not assumed.</div>
      {['openai','anthropic','gemini','xai','alibaba','kimi','zai'].filter(p => !providerFilter || providerFilter === p).map(p => <details key={p} className="pp-service-group"><summary>{p} · execution and services</summary><div className="ll-table-wrap"><table className="hub-table"><thead><tr><th>Service</th><th>List rate</th><th>Effective</th><th>Conditions</th></tr></thead><tbody>{SERVICE_PRICES.filter(r=>r.provider===p && (!search || `${r.label} ${r.kind}`.toLowerCase().includes(search.toLowerCase()))).map(r=><tr key={r.id}><td>{r.label}</td><td>{r.usd == null ? 'Unknown' : `$${r.usd}`} / {r.unit}{r.nativeCurrency && ` · ${r.nativeCurrency.currency} ${r.nativeCurrency.amount}`}{r.preview && ' · preview'}</td><td><a href={r.source} target="_blank" rel="noreferrer">{r.effectiveDate}</a></td><td>{r.note}</td></tr>)}</tbody></table></div></details>)}
    </section>
    <section className="ledger-panel pp-changes" aria-label="Recorded price changes" data-price-changes data-ledger-panel="changes">
      <div className="hub-kicker">Recorded price changes</div>
      {PRICE_CHANGES.length
        ? <div className="ll-table-wrap"><table className="hub-table"><thead><tr><th>when</th><th>model</th><th>field</th><th>mode</th><th>from</th><th>to</th><th>source</th></tr></thead>
          <tbody>{[...PRICE_CHANGES].reverse().map((c, i) => <tr key={i}><td>{c.changedOn}</td><td>{c.provider} {c.model}</td><td>{c.field}</td><td data-price-mode={c.mode ?? 'standard'}>{c.mode && c.mode !== 'standard' ? c.mode === 'fast' ? 'Fast Mode' : c.mode === 'long-context' ? 'long context' : 'batch' : 'standard'}</td><td>{c.from == null ? 'Unknown' : `$${c.from}`}</td><td>{c.to == null ? 'Unknown' : `$${c.to}`}</td><td><a href={c.source} target="_blank" rel="noreferrer noopener">page</a>{c.note ? <div className="hub-fine">{c.note}</div> : null}</td></tr>)}</tbody></table></div>
        : <div className="hub-fine">No rate corrections recorded yet.</div>}
    </section>
  </div>;
}
