import {accountSpine,accountBoardKey} from '../components/accountSpine';
import {AccountSection,AccountModelRow,AccountDiagnostics} from '../components/AccountSection';
import {BillingReconciliation} from '../components/ProviderFinance';
import {AlibabaProfileManager} from '../components/AlibabaProfileManager';
import {WidgetBoard} from '../components/WidgetBoard';
import {ApiConsole} from '../components/ApiConsole';
import {WorkLogCard} from '../components/WorkLogPanel';
import {DeepSeekBalance,BalancePresentation} from '../components/ProviderBalance';
// ── ProviderAccount.tsx (v6.4.2 §11/§12/§26) ─────────────────────────────────
//
// ONE ACCOUNT PAGE FOR THE v6.4.2 PROVIDERS.
//
// The five incumbents each have a bespoke Account tab because each has a
// different thing to show — xAI has management-API credits, Kimi has a balance
// endpoint, GPT has an org. The three new providers have none of that retrieved
// yet, so a hand-written page each would be three copies of the same screen
// diverging on their own schedule.
//
// What it shows is deliberately only what this app can actually state: the
// resolved connection, the declared model roster with its capability and
// pricing facts, and this space's spend from the canonical ledger. Where a fact
// has not been retrieved it says so rather than rendering a zero — an unpriced
// model reading "$0.00" is the exact failure §21 forbids.

import { useMemo } from 'react';
import type { CloudProviderId } from '../globalNavigation';
import type { ProviderConnection } from '../utils/providerConnections';
import { alibabaDeployment, describeAlibabaResolution } from '../utils/providerConnections';
import { seedProviderProfiles, V642_PROFILES } from '../utils/providerProfiles';
import {
  capabilityLabel, capabilityState, modelAvailableInRegion, adapterStreams, adapterCancellable,
  profileFor, type ModelProfile,
} from '../utils/modelProfile';
import { resolveRoster } from '../utils/rosters';
import { getLedger } from '../utils/ledger';

const money = (n: number) => `$${n.toFixed(4)}`;

function rateLine(p: ModelProfile): string {
  if (p.timeTieredPricing) {
    const off = p.timeTieredPricing.offPeak;
    const peak = p.timeTieredPricing.peak;
    return `$${off.inputPerMTok}/$${off.outputPerMTok} per 1M off-peak · $${peak.inputPerMTok}/$${peak.outputPerMTok} peak`;
  }
  const t = p.pricing;
  if (!t) return 'Rate not retrieved yet';
  if (t.inputPerMTok !== undefined && t.outputPerMTok !== undefined) return `$${t.inputPerMTok}/$${t.outputPerMTok} per 1M tokens`;
  if (t.perImage !== undefined) return `$${t.perImage} per image`;
  if (t.perSecond !== undefined) return `$${t.perSecond} per second`;
  // Stated, not zeroed: the basis is known, the number is not.
  return t.note ?? 'Rate not retrieved yet';
}

