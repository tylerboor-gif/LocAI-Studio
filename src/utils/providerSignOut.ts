// ── providerSignOut.ts — every provider key saved in this browser, beyond the eight connections' own ──
//
// "Log out" disconnects each provider the way Accounts › Connections does (App.disconnectProvider), and that clears the one key a
// connection uses. Three more kinds are saved here: the keys of Alibaba regions that are not the one in use, xAI's team management
// key, and the free Gemini Live key. Only keys: projects, chats, the Gallery, spend and settings are never touched.
//
// v6.8.8.13 s3 (Gate B2): the keys in the Mac's Keychain (LocAI Vault) are a second question of their own. A yes to the first removes what
// this browser holds and says that they stay; a yes to the second removes them from the Keychain, and what could not be removed is named.
import { clearMgmtCredentials } from '../hooks/useStorage';
import { alibabaInKeychain, alibabaKeyRefs, activeAlibabaProfile } from './providerConnections';
import { browserKey, forgetBrowserKey } from './vaultMigration';
import { VAULT_IDS, VAULT_PROVIDER_NAMES, vaultRemove, vaultState, type VaultProviderId } from './vaultClient';
import { geminiLiveCredential, readGeminiLiveProfiles, saveGeminiLiveFreeCredential } from './tai/geminiLiveProfiles';

const saved = (name: string): boolean => { try { return !!localStorage.getItem(name); } catch { return false; } };
const freeLiveKey = () => !!geminiLiveCredential('gemini-live-free');

/** What else is saved, in words. `connected` is what Connections already names, so a provider is not said twice. */
export function otherSavedKeys(connected: readonly string[]): string[] {
  return [
    ...(!connected.includes('Alibaba') && alibabaKeyRefs().some(saved) ? ['Alibaba'] : []),
    ...(browserKey('xai-mgmt') ? ['xAI team management'] : []),
    ...(freeLiveKey() ? ['Gemini Live free'] : []),
  ];
}

export function clearOtherSavedKeys(): void {
  for (const ref of alibabaKeyRefs()) { try { localStorage.removeItem(ref); } catch { /* storage unavailable: nothing is saved either */ } }
  if (browserKey('xai-mgmt')) clearMgmtCredentials();
  if (freeLiveKey()) saveGeminiLiveFreeCredential('', readGeminiLiveProfiles().find(p => p.id === 'gemini-live-free')!.label);
}

/** The browser's keys LocAI Vault has no place for: one a provider (another Alibaba region's, the free Gemini Live key). */
export function keysThatStay(): string[] {
  const mine = alibabaInKeychain() ?? activeAlibabaProfile()?.keyRef ?? 'locai-provider-alibaba-key';
  return [...(alibabaKeyRefs().some(r => r !== mine && saved(r)) ? ['the keys of your other Alibaba regions'] : []), ...(freeLiveKey() ? ['your free Gemini Live key'] : [])];
}
/** The providers whose key is in the Keychain now. */
export const inKeychain = (): VaultProviderId[] => VAULT_IDS.filter(id => vaultState().held[id]);
const names = (ids: readonly VaultProviderId[]) => ids.map(id => VAULT_PROVIDER_NAMES[id]).join(', ');
/** Whether anything is saved in this browser itself. */
export const browserHasKeys = (): boolean => VAULT_IDS.some(id => browserKey(id)) || otherSavedKeys([]).length > 0;
export function clearBrowserKeys(): void { for (const id of VAULT_IDS) if (id !== 'xai-mgmt' && browserKey(id)) forgetBrowserKey(id); clearOtherSavedKeys(); }

/** What the confirmation says before anything is removed. `kept`: what the Keychain has, asked about next. */
export function signOutQuestion(connected: readonly string[], kept: readonly VaultProviderId[] = []): string {
  const all = [...connected, ...otherSavedKeys(connected)];
  return `Log out of every provider?\n\nThis removes all the provider keys saved in this browser${all.length ? `: ${all.join(', ')}` : ''}. To use a provider again, paste its key in Accounts › Connections.${kept.length ? `\n\nThe keys in your Mac’s Keychain (${names(kept)}) are asked about next.` : ''}\n\nYour projects, chats and Gallery stay as they are.`;
}
export const keychainQuestion = (kept: readonly VaultProviderId[]): string =>
  `Also remove these keys from your Mac’s Keychain: ${names(kept)}?\n\nOK removes them, and LocAI cannot bring them back: to use a provider again you paste its key. Cancel keeps them there, and LocAI stays connected to these providers.`;
/** Removes them, one after another, and says which are still there. */
export async function clearKeychain(kept: readonly VaultProviderId[] = inKeychain()): Promise<string | null> {
  const left: VaultProviderId[] = [];
  for (const id of kept) { try { await vaultRemove(id); } catch { left.push(id); } }
  return left.length ? `Still in your Mac’s Keychain, because LocAI Vault did not confirm removing them: ${names(left)}. Disconnect them in Accounts › Connections.` : null;
}
