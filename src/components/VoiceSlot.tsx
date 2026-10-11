// ── Voice slot: optional preset-voice picker for video composers (v4.10) ────
//
// One shared component instead of building this twice — TextToVideo.tsx and
// ImageToVideo.tsx both need it, and a second copy is exactly the drift this
// build kept finding and fixing elsewhere (CollectionDef declared four times,
// dataUri→bytes conversion duplicated five times). Not used by the Reference
// Builder's own voice picker, which needs the fuller rail layout (blurbs in a
// list, "yours"/custom badges) rather than this compact chip form — but both
// ultimately call the same utils/xaiVoices.ts.
//
// Renders as a small chip. Clicking it opens an inline popover with the
// roster, a preview button per voice, and checkboxes up to 3. The caller
// decides WHETHER to render this at all — it assumes "if I exist, voices are
// relevant" rather than re-checking the model itself, so it stays reusable if
// a future model gains voices under a different id.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { listVoices, previewVoice, previewText, type XaiVoice } from '../utils/xaiVoices';
import { estimateTtsCost } from '../utils/costs';

/**
 * v4.10.1 — previews are billed TTS calls, so the same voice is synthesised
 * once per session and replayed from memory afterwards. Module-scoped rather
 * than per-component so the Reference Builder's rail picker and this chip
 * share one cache: previewing Orion in one place makes it free in the other.
 * Cleared only by a reload, which is also when a session's spend resets.
 */
const previewCache = new Map<string, Blob>();

/**
 * Plays a voice preview, synthesising it only if this session hasn't already.
 * Exported so the Reference Builder's rail picker uses the SAME cache and the
 * same spend accounting rather than a second copy of this logic.
 */
export async function playVoicePreview(
  apiKey: string, v: XaiVoice, signal: AbortSignal,
  onSpend?: (usd: number) => void, dialogue = previewText(v)
): Promise<Blob> {
  const cacheKey = JSON.stringify([v.voiceId, dialogue]);
  const cached = previewCache.get(cacheKey);
  if (cached) return cached;
  const blob = await previewVoice(apiKey, v, signal, dialogue);
  previewCache.set(cacheKey, blob);
  // Counted only on a real synthesis — a replay costs nothing and must not
  // inflate the session figure.
  onSpend?.(estimateTtsCost(dialogue));
  return blob;
}

interface Props {
  apiKey: string;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  maxVoices?: number;
  inheritedIds?: string[];
  /** v4.10.1 — previews are billed; report them like any other spend. */
  onSpend?: (usd: number) => void;
}

