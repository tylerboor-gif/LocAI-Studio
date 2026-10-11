// ── Space registry (v3.8.1) ──────────────────────────────────────────────────
// A "space" is a top-level tab in the topbar — xAI, GPT, Gemini, Kimi, Compare,
// Forge, unComfy. Until this file existed, a space's identity was scattered
// across ~10 places in App.tsx and index.css: the transition branch, the key
// gate, goHome, the logo JSX, the tab button, the sidebar section, the Page
// union, both label maps, the history-rail decision, and the accent block.
//
// v3.8 proved why that is a problem. Kimi was added to nine of those ten and
// missed the transition branch — whose final `else` was GPT, not an error. So
// switchSpace('kimi') set the sidebar to Kimi and the page to 'gpt-home', and
// the Kimi tab rendered the entire GPT welcome: GPT branding, GPT tiles, GPT
// thumbnails, "GPT generations". The sidebar was right, so it looked plausible
// enough that a screenshot caught it rather than the code.
//
// THE RULE THIS FILE ENFORCES: there is no default space. A lookup that misses
// is a visible failure, never a silent fallback to whichever provider happened
// to be last in an if/else chain.

import { PROVIDER_TINT, PROVIDER_TINT_SOFT } from './providerTints';

/* v6.4.2 (§18/§22/§25) — three new provider spaces. Appended after the
   incumbent cloud providers and before Projects so the cloud group stays
   contiguous and no existing tab moves — the same reasoning the Claude note
   below records. */
export type SpaceId = 'xai' | 'gpt' | 'gemini' | 'kimi' | 'claude' | 'deepseek' | 'zai' | 'alibaba' | 'projects' | 'compare' | 'roundtable' | 'hub' | 'forge' | 'comfy';

export interface SpaceLogo {
  /** Leading word, e.g. "Kimi" */
  name: string;
  nameColor?: string;
  /** Trailing accent word after the slash, e.g. "k3" */
  suffix?: string;
  suffixColor?: string;
  /** Compare shows three provider names rather than one — this overrides name/suffix */
  parts?: Array<{ text: string; color?: string; separator?: boolean }>;
}

export interface SpaceConfig {
  id: SpaceId;
  retired?: boolean;
  /** Text on the topbar tab */
  label: string;
  /** Tooltip on the topbar tab */
  tabTitle: string;
  /** Page to land on when entering this space with no explicit target */
  landing: string;
  /** Page that "home" means here; null = this space uses the xAI welcome overlay */
  home: string | null;
  /**
   * v4.9 B3 — where "edit this image" goes in THIS space. The rail's recent
   * cards get an Edit button that routes here, so the action follows the space
   * you are standing in instead of always dumping you in xAI's Image → Image.
   * null = this space cannot edit an image (Kimi has no image surface).
   */
  editPage: string | null;
  /**
   * Whether the right-hand rail shows generation history in this space.
   * False collapses the third grid column entirely — a space that generates
   * nothing should not reserve 272px to say so.
   */
  /**
   * Does this space HAVE a settings rail at all? Drives whether pinning
   * reserves a grid column.
   *
   * v4.6.1 — split out of showsHistoryRail, which was answering two different
   * questions with one boolean. Compare has a rail (Panel / Files / Notes); it
   * simply is not a HISTORY rail. Because the old flag was false, no column was
   * reserved and v4.3.9's "pinned without a column stays an overlay" rule laid
   * the rail over the page. Correct rule, wrong input.
   */
  hasRail: boolean;
  /** Does that rail show archive history? Compare: no. */
  showsHistoryRail: boolean;
  logo: SpaceLogo;
}

/**
 * v4.5 — the one place a space's colour lives.
 *
 * This was duplicated verbatim in WelcomeLauncher.tsx AND StudioTopBar.tsx, and
 * a third near-copy sits in roundtable.ts as SPEAKER_META.tint. Three registries
 * for one fact is how a chip ends up a different colour from the pane it opens.
 * Found while wiring the topbar honeycomb; fixed rather than flagged because
 * the new code needed a fourth reader and that was the moment to stop.
 */
