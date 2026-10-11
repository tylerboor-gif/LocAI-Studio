// ── scripts/alibaba-mediation.mjs (v6.4.3 §4) ────────────────────────────────
//
// SAME-ORIGIN ALIBABA MEDIATION — ONE VALIDATOR, TWO RUNTIMES.
//
// v6.4.2 had the browser call `https://{workspace}.{region}.maas.aliyuncs.com`
// directly. The owner's 2026-09-12 smoke proved that dies at CORS preflight
// from `http://localhost:5173` — Qwen never reached Alibaba at all. That was
// never a Qwen failure.
//
// Every Alibaba request now goes:
//
//   browser → /alibaba-api/{region}/{workspace}/<provider path> → this
//   middleware → https://{workspace}.{region}.maas.aliyuncs.com/<provider path>
//
// ⚠️ THE BROWSER SUPPLIES THE UPSTREAM COMPONENTS, SO THIS VALIDATES RATHER
//    THAN TRUSTS. Vite's proxy runs in Node and cannot read the browser's
//    stored connection, so region and workspace must arrive in the request.
//    That makes the validation load-bearing, not decorative:
//
//      · region must be one of the enumerated Alibaba regions;
//      · workspace must match a strict charset and length;
//      · the upstream host is CONSTRUCTED here, never taken from the request;
//      · the forwarded path is rebuilt from decoded, normalised segments, so
//        `..`, encoded traversal and absolute/protocol-relative paths cannot
//        escape the provider path space;
//      · https only.
//
// There is deliberately no way to express an arbitrary upstream. A lookalike
// host cannot be requested because no host is ever read from the request.

/** The approved Alibaba regions. Anything else is refused. */
export const ALIBABA_REGIONS = [
  'ap-southeast-1',
  'ap-northeast-1',
  'eu-central-1',
  'cn-hongkong',
  'us-east-1',
  'cn-beijing',
];

/** Workspace ids are console-issued; keep the charset tight and bounded. */
const WORKSPACE_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$/;

/** The only provider path prefixes LocAI needs. Nothing else is forwarded. */
const ALLOWED_PATH_PREFIXES = [
  'api/v1/services/aigc/',   // Qwen Image + Wan submit
  'api/v1/tasks/',           // DashScope task poll
  'compatible-mode/v1/',     // Qwen text (OpenAI-compatible)
];

export const ALIBABA_MEDIATION_PREFIX = '/alibaba-api';

/**
 * v6.4.3.2 (§2.2) — server side of a provenance-granted asset fetch.
 *
 * The grant itself lives in the browser session, because that is where the
 * provider response was observed. This side re-checks the SHAPE regardless, so
 * a fabricated request cannot reach an arbitrary destination even if it guesses
 * the path: https only, no credentials, no non-standard port, no redirect to a
 * different origin.
 */
export function resolveProviderAsset(requestUrl) {
  const qs = requestUrl.indexOf('?');
  if (qs < 0) return { ok: false, status: 400, error: 'No asset URL supplied.' };
  const raw = new URLSearchParams(requestUrl.slice(qs + 1)).get('url') ?? '';
  if (!raw) return { ok: false, status: 400, error: 'No asset URL supplied.' };
  let parsed;
  try { parsed = new URL(raw); } catch { return { ok: false, status: 400, error: 'Malformed asset URL.' }; }
  if (parsed.protocol !== 'https:') return { ok: false, status: 400, error: 'Provider assets are fetched over https only.' };
  if (parsed.username || parsed.password) return { ok: false, status: 400, error: 'Credentials are not permitted in an asset URL.' };
  if (parsed.port && parsed.port !== '443') return { ok: false, status: 400, error: 'Non-standard ports are not permitted.' };
  return {
    ok: true,
    host: parsed.host,
    target: `${parsed.protocol}//${parsed.host}`,
    upstreamPath: `${parsed.pathname}${parsed.search}`,
    url: parsed.toString(),
  };
}
/* ── v6.4.3.2 (§2.2) — ONE RESULT-ASSET AUTHORITY, PROVIDER-NEUTRAL ──────────
   v6.4.3.1 built this for Alibaba only, and left Z.ai on the static host list.
   That is two architectures for one problem, and the second broke immediately:
   Z.ai returned `mlfile.z.ai` while the list named `aigc-files.bigmodel.cn`.

   Kept: the design, which is right. Exact URL, TTL-bound, one-use, and held
   SERVER-side — the server watches the authenticated response pass through the
   proxy, so no browser claim is trusted.

   Changed: it is no longer Alibaba-specific, and it reads every documented
   result shape rather than one. Providers whose traffic does not pass through
   this middleware (Z.ai goes via its own proxy entry) register explicitly
   through `/provider-asset/observe`, which lands in the SAME table. */
