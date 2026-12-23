// ── voicePreviews.ts (v6.8.8.11 session 2, Gate B; Ty 12-22, locked) — hearing a cloud voice before choosing it ──
// The page's side of the launcher's preview clips (scripts/tai-voice-preview.mjs): what is saved on this Mac, one clip's audio
// (from the disk for $0, else made once by the provider), the one clip playing, his sample text and choices, and the money: a
// clip that was paid for is one row in the Global Ledger (`voice-preview`), written from the launcher's own row and then ticked off
// there, so nothing he paid for goes unrecorded. Stopping a clip stops the sound only; the request it came from is never
// cut off, since it is already paid for.
import { projectLedgerReceipt } from '../ledger';
import { loadCloudPrefs } from './cloudPrefs';
import { taiPrefGet, taiPrefSet } from './prefsStore';
import { geminiLiveCredential, type GeminiLiveTier } from './geminiLiveProfiles';
import { realtimeVoiceFor, realtimeVoiceRoster } from './realtimeVoices';
import type { TaiVoice } from './voiceAdapter';
import { PREVIEW_TEXT_DEFAULT, PREVIEW_TEXT_MAX, previewText, previewUsd, previewVoice, type PreviewProvider } from '../../../scripts/tai-voice-preview-rules.mjs';

export { PREVIEW_TEXT_DEFAULT, PREVIEW_TEXT_MAX, previewText, previewUsd };
export type { PreviewProvider };
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setPreviewTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

export interface PreviewClip { key: string; provider: PreviewProvider; voiceId: string; text: string; bytes: number; createdAt: number; estimatedUsd: number; model: string }
export interface PreviewSpend { id: string; at: number; provider: PreviewProvider; voiceId: string; model: string; usd: number; chars: number;
  /** he got no clip: `no-clip` the provider counted what it made, `unknown` nobody can say whether he was charged */ unsure?: 'no-clip' | 'unknown' }
export interface PreviewAudio { cached: boolean; /** false: it could not be kept, so another play costs again */ saved?: boolean; estimatedUsd: number; mime: string; audioBase64: string; model: string }
export class PreviewError extends Error { constructor(message: string, readonly code: string) { super(message); } }

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try { r = await fetchImpl(`/launcher/tai/voices/${path}`, { headers: HEADERS, ...init }); }
  catch { throw new PreviewError('LocAI’s launcher is not answering.', 'OFFLINE'); }
  const b = await r.json().catch(() => ({})) as { error?: string; code?: string };
  if (!r.ok) throw new PreviewError(b.error ?? `LocAI answered ${r.status}.`, b.code ?? `http-${r.status}`);
  return b as T;
}
/** One paid clip as a row of the Global Ledger. Pure. */
export const previewLedgerRow = (s: PreviewSpend): Parameters<typeof projectLedgerReceipt>[0] => ({
  economicRequestId: s.id, at: s.at, space: 'test-lab', provider: s.provider === 'xai' ? 'xai' : 'gemini', model: s.model, operation: 'voice-preview', usd: s.unsure === 'unknown' ? 0 : s.usd, spendClassification: s.unsure === 'unknown' ? 'unknown' : 'derived',
  note: `Voice preview: ${s.voiceId}, ${s.chars} characters. ${s.unsure === 'unknown' ? `The provider did not finish answering, so it is not known whether it charged (about $${s.usd.toFixed(5)} if it did).` : `Estimated from the published price.${s.unsure ? ' It answered without a clip.' : ''}`}` });
/** Rows the launcher still holds: into the ledger, each written for certain (the same id writes the same row), then ticked off
 *  there. A row that could not be written stays with the launcher for the next read. */
async function recordSpend(rows: readonly PreviewSpend[] | undefined): Promise<void> {
  const mine = (Array.isArray(rows) ? rows : []).filter(s => typeof s?.id === 'string' && s.usd > 0);
  if (!mine.length) return;
  const kept: string[] = [];
  for (const s of mine) { try { await projectLedgerReceipt(previewLedgerRow(s)); kept.push(s.id); } catch { /* not written: not ticked off */ } }
  if (kept.length) await call('previews/spend-recorded', { method: 'POST', body: JSON.stringify({ ids: kept }) }).catch(() => undefined);   // still there: the next read records the same rows again, under the same ids
}
/** The clips on this Mac. An older launcher, or a stand-in, may name none. */
export async function previewClips(): Promise<PreviewClip[]> {
  const b = await call<{ clips?: PreviewClip[]; spend?: PreviewSpend[] }>('previews');
  await recordSpend(b.spend);
  return Array.isArray(b.clips) ? b.clips : [];
}
export const clearPreviewClips = async (): Promise<number> => (await call<{ removed?: number }>('previews', { method: 'DELETE' })).removed ?? 0;
/** The saved clip of this voice saying this text, if there is one. Pure. */
export function clipFor(clips: readonly PreviewClip[], provider: PreviewProvider, voiceId: string, text: string): PreviewClip | null {
  const t = previewText(text);
  return t ? clips.find(c => c.provider === provider && c.text === t && c.voiceId.toLowerCase() === voiceId.toLowerCase()) ?? null : null;
}
export async function previewAudio(o: { provider: PreviewProvider; voiceId: string; text: string; tier: GeminiLiveTier; apiKey?: string; /** the page showed it as saved, $0: a miss is said, never paid for */ cachedOnly?: boolean }): Promise<PreviewAudio> {
  const out = await call<PreviewAudio & { spend?: PreviewSpend }>('preview', { method: 'POST', body: JSON.stringify({ ...o, zeroEgress: loadCloudPrefs().zeroEgress }) });
  if (typeof out.audioBase64 !== 'string' || !out.audioBase64) throw new PreviewError('LocAI’s launcher answered without a clip. Restart LocAI and try again.', 'NO_AUDIO');
  void recordSpend(out.spend ? [out.spend] : []);
  return out;
}

