/**
 * LocAI v6.8.6.3 Stage 2 Gate D0 (audit A02) — ONE ingress boundary for every launcher route.
 *
 * Before this, only /governor/* and /tai/* (locai-local-services.mjs guardRequest) checked who was asking; the other
 * launcher routes (/status, /launch/*, /repo/*, /heal/*, /workspace/*, /bench/*, /dependency/*, /source/*, GitHub)
 * answered any request that reached 127.0.0.1:8890, and /bench/input read any text file in the LocAI tree.
 *
 * Every request now passes, before any route runs:
 *   1. Host is a loopback name, on the launcher's port or none          (defeats DNS rebinding)
 *   2. Origin, when present, is a loopback origin; "null" is refused     (defeats cross-site pages)
 *   3. No remote-forwarding marker: Tailscale identity/funnel headers, Forwarded, or an X-Forwarded-For/-Host that is not
 *      loopback. The local launcher is never reached remotely. Remote TAI has its own listener (scripts/remote/), and a
 *      forwarded request is never treated as the owner at the Mac, whatever identity it claims.
 *   4. The LocAI client credential `X-LocAI-Client: locai-app` (forces a CORS preflight, which is never approved)
 *   5. OPTIONS (a CORS preflight) is refused with no CORS headers.
 * Each route's own stricter checks (guardRequest, POST-only, body caps, owner approvals) still run afterwards.
 *
 * The client credential is not a secret: any local process running as the owner can send it, and that is the existing
 * trust model (such a process can already read ~/ itself). What it guarantees is that a web page, a rebinding hostname
 * or a forwarded remote request cannot use the launcher.
 */
import { realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

export const LOOPBACK_NAMES = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
export const CLIENT_HEADER = 'x-locai-client';
export const CLIENT_VALUE = 'locai-app';
/** Headers that mean "this came through a proxy from somewhere else". Lower-case. */
const REMOTE_MARKERS = ['tailscale-user-login', 'tailscale-user-name', 'tailscale-user-profile-pic', 'tailscale-funnel-request', 'tailscale-headers-info', 'forwarded'];

const hostOf = (h) => { const s = String(h ?? '').trim().toLowerCase(); const m = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(s); return m ? { name: m[1], port: m[2] ? Number(m[2]) : null } : null; };
const loopbackAddr = (v) => { const s = String(v).trim().toLowerCase().replace(/^\[|\]$/g, ''); return s === '127.0.0.1' || s === '::1' || s === 'localhost' || s.startsWith('127.') || s === '::ffff:127.0.0.1'; };

/** The decision for one request. `port` is the launcher's own port. Never throws. */
export function ingressDecision(req, { port } = {}) {
  const h = req?.headers ?? {};
  if (req?.method === 'OPTIONS') return refuse(403, 'cors-preflight', 'Cross-origin requests are not accepted.');
  const host = hostOf(h.host);
  if (!host || !LOOPBACK_NAMES.has(host.name)) return refuse(403, 'host', 'The launcher answers loopback hosts only.');
  if (port != null && host.port != null && host.port !== port) return refuse(403, 'host-port', 'Unexpected Host port.');
  if (h.origin !== undefined) {
    if (String(h.origin) === 'null') return refuse(403, 'origin', 'Opaque origins are refused.');
    let o; try { o = new URL(String(h.origin)); } catch { return refuse(403, 'origin', 'Malformed Origin.'); }
    if (!LOOPBACK_NAMES.has(o.hostname.toLowerCase()) && o.hostname !== '[::1]') return refuse(403, 'origin', 'Cross-site request refused.');
  }
  for (const k of REMOTE_MARKERS) if (h[k] !== undefined) return refuse(403, 'forwarded', 'Forwarded or remote requests never reach the local launcher.');
  for (const k of ['x-forwarded-for', 'x-real-ip']) if (h[k] !== undefined && !String(h[k]).split(',').every(loopbackAddr)) return refuse(403, 'forwarded', 'Forwarded or remote requests never reach the local launcher.');
  if (h['x-forwarded-host'] !== undefined) { const f = hostOf(String(h['x-forwarded-host']).split(',')[0]); if (!f || !LOOPBACK_NAMES.has(f.name)) return refuse(403, 'forwarded', 'Forwarded or remote requests never reach the local launcher.'); }
  if (h[CLIENT_HEADER] !== CLIENT_VALUE) return refuse(403, 'client', 'Missing LocAI client credential.');
  return { ok: true, origin: 'local' };
}
const refuse = (code, reason, error) => ({ ok: false, code, reason, error });

/* ── /bench/input: approved inputs only ───────────────────────────────────────────────────────────────────────────
   The Bench reads back a build plan it staged (`/bench/intake` writes `.locai/bench-inputs/<role>-<sha>-<name>`) or a
   committed build-contract document. Nothing else: not `.locai/` stores (tokens, consents, transcripts), not source,
   not `~`. The real path must stay inside an approved root (a symlink cannot escape), be a regular file, be text by
   extension, and be at most 4 MB. */
export const BENCH_INPUT_ROOTS = Object.freeze(['.locai/bench-inputs', 'docs/build-contract']);
const TEXT_EXT = /\.(md|txt|json)$/i;
export function benchInputPath(selfRoot, requested) {
  const want = String(requested ?? '');
  if (!want || want.includes('\0') || isAbsolute(want)) return { ok: false, code: 400, error: 'Bench inputs are named relative to the LocAI tree.' };
  const abs = resolve(selfRoot, want);
  if (!TEXT_EXT.test(abs)) return { ok: false, code: 400, error: 'Bench inputs are text documents (.md, .txt, .json).' };
  let real, rootReal;
  try { real = realpathSync(abs); } catch { return { ok: false, code: 404, error: 'No approved Bench input at that path.' }; }
  for (const r of BENCH_INPUT_ROOTS) {
    try { rootReal = realpathSync(resolve(selfRoot, r)); } catch { continue; }
    const rel = relative(rootReal, real);
    if (rel && !rel.startsWith('..') && !isAbsolute(rel) && !rel.split(sep).includes('..')) {
      const st = statSync(real);
      if (!st.isFile()) return { ok: false, code: 404, error: 'No approved Bench input at that path.' };
      if (st.size > 4 * 1024 * 1024) return { ok: false, code: 413, error: 'That Bench input is too large to read as text.' };
      return { ok: true, path: real };
    }
  }
  return { ok: false, code: 403, error: 'Only staged Bench inputs and build-contract documents can be read.' };
}
