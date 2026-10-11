/** Normalized Hub failure classes. Used at the production catch boundary. */
export function classifyHubFailure(detail: string): string {
  const t = detail.toLowerCase();
  if (/tool.*(?:ceiling|round.*(?:limit|budget)|allowance)/.test(t)) return 'tool-ceiling';
  if (/execution.*allowance|execution did not complete.*(?:running|budget_reached)/.test(t)) return 'execution-allowance';
  if (/cancel|abort/.test(t)) return 'cancelled';
  if (/ledger checkpoint|durable checkpoint|indexeddb is unavailable/.test(t)) return 'adapter-defect';
  if (/execution.*allowance|tool-round allowance|execution did not complete.*running/.test(t)) return 'execution-allowance';
  /* v6.7.9.1 §0B.6 — a provider that answered with an unreadable body or a
     non-contract envelope is neither a transport failure nor artifact logic. */
  if (/malformed provider response/.test(t)) return 'provider-response';
  if (/provider response contract violation/.test(t)) return 'provider-contract';
  /* v6.8.2.1 corrective-2 — a SPEND-GUARANTEE refusal ("cannot guarantee the $1.00 ceiling … unreported, unauthorized
     billing") is a cost-uncertainty stop, not an auth failure. It was matched by the bare `unauthorized` pattern below and
     shown as "class credential-required · Check this provider's key in Accounts" in the v6.8.2.1 live Roundtable. */
  if (/cannot guarantee the \$?[\d.]+ ceiling|unreported (?:and )?(?:unauthori[sz]ed )?billing|unknown pricing|price (?:is )?unknown/.test(t)) return 'cost-uncertainty';
  /* Authentication is a configuration/credential failure, never transport. */
  if (/\b401\b|unauthori[sz]ed(?! (?:billing|spend|exposure|unknown))|invalid api key|incorrect api key|authentication[_ ]error|credential (?:is )?(?:missing|not configured)/.test(t)) return 'credential-required';
  if (/timeout|timed out/.test(t)) return 'timeout';
  if (/empty completion|no content|blank reply/.test(t)) return 'empty-completion';
  if (/truncat|max_tokens|finish reason.?length/.test(t)) return 'truncated';
  if (/job ceiling|spend ceiling|budget/.test(t)) return 'spend-ceiling';
  /* v6.6.4 §8 — a usage/rate limit is a WORKER interruption (resumable), not a
     code failure and not the job's spend ceiling. */
  if (/rate.?limit|429|usage limit|quota|too many requests/.test(t)) return 'usage-limit';
  if (/context|too large|context window/.test(t)) return 'context-ceiling';
  if (/not found|404|unavailable|no such model/.test(t)) return 'provider-unavailable';
  if (/invalid|unsupported|incompatible/.test(t)) return 'invalid-config';
  if (/tool .*not|missing tool/.test(t)) return 'missing-tool';
  if (/execution capability mismatch|missing .*capability|enforceable .*network|network.*not supported|network.*unavailable/.test(t)) return 'invalid-config';
  if (/network|fetch|5\d\d|transport|socket disconnected|econnreset|enotfound/.test(t)) return 'transport';
  if (/verif/.test(t)) return 'verification';
  if (/runtime|cannot launch|missing entry/.test(t)) return 'runtime';
  return 'unknown';
}
