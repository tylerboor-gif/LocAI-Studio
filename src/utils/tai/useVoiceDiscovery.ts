import { useCallback, useEffect, useRef, useState } from 'react';
import type { TaiSessionMode } from './sessionProtocol';
import type { TaiVoice, TaiVoiceAdapter } from './voiceAdapter';

import type { TaiVoiceDiscovery as VoiceDiscovery } from './sessionProtocol';

/** Discovery owns only its temporary adapter; never the active speech session. */
export function useTaiVoices(adapterFor: (mode: TaiSessionMode) => TaiVoiceAdapter | null | undefined) {
  const [voices, setVoices] = useState<Partial<Record<TaiSessionMode, TaiVoice[]>>>({});
  const [discovery, setDiscovery] = useState<Partial<Record<TaiSessionMode, VoiceDiscovery>>>({});
  const pending = useRef(new Map<TaiSessionMode, TaiVoiceAdapter>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; for (const a of pending.current.values()) a.dispose(); pending.current.clear(); };
  }, []);
  const load = useCallback((mode: TaiSessionMode, refresh = false) => {
    if (pending.current.has(mode) || (!refresh && voices[mode] !== undefined)) return;
    const a = adapterFor(mode);
    if (!a) { setDiscovery(x => ({ ...x, [mode]: { state: 'error', reason: 'Voice transport is unavailable.' } })); return; }
    pending.current.set(mode, a);
    setDiscovery(x => ({ ...x, [mode]: { state: 'loading' } }));
    void a.voices().then(roster => {
      if (!alive.current || pending.current.get(mode) !== a) return;
      setVoices(x => ({ ...x, [mode]: roster }));
      setDiscovery(x => ({ ...x, [mode]: { state: 'ready' } }));
    }).catch(error => {
      if (alive.current && pending.current.get(mode) === a) setDiscovery(x => ({ ...x, [mode]: { state: 'error', reason: String(error instanceof Error ? error.message : error) } }));
    }).finally(() => { if (pending.current.get(mode) === a) { pending.current.delete(mode); a.dispose(); } });
  }, [adapterFor, voices]);
  return { voices, discovery, load };
}
