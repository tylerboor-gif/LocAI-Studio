/* ── RuntimePanel (v6.6.6.8 AR2-04/05) — the owner's side of the front desk phone ─
   Permission card: EXACTLY what leaves the machine, the target model/tool/file
   scope, the estimate state (full / partial / unknown), the effective ceiling
   (min of what the artifact requested and the host allows), and the requested
   manifest verbatim. Session panel: grants with Revoke (stops future calls at
   once; already-dispatched receipts stay truthful), spend vs ceiling, receipts,
   and the fresh-state rule. Reads only store snapshots; writes only on clicks. */
import { useState, useSyncExternalStore } from 'react';
import { runtimePermissions, subscribeRuntimePermissions, answerRuntimePermission, type PendingPermission } from '../utils/runtimeDeps';
import { formatUsd } from '../utils/hubCost';
import { runtimeSession, runtimeReceipts, sessionGrants, revokeRuntimeGrant, subscribeRuntimeHost, runtimeHostVersion } from '../utils/artifactRuntimeHost';

const usd = (n: number) => (Number.isFinite(n) ? `$${n.toFixed(2)}` : 'host maximum');
/* v6.8.7.5 Gate 6a — money SPENT uses the Hub's own format: an amount under one cent shows its digits, never "$0.00". */
const spent = (n: number) => formatUsd(n);

export function RuntimePermissionCard({ p }: { p: PendingPermission }) {
  const [limit, setLimit] = useState('');
  const owner = limit.trim() ? Math.max(0, Number(limit)) : undefined;
  const q = p.prompt;
  return (
    <div className="rt-perm" role="dialog" aria-label={`Permission: ${q.capability}`} data-runtime-permission={q.capability}>
      <div className="rt-perm-h"><strong>{q.artifactTitle ?? 'This artifact'}</strong> <span className="hub-fine">r{q.revision}</span> asks to use <b>{q.capability}</b></div>
      <dl className="rt-perm-facts">
        <div><dt>Target</dt><dd data-rt-target>{q.target}</dd></div>
        <div><dt>Leaves this machine</dt><dd data-rt-egress>{q.egress}</dd></div>
        {q.pricing && <div><dt>Cost</dt><dd data-rt-pricing>{q.pricing}</dd></div>}
        <div><dt>Effective ceiling</dt><dd data-rt-ceiling>{usd(q.ceilingPreview.maxSpendUsd)} · {Number.isFinite(q.ceilingPreview.maxCalls) ? q.ceilingPreview.maxCalls : 'host max'} calls · {Number.isFinite(q.ceilingPreview.maxOutputTokens) ? q.ceilingPreview.maxOutputTokens : 'host max'} output tokens (the lower of what the artifact requested and the host allows)</dd></div>
        <div><dt>Requested manifest</dt><dd><code className="rt-manifest" data-rt-requested>{JSON.stringify(q.requested)}</code></dd></div>
      </dl>
      {q.capability === 'model.invoke' && (
        <label className="hub-field rt-limit"><span>Your spend limit for this session (optional, $)</span><input inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value)} placeholder={usd(q.ceilingPreview.maxSpendUsd)} data-rt-owner-limit /></label>
      )}
      <div className="rt-perm-actions">
        <button type="button" className="btn btn-ghost" data-rt-decision="deny" onClick={() => answerRuntimePermission(p.id, { decision: 'deny' })}>Deny</button>
        <button type="button" className="btn btn-ghost" data-rt-decision="once" onClick={() => answerRuntimePermission(p.id, { decision: 'once', maxSpendUsd: owner })}>Allow once</button>
        <button type="button" className="btn btn-primary" data-rt-decision="session" onClick={() => answerRuntimePermission(p.id, { decision: 'session', maxSpendUsd: owner })}>Allow for this session</button>
      </div>
    </div>
  );
}

/** v6.8.7.5 Gate 3b — the page's pending permission requests, anchored at the top edge of the artifact stage (over the
 *  artifact, never below it). Each pulses: it is the one thing to answer before the page can go on. */
export function RuntimePermissionOverlay({ sessionId }: { sessionId: string | null }) {
  const perms = useSyncExternalStore(subscribeRuntimePermissions, runtimePermissions, runtimePermissions);
  const mine = sessionId ? perms.filter(p => p.prompt.sessionId === sessionId) : [];
  if (!mine.length) return null;
  return (
    <div className="rt-perm-overlay" data-runtime-permission-overlay={mine.length}>
      {mine.map(p => <div key={p.id} className="rt-perm-slot is-next" data-next-step="permission"><RuntimePermissionCard p={p} /></div>)}
    </div>
  );
}

export function RuntimeSessionPanel({ sessionId, prompts = true }: { sessionId: string | null; /** Gate 3b — false when the stage shows the prompts itself. */ prompts?: boolean }) {
  useSyncExternalStore(subscribeRuntimeHost, runtimeHostVersion, runtimeHostVersion);
  const perms = useSyncExternalStore(subscribeRuntimePermissions, runtimePermissions, runtimePermissions);
  const s = sessionId ? runtimeSession(sessionId) : undefined;
  if (!s) return null;
  const mine = perms.filter(p => p.prompt.sessionId === s.id);
  const grants = sessionGrants(s.id);
  const receipts = runtimeReceipts(s.artifactId, s.revision).filter(r => r.sessionId === s.id).slice(-8).reverse();
  const requested = s.request ? (['model.invoke', 'tool.invoke', 'file.read'] as const).filter(c => s.request![c]) : [];
  if (!requested.length && !receipts.length) return null;
  return (
    <section className="rt-panel" aria-label="Artifact Runtime II" data-runtime-panel>
      {prompts && mine.map(p => <RuntimePermissionCard key={p.id} p={p} />)}
      <div className="rt-panel-h"><strong>Runtime II</strong> <span className="hub-fine">requests {requested.join(', ') || 'nothing host-mediated'} · spent {spent(s.spentUsd)} this session</span></div>
      <p className="hub-fine" data-rt-fresh>Each revision starts with fresh runtime state and no permissions. Nothing carries over from an earlier revision.</p>
      {grants.length > 0 && (
        <ul className="rt-grants">{grants.map(g => (
          <li key={g.id} data-rt-grant={g.id} data-state={g.revokedAt ? 'revoked' : g.scope === 'once' && g.consumedAt ? 'consumed' : 'active'}>
            <span>{g.capability} · {g.scope === 'once' ? 'once' : 'this session'}{g.maxSpendUsd !== undefined ? ` · your limit ${usd(g.maxSpendUsd)}` : ''} · {g.revokedAt ? 'revoked' : g.scope === 'once' && g.consumedAt ? 'used' : 'active'}</span>
            {!g.revokedAt && !(g.scope === 'once' && g.consumedAt) && <button type="button" className="hub-linkbtn" data-rt-revoke={g.id} onClick={() => revokeRuntimeGrant(s.id, g.id)}>Revoke</button>}
          </li>
        ))}</ul>
      )}
      {receipts.length > 0 && (
        <ol className="rt-receipts">{receipts.map(r => (
          <li key={r.requestId} data-rt-receipt={r.requestId} data-status={r.states.at(-1)?.state}>
            <b>{r.capability}</b> {r.target ? `→ ${r.target}` : ''} · {r.states.at(-1)?.state}{r.error ? ` · ${r.error.code}: ${r.error.reason}` : ''}{r.spendUsd != null ? ` · ${spent(r.spendUsd)}` : ''}{r.revokedDuringFlight ? ' · dispatched before you revoked' : ''}
          </li>
        ))}</ol>
      )}
    </section>
  );
}
