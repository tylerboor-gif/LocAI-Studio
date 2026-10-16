import {balanceAmount} from './providerBalance';
/**
 * xAI Management API client
 * Base: https://management-api.x.ai  →  proxied via /mgmt
 *
 * Auth endpoints:  /mgmt/auth/...
 * Billing:         /mgmt/v1/billing/teams/{teamId}/...
 */

const BASE = '/mgmt';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface MgmtApiKey {
  apiKeyId: string;
  name: string;
  redactedApiKey: string;
  disabled: boolean;
  createTime: string;
  modifyTime: string;
  aclStrings: string[];  // camelCase alias, populated from acl_strings
  acl_strings?: string[];  // actual API field (snake_case)
}

export interface MgmtModel {
  modelId?: string;
  id?: string;
  name?: string;
}

export interface MgmtEndpoint {
  endpoint?: string;
  id?: string;
  name?: string;
}

export interface UsdCents { usdCents: string }

export interface PrepaidBalance {
  fetchedAt?:number; diagnosticFallback?:boolean;
  /** Original signed provider ledger value, never confused with usage or promo credits. */
  rawLedgerCents?: number;
  total: UsdCents;
  changes: Array<{
    amount: UsdCents;
    description?: string;
    time: string;
  }>;
}

export interface SpendingLimits {
  thisBpSoftSpendingLimit: UsdCents | null;
}

export interface UsageData {
  timeSeries?: Array<{
    groupByValues?: string[];
    data?: Array<{
      amount?: UsdCents;
      amountMicro?: UsdCents;
      time?: string;
    }>;
  }>;
}

export interface InvoicePreview {
  coreInvoice?: {
    totalAmount?: UsdCents;
    lineItems?: Array<{ description: string; amount?: UsdCents }>;
  };
  effectiveSpendingLimit?: string;
  billingCycle?: { startTime: string; endTime: string };
}

// ── Helper ────────────────────────────────────────────────────────────────────

async function mgmt<T>(
  path: string,
  key: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
      ...(options.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    let msg = `Management API ${res.status}`;
    try { msg = (JSON.parse(text) as { error?: { message?: string }; message?: string }).error?.message ?? (JSON.parse(text) as { message?: string }).message ?? msg; } catch { /* Keep the HTTP status fallback when the management error body is not JSON. */ }
    throw new Error(msg);
  }
  return text ? JSON.parse(text) : {} as T;
}

export function centsToUsd(input: unknown): number {
  if(input&&typeof input==='object'&&'usdCents' in input){const cents=balanceAmount((input as UsdCents).usdCents);return cents==null?NaN:cents/100;}

  if (!input && input !== 0) return 0;
  let raw: number | null = null;
  if (typeof input === 'number') raw = input;
  else if (typeof input === 'string') raw = parseFloat(input);
  else if (typeof input === 'object' && input !== null) {
    const obj = input as Record<string, unknown>;
    // Try every known field name xAI might use
    const val = obj.usdCents ?? obj.usd_cents ?? obj.amount ?? obj.value ?? obj.cents ?? obj.total;
    if (typeof val === 'string') raw = parseFloat(val);
    else if (typeof val === 'number') raw = val;
  }
  if (raw === null || isNaN(raw)) return 0;
  // xAI may return microcents (1/1,000,000 USD) rather than cents
  // Heuristic: if dividing by 100 gives > $10,000, it's probably microcents
  const asCents = raw / 100;
  return asCents > 10000 ? raw / 1_000_000 : asCents;
}

// ── Auth / Teams ──────────────────────────────────────────────────────────────

export async function validateMgmtKey(key: string): Promise<{ teamId: string; name: string }> {
  const data = await mgmt<{ teamId?: string; scopeId?: string; name?: string; team?: { teamId: string } }>(
    '/auth/management-keys/validation', key
  );
  const teamId = data.teamId ?? data.scopeId ?? data.team?.teamId ?? '';
  if (!teamId) throw new Error('Could not determine teamId from management key');
  return { teamId, name: data.name ?? 'My Team' };
}

export async function listApiKeys(key: string, teamId: string): Promise<MgmtApiKey[]> {
  const data = await mgmt<{ apiKeys?: MgmtApiKey[] } | MgmtApiKey[]>(
    `/auth/teams/${teamId}/api-keys`, key
  );
  const raw = Array.isArray(data) ? data : (data as { apiKeys?: MgmtApiKey[] }).apiKeys ?? [];
  // Normalize: API returns acl_strings (snake_case) and disabled as string "false"/"true"
  return raw.map(k => ({
    ...k,
    aclStrings: k.aclStrings ?? k.acl_strings ?? [],
    disabled: k.disabled === true || k.disabled === ('true' as unknown as boolean),
  }));
}

