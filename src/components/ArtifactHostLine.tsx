// ── ArtifactHostLine.tsx (v6.8.7.5 Gate 3) — what the host did with the page's requests ──
//
// One "Host" line under the artifact: the last runtime receipts of this preview session in plain words (what the page
// asked for, the target, the outcome code). It is the probe-first step for chess: the host's refusal is on screen and
// in a numbers-and-codes row (suite `hub-host`) that `npm run probe -- --stage hub-1` reads.

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { runtimeReceipts, runtimeSession, subscribeRuntimeHost, runtimeHostVersion } from '../utils/artifactRuntimeHost';
import { hostLines } from '../utils/hubShell';
import { hostRow, playRow, probeRowWriter, HUB_HOST_SUITE, HUB_PLAY_SUITE, type HostRow, type PlayRow } from '../utils/hubProbeRows';

/** How often the line re-reads the receipts: the host records a receipt without notifying the screen. */
export const HOST_LINE_EVERY_MS = 1_000;

export function ArtifactHostLine({ sessionId }: { sessionId: string | null }) {
  const version = useSyncExternalStore(subscribeRuntimeHost, runtimeHostVersion, runtimeHostVersion);
  const write = useMemo(() => probeRowWriter<HostRow>(HUB_HOST_SUITE), []);
  /* v6.8.7.5 Gate 5 — the hub-chess probe's play row: what the page asked the host for while you used it, as counts. */
  const writePlay = useMemo(() => probeRowWriter<PlayRow>(HUB_PLAY_SUITE), []);
  const s = sessionId ? runtimeSession(sessionId) : undefined;
  /* The newest receipt's id: the host keeps only the last 200 per revision, so a count alone can stand still. */
  const newest = () => (s ? runtimeReceipts(s.artifactId, s.revision).filter(r => r.sessionId === s.id).at(-1)?.requestId ?? '' : '');
  const [seen, setSeen] = useState('');
  useEffect(() => {
    if (!s) return;
    const t = setInterval(() => setSeen(newest()), HOST_LINE_EVERY_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const receipts = useMemo(() => (s ? runtimeReceipts(s.artifactId, s.revision).filter(r => r.sessionId === s.id) : []), [s?.id, version, seen]);
  useEffect(() => { if (s && receipts.length) { write(hostRow(receipts)); writePlay(playRow(receipts)); } }, [s, receipts, write, writePlay]);
  if (!s) return null;
  const lines = hostLines(receipts);
  return (
    <div className="artifact-host-line" role="status" aria-label="Host" data-artifact-host-line={lines.length}>
      <span className="artifact-host-h">Host</span>
      {lines.length
        ? <ul>{lines.map((l, i) => <li key={i} data-host-capability={l.capability} data-host-state={l.state} data-host-code={l.code ?? ''} className={l.code ? 'is-refused' : ''}>{l.words}{l.code ? <code>{l.code}</code> : null}</li>)}</ul>
        : <span className="hub-fine">The page has asked the host for nothing yet.</span>}
    </div>
  );
}