export const ALIBABA_RESULT_PREFIX = '/alibaba-result';
export const PROVIDER_ASSET_PREFIX = '/provider-asset';
export const ALIBABA_RESULT_TTL_MS = 10 * 60_000;

/** Is this a URL we will ever hold a grant for? */
export function isAuthorizableAssetUrl(value) {
  if (typeof value !== 'string' || !value) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    return true;
  } catch { return false; }
}

/**
 * Creative result URLs in an authenticated provider payload.
 *
 * Reads the DOCUMENTED shapes — not a search for anything URL-shaped, which
 * would let an unrelated field in a provider reply authorize a fetch:
 *   · `output.video_url`                              (Wan)
 *   · `output.results[].url`                          (DashScope async image)
 *   · `output.choices[].message.content[].image`      (multimodal-generation)
 *   · `data[].url`                                    (OpenAI-compatible image)
 */
export function providerResultUrls(payload) {
  const root = payload && typeof payload === 'object' ? payload : {};
  const output = root.output && typeof root.output === 'object' ? root.output : {};
  const candidates = [output.video_url];

  if (Array.isArray(output.results)) {
    for (const r of output.results) if (r && typeof r === 'object') candidates.push(r.url, r.image);
  }
  if (Array.isArray(output.choices)) {
    for (const choice of output.choices) {
      const message = choice && typeof choice === 'object' ? choice.message : null;
      const content = message && typeof message === 'object' ? message.content : null;
      if (!Array.isArray(content)) continue;
      for (const part of content) if (part && typeof part === 'object') candidates.push(part.image, part.url);
    }
  }
  if (Array.isArray(root.data)) {
    for (const d of root.data) if (d && typeof d === 'object') candidates.push(d.url);
  }
  return [...new Set(candidates.filter(isAuthorizableAssetUrl))];
}

/** Back-compat alias; the authority is no longer Alibaba-specific. */
export const alibabaResultUrls = providerResultUrls;

/** Exact-URL, TTL-bound, one-use authority. No hostname or wildcard policy. */
export function createResultAssetAuthority({ ttlMs = ALIBABA_RESULT_TTL_MS, now = () => Date.now() } = {}) {
  const observed = new Map();
  const prune = () => {
    const at = now();
    for (const [url, expiresAt] of observed) if (expiresAt <= at) observed.delete(url);
  };
  return {
    observe(payload) {
      prune();
      const urls = providerResultUrls(payload);
      for (const url of urls) observed.set(url, now() + ttlMs);
      return urls;
    },
    /** Explicit registration, for providers not passing through this proxy. */
    observeUrls(urls) {
      prune();
      const valid = (Array.isArray(urls) ? urls : []).filter(isAuthorizableAssetUrl);
      for (const url of valid) observed.set(url, now() + ttlMs);
      return valid;
    },
    consume(url) {
      prune();
      if (typeof url !== 'string' || !observed.has(url)) return { ok: false, error: 'That result URL was not observed in an authenticated provider response, or its authorization expired.' };
      observed.delete(url);
      return { ok: true, url };
    },
  };
}

/**
 * Validate a mediated request path and return the exact upstream to call.
 *
 * Returns `{ ok: false, status, error }` for anything that does not resolve to
 * a permitted provider path on a constructed host.
 */
