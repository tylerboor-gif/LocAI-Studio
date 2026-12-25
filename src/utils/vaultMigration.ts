// ── vaultMigration.ts (v6.8.8.13 session 3, Gate B2) — his keys, from this browser into the Mac's Keychain ──
//
// He asks for it, on a card (components/VaultKeysCard.tsx); nothing is moved by itself. One key at a time: it is saved in LocAI Vault,
// LocAI Vault is asked whether it is there and says so with its last four characters, and only then is this browser's copy removed. A key
// that was not confirmed stays where it is, in use, and the card says why. None is moved to a LocAI Vault that macOS would not know
// again after a rebuild (one signed ad-hoc): that could lock him out of his own keys.
import { clearApiKey, getMgmtKey, MGMT_KEY_STORAGE, readApiKeyCookie } from '../hooks/useStorage';
import { activeAlibabaProfile, alibabaElsewhereInKeychain, ALIBABA_VAULT_REF_KEY, PROVIDER_CONNECTIONS } from './providerConnections';
import { loadVault, vaultKeyFor, vaultRemove, vaultSave, vaultState, VAULT_IDS, VAULT_PROVIDER_NAMES, type VaultProviderId, type VaultState } from './vaultClient';

const read = (name: string): string => { try { return localStorage.getItem(name)?.trim() ?? ''; } catch { return ''; } };
/** Where this browser keeps one provider's key: Alibaba's is the region profile's in use. */
const placeOf = (id: VaultProviderId): string | null => (id === 'xai' ? null : id === 'xai-mgmt' ? MGMT_KEY_STORAGE : id === 'alibaba' ? activeAlibabaProfile()?.keyRef ?? 'locai-provider-alibaba-key' : PROVIDER_CONNECTIONS.find(d => d.id === id)?.credentialKey ?? null);
/** The key this browser itself holds for a provider, whatever LocAI Vault has; '' when none. */
export const browserKey = (id: VaultProviderId): string => (id === 'xai' ? readApiKeyCookie().trim() : read(placeOf(id) ?? ''));
export function forgetBrowserKey(id: VaultProviderId): void {
  if (id === 'xai') clearApiKey();
  else { const place = placeOf(id); try { if (place) localStorage.removeItem(place); } catch { /* storage unavailable: nothing is saved either */ } }
  if (id === 'gemini') globalThis.dispatchEvent?.(new Event('locai:gemini-credential-changed'));
}
/** The Keychain's Alibaba key is another region's than the one in use. */
const anotherRegions = (id: VaultProviderId): boolean => id === 'alibaba' && alibabaElsewhereInKeychain(placeOf('alibaba') ?? undefined);
/** The providers whose key is in this browser and has a place in LocAI Vault. */
export const keysInBrowser = (): VaultProviderId[] => VAULT_IDS.filter(id => browserKey(id) && !anotherRegions(id));
export const namesOf = (ids: readonly VaultProviderId[]): string => { const n = ids.map(id => VAULT_PROVIDER_NAMES[id]); return n.length < 2 ? n[0] ?? '' : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`; };

const NOT_SIGNED = 'LocAI Vault is not signed with “LocAI Local Code Signing” on this Mac, so macOS could refuse it your keys after its next rebuild. Put that certificate back in Keychain Access and restart LocAI’s launcher.';
/** Why keys cannot be moved now, in his words, or null. Pure. */
export function cannotMove(s: Pick<VaultState, 'available' | 'selfSigned' | 'reason'> = vaultState()): string | null {
  if (!s.available) return s.reason ?? 'LocAI Vault did not answer.';
  if (!s.selfSigned) return `${NOT_SIGNED} Your keys stay in this browser.`;
  return null;
}
export type Moved = { id: VaultProviderId; ok: true } | { id: VaultProviderId; ok: false; why: string };
/** Why a second Alibaba region's key is not in the Keychain. */
export const ONE_ALIBABA_KEY = 'Its key is saved in this browser: LocAI Vault keeps one Alibaba key, and it has another region’s.';
/** Saves a key for a provider in LocAI Vault, confirmed, and removes this browser's copy. A second Alibaba region's key is the one
 *  exception: LocAI Vault has the first one's, the only copy there is, so this one is kept in this browser, and the answer says so. */
export async function keepInKeychain(id: VaultProviderId, key: string): Promise<'keychain' | 'browser'> {
  const ref = id === 'alibaba' ? placeOf('alibaba') : null;
  if (ref && anotherRegions(id)) { localStorage.setItem(ref, key.trim()); return 'browser'; }
  const s = await loadVault();
  if (!s.available || !s.selfSigned) throw new Error(s.available ? NOT_SIGNED : s.reason ?? 'LocAI Vault did not answer.');   // never a key into a LocAI Vault macOS may not know again
  const copy = () => (ref ? read(ref) : browserKey(id)), before = copy();
  await vaultSave(id, key);
  if (ref) { try { localStorage.setItem(ALIBABA_VAULT_REF_KEY, ref); } catch { /* read as the one in use */ } }
  // The copy this key replaces or is, by the name it was asked for. One he saved meanwhile in another tab is not thrown away unread.
  const now = copy();
  if (now && (now === before || now === key.trim())) { if (ref) { try { localStorage.removeItem(ref); } catch { /* the check after a move says so */ } } else forgetBrowserKey(id); }
  return 'keychain';
}
/** Every key in this browser, one after another. `onStep` is told as each is done. */
export async function moveKeysToKeychain(onStep: (m: Moved) => void = () => {}): Promise<Moved[]> {
  const s = await loadVault(), no = cannotMove(s), out: Moved[] = [];
  const done = (m: Moved) => { out.push(m); onStep(m); };
  for (const id of keysInBrowser()) {
    const key = browserKey(id);
    if (no) { done({ id, ok: false, why: no }); continue; }
    const there = vaultState().held[id];
    if (there && there.last4 !== key.slice(-4)) { done({ id, ok: false, why: `The Keychain already has another ${VAULT_PROVIDER_NAMES[id]} key${there.last4 ? ` (••••${there.last4})` : ''}, and that is the one in use. This browser’s copy was left as it is.` }); continue; }
    try {
      const place = placeOf(id);   // before the save: another Alibaba region may be in use by the time it is done
      await keepInKeychain(id, key);
      if (place ? read(place) : browserKey(id)) throw new Error('This browser did not let go of its copy.');
      done({ id, ok: true });
    } catch (e) { done({ id, ok: false, why: `${String((e as Error)?.message ?? e)} It is still in this browser.` }); }
  }
  return out;
}
/** Removes a provider's key wherever it is: the Keychain (confirmed) and this browser. Another Alibaba region's stays where it is. */
export async function forgetKey(id: VaultProviderId): Promise<void> {
  if (anotherRegions(id)) { forgetBrowserKey(id); return; }
  if (vaultKeyFor(id)) await vaultRemove(id);
  if (id === 'alibaba') { try { localStorage.removeItem(ALIBABA_VAULT_REF_KEY); } catch { /* nothing kept */ } }
  forgetBrowserKey(id);
}
export { getMgmtKey };
