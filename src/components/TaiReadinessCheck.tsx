// ── TaiReadinessCheck.tsx (v6.8.6.3 Gate S round 2, CORR-02) — the one "Check Readiness" action ──
// One click prepares TIA to respond (LocAI Senses and Voice, the selected model, TIA's Qwen voice) and reports each part
// with what to do about it. It never opens the microphone, starts a conversation, changes a consent or contacts a cloud
// lane (taiReadiness.ts). Nothing runs on render. Existing styles only (ttune-card, tn-panel, tai-chip, locai-pill).
// v6.8.8.9 s9 (C1) [Ty, 12-13, 12-18]: the button has left the composer. Its one place is Settings › System & Remote (this
// card, placed by the host on that page), and readiness is also checked by itself when a conversation starts. The host
// passes `check` (its one readiness coordinator), so this card, the side rail's report and the composer's status line show
// the same report.
import { useState } from 'react';
import type { TaiSessionMode } from '../utils/tai/sessionProtocol';
import { checkTaiReadiness, type ReadinessReport, type ReadinessItemState } from '../utils/tai/taiReadiness';

const CHIP: Record<ReadinessItemState, string> = { ready: 'ready', warming: 'checking', degraded: 'unknown', unavailable: 'failed', 'not-needed': 'unknown', unknown: 'unknown' };
const WORD: Record<ReadinessItemState, string> = { ready: 'Ready', warming: 'Warming up', degraded: 'Limited', unavailable: 'Not available', 'not-needed': 'Not needed', unknown: 'Unknown' };
const OVERALL: Record<ReadinessReport['overall'], string> = { ready: 'TIA is ready to respond. She is not listening.', partial: 'TIA can respond; some parts are still warming or limited (below). She is not listening.', 'not-ready': 'TIA is not ready: a part she needs is unavailable (below).' };
/** s9 (C1): where the one button lives, as every line that points at it says it. */
export const READINESS_HOME = 'Settings › System & Remote';
/** v6.8.8.11 s5 (Gate B): the last report in a word, on the rail's pill. */
export const READINESS_WORD: Record<ReadinessReport['overall'], string> = { ready: 'Ready', partial: 'Some parts limited', 'not-ready': 'Not ready' };

export function TaiReadinessCheck({ mode, modeLabel, voiceId, check = checkTaiReadiness }: { mode: TaiSessionMode; modeLabel: string; voiceId: string | null | undefined; check?: typeof checkTaiReadiness }) {
  const [busy, setBusy] = useState(false), [report, setReport] = useState<ReadinessReport | null>(null), [error, setError] = useState('');
  const run = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { setReport(await check({ mode, voiceId })); } catch (e) { setError(String((e as Error)?.message ?? e)); } finally { setBusy(false); }
  };
  const disabled = busy || mode === 'text' || mode === 'fixture';
  return <section className="ttune-card" data-tai-readiness={report?.overall ?? 'unchecked'} data-tai-readiness-home aria-label="Check TIA's readiness">
    <header className="ttune-card-head"><h3>Readiness</h3></header>
    <div className="tn-panel">
      <p className="tai-fine">Prepares {modeLabel}: LocAI Senses and Voice, the model and TIA’s voice. It is checked by itself when a conversation starts; press it to check now. It does not start a conversation, open the microphone, change a consent or contact a cloud service.</p>
      <button type="button" className="locai-pill on" data-tai-readiness-check disabled={disabled} aria-busy={busy} onClick={() => void run()}>{busy ? 'Checking…' : 'Check Readiness'}</button>
      {(mode === 'text' || mode === 'fixture') && <p className="tai-fine">Choose a local option first; {mode === 'text' ? 'Notes only' : 'Rehearsal'} needs nothing prepared.</p>}
      {report && <ReadinessItems report={report} />}
      {error && <p className="tn-error" role="alert">{error}</p>}
    </div>
  </section>;
}

function ReadinessItems({ report }: { report: ReadinessReport }) {
  return <>
    <p className="tai-fine" role="status" data-tai-readiness-overall={report.overall}>{OVERALL[report.overall]} ({(report.ms / 1000).toFixed(1)} s)</p>
    <ul className="tai-readiness-items" aria-label="Readiness by part">{report.items.map(i => <li key={i.id} data-tai-readiness-item={i.id} data-state={i.state}>
      <span className="tai-chip" data-state={CHIP[i.state]}>{WORD[i.state]}</span> <strong>{i.label}</strong>
      {i.reason && <span className="tai-fine"> · {i.reason}</span>}{i.action && <span className="tai-fine"> {i.action}</span>}
    </li>)}</ul>
  </>;
}

/** v6.8.6.3 Gate S round 3 (READY-01): the rail's view of the ONE Check Readiness. It shows that check's last report per
 *  part; it has no button of its own (round 2: two same-named actions did different things). v6.8.8.9 s9 (C1): the one
 *  button is in Settings › System & Remote now, and the unchecked line points there (the side rail's only change). */
export function TaiReadinessReport({ report, checking, error, modeLabel }: { report: ReadinessReport | null | undefined; checking?: boolean; error?: string; modeLabel: string }) {
  return <section className="tn-rail" data-tai-readiness={checking ? 'checking' : report?.overall ?? 'unchecked'} aria-label="TIA's readiness">
    <header className="tn-head"><h3>Readiness</h3></header>
    <div className="tn-panel">
      {checking ? <p className="tai-fine" role="status">Checking {modeLabel}…</p>
        : error ? <p className="tn-error" role="alert">Check Readiness failed: {error}</p>
        : report ? <ReadinessItems report={report} />
        : <p className="tai-fine" data-tai-readiness-points>Not checked yet. It is checked when a conversation starts, or with <strong>Check Readiness</strong> in {READINESS_HOME}: it prepares {modeLabel} without starting a conversation, opening the microphone, changing a consent or contacting a cloud service.</p>}
    </div>
  </section>;
}
