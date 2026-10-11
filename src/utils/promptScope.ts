// ── Prompt scoping (v4.1) ────────────────────────────────────────────────────
// A saved prompt's `mode` field has, since v3.3.2, been the EXACT tab it was
// saved on — 'comfy-txt2img', 'gemini-video', 'compare-t2i'. That is the right
// data model. What was wrong was the way it got computed: a twelve-branch
// ternary in App.tsx, repeated verbatim in three places, every branch cast
// `as never` to get past the fact that GenerationMode does not contain any of
// those strings.
//
// The type escape was hiding a real limitation. Because the key is one flat
// string, a prompt written on Gemini's image page is invisible from Gemini's
// video page — there was no way to ask "everything in this space" without
// parsing the key by hand.
//
// v4.1 keeps the stored value byte-identical (no migration, nothing to lose)
// and adds a reader that decomposes it into space + page. That gives the three
// scopes the Studio prompt drawer offers — this page, this tab, everywhere —
// without changing a single saved record.

import type { SpaceId } from '../spaces';
import { spaceForPage } from '../spaces';
import type { CompareMode } from '../nav';

/** The exact tab key a prompt saves under. Stored verbatim in SavedPrompt.mode. */
export type PromptScopeKey = string;

export type ScopeBreadth = 'page' | 'space' | 'all';

/**
 * The key for the tab currently open. This is the single definition that
 * replaces the repeated ternary; App passes its page + compareMode and gets
 * back the same strings v3.3.2 already writes.
 */
export function promptScopeKey(page: string, compareMode?: CompareMode): PromptScopeKey {
  if (page === 'compare') return `compare-${compareMode ?? 't2i'}`;
  return page;
}

/**
 * Which space a scope key belongs to. Compare keys carry a sub-mode suffix, so
 * they are matched before the generic prefix rules; local and provider pages
 * defer to spaceForPage, which is already the one authority on prefixes.
 *
 * xAI is the only space whose pages carry no prefix ('chat', 'text-to-image'),
 * so it is the fallthrough — but only after every other space has been ruled
 * out by name, never as a silent default for an unknown string.
 */
export function spaceForScope(key: PromptScopeKey): SpaceId | null {
  if (key === 'compare' || key.startsWith('compare-')) return 'compare';
  const byPrefix = spaceForPage(key);
  if (byPrefix) return byPrefix;
  if (XAI_SCOPES.has(key)) return 'xai';
  return null;
}

/** Every scope key that belongs to xAI, whose pages have no prefix. */
const XAI_SCOPES = new Set<string>([
  'chat', 'code', 'projects',
  'text-to-image', 'image-to-image', 'multi-image-edit',
  'text-to-video', 'image-to-video', 'video-continue', 'video-to-frame',
  'reference-to-video', 'video-composer', 'reference-builder', 'video-edit', 'video-extend', 'video-capture',
]);

/**
 * Does a saved prompt belong in the drawer right now?
 *
 * 'page'  — saved on exactly this tab. Identical to v4.0.3 behaviour.
 * 'space' — anywhere in this provider. New in v4.1.
 * 'all'   — every prompt, with its home tab labelled on the row.
 */
export function promptInScope(
  promptMode: string,
  currentKey: PromptScopeKey,
  breadth: ScopeBreadth,
): boolean {
  if (breadth === 'all') return true;
  if (breadth === 'page') return promptMode === currentKey;
  const a = spaceForScope(promptMode);
  const b = spaceForScope(currentKey);
  return a !== null && a === b;
}

/**
 * Human label for a scope key, for the "everywhere" rows which need to say
 * where each prompt lives. Falls back to the raw key rather than inventing a
 * name — an unlabelled key is a registry gap worth seeing.
 */
export function scopeLabel(key: PromptScopeKey): string {
  return SCOPE_LABELS[key] ?? key;
}

const SCOPE_LABELS: Record<string, string> = {
  'chat': 'xAI · Chat',
  'code': 'xAI · Code',
  'projects': 'xAI · Projects',
  'text-to-image': 'xAI · Text → Image',
  'image-to-image': 'xAI · Image → Image',
  'multi-image-edit': 'xAI · Multi-Image Edit',
  'text-to-video': 'xAI · Text → Video',
  'image-to-video': 'xAI · Image → Video',
  'video-continue': 'xAI · Continue Video',
  'video-to-frame': 'xAI · Capture Frame',
  'reference-to-video': 'xAI · Reference → Video',
  'video-composer': 'xAI · Video Composer',
  'reference-builder': 'xAI · Reference Sets',
  'video-edit': 'xAI · Video Edit',
  'gpt-chat': 'GPT · Chat',
  'gpt-code': 'GPT · Code',
  'gpt-image': 'GPT · Text → Image',
  'gpt-edit': 'GPT · Image Edit',
  'gpt-video': 'GPT · Sora Video',
  'gemini-chat': 'Gemini · Chat',
  'gemini-image': 'Gemini · Text → Image',
  'gemini-edit': 'Gemini · Image Edit',
  'gemini-video': 'Gemini · Video',
  'zai-image': 'Z.ai · Text → Image',
  'zai-video': 'Z.ai · CogVideoX',
  'alibaba-image': 'Alibaba · Text → Image',
  'alibaba-image-edit': 'Alibaba · Image → Image',
  'alibaba-video': 'Alibaba · Wan Video',
  'kimi-chat': 'Kimi · Chat',
  'compare-chat': 'Compare · Side by side',
  'compare-t2i': 'Compare · Text → Image',
  'compare-i2i': 'Compare · Image → Image',
  'compare-t2v': 'Compare · Text → Video',
  'compare-i2v': 'Compare · Image → Video',
  'forge-txt2img': 'Forge · Text → Image',
  'forge-img2img': 'Forge · Image → Image',
  'forge-inpaint': 'Forge · Inpaint',
  'forge-seedlab': 'Forge · Seed Lab',
  'comfy-txt2img': 'unComfy · Text → Image',
  'comfy-img2img': 'unComfy · Image → Image',
  'comfy-inpaint': 'unComfy · Inpaint',
  'comfy-seedlab': 'unComfy · Seed Lab',
  'comfy-sandbox': 'unComfy · Sandbox',
};

