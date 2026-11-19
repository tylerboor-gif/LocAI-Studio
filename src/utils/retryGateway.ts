// ── utils/retryGateway.ts (v5.2.8.1) ─────────────────────────────────────────
//
// ONE retry for a dropped local proxy, used by every cloud chat transport.
//
// Copied from the Gemini path that already did this (gemini.ts ~v5.1.7 / v5.2.6):
// a socket hang-up does not produce an HTTP status — fetch THROWS — and Vite
// http-proxy turns that into 502. Raising the 600s timeout does not help; the
// socket is already dead. Retry ONCE, only on transient failures.
//
// Never retry 400 / 401 / 403: those are answers.

const TRANSIENT_STATUS = new Set([502, 504, 429, 500, 503]);

export function isTransientGatewayError(status: number | undefined, err?: unknown): boolean {
  if (status && TRANSIENT_STATUS.has(status)) return true;
  if (!err) return false;
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  if (/AbortError/i.test(msg)) return false;
  return /hang up|ECONNRESET|ETIMEDOUT|ECONNREFUSED|network|Failed to fetch/i.test(msg);
}

export function gatewayWho(apiBase: string | undefined): string {
  if (!apiBase) return 'xAI';
  if (/kimi/i.test(apiBase)) return 'Kimi';
  if (/openai/i.test(apiBase)) return 'OpenAI';
  if (/gemini/i.test(apiBase)) return 'Gemini';
  if (/anthropic/i.test(apiBase)) return 'Claude';
  // v6.4.3 (§8) — the three v6.4.2 providers, so a dropped socket is not
  // reported as coming from "the provider" when we know which one it was.
  if (/deepseek/i.test(apiBase)) return 'DeepSeek';
  if (/(^|\/)zai|z\.ai|bigmodel/i.test(apiBase)) return 'Z.ai';
  if (/alibaba-api|maas\.aliyuncs|dashscope/i.test(apiBase)) return 'Alibaba';
  return 'the provider';
}

/* ── v6.4.3 (§8) — WHAT A FAILED PROVIDER CALL SHOULD TELL YOU ───────────────
   The owner's single GLM-Image 502 was indistinguishable from a wrong request
   schema, because the error said neither which endpoint family had failed nor
   whether a retry had already happened. It did not disprove the schema — and
   the UI gave no way to tell. These fields are what make that distinguishable
   next time. */
export interface ProviderFailure {
  provider: string;
  /** 'image' | 'video' | 'chat' | 'poll' — which family, not the full URL. */
  endpointFamily: string;
  status?: number;
  /** Provider request/task id when the body carried one. */
  providerRequestId?: string;
  retried: boolean;
  detail: string;
}

export function describeProviderFailure(f: ProviderFailure): string {
  const cls = classifyProviderFailure(f.status, f.detail);
  const bits = [
    `${f.provider} ${f.endpointFamily} failed`,
    f.status ? `HTTP ${f.status}` : '',
    f.providerRequestId ? `request ${f.providerRequestId}` : '',
    f.retried ? 'one gateway retry already attempted' : 'not retried (not a transient class)',
  ].filter(Boolean);
  // The classification leads, so a key-scope refusal is never read as the model
  // being unavailable in this region.
  return `${bits.join(' · ')}. ${explainProviderFailure(cls, f.provider)} ${f.detail}`.trim();
}

/** Honest 502 copy. Do not say the vendor "rejected" a dropped socket. */
export function proxyDropMessage(who: string, status: number | string): string {
  return `The local dev proxy could not reach ${who} (${status}). This is usually a dropped `
    + `connection, not a refusal. Retrying once…`;
}

export function proxyDropFinal(who: string, status: number | string): string {
  return `The local dev proxy could not reach ${who} (${status}). This is usually a dropped `
    + `connection, not a refusal. The retry also failed — try again in a moment.`;
}

/**
 * Run `send` up to twice. Retries only on network throw or 502/504/429/500/503.
 * 400/401/403 return immediately. AbortError always propagates.
 *
 * `onRetry` is for a work-log / console line so the retry is visible, not silent.
 */
