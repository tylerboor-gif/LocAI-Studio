// v6.8.7.3 pickup-a — shared by the routing, private-cloud and barge-in probes. Loopback to the running LocAI launcher
// only; fixed prompts only; numbers, codes and (on failure) one scrubbed line. Nothing the owner says is kept.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LAUNCHER } from './launcher-client.mjs';

const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
export const median = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
/** The first line of an error, short (the kit scrubs it again before it is written). */
export const firstLine = (s) => String(s ?? '').split('\n').map(x => x.trim()).find(Boolean)?.slice(0, 200) ?? '';
const upper = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'UNKNOWN';
export const codeOf = (prefix, s) => `${prefix}_${upper(s)}`;

/**
 * One LocAI Senses call through the launcher (POST /tai/native/invoke, NDJSON), read as it streams so the time to the
 * first streamed chunk is the time a caller would see first words. Returns { ok, result, code, message, firstChunkMs,
 * totalMs, notRunning }.
 */
export async function senses(ctx, module, op, args = {}, { deadlineMs = 60000, app = 'senses', signal, /** v6.8.8.8 s4 (R2): each streamed chunk, as it comes */ onChunk } = {}) {
  const f = ctx.fetchImpl ?? fetch, t0 = performance.now();
  let firstChunkMs = null;
  try {
    const r = await f(`${LAUNCHER}/tai/native/invoke`, { method: 'POST', headers: H, body: JSON.stringify({ app, module, op, args, deadlineMs }), signal: signal ?? AbortSignal.timeout(deadlineMs + 5000), redirect: 'error' });
    if (!r.ok) { const b = await r.json().catch(() => ({})); return { ok: false, code: String(b.code ?? `http-${r.status}`), message: firstLine(b.error), totalMs: Math.round(performance.now() - t0) }; }
    let last = null, buf = '';
    const take = (line) => { if (!line.trim()) return; const frame = JSON.parse(line); if (frame.t === 'stream') { if (firstChunkMs == null) firstChunkMs = Math.round(performance.now() - t0); try { onChunk?.(frame.chunk); } catch { /* the caller's own fault never breaks the read */ } } if (frame.t === 'result' || frame.t === 'error') last = frame; };
    const reader = r.body?.getReader?.();
    if (reader) {
      const dec = new TextDecoder();
      for (;;) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { take(buf.slice(0, i)); buf = buf.slice(i + 1); } }
      take(buf);
    } else for (const line of (await r.text()).split('\n')) take(line);
    const totalMs = Math.round(performance.now() - t0);
    if (last?.t === 'result') return { ok: true, result: last.result ?? {}, firstChunkMs, totalMs };
    return { ok: false, code: String(last?.code ?? 'no-result'), message: firstLine(last?.message), firstChunkMs, totalMs };
  } catch (e) {
    const code = e?.cause?.code ?? e?.code;
    return { ok: false, notRunning: code === 'ECONNREFUSED', code: e?.name === 'TimeoutError' ? 'timeout' : 'request-failed', message: firstLine(e?.message), totalMs: Math.round(performance.now() - t0) };
  }
}

/** Apple's on-device model is answering on this Mac (or the probe says why not). */
export async function appleReady(ctx) {
  const a = await senses(ctx, 'appleModel', 'availability', {}, { deadlineMs: 15000 });
  if (a.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!a.ok) return { status: 'fail', code: codeOf('AVAILABILITY', a.code), detail: { error: a.message } };
  if (a.result.state !== 'available') return { status: 'not-run', code: 'AFM_UNAVAILABLE' };
  return null;
}

/** The launcher's own fetch for the app's TypeScript: `/launcher/...` → the running launcher, with the LocAI client header. */
export function launcherFetch(ctx) {
  const f = ctx.fetchImpl ?? fetch;
  return (input, init = {}) => {
    const u = String(input instanceof Request ? input.url : input);
    const url = u.startsWith('/launcher/') ? LAUNCHER + u.slice('/launcher'.length) : u;
    if (!url.startsWith(LAUNCHER)) return Promise.reject(new Error('the probe harness only reaches the loopback launcher'));
    return f(url, { ...init, headers: { ...Object.fromEntries(new Headers(init.headers ?? {})), 'x-locai-client': 'locai-app' } });
  };
}

