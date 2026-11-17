// ── scripts/tai-native/capture-shield.mjs (v6.8.7.1 D6) — lock the Gallery before TAI captures the screen ──
//
// Before any screen or window capture for TAI (LocAI Senses look of a screen, Hands inspect/interpret/verify — whose
// window capture is a display capture cropped to the window since v6.8.7 R3), the launcher asks the open LocAI app to
// lock the Gallery and waits up to 500 ms for it to confirm. If the app's last report was "Gallery open and unlocked"
// and no confirmation arrives, the capture is refused with that reason (GALLERY_OPEN_UNLOCKED). Nothing is captured
// and nothing about the Gallery's contents ever reaches the launcher: the app reports two booleans.
//
//   GET  /tai/native/gallery-shield/poll   the app's long poll (25 s): { lock: <id> } when a capture wants the lock,
//                                          { release: <id> } when that capture has finished (no PIN: images come back)
//   POST /tai/native/gallery-shield/state  { open, unlocked, ack? }: the app's state, and the lock confirmation
//
// Events (stable names for v6.8.7.2): gallery.shield.locked, gallery.shield.refused, gallery.shield.unconfirmed,
// gallery.shield.released.

export const SHIELD_WAIT_MS = 500;
export const SHIELD_POLL_MS = 25_000;
export const SHIELD_REFUSAL = 'The Gallery is open and unlocked, and LocAI could not lock it before the capture. Nothing was captured.';

/** Which native calls capture the screen or a window. Camera looks and every read of data are not captures. */
export function isScreenCapture(module, op, args = {}) {
  if (module === 'imageSource' && op === 'look') return args?.source !== 'camera';
  if (module === 'hands' && (op === 'inspect' || op === 'interpret' || op === 'verify')) return true;
  return false;
}

export function createCaptureShield({ waitMs = SHIELD_WAIT_MS, pollMs = SHIELD_POLL_MS, now = Date.now, onEvent = () => {} } = {}) {
  let state = { open: false, unlocked: false, at: null };
  let seq = 0;
  const pollers = new Set();          // app long polls waiting for a lock request
  const acks = new Map();             // lock id → resolve
  let pendingLock = null;             // a lock asked while no poll was open; delivered to the next poll
  let pendingRelease = null;          // a capture that finished while no poll was open

  function report({ open, unlocked, ack } = {}) {
    state = { open: open === true, unlocked: unlocked === true, at: now() };
    if (typeof ack === 'number' && acks.has(ack)) { acks.get(ack)(true); acks.delete(ack); }
    return { ok: true };
  }

  /** `holdMs` (R4): how long this poll may be held; 0 answers at once (the page asks again shortly). */
  function poll(signal, holdMs = pollMs) {
    if (pendingLock !== null) { const id = pendingLock; pendingLock = null; return Promise.resolve({ lock: id }); }
    if (pendingRelease !== null) { const id = pendingRelease; pendingRelease = null; return Promise.resolve({ lock: null, release: id }); }
    if (!(holdMs > 0)) return Promise.resolve({ lock: null });
    return new Promise((resolve) => {
      const entry = { resolve: (v) => { clearTimeout(timer); pollers.delete(entry); resolve(v); } };
      const timer = setTimeout(() => entry.resolve({ lock: null }), Math.min(pollMs, holdMs));
      pollers.add(entry);
      signal?.addEventListener?.('abort', () => entry.resolve({ lock: null }), { once: true });
    });
  }

  /** Ask the app to lock, wait up to waitMs. Resolves { ok, confirmed, code?, error? }. */
  async function beforeCapture({ purpose = 'capture' } = {}) {
    const id = ++seq;
    const confirmed = new Promise((resolve) => {
      acks.set(id, resolve);
      setTimeout(() => { if (acks.has(id)) { acks.delete(id); resolve(false); } }, waitMs);
    });
    if (pollers.size) for (const p of [...pollers]) p.resolve({ lock: id });
    else pendingLock = id;
    const ok = await confirmed;
    if (pendingLock === id) pendingLock = null;
    if (ok) { onEvent('gallery.shield.locked', { purpose }); return { ok: true, confirmed: true, id }; }
    if (state.open && state.unlocked) {
      onEvent('gallery.shield.refused', { purpose });
      return { ok: false, confirmed: false, id, code: 'GALLERY_OPEN_UNLOCKED', error: SHIELD_REFUSAL };
    }
    onEvent('gallery.shield.unconfirmed', { purpose, lastOpen: state.open, lastUnlocked: state.unlocked });
    return { ok: true, confirmed: false, id };
  }

  /** The capture is over (done, failed or cancelled). With no PIN set the app shows the Gallery again; a PIN keeps it locked. */
  function afterCapture(id) {
    if (typeof id !== 'number') return;
    if (pollers.size) for (const p of [...pollers]) p.resolve({ lock: null, release: id });
    else pendingRelease = id;
    onEvent('gallery.shield.released', {});
  }

  return { report, poll, beforeCapture, afterCapture, state: () => ({ ...state }) };
}
