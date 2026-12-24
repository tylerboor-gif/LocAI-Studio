// ── scripts/remote/link-approvals.mjs (v6.8.8.13 session 4, Gate A3.5) — what waits for his yes, answered once, for exactly what was shown ──
//
// An approval is raised by TIA's mind (the Chrome window's, or TIA Home's), which holds the action and does it. Home keeps its fields, says
// what they mean in its own words (link-rules.mjs shownText), and lets one answer through:
//   1. a phone asks for a challenge: Home asks the mind whether the action still waits with the same arguments, then gives a number good
//      for one answer and two minutes;
//   2. the phone signs the SHA-256 of {requestId, capabilityId, arguments, terms, page, control, shown, challenge}, made from what it shows;
//   3. Home makes the same record itself, from its own fields, and takes the answer only when the digest and the signature match;
//   4. the first answer anywhere wins: at the Mac's own card, or from one phone. Every other is told it was already answered.
// What sends, deletes, spends, or is not known here is answered at the Mac, unless the device has a consent key of its own (none can be
// registered in this build).
import { createHash, randomBytes } from 'node:crypto';
import { LINK, approvalRecord, approveText, canonicalJson } from './tia-link-protocol.mjs';
import { signedBy } from './link-identity.mjs';
import { approvalTier, shownText } from './link-rules.mjs';

/** How long a phone may answer one. The card at the Mac stays for as long as the action waits. */
export const APPROVAL_MS = 10 * 60_000;
export const digestOf = (record) => createHash('sha256').update(canonicalJson(record)).digest('hex');
const no = (code, reason) => ({ ok: false, code, reason });
const SETTLED = 'That was already answered.', GONE = 'That is no longer waiting for you.';