/**
 * Bundles the app's own TypeScript (esbuild, a dev dependency, the way scripts/run-bundled-test.mjs bundles tests) and
 * imports it, so a probe runs production code against the running LocAI. `exportsTs` is the entry's source.
 */
export async function bundleApp(root, exportsTs, name = 'app') {
  const esbuild = await import('esbuild');
  const dir = mkdtempSync(join(tmpdir(), `locai-probe-${name}-`)), out = join(dir, `${name}.mjs`);
  try {
    await esbuild.build({ stdin: { contents: exportsTs, resolveDir: root, loader: 'ts', sourcefile: `${name}-entry.ts` }, bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'silent',
      loader: { '.css': 'empty', '.woff': 'empty', '.woff2': 'empty', '.ttf': 'empty' }, define: { 'import.meta.env': '{}' },
      banner: { js: "import { createRequire as __locaiCreateRequire } from 'node:module'; const require = __locaiCreateRequire(import.meta.url);" },
      // Vite's `?url` asset imports (the PDF worker) are never loaded here; they compile to a placeholder, as in the test runner.
      plugins: [{ name: 'vite-url-assets', setup(b) { b.onResolve({ filter: /\?url$/ }, a => ({ path: a.path, namespace: 'vite-url-asset' })); b.onLoad({ filter: /.*/, namespace: 'vite-url-asset' }, () => ({ contents: 'export default "about:blank";', loader: 'js' })); } }] });
    return await import(pathToFileURL(out).href);
  } finally { setTimeout(() => rmSync(dir, { recursive: true, force: true }), 1000).unref?.(); }
}

/** The router's schema and instructions, from src/utils/tai/router/intents.ts (the app's own copy). */
/** v6.8.7.4 (grid question 8): the light turn's instructions as TAI's Apple brain gets them, from src/utils/tai/persona.ts
 *  (the compact rendering, the owner's default style), so no probe carries its own copy of TAI's identity. */
export const lightInstructions = async (root) => (await bundleApp(root, "import { personaFor } from './src/utils/tai/persona'; import { BRAIN_MANIFESTS } from './src/utils/tai/brains/manifests'; export const LIGHT = personaFor(BRAIN_MANIFESTS['apple-intelligence']).text;", 'light-persona')).LIGHT;
export const routerSpec = async (root) => { const m = await bundleApp(root, "export { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS } from './src/utils/tai/router/intents';", 'router-spec'); return { schema: m.ROUTER_SCHEMA, instructions: m.ROUTER_INSTRUCTIONS }; };

/** Apple's quota state as a small integer: 0 below the limit, 1 approaching it, 2 reached, -1 unknown. */
export const QUOTA_STATE_CODES = Object.freeze({ 'below-limit': 0, 'approaching-limit': 1, 'limit-reached': 2 });
export const quotaStateCode = (s) => QUOTA_STATE_CODES[s] ?? -1;
/** Hours until the quota resets (one decimal), or -1 when Apple gave no date. */
export const resetInHours = (resetAtMs, now = Date.now()) => (Number.isFinite(resetAtMs) ? Math.max(0, Math.round((resetAtMs - now) / 360000) / 10) : -1);
/** Availability as a code: 1 available, 0 unavailable, -1 not reported. */
export const availabilityCode = (a) => (a === 'available' ? 1 : a === 'unavailable' ? 0 : -1);

/**
 * LocAI Voice's event stream (GET /tai/speech/events), read until `close()`. Events are handed to `on` and then dropped:
 * the owner's words in partials and finals are never kept. A 409 means a LocAI view is already listening.
 */
export async function speechEvents(ctx, on) {
  const f = ctx.fetchImpl ?? fetch, ac = new AbortController();
  let r;
  try { r = await f(`${LAUNCHER}/tai/speech/events`, { headers: H, signal: ac.signal, redirect: 'error' }); }
  catch (e) { return { ok: false, notRunning: (e?.cause?.code ?? e?.code) === 'ECONNREFUSED', status: 0 }; }
  if (!r.ok) { await r.body?.cancel?.().catch(() => undefined); return { ok: false, status: r.status }; }
  const reader = r.body.getReader(), dec = new TextDecoder();
  const pump = (async () => {
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; try { const e = JSON.parse(line); if (e?.replayed !== true) on(e); } catch { /* a malformed line is skipped */ } }
      }
    } catch { /* closed */ }
  })();
  return { ok: true, close: async () => { ac.abort(); await pump; } };
}
