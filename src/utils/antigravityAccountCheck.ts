// ── antigravityAccountCheck.ts (v6.8.8.5 session 4, Gate D) ──────────────────────────────────────────────────────────────
//
// v6.8.8.5 session 4 (Gate D): one live check of the Antigravity agent against Ty's Gemini key. Cause: readiness was
// local-only ("Live account availability remains unverified"), so a Gemini seat could be offered Antigravity that the
// account had never been asked about (Q13: "checked once against your live account before it is offered").
//
// The check is a single GET of the agent's model record, GET /gemini/v1beta/models/antigravity-preview-09-2026, on the same
// base and auth runProviderExecution uses (/gemini/v1beta, x-goog-api-key). It is free and creates nothing. ASSUMED, not yet
// seen live: that Google answers models.get for an agent id (its models page lists the agent under "Tool and agent models"
// with that code). So only a 200 is read as "Google lists it for this key"; any other answer is recorded with its HTTP
// status as not confirmed, and nothing is blocked on it (the run itself still asks for unknown-cost approval first).
// A network failure is not cached, so the next launch asks again. The result is cached per key fingerprint (FNV-1a of the
// key and its length: an identity for this browser's cache, not a security hash; the key itself never leaves storage
// except in the request header).

import { getGeminiKey } from './gemini';
import { keychainWords, vaultMarkOf } from './vaultClient';

/** The Antigravity agent LocAI runs (providerExecution sends it as `agent`; no model is sent, so the agent does the work). */
export const ANTIGRAVITY_AGENT = 'antigravity-preview-09-2026';
const CHECK_KEY = 'locai.execution.antigravityCheck.v1';

export interface AntigravityAccountCheck { fingerprint: string; at: number; listed: boolean; status: number }

export function keyFingerprint(key: string): string {
  const kept = vaultMarkOf(key); if (kept) key = `${key}${keychainWords(kept) ?? ''}`;   // v6.8.8.13 s3: a mark is the same for every key; its last four are not
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(16).padStart(8, '0')}:${key.length}`;
}
const storedGeminiKey = (): string => getGeminiKey() ?? '';
function readChecks(): Record<string, AntigravityAccountCheck> {
  try { const v = JSON.parse(localStorage.getItem(CHECK_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
}

/** The cached check for a key (the stored Gemini key when none is given), or undefined when it was never checked. */
export function antigravityAccountCheck(key: string = storedGeminiKey()): AntigravityAccountCheck | undefined {
  return key ? readChecks()[keyFingerprint(key)] : undefined;
}

/** Ask Google once per key. A cached answer is returned without a request unless `force`. */
export async function checkAntigravityAccount(key: string, o: { force?: boolean; now?: () => number; fetchImpl?: typeof fetch } = {}): Promise<AntigravityAccountCheck | undefined> {
  if (!key) return undefined;
  const fingerprint = keyFingerprint(key);
  const cached = readChecks()[fingerprint];
  if (cached && !o.force) return cached;
  let status: number;
  try {
    const res = await (o.fetchImpl ?? fetch)(`/gemini/v1beta/models/${encodeURIComponent(ANTIGRAVITY_AGENT)}`, { method: 'GET', headers: { 'x-goog-api-key': key }, redirect: 'error' });
    status = res.status;
  } catch { return undefined; }   // no answer: not cached, asked again next time
  const check: AntigravityAccountCheck = { fingerprint, at: (o.now ?? Date.now)(), listed: status === 200, status };
  try { localStorage.setItem(CHECK_KEY, JSON.stringify({ ...readChecks(), [fingerprint]: check })); } catch { /* storage unavailable */ }
  return check;
}

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
/** What the environment choice says about the live check, in one sentence. */
export function antigravityCheckLine(check: AntigravityAccountCheck | undefined = antigravityAccountCheck()): string {
  if (!check) return 'Not checked against your account yet.';
  return check.listed
    ? `Checked against your account on ${day(check.at)}: Google lists the Antigravity agent for this key.`
    : `Checked against your account on ${day(check.at)}: Google did not confirm the Antigravity agent for this key (HTTP ${check.status}), so its first run may be refused.`;
}