/* ── his choices ── */
const KEY = 'locai:tai:voice-preview:v1';
export interface PreviewChoice { provider: PreviewProvider; text: string; voice: Partial<Record<PreviewProvider, string>>; tier: GeminiLiveTier | null }
export function loadPreviewChoice(): PreviewChoice {
  let v: Partial<PreviewChoice> = {}; try { v = JSON.parse(taiPrefGet(KEY) ?? '{}') ?? {}; } catch { /* the defaults */ }
  const pick = (p: PreviewProvider) => { const id = previewVoice(p, v.voice?.[p]); return id ? { [p]: id } : {}; };
  return { provider: v.provider === 'xai' ? 'xai' : 'gemini', text: typeof v.text === 'string' ? v.text.slice(0, PREVIEW_TEXT_MAX) : PREVIEW_TEXT_DEFAULT, voice: { ...pick('gemini'), ...pick('xai') }, tier: v.tier === 'free' || v.tier === 'paid' ? v.tier : null };
}
export function savePreviewChoice(c: PreviewChoice): void { try { taiPrefSet(KEY, JSON.stringify(c)); } catch { /* a convenience */ } }
/** The realtime card's own voices, by provider: the same list, labels and default the voice picker shows. */
export const previewRoster = (p: PreviewProvider): TaiVoice[] => realtimeVoiceRoster(p === 'xai' ? 'xai-realtime' : 'gemini-live-paid');
export const previewDefaultVoice = (p: PreviewProvider): string => realtimeVoiceFor(p === 'xai' ? 'xai-realtime' : 'gemini-live-paid', null)!;
/** The Google keys he has, and the one a preview uses: his choice when that key is there, else the free one. */
export function geminiPreviewKeys(chosen: GeminiLiveTier | null): { free: boolean; paid: boolean; tier: GeminiLiveTier; key: string | undefined } {
  const free = geminiLiveCredential('gemini-live-free'), paid = geminiLiveCredential('gemini-existing-paid');
  const tier: GeminiLiveTier = chosen === 'paid' && paid ? 'paid' : chosen === 'free' && free ? 'free' : free ? 'free' : 'paid';
  return { free: !!free, paid: !!paid, tier, key: tier === 'free' ? free : paid };
}

/* ── the one clip playing ── */
let audio: HTMLAudioElement | null = null, playing: string | null = null, waiting: string | null = null, url: string | null = null, rev = 0, ticket = 0;
let makeAudio: () => HTMLAudioElement = () => new Audio();
export function setPreviewAudioForTests(f: (() => HTMLAudioElement) | null): void { makeAudio = f ?? (() => new Audio()); audio = null; playing = null; waiting = null; url = null; rev++; }
const listeners = new Set<() => void>();
const emit = () => { rev++; for (const f of [...listeners]) f(); };
export const subscribePreview = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const previewRevision = () => rev;
/** The id of what is playing, or null. */
export const previewPlaying = (): string | null => playing;
/** What is playing, or was asked for and is on its way: what Stop means. */
export const previewActive = (): string | null => playing ?? waiting;
/** Stops the clip, or the one on its way (its audio is kept when it comes, and not played). True when there was one. */
export function stopPreview(): boolean {
  const was = previewActive() !== null; ticket++; waiting = null;
  if (audio) { audio.onended = null; audio.onerror = null; audio.pause(); audio.removeAttribute('src'); }
  if (url) { URL.revokeObjectURL(url); url = null; }
  playing = null; if (was) emit();
  return was;
}
/** Called in the press itself. Safari plays a sound only from an element that a press has started, and a new clip takes seconds
 *  to arrive: the element is started on a moment of silence now, and the clip then plays in it. */
const SILENCE = 'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YRAAAAAAAAAAAAAAAAAAAAAAAAAA';
export function readyPreview(id: string): number {
  stopPreview(); waiting = id; const mine = ticket; emit();
  audio ??= makeAudio(); audio.src = SILENCE; void Promise.resolve(audio.play()).catch(() => undefined);
  return mine;
}
/** Is this press still the one he means (nothing stopped or replaced it)? */
export const previewWanted = (mine: number): boolean => mine === ticket;
/** Plays a clip, in place of any other. Rejects when the browser will not play it. */
export async function playPreview(id: string, clip: Pick<PreviewAudio, 'mime' | 'audioBase64'>): Promise<void> {
  stopPreview();
  audio ??= makeAudio();
  const bytes = Uint8Array.from(atob(clip.audioBase64), c => c.charCodeAt(0));
  url = URL.createObjectURL(new Blob([bytes], { type: clip.mime }));
  let broken = false;
  audio.onended = () => { stopPreview(); }; audio.onerror = () => { broken = true; stopPreview(); };   // the element says so before play() does
  audio.src = url; playing = id; emit();
  try { await audio.play(); }
  catch (e) { if (broken || (playing === id && (e as Error)?.name !== 'AbortError')) { if (playing === id) stopPreview(); throw new PreviewError('Your browser would not play the clip.', 'PLAYBACK'); } }
}
