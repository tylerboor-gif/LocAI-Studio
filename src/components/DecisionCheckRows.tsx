// ── DecisionCheckRows.tsx (v6.8.8.12 session 2A, B2) — what a Decision check answered, wherever one is shown ──
// Rows to look at come first; the ones that look right fold into one line that opens on demand. Each says how sure the model is,
// and the line above says who judged and what it cost. It is advice: no button here or near it waits for the answer.
import { Badge, DetailPill } from './ui';
import { checkCost, checkSummary, rowSureness, type CheckRow, type DecisionCheckResult } from '../utils/decisionCheck';

const Row = ({ r }: { r: CheckRow }) => (
  <li className={`dchk-row is-${r.state}`} data-check-row={r.id} data-check-state={r.state}>
    <span className="dchk-mark" aria-hidden>{r.state === 'pass' ? '✓' : r.state === 'warn' ? '!' : '?'}</span>
    <span className="dchk-text"><strong>{r.label}</strong> <span>{r.words}</span></span>
    {r.probability !== undefined && <span className="dchk-sure">{rowSureness(r)}</span>}
  </li>
);
export function DecisionCheckRows({ result }: { result: DecisionCheckResult }) {
  const look = result.rows.filter(r => r.state !== 'pass'), fine = result.rows.filter(r => r.state === 'pass');
  return (
    <div className="dchk" data-decision-check={result.error ? 'error' : look.length ? 'look' : 'fine'}>
      <p className="dchk-head"><Badge tone={result.error || look.length ? 'warn' : 'good'} role="status">{checkSummary(result)}</Badge>{result.label && <span className="ui-note">{result.label} · {checkCost(result.usd)}</span>}</p>
      {look.length > 0 && <ul className="dchk-rows" aria-label="To look at">{look.map(r => <Row key={r.id} r={r} />)}</ul>}
      {fine.length > 0 && (look.length > 0
        ? <DetailPill title={`${fine.length} look right`} data-check-fine><ul className="dchk-rows">{fine.map(r => <Row key={r.id} r={r} />)}</ul></DetailPill>
        : <ul className="dchk-rows" aria-label="Looks right">{fine.map(r => <Row key={r.id} r={r} />)}</ul>)}
    </div>
  );
}
