// ── xAI voices: roster, blurbs, preview (v4.10) ──────────────────────────────
//
// Backs the voice picker in the Reference Builder and the optional voice slot
// on Reference → Video / Text → Video / Image → Video. Two calls out to xAI
// (GET /v1/tts/voices, GET /v1/custom-voices) and one (POST /v1/tts) for
// preview playback.
//
// The roster is ALWAYS fetched, never hardcoded. A fallback list would be
// indistinguishable from the real one to the user — the same failure mode that
// broke the Gallery wall in v4.9.1, where a default silently stood in for a real
// measurement. If the fetch fails, this throws; the caller shows the error and
// a Retry, not a stale guess.
//
// Verified against the account, 18 Aug 2026 (see LocAI_HISTORY.md §4):
//   GET /v1/tts/voices        -> {voices:[{voice_id,name,language,gender}]}
//   GET /v1/custom-voices     -> {voices:[],total_count:0,cap:30}  (empty, valid)

import { estimateTtsCost } from './costs';
import { inferenceFetch, settleInferenceResponse } from './inferenceBroker';
import { newActionId } from './requestTrace';

export interface XaiVoice {
  voiceId: string;
  name: string;
  /** From VOICE_BLURBS, merged in by voiceId. Undefined for an id we don't
   *  have local copy for — a new voice must still appear, just without one. */
  blurb?: string;
  language?: string;
  gender?: string;
  custom?: boolean;
}

interface VoiceListResponse {
  voices?: Array<{ voice_id: string; name: string; language?: string; gender?: string }>;
}

/**
 * One-line descriptions, keyed by voice_id, seeded from the 28 built-in voices
 * confirmed present on the account (P0.3 probe, 18 Aug 2026). Merged onto the
 * fetched roster at render time — never used as a roster on its own.
 */
export const VOICE_BLURBS: Record<string, string> = {
  altair: 'Elegant, refined and effortlessly premium',
  ara: 'Warm and friendly',
  atlas: 'Confident, commanding and reassuring',
  aurora: 'Serene, steady and radiant',
  carina: 'Soft, empathetic and soothing',
  castor: 'Charismatic, down-to-earth and easygoing',
  celeste: 'Compassionate, confident and reassuring',
  cosmo: 'Bright, curious and easy to follow',
  eve: 'Energetic and upbeat',
  helios: 'Upbeat, energetic and endlessly versatile',
  helix: 'Bold, dynamic and adrenaline-fuelled',
  iris: 'Friendly, upbeat and naturally charming',
  kepler: 'Inventive, forward-thinking and charismatic',
  leo: 'Authoritative and strong',
  liora: 'Calm, grounded and luminous',
  lumen: 'Warm, articulate and engaging',
  luna: 'Gentle, patient and deeply nurturing',
  lux: 'Grounded, calm and quietly wise',
  naksh: 'Warm, thoughtful and wise',
  orion: 'Rich, cinematic and resonant',
  perseus: 'Strong, confident and trustworthy',
  rex: 'Confident and clear',
  rigel: 'Precise, professional and calmly confident',
  sal: 'Smooth and balanced',
  sirius: 'Quick-witted, clever and playful',
  ursa: 'Friendly, warm and steadfast',
  zagan: 'Powerful, dramatic and unmistakable',
  zenith: 'Sharp, focused and driven',
};

function authHeaders(apiKey: string): HeadersInit {
  return { Authorization: `Bearer ${apiKey}` };
}

async function readError(res: Response, fallback: string): Promise<string> {
  const t = await res.text();
  try {
    const p = JSON.parse(t) as { error?: { message?: string }; message?: string };
    return p.error?.message ?? p.message ?? `${fallback} (${res.status})`;
  } catch {
    return t.trim() ? `${fallback} (${res.status}): ${t.slice(0, 200)}` : `${fallback} (${res.status})`;
  }
}

function toVoice(v: { voice_id: string; name: string; language?: string; gender?: string }, custom: boolean): XaiVoice {
  return {
    voiceId: v.voice_id,
    name: v.name,
    blurb: VOICE_BLURBS[v.voice_id.toLowerCase()],
    language: v.language,
    gender: v.gender,
    custom,
  };
}

