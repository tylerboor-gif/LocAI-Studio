import {accountSpine,accountBoardKey} from '../components/accountSpine';
import {AccountSection,AccountDiagnostics} from '../components/AccountSection';
import {providerOperatorWidgets} from '../components/ProviderOperatorWidgets';
import {ApiConsole} from '../components/ApiConsole';
import {SpendLedger} from '../components/SpendLedger';
import {BalancePresentation} from '../components/ProviderBalance';
import type React from 'react';
import { useState, useRef, useEffect, useCallback } from 'react';
import type { HistoryEntry } from '../types';
import { keychainWords, subscribeVault, vaultInUse, vaultKeyFor } from '../utils/vaultClient';
import { forgetKey, keepInKeychain } from '../utils/vaultMigration';
import { getMgmtKey, saveMgmtKey, getTeamId, saveTeamId, clearMgmtCredentials, MGMT_CLEARED_EVENT } from '../hooks/useStorage';
import { WidgetBoard } from '../components/WidgetBoard';
import { WorkLogCard } from '../components/WorkLogPanel';
import {
  validateMgmtKey, listApiKeys, updateApiKeyAcls,
  listModels, listEndpoints,
  getCreditBalance, getSpendingLimits, setSpendingLimit,
  getMonthUsage, getInvoicePreview,
  centsToUsd,
  type MgmtApiKey, type PrepaidBalance, type SpendingLimits,
  type UsageData, type InvoicePreview, type MgmtModel, type MgmtEndpoint,
} from '../utils/management';

interface Props {
 onOpenConnections?:()=>void;
  /** v6.0 — widgets the shell adds to this board (Notes by tab moved here from the Gallery). */
  extraWidgets?: Array<{ id: string; title: string; defaultSpan?: number; node: React.ReactNode }>;

  totalSpend: number;
  history: HistoryEntry[];
  apiKey: string;
  openaiKey?: string;
  onLogout: () => void;
  onImportHistory?: (entries: HistoryEntry[]) => void;
  onImportPrompts?: (saved: unknown[], system: unknown[]) => void;
  onCreditBalanceChange?: (balance: number | null) => void;
}

// ── Mini bar chart ─────────────────────────────────────────────────────────────
function UsageChart({ data }: { data: UsageData }) {
  type DayPoint = { label: string; value: number };
  const days: DayPoint[] = [];
  (data.timeSeries ?? []).forEach(series => {
    (series.data ?? []).forEach(pt => {
      if (!pt.time) return;
      const d = new Date(pt.time);
      const label = `${d.getMonth() + 1}/${d.getDate()}`;
      const cents = pt.amount?.usdCents ?? pt.amountMicro?.usdCents ?? '0';
      const existing = days.find(x => x.label === label);
      if (existing) existing.value += parseFloat(cents) / 100;
      else days.push({ label, value: parseFloat(cents) / 100 });
    });
  });

  if (days.length === 0) return (
    <div className="account-empty">No usage data for this month yet</div>
  );

  const maxVal = Math.max(...days.map(d => d.value), 0.001);
  return (
    <div>
      <div className="account-usage-bars">
        {days.slice(-30).map((day, i) => (
          <div key={i}
            title={`${day.label}: $${day.value.toFixed(4)}`}
            className="account-usage-bar" style={{height: `${Math.max(4, (day.value / maxVal) * 100)}%`}}
          />
        ))}
      </div>
      <div className="account-chart-caption">
        <span>{days[0]?.label}</span>
        <span>${days.reduce((s, d) => s + d.value, 0).toFixed(2)} this month</span>
        <span>{days[days.length - 1]?.label}</span>
      </div>
    </div>
  );
}

