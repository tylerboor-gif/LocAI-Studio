// ── providerSignOut.ts — every provider key saved in this browser, beyond the eight connections' own ──
//
// "Log out" disconnects each provider the way Accounts › Connections does (App.disconnectProvider), and that clears the one key a
// connection uses. Three more kinds are saved here: the keys of Alibaba regions that are not the one in use, xAI's team management
// key, and the free Gemini Live key. Only keys: projects, chats, the Gallery, spend and settings are never touched, and neither is
// anything kept outside this browser.
import { clearMgmtCredentials, getMgmtKey } from '../hooks/useStorage';
import { alibabaKeyRefs } from './providerConnections';
import { geminiLiveCredential, readGeminiLiveProfiles, saveGeminiLiveFreeCredential } from './tai/geminiLiveProfiles';

const saved = (name: string): boolean => { try { return !!localStorage.getItem(name); } catch { return false; } };
const freeLiveKey = () => !!geminiLiveCredential('gemini-live-free');

/** What else is saved, in words. `connected` is what Connections already names, so a provider is not said twice. */
export function otherSavedKeys(connected: readonly string[]): string[] {
  return [
    ...(!connected.includes('Alibaba') && alibabaKeyRefs().some(saved) ? ['Alibaba'] : []),
    ...(getMgmtKey() ? ['xAI team management'] : []),
    ...(freeLiveKey() ? ['Gemini Live free'] : []),
  ];
}

export function clearOtherSavedKeys(): void {
  for (const ref of alibabaKeyRefs()) { try { localStorage.removeItem(ref); } catch { /* storage unavailable: nothing is saved either */ } }
  if (getMgmtKey()) clearMgmtCredentials();
  if (freeLiveKey()) saveGeminiLiveFreeCredential('', readGeminiLiveProfiles().find(p => p.id === 'gemini-live-free')!.label);
}

/** What the confirmation says before anything is removed. */
export function signOutQuestion(connected: readonly string[]): string {
  const names = [...connected, ...otherSavedKeys(connected)];
  return `Log out of every provider?\n\nThis removes all the provider keys saved in this browser${names.length ? `: ${names.join(', ')}` : ''}. To use a provider again, paste its key in Accounts › Connections.\n\nYour projects, chats and Gallery stay as they are.`;
}