/**
 * Fetches the full voice roster: built-in voices plus any custom (cloned)
 * voices on the account, merged and de-duplicated by id (custom wins on a
 * collision). Sorted: built-ins with a blurb (alphabetical) first, then
 * built-ins without one, then custom voices last under their own heading in
 * the UI.
 *
 * Throws if the built-in list cannot be fetched — no key, network failure, or
 * a non-2xx response — with xAI's own message where available. A missing
 * custom-voices list is NOT fatal: it is swallowed with a console.warn, since
 * losing the whole picker over an optional, often-empty endpoint would be a
 * worse failure than just not offering custom voices this session.
 */
export async function listVoices(apiKey: string): Promise<XaiVoice[]> {
  if (!apiKey) {
    throw new Error('Add your xAI API key on the Account tab to load voices.');
  }

  const res = await fetch('/v1/tts/voices', { headers: authHeaders(apiKey) });
  if (!res.ok) throw new Error(await readError(res, 'Failed to load voices'));
  const data = JSON.parse(await res.text()) as VoiceListResponse;
  const builtIns = (data.voices ?? []).map(v => toVoice(v, false));

  let customs: XaiVoice[] = [];
  try {
    const cRes = await fetch('/v1/custom-voices', { headers: authHeaders(apiKey) });
    if (cRes.ok) {
      const cData = JSON.parse(await cRes.text()) as VoiceListResponse;
      customs = (cData.voices ?? []).map(v => toVoice(v, true));
    }
  } catch {
    // Custom voices are a bonus, not a requirement — the built-in roster still
    // loaded successfully, so the picker still works.
    console.warn('[xaiVoices] custom voice list unavailable this session');
  }

  const customIds = new Set(customs.map(v => v.voiceId.toLowerCase()));
  const merged = [...builtIns.filter(v => !customIds.has(v.voiceId.toLowerCase())), ...customs];

  const blurbed = merged.filter(v => !v.custom && v.blurb).sort((a, b) => a.name.localeCompare(b.name));
  const unblurbed = merged.filter(v => !v.custom && !v.blurb).sort((a, b) => a.name.localeCompare(b.name));
  const custom = merged.filter(v => v.custom).sort((a, b) => a.name.localeCompare(b.name));
  return [...blurbed, ...unblurbed, ...custom];
}

/**
 * The preview line, per Ty's copy: uses the DISPLAY name, not the raw id — "Hi,
 * I'm orion" reads wrong spoken aloud. The tongue-twister gives consonant
 * articulation to judge a voice by, deliberately harder than a normal sentence.
 */
export function previewText(v: XaiVoice): string {
  return `Hi! I'm ${v.name}. This is the voice your subject will speak in: Betty bought a bit of better butter.`;
}

/**
 * Synthesizes the preview line and returns the audio as a Blob — never an
 * object URL, so revocation ownership stays unambiguous with the caller (the
 * Builder reuses one <audio> element and revokes the previous URL itself; see
 * ReferenceBuilder.tsx handlePreview).
 */
export async function previewVoice(apiKey: string, v: XaiVoice, signal?: AbortSignal, text = previewText(v)): Promise<Blob> {
  const estimatedUsd = estimateTtsCost(text);
  const res = await inferenceFetch({
    actionId: newActionId('xai-voice-preview'), surface: 'xAI Voice Preview', provider: 'xai', model: 'xai-tts',
    endpoint: '/v1/tts', kind: 'audio', estimatedCostUsd: estimatedUsd,
    context: [{ source: 'TTS text', chars: text.length }], note: v.name,
  }, '/v1/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(apiKey) },
    body: JSON.stringify({
      text,
      voice_id: v.voiceId,
      language: 'en',
      output_format: { codec: 'mp3', sample_rate: 24000, bit_rate: 128000 },
    }),
    signal,
  });
  if (!res.ok) {
    if (res.status === 404) throw new Error('That voice is no longer available — reload the list.');
    if (res.status === 429) throw new Error('Too many previews — wait a moment.');
    throw new Error(await readError(res, 'Failed to preview voice'));
  }
  settleInferenceResponse(res, {
    usd: estimatedUsd, confidence: 'derived', source: 'xAI TTS characters × $15/M chars', pricingAsOf: '2026-09-08', estimatedUsd,
    serviceUnits: { characters: text.length },
  });
  return res.blob();
}