export const SPACE_TINT: Record<SpaceId, string> = {
  xai: '#9ca3af',
  gpt: '#0e9384',
  gemini: '#3b82f6',
  kimi: PROVIDER_TINT.kimi,
  deepseek: PROVIDER_TINT.deepseek,
  zai: PROVIDER_TINT.zai,
  alibaba: PROVIDER_TINT.alibaba,
  // v5.1.0 — Anthropic's clay/terracotta, distinct from Kimi's coral at a
  // glance in the topbar and from Forge's orange in the sidebar.
  claude: '#d97757',
  projects: '#8b9dc3',   // v6.1.2 — a space of its own; slate, so it reads as neutral beside five provider tints
  compare: '#8b8f98',
  roundtable: '#8b8f98',
  hub: '#b78bfa',
  forge: '#f97316',
  comfy: '#a855f7',
};

export const SPACES: Record<SpaceId, SpaceConfig> = {
  xai: {
    id: 'xai',
    label: 'xAI',
    tabTitle: 'LocAI Studio (xAI)',
    /* v5.0.3 — switching into a provider space lands on its CHAT tab.
       Read by `runSpaceTransition` in App.tsx, which is the one place a space
       switch decides where to go (v3.8.1 moved that out of a hardcoded branch
       and into this registry). Chat is the tab you can always use — it needs
       no source image, no collection and no local backend running — so it is
       the honest default for "I just arrived here". The generate tabs are one
       sidebar click away and remember their own state.
       Forge and unComfy keep their generate landings deliberately: they have
       no chat, and their first useful screen really is txt2img. */
    landing: 'chat',
    home: null, // xAI uses the showWelcome overlay rather than a home route
    editPage: 'image-to-image',
    hasRail: true,
    showsHistoryRail: true,
    logo: { name: 'LocAI', suffix: 'aurora' },
  },
  gpt: {
    id: 'gpt',
    label: 'GPT',
    tabTitle: 'GPT space (OpenAI)',
    /* v5.0.3 — switching into a provider space lands on its CHAT tab.
       Read by `runSpaceTransition` in App.tsx, which is the one place a space
       switch decides where to go (v3.8.1 moved that out of a hardcoded branch
       and into this registry). Chat is the tab you can always use — it needs
       no source image, no collection and no local backend running — so it is
       the honest default for "I just arrived here". The generate tabs are one
       sidebar click away and remember their own state.
       Forge and unComfy keep their generate landings deliberately: they have
       no chat, and their first useful screen really is txt2img. */
    landing: 'gpt-chat',
    home: 'gpt-home',
    editPage: 'gpt-edit',
    hasRail: true,
    showsHistoryRail: true,
    logo: { name: 'GPT' },
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    tabTitle: 'Gemini space (Google)',
    /* v5.0.3 — switching into a provider space lands on its CHAT tab.
       Read by `runSpaceTransition` in App.tsx, which is the one place a space
       switch decides where to go (v3.8.1 moved that out of a hardcoded branch
       and into this registry). Chat is the tab you can always use — it needs
       no source image, no collection and no local backend running — so it is
       the honest default for "I just arrived here". The generate tabs are one
       sidebar click away and remember their own state.
       Forge and unComfy keep their generate landings deliberately: they have
       no chat, and their first useful screen really is txt2img. */
    landing: 'gemini-chat',
    home: 'gemini-home',
    editPage: 'gemini-edit',
    hasRail: true,
    showsHistoryRail: true,
    logo: { name: 'Gemini', nameColor: '#3b82f6', suffix: 'nano', suffixColor: '#60a5fa' },
  },
  kimi: {
    id: 'kimi',
    label: 'Kimi',
    tabTitle: 'Kimi space (Moonshot) — chat and projects; Kimi generates no images',
    /* v5.0.3 — switching into a provider space lands on its CHAT tab.
       Read by `runSpaceTransition` in App.tsx, which is the one place a space
       switch decides where to go (v3.8.1 moved that out of a hardcoded branch
       and into this registry). Chat is the tab you can always use — it needs
       no source image, no collection and no local backend running — so it is
       the honest default for "I just arrived here". The generate tabs are one
       sidebar click away and remember their own state.
       Forge and unComfy keep their generate landings deliberately: they have
       no chat, and their first useful screen really is txt2img. */
    landing: 'kimi-chat',
    home: 'kimi-home',
    editPage: null,
    // Kimi produces no generations. The rail would be either empty or full of
    // other providers' work, and neither is worth the width on a space whose
    // whole value is long context.
    hasRail: true,   // Panel / Files / Notes — a rail, just not a history one
    showsHistoryRail: false,
    logo: { name: 'Kimi', nameColor: PROVIDER_TINT.kimi, suffix: 'k3', suffixColor: PROVIDER_TINT_SOFT.kimi },
  },
  /* ── v6.4.2 — DeepSeek, Z.ai and Alibaba ──────────────────────────────────
     Each lands on Chat for the reason recorded under Kimi: chat is the tab that
     always works, needing no source image, collection or local backend.
     `showsHistoryRail` is true only where the space actually generates. */
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    tabTitle: 'DeepSeek space — V4.1 Flash chat, code and projects; DeepSeek generates no images',
    landing: 'deepseek-chat',
    home: null,
    editPage: null,
    hasRail: true,
    showsHistoryRail: false,
    logo: { name: 'DeepSeek', nameColor: PROVIDER_TINT.deepseek, suffix: 'v4.1', suffixColor: PROVIDER_TINT_SOFT.deepseek },
  },
  zai: {
    id: 'zai',
    label: 'Z.ai',
    tabTitle: 'Z.ai space — GLM-5.3-Flash chat and code, GLM-Image, CogVideoX-3 video',
    landing: 'zai-chat',
    home: null,
    // GLM-Image has no edit endpoint, so "edit this image" cannot land here.
    editPage: null,
    hasRail: true,
    showsHistoryRail: true,
    logo: { name: 'Z.ai', nameColor: PROVIDER_TINT.zai, suffix: 'glm', suffixColor: PROVIDER_TINT_SOFT.zai },
  },
  alibaba: {
    id: 'alibaba',
    label: 'Qwen',
    tabTitle: 'Alibaba space — Qwen3.8-Flash chat and code, Qwen Image 3.0, Wan 3.0 video',
    landing: 'alibaba-chat',
    home: null,
    // Qwen Image 3.0 does both generation and editing, so it is the edit target.
    editPage: 'alibaba-image',
    hasRail: true,
    showsHistoryRail: true,
    logo: { name: 'Qwen', nameColor: PROVIDER_TINT.alibaba, suffix: '3.8', suffixColor: PROVIDER_TINT_SOFT.alibaba },
  },
  /* ── Claude (v5.1.0) ────────────────────────────────────────────────────
     Placed after Kimi and before Compare so the cloud providers stay
     contiguous and Compare keeps its position as the divider before the local
     backends. Chosen deliberately over inserting it earlier: no existing tab
     moves, and four tabs of muscle memory is worth more than any ordering
     argument.

     NO GENERATE GROUP. Anthropic has no image or video endpoint, so — exactly
     like Kimi — an empty section would advertise a capability that does not
     exist. */
  claude: {
    id: 'claude',
    label: 'Claude',
    tabTitle: 'Claude space (Anthropic) — chat, code and projects; Claude generates no images',
    landing: 'claude-chat',
    // No Welcome page in this space, so the wordmark returns to Chat — the
    // landing. A `home` pointing at an unmounted route is a dead click.
    home: 'claude-chat',
    editPage: null,
    // A rail, but not a history one: Claude produces no generations, so a
    // recent-work rail would show other providers' output.
    hasRail: true,
    showsHistoryRail: false,
    logo: { name: 'Claude', nameColor: '#d97757', suffix: 'opus 5', suffixColor: '#e8a087' },
  },
  compare: {
    id: 'compare',
    label: 'Compare',
    tabTitle: 'Compare providers side by side',
    landing: 'compare',
    home: 'compare',
    // Compare's rail carries settings, not recent cards, so the Edit action
    // never appears here; routing would also need a compareMode, not just a page.
    editPage: null,
    hasRail: true,
    showsHistoryRail: true, // rendered, but blanked — see historyBlank in App
    logo: {
      // v4.3.2: the Compare space showed "xAI Studio" in the top bar, which read
      // as the wrong space entirely. Its identity is the table, not one seat.
      // v5.0.2 — was 'Roundtable'. The app is LocAI Studio in every other
      // space, and a different wordmark here read as a different application
      // rather than a different room in the same one. The four-provider
      // `parts` strip below already says what this space is.
      name: 'LocAI',
      parts: [
        { text: 'xAI' },
        { text: '·', separator: true },
        { text: 'GPT', color: '#0e9384' },
        { text: '·', separator: true },
        { text: 'Gemini', color: '#3b82f6' },
        { text: '·', separator: true },
        { text: 'Kimi', color: PROVIDER_TINT.kimi },
      ],
    },
  },
  /* ── Hub (v6.0) ─────────────────────────────────────────────────────────
     A crew of roles over one shared project. Placed after Compare (the other
     multi-model room) and before the local backends. No rail: the job's own
     screens carry every control. No home: the Hub IS its landing. */
  /* ── v6.1.2 — PROJECTS IS ITS OWN SPACE ────────────────────────────────────
     The store has been shared since v6.0, so a project never belonged to a
     provider — but the page lived inside each one, which meant every list had
     to explain why GPT's project was visible in xAI's space. One space, one
     mount, and the model that answers is a picker inside it. Provider spaces
     keep Chat and Code, where single-model identity is real. */
  projects: {
    id: 'projects',
    label: 'Projects',
    tabTitle: 'Projects — your files, memory and chats, whichever model answers',
    landing: 'projects',
    home: null,
    editPage: null,
    hasRail: true,
    showsHistoryRail: false,
    logo: { name: 'LocAI', nameColor: '#8b9dc3', suffix: 'projects', suffixColor: '#b8c6de' },
  },
  roundtable: { id:'roundtable', label:'Roundtable', tabTitle:'Collaborative Roundtable', landing:'roundtable', home:'roundtable', editPage:null, hasRail:true, showsHistoryRail:false, logo:{name:'LocAI',suffix:'Roundtable'} },
  hub: {
    id: 'hub',
    label: 'Hub',
    tabTitle: 'Hub — a crew of models working one goal in a shared project',
    landing: 'hub',
    home: null,
    editPage: null,
    hasRail: true,   // v6.1 — job settings, memory and the Tips tray
    showsHistoryRail: false,
    logo: { name: 'LocAI', nameColor: '#b78bfa', suffix: 'hub', suffixColor: '#d3bcff' },
  },
  forge: {
    id: 'forge',
    retired: true,
    label: 'Forge',
    tabTitle: 'Local Stable Diffusion WebUI Forge',
    landing: 'forge-txt2img',
    home: 'forge-txt2img',
    editPage: 'forge-img2img',
    hasRail: true,
    showsHistoryRail: true,
    logo: { name: 'Forge', suffix: 'local' },
  },
  comfy: {
    id: 'comfy',
    retired: true,
    label: 'unComfy',
    tabTitle: 'Local ComfyUI backend',
    landing: 'comfy-txt2img',
    home: 'comfy-txt2img',
    editPage: 'comfy-img2img',
    hasRail: true,
    showsHistoryRail: true,
    logo: { name: 'unComfy', nameColor: 'var(--accent)', suffix: 'flux' },
  },
};