export function VoiceSlot({ apiKey, selectedIds, onChange, maxVoices = 3, onSpend, inheritedIds = [] }: Props) {
  const [open, setOpen] = useState(false);
  const [voices, setVoices] = useState<XaiVoice[] | null>(null);
  const [error, setError] = useState('');
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const previewAbort = useRef<AbortController | null>(null);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const previewUrl = useRef<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || voices || !apiKey) return;
    setError('');
    void listVoices(apiKey).then(setVoices, e => setError(e instanceof Error ? e.message : 'Failed to load voices.'));
  }, [open, voices, apiKey]);

  // Close on an outside click, same convention as the Gallery's filter popovers.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('click', away);
    return () => window.removeEventListener('click', away);
  }, [open]);

  const stopPreview = useCallback(() => {
    previewAbort.current?.abort();
    previewAbort.current = null;
    audioEl.current?.pause();
    if (previewUrl.current) { URL.revokeObjectURL(previewUrl.current); previewUrl.current = null; }
    setPreviewingId(null);
  }, []);

  useEffect(() => () => stopPreview(), [stopPreview]);

  async function handlePreview(v: XaiVoice, e: React.MouseEvent) {
    e.stopPropagation();
    stopPreview();
    setPreviewingId(v.voiceId);
    const ctrl = new AbortController();
    previewAbort.current = ctrl;
    try {
      const blob = await playVoicePreview(apiKey, v, ctrl.signal, onSpend);
      if (ctrl.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      previewUrl.current = url;
      if (!audioEl.current) audioEl.current = new Audio();
      audioEl.current.src = url;
      await audioEl.current.play();
    } catch { /* preview is best-effort; a failed preview is not worth surfacing as a page error */ }
    finally { if (previewAbort.current === ctrl) setPreviewingId(null); }
  }

  function toggle(id: string) {
    if (inheritedIds.includes(id)) return;
    const has = selectedIds.includes(id);
    if (!has && selectedIds.length >= maxVoices) return;
    onChange(has ? selectedIds.filter(x => x !== id) : [...selectedIds, id]);
  }

  const label = selectedIds.length ? `🔊 ${selectedIds.length} voice${selectedIds.length === 1 ? '' : 's'}` : '🔊 Voice: none';

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button type="button" onClick={() => setOpen(o => !o)}
        title="Optional. Gives your subject a speaking voice, drawn from xAI's preset roster. Leave empty for a silent video, exactly as before this option existed."
        style={{
          fontSize: 11, padding: '4px 12px', borderRadius: 999, border: '1px solid var(--border)',
          background: selectedIds.length ? 'var(--accent-bg)' : 'var(--bg3)',
          color: selectedIds.length ? 'var(--text)' : 'var(--text-dim)', cursor: 'pointer',
        }}>
        {label}
      </button>
      {open && (
        <div style={{
          position: 'absolute', bottom: '100%', left: 0, marginBottom: 6, zIndex: 60,
          width: 260, maxHeight: 280, overflowY: 'auto', padding: 6,
          borderRadius: 10, background: 'var(--bg2)', border: '1px solid var(--border-light)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
        }}>
          {!apiKey && <div style={{ fontSize: 11, color: 'var(--text-dim)', padding: 6 }}>Add your xAI API key on the Account tab to load voices.</div>}
          {apiKey && error && <div style={{ fontSize: 11, color: 'var(--red, #e5484d)', padding: 6 }}>{error}</div>}
          {apiKey && !error && voices === null && <div style={{ fontSize: 11, color: 'var(--text-dimmer)', padding: 6 }}>Loading…</div>}
          {apiKey && voices?.map(v => {
            const on = selectedIds.includes(v.voiceId);
            const inherited = inheritedIds.includes(v.voiceId);
            const disabled = inherited || (!on && selectedIds.length >= maxVoices);
            return (
              <label key={v.voiceId} title={disabled ? `${maxVoices} voices is the API maximum` : (v.blurb ?? v.name)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 7, padding: '5px 6px', borderRadius: 6,
                  cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
                  background: on ? 'var(--accent-bg)' : 'transparent',
                }}>
                <input type="checkbox" checked={on} disabled={disabled} onChange={() => toggle(v.voiceId)} />
                <span style={{ flex: 1, fontSize: 11 }}>{v.name}{on ? ` · AUDIO_${selectedIds.indexOf(v.voiceId)}${inherited ? ' · inherited' : ''}` : ''}</span>
                <button type="button" onClick={e => void handlePreview(v, e)}
                  style={{
                    fontSize: 9, padding: '2px 6px', borderRadius: 999, border: '1px solid var(--border)',
                    background: previewingId === v.voiceId ? 'var(--accent)' : 'var(--bg3)',
                    color: previewingId === v.voiceId ? 'var(--accent-contrast)' : 'var(--text-dim)', cursor: 'pointer', flexShrink: 0,
                  }}>
                  {previewingId === v.voiceId ? '■' : '▶'}
                </button>
              </label>
            );
          })}
        </div>
      )}
      {selectedIds.length > 0 && <span style={{ fontSize: 10, marginLeft: 6 }} title="Use these exact tags in your prompt to bind dialogue to a voice. Set voices are inherited; remove the Set to release them.">{selectedIds.map((id, i) => `${voices?.find(v => v.voiceId === id)?.name ?? id} · <AUDIO_${i}>${inheritedIds.includes(id) ? ' (inherited)' : ''}`).join(' · ')}</span>}
    </div>
  );
}
