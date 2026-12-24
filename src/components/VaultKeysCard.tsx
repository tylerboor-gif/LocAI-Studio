// ── VaultKeysCard.tsx (v6.8.8.13 session 3, Gate B2) — his provider keys, from this browser into the Mac's Keychain ──
// Accounts › Connections and TIA › Settings › System & Remote. The one place that moves keys (utils/vaultMigration.ts), only when he
// presses the button. What cannot be moved, and what stays, is said in words; a key is never shown.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Badge, Button, ButtonRow, Card, CardGrid } from './ui';
import { loadVault, subscribeVault, vaultState, VAULT_IDS, VAULT_PROVIDER_NAMES } from '../utils/vaultClient';
import { cannotMove, keysInBrowser, moveKeysToKeychain, namesOf, type Moved } from '../utils/vaultMigration';
import { keysThatStay } from '../utils/providerSignOut';

const plural = (n: number) => `${n} key${n === 1 ? '' : 's'}`;
export function VaultKeysCard({ onChanged }: { onChanged?: () => void }) {
  const vault = useSyncExternalStore(subscribeVault, vaultState, vaultState);
  const [busy, setBusy] = useState(false), [results, setResults] = useState<Moved[]>([]), [test, setTest] = useState('');
  useEffect(() => { if (!vaultState().read) void loadVault(); }, []);
  const here = keysInBrowser(), kept = VAULT_IDS.filter(id => vault.held[id]), why = vault.read ? cannotMove(vault) : null, stay = keysThatStay();
  // Not on a Mac, or a launcher from before LocAI Vault: there is nothing to offer and nothing to say.
  if (!vault.read || (!kept.length && !results.length && (!here.length || ['unsupported-platform', 'old-launcher', 'offline', 'http-404', 'http-502', 'http-500'].includes(vault.code ?? '')))) return null;
  const move = async () => { setBusy(true); setResults([]); setTest(''); try { await moveKeysToKeychain(m => setResults(r => [...r, m])); } finally { setBusy(false); onChanged?.(); } };
  const check = async () => {
    setTest('Checking…');
    try {
      const r = await fetch('/launcher/vault/self-test', { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: '{}' }), b = await r.json() as { ok?: boolean; tried?: boolean; error?: string; note?: string };
      setTest(r.ok && b.ok ? (b.tried ? 'A made-up key was saved and removed. LocAI Vault works.' : b.note ?? 'LocAI Vault answers.') : b.error ?? 'LocAI Vault did not pass its check.');
    } catch { setTest('LocAI’s launcher is not answering.'); }
  };
  const moved = results.filter(r => r.ok), not = results.filter((r): r is Moved & { ok: false } => !r.ok);
  return <CardGrid>
    <Card data-vault-keys={here.length ? 'in-browser' : 'in-keychain'} title={here.length ? 'Move keys to Mac Keychain (LocAI Vault)' : 'Keys in your Mac’s Keychain'}
      status={<Badge tone={why && here.length ? 'warn' : 'neutral'}>{here.length ? `${plural(here.length)} in this browser` : plural(kept.length)}</Badge>}
      description={here.length
        ? `${namesOf(here)}: saved in this browser now, where any page of LocAI can read them. In the Keychain only LocAI Vault can, and it sends each one to its own provider only. Each key is removed from here once the Keychain has confirmed it. LocAI cannot show you a key again after that, so keep your own copy. A request can then be 32 MB at most.`
        : `${namesOf(kept)}. LocAI Vault makes these providers’ calls; no page of LocAI holds the keys. To replace one, disconnect it below and paste the new one.`}
      foot={why && (here.length || !vault.available) ? why : here.length && kept.length ? `Already in the Keychain: ${namesOf(kept)}.` : stay.length ? `Not moved, because LocAI Vault keeps one key a provider: ${stay.join(', ')}.` : undefined}>
      <ButtonRow>
        {here.length > 0 && <Button size="sm" variant="primary" disabled={busy || !!why} onClick={() => void move()} data-vault-move>{busy ? 'Moving…' : `Move ${plural(here.length)}`}</Button>}
        {vault.available && <Button size="sm" variant="quiet" disabled={busy} onClick={() => void check()} data-vault-test>Check LocAI Vault</Button>}
        {!vault.available && <Button size="sm" variant="quiet" onClick={() => void loadVault()}>Try again</Button>}
      </ButtonRow>
      {test && <p className="ui-note" role="status">{test}</p>}
      {moved.length > 0 && <p className="ui-note" role="status" data-vault-moved>In the Keychain and gone from this browser: {namesOf(moved.map(m => m.id))}.</p>}
      {not.map(m => <p key={m.id} className="ui-note" role="alert" data-vault-not-moved={m.id}>{VAULT_PROVIDER_NAMES[m.id]}: {m.why}</p>)}
    </Card>
  </CardGrid>;
}
