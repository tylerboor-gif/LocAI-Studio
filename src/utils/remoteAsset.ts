import { consumeResultAssetGrant } from './resultAssetAuthority';
import { describeStageFailure } from './retryGateway';
// ── remoteAsset.ts (v6.4.2 §28) ──────────────────────────────────────────────
//
// EVERY PROVIDER ASSET URL IN THIS RELEASE IS SHORT-LIVED.
//
//   Qwen Image 3.0 — 24 hours
//   Wan 3.0 video  — 24 hours
//   GLM-Image      — 30 days
//   CogVideoX-3    — per Z.ai's own expiry
//
// So a provider URL is never the canonical asset; the Gallery bytes are. This
// module converts a remote URL into a data URI at the moment of receipt.
//
// ⚠️ IT IS AN ALLOWLIST, NOT A FETCHER.
//
// A provider CDN promises nothing about CORS, and assuming one is how an
// archiver that passes every unit test fails on the first real generation. This
// app already solved that for xAI: `vite.config.ts` carries an `/xai-cdn`
// proxy and six call sites rewrite `https://vidgen.x.ai` onto it before
// fetching. v6.4.2 extends that same mechanism.
//
// Static provider routes follow these rules. Alibaba creative results use the
// stricter exact-response-provenance route below instead of growing this list.
//
//   · Only the hosts listed below are ever routed through this app's origin.
//     There is no wildcard, no suffix match, and no user-supplied host.
//   · A URL must be https, must match a listed origin EXACTLY (scheme, host and
//     port), and must not carry credentials.
//   · Redirects are not followed blindly: the response's final URL is checked
//     against the same policy, so a permitted host cannot bounce the fetch to
//     an arbitrary one.
//   · An unlisted host is NOT proxied. It is attempted directly — it may be
//     permissive — and a failure is reported as a named cross-origin problem
//     rather than broadening the policy to make it work.

/** Provider CDN origin → same-origin proxy prefix. Exact origins only. */
/* ⚠️ v6.4.3.2 (§2.2) — GENERATED RESULTS ARE NO LONGER AUTHORIZED BY HOSTNAME.
   The four Alibaba/Z.ai result origins that used to sit here are gone. They
   named Singapore and Beijing while the owner is on Tokyo, and
   `aigc-files.bigmodel.cn` while Z.ai actually returns `mlfile.z.ai`. Both
   providers generated real images and both failed at archival — and a host list
   can only ever be fixed by guessing the next hostname.

   Generated results now go through `resultAssetAuthority`: LocAI archives a URL
   because it watched an authenticated response hand back that exact URL.

   What remains here is STATIC INFRASTRUCTURE — xAI's asset hosts, which are part
   of the product rather than per-generation output, and which work. §2.2 says
   not to rewrite those paths, so they are untouched. */
const MEDIATED_ORIGINS: Array<[string, string]> = [
  ['https://vidgen.x.ai', '/xai-cdn'],
  ['https://imgen.x.ai', '/imgen'],
];

/** The exact origins this app will proxy. Exported for tests and diagnostics. */
export const MEDIATED_ASSET_ORIGINS: readonly string[] = MEDIATED_ORIGINS.map(([o]) => o);

/**
 * Is this URL one we will route through our own origin?
 *
 * Parsed rather than prefix-matched: `startsWith` would accept
 * `https://vidgen.x.ai.evil.test/…`, which is the whole class of bug an
 * allowlist exists to prevent.
 */
function matchOrigin(url: string): string | null {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== 'https:') return null;
  // Embedded credentials never belong in an asset URL.
  if (parsed.username || parsed.password) return null;
  const hit = MEDIATED_ORIGINS.find(([origin]) => parsed.origin === origin);
  return hit ? hit[1] : null;
}

/**
 * Rewrite a provider asset URL onto this app's own origin where it is allowed.
 *
 * Returns the URL unchanged when no entry covers the origin, so the caller can
 * still try — and can tell the difference if it fails.
 */
export function mediatedAssetUrl(url: string): { url: string; mediated: boolean } {
  const prefix = matchOrigin(url);
  if (!prefix) return { url, mediated: false };
  const parsed = new URL(url);
  // Path and query only. The origin is supplied by the proxy entry, so a
  // crafted URL cannot redirect the target.
  return { url: `${prefix}${parsed.pathname}${parsed.search}`, mediated: true };
}

