// ── resultAssetAuthority.ts (v6.4.3.2 §2.2) ──────────────────────────────────
//
// ONE AUTHORITY FOR GENERATED PROVIDER ASSETS.
//
// v6.4.3 authorized asset downloads by HOSTNAME, from a static list. That list
// named Singapore and Beijing while the owner is on Tokyo, and named
// `aigc-files.bigmodel.cn` while Z.ai actually returned `mlfile.z.ai`. Both
// providers produced a real image and both failed at archival — and both looked
// like transport failures.
//
// v6.4.3.1 was going to give Alibaba an exact-URL grant and leave Z.ai on the
// host list. That is two architectures for one problem, and the second one
// would have broken again the moment any provider moved a bucket.
//
// So: hostnames do not earn trust. PROVENANCE does.
//
//   authenticated provider response/poll
//   → LocAI observed this exact HTTPS URL in it
//   → authorize that one URL, briefly, once
//   → same-origin mediated fetch
//   → archive the bytes locally
//   → revoke
//
// ⚠️ THE KEY IS THE WHOLE URL, NOT THE ORIGIN.
// Authorizing an origin would hand a CDN blanket trust and let any other object
// on that host be fetched — the static list's weakness with extra steps. A grant
// authorizes one object, once.
//
// ⚠️ NOTHING A USER OR PAGE CAN TYPE REACHES THIS.
// `authorizeProviderResultAsset` is called only from adapter code holding a
// parsed provider response. A URL pasted into the app, or returned by a page,
// has no provenance and is refused.
//
// Static origins remain ONLY for genuinely static infrastructure (xAI/OpenAI
// asset hosts that are part of the product, not per-generation output). Those
// are not generated results and are deliberately left alone.

export const ASSET_GRANT_TTL_MS = 10 * 60_000;
/** Bounded so a long batch cannot accumulate grants without limit. */
const MAX_GRANTS = 200;

export interface ResultAssetGrant {
  url: string;
  provider: string;
  /** Provider request/task id the URL arrived with, for diagnostics. */
  requestId: string;
  grantedAt: number;
  used: boolean;
}

const grants = new Map<string, ResultAssetGrant>();

function prune(now: number): void {
  for (const [url, g] of grants) {
    if (g.used || now - g.grantedAt > ASSET_GRANT_TTL_MS) grants.delete(url);
  }
  if (grants.size > MAX_GRANTS) {
    const oldest = [...grants.entries()].sort((a, b) => a[1].grantedAt - b[1].grantedAt);
    for (const [url] of oldest.slice(0, grants.size - MAX_GRANTS)) grants.delete(url);
  }
}

/** A URL shape we will hold a grant for at all. */
export function isAuthorizableAssetUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url) return false;
  let parsed: URL;
  try { parsed = new URL(url); } catch { return false; }
  if (parsed.protocol !== 'https:') return false;
  // Credentials in a generated-asset URL are never legitimate.
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;
  return true;
}

/**
 * Authorize one exact URL that an authenticated provider response returned.
 *
 * Returns false for anything malformed rather than normalising it — a provider
 * handing back a non-HTTPS URL is a fact worth surfacing, not smoothing over.
 */
export function authorizeProviderResultAsset(provider: string, url: unknown, requestId = ''): boolean {
  if (!isAuthorizableAssetUrl(url)) return false;
  const now = Date.now();
  prune(now);
  grants.set(url, { url, provider, requestId, grantedAt: now, used: false });
  /* ⚠️ THE SERVER HOLDS THE AUTHORITY; THIS IS A REGISTRATION, NOT A GRANT.
     Alibaba's poll passes through the mediation proxy, so the server already
     observed those URLs. Z.ai goes through its own proxy entry, so its adapter
     must tell the server explicitly — same table, same TTL, same one-use rule.
     Failing to reach the server is not fatal here: the archive attempt will
     report the refusal with its own staged error. */
  void fetch(`${PROVIDER_ASSET_PREFIX}/observe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls: [url] }),
  }).catch(() => { /* reported at archive time */ });
  return true;
}

export function authorizeProviderResultAssets(provider: string, urls: unknown[], requestId = ''): number {
  return urls.reduce<number>((n, u) => n + (authorizeProviderResultAsset(provider, u, requestId) ? 1 : 0), 0);
}

export interface GrantCheck {
  ok: boolean;
  grant?: ResultAssetGrant;
  reason?: string;
}

/** Is this exact URL authorized right now? Does not consume it. */
export function checkResultAssetGrant(url: string): GrantCheck {
  const now = Date.now();
  prune(now);
  const grant = grants.get(url);
  if (!grant) {
    return {
      ok: false,
      reason: 'LocAI did not observe this URL in an authenticated provider response, so it will not fetch it.',
    };
  }
  if (grant.used) return { ok: false, reason: 'That authorization was already used.' };
  if (now - grant.grantedAt > ASSET_GRANT_TTL_MS) return { ok: false, reason: 'That authorization has expired.' };
  return { ok: true, grant };
}

/**
 * Consume the grant for one fetch.
 *
 * One-use by design: archival downloads once and stores the bytes, so a second
 * fetch of the same temporary URL has no legitimate caller.
 */
export function consumeResultAssetGrant(url: string): GrantCheck {
  const check = checkResultAssetGrant(url);
  if (!check.ok) return check;
  (check.grant as ResultAssetGrant).used = true;
  grants.delete(url);
  return check;
}

/** The one server-side authority these registrations land in. */
export const PROVIDER_ASSET_PREFIX = '/provider-asset';

/** Diagnostics and tests only. */
export function grantCount(): number { prune(Date.now()); return grants.size; }
export function clearResultAssetGrants(): void { grants.clear(); }