export async function fetchWithGatewayRetry(
  send: () => Promise<Response>,
  opts: {
    signal?: AbortSignal;
    onRetry?: (info: { status?: number; error?: string }) => void;
  } = {},
): Promise<Response> {
  const run = async (): Promise<Response> => {
    if (opts.signal?.aborted) {
      const e = new Error('Aborted');
      e.name = 'AbortError';
      throw e;
    }
    return await send();
  };

  /* v6.8.7.5 Gate 0 (F3) — at most two sends per call. Before this, the retry after a transient status sat inside
     the same try as the first send, so a network error on that retry fell into the catch below and sent a third time. */
  let first: Response;
  try {
    first = await run();
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    if ((e as { requestSent?: boolean })?.requestSent === false) throw e;
    if (!isTransientGatewayError(undefined, e)) throw e;
    opts.onRetry?.({ error: e instanceof Error ? e.message : String(e) });
    await delay(350, opts.signal);
    try { return await run(); }
    catch (retryError) { if ((retryError as { requestSent?: boolean })?.requestSent === false) throw e; throw retryError; }
  }
  if (first.ok || !isTransientGatewayError(first.status)) return first;
  opts.onRetry?.({ status: first.status });
  await delay(350, opts.signal);
  /* v6.7.9.1 §0B.6 — a retry the budget authority refuses before dispatch
     never happened. The authoritative outcome is the provider's first
     response (e.g. 429/502), not a spend-policy label that hides it. */
  try { return await run(); }
  catch (retryError) { if ((retryError as { requestSent?: boolean })?.requestSent === false) return first; throw retryError; }
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const e = new Error('Aborted');
      e.name = 'AbortError';
      reject(e);
      return;
    }
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      const e = new Error('Aborted');
      e.name = 'AbortError';
      reject(e);
    }, { once: true });
  });
}

/* ── v6.4.3 — PERMISSION FAILURES ARE NOT AVAILABILITY FAILURES ──────────────
   First-party Alibaba documentation confirms a key may carry a *Custom*
   accessible-model scope and an optional IP whitelist. So "this model exists in
   this region" does NOT imply "this key may call it", and the two must not be
   collapsed:

     · Regional capability truth says what the PROVIDER offers where. It is
       documentation-derived, stable, and the same for every user.
     · An access-scope failure says what THIS key is permitted to do right now.
       It is per-credential and changes without any change to the model.

   Reporting a 403 as "not offered in this region" would send the user to
   re-provision a workspace when the real fix is a key scope or an IP allowlist
   entry — and would quietly corrupt the capability profile if it were ever fed
   back into it. v6.4.3 builds no key-permission introspection; it only refuses
   to mislabel the failure. */
/* ⚠️ AUTHENTICATION AND AUTHORIZATION ARE DIFFERENT PROBLEMS WITH DIFFERENT FIXES.
   Bucketing both as one class sends a user with a simply wrong key off to audit
   workspace Access Scope and IP allowlists, and a user with a scope problem off
   to re-paste a key that was never wrong.

     401 → the credential was not accepted at all. Wrong key, wrong region's
           key, revoked, malformed. Fix: the key.
     403 → the credential was accepted and then refused permission. Workspace
           Access Scope, a Custom accessible-model list, an IP allowlist. Fix:
           the key's permissions, not the key.

   A provider payload may say otherwise — some return 403 for an expired
   credential — so an explicit provider code wins over the status. */
export type ProviderFailureClass =
  | 'authentication'    // 401 — the credential itself was not accepted
  | 'access-scope'      // 403 — accepted, then refused permission
  | 'transient'         // dropped socket / gateway class, retried once
  | 'request'           // 4xx the provider means as an answer
  | 'availability'      // provider says the model/route is not there
  | 'unknown';

/** Provider codes that name the real class regardless of the HTTP status. */
const AUTHENTICATION_CODES = /invalid_api_key|InvalidApiKey|incorrect api key|invalid_authentication|expired.?(api.?)?key|Unauthorized/i;
const AUTHORIZATION_CODES = /AccessDenied|Forbidden\.?\w*|model\.access|NoPermission|not authorized|access.?scope|ip.?(white|alarm)?list/i;

