// ── senses/look.ts (v6.8.5.1, #59) — TAI native vision: show TAI one owner-approved camera still or window/display ──
//
// The owner starts every look (Test Lab → Vision Evidence → Look). One per-use consent grant → one capture in LocAI
// Senses → the launcher holds the still in the local Qwen service's single-use slot (two minutes) and returns an
// opaque reference, the SHA-256 of the held bytes and those exact bytes as the owner's preview. Nothing reaches Qwen
// until the owner inspects that preview and clicks "Show TAI this image": the page recomputes the hash of what it
// showed, the launcher binds the slot to it, and only then is the look ARMED for one turn. The next owner turn (or
// exactly the question typed with it) carries the reference and hash to Qwen, which receives the pixels once; the
// worker discards the decoded image when the answer ends. A missing preview, a different hash, a replaced or expired
// capture fails closed.
//
// The preview stays in this module's memory while the owner reviews and grades the test (Vision Evidence), and is
// dropped on Discard, on the next capture or when Test Lab closes. It is never saved, exported or put in telemetry;
// transcripts and telemetry keep only the scalar receipt.
//
// The one look state below is what Vision Evidence and TAI's Event Horizon follow, so nothing visual runs ahead of
// what actually happened: selecting → capturing → confirming (owner inspects) → armed → sending → examining (Qwen has
// the pixels) → responding → answered / refused / failed / cancelled, or discarded. Apple Intelligence cannot see
// pixels; looks are offered only with a Qwen option.
import { noteUnheardCause } from '../telemetry/turnTimings';
import { nativeConsentGrant, nativeLook, launcherGet, launcherPost, nativeInvoke, type NativeReceipt } from '../nativeClient';
import { dispatchCapability } from '../capabilities/dispatch';
import { CAMERA_LOOK_PURPOSE } from '../cameraPolicy';
import type { TaiImageReceipt, TaiLocalGenerationReceipt, TaiSessionMode } from '../sessionProtocol';

/** v6.8.8.2 R2: `given` is a picture Ty handed her (dropped or chosen with "+", then "Ask TIA"); nothing is captured. */
export type LookSource = 'camera' | 'screen' | 'given';
/** A source LocAI captures from (camera or screen); a given picture is never captured. */
export type CaptureSource = Exclude<LookSource, 'given'>;
/** v6.8.6.6 — what the owner asked TAI to look AT. A desk look is a camera look of the owner's desk ("TAI, look at my
 *  desk", "what's on my desk?"): Desk View first, else the owner's preferred desk camera; it has its own visual state. */
export type LookSubject = 'desk' | null;
export const LOOK_TTL_MS = 120_000;

/** What the launcher returns for one capture: a reference, the hash and the exact bytes as a preview. */
export interface LookCapture {
  imageRef: string; expiresAt: number; sha256: string; preview: string; source: LookSource; width: number; height: number; bytes: number; captureMs: number | null;
  cameraStopped?: boolean; target?: string; meanLuminance: number | null; luminanceSpread: number | null; kept: false; fixture: boolean;
  /** v6.8.5.3 Gate E corrective — LocAI Senses' capture geometry (scalars only; see TaiImageReceipt.captureGeometry). */
  geometry?: import('../sessionProtocol').TaiCaptureGeometry;
  receipt?: NativeReceipt;
}
export interface VisionCheckCase { id: string; answer: string; passed: boolean; ms: number; imageTokens: number }
export interface VisionCheck { passed: boolean; cases: VisionCheckCase[]; mlxPeakMemoryGb?: number; fixture: boolean; at: number; ms: number; error?: { code: string; message: string } }
export interface QwenVisionStatus {
  state: string; fixture: boolean; check: VisionCheck | null;
  limits: { protocol: string; perRequest: number; formats: string[]; sources: string[]; maxBytes: number; maxPixels: number } | null;
  pending: { source: LookSource; expiresAt: number; width: number | null; height: number | null; confirmed: boolean } | null;
  lastDiscard: { reason: string; at: number; source: LookSource; bytes: number } | null;
}

/** Conversational image attachments use Qwen. Native selected-window inspection has its own explicit owner surface. */
export const LOOK_MODES: readonly TaiSessionMode[] = ['qwen-apple', 'qwen-local', 'qwen-text', 'macgpt'];   // v6.8.6: MacGPT hands a look to its local fallback brain
export function lookUnsupportedReason(mode: TaiSessionMode): string | null {
  if (LOOK_MODES.includes(mode)) return null;
  if (mode === 'apple-intelligence') return "This Apple conversation route does not receive images. Use approved window inspection in Native capabilities, or choose a Qwen option.";
  // v6.8.8.10 s3 (Gate C1): Gemini Live 1 takes one camera snapshot when he asks her to look (his switch in Controls); no other picture
  if (mode === 'gemini-live-free' || mode === 'gemini-live-paid') return 'Pictures you give stay on this Mac. In a Gemini Live 1 session with Camera snapshots on in Controls, ask her to look and she takes one photo.';
  if (mode === 'xai-realtime') return 'Looks stay on this Mac: Grok never receives images. Choose a Qwen option.';
  if (mode === 'openai-live') return 'Pictures you give stay on this Mac. In a GPT Live session with tools and pictures on in Controls, ask her to look and she takes one photo.';   // v6.8.8.13 s5 (B2)
  return 'This option has no model that can see images. Choose a Qwen option.';
}

