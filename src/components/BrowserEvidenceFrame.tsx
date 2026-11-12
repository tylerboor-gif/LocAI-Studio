// ── components/BrowserEvidenceFrame.tsx (v6.8.7.1 D4) — the proof of a LocAI Browser step ──
// The image LocAI captured from the page (never anything TAI wrote), with when it was captured and whether the stored
// file still matches the hash recorded at capture time.
import { useEffect, useState } from 'react';
import { browserEvidenceImage } from '../utils/tai/nativeClient';

export const capturedLine = (at: number) => `Captured by LocAI from the page at ${new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}`;

export function BrowserEvidenceFrame({ taskId, frameId, sha256, capturedAt, title }: { taskId: string; frameId: string; sha256: string; capturedAt: number; title: string }) {
  const [state, setState] = useState<{ url: string; matches: boolean } | 'missing' | null>(null);
  useEffect(() => {
    let url = '', live = true;
    void browserEvidenceImage(taskId, frameId).then(r => {
      if (!live) return;
      if (!r) { setState('missing'); return; }
      url = URL.createObjectURL(r.blob);
      setState({ url, matches: r.sha256 === sha256 });
    }).catch(() => { if (live) setState('missing'); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [taskId, frameId, sha256]);
  return (
    <figure className="browser-evidence" data-browser-evidence={frameId}>
      {state && state !== 'missing' ? <img src={state.url} alt={`The page ${title} as LocAI captured it`} /> : <span className="ui-note">{state === 'missing' ? 'This frame is no longer on this Mac (frames are kept 30 days).' : 'Loading the captured frame…'}</span>}
      <figcaption>{capturedLine(capturedAt)}{state && state !== 'missing' ? (state.matches ? ' · matches the hash recorded when it was captured' : ' · does NOT match the hash recorded when it was captured') : ''}</figcaption>
    </figure>
  );
}