export function classifyProviderFailure(status: number | undefined, detail = ''): ProviderFailureClass {
  // An explicit provider code outranks the status line.
  if (AUTHENTICATION_CODES.test(detail)) return 'authentication';
  if (AUTHORIZATION_CODES.test(detail)) return 'access-scope';
  if (status === 401) return 'authentication';
  if (status === 403) return 'access-scope';
  if (status && isTransientGatewayError(status)) return 'transient';
  if (status === 404) return 'availability';
  if (status && status >= 400 && status < 500) return 'request';
  if (!status && isTransientGatewayError(undefined, new Error(detail))) return 'transient';
  return 'unknown';
}

/** What to tell the user, per class. Never guesses at a cause it cannot see. */
export function explainProviderFailure(cls: ProviderFailureClass, provider: string): string {
  switch (cls) {
    case 'authentication':
      return `${provider} did not accept the credential at all. The key may be wrong, revoked, or issued `
        + 'for a different region — Alibaba keys are region- and workspace-scoped and cannot be used '
        + 'across regions. Replace the key rather than changing its permissions. This says nothing about '
        + 'whether the model is available here.';
    case 'access-scope':
      return `${provider} accepted the credential and then refused permission. The key may carry a Custom `
        + 'accessible-model scope that excludes this model, or an IP allowlist that does not include this '
        + 'machine\'s public egress address. The key itself is valid — its permissions are the thing to '
        + 'change. This is not a sign that the model is unavailable here.';
    case 'transient':
      return `The connection to ${provider} dropped rather than being refused. One retry was attempted.`;
    case 'availability':
      return `${provider} does not have that route or model at this endpoint.`;
    case 'request':
      return `${provider} rejected the request itself. The credential is not the problem.`;
    default:
      return `${provider} failed for a reason LocAI could not classify.`;
  }
}

/* ── v6.4.3.2 (§2.9) — WHICH STAGE FAILED ────────────────────────────────────
   "Alibaba reported success but returned no image URL" cost a paid call and a
   build cycle to interpret, because it did not say the one thing that mattered:
   THE IMAGE HAD ALREADY BEEN GENERATED. The user reasonably read it as a
   transport failure and retested the transport.

   A creative call passes through five stages, and they have completely
   different fixes:

     request            — we built something the provider rejected
     provider processing— the provider tried and failed. Money may be spent.
     response parse     — it WORKED. We could not read the reply. Money IS spent.
     asset retrieval    — it worked, we read it, we could not fetch the bytes.
     archive            — we fetched the bytes and could not store them.

   Naming the stage turns "it broke" into "the picture exists, we could not read
   the address" — which is a different sentence and a different next action. */
export type FailureStage =
  | 'request'
  | 'provider processing'
  | 'response parse'
  | 'asset retrieval'
  | 'archive';

export interface StageFailure {
  stage: FailureStage;
  provider: string;
  model?: string;
  /** Provider request or task id, so a support question has a handle. */
  requestId?: string;
  status?: number;
  endpointFamily?: string;
  retried?: boolean;
  /** True when the provider already did the work — i.e. this cost money. */
  generationSucceeded?: boolean;
  detail: string;
}

const STAGE_LEAD: Record<FailureStage, string> = {
  request: 'The request was refused before any work started',
  'provider processing': 'The provider accepted the request and then failed while working',
  'response parse': 'The provider finished the work, but LocAI could not read the result',
  'asset retrieval': 'The result was produced, but LocAI could not download it',
  archive: 'The result was downloaded, but LocAI could not store it',
};

export function describeStageFailure(f: StageFailure): string {
  const facts = [
    f.provider,
    f.model,
    f.endpointFamily,
    f.requestId ? `request ${f.requestId}` : '',
    f.status ? `HTTP ${f.status}` : '',
    f.retried === true ? 'one retry attempted' : '',
  ].filter(Boolean).join(' · ');

  const spend = f.generationSucceeded
    ? ' This generation already ran, so it has been charged — retrying repeats the cost.'
    : '';

  return `${STAGE_LEAD[f.stage]}. ${f.detail}${spend} [${facts}]`;
}

/** The stage a failure belongs to, for callers that only have a status. */
export function stageForStatus(status: number | undefined, generationSucceeded = false): FailureStage {
  if (generationSucceeded) return 'response parse';
  if (status && status >= 500) return 'provider processing';
  return 'request';
}
