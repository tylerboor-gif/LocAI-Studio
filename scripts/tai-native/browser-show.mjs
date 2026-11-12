// ── scripts/tai-native/browser-show.mjs (v6.8.7.1 D4) — "Show me": live frames and LocAI-captured evidence ──
//
// Live view: while LocAI Browser has a page open and someone is watching, the launcher asks the app for a live frame
// (JPEG, 640 wide) at most twice a second and keeps only the newest, and only when it differs from the last one. Frames
// live in memory only: never stored, never given to a model.
//
// Evidence: before and after an action and at any claimed outcome, LocAI (never TAI) captures a full-size PNG of the
// page, hashes it (SHA-256) and keeps it in `.locai/tai/evidence/<taskId>/` on this Mac (git-ignored; 30-day retention,
// 500 MB cap, oldest removed first). The Activity entry stores the frame id, hash, time, URL and title.
//
// Telemetry names (v6.8.7.2): browser.frame.live, browser.frame.evidence.
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const LIVE_PERIOD_MS = 500;            // at most 2 frames per second
export const LIVE_IDLE_STOP_MS = 60_000;      // nobody asked for a frame for a minute: stop asking the app
export const EVIDENCE_RETENTION_MS = 30 * 24 * 3600 * 1000;
export const EVIDENCE_CAP_BYTES = 500 * 1024 * 1024;
export const TASK_ID = /^[A-Za-z0-9._-]{1,100}$/;
export const FRAME_ID = /^frame-[0-9a-f]{16}$/;
export const evidenceDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'evidence');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

/** Remove evidence older than the retention, then the oldest until under the cap. Returns counts. */
export function pruneEvidence(dir, { now = Date.now(), retentionMs = EVIDENCE_RETENTION_MS, capBytes = EVIDENCE_CAP_BYTES } = {}) {
  if (!existsSync(dir)) return { removed: 0, bytes: 0 };
  const files = [];
  for (const task of readdirSync(dir)) {
    const td = join(dir, task);
    try { if (!statSync(td).isDirectory()) continue; } catch { continue; }
    for (const f of readdirSync(td)) { try { const st = statSync(join(td, f)); files.push({ path: join(td, f), at: st.mtimeMs, bytes: st.size, task: td }); } catch { /* gone */ } }
  }
  files.sort((a, b) => a.at - b.at);
  let removed = 0, total = files.reduce((n, f) => n + f.bytes, 0);
  for (const f of files) {
    if (now - f.at > retentionMs || total > capBytes) { rmSync(f.path, { force: true }); total -= f.bytes; removed++; }
  }
  for (const task of readdirSync(dir)) { try { const td = join(dir, task); if (statSync(td).isDirectory() && readdirSync(td).length === 0) rmSync(td, { recursive: true, force: true }); } catch { /* gone */ } }
  return { removed, bytes: total };
}

export function createBrowserShow({ supervisor, selfRoot, evidenceDir = evidenceDirFor(selfRoot), now = () => Date.now(), log = () => {}, periodMs = LIVE_PERIOD_MS, idleStopMs = LIVE_IDLE_STOP_MS } = {}) {
  let live = null;                  // { frameId, at, data, width, height, hash, url, title }
  let timer = null, busy = false, lastWanted = 0, frames = 0, snapshots = 0;
  const ready = () => supervisor.status().apps.browser?.state === 'ready';

  async function tick() {
    if (busy) return;
    if (!ready() || now() - lastWanted > idleStopMs) { stop(); return; }
    busy = true;
    try {
      const out = await supervisor.invoke('browser', 'browser', 'snapshot', { purpose: 'live' }, { deadlineMs: 5000, record: false });
      const r = out.result ?? {};
      snapshots++;
      if (r.format === 'jpeg' && typeof r.data === 'string') {
        const hash = sha256(r.data);
        if (hash !== live?.hash) { frames++; live = { frameId: `live-${frames}`, at: now(), data: r.data, width: r.width, height: r.height, hash, url: String(r.url ?? ''), title: String(r.title ?? '') }; }
      }
    } catch (e) { if (e?.code === 'not-open') live = null; }
    finally { busy = false; }
  }
  function start() {
    lastWanted = now();
    if (!timer) { timer = setInterval(() => { void tick(); }, periodMs); timer.unref?.(); void tick(); }
  }
  function stop() { if (timer) clearInterval(timer); timer = null; }
  /** The newest live frame (memory only), and keep the pump alive while someone watches. */
  function frame() { start(); return live ? { frameId: live.frameId, at: live.at, data: live.data, width: live.width, height: live.height, url: live.url, title: live.title, format: 'jpeg' } : null; }

  /** Capture a full-size evidence frame of the page as it is now. LocAI captures it; TAI never authors it. */
  async function capture({ taskId, purpose = 'outcome', step = 0 } = {}) {
    if (!TASK_ID.test(String(taskId ?? ''))) throw Object.assign(new Error('An evidence frame needs a task id.'), { code: 'invalid' });
    const out = await supervisor.invoke('browser', 'browser', 'snapshot', { purpose: 'evidence' }, { deadlineMs: 10000 });
    const r = out.result ?? {};
    const handle = String(r.handle ?? '');
    if (!/^browser-[0-9a-f]{18}\.png$/.test(handle)) throw Object.assign(new Error('LocAI Browser returned no evidence frame.'), { code: 'invalid' });
    const src = join(await supervisor.exchangeDir(), handle);
    let bytes;
    try { bytes = readFileSync(src); } finally { rmSync(src, { force: true }); }
    if (bytes.length < 8 || bytes.subarray(1, 4).toString() !== 'PNG') throw Object.assign(new Error('The evidence frame was not a PNG image.'), { code: 'invalid' });
    const frameId = `frame-${randomBytes(8).toString('hex')}`, hash = sha256(bytes), at = now();
    const dir = join(evidenceDir, taskId);
    mkdirSync(dir, { recursive: true, mode: 0o700 }); try { chmodSync(evidenceDir, 0o700); chmodSync(dir, 0o700); } catch { /* best effort */ }
    writeFileSync(join(dir, `${frameId}.png`), bytes, { mode: 0o600 });
    const pruned = pruneEvidence(evidenceDir, { now: at });
    log(`[tai-native] browser.frame.evidence ${JSON.stringify({ purpose, step, bytes: bytes.length, pruned: pruned.removed })}`);
    return { frameId, sha256: hash, at, purpose, step, url: String(r.url ?? ''), title: String(r.title ?? ''), origin: String(r.origin ?? ''), width: r.width ?? null, height: r.height ?? null, bytes: bytes.length, capturedBy: 'locai' };
  }

  /** Read back one stored evidence frame and check it still matches its hash. */
  function readEvidence(taskId, frameId) {
    if (!TASK_ID.test(String(taskId ?? '')) || !FRAME_ID.test(String(frameId ?? ''))) return null;
    const p = join(evidenceDir, taskId, `${frameId}.png`);
    if (!existsSync(p)) return null;
    const bytes = readFileSync(p);
    return { bytes, sha256: sha256(bytes) };
  }

  return { start, stop, frame, capture, readEvidence, status: () => ({ pumping: !!timer, frames, snapshots, lastFrameAt: live?.at ?? null }) };
}
