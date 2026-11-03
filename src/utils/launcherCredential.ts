// ── launcherCredential.ts (v6.8.6.3 Stage 2 Gate D0, audit A02) ──────────────────────────────────────────────────────
// The launcher now refuses any request without the LocAI client credential (`X-LocAI-Client: locai-app`), on every
// route. Newer callers (TAI, Governor) already send it; older ones (/status, /launch, /repo, /bench, /heal, /workspace,
// /dependency, /source) did not. This adds it to same-origin `/launcher/…` requests only — never to a provider or any
// other host — once, at app start. It grants nothing a page on another origin could use: such a page cannot read the
// response, and the header forces a CORS preflight the launcher never approves.
const HEADER = 'X-LocAI-Client', VALUE = 'locai-app';

export function isLauncherUrl(input: RequestInfo | URL, base = globalThis.location?.href ?? 'http://localhost/'): boolean {
  try {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(raw, base), here = new URL(base);
    return u.origin === here.origin && (u.pathname === '/launcher' || u.pathname.startsWith('/launcher/'));
  } catch { return false; }
}

let installed = false;
export function installLauncherCredential(target: { fetch: typeof fetch } = globalThis): void {
  if (installed) return; installed = true;
  const original = target.fetch.bind(target);
  target.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (!isLauncherUrl(input)) return original(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (!headers.has(HEADER)) headers.set(HEADER, VALUE);
    return original(input, { ...init, headers });
  }) as typeof fetch;
}