/** True when this origin has a same-origin proxy and needs no CORS cooperation. */
export const isMediatedHost = (url: string): boolean => mediatedAssetUrl(url).mediated;

function hostOf(url: string): string {
  try { return new URL(url).host; } catch { return url; }
}

async function responseToDataUri(res: Response): Promise<string> {
  return await blobToDataUri(await res.blob());
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the downloaded asset.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Archive an exact URL the server-side authority observed in an authenticated
 * provider response.
 *
 * v6.4.3.2 (§2.2) — provider-neutral. The grant lives on the Node side, is
 * short-lived and is consumed once; an arbitrary URL never enters the policy.
 */
export async function archiveProviderResultAsset(url: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch('/provider-asset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error ?? `Could not archive the provider result (HTTP ${res.status}).`);
  }
  return responseToDataUri(res);
}

/** v6.4.3.1 name, kept so existing callers keep working. */
export const archiveAlibabaResultAsset = archiveProviderResultAsset;

/**
 * Fetch a provider asset and return it as a data URI.
 *
 * Allowlisted origins go through the same-origin proxy. Anything else is
 * attempted directly and, on failure, reported as a cross-origin block naming
 * the host — never silently worked around.
 */
export async function archiveRemoteAsset(url: string, signal?: AbortSignal): Promise<string> {
  // Already inline — nothing to archive.
  if (url.startsWith('data:')) return url;

  /* §2.2 — a URL an authenticated provider response handed back is archived on
     the strength of that provenance, whatever its host. This is what makes a
     Tokyo bucket, or any future result host, work with no code change. The
     grant is consumed here: one authorization, one fetch, then the bytes are
     local and the temporary URL has no further use. */
  const local = consumeResultAssetGrant(url);
  if (local.ok) {
    /* The SERVER holds the real grant; this client-side record only remembers
       which provider and request the URL came from, so a failure can name them.
       The server refuses anything it did not observe, so a browser that skipped
       this step gains nothing. */
    try {
      return await archiveProviderResultAsset(url, signal);
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e;
      throw new Error(describeStageFailure({
        stage: 'asset retrieval',
        provider: local.grant?.provider ?? 'the provider',
        requestId: local.grant?.requestId,
        generationSucceeded: true,
        detail: `${hostOf(url)}: ${e instanceof Error ? e.message : String(e)}`,
      }));
    }
  }

  const { url: fetchUrl, mediated } = mediatedAssetUrl(url);
  if (!mediated) {
    /* Neither observed from a provider nor static infrastructure. The
       distinction matters: one is "we never saw a provider return this", the
       other is "this host needs a proxy entry" — only the first must stay
       refused. */
    throw new Error(`LocAI will not fetch ${hostOf(url)}. ${local.reason ?? ''} `
      + 'Only assets returned by an authenticated provider response, or static hosts with an explicit proxy entry, are archived.');
  }
  let res: Response;
  try {
    res = await fetch(fetchUrl, { signal, redirect: 'follow' });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new Error(mediated
      ? `Could not reach ${hostOf(url)} through this app's proxy. Is the dev server running?`
      : `The browser blocked the download from ${hostOf(url)}, which is not in this app's asset proxy `
        + 'allowlist. Add the origin to vite.config.ts and to MEDIATED_ORIGINS in utils/remoteAsset.ts.');
  }

  /* ⚠️ A REDIRECT IS A SECOND DESTINATION, AND IT GETS THE SAME POLICY.
     Alibaba's OSS buckets can redirect, and a permitted origin that bounces to
     an unlisted one would otherwise smuggle an arbitrary fetch through this
     app's proxy. `res.url` is the FINAL url after redirects; anything
     off-origin and unlisted is refused rather than read. */
  if (mediated && res.url) {
    const landed = res.url;
    const sameOrigin = landed.startsWith(window.location.origin) || landed.startsWith('/');
    if (!sameOrigin && !isMediatedHost(landed)) {
      throw new Error(`The download was redirected to ${hostOf(landed)}, which is not in this app's `
        + 'asset proxy allowlist, so it was refused.');
    }
  }

  if (!res.ok) {
    throw new Error(`Could not download the generated asset (HTTP ${res.status}). `
      + 'Provider asset URLs expire — Alibaba after 24 hours, Z.ai after 30 days.');
  }
  return responseToDataUri(res);
}