/** Order the tabs appear in the topbar. */
// v5.1.0 — Claude sits after Kimi and before Compare: the cloud providers stay
// contiguous, Compare keeps its role as the divider before the local backends,
// and no existing tab moves. This one array is what places the topbar tab.
/* v6.1.2 — Projects sits after the five providers and before Compare: the
   provider spaces are "one model", and everything from Projects rightwards is
   "your work, any model". */
export const SPACE_ORDER: SpaceId[] = ['xai', 'gpt', 'gemini', 'kimi', 'claude', 'deepseek', 'zai', 'alibaba', 'projects', 'compare', 'roundtable', 'hub'];

/** Throws rather than returning a default — see the header note. */
export function spaceConfig(id: SpaceId): SpaceConfig {
  const cfg = SPACES[id];
  if (!cfg) throw new Error(`[spaces] unregistered space "${id}" — add it to SPACES in src/spaces.ts`);
  return cfg;
}

/** Which space a page belongs to, by prefix. Used to keep the rail decision and
 *  the active tab in agreement without a second list of routes. */
export function spaceForPage(page: string): SpaceId | null {
  if (page.startsWith('kimi-')) return 'kimi';
  if (page.startsWith('claude-')) return 'claude';
  if (page.startsWith('gemini-')) return 'gemini';
  if (page.startsWith('gpt-')) return 'gpt';
  if (page.startsWith('forge-')) return 'forge';
  if (page.startsWith('comfy-')) return 'comfy';
  if (page === 'roundtable' || page === 'roundtable-account' || page === 'compare-projects') return 'roundtable';
  if (page === 'compare') return 'compare';
  if (page === 'hub' || page.startsWith('hub-')) return 'hub';
  /* v6.1.2 — the four per-provider project pages still resolve here so a saved
     page id from an older build lands somewhere real instead of a blank space.
     App redirects them to 'projects' on arrival. */
  if (page === 'projects-account' || page === 'projects' || /^(gpt|gemini|kimi|claude)-projects$/.test(page)) return 'projects';
  return null;
}
