/**
 * LocAI v6.8.6.6 Gate 5d — what is left of the Qwen3-TTS service after its retirement: the speech path's fallback log.
 *
 * Qwen3-TTS (its worker, runtime setup, model catalog, saved voices, design and preview) was retired at v6.8.6.4 Owner
 * Stop B and removed in v6.8.6.6. TAI speaks with Kyutai Pocket TTS (locai-pocket-service.mjs); Apple stands in, with
 * its reason, when Pocket can't. This module keeps the bounded record of those fallbacks (reasons and ids only, never
 * text) and answers the old /tai/tts/* routes: `status` reports the retirement and the recent fallbacks; anything else is
 * 410 Gone ("qwen-retired"). The owner's Qwen model files are never touched here (house rule 5): removing them is
 * `bash locai-voice-setup.sh cleanup`, which the owner runs himself.
 */
const RING = 50;

export function createSpeechFallbackLog({ now = () => Date.now() } = {}) {
  const fallbacks = [];
  const noteFallback = (f) => { fallbacks.unshift({ at: now(), ...f }); fallbacks.length = Math.min(fallbacks.length, RING); };
  function handle(url, req, json, _readBody, guard) {
    if (!url.pathname.startsWith('/tai/tts/')) return false;
    const g = guard ? guard(req, { mutating: req.method !== 'GET' }) : { ok: true };
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (req.method === 'GET' && url.pathname === '/tai/tts/status') { json(200, { retired: true, engine: 'pocket', note: 'Qwen3-TTS is retired. TAI speaks with Kyutai Pocket TTS.', fallbacks: fallbacks.slice(0, 10), receipts: [] }); return true; }
    json(410, { error: 'Qwen3-TTS is retired. TAI speaks with Kyutai Pocket TTS.', code: 'qwen-retired' });
    return true;
  }
  return { handle, noteFallback, fallbacks: () => fallbacks.slice(0, 10), shutdown: () => {} };
}
