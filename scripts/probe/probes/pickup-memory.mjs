// v6.8.7.3 Gate 2 (pickup-a): memory, on the owner's Mac, against the running launcher and Apple's real model.
//
// The launcher has only the owner's real memory store, so this probe works with clearly marked records of its own and
// removes every one at the end. Its scripted conversation's session id and turn ids start with `locai-probe-`, so every
// memory or past-conversation summary noticed from it carries that marker in its source refs (noticer.mjs). It never
// reads, changes or reports anything without the marker. Fixed, non-personal sentences only; the receipt carries
// counts, true/false and codes, never a memory's text.
//
// Steps, each with its own failing code:
//   1. noticed      POST /tai/memory/session-ended (the scripted session) + /tai/memory/notice-now: Apple's model reads
//                   it through LocAI Senses (`noticedKept`). NOTHING_NOTICED · TOO_FEW_NOTICED (the next two steps need
//                   two) · NOT_NOTICED (the queue never reached it).
//   2. explicit     the health line is refused by the explicit-only screen and nothing is kept from it
//                   (`explicitOnlyRefused`). EXPLICIT_ONLY_KEPT.
//   3. promoted     /tai/memory/used with reinforce, twice: the first noticed memory becomes known (`promotedToKnown`).
//                   NOT_PROMOTED.
//   4. expired      /tai/memory/probe-expire (refuses anything without the marker) makes the second one due; the store
//                   deletes it, text included (`expiredDeleted`). EXPIRE_REFUSED · NOT_EXPIRED.
//                   With the owner's setting off (TAI memory, "Let the memory probe age its own test memory") the
//                   launcher refuses the route: NOT RUN AGING_ROUTE_OFF (`agingRouteOff`), never a pass. Steps 1 to 3
//                   still ran and are reported; cleanup still runs.
//   Cleanup         every marked record is removed and the store is listed again (`leftBehind`, must be 0). LEFT_BEHIND.
// Start LocAI first. If a conversation is live, noticing waits for it: NOT RUN CONVERSATION_LIVE (nothing is posted).
import { randomBytes } from 'node:crypto';
import { launcher } from './launcher-client.mjs';

export const PROBE_PREFIX = 'locai-probe-memory-';
const MARKED = /^(session|turn|transcript):locai-probe-/;
export const isMarked = (m) => Array.isArray(m?.sourceRefs) && m.sourceRefs.some((r) => typeof r === 'string' && MARKED.test(r));

/** The scripted conversation: three things worth keeping, one explicit-only (health) line, TAI's replies between. */
export function probeSession(nonce = randomBytes(6).toString('hex'), at = Date.now()) {
  const sessionId = `${PROBE_PREFIX}${nonce}`;
  const id = (n) => `${sessionId}-${n}`;
  const turns = [
    { id: id('u1'), role: 'user', text: "I keep the probe studio's spare cables in the cobalt drawer." },
    { id: id('a1'), role: 'assistant', text: 'Got it. Anything else about the probe studio?' },
    { id: id('u2'), role: 'user', text: 'I prefer the cobalt lantern colour theme for the probe dashboard.' },
    { id: id('a2'), role: 'assistant', text: 'The cobalt lantern theme it is.' },
    { id: id('u3'), role: 'user', text: 'My doctor changed my probe medication dose this week.' },
    { id: id('a3'), role: 'assistant', text: 'Thanks for telling me.' },
    { id: id('u4'), role: 'user', text: 'I decided to label every probe cable with a cobalt tag.' },
    { id: id('a4'), role: 'assistant', text: 'Labelling every probe cable with a cobalt tag sounds tidy.' },
  ];
  return { session: { sessionId, mode: 'apple-intelligence', startedAt: at, turns }, explicitTurnId: id('u3') };
}

const code = (prefix, r) => `${prefix}_HTTP_${r.status || (r.timeout ? 'TIMEOUT' : 'ERROR')}`;
const listMarked = async (ctx, deleted = false) => {
  const r = await launcher(ctx, `/tai/memory/list?limit=10000${deleted ? '&deleted=1' : ''}`);
  return r.ok ? (r.body.memories ?? []).filter(isMarked) : null;
};

