// ── AppleGovernorReadinessCard.tsx (v6.8.5 Gate C) — Decision Lab readiness for the Apple Governor candidate ──
// Loop C found Qwen's readiness card and Qwen's limits shown while Apple was the candidate, which misled the owner into
// deferring the audition. Apple's own: availability through LocAI Senses, the macOS build that is the model's
// identity, and Apple's limits. macOS runs the model; there is nothing to start or stop. Reads when shown and on Refresh.
import { useCallback, useEffect, useState } from 'react';
import { nativeInvoke } from '../utils/tai/nativeClient';

const STATE_WORDS: Record<string, string> = { available: 'Available', 'not-enabled': 'Apple Intelligence is off in System Settings', 'not-eligible': 'This Mac cannot run Apple Intelligence', 'model-not-ready': 'Apple’s model is still downloading or preparing' };

export function AppleGovernorReadinessCard() {
  const [status, setStatus] = useState<{ state: string; detail: string; osBuild?: string } | null>(null), [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try { setStatus((await nativeInvoke<{ state: string; detail: string; osBuild?: string }>('senses', 'appleModel', 'availability', {}, { deadlineMs: 15000, trace: false })).result); setError(''); }
    catch (e) { setError(`LocAI Senses did not answer: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  return <section className="dl-surface dl-local-readiness" aria-label="Apple Intelligence local Governor readiness" data-apple-readiness={status?.state ?? 'unknown'}>
    <h2>Apple Intelligence local Governor · advisory only</h2>
    <p>Apple’s on-device model through LocAI Senses. No provider request, no automatic dispatch, no confidence values: each answer is one of the question’s choices or “unknown”.</p>
    <p role="status">{status ? `${STATE_WORDS[status.state] ?? status.state}${status.osBuild ? ` · macOS ${status.osBuild}` : ''}` : error ? 'Not read' : 'Checking…'}</p>
    {status?.detail && status.state !== 'available' && <p className="hub-fine">{status.detail}</p>}
    {error && <p role="alert">{error}</p>}
    <div className="locai-pill-group"><button className="locai-pill" onClick={() => void refresh()}>Refresh</button></div>
    <p className="hub-fine">macOS runs this model; there is nothing to start or stop. 30 s per question. Questions over Apple’s on-device context budget are marked unsupported in the preview, with the measurement. A run made on another macOS build needs regrading.</p>
  </section>;
}
