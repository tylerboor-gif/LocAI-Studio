/**
 * Guest side of the Grok preview postMessage bridge.
 * LocAI is a single-page studio without URL routes, so navigate messages
 * are acknowledged and ignored rather than pushed through a router.
 */
import { useEffect } from 'react';

const CHANNEL = 'grok-preview-bridge';

export function PreviewHostBridge() {
  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      const data = ev.data as { channel?: string; type?: string } | null;
      if (!data || data.channel !== CHANNEL) return;
      if (data.type === 'hello') {
        try {
          (ev.source as Window | null)?.postMessage(
            { channel: CHANNEL, version: 1, type: 'hello-ok', routes: ['/'] },
            ev.origin as string,
          );
        } catch { /* noop */ }
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  return null;
}