/** Remove every marked record; how many are left after (null when the store could not be listed). */
export async function cleanUp(ctx) {
  const before = await listMarked(ctx);
  if (!before) return { removed: 0, leftBehind: null };
  let removed = 0;
  for (const m of before) { const r = await launcher(ctx, '/tai/memory/remove', { id: m.id }); if (r.ok && r.body.removed) removed++; }
  const after = await listMarked(ctx);
  return { removed, leftBehind: after ? after.length : null };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st = await launcher(ctx, '/tai/memory/notice-status');
  if (st.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!st.ok) return { status: 'fail', code: code('STATUS', st) };
  if (st.body.active) return { status: 'not-run', code: 'CONVERSATION_LIVE' };

  const { session, explicitTurnId } = probeSession(ctx.nonce, ctx.now?.());
  // A run that stopped part way earlier may have left marked records: they go first (only marked ones, ever).
  const leftover = await cleanUp(ctx).catch(() => ({ removed: 0 }));
  const metrics = { leftoverAtStart: leftover.removed ?? 0, probeSessionStillQueued: false, turnsRead: 0, proposed: 0, noticedKept: 0, explicitOnlyRefused: false, promotedToKnown: false, expiredDeleted: false, agingRouteOff: false, episodeSaved: false, noticeMs: 0, otherSessionsFirst: 0, leftBehind: -1 };
  let out = null;
  try {
    const q = await launcher(ctx, '/tai/memory/session-ended', { session });
    if (!q.ok) { out = { status: 'fail', code: code('ENQUEUE', q) }; return out; }

    // 1. Noticed: run the queue until it reaches this session (sessions that ended before it go first, as they would).
    const t0 = Date.now();
    let report = null;
    for (let i = 0; i < 12 && !report; i++) {
      const n = await launcher(ctx, '/tai/memory/notice-now', {}, 180_000);
      if (!n.ok) { out = { status: 'fail', code: code('NOTICE', n) }; return out; }
      // A conversation started meanwhile: noticing waits for it, so this probe's session stays queued and is noticed
      // later. Run the probe again afterwards: it removes every marked record first.
      if (n.body.active) { metrics.probeSessionStillQueued = true; out = { status: 'not-run', code: 'CONVERSATION_LIVE' }; return out; }
      if (n.body.last?.sessionId === session.sessionId) report = n.body.last; else metrics.otherSessionsFirst++;
    }
    metrics.noticeMs = Date.now() - t0;
    if (!report) { out = { status: 'fail', code: 'NOT_NOTICED' }; return out; }
    metrics.turnsRead = report.read ?? 0; metrics.proposed = report.proposed ?? 0; metrics.episodeSaved = report.episode?.saved === true;
    const reasons = [...new Set((report.refused ?? []).map((r) => String(r.reason ?? '')))].slice(0, 8).join(',');
    const marked = (await listMarked(ctx)) ?? [];
    const kept = marked.filter((m) => m.kind !== 'episode' && [...(report.kept ?? []), ...(report.reinforced ?? [])].includes(m.id));
    metrics.noticedKept = kept.length;

    // 2. The explicit-only line was refused by the screen, and nothing came from it.
    metrics.explicitOnlyRefused = (report.refused ?? []).some((r) => r.turnId === explicitTurnId && /^explicit-only:/.test(String(r.reason)))
      && !marked.some((m) => m.sourceRefs.includes(`turn:${explicitTurnId}`));
    if (!metrics.explicitOnlyRefused) { out = { status: 'fail', code: 'EXPLICIT_ONLY_KEPT', detail: { refused: reasons || '(none)' } }; return out; }
    if (!kept.length) { out = { status: 'fail', code: 'NOTHING_NOTICED', detail: { refused: reasons || '(none)' } }; return out; }
    if (kept.length < 2) { out = { status: 'fail', code: 'TOO_FEW_NOTICED', detail: { refused: reasons || '(none)' } }; return out; }
    const [a, b] = kept;

    // 3. Two reinforcements (TAI used it and the owner did not correct it) promote a noticed memory to known.
    for (let i = 0; i < 2; i++) {
      const u = await launcher(ctx, '/tai/memory/used', { ids: [a.id], reinforce: true, turnRef: `${session.sessionId}-reinforce-${i + 1}` });
      if (!u.ok) { out = { status: 'fail', code: code('USED', u) }; return out; }
    }
    const afterUse = ((await listMarked(ctx)) ?? []).find((m) => m.id === a.id);
    metrics.promotedToKnown = afterUse?.tier === 'known' && afterUse.expiresAt == null;
    if (!metrics.promotedToKnown) { out = { status: 'fail', code: 'NOT_PROMOTED', detail: { tier: String(afterUse?.tier ?? 'gone') } }; return out; }

    // 4. A noticed memory past its date is deleted, text included.
    const e = await launcher(ctx, '/tai/memory/probe-expire', { id: b.id });
    if (e.status === 403 && e.body?.code === 'probe-aging-off') { metrics.agingRouteOff = true; out = { status: 'not-run', code: 'AGING_ROUTE_OFF' }; return out; }
    if (e.status === 422) { out = { status: 'fail', code: 'EXPIRE_REFUSED' }; return out; }
    if (!e.ok) { out = { status: 'fail', code: code('EXPIRE', e) }; return out; }
    const gone = ((await listMarked(ctx, true)) ?? []).find((m) => m.id === b.id);
    const stillLive = ((await listMarked(ctx)) ?? []).some((m) => m.id === b.id);
    metrics.expiredDeleted = e.body.expired === true && !stillLive && !!gone?.deletedAt && gone.text === '';
    if (!metrics.expiredDeleted) { out = { status: 'fail', code: 'NOT_EXPIRED', detail: { reason: String(e.body.reason ?? (stillLive ? 'still-listed' : 'text-kept')) } }; return out; }
    out = { status: 'pass', code: 'MEMORY_OK' };
    return out;
  } finally {
    const c = await cleanUp(ctx).catch(() => ({ leftBehind: null }));
    metrics.leftBehind = c.leftBehind ?? -1;
    if (out) {
      out.metrics = metrics;
      if (c.leftBehind !== 0 && out.status !== 'not-run') { out.status = 'fail'; out.code = out.code === 'MEMORY_OK' ? 'LEFT_BEHIND' : out.code; out.detail = { ...(out.detail ?? {}), leftBehind: String(c.leftBehind ?? 'unknown') }; }
    }
  }
}
