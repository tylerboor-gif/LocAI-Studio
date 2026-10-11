// ── redact.ts (v6.6.3 §2.2) — ONE RECURSIVE SECRET-REDACTION BOUNDARY ────────
// Every exported diagnostic bundle (safe or full) and every egress summary
// passes through `redactDeep`. "Full" means more content, never secrets.

const PATTERNS: RegExp[] = [
  /\bsk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{16,}/g,          // OpenAI / Anthropic / generic sk-
  /\bxai-[A-Za-z0-9_-]{16,}/g,                                      // xAI
  /\bAIza[0-9A-Za-z_-]{20,}/g,                                      // Google API keys
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,                                  // GitHub tokens
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,                                 // AWS access key ids
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,                                // Slack
  /\bhf_[A-Za-z0-9]{20,}/g,                                         // Hugging Face
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, // JWTs
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];
/** `Authorization: Bearer x`, `api_key=x`, `"apiKey": "x"`, `x-api-key: x`, `password=x` … */
const ASSIGNMENT = /((?:authorization|bearer|api[_-]?key|x-api-key|secret|password|passwd|access[_-]?token|refresh[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["']?(?:bearer\s+)?)([^\s"',;&]{8,})/gi;
const SECRET_KEY_NAME = /^(?:authorization|api[_-]?key|apikey|x-api-key|secret|password|passwd|access[_-]?token|refresh[_-]?token|client[_-]?secret|token|credential|credentials)$/i;

export const REDACTED = '[redacted]';

export function redactText(text: string): string {
  let out = text;
  for (const re of PATTERNS) out = out.replace(re, REDACTED);
  out = out.replace(ASSIGNMENT, (_m, lead: string) => `${lead}${REDACTED}`);
  return out;
}

/** Deep copy with every string redacted and secret-named fields blanked. */
export function redactDeep<T>(value: T, depth = 0): T {
  if (depth > 40) return value;
  if (typeof value === 'string') return redactText(value) as unknown as T;
  if (Array.isArray(value)) return value.map(v => redactDeep(v, depth + 1)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY_NAME.test(k) && typeof v === 'string' && v ? REDACTED : redactDeep(v, depth + 1);
    }
    return out as T;
  }
  return value;
}
