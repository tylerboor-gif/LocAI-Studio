// ── utils/galleryLock.ts (v6.8.7.1 D6) — the Gallery PIN: a privacy screen, not encryption ──
//
// 4–8 digits. The app derives a salted PBKDF2-SHA-256 hash with WebCrypto; the launcher keeps only that record
// (`.locai/tai/preferences/gallery-pin.json`). With a PIN set, the Gallery is locked when the app starts, after 10 idle
// minutes, by the Lock button and whenever TIA is about to capture the screen (the capture shield). While locked, the
// Gallery page and every Gallery thumbnail elsewhere (Send To sources, "Recent on this tab") show a locked placeholder.
// Forgotten PIN: `npm run gallery:reset-pin` at the Mac.
//
// Capture shield: the app keeps one long poll open to the launcher; when a screen or window capture for TIA is about to
// run, the launcher asks, the app locks (or, with no PIN, hides the Gallery's images until that capture finishes, then
// shows them again by itself) and confirms. The app reports only two booleans: is the Gallery open, is it unlocked.
import { onCrowded, pollHoldMs, whileOpen, QUICK_POLL_GAP_MS } from './launcherPool';
import { useSyncExternalStore } from 'react';

export const PIN_ITERATIONS = 210_000;
export const IDLE_LOCK_MS = 10 * 60_000;
export const PIN_PATTERN = /^[0-9]{4,8}$/;

export type GalleryLockState = {
  /** A PIN is set on this Mac. */
  configured: boolean;
  /** The Gallery's images are hidden (a PIN lock, or a capture shield with no PIN). */
  locked: boolean;
  /** Hidden by the capture shield without a PIN: "Show again" needs no PIN. */
  shielded: boolean;
  /** The PIN record has been read from the launcher (until then a configured PIN is assumed unknown). */
  loaded: boolean;
};

type PinRecord = { salt: string; hash: string; iterations: number };
let record: PinRecord | null = null;
let state: GalleryLockState = { configured: false, locked: false, shielded: false, loaded: false };
const listeners = new Set<() => void>();
let galleryOpen = 0;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function set(next: Partial<GalleryLockState>) {
  state = { ...state, ...next };
  for (const l of [...listeners]) l();
  void reportState();
}
export const galleryLockState = () => state;
export const subscribeGalleryLock = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useGalleryLock = () => useSyncExternalStore(subscribeGalleryLock, galleryLockState, galleryLockState);
/** True when Gallery images must not be shown anywhere. */
export const galleryHidden = () => state.locked;

const b64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** PBKDF2-SHA-256 through WebCrypto. */
export async function derivePinHash(pin: string, salt: Uint8Array, iterations = PIN_ITERATIONS, subtle: SubtleCrypto = globalThis.crypto.subtle): Promise<string> {
  const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256);
  return b64(bits);
}
/** Constant-time comparison of two base64 strings. */
const sameHash = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

