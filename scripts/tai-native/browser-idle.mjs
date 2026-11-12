// ── scripts/tai-native/browser-idle.mjs (v6.8.7.1.1) — LocAI Browser quits when nobody uses it ──
//
// LocAI Browser quits after 60 seconds with no task and no open page in use: no browser call from LocAI, nobody watching
// its live frames, no owner click or key in its window, and no call in flight. It relaunches on demand (the next browser
// call starts it, as at first use). Also counts the owner-input events the launcher received from it (takeover probe).
export const BROWSER_IDLE_QUIT_MS = 60_000;

export function createBrowserIdle({ supervisor, idleMs = BROWSER_IDLE_QUIT_MS, now = () => Date.now(), log = () => {}, onQuit = () => {}, checkEveryMs = Math.min(10_000, Math.max(50, Math.floor(idleMs / 4))) } = {}) {
  let lastUse = now(), ownerInputsReceived = 0, quits = 0, quitting = false;
  const touch = () => { lastUse = now(); };
  const off = supervisor.onEvent((e) => {
    if (e?.app !== 'browser') return;
    if (e.event?.type === 'owner-input') ownerInputsReceived++;
    touch();   // a click, a key, a refusal or a page event: the page is in use
  });
  async function check() {
    if (quitting) return false;
    const st = supervisor.status().apps.browser;
    if (!st || st.state !== 'ready' || (st.inFlight ?? 0) > 0) { if ((st?.inFlight ?? 0) > 0) touch(); return false; }
    if (now() - lastUse < idleMs) return false;
    quitting = true;
    try {
      log(`[tai-native] LocAI Browser unused for ${Math.round(idleMs / 1000)} s: quitting (it starts again when needed)`);
      onQuit();
      await supervisor.stop('browser');
      quits++;
      return true;
    } catch { return false; } finally { quitting = false; touch(); }
  }
  const timer = setInterval(() => { void check(); }, checkEveryMs);
  timer.unref?.();
  return {
    touch, check,
    status: () => ({ idleMs, unusedForMs: now() - lastUse, ownerInputsReceived, quits }),
    dispose: () => { clearInterval(timer); off?.(); },
  };
}
