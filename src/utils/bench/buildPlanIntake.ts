// ── buildPlanIntake.ts (v6.8.6.2 Gate I) — ONE WAY A PLAN BECOMES A FROZEN RECEIPT ──
// Extracted unchanged from the Hub composer's Build From Plan attach (§7.1) so a
// plan that arrives as text (the integration batch's combined plan) is read,
// hashed, parsed and frozen by exactly the same code as a plan the owner picks
// from disk. A plan LocAI cannot parse is refused with the parser's own message.
import { parseBuildPlanClaims, verifyParserCompleteness } from './planClaims';
import { freezePlanReceipt, sha256Hex, type FrozenPlanReceipt } from './receipts';
import { buildSelfBuildManifest } from './buildManifest';

export async function freezeBuildPlanText(name: string, text: string): Promise<FrozenPlanReceipt> {
  const manifest = parseBuildPlanClaims(text);
  const omissions = verifyParserCompleteness(text, manifest);
  if (omissions.length) throw new Error(omissions[0]);
  const receipt = await freezePlanReceipt({
    path: name,
    markdownBytes: new TextEncoder().encode(text).length,
    markdownSha256: await sha256Hex(text),
    manifest,
  });
  /* v6.6.6.9 WS-F — the canonical execution manifest, derived (never hand-written). */
  receipt.buildManifest = buildSelfBuildManifest([{ doc: { role: 'primary', order: 0, name, sha256: receipt.sha256 }, markdown: text, manifest }]);
  receipt.claims = receipt.buildManifest.claims;
  return receipt;
}

/** §12 — stage the same bytes through the bench's bounded intake so qualification can read them
 *  from disk. Optional (no launcher = no path); a SHA mismatch is never recorded as staged. */
export async function stageBuildPlan(receipt: FrozenPlanReceipt, name: string, text: string): Promise<FrozenPlanReceipt> {
  try {
    const base64 = btoa(String.fromCharCode(...new TextEncoder().encode(text)));
    const res = await fetch('/launcher/bench/intake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'build-plan', name, base64 }) });
    const staged = await res.json() as { path?: string; sha256?: string };
    if (res.ok && staged.path && staged.sha256 === receipt.sha256) return { ...receipt, stagedPath: staged.path };
  } catch { /* launcher not running; the receipt is still valid */ }
  return receipt;
}