// ── launcher calls ───────────────────────────────────────────────────────────────────────────────
export async function qwenVisionStatus(): Promise<QwenVisionStatus> {
  const s = await launcherGet<{ state: string; health?: { identity?: { fixture?: boolean } } | null; vision?: Omit<QwenVisionStatus, 'state' | 'fixture'> }>('/tai/local/status');
  return { state: s.state, fixture: s.health?.identity?.fixture === true, check: s.vision?.check ?? null, limits: s.vision?.limits ?? null, pending: s.vision?.pending ?? null, lastDiscard: s.vision?.lastDiscard ?? null };
}
/** Runs the loaded model on two synthetic images (a known answer and a blank-image control). No owner content. */
export const runVisionCheck = () => launcherPost<VisionCheck>('/tai/local/vision-check', {});
let readiness: Promise<VisionCheck> | null = null;
/** Reuse the running worker's own evidence; a restart/model change drops it in the canonical worker status. */
export async function ensureVisionReady(): Promise<VisionCheck> {
  if (readiness) return readiness;
  readiness = (async () => {
    const s = await qwenVisionStatus();
    if (s.state !== 'ready') throw new Error('Start a local Qwen voice session first. Nothing was captured.');
    const check = s.check ?? await runVisionCheck();
    if (!check.passed) throw new Error(check.error?.message ?? 'Qwen did not pass vision readiness. Nothing was captured; inspect readiness before retrying.');
    return check;
  })().finally(() => { readiness = null; });
  return readiness;
}
/**
 * App-directed owner intent, not model-generated authority. Source remains an explicit owner choice in the pane.
 * v6.8.5.2 (#69): "TAI, visual analysis" (or "vision analysis") names no source, so it returns `ask`: TAI asks
 * "Screen or camera?" and nothing is captured. "Screen analysis" / "camera analysis" and the natural forms below name
 * one and go straight to that source's selection. A leading "TAI," or "hey TAI" is optional; nothing here is a wake word.
 */
/** Corrective round 2 (R2): one look ordered for one exact sentence of Ty's, after he answered "What are you asking
 *  about?" (senses/pointingAsk.ts). For that sentence `lookRequest` reads as the ordered source, so every routing rule
 *  treats the turn as the look it is; the responder that runs the look takes the order (once) and asks the model the
 *  ORIGINAL question. It expires unused after 15 s and is replaced by a newer one. It grants nothing: the look runs
 *  through directLook with the turn's own origin, permissions and camera rules. */
export interface LookOrder { forText: string; source: CaptureSource; subject: LookSubject; question: string }
const LOOK_ORDER_TTL_MS = 15_000;
let order: (LookOrder & { until: number }) | null = null;
export function orderLook(o: LookOrder): void { order = { ...o, until: now() + LOOK_ORDER_TTL_MS }; }
/** What an answer to "What are you asking about?" may order: what he is holding (the camera), his screen, or what he is
 *  pointing at (the desk camera: Desk View or his chosen desk camera, never another). Kept here so the only files that
 *  name a camera capture stay look.ts, lookDirect.ts and the Acceptance smoke. */
