import {WidgetBoard,type WidgetDef} from '../components/WidgetBoard';
import {AccountSurface} from '../components/AccountSurface';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { VaultKeysCard } from '../components/VaultKeysCard';
import { subscribeVault, vaultInUse } from '../utils/vaultClient';
import type { CloudProviderId } from '../globalNavigation';
import type { ProviderConnection } from '../utils/providerConnections';

/* v6.4.2 (§11/§12) — the dialog renders whatever fields a provider DECLARES,
   rather than the single optional dropdown v6.4.1 allowed. Alibaba needs a
   region and a workspace id before it can be called at all, so "Connect" stays
   disabled until every required field is answered — a half-configured provider
   reporting itself connected is how a roster offers a model that cannot run. */
export function ConnectionsPage({ connections, focus, onFocusConsumed, onConnect, onDisconnect, onKeysMoved, globalWidgets=[] }: {
  globalWidgets?:WidgetDef[];
  connections: ProviderConnection[];
  focus?: CloudProviderId | null;
  onFocusConsumed?: () => void;
  onConnect: (provider: CloudProviderId, credential: string, config?: Record<string, string>) => void;
  onDisconnect: (provider: CloudProviderId) => void;
  /** v6.8.8.13 s3: keys went from this browser into the Mac's Keychain. */ onKeysMoved?: () => void;
}) {
  const newKeysGoToKeychain = useSyncExternalStore(subscribeVault, vaultInUse, vaultInUse);
  const [open, setOpen] = useState<CloudProviderId | null>(null);
  const [credential, setCredential] = useState('');
  const [config, setConfig] = useState<Record<string, string>>({});
  useEffect(() => { if (focus) { setOpen(focus); setCredential(''); onFocusConsumed?.(); } }, [focus, onFocusConsumed]);
  const selected = connections.find(c => c.id === open) ?? null;

  const beginConnect = (c: ProviderConnection) => {
    setOpen(c.id);
    setCredential('');
    // Seed from what is already stored, then default any unset select to its
    // first option so the control never renders with no value.
    const seed: Record<string, string> = { ...c.configValues };
    for (const f of c.configFields ?? []) {
      if (!seed[f.id] && f.kind === 'select' && f.options?.length) seed[f.id] = f.options[0].value;
    }
    setConfig(seed);
  };

  const missing = (selected?.configFields ?? []).filter(f => f.required && !config[f.id]?.trim());
  const ready = !!credential.trim() && missing.length === 0;
  const submit = () => {
    if (!selected || !ready) return;
    onConnect(selected.id, credential.trim(), selected.configFields?.length ? config : undefined);
    setOpen(null);
  };

  return (
    <div className="connections-page">
      <header className="connections-head">
        <span className="connections-summary">{newKeysGoToKeychain ? 'Keys are kept in your Mac’s Keychain by LocAI Vault.' : 'Keys stay in this browser.'} Disconnecting preserves your work.</span>
        <span className="connections-count">{connections.filter(c => c.connected).length} connected</span>
      </header>
      <div className="connections-vault"><VaultKeysCard onChanged={onKeysMoved} /></div>
      <div className="connections-grid">
        {connections.map(c => (
          <AccountSurface as="article" key={c.id} className={`connection-card ${c.connected ? 'connected' : 'locked'}`} style={{ ['--provider-accent' as string]: c.accent }}>
            <div className="connection-card-head"><span className="connection-dot" /><strong>{c.name}</strong><span className="connection-state">{c.connected ? 'Connected' : c.credentialPresent && !c.configComplete ? 'Needs setup' : 'Locked'}</span></div>
            <div className="connection-models">{c.models}</div>
            <div className="connection-caps">{c.capabilities.map(x => <span key={x}>{x}</span>)}</div>
            {c.configSummary && <div className="connection-config">{c.configSummary}</div>}
            {c.keychain && <div className="connection-config" data-connection-keychain={c.id}>{c.keychain}</div>}
            {/* §11 — the last validation result, never inferred from a key existing. */}
            {c.lastValidation && (
              <div className={`connection-validation ${c.lastValidation.ok ? 'ok' : 'bad'}`}>
                {c.lastValidation.ok ? '✓' : '✕'} {c.lastValidation.detail}
                {c.lastValidation.resolved && (
                  <dl className="connection-resolved">
                    {Object.entries(c.lastValidation.resolved).map(([k, v]) => (
                      <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                    ))}
                  </dl>
                )}
              </div>
            )}
            {c.credentialPresent && !c.configComplete && (
              <div className="connection-config">Key saved, but this provider still needs its required settings before it can be called.</div>
            )}
            {c.error && <div className="error-banner">{c.error}</div>}
            <button className={`btn ${c.connected ? 'btn-ghost' : 'btn-primary'}`}
              onClick={() => { if (c.connected) onDisconnect(c.id); else beginConnect(c); }}>
              {c.connected ? 'Disconnect key' : c.credentialPresent ? `Finish ${c.name} setup` : `Connect ${c.name}`}
            </button>
          </AccountSurface>
        ))}
      </div>
      <section className="account-global-board" aria-label="LocAI operator tools"><h3 className="hub-kicker">LocAI operator tools</h3><WidgetBoard storageKey="locai-acct-layout-connections-v1" widgets={globalWidgets}/></section>
      {selected && (
        <div className="connection-overlay" role="dialog" aria-modal="true" aria-label={`Connect ${selected.name}`} onMouseDown={() => setOpen(null)}>
          <div className="connection-dialog" onMouseDown={e => e.stopPropagation()} style={{ ['--provider-accent' as string]: selected.accent }}>
            <div className="connection-card-head"><span className="connection-dot" /><h3>Connect {selected.name}</h3></div>
            <p>{newKeysGoToKeychain ? 'The key goes into your Mac’s Keychain, and LocAI Vault uses it only for that provider’s API calls. It is not kept in this browser.' : 'The credential stays in this browser and is used only for that provider’s API calls.'} Saving does not test the key or spend API credit.</p>
            <input autoFocus type="password" value={credential} onChange={e => setCredential(e.target.value)} placeholder={selected.placeholder}
              onKeyDown={e => { if (e.key === 'Enter') submit(); }} />
            {(selected.configFields ?? []).map(f => (
              <label key={f.id}>
                <span>{f.label}{f.required ? ' *' : ''}</span>
                {f.kind === 'select' ? (
                  <select value={config[f.id] ?? f.options?.[0]?.value ?? ''} onChange={e => setConfig(v => ({ ...v, [f.id]: e.target.value }))}>
                    {(f.options ?? []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (
                  <input type="text" value={config[f.id] ?? ''} placeholder={f.placeholder}
                    onChange={e => setConfig(v => ({ ...v, [f.id]: e.target.value }))}
                    onKeyDown={e => { if (e.key === 'Enter') submit(); }} />
                )}
                {f.hint && <small className="connection-hint">{f.hint}</small>}
              </label>
            ))}
            <div className="connection-actions">
              <button className="btn btn-ghost" onClick={() => setOpen(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={!ready}
                title={missing.length ? `Still needed: ${missing.map(f => f.label).join(', ')}` : undefined}
                onClick={submit}>Connect</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
