// ── scripts/tai-voice-preview.mjs (v6.8.8.11 session 2, Gate B; Ty 12-22, locked) — hear a cloud voice, paid for once ──
//
//   GET    /tai/voices/previews                → the clips on this Mac (never their audio), and spend the page has not recorded
//   POST   /tai/voices/preview                 {provider, voiceId, text, tier?, apiKey?, zeroEgress?} → the clip's audio
//   POST   /tai/voices/previews/spend-recorded {ids} → those spend rows are in his ledger; they are dropped here
//   DELETE /tai/voices/previews                → every clip removed
//
// The disk is looked at first, always: a clip already here plays with no network and no cost, under Zero-egress too. Only a
// miss asks the provider, once however often he presses (a second ask for the same clip joins the first), with the key the page
// sends for this one request (xAI: the launcher's own .env key first, as its other routes do). A key is never logged, kept
// or answered. `.locai/tai/voices/previews/`: `<sha256>.mp3|.wav` files beside `index.json`; at most MAX_CLIPS and MAX_BYTES,
// the longest unused going first. What a clip cost is kept as a row until the page says it is in his ledger, so a page that
// closed meanwhile, or a clip that was cleared, never hides money spent (house rule 1).
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { wavFacts } from './tai-store/voices.mjs';
import { PREVIEW_MODEL, PREVIEW_PROVIDERS, PREVIEW_TEXT_MAX, previewIdentity, previewText, previewUsd, previewVoice } from './tai-voice-preview-rules.mjs';

export const MAX_CLIPS = 200, MAX_BYTES = 50 * 1024 * 1024;
/** The longest a provider may take, and the largest answer read from one. */
export const PROVIDER_TIMEOUT_MS = 45_000, MAX_AUDIO_BYTES = 12 * 1024 * 1024;
const MAX_SPEND_ROWS = 1000, CLIP_FILE = /^[0-9a-f]{64}\.(?:mp3|wav)(?:\.tmp)?$/;
export const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
export const GEMINI_TTS_URL = `https://generativelanguage.googleapis.com/v1beta/models/${PREVIEW_MODEL.gemini}:generateContent`;
export const previewDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'voices', 'previews');
const NAME = { gemini: 'Google', xai: 'xAI' };
/** A provider may quote the key it was sent; it is taken out of the words before they are shown. */
const withoutKeys = (text, headers) => Object.values(headers).map(v => String(v).replace(/^Bearer /, '')).filter(k => k.length >= 6).reduce((t, k) => t.split(k).join('(your key)'), text);
class Refused extends Error {
  /** `charged`: the provider may have been paid for an answer that is no clip: its own token counts, when it gave them. */
  constructor(status, code, message, charged = null) { super(message); this.status = status; this.code = code; this.charged = charged; }
}
/** A request that never left this Mac. Anything else that breaks off may have been made, and paid for. */
const NEVER_SENT = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

/** Raw 16-bit little-endian PCM as a WAV file (the standard 44-byte header). Pure. */
export function wavOf(pcm, sampleRate = 24000, channels = 1) {
  const h = Buffer.alloc(44), blockAlign = channels * 2;
  h.write('RIFF', 0, 'ascii'); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8, 'ascii'); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(sampleRate, 24); h.writeUInt32LE(sampleRate * blockAlign, 28); h.writeUInt16LE(blockAlign, 32); h.writeUInt16LE(16, 34); h.write('data', 36, 'ascii'); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
const isMp3 = (b) => b.length > 3 && (b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));

/** What Zero-egress says in his saved cloud settings (the page's record, as src/utils/tai/cloudPrefs.ts reads it): why nothing may
 *  leave this Mac, or null. A record that is there and cannot be read blocks, as it does on the page. Pure. */