export function createLinkApprovals({ now = () => Date.now(), emit = () => {}, clearNeed = () => {}, random = randomBytes, ttlMs = APPROVAL_MS }) {
  const all = new Map(), challenges = new Map();
  const fields = (a) => canonicalJson([a.capabilityId, a.arguments ?? {}, a.terms ?? null, a.page ?? null, a.control ?? null]);
  const view = (a) => ({ requestId: a.requestId, capabilityId: a.capabilityId, arguments: a.arguments, terms: a.terms, page: a.page, control: a.control, shown: shownText(a), tier: a.tier, macOnly: a.tier !== 'ordinary', at: a.at, expiresAt: a.expiresAt, ...(a.from ? { from: a.from } : {}), ...(a.needId ? { needId: a.needId } : {}) });
  function end(a, outcome, by) {
    if (a.state === 'settled') return;
    a.state = 'settled'; a.outcome = outcome;
    for (const [k, c] of challenges) if (c.requestId === a.requestId) challenges.delete(k);
    emit('approval.settled', { requestId: a.requestId, outcome, ...(by ? { by } : {}) });
    if (a.needId) clearNeed(a.needId);
  }
  /** While an answer is on its way to the mind, the mind's own word (it says how the action ended) waits for that answer to come back. */
  const elsewhere = (a, outcome, by) => { if (a.state === 'claimed') a.other = { outcome, by }; else end(a, outcome, by); };
  /** Ends a claimed one by what came back: it took this answer, or it had another first, or it is gone. */
  const finish = (a, took, outcome, by) => {
    // The mind began and did not say how it ended: nothing is claimed either way. The mind's own word ends it when it comes; a mind that is gone has none to give.
    if (took === null && (!a.other || a.other.outcome === 'gone')) { if (a.other) end(a, 'gone', null); else a.state = 'unsure'; return no('failed', 'Your Mac did not say whether it took that. Look at it there.'); }
    if (took) { end(a, outcome, by); return { ok: true, result: { outcome } }; }
    const o = a.other ?? { outcome: 'gone', by: null }; end(a, o.outcome, o.by);
    return o.outcome === 'gone' ? no('gone', GONE) : no('already-settled', SETTLED);
  };
  const waiting = (id) => { const a = all.get(id); if (a && a.state === 'waiting' && now() >= a.expiresAt) end(a, 'expired', null); return a; };
  function tidy() { for (const a of all.values()) { waiting(a.requestId); if (a.state !== 'waiting' && a.state !== 'claimed' && now() - a.at > 2 * ttlMs) all.delete(a.requestId); } for (const [k, c] of challenges) if (now() >= c.expiresAt) challenges.delete(k); }
  /** The key an answer to this must be signed with: the device's own, or its consent key for what is the Mac's; null when it has none. */
  const keyFor = (a, d) => (a.tier === 'ordinary' ? d.publicKey : d.consentKey) ?? null;
  const MAC_ONLY = (a) => no('mac-only', `${{ send: 'Something that sends', delete: 'Something that deletes', spend: 'Something that spends money' }[a.tier] ?? 'This'} is answered at your Mac.`);

  return {
    tidy, pending: () => { tidy(); return [...all.values()].filter((a) => a.state === 'waiting').map(view); },
    /** A mind raises one. `mind`: {id, live(requestId), settle(requestId, approved, fields, by)}; `settle` says true, false (it did not) or null (nobody knows). Said again with the same fields: once. */
    ask(a, mind) {
      const had = all.get(a.requestId);
      // One whose mind's line only broke for a moment is raised again when it is back; an answered one never is.
      if (had && had.outcome !== 'gone' && (had.state !== 'waiting' || fields(had) === fields(a))) return;
      const rec = { requestId: a.requestId, capabilityId: a.capabilityId, arguments: a.arguments ?? {}, terms: a.terms ?? null, page: a.page ?? null, control: a.control ?? null, from: a.from, needId: a.needId, tier: approvalTier(a.capabilityId, a.effect), at: now(), expiresAt: now() + ttlMs, state: 'waiting', mind };
      for (const [k, c] of challenges) if (c.requestId === a.requestId) challenges.delete(k);   // asked anew with other fields: what was signed for the old ones is void
      all.set(rec.requestId, rec); tidy(); emit('approval.asked', view(rec));
    },
    /** It was answered where it was raised (his card at the Mac), or that place is gone. */
    settled(requestId, outcome, by, mindId = null) { const a = all.get(requestId); if (a && a.state !== 'settled' && (!mindId || a.mind.id === mindId)) elsewhere(a, outcome, by ?? null); },
    dropMind(mindId) { for (const a of all.values()) if (a.mind.id === mindId && a.state !== 'settled') elsewhere(a, 'gone', null); },
    dropDevice(deviceId) { for (const [k, c] of challenges) if (!deviceId || c.deviceId === deviceId) challenges.delete(k); },
    async challenge(d, requestId) {
      const a = waiting(requestId);
      if (!a) return no('gone', GONE);
      if (a.state !== 'waiting') return no('already-settled', SETTLED);
      if (!keyFor(a, d)) return MAC_ONLY(a);
      const live = await a.mind.live(requestId);
      if (a.state !== 'waiting') return no('already-settled', SETTLED);
      if (!live) { end(a, 'gone', null); return no('gone', GONE); }
      if (fields({ ...live, capabilityId: live.capabilityId ?? a.capabilityId }) !== fields(a)) return no('stale', 'That has changed since it was shown. Look at it again.');
      const challenge = random(32).toString('base64url'), expiresAt = Math.min(now() + LINK.approvalChallengeMs, a.expiresAt);
      challenges.set(challenge, { requestId, deviceId: d.id, expiresAt }); while (challenges.size > 500) challenges.delete(challenges.keys().next().value);
      return { ok: true, result: { ...view(a), challenge, challengeExpiresAt: expiresAt } };
    },
    /** One signed yes. Its challenge is spent whatever comes of it. */
    async approve(d, { requestId, digest, signature, challenge }) {
      const c = challenges.get(challenge); challenges.delete(challenge);
      const a = waiting(requestId);
      if (!a) return no('gone', GONE);
      if (a.state !== 'waiting') return no('already-settled', SETTLED);
      if (!c || c.requestId !== requestId || c.deviceId !== d.id || now() >= c.expiresAt) return no('bad-challenge', 'That took too long, or was used once already. Look at it again and answer.');
      const key = keyFor(a, d); if (!key) return MAC_ONLY(a);
      if (digest !== digestOf(approvalRecord(a, shownText(a), challenge))) return no('stale', 'That is not what your Mac is asking about. Look at it again.');
      if (!signedBy(key, approveText(digest, d.id), signature)) return no('bad-signature', 'Your phone’s signature did not match.');
      a.state = 'claimed';   // before anything is waited for: a second yes from here on finds it taken
      const by = `owner on ${d.name}`.slice(0, 80);
      let took; try { took = await a.mind.settle(requestId, true, { capabilityId: a.capabilityId, arguments: a.arguments }, by); } catch { took = null; }
      return finish(a, took, 'approved', by);
    },
    /** A no needs no signature: it stops something. */
    async decline(who, requestId) {
      const a = waiting(requestId);
      if (!a) return no('gone', GONE);
      if (a.state !== 'waiting') return no('already-settled', SETTLED);
      a.state = 'claimed';
      const by = `owner on ${who.name}`.slice(0, 80);
      let took; try { took = await a.mind.settle(requestId, false, { capabilityId: a.capabilityId, arguments: a.arguments }, by); } catch { took = null; }
      return finish(a, took, 'declined', by);
    },
  };
}