export function ProviderAccountPage({ provider, connection, spaceLabel, onOpenConnections,apiKey='' }: {
  apiKey?:string;
  provider: CloudProviderId;
  connection: ProviderConnection | undefined;
  spaceLabel: string;
  /** v6.4.3 (§18) — opens the central Connections flow. One credential store. */
  onOpenConnections: () => void;
}) {
  seedProviderProfiles();
  const region = provider === 'alibaba' && connection ? alibabaDeployment(connection.configValues)?.region : undefined;
  const profiles = V642_PROFILES.filter(p => p.provider === provider).map(p=>profileFor(provider,p.id,region)??p);
  const spend = useMemo(
    () => getLedger().filter(r => r.provider === provider).reduce((s, r) => s + r.usd, 0),
    [provider],
  );

  /* §18 — every diagnostic row is derived from state this app already holds, so
     opening the page costs nothing and tells the truth about the last attempt. */
  const roster = useMemo(
    () => resolveRoster(provider, profiles.map(p => ({ id: p.id, label: p.label })), connection),
    [provider, profiles, connection],
  );
  const eligibleCount = roster.filter(r => r.eligible).length;
  const requestBase = provider === 'alibaba'
    ? (alibabaDeployment(connection?.configValues ?? {})?.baseUrl ?? '(unresolved — needs region and workspace)')
    : provider === 'deepseek' ? '/deepseek/v1 (same-origin proxy)'
      : provider === 'zai' ? '/zai/api/paas/v4 (same-origin proxy)'
        : '(provider default)';
  const adapterMode = (() => {
    const textProfile = profiles.find(p => p.output.text === true);
    if (!textProfile) return 'unknown';
    return adapterStreams(textProfile)
      ? 'streaming'
      : `one-shot${adapterCancellable(textProfile) ? ' · cancellable' : ''}`;
  })();
  const priceState = profiles.some(p => p.pricing && p.pricing.inputPerMTok === undefined && p.pricing.perImage === undefined && p.pricing.perSecond === undefined)
    ? 'some rates Unknown — never billed as $0'
    : 'published rates available';

  return (
    <div className="connections-page">
      <header className="connections-head">
        <div>
          <h2>{spaceLabel} Account</h2>
          <p>
            Everything this app can state about your {spaceLabel} connection. Figures come from the
            provider's published documentation and LocAI's own ledger. Available balances below are read-only provider funds, separate from recorded usage.
          </p>
        </div>
        <span className="connections-count">{money(spend)} recorded</span>
      </header>

      <WidgetBoard storageKey={accountBoardKey(provider)} widgets={accountSpine([
{id:'billing-reconciliation',title:'Billing & reconciliation',defaultSpan:6,node:<BillingReconciliation provider={provider}/>},
...(provider === 'alibaba' ? [{id:'regional-profiles',title:'Regional profiles',defaultSpan:12,node:<AlibabaProfileManager/>}] : []),
{id:'connection-readiness',title:'Connection & readiness',defaultSpan:6,node:(<AccountSection title="Connection & readiness" actions={<>
            {/* §18 — Connect when locked, Manage when connected. Both route to
                the SAME central Provider Connections flow; this page never
                stores a credential of its own. */}
            <button type="button" className="ph-link" onClick={onOpenConnections}>
              {connection?.connected ? 'Manage connection' : connection?.credentialPresent ? 'Finish setup' : 'Connect'}
            </button></>}>
          {!connection ? (
            <p className="ph-empty">This provider is not in the connection registry.</p>
          ) : (
            <>
              <div className="ph-row ph-static">
                <span className="ph-row-main">Status</span>
                <span className="ph-row-meta">
                  {connection.connected ? 'Connected'
                    : connection.credentialPresent ? 'Key saved — configuration incomplete'
                      : 'No key saved'}
                </span>
              </div>
              {connection.configSummary && (
                <div className="ph-row ph-static"><span className="ph-row-main">Settings</span><span className="ph-row-meta">{connection.configSummary}</span></div>
              )}
              {provider === 'alibaba' && (
                <dl className="connection-resolved">
                  {Object.entries(describeAlibabaResolution(connection.configValues)).map(([k, v]) => (
                    <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                  ))}
                </dl>
              )}
              {connection.lastValidation && (
                <div className={`connection-validation ${connection.lastValidation.ok ? 'ok' : 'bad'}`}>
                  {connection.lastValidation.ok ? '✓' : '✕'} {connection.lastValidation.detail}
                </div>
              )}
            </>
          )}
        </AccountSection>)},
{id:'provider-spend',title:'Provider spend',defaultSpan:6,node:(<AccountSection title="Provider spend">
          <div className="ph-spend-total">{money(spend)}</div>
          <p className="ph-hint">
            Every charge this app has recorded against {spaceLabel}, from the same ledger the Hub and
            Projects read. It is this app's record of what it sent, not a statement from the provider.
          </p>
        </AccountSection>)},
{id:'connection-diagnostics',title:'Connection Diagnostics',defaultSpan:12,node:(<AccountSection title="Connection diagnostics" summary="Local state only · no network probe"><AccountDiagnostics summary="Connection, adapter and pricing evidence">
          <dl className="connection-resolved">
            <div><dt>credential</dt><dd>{connection?.source === 'vault' ? connection.keychain : connection?.credentialPresent ? 'saved in this browser' : 'not saved'}</dd></div>
            <div><dt>readiness</dt><dd>{connection?.connected ? 'ready' : connection?.credentialPresent ? 'configuration incomplete' : 'locked'}</dd></div>
            <div><dt>request base</dt><dd>{requestBase}</dd></div>
            {provider === 'alibaba' && Object.entries(describeAlibabaResolution(connection?.configValues ?? {})).map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
            <div><dt>adapter</dt><dd>{adapterMode}</dd></div>
            <div><dt>models</dt><dd>{eligibleCount} of {roster.length} selectable</dd></div>
            <div><dt>pricing</dt><dd>{priceState}</dd></div>
            <div><dt>last error</dt><dd>{connection?.lastValidation && !connection.lastValidation.ok ? connection.lastValidation.detail : connection?.error ?? 'none recorded'}</dd></div>
          </dl>
          <p className="ph-hint">
            A refused credential is not the same as an unavailable model. If a call fails with 401 or 403,
            the key may belong to another region, may carry a restricted accessible-model scope, or may sit
            behind an IP whitelist that does not include this machine's public egress address.
          </p>
        </AccountDiagnostics></AccountSection>)},
{id:'models-and-pricing',title:'Models / capabilities / pricing',defaultSpan:12,node:(<AccountSection title="Models · capabilities · pricing" summary="Provider facts and exact published rates; discovery does not grant LocAI support.">
          {profiles.length === 0 && <p className="ph-empty">No models are characterised for this provider yet.</p>}
          {profiles.map(p => {
            const availability = region ? modelAvailableInRegion(p.id, region) : 'unknown';
            const search = capabilityState(p.provider, p.id, 'hostedWebSearch');
            return (
              <div key={p.id}>
                <AccountModelRow name={p.label} detail={<>{p.id} · {p.lifecycle}{region && availability === false ? ` · not offered in ${region}` : ''} · Hosted web search: {capabilityLabel(search)}</>} metadata={<>{rateLine(p)}{p.limits.contextWindow ? ` · ${(p.limits.contextWindow / 1000).toLocaleString()}k context` : ''}{p.limits.maxOutput ? ` · ${(p.limits.maxOutput / 1000).toLocaleString()}k output` : ''}</>}/>
                {!!p.notes?.length && <AccountDiagnostics summary="Model notes and limitations"><ul className="pa-notes">{p.notes.map(n=><li key={n}>{n}</li>)}</ul></AccountDiagnostics>}
              </div>
            );
          })}
        </AccountSection>)},
        ...(provider==='alibaba'?[]:[{id:'provider-balance',title:'Balance / Billing',defaultSpan:6,node:provider==='deepseek'?<DeepSeekBalance apiKey={apiKey}/>:<BalancePresentation source="Z.ai" unsupported="Balance is not exposed by a trusted supported API"/>}]),
        {id:'api-console',title:'API Console',defaultSpan:12,node:<ApiConsole provider={provider} apiKey={apiKey} proxyPrefix={provider==='alibaba'?requestBase.split(' ')[0]:`/${provider}`} hostLabel={spaceLabel}/>},
        {id:'work-log',title:'Activity / Request Trace',defaultSpan:6,node:<WorkLogCard provider={provider}/>}])} />
    </div>
  );
}
