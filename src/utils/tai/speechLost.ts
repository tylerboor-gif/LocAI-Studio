// ── speechLost.ts (v6.8.8.14 session 3, Gate 0.2) — "Speech events lost" goes away by itself ──
//
// Cause: when the launcher starts again or the Mac wakes, the stream of what LocAI Voice says breaks, and the conversation ends with that as its error. The error stood on
// Mini TIA until the next conversation began, long after everything worked again. While it stands, the launcher is asked whether LocAI Voice can be reached; the first yes takes
// the line away. Nothing is started, and no other error is ever cleared here.
import type { TaiSessionController } from './sessionController';
import { SPEECH_EVENTS_LOST } from './sessionProtocol';

export const SPEECH_LOOK_MS = 4000;
const HEADERS = { 'X-LocAI-Client': 'locai-app' };
async function reachable(f: typeof fetch): Promise<boolean> {
  try { const r = await f('/launcher/tai/speech/status', { headers: HEADERS, cache: 'no-store' }); return r.ok && (await r.json() as { built?: boolean }).built === true; } catch { return false; }
}
export function watchSpeechLost(c: Pick<TaiSessionController, 'getSnapshot' | 'subscribe' | 'clearError'>, o: { fetchImpl?: typeof fetch; everyMs?: number } = {}): () => void {
  const f: typeof fetch = o.fetchImpl ?? ((...a) => fetch(...a)); let timer: ReturnType<typeof setTimeout> | null = null, asking = false, on = true;
  const lost = () => { const s = c.getSnapshot(); return s.error?.code === SPEECH_EVENTS_LOST && s.state === 'stopped' ? s.error.at : null; };
  const soon = () => { if (on && !timer && !asking && lost() !== null) { timer = setTimeout(() => void look(), o.everyMs ?? SPEECH_LOOK_MS); (timer as { unref?: () => void }).unref?.(); } };
  async function look() { timer = null; const at = lost(); if (at === null) return; asking = true; const ok = await reachable(f); asking = false; if (on && ok && lost() === at) c.clearError(at); soon(); }
  const off = c.subscribe(soon); soon();
  return () => { on = false; off(); if (timer) clearTimeout(timer); };
}
