import type { SpaceId } from './spaces';

export type GlobalDestinationId = 'tia' | 'generate' | 'interact' | 'projects' | 'compare' | 'roundtable' | 'hub' | 'gallery' | 'accounts' | 'forge' | 'comfy';
export type CloudProviderId = 'xai' | 'openai' | 'gemini' | 'anthropic' | 'kimi' | 'deepseek' | 'zai' | 'alibaba';

export const GLOBAL_DESTINATIONS: Array<{ id: GlobalDestinationId; label: string; title: string }> = [
  // v6.8.8.3 Gate B: TIA's own tab, first in the row (her pages are the `tia-…` page ids, utils/tai/hostBridge.ts).
  { id: 'tia', label: 'TIA', title: 'TIA: her companion, today, activity, memory, abilities and check-up' },
  { id: 'generate', label: 'Generate', title: 'Provider-native image and video generation' },
  { id: 'interact', label: 'Interact', title: 'Provider-native Chat and Code' },
  { id: 'projects', label: 'Projects', title: 'Shared Projects and conversations' },
  { id: 'compare', label: 'Compare', title: 'Compare configured providers' },
  { id: 'roundtable', label: 'Roundtable', title: 'Collaborative tables and conversations' },
  { id: 'hub', label: 'Hub', title: 'Multi-model jobs' },
  { id: 'gallery', label: 'Gallery', title: 'All generated assets, independent of provider' },
  { id: 'accounts', label: 'Accounts', title: 'Connections and provider accounts' },
];

export const CLOUD_PROVIDER_ORDER: CloudProviderId[] = ['xai', 'openai', 'gemini', 'anthropic', 'kimi', 'deepseek', 'zai', 'alibaba'];

const GENERATE = new Set([
  'text-to-image', 'image-to-image', 'multi-image-edit', 'text-to-video', 'image-to-video',
  'video-continue', 'reference-to-video', 'video-composer', 'reference-builder', 'video-edit',
  'video-to-frame', 'gpt-image', 'gpt-edit', 'gpt-video', 'gemini-image', 'gemini-edit',
  'gemini-video', 'gemini-omni',
  // v6.4.2 — only providers with a real creative adapter. DeepSeek is absent by design.
  'zai-image', 'zai-video', 'alibaba-image', 'alibaba-image-edit', 'alibaba-video',
]);
const INTERACT = new Set(['chat', 'code', 'gpt-chat', 'gpt-code', 'gemini-chat', 'gemini-code', 'kimi-chat', 'claude-chat', 'claude-code',
  // v6.4.2
  'deepseek-chat', 'deepseek-code', 'zai-chat', 'zai-code', 'alibaba-chat', 'alibaba-code']);
const ACCOUNTS = new Set(['connections', 'files', 'account', 'gpt-account', 'gemini-account', 'kimi-account', 'claude-account',
  'deepseek-account', 'zai-account', 'alibaba-account']);

export function destinationFor(page: string, space: SpaceId): GlobalDestinationId {
  if (GENERATE.has(page)) return 'generate';
  if (INTERACT.has(page)) return 'interact';
  if (ACCOUNTS.has(page)) return 'accounts';
  if (page === 'gallery') return 'gallery';
  if (page === 'projects' || page === 'projects-account') return 'projects';
  if (page === 'roundtable' || page === 'roundtable-account' || page === 'compare-projects') return 'roundtable';
  if (page === 'compare' || page === 'compare-account') return 'compare';
  if (page.startsWith('tia-')) return 'tia';
  if (page === 'hub' || page.startsWith('hub-')) return 'hub';
  if (space === 'forge') return 'forge';
  if (space === 'comfy') return 'comfy';
  return 'accounts';
}

export function providerForSpace(space: SpaceId): CloudProviderId | null {
  return space === 'gpt' ? 'openai' : space === 'claude' ? 'anthropic'
    : (space === 'xai' || space === 'gemini' || space === 'kimi'
      // v6.4.2 — these three use the same id for space and provider.
      || space === 'deepseek' || space === 'zai' || space === 'alibaba') ? space : null;
}

export function spaceForProvider(provider: CloudProviderId): SpaceId | null {
  if (provider === 'openai') return 'gpt';
  if (provider === 'anthropic') return 'claude';
  return provider === 'xai' || provider === 'gemini' || provider === 'kimi'
    || provider === 'deepseek' || provider === 'zai' || provider === 'alibaba' ? provider : null;
}

/** Legacy route compatibility changes navigation only; table storage stays compare. */
export function canonicalNavigation<T extends {page?: string; space?: string}>(saved:T):T {
  if (saved.space === 'forge' || saved.space === 'comfy' || /^(forge|comfy)-/.test(saved.page ?? '')) return {...saved,page:'retired-local',space:'hub'};
  // The per-provider Welcome pages are gone; a saved one opens that provider's chat.
  const home = /^(gpt|gemini|kimi)-home$/.exec(saved.page ?? '');
  if (home) return {...saved,page:`${home[1]}-chat`};
  return saved.page === 'compare-projects' ? {...saved,page:'roundtable',space:'roundtable'} : saved;
}
