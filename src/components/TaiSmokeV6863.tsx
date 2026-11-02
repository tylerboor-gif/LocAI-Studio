/** TEMPORARY Gate S (v6.8.6.3, Stage 1) — "v6.8.6.3 Smoke (temporary)". Restored from v6.8.6.2's panel (git `d546d07^`,
 *  TaiSmokeV6862.tsx) with its checks replaced by §10's grouped sections. Removed at v6.8.6.3 Gate H, only when the owner
 *  says so. Results live in the runner (they survive navigation and reload); one check runs at a time; each section runs
 *  on its own; Blocked means a prerequisite is missing, never a pass. */
import { useState, useSyncExternalStore } from 'react';
import { runSmokeCheck, runSmokeSection, smokeRecord, smokeReport, smokeState, smokeSubscribe, smokeRunning, dependencyProblem, SMOKE_CHECKS, SMOKE_SECTIONS, SMOKE_ROUND, SMOKE_VERSION,
  type SmokeHost, type SmokeStatus } from '../utils/tai/v6863Smoke';

const snapshot = () => `${smokeRunning() ?? ''}|${JSON.stringify(smokeState.results)}`;
const chipState = (s?: SmokeStatus) => s === 'Pass' ? 'ready' : s === 'Fail' ? 'failed' : s === 'Blocked' ? 'blocked' : s === 'Needs owner look' ? 'ask' : 'unknown';

export function TaiSmokeV6863({ host }: { host: SmokeHost | null }) {
  useSyncExternalStore(smokeSubscribe, snapshot, snapshot);
  const results = smokeState.results, busy = smokeRunning();
  const [notice, setNotice] = useState('');
  const owner = (id: string, s: SmokeStatus) => { const p = results[id]; smokeRecord({ ...(p ?? { id, at: Date.now(), facts: {} }), status: s, facts: { ...p?.facts, autoStatus: p?.status ?? null, ownerAnswer: s } }); };
  const save = () => { const url = URL.createObjectURL(new Blob([smokeReport()], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = `locai-v6863-smoke-stage1-r${SMOKE_ROUND}-${Date.now()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  return <div className="tai-v6863-smoke" data-v6863-smoke data-smoke-round={SMOKE_ROUND}>
    <p className="tai-fine">v{SMOKE_VERSION} Stage 1, round {SMOKE_ROUND}. Owner Mac only. Run a whole section or one check; sections do not depend on each other. One check runs at a time; while a scripted check talks to TAI, keep your hands off (the microphone is held). Unknown, Blocked and fixture results never mean acceptance.</p>
    <div className="ttune-voice-actions">
      <button type="button" className="locai-pill" onClick={() => void navigator.clipboard.writeText(smokeReport()).then(() => setNotice('Results copied.')).catch(() => setNotice('Copy unavailable. Use Save results.'))}>Copy results</button>
      <button type="button" className="locai-pill" onClick={save}>Save results</button>
    </div>
    {notice && <p className="tai-fine" role="status">{notice}</p>}
    {SMOKE_SECTIONS.map(sec => <section key={sec.id} className="tai-v6863-section" data-v6863-section={sec.id} aria-label={sec.title}>
      <div className="tai-v6863-check-head"><h4>{sec.title}</h4>
        <button type="button" className="locai-pill on" disabled={!!busy} onClick={() => void runSmokeSection(sec.id, host)}>Run section</button></div>
      <ol className="tai-v6863-checks">{SMOKE_CHECKS.filter(c => c.section === sec.id).map(c => { const r = results[c.id], dep = dependencyProblem(c.id); return <li key={c.id} data-v6863-check={c.id}>
        <div className="tai-v6863-check-head"><strong>{c.id} {c.title}</strong>
          <span className="tai-chip" data-state={chipState(r?.status)}>{busy === c.id ? 'Running…' : r?.status ?? 'Not run'}</span>
          <button type="button" className="locai-pill" disabled={!!busy} title={dep ?? undefined} onClick={() => void runSmokeCheck(c.id, host)}>Run</button></div>
        <p className="tai-fine">{c.how}{dep ? ` ${dep}` : ''}</p>
        <div className="ttune-voice-actions" role="group" aria-label={`Owner answer ${c.id}`}>{(['Pass', 'Fail', 'Unknown'] as SmokeStatus[]).map(s => <button type="button" key={s} className={`locai-pill${r?.facts?.ownerAnswer === s ? ' on' : ''}`} disabled={!!busy} onClick={() => owner(c.id, s)}>{s}</button>)}</div>
        {r && <details><summary>Raw diagnostics</summary><pre>{JSON.stringify(r.facts, null, 2)}</pre></details>}
      </li>; })}</ol>
    </section>)}
    <p className="tai-fine">Copy results and paste them back with anything you noticed, in your own words. The builder stops here until you answer.</p>
  </div>;
}