export type OrderedLookKind = 'holding' | 'screen' | 'pointing';
export function orderLookFor(kind: OrderedLookKind, forText: string, question: string): LookOrder {
  const o: LookOrder = kind === 'screen' ? { forText, source: 'screen', subject: null, question } : { forText, source: 'camera' as CaptureSource, subject: kind === 'pointing' ? 'desk' : null, question };
  orderLook(o); return o;
}
const orderFor = (text: string) => (order && order.forText === text && now() < order.until ? order : null);
export function takeLookOrder(text: string): LookOrder | null { const o = orderFor(text); if (o) order = null; return o; }
export function lookRequest(text: string): CaptureSource | 'ask' | null {
  const ordered = orderFor(text); if (ordered) return ordered.source;
  // v6.8.5.3 Gate B: words the owner QUOTES ("my friend wrote 'look at my screen'") are content, never an instruction.
  const t = unquoted(text).replace(/^\s*(?:hey\s+|ok(?:ay)?\s+)?tai\b[\s,.:!-]*/i, '');
  if (/\b(?:screen|screenshot|display|window)\s+(?:analysis|check|inspection)\b|\banaly[sz]e (?:my |the |this )?(?:screen|display|window)\b/i.test(t)) return 'screen';
  if (/\b(?:camera|webcam)\s+(?:analysis|check|inspection)\b|\banaly[sz]e (?:what'?s on )?(?:my |the )?(?:camera|webcam)\b/i.test(t)) return 'camera';
  if (asksToLook(t, 'look at|inspect|see|show|capture', '(?:screen|window|display)') || /\bwhat(?:'s| is) (?:on|wrong with) (?:this |my |the )?(?:screen|desktop)\b/i.test(t)) return 'screen';
  if (/\bwhat am i holding\b|\bwhat(?:'s| is) in my hands?\b|\blook at (?:me|this)\b/i.test(t) || asksToLook(t, 'look|see|show', '(?:camera|webcam)')) return 'camera';
  if (/^\W*(?:a\s+)?(?:visual|vision|image|sight)\s+(?:analysis|check|inspection)\W*$|\b(?:do|run|start) (?:a |an )?(?:visual|vision) (?:analysis|check)\b/i.test(t)) return 'ask';
  // v6.8.6 Gate F: the iPhone. Its screen (iPhone Mirroring) is a screen look; Desk View and "my phone" start as camera
  // looks, and directLook resolves "my phone" between the iPhone camera and iPhone Mirroring (asking when both exist).
  const hint = iphoneLookHint(t);
  if (hint === 'mirroring') return 'screen';
  if (hint) return 'camera';
  return null;
}
/** v6.8.6 Gate F — which iPhone-assisted source a look request names, if any. Look-only: no clicks or typing on the phone. */
export function iphoneLookHint(text: string): 'mirroring' | 'desk' | 'phone' | null {
  const t = unquoted(text);
  const verbs = "look(?:ing)? at|look on|see|check|inspect|show me|what(?:'s| is) on|read";
  if (asksToLook(t, verbs, "iphone mirroring|(?:(?:my|the)\\s+)?i?phone(?:'s|s)? screen|mirrored i?phone")) return 'mirroring';
  if (asksToLook(t, verbs, '(?:my|the|this|that|our)\\s+desk(?:\\s*view)?\\b(?!\\s+(?:lamp|chair|drawer|job|mat|pad|fan|clerk)\\b)|desk\\s*view')) return 'desk';
  if (asksToLook(t, verbs, '(?:my|the|this)\\s+i?phone')) return 'phone';
  return null;
}
/** Corrective round 2 (R1): a look verb asks for a look only when it governs the thing looked at. Before, any look verb
 *  anywhere in the sentence plus the subject's word anywhere ("moving my desk closer to the window, so what should I
 *  check first?": "check" … "desk") started a camera. Now the subject must follow the verb within four words of the same
 *  clause (no comma, no "so/and/but/because…" between), and the verb must not be the owner talking about himself
 *  ("I need to check my phone", "I can't see my desk"). Anything this leaves out goes to the model as an ordinary turn. */
const LOOK_GAP = "(?:\\s+(?!(?:so|and|but|because|then|when|if|while|whether|how)\\b)[\\w'-]+){0,4}?\\s+";
const ABOUT_HIMSELF = /\b(?:i|we|i'm|im|i'll|i'd|i've)\s+(?:[\w'-]+\s+){0,2}$/i;
export function asksToLook(text: string, verbs: string, object: string): boolean {
  const t = text.replace(/[‘’]/g, "'"), re = new RegExp(`\\b(?:${verbs})\\b${LOOK_GAP}(?:${object})\\b`, 'gi');
  for (const m of t.matchAll(re)) if (!ABOUT_HIMSELF.test(t.slice(0, m.index))) return true;
  return false;
}
/** v6.8.6.6 — the owner asked TAI to look at their desk ("TAI, look at my desk", "what's on my desk?"). Not "desktop",
 *  which is a screen. Pure. */
export function deskLookRequest(text: string): boolean {
  const t = unquoted(text).replace(/^\s*(?:hey\s+|ok(?:ay)?\s+)?tai\b[\s,.:!-]*/i, '');
  return iphoneLookHint(t) === 'desk';
}
/** The text with quoted passages removed ("…", “…”, ‘…’, '…' of two words or more, `…`). */
export function unquoted(text: string): string {
  return text.replace(/"[^"]*"|“[^”]*”|‘[^’]*’|`[^`]*`|(^|[\s(])'[^']*\s[^']*'(?=[\s).,!?;:]|$)/g, ' ');
}
/** The question a source-only alias ("camera analysis") carries into the pane; natural requests keep the owner's words. */
export function lookQuestionFor(text: string, source: LookSource): string | null {
  const t = text.replace(/^\s*(?:hey\s+|ok(?:ay)?\s+)?tai\b[\s,.:!-]*/i, '').trim();
  if (source === 'camera' && /^\W*(?:(?:can you |please )?(?:look at|check|see|show me|inspect)|what(?:'s| is) on)\s+(?:my |the |this )?desk\W*$/i.test(t)) return "Describe what's on my desk.";
  if (/^\W*(?:a\s+)?(?:screen|screenshot|display|window|camera|webcam|visual|vision|image|sight)\s+(?:analysis|check|inspection)\W*$/i.test(t) || /^\W*(?:screen|camera|webcam|display|the screen|the camera|my screen|my camera)\W*$/i.test(t))
    return source === 'camera' ? 'Describe what you can see in this camera still.' : source === 'given' ? 'Describe this picture.' : 'Describe this screen and point out anything that looks wrong.';
  return text.trim() || null;
}
/** The owner's answer to "Screen or camera?": a source, a cancellation, or null (not an answer; the turn is ordinary). */
export function lookClarificationAnswer(text: string): CaptureSource | 'cancel' | null {
  const t = text.toLowerCase().replace(/^\s*(?:hey\s+)?tai\b[\s,.:!-]*/, '').trim();
  if (/^\W*(?:never ?mind|cancel|neither|no(?:pe| thanks)?|not now|forget it|stop)\W*$/.test(t)) return 'cancel';
  const screen = /\b(?:screen|display|window|monitor|desktop|screenshot)\b/.test(t), camera = /\b(?:camera|webcam|cam|holding|in my hands?)\b|^\W*me\W*$/.test(t);
  if (screen === camera) return null;
  return t.split(/\s+/).length <= 8 ? (screen ? 'screen' : 'camera') : null;
}
export async function lookCameras(): Promise<Array<{ id: string; label: string; kind: string }>> {
  return (await nativeInvoke<{ cameras: Array<{ id: string; label: string; kind: string }> }>('senses', 'imageSource', 'cameras', {}, { deadlineMs: 8000 })).result.cameras;
}
/** One capture on the owner's click: its own grant (purpose from the grant for the camera), then the launcher's look route. */
/** v6.8.8.2 R1: which brain will look at a capture: Apple's private cloud, Apple's on-device model, or Qwen. The
 *  launcher gates the capture on that brain only (never on Qwen when Qwen will not see it). */
export type LookBrain = 'qwen' | 'pcc' | 'apple' | /** v6.8.8.10 s3 (Gate C): a cloud brain he chose (senses/cloudPicture.ts) */ 'cloud';
export async function captureLook(opts: { source: CaptureSource; deviceId?: string; target?: string; signal?: AbortSignal; for?: LookBrain; /** v6.8.8.2 Gate F (F3.2) */ warm?: boolean }): Promise<LookCapture> {
  // v6.8.6.2 Gate B — one capture is capability `sense.look` through the governed dispatcher. Its approval is the
  // owner's own look request (the native per-use grant below and the preview confirmation stay exactly as before).
  const run = await dispatchCapability<LookCapture>({ id: 'sense.look', args: { source: opts.source }, requestedBy: 'owner-intent', signal: opts.signal, readinessCheckedByBinding: true,
    approve: async () => ({ approved: true, by: 'your look request' }), exec: async () => ({ value: await captureLookNow(opts) }) });
  if (run.status === 'ran') return run.result!.value;
  if (run.status === 'cancelled' && !run.error) throw new DOMException('Look cancelled before capture', 'AbortError');
  throw run.error ?? new Error(run.reason);
}
async function captureLookNow(opts: { source: CaptureSource; deviceId?: string; target?: string; signal?: AbortSignal; for?: LookBrain; warm?: boolean }): Promise<LookCapture> {
  const grant = opts.source === 'camera' ? await nativeConsentGrant('camera-look', { purpose: CAMERA_LOOK_PURPOSE }) : await nativeConsentGrant('screen-look');
  if (opts.signal?.aborted) throw new DOMException('Look cancelled before capture', 'AbortError');
  return nativeLook<LookCapture>({ source: opts.source, ...(opts.deviceId ? { deviceId: opts.deviceId } : {}), ...(opts.target ? { target: opts.target } : {}), ...(opts.for ? { for: opts.for } : {}), ...(opts.warm && opts.source === 'camera' ? { warm: true } : {}), consentRef: grant.consentRef }, opts.signal);
}
/* ── v6.8.8.2 R2 (Ty, 11-25): "Ask TIA" about a picture he gives her ─────────────────────────────────────────────────────
   A dropped or chosen picture offered Radial Send-To and "read text", never a question to her. Now "Ask TIA" puts that
   picture through the look's own path: his click mints a per-use grant (consent `given-image`), the launcher holds the
   bytes in the same single-use slot, the page shows the exact preview and binds the slot to its hash (confirmLook), and
   the picture is armed for his next turn, typed or spoken (or the text he typed with it). Retention follows his "save
   look images" choice, as a look's does. Nothing is captured. The brain that looks is chosen when the turn takes it, as
   for any look: the private cloud when it takes pictures and may be used, otherwise Apple on device; Qwen when chosen. */
export const GIVEN_PICTURE_MAX_BYTES = 6 * 1024 * 1024;
const GIVEN_PICTURE_MAX_SIDE = 2560;
export interface GivenPicture { dataUri: string; width: number; height: number }
const dataUriBytes = (uri: string) => { const b = uri.split(',')[1] ?? ''; return Math.floor(b.length * 3 / 4) - (b.endsWith('==') ? 2 : b.endsWith('=') ? 1 : 0); };
/** A JPEG or PNG the slot accepts: kept as it is when it already fits, otherwise drawn again as a JPEG (WebP too). */
export async function fitGivenPicture(dataUri: string): Promise<GivenPicture> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('The picture could not be read.')); i.src = dataUri; });
  const w = img.naturalWidth, h = img.naturalHeight;
  if (/^data:image\/(?:jpeg|png);base64,/.test(dataUri) && dataUriBytes(dataUri) <= GIVEN_PICTURE_MAX_BYTES && Math.max(w, h) <= GIVEN_PICTURE_MAX_SIDE) return { dataUri, width: w, height: h };
  const scale = Math.min(1, GIVEN_PICTURE_MAX_SIDE / Math.max(w, h)), cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('This page cannot prepare the picture.');
  ctx.drawImage(img, 0, 0, cw, ch);
  for (const q of [0.9, 0.8, 0.65]) { const out = canvas.toDataURL('image/jpeg', q); if (dataUriBytes(out) <= GIVEN_PICTURE_MAX_BYTES) return { dataUri: out, width: cw, height: ch }; }
  throw new Error('That picture is too large to show TIA.');
}
export async function giveLook(o: { dataUri: string; name?: string; retain?: boolean; /** v6.8.8.14 s2: only this message takes it */ accept?: (userText: string) => boolean; fit?: (dataUri: string) => Promise<GivenPicture>; post?: <T>(path: string, body: unknown) => Promise<T>; grant?: () => Promise<{ consentRef: string }> }): Promise<ArmedLook> {
  const operationId = requestLook('given', null, { direct: true });
  setLookPhase('capturing', { source: 'given' }, operationId);
  try {
    const pic = await (o.fit ?? fitGivenPicture)(o.dataUri);
    if (!lookOperationCurrent(operationId)) throw new Error('That picture was replaced; nothing was shown to TIA.');
    const grant = await (o.grant ?? (() => nativeConsentGrant('given-image')))();
    const held = await (o.post ?? launcherPost)<{ imageRef: string; expiresAt: number; sha256: string; bytes: number; fixture?: boolean }>('/tai/native/give-image', { app: 'senses', dataUri: pic.dataUri, width: pic.width, height: pic.height, consentRef: grant.consentRef });
    const capture: LookCapture = { imageRef: held.imageRef, expiresAt: held.expiresAt, sha256: held.sha256, preview: pic.dataUri, source: 'given', width: pic.width, height: pic.height, bytes: held.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: held.fixture === true };
    if (!showCapture(capture, { operationId, ...(o.name ? { targetLabel: 'your picture' } : {}) })) throw new Error('That picture expired or was replaced; nothing was shown to TIA.');
    const post = o.post;
    return await (post ? confirmLook({ retain: o.retain === true, ...(o.accept ? { accept: o.accept } : {}) }, (imageRef, sha256) => post<{ ok: true; confirmed: true }>('/tai/local/vision/confirm', { imageRef, sha256 })) : confirmLook({ retain: o.retain === true, ...(o.accept ? { accept: o.accept } : {}) }));
  } catch (e) {
    if (lookOperationCurrent(operationId) && (state.phase === 'capturing' || state.phase === 'requested')) setLookPhase('failed', { source: 'given', detail: String((e as Error)?.message ?? e).slice(0, 200) }, operationId);
    throw e;
  }
}
/** v6.8.7.3 D7 — the look capture for a cut-out the owner lifted in the Desk Lab and then enlarged. Nothing is captured
 *  here: LocAI Senses made the cut-out at the lift, the launcher has just put its own copy in the model's single-use slot
 *  (`held`), and `shown` is what the page displays. From here it is an ordinary camera look: showCapture → confirmLook. */
export function liftedCapture(held: { imageRef: string; expiresAt: number; sha256: string; fixture?: boolean }, shown: { dataUri: string; width: number; height: number; bytes: number }): LookCapture {
  return { imageRef: held.imageRef, expiresAt: held.expiresAt, sha256: held.sha256, preview: shown.dataUri, source: 'camera', width: shown.width, height: shown.height, bytes: shown.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: held.fixture === true };
}
export const discardCapture = (imageRef: string) => launcherPost<{ ok: true; discarded: boolean }>('/tai/local/vision/discard', { imageRef });

/** SHA-256 (hex) of the bytes a data URI carries: what the page actually shows. */
export async function previewSha256(dataUri: string): Promise<string> {
  const m = /^data:image\/(?:jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(dataUri);
  if (!m) throw new Error('The preview is not an image this page can show.');
  const bin = atob(m[1]); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
}

// ── the one look state ───────────────────────────────────────────────────────────────────────────
export type LookPhase = 'idle' | 'clarifying' | 'requested' | 'selecting' | 'capturing' | 'confirming' | 'armed' | 'sending' | 'examining' | 'responding'
  | 'answered' | 'refused' | 'failed' | 'cancelled' | 'discarded';
export interface ArmedLook { /** v6.8.7.3 D11: what LocAI knows about this picture (a desk object's number, or the numbers drawn on the desk); added to the look's instruction */ note?: string; /** when set and there is no fixed question: only an owner turn this accepts takes the look */ accept?: (userText: string) => boolean; capture: LookCapture; question: string | null; targetLabel?: string; armedAt: number; expiresAt: number; operationId: number; capturedAt: number; retain: boolean; subject?: LookSubject; /** v6.8.8.11 s3 (A1): the brain it was taken for (lookDirect.ts), and so the only one shown it */ brain?: LookBrain }
/** Transient Vision Evidence for the current test: the exact frame, what happened and TAI's answer. Never persisted. */
export interface LookEvidence {
  capture: LookCapture; targetLabel?: string; question: string | null; confirmedAt: number | null;
  /** v6.8.5.2: when the capture came back, the owner's "Save image with conversation" choice, and what happened to it. */
  capturedAt: number; retain: boolean; retention: LookRetention | null;
  answer: string | null; receipt: TaiImageReceipt | null; generation: Pick<TaiLocalGenerationReceipt, 'modelId' | 'runtime' | 'runtimeVersion' | 'configSha256' | 'requestId'> | null;
}
export interface LookState { phase: LookPhase; source: LookSource | null; armed: ArmedLook | null; evidence: LookEvidence | null; detail: string | null; at: number; receipt: TaiImageReceipt | null; operationId: number; question: string | null;
  /** v6.8.5.3 Gate B — a conversational look run by the host on the owner's request (no selection pane, no approval card). */
  direct: boolean;
  /** The workspace (route) the look was requested on; a change before the capture cancels it. */
  surface: string | null;
  /** v6.8.6.6 — a desk look (camera source, desk subject); null for an ordinary camera or screen look. */
  subject: LookSubject }

/** The outcome of the owner's "Save image with conversation" choice for this frame (local IndexedDB only). */
export interface LookRetention { state: 'saving' | 'retained' | 'not-retained'; reason: string | null; bytes: number }

let now: () => number = () => Date.now();
const idle = (): LookState => ({ phase: 'idle', source: null, armed: null, evidence: null, detail: null, at: now(), receipt: null, operationId: 0, question: null, direct: false, surface: null, subject: null });
/** v6.8.5.3 Gate B — the workspace on screen now (the persistent host reports each committed route). */
let surface: string | null = null;
let state: LookState = idle();
const listeners = new Set<(s: LookState) => void>();
let expiry: ReturnType<typeof setTimeout> | null = null;
let operation = new AbortController();
let confirming: number | null = null;
export const lookOperationCurrent = (id: number) => id === state.operationId && !operation.signal.aborted;
export const lookOperationSignal = () => operation.signal;
function replaceOperation() {
  dropEvidence(); operation.abort(); operation = new AbortController(); confirming = null;
  if (expiry) { clearTimeout(expiry); expiry = null; }
  return state.operationId + 1;
}
export function requestLook(source: LookSource, question: string | null = null, opts: { direct?: boolean; subject?: LookSubject } = {}): number {
  // v6.8.7.4 D1.7: a reply still working on the previous look is stopped by this one (its signal follows the operation).
  if (['sending', 'examining', 'responding'].includes(state.phase)) noteUnheardCause('new-look');
  const operationId = replaceOperation();
  set({ ...idle(), operationId, source, question, phase: 'requested', direct: opts.direct === true, surface, subject: source === 'camera' ? opts.subject ?? null : null });
  return operationId;
}
/** v6.8.5.3 Gate B — the workspace changed. A look bound to the previous one that has not reached the model yet is
 *  cancelled: TAI never looks at a surface other than the one the owner asked about. */
export function noteLookSurface(next: string | null) {
  const prev = surface; surface = next;
  if (prev === next) return;
  if (['requested', 'selecting', 'capturing', 'confirming', 'armed'].includes(state.phase) && state.surface !== next) discardLook('surface-changed');
}
/** v6.8.5.3 Gate E corrective — the workspace on screen now (a pending "Which camera?" is bound to it). */
export const lookSurface = () => surface;
/** v6.8.5.3 Gate B — the host takes the look it just armed for THIS turn: single use, by operation, never by text. */
export function takeArmedLook(operationId: number): ArmedLook | null {
  const a = state.armed;
  if (!a || a.operationId !== operationId || !lookOperationCurrent(operationId) || now() >= a.expiresAt) return null;
  if (expiry) { clearTimeout(expiry); expiry = null; }
  set({ phase: 'sending', armed: null, detail: null });
  return a;
}
/** "Screen or camera?": TAI asked; nothing is selected or captured. The owner's next turn answers it (or not) within a minute. */
export const LOOK_CLARIFY_TTL_MS = 60_000;
let clarifyUntil = 0;
export function askLookSource(): number {
  const operationId = replaceOperation();
  clarifyUntil = now() + LOOK_CLARIFY_TTL_MS;
  set({ ...idle(), operationId, phase: 'clarifying' });
  schedule(now() + LOOK_CLARIFY_TTL_MS, () => { if (state.phase === 'clarifying' && state.operationId === operationId) set({ ...idle(), operationId }); });
  return operationId;
}
/** Whether TAI is waiting for "screen" or "camera" (no side effects). */
export const lookClarifying = () => state.phase === 'clarifying' && lookOperationCurrent(state.operationId) && now() < clarifyUntil;
/** The owner answered (or moved on): leave the clarification without capturing anything. */
export function endLookClarification() { if (state.phase === 'clarifying') { if (expiry) { clearTimeout(expiry); expiry = null; } set({ ...idle(), operationId: state.operationId }); } }
/** The retention observer reports what happened to the owner's "Save image with conversation" choice for this frame. */
export function setLookRetention(sha256: string, retention: LookRetention) {
  const ev = state.evidence;
  if (ev && ev.capture.sha256 === sha256) set({ evidence: { ...ev, retention } });
}

const emit = () => { for (const fn of listeners) { try { fn(state); } catch { /* a listener never breaks the look */ } } };
function set(patch: Partial<LookState>) { state = { ...state, ...patch, at: now() }; emit(); }
function schedule(at: number, fn: () => void) {
  if (expiry) clearTimeout(expiry);
  expiry = setTimeout(fn, Math.max(0, at - now()));
  (expiry as { unref?: () => void }).unref?.();
}

export const lookState = () => state;
export function subscribeLook(fn: (s: LookState) => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
/** Phases before a capture exists: the owner is choosing a source; the capture call is in flight; or it failed. */
export function setLookPhase(phase: 'idle' | 'selecting' | 'capturing' | 'refused' | 'failed', patch: { source?: LookSource | null; detail?: string | null } = {}, operationId?: number) {
  if (operationId !== undefined && !lookOperationCurrent(operationId)) return;
  if (phase === 'selecting' || phase === 'capturing') dropEvidence();
  set({ phase, ...('source' in patch ? { source: patch.source ?? null } : {}), detail: patch.detail ?? null, ...(phase === 'selecting' || phase === 'capturing' ? { receipt: null } : {}) });
}
/** A capture came back: the owner inspects the exact frame before anything else happens. */
export function showCapture(capture: LookCapture, opts: { targetLabel?: string; operationId?: number } = {}) {
  if ((opts.operationId !== undefined && !lookOperationCurrent(opts.operationId)) || capture.expiresAt <= now()) {
    void discardCapture(capture.imageRef).catch(() => undefined); return false;
  }
  const operationId = opts.operationId ?? replaceOperation();
  dropEvidence();
  set({ operationId, phase: 'confirming', source: capture.source, armed: null, receipt: null, detail: null,
    evidence: { capture, targetLabel: opts.targetLabel, question: null, confirmedAt: null, answer: null, receipt: null, generation: null, capturedAt: now(), retain: false, retention: null } });
  schedule(capture.expiresAt, () => { if (state.phase === 'confirming' && state.evidence?.capture === capture) discardLook('expired'); });
  return true;
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/**
 * "Show TAI this image": verify that the preview the page holds hashes to what the launcher holds, bind the slot to that
 * hash, then arm the look for one turn. With a question, only that exact question takes it; without, the next owner
 * turn (typed or spoken) does. Fails closed: a mismatch or expiry discards the capture.
 */
export async function confirmLook(opts: { question?: string; retain?: boolean; accept?: (userText: string) => boolean; note?: string } = {}, confirm = (imageRef: string, sha256: string) => launcherPost<{ ok: true; confirmed: true }>('/tai/local/vision/confirm', { imageRef, sha256 })): Promise<ArmedLook> {
  const ev = state.evidence;
  if (state.phase !== 'confirming' || !ev) throw new Error('There is no capture waiting for your confirmation.');
  const operationId = state.operationId;
  if (confirming === operationId) throw new Error('That confirmation is already in progress. You can still discard it.');
  confirming = operationId;
  const capture = ev.capture;
  const current = () => lookOperationCurrent(operationId) && state.evidence?.capture === capture && state.phase === 'confirming' && now() < capture.expiresAt;
  let shown: string;
  try { shown = await previewSha256(capture.preview); } catch (e) { if (current()) discardLook('preview-missing'); throw e; }
  if (!current()) throw new Error('That capture expired or was cancelled; nothing was shown to TIA.');
  if (shown !== capture.sha256) { discardLook('preview-mismatch'); throw new Error('The image shown here does not match the capture; it was discarded and nothing was shown to TIA.'); }
  try { await confirm(capture.imageRef, shown); }
  catch (e) { if (current()) { dropEvidence(); set({ phase: 'refused', armed: null, detail: String((e as Error)?.message ?? e) }); } throw e; }
  if (!current()) { void discardCapture(capture.imageRef).catch(() => undefined); throw new Error('That capture was replaced, expired or discarded while you confirmed it; nothing was shown to TIA.'); }
  const armed: ArmedLook = { operationId, capture, question: opts.question?.trim() || null, targetLabel: ev.targetLabel, armedAt: now(), expiresAt: Math.min(capture.expiresAt, now() + LOOK_TTL_MS), capturedAt: ev.capturedAt, retain: opts.retain === true, ...(opts.accept ? { accept: opts.accept } : {}), ...(opts.note ? { note: opts.note.slice(0, 900) } : {}), ...(state.subject ? { subject: state.subject } : {}) };
  schedule(armed.expiresAt, () => { if (state.armed === armed) discardLook('expired'); });
  set({ phase: 'armed', armed, evidence: { ...ev, question: armed.question, confirmedAt: now(), retain: armed.retain } });
  return armed;
}
/** Whether this owner turn would take the armed look (no side effects). */
export function lookFor(userText: string): ArmedLook | null {
  const a = state.armed;
  if (!a || !lookOperationCurrent(a.operationId) || now() >= a.expiresAt) return null;
  if (a.question) return norm(a.question) !== norm(userText) ? null : a;
  return a.accept && !a.accept(userText) ? null : a;
}
/** Take the armed look for this turn: single use, so the next turn has no image. */
export function takeLook(userText: string): ArmedLook | null {
  const a = lookFor(userText);
  if (!a) return null;
  if (expiry) { clearTimeout(expiry); expiry = null; }
  set({ phase: 'sending', armed: null, detail: null });
  return a;
}
/** The worker reported the decoded image in its context (examining), then the first visible text (responding). */
export function lookProgress(phase: 'examining' | 'responding', operationId = state.operationId) { if (lookOperationCurrent(operationId) && (state.phase === 'sending' || (state.phase === 'examining' && phase === 'responding'))) set({ phase }); }
/** Scalars about the latest finished look per source, for the Acceptance checks (no pixels, no answer text). */
export interface LookSummary {
  at: number; source: LookSource; outcome: TaiImageReceipt['outcome']; discarded: boolean; fixture: boolean;
  width: number | null; height: number | null; sourceWidth: number | null; sourceHeight: number | null; tokens: number | null;
  captureMs: number | null; prepMs: number | null; modelId: string | null; runtimeVersion: string | null; configSha256: string | null; answerChars: number;
}
const lastLooks: Partial<Record<LookSource, LookSummary>> = {};
export const lastLookSummary = (source: LookSource): LookSummary | null => lastLooks[source] ?? null;

/** Qwen's answer (or refusal) for the look it took. The answer and receipt join the transient Vision Evidence. */
export function finishLook(outcome: TaiImageReceipt['outcome'], receipt: TaiImageReceipt, detail: string | null = null, extra: { answer?: string; generation?: LookEvidence['generation']; operationId?: number } = {}) {
  if (extra.operationId !== undefined && !lookOperationCurrent(extra.operationId)) return;
  const evidence = state.evidence ? { ...state.evidence, receipt, answer: extra.answer ?? state.evidence.answer, generation: extra.generation ?? state.evidence.generation } : null;
  const g = evidence?.generation ?? null;
  lastLooks[receipt.source] = { at: now(), source: receipt.source, outcome, discarded: receipt.discarded, fixture: evidence?.capture.fixture === true,
    width: receipt.width ?? null, height: receipt.height ?? null, sourceWidth: receipt.sourceWidth ?? null, sourceHeight: receipt.sourceHeight ?? null, tokens: receipt.tokens ?? null,
    captureMs: receipt.captureMs ?? null, prepMs: receipt.prepMs ?? null, modelId: g?.modelId ?? null, runtimeVersion: g?.runtimeVersion ?? null,
    configSha256: g?.configSha256 ?? null, answerChars: (extra.answer ?? evidence?.answer ?? '').length };
  set({ phase: outcome === 'answered' ? 'answered' : outcome === 'cancelled' ? 'cancelled' : outcome === 'failed' ? 'failed' : 'refused', receipt, detail, evidence });
}
function dropEvidence() {
  const ev = state.evidence;
  if (ev && (state.phase === 'confirming' || state.phase === 'armed')) void discardCapture(ev.capture.imageRef).catch(() => undefined);
}
/**
 * Discard: the launcher zeroes an unused slot; the preview leaves memory. Used by the owner, on expiry, when the
 * session ends, when the option changes, when Test Lab closes, and whenever the preview cannot be trusted.
 */
export function discardLook(reason: 'owner' | 'expired' | 'session-ended' | 'mode-changed' | 'left-test-lab' | 'surface-changed' | 'preview-mismatch' | 'preview-missing' = 'owner') {
  if (expiry) { clearTimeout(expiry); expiry = null; }
  const pending = ['capturing', 'sending', 'examining', 'responding'].includes(state.phase);
  const had = state.phase !== 'idle' && state.phase !== 'clarifying';   // a question with nothing selected discards nothing
  const operationId = replaceOperation();
  set({ ...idle(), operationId, phase: had ? 'discarded' : 'idle', detail: had ? (pending ? 'Look cancelled; late results will be ignored. Backend cancellation requested; completion is not yet verified.' : `Image discarded (${reason.replace(/-/g, ' ')}).`) : null });
}
/** TAI's vision stage for a look phase (the host passes it to the companion; same strings as the Event Horizon's).
 *  Sending is still "holding": Qwen has not received the frame yet. */
export type LookVisionStage = 'none' | 'requested' | 'selecting' | 'capturing' | 'holding' | 'armed' | 'sending' | 'examining' | 'responding' | 'done' | 'refused' | 'cancelled' | 'failed';
const VISION_STAGE: Readonly<Record<LookPhase, LookVisionStage>> = {
  idle: 'none', clarifying: 'none', requested: 'requested', selecting: 'selecting', capturing: 'capturing', confirming: 'holding', armed: 'armed', sending: 'sending',
  examining: 'examining', responding: 'responding', answered: 'done', refused: 'refused', failed: 'failed', cancelled: 'cancelled', discarded: 'cancelled',
};
const VISION_NOTE: Partial<Record<LookPhase, string>> = {
  confirming: 'One capture came back; waiting for you to show it to TIA or discard it', examining: 'Local Qwen received the approved image',
  answered: 'TIA answered; the image is discarded', refused: 'The look was refused; nothing was shown to the model', failed: 'The look failed; nothing was kept',
  cancelled: 'The look was cancelled', discarded: 'The capture was discarded unseen',
};
/** What TAI's companion shows for the current look: kind, stage and a reaction-log note. Pure. */
export type LookVisionKind = LookSource | 'desk';
export function lookVision(s: Pick<LookState, 'source' | 'phase'> & { subject?: LookSubject }): { kind: LookVisionKind | null; stage: LookVisionStage; note: string | null } {
  const kind: LookVisionKind | null = s.source === 'camera' && s.subject === 'desk' ? 'desk' : s.source;
  return { kind, stage: s.source ? VISION_STAGE[s.phase] : 'none', note: VISION_NOTE[s.phase] ?? null };
}

/** Tests only. */
export function resetLookForTests(clock?: () => number) {
  if (expiry) clearTimeout(expiry);
  expiry = null; now = clock ?? (() => Date.now()); listeners.clear(); order = null;
  operation.abort(); operation = new AbortController(); confirming = null; readiness = null; surface = null;
  delete lastLooks.camera; delete lastLooks.screen;
  state = idle();
}

/** The instruction Qwen receives on a look turn only (appended to its one system message). */
export function lookInstruction(look: ArmedLook): string {
  const desk = look.subject === 'desk' && look.capture.source === 'camera';
  const what = desk ? `one still of Ty's desk${look.targetLabel ? ` from "${look.targetLabel}"` : ''}` : look.capture.source === 'camera' ? 'one camera still Ty just took for you' : look.capture.source === 'given' ? 'one picture Ty gave you to look at' : `one capture of ${look.targetLabel ? `"${look.targetLabel}"` : 'the window or display Ty chose'}`;
  return [
    `LOOK (this reply only): Ty approved ${what}; it is attached to their latest message. You can see that single image now. You could not see before it, and it is discarded after this reply, so do not offer to keep watching.`,
    'Describe only what is actually visible. If something is unclear, small, cut off or ambiguous, say you are not sure rather than guess. Never invent objects, text or details.',
    desk
      ? 'For a desk: list the objects, papers and devices you can actually see on the desk surface and roughly where they are (front, back, left, right). Read printed or handwritten text only where it is legible, and say when it is not. If Ty asked about something specific, answer that first. Do not identify people or guess personal traits from hands or reflections.'
      : look.capture.source === 'screen'
      ? 'For a screen: name concrete visible problems (text clipped or cut off, content overflowing its box or the window, overlapping elements, misalignment, uneven spacing, unreadable contrast) and where they are. Use two labelled parts: "What I can see" (visible evidence only) and "Possible causes" (your guesses, marked as guesses). If nothing looks wrong, say so.'
      : look.capture.source === 'given'
      ? 'For a picture Ty gave you: answer his question about it from what is visible. Read text in it only where it is legible. Do not identify people or guess their age, ethnicity, health or other personal traits.'
      : 'For a camera still: say what Ty appears to be holding or showing and how sure you are. Do not identify people or guess their age, ethnicity, health or other personal traits.',
    ...(look.note ? [look.note] : []),
  ].join('\n');
}

/** A truthful host sentence when a look could not be shown to Qwen (spoken as TAI's reply; never a model answer). */
export function lookRefusalText(code: string, message: string): { outcome: TaiImageReceipt['outcome']; text: string } {
  if (code === 'blank-image') return { outcome: 'blank-image', text: "I couldn't see anything: the capture came back blank, so it wasn't shown to me. Check the camera or the window you chose and try Look again." };
  if (code === 'image-expired') return { outcome: 'expired', text: 'That capture expired before I could look at it, so it was discarded unseen. Take a new one with Look.' };
  if (code === 'image-not-confirmed' || code === 'image-mismatch') return { outcome: 'refused', text: "I didn't look: that image wasn't the one you confirmed, so it was discarded unseen. Take a new one with Look." };
  if (code === 'vision-not-ready') return { outcome: 'refused', text: "I can't look yet: my local model hasn't passed its vision readiness check. Nothing was shown to me." };
  // v6.8.5.3 Gate E reissue: still busy after the bounded wait for a previous request (never queued, never answered).
  if (code === 'busy') return { outcome: 'failed', text: "I couldn't look yet: my local model was still finishing the previous request, so this image wasn't processed and nothing was kept. Ask me again in a moment." };
  if (code === 'memory-budget') return { outcome: 'refused', text: "I couldn't look: there wasn't enough free memory for the image, so it wasn't processed. Try again with fewer apps open." };
  return { outcome: 'failed', text: `I couldn't look at that capture (${message.slice(0, 140)}). Nothing was kept.` };
}