export function zeroEgressWhy(raw) {
  if (raw == null) return null;
  let v; try { v = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { v = null; }
  if (!v || typeof v !== 'object' || Array.isArray(v) || ('zeroEgress' in v && typeof v.zeroEgress !== 'boolean')) return 'Your cloud settings could not be read, so nothing leaves this Mac.';
  return v.zeroEgress === true ? 'Zero-egress is on, so nothing leaves this Mac.' : null;
}

export function createVoicePreviews({ dir, now = () => Date.now(), fetchImpl = (...a) => fetch(...a), envValue = () => undefined, guardRequest, readBoundedJson, zeroEgress = () => null, log = () => {}, limits = {} }) {
  const maxClips = limits.clips ?? MAX_CLIPS, maxBytes = limits.bytes ?? MAX_BYTES, timeoutMs = limits.timeoutMs ?? PROVIDER_TIMEOUT_MS;
  let root = null, index = null;
  const flying = new Map();   // clip key → the one request being made for it
  const at = () => { if (!root) { root = typeof dir === 'function' ? dir() : dir; mkdirSync(root, { recursive: true, mode: 0o700 }); try { chmodSync(root, 0o700); } catch { /* best effort */ } } return root; };
  const put = (name, data) => { const p = join(at(), name); writeFileSync(`${p}.tmp`, data, { mode: 0o600 }); renameSync(`${p}.tmp`, p); };
  const fileOf = (c) => `${c.key}.${c.mime === 'audio/mpeg' ? 'mp3' : 'wav'}`;
  const good = (c) => c && typeof c === 'object' && /^[0-9a-f]{64}$/.test(c.key) && PREVIEW_PROVIDERS.includes(c.provider) && typeof c.voiceId === 'string' && typeof c.text === 'string' && ['audio/mpeg', 'audio/wav'].includes(c.mime) && Number.isInteger(c.bytes);
  /** The index, read once; an entry whose file is gone or is not the size it was is dropped. */
  function open() {
    if (index) return index;
    let raw = null; try { raw = JSON.parse(readFileSync(join(at(), 'index.json'), 'utf8')); } catch { /* none yet, or unreadable: start again */ }
    const clips = new Map();
    for (const c of Array.isArray(raw?.clips) ? raw.clips : []) if (good(c)) { try { if (statSync(join(at(), fileOf(c))).size === c.bytes) clips.set(c.key, c); } catch { /* its file is gone */ } }
    index = { clips, spend: (Array.isArray(raw?.spend) ? raw.spend : []).filter(s => typeof s?.id === 'string' && Number.isFinite(s.usd)) };
    return index;
  }
  const save = () => put('index.json', JSON.stringify({ schema: 'locai-voice-previews/1', clips: [...index.clips.values()], spend: index.spend }));
  const drop = (c) => { index.clips.delete(c.key); rmSync(join(at(), fileOf(c)), { force: true }); };
  const total = () => [...index.clips.values()].reduce((n, c) => n + c.bytes, 0);
  function trim(keep) {
    const old = [...index.clips.values()].filter(c => c.key !== keep).sort((a, b) => a.lastUsedAt - b.lastUsedAt);
    while (old.length && (index.clips.size > maxClips || total() > maxBytes)) drop(old.shift());
  }
  /** The clip from this Mac, or null. */
  function cached(key) {
    const c = open().clips.get(key); if (!c) return null;
    let audio; try { audio = readFileSync(join(at(), fileOf(c))); } catch { audio = null; }
    if (!audio || audio.length !== c.bytes) { drop(c); try { save(); } catch { /* kept in memory */ } return null; }
    c.lastUsedAt = now(); try { save(); } catch { /* its place in line only */ }
    return { clip: c, audio };
  }

  /** Asks the provider and reads its whole answer with `read`, both inside the one time limit. */
  async function ask(provider, url, headers, body, read) {
    let r, answer;
    try { r = await fetchImpl(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(timeoutMs) }); if (r.ok) answer = await read(r); }
    catch (e) { throw e?.name === 'TimeoutError' ? new Refused(504, 'TIMEOUT', `${NAME[provider]} did not answer in ${Math.round(timeoutMs / 1000)} seconds. It may still have charged for the clip.`, {}) : r?.ok ? new Refused(502, 'UNREACHABLE', `${NAME[provider]}'s answer was cut off. It may still have charged for the clip.`, {})
      : NEVER_SENT.has(e?.cause?.code) ? new Refused(502, 'UNREACHABLE', `LocAI could not reach ${NAME[provider]}. Nothing was charged.`)
      : new Refused(502, 'UNREACHABLE', `The connection to ${NAME[provider]} broke off. It may still have charged for the clip.`, {}); }
    if (r.ok) return answer;
    const j = await r.json().catch(() => null), said = String(j?.error?.message ?? (typeof j?.error === 'string' ? j.error : '')).replace(/\s+/g, ' ');
    throw new Refused(r.status === 401 || r.status === 403 || r.status === 429 ? r.status : 502, 'REFUSED', `${NAME[provider]} refused the preview (HTTP ${r.status})${said ? `: ${withoutKeys(said, headers).slice(0, 160)}` : ''}.`);
  }
  const noAudio = (provider, usage = null) => new Refused(502, 'NO_AUDIO', `${NAME[provider]} answered without audio LocAI can play. It may still have charged for it.`, { usage });
  /** One clip from its provider: `{ audio, mime, usage, seconds }`. */
  async function make({ provider, voiceId, text, key }) {
    if (provider === 'xai') {
      const audio = await ask('xai', XAI_TTS_URL, { Authorization: `Bearer ${key}` }, { text, voice_id: voiceId, language: 'en' }, async r => Buffer.from(await r.arrayBuffer()));
      if (!isMp3(audio) || audio.length > MAX_AUDIO_BYTES) throw noAudio('xai');
      return { audio, mime: 'audio/mpeg', usage: null, seconds: null };
    }
    const j = await ask('gemini', GEMINI_TTS_URL, { 'x-goog-api-key': key }, { contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceId } } } } }, async r => { const t = await r.text(); try { return JSON.parse(t); } catch { return null; } });
    const part = j?.candidates?.[0]?.content?.parts?.find(p => typeof p?.inlineData?.data === 'string')?.inlineData;
    let audio = part ? Buffer.from(part.data, 'base64') : null; const mime = String(part?.mimeType ?? '').toLowerCase();
    // Google sends a whole WAV for a request like this one; raw 16-bit PCM ("audio/L16;rate=24000") is given its header here.
    if (audio?.length && /^audio\/(?:l16|pcm)\b/.test(mime)) audio = wavOf(audio.subarray(0, audio.length - (audio.length % 2)), Number(/rate=(\d+)/.exec(mime)?.[1]) || 24000);
    const facts = audio?.length && audio.length <= MAX_AUDIO_BYTES ? wavFacts(audio) : { error: 'none' };
    if (facts.error || !(facts.durationSec > 0)) throw noAudio('gemini', j?.usageMetadata ?? null);
    return { audio, mime: 'audio/wav', usage: j?.usageMetadata ?? null, seconds: facts.durationSec };
  }

  async function preview(body) {
    const provider = PREVIEW_PROVIDERS.includes(body?.provider) ? body.provider : null;
    if (!provider) throw new Refused(422, 'INVALID', 'provider must be "xai" or "gemini".');
    const text = previewText(body.text), voiceId = previewVoice(provider, body.voiceId), tier = provider === 'gemini' && body.tier === 'free' ? 'free' : 'paid';
    if (!text) throw new Refused(422, 'INVALID', `Write a sample of 1 to ${PREVIEW_TEXT_MAX} characters.`);
    if (!voiceId) throw new Refused(422, 'INVALID', `${NAME[provider]} has no such voice.`);
    const key = createHash('sha256').update(previewIdentity(provider, voiceId, text)).digest('hex'), hit = cached(key);
    if (hit) return { ok: true, cached: true, estimatedUsd: 0, key, model: hit.clip.model, mime: hit.clip.mime, audioBase64: hit.audio.toString('base64') };
    if (body.cachedOnly === true) throw new Refused(409, 'NOT_SAVED', 'That clip is no longer saved on this Mac. Nothing was sent.');   // the page promised $0
    const why = body.zeroEgress === true ? 'Zero-egress is on, so nothing leaves this Mac.' : zeroEgress();
    if (why) throw new Refused(403, 'ZERO_EGRESS', `${why} Clips already saved here still play.`);
    const running = flying.get(key);
    if (running) return { ...(await running), estimatedUsd: 0, joined: true, spend: undefined };   // the same clip, asked for twice: made and paid for once
    const sent = typeof body.apiKey === 'string' ? body.apiKey.trim() : '', apiKey = provider === 'xai' ? envValue('XAI_API_KEY') || sent : sent;
    if (!apiKey) throw new Refused(412, 'NO_API_KEY', provider === 'xai' ? 'No xAI key. Connect xAI in LocAI or set XAI_API_KEY in .env. Nothing was sent.' : 'No Gemini key. Connect Gemini in LocAI. Nothing was sent.');
    if (apiKey.length > 4096 || /[\r\n]/.test(apiKey)) throw new Refused(422, 'INVALID', 'That key is not usable.');
    /** What a clip cost, kept until the page has it in the ledger. `unsure`: he may have been charged, and got no clip. */
    const spent = (t, usd, unsure) => { open(); const row = usd > 0 ? { id: `tai-voice-preview-${key.slice(0, 16)}-${t}`, at: t, provider, voiceId, model: PREVIEW_MODEL[provider], usd, chars: text.length, ...(unsure ? { unsure } : {}) } : null; if (row) index.spend = [...index.spend, row].slice(-MAX_SPEND_ROWS); return row; };
    const work = (async () => {
      const out = await make({ provider, voiceId, text, key: apiKey }).catch(e => {
        if (e instanceof Refused && e.charged) { const t = now(), counted = !!e.charged.usage; if (spent(t, previewUsd({ provider, tier, text, at: t, usage: e.charged.usage ?? null }), counted ? 'no-clip' : 'unknown')) { try { save(); } catch { /* the row stays in memory */ } } }
        throw e;
      });
      const t = now(), usd = previewUsd({ provider, tier, text, at: t, usage: out.usage, seconds: out.seconds });
      const clip = { key, provider, voiceId, text, mime: out.mime, bytes: out.audio.length, createdAt: t, lastUsedAt: t, estimatedUsd: usd, model: PREVIEW_MODEL[provider] };
      const row = spent(t, usd, null);
      let saved = true;
      // It is paid for: he hears it even when it could not be kept.
      try { put(fileOf(clip), out.audio); index.clips.set(key, clip); trim(key); save(); } catch (e) { saved = false; index.clips.delete(key); log(`[tai-voice-preview] a clip could not be kept (${e?.code ?? 'error'})`); try { save(); } catch { /* the row stays in memory */ } }
      return { ok: true, cached: false, saved, estimatedUsd: usd, key, model: clip.model, mime: clip.mime, audioBase64: out.audio.toString('base64'), ...(row ? { spend: row } : {}) };
    })();
    flying.set(key, work);
    try { return await work; } finally { flying.delete(key); }
  }
  const list = () => { const i = open(), clips = [...i.clips.values()]; return { ok: true, clips: clips.map(({ key, provider, voiceId, text, bytes, createdAt, estimatedUsd, model }) => ({ key, provider, voiceId, text, bytes, createdAt, estimatedUsd, model })), total: clips.length, bytes: total(), spend: i.spend }; };
  /** Every clip, and any clip file no index names; nothing else in the folder, nothing outside it. */
  function clear() {
    const removed = open().clips.size;
    for (const c of [...index.clips.values()]) drop(c);
    if (existsSync(at())) for (const f of readdirSync(at())) if (CLIP_FILE.test(f)) rmSync(join(at(), f), { force: true });
    save(); return { ok: true, removed };
  }

  async function handle(url, req, json) {
    // DELETE is one of this route's own methods, which guardRequest's `mutating` refuses: the host, origin and LocAI's header are checked all the same.
    const g = guardRequest(req); if (!g.ok) { json(g.code, { error: g.error }); return true; }
    try {
      if (url.pathname === '/tai/voices/previews') {
        if (req.method === 'GET') json(200, list()); else if (req.method === 'DELETE') json(200, clear()); else json(405, { error: 'GET or DELETE.' });
        return true;
      }
      if (url.pathname !== '/tai/voices/preview' && url.pathname !== '/tai/voices/previews/spend-recorded') { json(404, { error: 'No such voice route.' }); return true; }
      if (req.method !== 'POST') { json(405, { error: 'POST required.' }); return true; }
      const { body, error } = await readBoundedJson(req, 16 * 1024); if (error) { json(400, { error, code: 'INVALID' }); return true; }
      if (url.pathname === '/tai/voices/preview') { json(200, await preview(body)); return true; }
      const ids = new Set(Array.isArray(body?.ids) ? body.ids : []), before = open().spend.length;
      index.spend = index.spend.filter(s => !ids.has(s.id)); if (index.spend.length !== before) save();
      json(200, { ok: true, recorded: before - index.spend.length });
    } catch (e) {
      if (e instanceof Refused) json(e.status, { ok: false, code: e.code, error: e.message });
      else { log(`[tai-voice-preview] ${e?.code ?? e?.name ?? 'error'}`); json(503, { ok: false, code: 'UNAVAILABLE', error: 'Voice previews are unavailable right now.' }); }
    }
    return true;
  }
  return { handle, preview, list, clear };
}
