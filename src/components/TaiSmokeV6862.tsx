/** TEMPORARY Gate S (v6.8.6.2) — "v6.8.6.2 Smoke (temporary)". Removed at Gate H; its pasted results are kept.
 *  Gate S R1: results live in the runner (they survive navigation and reload); one check runs at a time; check 6 shows the
 *  exact event before anything is written; Blocked means a prerequisite is missing, never a pass. */
import { useState, useSyncExternalStore } from 'react';
import { runSmokeCheck, deleteSmokeEvent, smokeReportProblems, prepareSmokeEvent, createSmokeEvent, smokeRecord, smokeState, smokeSubscribe, smokeRunning, SMOKE_CHECKS, SMOKE_ROUND,
  type SmokeEventPreview, type SmokeHost, type SmokeStatus } from '../utils/tai/v6862Smoke';
import { APP_VERSION } from '../types';

const AUTOMATIC = ['1', '2', '11'];
const snapshot = () => `${smokeRunning() ?? ''}|${JSON.stringify(smokeState.results)}|${smokeState.calendarEvents.map(e => e.eventId).join(',')}`;
const chipState = (s?: SmokeStatus) => s === 'Pass' ? 'ready' : s === 'Fail' ? 'failed' : s === 'Blocked' ? 'blocked' : 'unknown';

export function TaiSmokeV6862({ host }: { host: SmokeHost | null }) {
  useSyncExternalStore(smokeSubscribe, snapshot, snapshot);
  const results = smokeState.results, busy = smokeRunning();
  const [notice, setNotice] = useState(''), [preview, setPreview] = useState<SmokeEventPreview | null>(null), [askDelete, setAskDelete] = useState<string | null>(null);
  const run = (id: string) => void runSmokeCheck(id, host);
  const owner = (id: string, s: SmokeStatus) => { const p = results[id]; smokeRecord({ ...(p ?? { id, at: Date.now(), facts: {} }), status: s, facts: { ...p?.facts, autoStatus: p?.status ?? null, ownerAnswer: s } }); };
  const report = () => { const all = Object.values(results); return JSON.stringify({ build: `v${APP_VERSION}-gate-s-round-${SMOKE_ROUND}`, at: new Date().toISOString(), results: all, exportProblems: smokeReportProblems(all), acceptance: 'pending-owner', privacy: 'Scalars, ids and LocAI’s own smoke items only: no note bodies, calendar titles of yours, transcripts or audio.' }, null, 2); };
  const save = () => { const url = URL.createObjectURL(new Blob([report()], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = `locai-v6862-smoke-r${SMOKE_ROUND}-${Date.now()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const prepare = () => void prepareSmokeEvent().then(setPreview, e => setNotice(`Could not prepare the event: ${(e as Error).message}`));
  return <div className="tai-v6862-smoke" data-v6862-smoke data-smoke-round={SMOKE_ROUND}>
    <p className="tai-fine">Round {SMOKE_ROUND}. Owner Mac only. Run only the checks marked “re-run”. One check runs at a time; while a scripted check talks to TAI, keep your hands off and the microphone is held. Unknown, Blocked and fixture results never mean acceptance.</p>
    <div className="ttune-voice-actions">
      <button type="button" className="locai-pill on" disabled={!!busy} onClick={() => void (async () => { for (const id of AUTOMATIC) await runSmokeCheck(id, host); })()}>Run automatic checks</button>
      <button type="button" className="locai-pill" onClick={() => void navigator.clipboard.writeText(report()).then(() => setNotice('Results copied.')).catch(() => setNotice('Copy unavailable. Use Save results.'))}>Copy results</button>
      <button type="button" className="locai-pill" onClick={save}>Save results</button>
    </div>
    {notice && <p className="tai-fine" role="status">{notice}</p>}
    <ol className="tai-v6862-checks">{SMOKE_CHECKS.map(c => { const r = results[c.id]; return <li key={c.id} data-v6862-check={c.id} data-round2={c.round2}>
      <div className="tai-v6862-check-head"><strong>{c.id}. {c.title}</strong><span className="tai-fine tai-v6862-round">{c.round2 === 'rerun' ? 're-run' : 'kept from an earlier round'}</span>
        <span className="tai-chip" data-state={chipState(r?.status)}>{busy === c.id ? 'Running…' : r?.status ?? 'Not run'}</span>
        {c.id === '6'
          ? <button type="button" className="locai-pill" disabled={!!busy} onClick={prepare}>Prepare</button>
          : <button type="button" className="locai-pill" disabled={!!busy} onClick={() => run(c.id)}>Run</button>}
        {c.id === '6' && smokeState.calendarEvents.length > 0 && <button type="button" className="locai-pill" disabled={!!busy} onClick={() => setAskDelete(smokeState.calendarEvents[0].eventId)}>Delete</button>}</div>
      <p className="tai-fine">{c.how}</p>
      {c.id === '6' && preview && <div className="tai-activity-confirm" role="alertdialog" aria-label="Create the smoke event" data-v6862-event-preview>
        <dl className="tai-v6862-preview">
          <dt>Title</dt><dd>{preview.display.title}</dd><dt>Date</dt><dd>{preview.display.date}</dd><dt>Time</dt><dd>{preview.display.time}</dd>
          <dt>Time zone</dt><dd>{preview.display.timeZone}</dd><dt>Calendar</dt><dd>{preview.display.calendar}</dd></dl>
        <span>Add exactly this event to your calendar?</span>
        <button type="button" className="locai-pill on" disabled={!!busy} onClick={() => { const p = preview; setPreview(null); void createSmokeEvent(p); }}>Create</button>
        <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => setPreview(null)}>Cancel</button></div>}
      {c.id === '6' && askDelete && <span className="tai-activity-confirm" role="alertdialog" aria-label="Delete the smoke event">Delete “LocAI smoke event” (created by this panel) from your calendar?
        <button type="button" className="locai-pill tai-pill-danger" onClick={() => { const id = askDelete; setAskDelete(null); void deleteSmokeEvent(id).then(x => { const p = smokeState.results['6']; smokeRecord({ ...(p ?? { id: '6', status: 'Unknown', at: Date.now(), facts: {} }), facts: { ...p?.facts, deleteAsked: true, deleted: x.deleted, alreadyGone: x.alreadyGone ?? false, confirmedGone: x.confirmedGone ?? null, deleteReason: x.reason ?? null } }); }); }}>Delete</button>
        <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => setAskDelete(null)}>Keep</button></span>}
      <div className="ttune-voice-actions" role="group" aria-label={`Owner answer ${c.id}`}>{(['Pass', 'Fail', 'Unknown'] as SmokeStatus[]).map(s => <button type="button" key={s} className={`locai-pill${r?.facts?.ownerAnswer === s ? ' on' : ''}`} disabled={!!busy} onClick={() => owner(c.id, s)}>{s}</button>)}</div>
      {r && <details><summary>Raw diagnostics</summary><pre>{JSON.stringify(r.facts, null, 2)}</pre></details>}
    </li>; })}</ol>
    <p className="tai-fine">Copy results and paste them back with anything you noticed, in your own words. The builder stops here until you answer.</p>
  </div>;
}
