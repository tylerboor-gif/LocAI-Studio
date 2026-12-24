// ── scripts/tai-native/vault-mark.mjs (v6.8.8.13 session 3, Gate B) — what stands where a key was ──
//
// A provider key that LocAI Vault keeps is never in the page again, and yet every sender asks "is there a key?" and puts it in a header.
// So a mark takes its place: `locai-vault-key.openai`. It says which of LocAI Vault's keys a request needs, and is no secret. Whoever is
// about to make such a request (the page: src/utils/vaultClient.ts; the launcher: scripts/locai-vault-service.mjs) sees the mark in the
// credential header and hands the request to LocAI Vault, which drops the mark and sets the real key itself. A mark that slipped past
// both would only be refused by the provider. No Node import: the page reads this file too.
import { VAULT_MAX_BODY_BYTES, VAULT_PROVIDERS } from './vault-rules.mjs';

/** The most one request can carry through LocAI Vault. */
export { VAULT_MAX_BODY_BYTES };
export const VAULT_MARK_PREFIX = 'locai-vault-key.';
export const vaultMark = (provider) => `${VAULT_MARK_PREFIX}${provider}`;
/** The provider a mark names, or null for anything else (a real key above all). Pure. */
export function vaultMarkOf(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim(), provider = v.startsWith(VAULT_MARK_PREFIX) ? v.slice(VAULT_MARK_PREFIX.length) : '';
  return provider && Object.hasOwn(VAULT_PROVIDERS, provider) ? provider : null;
}
const CREDENTIAL_HEADERS = ['authorization', 'x-api-key', 'x-goog-api-key', 'api-key'];
/** The provider whose key a request's headers ask LocAI Vault for, or null. `get(name)` reads one header. Pure. */
export function markedProvider(get) {
  for (const name of CREDENTIAL_HEADERS) { const v = get(name), p = v == null ? null : vaultMarkOf(String(v).replace(/^Bearer\s+/i, '')); if (p) return p; }
  return null;
}
