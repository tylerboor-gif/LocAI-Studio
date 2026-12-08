// ── scripts/tai-standing/claims.mjs (v6.8.8.6 session 2, Gate A5) — one claim per action that changes something ──
//
// Before a capability that changes something runs (create, send, delete, interact, spend), the page claims its action id
// here. The first claim wins; a second window, another browser, or a retry after a restart asking for the same id gets the
// first one's record back and does not run. The outcome is written here when the action ends.
// A claim with no recorded outcome reads as "uncertain" once its claimer is gone: after a launcher restart (another boot),
// or once it has been held longer than CLAIM_HELD_MS. It is never run again by itself; only a new action id runs.
// The pattern is the automation approvals' claim (scripts/tai-store/triggers.mjs, pending/claim). One small file beside
// the standing state (`action-claims.json`); ids, capability ids, titles, a digest of the parameters and outcomes only.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export const CLAIMS_SCHEMA = 'locai-tai-action-claims/1';
export const CLAIMS_MAX = 1000;
/** A claim held this long with no outcome is no longer "in progress" (the longest native call LocAI makes is 2 minutes). */
export const CLAIM_HELD_MS = 10 * 60_000;
export const CLAIM_OUTCOMES = Object.freeze(['completed', 'failed', 'uncertain']);
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').slice(0, n) : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function sanitizeClaim(c) {
  if (!c || typeof c !== 'object') return null;
  const actionId = str(c.actionId, 160);
  if (!actionId) return null;
  return { actionId, capabilityId: str(c.capabilityId, 80), title: str(c.title, 160), paramsDigest: str(c.paramsDigest, 80), claimedAt: num(c.claimedAt) ?? 0,
    boot: str(c.boot, 40), page: str(c.page, 60), outcome: CLAIM_OUTCOMES.includes(c.outcome) ? c.outcome : null, outcomeAt: num(c.outcomeAt), detail: str(c.detail, 300) || null };
}

/** How a claim reads now: its outcome, else in progress while its claimer may still be running it, else uncertain. */
export function claimReading(c, { boot, now }) {
  if (c.outcome) return c.outcome;
  return c.boot === boot && now - c.claimedAt < CLAIM_HELD_MS ? 'in-progress' : 'uncertain';
}

export function createActionClaims({ dir, now = () => Date.now(), boot = randomBytes(8).toString('hex') }) {
  const file = join(dir, 'action-claims.json');
  let cache = null;
  const load = () => {
    if (cache) return cache;
    try { const doc = JSON.parse(readFileSync(file, 'utf8')); cache = doc?.schema === CLAIMS_SCHEMA && Array.isArray(doc.claims) ? doc.claims.map(sanitizeClaim).filter(Boolean) : []; }
    catch { cache = []; }
    return cache;
  };
  const write = (list) => {
    // Keep every claim without an outcome; drop the oldest finished ones beyond the bound.
    let kept = list;
    if (list.length > CLAIMS_MAX) { const open = list.filter((c) => !c.outcome), done = list.filter((c) => c.outcome); kept = [...open, ...done.slice(-(CLAIMS_MAX - open.length))]; }
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmp = `${file}.tmp-${process.pid}`;
    writeFileSync(tmp, JSON.stringify({ schema: CLAIMS_SCHEMA, claims: kept }, null, 2), { mode: 0o600 });
    renameSync(tmp, file);
    cache = kept;
  };
  const view = (c) => ({ ...c, reading: claimReading(c, { boot, now: now() }) });
  return {
    /** Claim an action id. `{ ok: true, claim }` for the first; `{ ok: false, existing }` with the first one's record after. */
    claim(body) {
      const c = sanitizeClaim({ ...body, claimedAt: now(), boot, outcome: null, outcomeAt: null, detail: null });
      if (!c) return { ok: false, error: 'An action claim needs an action id.' };
      const list = load(), prior = list.find((x) => x.actionId === c.actionId);
      if (prior) return { ok: false, existing: view(prior) };
      write([...list, c]);
      return { ok: true, claim: view(c) };
    },
    /** Record how a claimed action ended. A claim already finished keeps its first outcome. */
    finish(body) {
      const actionId = str(body?.actionId, 160), outcome = CLAIM_OUTCOMES.includes(body?.outcome) ? body.outcome : null;
      if (!actionId || !outcome) return { ok: false, error: 'A finish needs an action id and an outcome.' };
      const list = load(), i = list.findIndex((x) => x.actionId === actionId);
      if (i < 0) return { ok: false, error: 'No claim with that action id.' };
      if (list[i].outcome) return { ok: true, claim: view(list[i]), already: true };
      const next = { ...list[i], outcome, outcomeAt: now(), detail: str(body?.detail, 300) || null };
      write(list.map((x, j) => (j === i ? next : x)));
      return { ok: true, claim: view(next) };
    },
    read(actionId) { const c = load().find((x) => x.actionId === str(actionId, 160)); return c ? view(c) : null; },
    boot,
  };
}