async function launcher(path: string, init?: RequestInit) {
  const r = await fetch(`/launcher${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  const body = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, body };
}

/** Read the PIN record. Locked at app start whenever a PIN is set. */
export async function loadGalleryLock(): Promise<GalleryLockState> {
  try {
    const r = await launcher('/tai/preferences/gallery-pin');
    if (r.ok && r.body?.configured) { record = { salt: r.body.salt, hash: r.body.hash, iterations: r.body.iterations }; set({ configured: true, locked: true, loaded: true }); }
    else { record = null; set({ configured: false, locked: state.shielded, loaded: true }); }
  } catch { set({ loaded: true }); }
  return state;
}

/** Unlock with the PIN. Wrong PIN → false, still locked. */
export async function unlockGallery(pin: string): Promise<boolean> {
  if (!record) { set({ locked: false, shielded: false }); return true; }
  if (!PIN_PATTERN.test(pin)) return false;
  const hash = await derivePinHash(pin, unb64(record.salt), record.iterations);
  if (!sameHash(hash, record.hash)) return false;
  set({ locked: false, shielded: false }); armIdle();
  return true;
}

/** v6.8.8.14 s2 (Gate B1): is this his PIN? For his iPhone's own view of the Gallery: the wall on this Mac stays as it is. */
export async function checkGalleryPin(pin: string): Promise<boolean> {
  if (!record || !PIN_PATTERN.test(pin)) return false;
  return sameHash(await derivePinHash(pin, unb64(record.salt), record.iterations), record.hash);
}

/** Lock now (the Lock button, idle, the capture shield). With no PIN, hides images until "Show again". */
export function lockGallery(reason: 'button' | 'idle' | 'capture' | 'start' = 'button') {
  if (state.configured) set({ locked: true, shielded: false });
  else if (reason === 'capture') set({ locked: true, shielded: true });
}

/** The capture is over. With no PIN set, the Gallery hidden for it comes back by itself; a set PIN keeps it locked. */
export function releaseCaptureShield() { if (state.shielded && !state.configured) set({ locked: false, shielded: false }); }

/** Set or change the PIN. Changing or removing an existing PIN needs the current one. */
export async function setGalleryPin(pin: string, currentPin?: string): Promise<{ ok: boolean; error?: string }> {
  if (!PIN_PATTERN.test(pin)) return { ok: false, error: 'Use 4 to 8 digits.' };
  const currentHash = record && currentPin ? await derivePinHash(currentPin, unb64(record.salt), record.iterations) : undefined;
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const next = { salt: b64(salt), hash: await derivePinHash(pin, salt), iterations: PIN_ITERATIONS };
  const r = await launcher('/tai/preferences/gallery-pin', { method: 'POST', body: JSON.stringify({ action: 'set', record: next, currentHash }) }).catch(() => ({ ok: false, status: 0, body: { error: 'LocAI could not reach its launcher.' } }));
  if (!r.ok) return { ok: false, error: r.body?.error ?? 'The PIN was not saved.' };
  record = next; set({ configured: true, locked: false, shielded: false }); armIdle();
  return { ok: true };
}

export async function removeGalleryPin(currentPin: string): Promise<{ ok: boolean; error?: string }> {
  if (!record) return { ok: true };
  const currentHash = await derivePinHash(currentPin, unb64(record.salt), record.iterations);
  const r = await launcher('/tai/preferences/gallery-pin', { method: 'POST', body: JSON.stringify({ action: 'clear', currentHash }) }).catch(() => ({ ok: false, status: 0, body: { error: 'LocAI could not reach its launcher.' } }));
  if (!r.ok) return { ok: false, error: r.body?.error ?? 'The PIN was not removed.' };
  record = null; set({ configured: false, locked: false, shielded: false });
  return { ok: true };
}

// ── idle lock ───────────────────────────────────────────────────────────────────────────────────────────────────────
function armIdle(ms = IDLE_LOCK_MS) {
  if (idleTimer) clearTimeout(idleTimer);
  if (!state.configured || state.locked) return;
  idleTimer = setTimeout(() => lockGallery('idle'), ms);
}
/** Owner activity resets the 10-minute idle lock. */
export function noteOwnerActivity() { if (state.configured && !state.locked) armIdle(); }

// ── Gallery page presence (reported to the launcher as one boolean) ─────────────────────────────────────────────────
export function galleryPageOpened() { galleryOpen++; void reportState(); return () => { galleryOpen = Math.max(0, galleryOpen - 1); void reportState(); }; }

let lastReported = '';
let shieldRunning = false;
async function reportState(ack?: number) {
  // Only while the capture-shield link to the launcher is live (the running app); a mounted page alone sends nothing.
  if (!shieldRunning) return;
  const body = { open: galleryOpen > 0, unlocked: !state.locked, ...(ack !== undefined ? { ack } : {}) };
  const key = JSON.stringify(body);
  if (ack === undefined && key === lastReported) return;
  lastReported = key;
  try { await fetch('/launcher/tai/native/gallery-shield/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: key }); } catch { /* the launcher may be absent (tests, web preview) */ }
}

// ── capture shield poll ─────────────────────────────────────────────────────────────────────────────────────────────
/** Keep one long poll open; lock and confirm whenever the launcher is about to capture the screen for TIA. */
export function startCaptureShield(signal?: AbortSignal) {
  if (shieldRunning) return;
  shieldRunning = true;
  void reportState();
  void (async () => {
    let backoff = 1000;
    while (!signal?.aborted) {
      try {
        // R4: this poll held one of the page's six connections to the launcher all the time. While a conversation or the
        // Desk Lab holds a stream it now asks without holding (and again a second later), unless the Gallery is open and
        // unlocked: then a capture needs the lock at once, so the poll stays held.
        const exposed = galleryOpen > 0 && !state.locked, hold = exposed ? 25_000 : pollHoldMs(25_000);
        const giveWay = new AbortController(), off = hold && !exposed ? onCrowded(() => giveWay.abort()) : null;
        let r: Response, body: { lock?: number | null; release?: number } | null;
        try {
          [r, body] = await whileOpen('poll', async () => { const r = await fetch(`/launcher/tai/native/gallery-shield/poll${hold ? '' : '?wait=0'}`, { signal: signal ? AbortSignal.any([signal, giveWay.signal]) : giveWay.signal }); return [r, r.ok ? await r.json() : null] as const; });
        } catch (e) { if (giveWay.signal.aborted && !signal?.aborted) continue; throw e; } finally { off?.(); }
        if (!hold && typeof body?.lock !== 'number' && typeof body?.release !== 'number') await new Promise(res => setTimeout(res, QUICK_POLL_GAP_MS));
        if (typeof body?.lock === 'number') { lockGallery('capture'); await reportState(body.lock); }
        if (typeof body?.release === 'number') releaseCaptureShield();
        backoff = 1000;
        if (!r.ok) await new Promise(res => setTimeout(res, backoff = Math.min(backoff * 2, 30_000)));
      } catch { if (signal?.aborted) break; await new Promise(res => setTimeout(res, backoff = Math.min(backoff * 2, 30_000))); }
    }
    shieldRunning = false;
  })();
}

/** Test seam: forget every in-memory state. */
export function resetGalleryLockForTests() { record = null; state = { configured: false, locked: false, shielded: false, loaded: false }; galleryOpen = 0; lastReported = ''; shieldRunning = false; if (idleTimer) clearTimeout(idleTimer); idleTimer = null; }