export async function updateApiKeyAcls(
  key: string,
  apiKeyId: string,
  aclStrings: string[]
): Promise<void> {
  await mgmt<unknown>(`/auth/api-keys/${apiKeyId}`, key, {
    method: 'PATCH',
    body: JSON.stringify({ aclStrings }),  // API accepts camelCase on PATCH
  });
}

export async function listModels(key: string, teamId: string): Promise<MgmtModel[]> {
  const data = await mgmt<{ models?: MgmtModel[] } | MgmtModel[]>(
    `/auth/teams/${teamId}/models`, key
  );
  return Array.isArray(data) ? data : (data as { models?: MgmtModel[] }).models ?? [];
}

export async function listEndpoints(key: string, teamId: string): Promise<MgmtEndpoint[]> {
  const data = await mgmt<{ endpoints?: MgmtEndpoint[] } | MgmtEndpoint[]>(
    `/auth/teams/${teamId}/endpoints`, key
  );
  return Array.isArray(data) ? data : (data as { endpoints?: MgmtEndpoint[] }).endpoints ?? [];
}

// ── Billing ───────────────────────────────────────────────────────────────────

export async function getCreditBalance(key: string, teamId: string): Promise<PrepaidBalance> {
  const data = await mgmt<Record<string, unknown>>(`/v1/billing/teams/${teamId}/prepaid/balance`, key, {cache:'no-store'});

  const changes = (Array.isArray(data.changes) ? data.changes : []) as Array<{
    changeOrigin?: string; topupStatus?: string;
    amount?: { val?: string; usdCents?: string }; time?: string; description?: string;
  }>;
  const authoritative=data.total&&typeof data.total==='object'?data.total as Record<string,unknown>:undefined;
  if('total' in data&&!authoritative)throw new Error('Malformed authoritative xAI prepaid total');
  const official=authoritative?balanceAmount(authoritative.val):undefined;
  // An explicitly malformed total is an error, not permission to invent zero.
  if(authoritative&&official==null)throw new Error('Malformed authoritative xAI prepaid total');
  const balanceCents=official;
  if(balanceCents==null)throw new Error('xAI prepaid balance unavailable: no valid authoritative total (transaction changes are not a balance)');
  // xAI's documented PURCHASE/top-up response records credits as negative
  // ledger cents. Available prepaid credit is the signed inverse, not abs(),
  // and is unrelated to promotional/SuperGrok credits or postpaid spend.
  // https://docs.x.ai/developers/rest-api-reference/management/billing
  const total:UsdCents={usdCents:String(-balanceCents || 0)};
  return {
    total,rawLedgerCents:balanceCents,fetchedAt:Date.now(),diagnosticFallback:false,
    changes: changes.map(ch => ({
      amount: { usdCents: ch.amount?.val ?? ch.amount?.usdCents ?? '0' },
      description: ch.description ?? ch.changeOrigin,
      time: ch.time ?? '',
    })),
  } as PrepaidBalance;
}

export async function getSpendingLimits(key: string, teamId: string): Promise<SpendingLimits> {
  return mgmt<SpendingLimits>(`/v1/billing/teams/${teamId}/postpaid/spending-limits`, key);
}

export async function setSpendingLimit(key: string, teamId: string, limitCents: number): Promise<void> {
  await mgmt<unknown>(`/v1/billing/teams/${teamId}/postpaid/spending-limits`, key, {
    method: 'POST',
    body: JSON.stringify({ thisBpSoftSpendingLimit: { usdCents: String(Math.round(limitCents)) } }),
  });
}

export async function getMonthUsage(key: string, teamId: string): Promise<UsageData> {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().replace('.000Z', 'Z');
  const end = new Date().toISOString().replace('.000Z', 'Z');
  try {
    return await mgmt<UsageData>(`/v1/billing/teams/${teamId}/usage`, key, {
      method: 'POST',
      body: JSON.stringify({ startTime: start, endTime: end, groupByList: ['DAY'] }),
    });
  } catch {
    return {}; // Usage endpoint is optional — 400 just means no chart
  }
}

export async function getInvoicePreview(key: string, teamId: string): Promise<InvoicePreview> {
  return mgmt<InvoicePreview>(`/v1/billing/teams/${teamId}/postpaid/invoice/preview`, key);
}

// ── Inference API connection test ─────────────────────────────────────────────

export async function testInferenceConnection(apiKey: string): Promise<{ ok: boolean; models: string[]; error?: string }> {
  try {
    const res = await fetch('/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      const text = await res.text();
      let msg = `${res.status}`;
      try { msg = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? msg; } catch { /* Keep the HTTP status fallback when the management error body is not JSON. */ }
      return { ok: false, models: [], error: `HTTP ${msg}` };
    }
    const data = await res.json() as { data?: Array<{ id: string }> };
    const models = data.data?.map(m => m.id) ?? [];
    return { ok: true, models };
  } catch (e) {
    return { ok: false, models: [], error: String(e) };
  }
}