// ── Tab recap matching (v4.3.1) ──────────────────────────────────────────────
// The rail shows the last five generations FROM THE TAB YOU ARE ON. That is not
// a prompt-scope lookup: a history entry records a GenerationMode ('text-to-
// image') and a provider ('openai'), never a tab key ('gpt-image'). Matching
// entry.mode against the scope key directly returns nothing on every page whose
// route is prefixed — GPT, Gemini, Forge and unComfy — which is to say most of
// the app.
//
// So the match is two-part: the space must agree, and the mode must be one the
// page actually produces.

/** Provider strings as written into history, mapped to the space that owns them. */
export const PROVIDER_SPACE: Record<string, SpaceId> = {
  xai: 'xai', external: 'xai',
  openai: 'gpt', gpt: 'gpt',
  gemini: 'gemini', google: 'gemini',
  kimi: 'kimi', moonshot: 'kimi',
  anthropic: 'claude', claude: 'claude',
  deepseek: 'deepseek', zai: 'zai', alibaba: 'alibaba',
  comfyui: 'comfy', comfy: 'comfy',
  'stable-diffusion': 'forge', forge: 'forge',
  compare: 'compare',
  local: 'xai',
};

/** Modes a given page can produce. Anything unlisted matches on space alone. */
const PAGE_MODES: Record<string, string[]> = {
  // Conversation tabs produce no archive entries of their own except images the
  // model drew in-conversation, which are filed as text-to-image by the hosted
  // tool. Without these entries the fallback matched on SPACE alone, so every
  // render from every generative tab showed up in the chat rail's recap.
  // v4.3.9 — Chat keeps text-to-image so images the model drew in conversation
  // stay in its rail. Code does not: nothing is drawn there, so every entry it
  // showed was a Text -> Image tab render leaking in. Ty's call.
  // KNOWN LIMIT: an in-conversation image and a tab render are archived
  // identically (same mode, same provider), so the chat rail still shows both.
  // Separating them needs a `surface` field on the entry, and archive meta is a
  // WHITELIST on write — that is a migration, not a one-liner. Earmarked.
  'chat': ['text-to-image'],
  'code': [],
  'gpt-chat': ['text-to-image'],
  'gpt-code': [],
  'kimi-chat': [],
  'gemini-chat': [],
  'projects': [],
  'gpt-projects': [],
  'text-to-image': ['text-to-image'],
  'image-to-image': ['image-to-image'],
  'multi-image-edit': ['multi-image-edit'],
  'text-to-video': ['text-to-video'],
  'image-to-video': ['image-to-video'],
  'reference-to-video': ['reference-to-video'],
  'video-continue': ['video-extend'],
  'video-to-frame': ['video-capture'],
  'video-composer': ['text-to-video', 'image-to-video', 'reference-to-video'],
  'video-edit': ['video-edit'],
  'gpt-image': ['text-to-image'],
  'gpt-edit': ['image-to-image', 'multi-image-edit'],
  'gpt-video': ['text-to-video', 'image-to-video'],
  'gemini-image': ['text-to-image'],
  'gemini-edit': ['image-to-image', 'multi-image-edit'],
  'gemini-video': ['text-to-video', 'image-to-video'],
  'zai-image': ['text-to-image'],
  'zai-video': ['text-to-video', 'image-to-video'],
  'alibaba-image': ['text-to-image'],
  'alibaba-image-edit': ['image-to-image'],
  'alibaba-video': ['text-to-video', 'image-to-video'],
  'forge-txt2img': ['text-to-image'],
  'forge-img2img': ['image-to-image'],
  'forge-inpaint': ['image-to-image'],
  'comfy-txt2img': ['text-to-image'],
  'comfy-img2img': ['image-to-image'],
  'comfy-inpaint': ['image-to-image'],
};

/** Does this history entry belong to the tab currently open? */
export function entryOnTab(
  entry: { mode?: string; provider?: string; originSurface?: string },
  pageKey: PromptScopeKey,
): boolean {
  if (entry.originSurface) return entry.originSurface === pageKey;
  const wantSpace = spaceForScope(pageKey);
  if (!wantSpace) return false;
  const gotSpace = PROVIDER_SPACE[String(entry.provider ?? '')] ?? null;
  // An entry with no recognised provider is legacy data from before providers
  // were recorded. Those are xAI's — that is the only space that predates the
  // field — rather than silently belonging to nothing.
  if ((gotSpace ?? 'xai') !== wantSpace) return false;
  const modes = PAGE_MODES[pageKey];
  return !modes || modes.includes(String(entry.mode ?? ''));
}