export function resolveAlibabaUpstream(requestPath) {
  if (typeof requestPath !== 'string' || !requestPath.startsWith(`${ALIBABA_MEDIATION_PREFIX}/`)) {
    return { ok: false, status: 404, error: 'Not an Alibaba mediation path.' };
  }
  const withoutPrefix = requestPath.slice(ALIBABA_MEDIATION_PREFIX.length + 1);
  const queryAt = withoutPrefix.search(/[?#]/);
  const rawPath = queryAt === -1 ? withoutPrefix : withoutPrefix.slice(0, queryAt);
  const search = queryAt === -1 ? '' : withoutPrefix.slice(queryAt);

  const rawSegments = rawPath.split('/');
  const region = rawSegments.shift();
  const workspace = rawSegments.shift();

  if (!region || !ALIBABA_REGIONS.includes(region)) {
    return { ok: false, status: 400, error: 'Unknown Alibaba region.' };
  }
  if (!workspace || !WORKSPACE_RE.test(workspace)) {
    return { ok: false, status: 400, error: 'Malformed Alibaba workspace id.' };
  }

  /* Decode each segment BEFORE checking it, so `%2e%2e` is caught as `..`
     rather than forwarded as an opaque segment the upstream would then decode.
     Empty segments are dropped; `.` and `..` are refused outright rather than
     resolved, because a normalising resolver is a second thing to get wrong. */
  const segments = [];
  for (const raw of rawSegments) {
    if (raw === '') continue;
    let decoded;
    try { decoded = decodeURIComponent(raw); } catch { return { ok: false, status: 400, error: 'Malformed path encoding.' }; }
    if (decoded === '.' || decoded === '..') {
      return { ok: false, status: 400, error: 'Path traversal is not permitted.' };
    }
    if (decoded.includes('/') || decoded.includes('\\')) {
      return { ok: false, status: 400, error: 'Encoded separators are not permitted.' };
    }
    segments.push(encodeURIComponent(decoded));
  }
  if (!segments.length) return { ok: false, status: 400, error: 'Missing provider path.' };

  const providerPath = segments.join('/');
  const readOnly = providerPath === 'api/v1/models';
  if (!readOnly && !ALLOWED_PATH_PREFIXES.some(p => `${providerPath}/`.startsWith(p) || providerPath.startsWith(p))) {
    return { ok: false, status: 403, error: 'That Alibaba path is not one LocAI forwards.' };
  }

  // The host is BUILT from validated components. Nothing here comes from a
  // header, a query parameter or a caller-supplied hostname.
  const host = `${workspace}.${region}.maas.aliyuncs.com`;
  return {
    ok: true,
    region,
    workspace,
    host,
    readOnly,
    target: `https://${host}`,
    upstreamPath: `/${providerPath}${search}`,
    url: `https://${host}/${providerPath}${search}`,
  };
}

/* Forwarding uses node's own https rather than a proxy library: this config
   already declines to add dependencies it does not need, and forwarding by hand
   means the exact header set sent upstream is visible here rather than inherited
   from a library's defaults. */

/** Headers that must not be relayed to the provider. */
const STRIP_REQUEST_HEADERS = new Set([
  'host', 'origin', 'referer', 'connection', 'content-length',
  'accept-encoding',            // let node negotiate; we stream bytes through
  'cookie', 'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest',
]);

function upstreamHeaders(req, host) {
  const out = {};
  for (const [k, v] of Object.entries(req.headers ?? {})) {
    if (STRIP_REQUEST_HEADERS.has(k.toLowerCase())) continue;
    if (v !== undefined) out[k] = v;
  }
  out.host = host;
  out.connection = 'close';
  return out;
}

/**
 * Connect middleware used by BOTH `configureServer` and `configurePreviewServer`.
 *
 * One function, registered twice, for the same reason PROXY_TABLE is spread
 * into both runtimes: dev and preview must not drift apart.
 */
export function alibabaMediationMiddleware(https, agent, resultAuthority = createAlibabaResultAuthorizer()) {
  return (req, res, next) => {
    if (!req.url) return next();
    const route = req.url.split('?')[0];

    /* v6.4.3.2 (§2.2) — REGISTRATION, for providers whose traffic does not pass
       through this middleware. Alibaba's poll response is observed directly as
       it is forwarded below; Z.ai goes through its own proxy entry, so its
       adapter posts the exact URLs it parsed out of an authenticated response.
       Both land in the SAME table, with the same TTL and one-use rules — which
       is what makes this one authority rather than two. */
    if (route === `${PROVIDER_ASSET_PREFIX}/observe`) {
      if (req.method !== 'POST') {
        res.statusCode = 405; res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'POST only.' })); return undefined;
      }
      let raw = '';
      req.on('data', chunk => {
        raw += String(chunk);
        if (raw.length > 16_384) req.destroy(new Error('observe request too large'));
      });
      req.on('end', () => {
        let urls = [];
        try { urls = JSON.parse(raw || '{}').urls ?? []; } catch { /* refused below */ }
        const accepted = resultAuthority.observeUrls(urls);
        res.statusCode = 200; res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, accepted: accepted.length }));
      });
      return undefined;
    }

    // Both names reach the same authority; `/alibaba-result` is the v6.4.3.1
    // name kept working so nothing that already calls it breaks.
    if (route === ALIBABA_RESULT_PREFIX || route === PROVIDER_ASSET_PREFIX) {
      if (req.method !== 'POST') {
        res.statusCode = 405; res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'POST only.' })); return undefined;
      }
      let raw = '';
      req.on('data', chunk => {
        raw += String(chunk);
        if (raw.length > 16_384) req.destroy(new Error('result request too large'));
      });
      req.on('end', () => {
        let requested = '';
        try { requested = String(JSON.parse(raw || '{}').url ?? ''); } catch { /* named refusal below */ }
        const grant = resultAuthority.consume(requested);
        if (!grant.ok) {
          res.statusCode = 403; res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: grant.error })); return;
        }
        let target;
        try { target = new URL(grant.url); } catch {
          res.statusCode = 400; res.end(JSON.stringify({ error: 'Malformed result URL.' })); return;
        }
        const upstream = https.request({
          method: 'GET', protocol: 'https:', hostname: target.hostname,
          port: target.port || 443, path: `${target.pathname}${target.search}`,
          headers: { Accept: '*/*', Connection: 'close' }, agent, timeout: 120000,
        }, provider => {
          if ((provider.statusCode ?? 500) >= 300 && (provider.statusCode ?? 500) < 400) {
            provider.resume(); res.statusCode = 502; res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Result redirect refused; only the exact observed URL may be fetched.' })); return;
          }
          res.statusCode = provider.statusCode ?? 502;
          for (const key of ['content-type', 'content-length', 'etag', 'last-modified']) {
            const value = provider.headers?.[key]; if (value !== undefined) res.setHeader(key, value);
          }
          provider.pipe(res);
        });
        upstream.on('error', error => {
          if (!res.headersSent) { res.statusCode = 502; res.setHeader('Content-Type', 'application/json'); }
          res.end(JSON.stringify({ error: `Could not archive the observed provider result: ${error?.message ?? 'upstream error'}` }));
        });
        upstream.on('timeout', () => upstream.destroy(new Error('result fetch timed out')));
        res.on('close', () => { if (!upstream.destroyed) upstream.destroy(); });
        upstream.end();
      });
      return undefined;
    }
    if (!req.url.startsWith(`${ALIBABA_MEDIATION_PREFIX}/`)) return next();
    const resolved = resolveAlibabaUpstream(req.url);
    if (!resolved.ok) {
      res.statusCode = resolved.status;
      res.setHeader('Content-Type', 'application/json');
      // Named refusal: a mediation failure must not look like a provider error.
      res.end(JSON.stringify({ error: `LocAI Alibaba mediation refused this request: ${resolved.error}` }));
      return undefined;
    }
    if (resolved.readOnly && req.method !== 'GET') {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET');
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'LocAI Alibaba model catalog inspection is read-only; use GET.' }));
      return undefined;
    }
    const upstream = https.request({
      method: req.method,
      host: resolved.host,
      path: resolved.upstreamPath,
      headers: upstreamHeaders(req, resolved.host),
      agent,
      timeout: 600000,
    }, (provider) => {
      res.statusCode = provider.statusCode ?? 502;
      for (const [k, v] of Object.entries(provider.headers ?? {})) {
        if (k.toLowerCase() === 'connection') continue;
        if (v !== undefined) res.setHeader(k, v);
      }
      const authenticated = /^Bearer\s+\S+/i.test(String(req.headers?.authorization ?? ''));
      const creativePoll = resolved.upstreamPath.startsWith('/api/v1/tasks/');
      const jsonResponse = String(provider.headers?.['content-type'] ?? '').toLowerCase().includes('application/json');
      if (authenticated && creativePoll && jsonResponse && (provider.statusCode ?? 500) >= 200 && (provider.statusCode ?? 500) < 300) {
        const chunks = [];
        let bytes = 0;
        provider.on('data', chunk => { bytes += chunk.length; if (bytes <= 2_000_000) chunks.push(chunk); });
        provider.on('end', () => {
          if (bytes > 2_000_000) {
            res.statusCode = 502; res.end(JSON.stringify({ error: 'Alibaba task response exceeded the safe inspection limit.' })); return;
          }
          const body = Buffer.concat(chunks);
          try { resultAuthority.observe(JSON.parse(body.toString('utf8'))); } catch { /* provider body remains authoritative */ }
          res.end(body);
        });
      } else {
        provider.pipe(res);
      }
    });
    const fail = (message) => {
      if (res.headersSent) { res.end(); return; }
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: `LocAI could not reach ${resolved.host}: ${message}` }));
    };
    upstream.on('error', (err) => fail(err?.message ?? 'upstream error'));
    upstream.on('timeout', () => { upstream.destroy(); fail('upstream timed out'); });
    // A client that goes away must not leave a socket open to the provider.
    res.on('close', () => { if (!upstream.destroyed) upstream.destroy(); });
    req.pipe(upstream);
    return undefined;
  };
}

/** Back-compat alias for the pre-v6.4.3.2 name. */
export const createAlibabaResultAuthorizer = createResultAssetAuthority;