// ── ACL Editor for an API key ──────────────────────────────────────────────────
function AclEditor({ apiKey: keyObj, mgmtKey, availableModels, availableEndpoints, onSaved }: {
  apiKey: MgmtApiKey;
  mgmtKey: string;
  availableModels: MgmtModel[];
  availableEndpoints: MgmtEndpoint[];
  onSaved: (newAcls: string[]) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [acls, setAcls] = useState<string[]>(keyObj.aclStrings ?? []);

  const hasWildcard = (prefix: string) => acls.includes(prefix + '*');
  const hasSpecific = (val: string) => acls.includes(val);

  function toggleWildcard(prefix: string) {
    const wc = prefix + '*';
    setAcls(prev => prev.includes(wc)
      ? prev.filter(a => a !== wc)
      : [...prev.filter(a => !a.startsWith(prefix)), wc]);
  }

  function toggleSpecific(val: string, prefix: string) {
    setAcls(prev => {
      const withoutWildcard = prev.filter(a => a !== prefix + '*');
      return withoutWildcard.includes(val)
        ? withoutWildcard.filter(a => a !== val)
        : [...withoutWildcard, val];
    });
  }

  async function save() {
    setSaving(true); setError('');
    try {
      await updateApiKeyAcls(mgmtKey, keyObj.apiKeyId, acls);
      onSaved(acls);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally { setSaving(false); }
  }

  const modelPrefix = 'api-key:model:';
  const endpointPrefix = 'api-key:endpoint:';

  return (
    <div className="account-inset">
      <div className="account-columns">
        {/* Models */}
        <div>
          <div className="account-subhead">Models</div>
          <label className="account-check">
            <input type="checkbox" checked={hasWildcard(modelPrefix)}
              onChange={() => toggleWildcard(modelPrefix)} />
            All models (wildcard)
          </label>
          {!hasWildcard(modelPrefix) && availableModels.map(m => {
            const id = m.modelId ?? m.id ?? '';
            const val = `${modelPrefix}${id}`;
            return (
              <label key={id} className="account-check">
                <input type="checkbox" checked={hasSpecific(val)}
                  onChange={() => toggleSpecific(val, modelPrefix)} />
                {id || m.name}
              </label>
            );
          })}
        </div>

        {/* Endpoints */}
        <div>
          <div className="account-subhead">Endpoints</div>
          <label className="account-check">
            <input type="checkbox" checked={hasWildcard(endpointPrefix)}
              onChange={() => toggleWildcard(endpointPrefix)} />
            All endpoints (wildcard)
          </label>
          {!hasWildcard(endpointPrefix) && availableEndpoints.map(ep => {
            const id = ep.endpoint ?? ep.id ?? '';
            const val = `${endpointPrefix}${id}`;
            return (
              <label key={id} className="account-check">
                <input type="checkbox" checked={hasSpecific(val)}
                  onChange={() => toggleSpecific(val, endpointPrefix)} />
                {ep.name ?? id}
              </label>
            );
          })}
        </div>
      </div>

      {error && <div className="error-banner" >⚠ {error}</div>}
      <button className="btn btn-primary account-compact-action"
        disabled={saving} onClick={save}>
        {saving ? 'Saving…' : '✓ Save ACLs'}
      </button>
    </div>
  );
}

// ── Main Account Page ──────────────────────────────────────────────────────────
export function AccountPage({
  totalSpend, apiKey,
  onCreditBalanceChange, extraWidgets = [],onOpenConnections,
}: Props) {
  // Management state
  const [mgmtKey, setMgmtKeyState] = useState(() => getMgmtKey());
  const [mgmtKeyInput, setMgmtKeyInput] = useState('');
  const [teamId, setTeamIdState] = useState(() => getTeamId());
  const [teamName, setTeamName] = useState('');
  const [mgmtLoading, setMgmtLoading] = useState(false);
  const [mgmtError, setMgmtError] = useState('');

  // Data from management API
  const [apiKeys, setApiKeys] = useState<MgmtApiKey[]>([]);
  const [models, setModels] = useState<MgmtModel[]>([]);
  const [endpoints, setEndpoints] = useState<MgmtEndpoint[]>([]);
  const [balanceError,setBalanceError]=useState('');
  const balanceGeneration=useRef(0);
  const refreshBalance=async()=>{const generation=++balanceGeneration.current;setBalance(null);setBalanceError('');onCreditBalanceChange?.(null);setMgmtLoading(true);try{const next=await getCreditBalance(mgmtKey,teamId);if(generation!==balanceGeneration.current)return;setBalance(next);onCreditBalanceChange?.(centsToUsd(next.total));}catch(e){if(generation===balanceGeneration.current)setBalanceError(String(e));}finally{if(generation===balanceGeneration.current)setMgmtLoading(false);}};
  const [balance, setBalance] = useState<PrepaidBalance | null>(null);
  const [limits, setLimits] = useState<SpendingLimits | null>(null);
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [invoice, setInvoice] = useState<InvoicePreview | null>(null);
  const [newLimit, setNewLimit] = useState('');
  const [savingLimit, setSavingLimit] = useState(false);
  const [expandedAcl, setExpandedAcl] = useState<string | null>(null);

  const loadMgmtData = useCallback(async (key: string, tid: string) => {
    if (!key || !tid) return;
    const generation=++balanceGeneration.current;
    setBalance(null);setBalanceError('');onCreditBalanceChange?.(null);
    setMgmtLoading(true);
    const results = await Promise.allSettled([
      listApiKeys(key, tid),
      listModels(key, tid),
      listEndpoints(key, tid),
      getCreditBalance(key, tid),
      getSpendingLimits(key, tid),
      getMonthUsage(key, tid),
      getInvoicePreview(key, tid),
    ]);
    if (results[0].status === 'fulfilled') setApiKeys(results[0].value);
    if (results[1].status === 'fulfilled') setModels(results[1].value);
    if (results[2].status === 'fulfilled') setEndpoints(results[2].value);
    if (generation===balanceGeneration.current && results[3].status === 'fulfilled') {
      const bal = results[3].value;
      setBalance(bal);setBalanceError('');
      onCreditBalanceChange?.(centsToUsd(bal.total));
    }
    if(generation===balanceGeneration.current && results[3].status==='rejected')setBalanceError(String(results[3].reason));
    if (results[4].status === 'fulfilled') setLimits(results[4].value);
    if (results[5].status === 'fulfilled') setUsage(results[5].value);
    if (results[6].status === 'fulfilled') setInvoice(results[6].value);
    setMgmtLoading(false);
  }, [onCreditBalanceChange]);

  useEffect(() => {
    if (mgmtKey && teamId) loadMgmtData(mgmtKey, teamId);
    else {balanceGeneration.current++;setBalance(null);onCreditBalanceChange?.(null);}
  }, [mgmtKey, teamId, loadMgmtData]);

  async function connectMgmtKey() {
    if (!mgmtKeyInput.trim()) return;
    setMgmtLoading(true); setMgmtError('');
    try {
      const { teamId: tid, name } = await validateMgmtKey(mgmtKeyInput.trim());
      if (vaultInUse() || vaultKeyFor('xai-mgmt')) await keepInKeychain('xai-mgmt', mgmtKeyInput.trim()); else saveMgmtKey(mgmtKeyInput.trim());
      saveTeamId(tid);
      setMgmtKeyState(getMgmtKey());
      setTeamIdState(tid);
      setTeamName(name);
      setMgmtKeyInput('');
      await loadMgmtData(getMgmtKey(), tid);
    } catch (e) {
      setMgmtError(e instanceof Error ? e.message : 'Connection failed');
    } finally { setMgmtLoading(false); }
  }

  /* v6.8.8.13 s3 (Gate B2): the account-page key has a place of its own in the Keychain (`xai-mgmt`); moved there or removed from it, this
     page reads which it is. */
  useEffect(() => subscribeVault(() => setMgmtKeyState(getMgmtKey())), []);
  const disconnectMgmt = () => {
    if (!vaultKeyFor('xai-mgmt')) { clearMgmtCredentials(); return; }
    void forgetKey('xai-mgmt').then(clearMgmtCredentials, e => setMgmtError(`The key is still in your Mac’s Keychain: ${String((e as Error)?.message ?? e)}`));
  };
  // The key can be removed here or by "Log out" in the top bar: this page forgets it, and what it read with it, either way.
  useEffect(() => {
    const forget = () => {
      setMgmtKeyState(''); setTeamIdState(''); setTeamName('');
      setBalance(null); setApiKeys([]); setModels([]); setEndpoints([]);
      setLimits(null); setUsage(null); setInvoice(null);
      onCreditBalanceChange?.(null);
    };
    window.addEventListener(MGMT_CLEARED_EVENT, forget);
    return () => window.removeEventListener(MGMT_CLEARED_EVENT, forget);
  }, [onCreditBalanceChange]);

  async function handleSetLimit() {
    if (!newLimit || !mgmtKey || !teamId) return;
    setSavingLimit(true);
    try {
      await setSpendingLimit(mgmtKey, teamId, Math.round(parseFloat(newLimit) * 100));
      const updated = await getSpendingLimits(mgmtKey, teamId);
      setLimits(updated);
      setNewLimit('');
    } catch { /* ignore */ } finally { setSavingLimit(false); }
  }

  const balanceUsd = balance ? centsToUsd(balance.total) : null;
  const limitUsd = limits?.thisBpSoftSpendingLimit ? centsToUsd(limits.thisBpSoftSpendingLimit) : null;
  const invoiceUsd = invoice?.coreInvoice?.totalAmount ? centsToUsd(invoice.coreInvoice.totalAmount) : null;

  return (
    /* ── v5.2.7 · THE ACCOUNT PAGE IS A BOARD ────────────────────────────────
       Ty: "the layout clutter is truly stressing me out… could the panes behave
       as moveable widgets?" — and, importantly, "testing this in the accounts
       tab will lay really good groundwork for the Hub".
       So the panes are DATA now, not markup order: each one is a widget with an
       id, and the order and widths live in a per-space layout the user owns.
       `WidgetBoard` reconciles that saved layout against the widgets that exist
       today, so a pane added in a later build appears rather than being hidden
       by a stored arrangement that predates it — the failure mode this project
       has hit repeatedly, where a persisted value silently outranks the truth. */
    /* ⚠️ v5.4.1.1 — AND THE SAVED LAYOUT HAD TO BE RETIRED WITH THEM.
       v5.4.1 fixed these spans and the board still read wrong, because
       `WidgetBoard` reconciles against a layout saved under the storage key —
       and that save predated the change, so it kept restoring the old geometry.
       Every account board's key is now stamped `-v2`. A layout change that does
       not retire its own saves is a change the user never sees.
       ⚠️ v5.4.1 — SPANS THAT TILE. xAI's board authored 5, 7, 4 and 8 out of a
       twelve-column grid, so rows never filled and the page read as half empty
       next to GPT's, which uses 6 / 6 / 12 throughout. Same component, same CSS
       — the difference was entirely in the numbers each page passed it. */
    <WidgetBoard
      storageKey={accountBoardKey('xai')}
      widgets={accountSpine([
        ...providerOperatorWidgets('xai',apiKey,onOpenConnections),
        {id:'api-console',title:'API Console',defaultSpan:12,node:<ApiConsole provider="xai" apiKey={apiKey}/>},
        {id:'provider-balance',title:'Available prepaid credit',defaultSpan:6,node:<BalancePresentation provider="xai" source="xAI Management API · prepaid credit only" entries={balanceUsd!=null?[{currency:'USD',total:balanceUsd}]:[]} fetchedAt={balance?.fetchedAt} error={balanceError} missing={!mgmtKey||!teamId?'Saved Management key and team ID required':undefined} busy={mgmtLoading} onRefresh={()=>void refreshBalance()} description={<>{balance?.diagnosticFallback&&<p>Diagnostic transaction reconstruction · authoritative total absent.</p>}<p>Prepaid credit only; promotional/SuperGrok credits, usage and postpaid charges are separate account figures.</p></>}/>},
        {id:'provider-spend',title:'Provider spend',defaultSpan:6,node:<SpendLedger session={[{label:'xAI',value:totalSpend,tint:'#5E6AD2'}]} allTime={[]} subtitle="LocAI recorded usage; separate from provider balance."/>},
        { id: 'team', title: 'Team management', defaultSpan: 6, node: (<>
      {/* ── Management API ── */}
      <AccountSection title="Team Management" summary="Requires a Management API key from console.x.ai → API Keys → Management Keys">

        {!mgmtKey ? (
          <div>
            <div className="field-label" >Management API key</div>
            <div className="account-actions">
              <input
                value={mgmtKeyInput}
                onChange={e => setMgmtKeyInput(e.target.value)}
                placeholder="xai-mgmt-…"
                type="password"
                onKeyDown={e => e.key === 'Enter' && connectMgmtKey()}
                className="account-key-input"
              />
              <button className="btn btn-primary" onClick={connectMgmtKey} disabled={mgmtLoading || !mgmtKeyInput.trim()}>
                {mgmtLoading ? 'Connecting…' : 'Connect'}
              </button>
            </div>
            {mgmtError && <div className="error-banner" >⚠ {mgmtError}</div>}
          </div>
        ) : (
          <div className="account-status-head">
            <div>
              <div className="account-title">✓ Connected{teamName ? ` · ${teamName}` : ''}</div>
              <div className="account-meta">Team ID: {teamId}{keychainWords('xai-mgmt') ? ` · ${keychainWords('xai-mgmt')}` : ''}</div>
            </div>
            <div className="account-actions">
              <button className="btn btn-ghost account-compact-action" onClick={() => loadMgmtData(mgmtKey, teamId)} disabled={mgmtLoading}>
                {mgmtLoading ? 'Refreshing…' : '↺ Refresh'}
              </button>
              <button className="btn btn-ghost account-compact-action" onClick={disconnectMgmt}>Disconnect</button>
            </div>
          </div>
        )}

        {mgmtKey && !mgmtLoading && (
          <>
            {/* ── Credit balance ── */}
            {/* ── Monthly spending limit ── */}
            {limits !== undefined && (
              <div className="account-group">
                <div className="account-subhead">Monthly postpaid spending limit</div>
                <div className="account-actions">
                  <span className="account-meta">
                    Current: {limitUsd !== null ? `$${limitUsd.toFixed(2)}` : 'None set'}
                  </span>
                  <input
                    value={newLimit}
                    onChange={e => setNewLimit(e.target.value)}
                    placeholder="e.g. 50.00"
                    className="account-amount-input"
                    type="number" min="0" step="1"
                  />
                  <button className="btn btn-ghost account-compact-action"
                    disabled={savingLimit || !newLimit} onClick={handleSetLimit}>
                    {savingLimit ? 'Saving…' : 'Set limit'}
                  </button>
                </div>
              </div>
            )}

            {/* ── Usage chart ── */}
            {usage && (
              <div className="account-group">
                <div className="account-subhead">This month's usage</div>
                <UsageChart data={usage} />
              </div>
            )}

            {/* ── Invoice preview ── */}
            {invoice?.coreInvoice && (
              <div className="account-inset">
                <div className="account-subhead">
                  Postpaid invoice preview — if billing cycle ended now
                </div>
                {invoice.coreInvoice.lineItems?.map((li, i) => (
                  <div key={i} className="account-value-row">
                    <span>{li.description}</span>
                    <span className="account-mono">${centsToUsd(li.amount).toFixed(4)}</span>
                  </div>
                ))}
                {invoiceUsd !== null && (
                  <div className="account-total-row">
                    <span>Total</span>
                    <span>${invoiceUsd.toFixed(2)}</span>
                  </div>
                )}
              </div>
            )}

            <div className="account-divider" />

            {/* ── API Keys ── */}
            {apiKeys.length > 0 && (
              <div className="account-group">
                <div className="account-subhead">API Keys ({apiKeys.length})</div>
                {apiKeys.map(k => (
                  <div key={k.apiKeyId} className="account-inset">
                    <div className="account-status-head">
                      <div>
                        <div className="account-title">{k.name || 'Unnamed key'}</div>
                        <div className="account-mono">
                          {k.redactedApiKey} · created {k.createTime ? new Date(k.createTime).toLocaleDateString() : '—'}
                        </div>
                      </div>
                      <div className="account-actions">
                        <span className={`account-state ${k.disabled === true ? "is-disabled" : "is-active"}`}>{(k.disabled === true) ? 'DISABLED' : 'ACTIVE'}</span>
                        <button
                          className="btn btn-ghost account-compact-action"
                          onClick={() => setExpandedAcl(expandedAcl === k.apiKeyId ? null : k.apiKeyId)}>
                          {expandedAcl === k.apiKeyId ? '▴ Close ACLs' : '✎ Edit ACLs'}
                        </button>
                      </div>
                    </div>
                    {(k.aclStrings ?? []).length > 0 && expandedAcl !== k.apiKeyId && (
                      <div className="account-tags">
                        {(k.aclStrings ?? []).slice(0, 5).map((a, i) => (
                          <span key={i} className="account-tag">{a}</span>
                        ))}
                        {(k.aclStrings ?? []).length > 5 && (
                          <span className="account-meta">+{(k.aclStrings ?? []).length - 5} more</span>
                        )}
                      </div>
                    )}
                    {expandedAcl === k.apiKeyId && (
                      <AclEditor
                        apiKey={k}
                        mgmtKey={mgmtKey}
                        availableModels={models}
                        availableEndpoints={endpoints}
                        onSaved={newAcls => {
                          setApiKeys(prev => prev.map(x => x.apiKeyId === k.apiKeyId ? { ...x, aclStrings: newAcls } : x));
                          setExpandedAcl(null);
                          // Refresh only the management evidence the owner explicitly edited.
                          void loadMgmtData(mgmtKey, teamId);
                        }}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* ── Accessible Models & Endpoints ── */}
            <div className="account-columns">
              {models.length > 0 && (
                <AccountDiagnostics summary={`Accessible Models (${models.length})`}>
                  {models.map((m, i) => (
                    <div key={i} className="account-mono">
                      {m.modelId ?? m.id ?? m.name ?? JSON.stringify(m).slice(0, 40)}
                    </div>
                  ))}
                </AccountDiagnostics>
              )}
              {endpoints.length > 0 && (
                <AccountDiagnostics summary={`Accessible Endpoints (${endpoints.length})`}>
                  {endpoints.map((ep, i) => (
                    <div key={i} className="account-mono">
                      {ep.endpoint ?? ep.id ?? ep.name ?? JSON.stringify(ep).slice(0, 40)}
                    </div>
                  ))}
                </AccountDiagnostics>
              )}
            </div>
          </>
        )}
      </AccountSection>
        </>
        ) },
        
        
        { id: 'work-log', title: 'Work log', defaultSpan: 6, node: (
          <WorkLogCard provider="xai" />
        ) },
        
        
        
        
        ...extraWidgets.map(w => ({ id: w.id, title: w.title, defaultSpan: w.defaultSpan ?? 6, node: w.node })),
      ])}
    />
  );
}

