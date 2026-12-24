// ── Navigation registry (v4.1) ───────────────────────────────────────────────
// Every route a space offers, in one place. Until this file existed the sidebar
// was 270 lines of hand-written JSX in App.tsx with one `activeSpace === 'x'`
// block per space, which is why v3.8's Kimi bug was possible: nine of ten
// places updated, the tenth silently wrong.
//
// spaces.ts fixed identity. This fixes navigation. Same rule applies — a lookup
// that misses throws rather than falling back to whichever branch came last.
//
// The Ty Mode sidebar still renders the original JSX untouched. This registry
// drives the Studio sidebar and the Welcome launcher, so the two chromes cannot
// disagree about which pages exist: both read from here.

import type { SpaceId } from './spaces';
import { TIA_PAGES } from './utils/tai/hostBridge';

export interface NavItem {
  /** Page id, matching App's Page union. Kept as string so nav.ts stays free of App. */
  page: string;
  icon: string;
  label: string;
  /** Longer explanation, surfaced as a title attribute. */
  hint?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

// Transcribed from the v4.0.3 sidebar, route for route. Anything added to a
// space's sidebar belongs here first.
/* ── v6.6.5 §19 — THE STANDALONE CODE PAGES ARE GONE ────────────────────────
   Coding is a MODE on a conversation, not a parallel permanent page. Shipping
   both meant "coding" named two different things at once. Each provider's Code
   page and its history fold into that provider's Chat surface as Coding-mode
   conversations (utils/conversationStore.ts `foldCodeSurface`); the routes stay
   reachable so an old link or a restored session still resolves, but nothing
   navigates to them any more. */
export const SPACE_NAV: Record<SpaceId, NavGroup[]> = {
  xai: [
    { label: 'Interact', items: [
      { page: 'chat', icon: '◇', label: 'Chat' },
    ] },
    { label: 'Generate', items: [
      { page: 'text-to-image', icon: '✦', label: 'Text → Image' },
      { page: 'image-to-image', icon: '◼', label: 'Image → Image' },
      { page: 'multi-image-edit', icon: '◼◼', label: 'Multi-Image Edit' },
      { page: 'text-to-video', icon: '▶', label: 'Text → Video' },
      { page: 'image-to-video', icon: '▶', label: 'Image → Video' },
      { page: 'video-continue', icon: '↗', label: 'Continue Video', hint: 'Append motion through xAI’s dedicated extension endpoint' },
      { page: 'video-composer', icon: '◆▶', label: 'Video Composer', hint: 'Compose with exact start/end frames plus local Reference Sets' },
      { page: 'reference-builder', icon: '◈', label: 'Reference Sets', hint: 'Build reusable local ingredients — subjects, wardrobe, objects, settings, styles and voices' },
      { page: 'reference-to-video', icon: '◼▶', label: 'Reference → Video' },
      { page: 'video-edit', icon: '✎', label: 'Video Edit' },
    ] },
    { label: 'Archive', items: [
      // v5.2.7 — Account first. It is the tab you open to check what you have
      // spent, paste a key or read memory, and it sat below two browsing tabs
      // in every space. Order is not decoration in a sidebar: the top item is
      // the one found without reading.
      // v5.0.2 — was 'Billing & Usage'. Every other space calls this tab Account;
      // being the odd one out made it read like a different kind of page. Only
      // the LABEL changed — the page id stays 'account', so nothing routes
      // differently and no persisted state moves.
      { page: 'account', icon: '◐', label: 'Account' },
      { page: 'files', icon: '▤', label: 'Files' },
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
  gpt: [
    { label: 'Interact', items: [
      { page: 'gpt-chat', icon: '◇', label: 'Chat' },
    ] },
    { label: 'Generate', items: [
      { page: 'gpt-image', icon: '✦', label: 'Text → Image' },
      { page: 'gpt-edit', icon: '◨', label: 'Image Edit' },
      { page: 'gpt-video', icon: '▶', label: 'Sora Video', hint: 'Sora 2 retires 24 September 2026' },
    ] },
    { label: 'Archive', items: [
      { page: 'gpt-account', icon: '◐', label: 'Account' },
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
  gemini: [
    { label: 'Interact', items: [
      { page: 'gemini-chat', icon: '◇', label: 'Chat' },
    ] },
    { label: 'Generate', items: [
      { page: 'gemini-image', icon: '✦', label: 'Text → Image' },
      { page: 'gemini-edit', icon: '◨', label: 'Image Edit' },
      { page: 'gemini-video', icon: '▶', label: 'Veo Video' },
      { page: 'gemini-omni', icon: '◇▶', label: 'Omni Video' },
    ] },
    { label: 'Archive', items: [
      { page: 'gemini-account', icon: '◐', label: 'Account' },
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
  projects: [
    { label: 'Work', items: [
      { page: 'projects', icon: '▤', label: 'Projects' },
    ] },
    { label: 'Manage', items: [
      { page: 'projects-account', icon: '⚙', label: 'Account' },
    ] },
  ],
  roundtable: [
    {label:'Work',items:[{page:'roundtable',icon:'▤',label:'Roundtable'}]},
    {label:'Manage',items:[{page:'roundtable-account',icon:'⚙',label:'Account'}]},
  ],
  hub: [
    { label: 'Work', items: [
      { page: 'hub', icon: '⬢', label: 'Mission Control' },
      { page: 'hub-queue', icon: '☑', label: 'Work Queue' },
    ] },
    { label: 'Labs', items: [
      { page: 'hub-bench', icon: '⌬', label: 'Test Bench', hint: 'Qualify a candidate against known contracts. $0 deterministic.' },
      { page: 'hub-decision-lab', icon: '◈', label: 'Decision Lab', hint: 'The Governor\'s decisions and their history.' },
    ] },
    { label: 'Global', items: [
      { page: 'hub-ledger', icon: '▥', label: 'Global Ledger' },
    ] },
    { label: 'Manage', items: [
      { page: 'hub-account', icon: '⚙', label: 'Squad' },
    ] },
  ],
  kimi: [
    // No Generate group: Moonshot has no image or video endpoint. An empty
    // section would imply a capability that does not exist.
    { label: 'Interact', items: [
      { page: 'kimi-chat', icon: '◇', label: 'Chat' },
    ] },
    { label: 'Manage', items: [
      { page: 'kimi-account', icon: '⚙', label: 'Account' },
      /* v5.3.2.1 — Release Notes reached six spaces and not these two. It is
         the same page everywhere; a space that omits it is not a decision, it is
         a list somebody forgot to extend. */
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
  /* Claude (v5.1.0). Chat / Code / Projects, then Account + Gallery — the
     shape Ty specified. No Generate group: Anthropic has no image or video
     endpoint, and an empty section would imply one. Mirrors Kimi's layout,
     which is the other no-generation provider space. */
  claude: [
    { label: 'Interact', items: [
      { page: 'claude-chat', icon: '◇', label: 'Chat' },
    ] },
    { label: 'Manage', items: [
      { page: 'claude-account', icon: '⚙', label: 'Account' },
      /* v5.3.2.1 — Release Notes reached six spaces and not these two. It is
         the same page everywhere; a space that omits it is not a decision, it is
         a list somebody forgot to extend. */
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
  /* ── v6.4.2 (§18/§22/§25/§38) — THE THREE NEW PROVIDER SPACES ─────────────
     Routes only appear here where an adapter actually backs them. DeepSeek is
     text-only, so it has no Generate group at all — §22 is explicit that it must
     never appear as an empty creative branch, and `providerSurfacesFor` derives
     Generate membership from these very tables. */
  deepseek: [
    { label: 'Interact', items: [
      { page: 'deepseek-chat', icon: '◇', label: 'Chat', hint: 'DeepSeek V4.1 Flash — 1M context, stateless API' },
    ] },
    { label: 'Manage', items: [
      { page: 'deepseek-account', icon: '⚙', label: 'Account' },
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
  zai: [
    { label: 'Interact', items: [
      { page: 'zai-chat', icon: '◇', label: 'Chat', hint: 'GLM-5.3-Flash — thinking is always on' },
    ] },
    { label: 'Generate', items: [
      { page: 'zai-image', icon: '✦', label: 'Text → Image', hint: 'GLM-Image — text to image only; one image per call' },
      { page: 'zai-video', icon: '▶', label: 'Video', hint: 'CogVideoX-3 — 5s or 10s, text or image to video' },
    ] },
    { label: 'Manage', items: [
      { page: 'zai-account', icon: '⚙', label: 'Account' },
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
  alibaba: [
    { label: 'Interact', items: [
      { page: 'alibaba-chat', icon: '◇', label: 'Chat', hint: 'Qwen3.8-Flash — price and availability follow your connected region' },
    ] },
    { label: 'Generate', items: [
      { page: 'alibaba-image', icon: '✦', label: 'Text → Image', hint: 'Alibaba image generation · controls adapt to the selected model' },
      { page: 'alibaba-image-edit', icon: '◨', label: 'Image → Image', hint: 'Alibaba image editing · controls adapt to the selected model' },
      { page: 'alibaba-video', icon: '▶', label: 'Video', hint: 'Wan 3.0 — 2–30s, reference media, preview' },
    ] },
    { label: 'Manage', items: [
      { page: 'alibaba-account', icon: '⚙', label: 'Account' },
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
  // Retired. It has no pages of its own: every old route opens the Roundtable (spaces.ts `replacedBy`).
  compare: [],
  forge: [
    { label: 'Generate', items: [
      { page: 'forge-txt2img', icon: '✦', label: 'Text → Image' },
      { page: 'forge-img2img', icon: '◨', label: 'Image → Image' },
      { page: 'forge-inpaint', icon: '✎', label: 'Inpaint' },
      { page: 'forge-seedlab', icon: '▩', label: 'Seed Lab' },
    ] },
    { label: 'Machine', items: [
      { page: 'forge-backend', icon: '▤', label: 'Backend' },
    ] },
    { label: 'Archive', items: [
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
  comfy: [
    { label: 'Generate', items: [
      { page: 'comfy-txt2img', icon: '✦', label: 'Text → Image' },
      { page: 'comfy-img2img', icon: '◨', label: 'Image → Image' },
      { page: 'comfy-inpaint', icon: '✎', label: 'Inpaint' },
      { page: 'comfy-seedlab', icon: '▩', label: 'Seed Lab' },
    ] },
    { label: 'Machine', items: [
      { page: 'comfy-sandbox', icon: '⚙', label: 'Bullshit Sandbox',
        hint: 'See exactly what this page sends to ComfyUI — no node editor required' },
      { page: 'comfy-backend', icon: '▤', label: 'Backend' },
    ] },
    { label: 'Archive', items: [
      { page: 'releases', icon: '≡', label: 'Release Notes' },
    ] },
  ],
};

/** v6.8.8.3 Gate B: TIA's own sidebar, in Ty's order. Her pages live under the `tia` destination, not a provider space. */
export const TIA_NAV: NavGroup[] = [
  { label: 'TIA', items: TIA_PAGES.filter(p => ['tia-companion', 'tia-today', 'tia-activity', 'tia-memory'].includes(p.page)).map(p => ({ page: p.page, icon: p.icon, label: p.label, hint: p.hint })) },
  { label: 'Settings', items: TIA_PAGES.filter(p => ['tia-abilities', 'tia-voice', 'tia-mac'].includes(p.page)).map(p => ({ page: p.page, icon: p.icon, label: p.label, hint: p.hint })) },
  { label: 'Labs', items: TIA_PAGES.filter(p => ['tia-desk-lab', 'tia-checkup'].includes(p.page)).map(p => ({ page: p.page, icon: p.icon, label: p.label, hint: p.hint })) },
];

/** Throws rather than returning a default — see spaces.ts for why. */
export function navFor(space: SpaceId): NavGroup[] {
  const groups = SPACE_NAV[space];
  if (!groups) throw new Error(`[nav] unregistered space "${space}" — add it to SPACE_NAV in src/nav.ts`);
  return groups;
}

// ── Welcome launcher routing ─────────────────────────────────────────────────
// What the launcher offers is derived from the routes above, never from a
// second hand-maintained list. If a space loses its video page, it drops out of
// the video row here automatically.

export type Intent = 'image' | 'video' | 'chat' | 'code' | 'roundtable';

export const INTENTS: Array<{ id: Intent; icon: string; label: string; blurb: string }> = [
  { id: 'image', icon: '✦', label: 'Image', blurb: 'From a description, or from one you already have' },
  { id: 'video', icon: '▶', label: 'Video', blurb: 'From text or a first frame' },
  { id: 'chat', icon: '◇', label: 'Answer', blurb: 'Ask, draft, or think something through' },
  { id: 'code', icon: '⌗', label: 'Code', blurb: 'Write it, review it, fix it' },
  { id: 'roundtable', icon: '▦', label: 'Roundtable', blurb: 'Your models in one conversation' },
];

/** Landing page for an intent within a space, or null if the space cannot do it. */
const INTENT_ROUTE: Record<Intent, Partial<Record<SpaceId, { page: string }>>> = {
  image: {
    xai: { page: 'text-to-image' },
    gpt: { page: 'gpt-image' },
    gemini: { page: 'gemini-image' },
    forge: { page: 'forge-txt2img' },
    comfy: { page: 'comfy-txt2img' },
  },
  video: {
    xai: { page: 'text-to-video' },
    gpt: { page: 'gpt-video' },
    gemini: { page: 'gemini-video' },
  },
  chat: {
    xai: { page: 'chat' },
    gpt: { page: 'gpt-chat' },
    gemini: { page: 'gemini-chat' },
    kimi: { page: 'kimi-chat' },
  },
  /* v6.6.5 §19 — Code is a mode, so the Code intent lands on the provider's
     conversation surface, where the owner picks or starts a Coding
     conversation. It no longer routes to a standalone Code page. */
  code: {
    xai: { page: 'chat' },
    gpt: { page: 'gpt-chat' },
    claude: { page: 'claude-chat' },
    deepseek: { page: 'deepseek-chat' },
    zai: { page: 'zai-chat' },
    alibaba: { page: 'alibaba-chat' },
  },
  roundtable: {
    roundtable: { page: 'roundtable' },
  },
};

/** Spaces that can serve an intent, in topbar order. Empty is a real answer. */
export function spacesForIntent(intent: Intent, order: SpaceId[]): SpaceId[] {
  const table = INTENT_ROUTE[intent];
  if (!table) throw new Error(`[nav] unknown intent "${intent}"`);
  return order.filter(id => table[id]);
}

export function routeForIntent(intent: Intent, space: SpaceId): { page: string } | null {
  return INTENT_ROUTE[intent][space] ?? null;
}

/** Pages that take a typed prompt. Used to decide whether Welcome hands text over. */
export function acceptsPrompt(page: string): boolean {
  return !['gallery', 'files', 'releases', 'account', 'gpt-account', 'gemini-account',
    'kimi-account', 'claude-account', 'forge-backend', 'comfy-backend'].includes(page);
}
