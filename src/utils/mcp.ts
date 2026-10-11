// ── MCP (v4.7) ───────────────────────────────────────────────────────────────
//
// The Model Context Protocol lets a model call tools exposed by an external
// server. Two deployment shapes exist; this module implements ONLY the first,
// and the distinction is the whole product decision:
//
//   REMOTE  — you give the provider a URL and THEY connect to it from their
//             servers. No code runs on this machine, nothing on disk is
//             touched, and the result comes back in the conversation exactly
//             like web search does. Supported by xAI, OpenAI and Gemini.
//
//   LOCAL   — a process on the user's own machine over stdio. Nothing leaves,
//             but a browser cannot speak stdio, so this needs the dev server.
//             Not implemented. See the research addendum for the tension: no
//             configuration today gives all three providers local-only access.
//
// WHY REMOTE FIRST. It is the shape that already matches how this app thinks
// about tools — the work happens elsewhere, results come back — and it is the
// one that does not require an agent walking the user's filesystem. Ty was
// explicit that he does not want the local-agent version.
//
// Kimi is absent by capability, not oversight: Moonshot's models score well on
// MCP benchmarks, but the integration lives in their terminal agent (Kimi Code)
// and their chat API does not accept an mcp server block. Same shape as
// structured outputs — three enforce, one sits out.

import type { ProviderKey } from '../types';

export interface McpServer {
  id: string;
  /** What the user calls it. */
  label: string;
  /** The server's endpoint. Must be https — see validateServer. */
  url: string;
  /** Optional bearer token. Stored with the rest of the app's keys. */
  token?: string;
  /** Off by default. Connecting is a decision, not a side effect of saving. */
  enabled: boolean;
  /** Tool names the user has allowed. Empty = all the server offers. */
  allow?: string[];
  addedAt: number;
}

/** Providers whose APIs accept a remote MCP server block. */
export const MCP_SUPPORT: Record<ProviderKey, boolean> = {
  /* ⚠️ v6.4.2 — AN OPERATIONAL GATE. `false` means this app will not send a
     remote MCP block to that provider, because no first-party documentation
     retrieved for this build describes one. It is NOT a claim that the provider
     lacks the feature — that distinction lives in the Model Profile's tri-state,
     where these read `'unknown'`. This registry's own history (the Gemini note
     below) is that an optimistic `true` costs a build to discover, so the GATE
     stays closed while the CAPABILITY stays unresolved. */
  deepseek: false,
  zai: false,
  alibaba: false,
  xai: true,
  openai: true,
  /* ⚠️ v5.2.4 — WAS `true`, AND IT WAS WRONG. This registry and
     `capabilityNotes.ts` disagreed about Gemini for a build; the notes were
     right. Remote MCP on Google is an INTERACTIONS API feature, and this app
     talks to `generateContent`, which has no server block to put it in. The
     Gemini chat client never passed servers to its sender either, so the truth
     on the wire has always been "no" — the flag was aspiration.
     Set false rather than shipping a panel that connects to nothing: an
     integration that silently does nothing is exactly the failure Ty spent a
     session chasing on GPT and xAI.
     ⚠️ v5.2.4.1 — BACK TO `true`, ON PURPOSE, AND TY IS RIGHT. Hiding the panel
     removed the instrument along with the feature: there was then no way to
     find out whether Google had shipped it, and "we think it does not work" is
     not a thing this project is willing to leave in a registry. The panel is
     back, the servers are attached to the request, and the outcome is reported
     in the work log — so the next Gemini turn with a server enabled ANSWERS the
     question instead of us arguing about it. If `generateContent` rejects the
     block, that is a visible error rather than a silent nothing, which is the
     whole difference between this and the GPT/xAI bug.
     ⚠️ v5.2.5 — ANSWERED. The experiment ran and Gemini refused, verbatim:
     `Unknown name "mcp" at 'tools[1]': Cannot find field.` So `generateContent`
     has no MCP tool block, the capability notes were right all along, and this
     is now a FACT with a citation rather than either of the two opinions we
     spent a build alternating between. Back to false — but the panel stays,
     showing the unsupported state, because removing the instrument is what made
     this unanswerable the first time. It flips when we move to the Interactions
     API (earmark C), where MCP actually lives. */
  gemini: false,
  kimi: false,
  /* v5.1.0 — Anthropic's MCP connector reaches remote servers directly from
     the Messages API, no separate client. Rides a beta header, which
     utils/anthropic.ts sends only when servers are actually attached. */
  anthropic: true,
};

export interface McpProblem { level: 'error' | 'warning'; text: string; }

/**
 * Everything wrong with a server definition, in the user's language.
 *
 * The https check is an error rather than a warning on purpose: a plaintext
 * endpoint would carry the bearer token and every tool argument in the clear,
 * and the provider connects to it from their own network where the user cannot
 * see what happened.
 */
export function validateServer(s: Pick<McpServer, 'label' | 'url'>): McpProblem[] {
  const out: McpProblem[] = [];
  if (!s.label.trim()) out.push({ level: 'error', text: 'Give it a name so you can tell it apart later.' });
  const url = s.url.trim();
  if (!url) {
    out.push({ level: 'error', text: 'Needs the server address.' });
    return out;
  }
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch { /* handled below */ }
  if (!parsed) {
    out.push({ level: 'error', text: 'That is not a valid address. It should look like https://example.com/mcp' });
    return out;
  }
  if (parsed.protocol !== 'https:') {
    out.push({
      level: 'error',
      text: 'Must be https. The provider connects to this from their own network, and anything else would send your token and every tool argument unencrypted.',
    });
  }
  if (/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(parsed.hostname)) {
    out.push({
      level: 'warning',
      text: 'This looks like an address on your own machine. The provider connects from THEIR servers, so they will not be able to reach it.',
    });
  }
  return out;
}

/**
 * The `mcp_servers` block for a request, or [] when nothing applies.
 *
 * Disabled servers and unsupported providers are dropped here rather than at
 * the call sites — the same rule the tool registry follows, and for the same
 * reason: a stale flag reaching the wire is a 400 that takes the whole request
 * with it.
 */
/**
 * ⚠️ v5.2.4 — ONE SERVER, THREE WIRE SHAPES. THIS WAS THE BUG.
 *
 * Until this build every provider received Anthropic's block —
 * `{type:'url', url, name, authorization_token}` — because that is the shape
 * the connector was written against in v5.1.0. OpenAI's Responses API and xAI's
 * OpenAI-compatible one want `{type:'mcp', server_label, server_url,
 * authorization, require_approval}`. An unrecognised tool block is not an
 * error, it is IGNORED, which is why Ty could add DeepWiki, enable it, watch
 * the panel say it was connected, and be told by both GPT and Grok that no MCP
 * tools were attached this session. Nothing was broken loudly enough to notice.
 *
 * This file sits next to `toolCapabilities.ts`, whose entire doctrine is stable
 * internal ids with per-provider WIRE NAMES, and had never applied that doctrine
 * to itself. It does now.
 *
 * `require_approval: 'never'` is deliberate and is not a hole in rule 8: the
 * approval that matters already happened when the user added the server and
 * switched it on. A per-call prompt from the PROVIDER's side would be a second
 * consent surface this app cannot render, style, or log — the model would stall
 * on a question that never reaches the screen.
 */
export function mcpForRequest(provider: ProviderKey, servers: McpServer[]): Array<Record<string, unknown>> {
  if (!MCP_SUPPORT[provider]) return [];
  const live = servers.filter(s => s.enabled && validateServer(s).every(p => p.level !== 'error'));

  if (provider === 'anthropic') {
    return live.map(s => {
      const block: Record<string, unknown> = { type: 'url', url: s.url.trim(), name: s.id };
      if (s.token) block.authorization_token = s.token;
      // An explicit allow-list is passed through; empty means the server's full
      // offering, which is the provider's own default.
      if (s.allow?.length) block.allowed_tools = s.allow;
      return block;
    });
  }

  // OpenAI and xAI: the Responses-dialect `mcp` tool block.
  return live.map(s => {
    const block: Record<string, unknown> = {
      type: 'mcp',
      // `server_label` must be a plain identifier, not a display name.
      server_label: s.id.replace(/[^a-zA-Z0-9_-]/g, '-'),
      server_url: s.url.trim(),
      require_approval: 'never',
    };
    if (s.token) block.authorization = s.token;
    if (s.allow?.length) block.allowed_tools = s.allow;
    return block;
  });
}

/**
 * v5.2.4 — servers that take a URL and nothing else, so this stops being a
 * research project. Verified 31 Aug 2026. Every one is remote: the provider
 * connects from THEIR network and nothing runs on this machine, which is the
 * whole reason remote MCP was the shape this app implemented (see the header).
 *
 * Presets are a STARTING POINT, never a replacement for adding your own — the
 * add form is untouched and the two sit side by side.
 */
export interface McpPreset {
  label: string;
  url: string;
  blurb: string;
  /** Needs a token pasted into the server's own field before it will work. */
  needsToken?: boolean;
  /** The URL is a template the user must finish. */
  template?: boolean;
}

export const MCP_PRESETS: McpPreset[] = [
  {
    label: 'DeepWiki',
    url: 'https://mcp.deepwiki.com/mcp',
    blurb: 'Ask questions about any public GitHub repository. No key, no signup — the '
      + 'quickest way to prove your MCP setup works end to end.',
  },
  {
    label: 'Context7',
    url: 'https://mcp.context7.com/mcp',
    blurb: 'Current, version-pinned library documentation, so a model writing code against '
      + 'React or Pydantic reads the real API instead of remembering an old one.',
  },
  {
    label: 'GitMCP',
    url: 'https://gitmcp.io/OWNER/REPO',
    blurb: 'One server for one repository — replace OWNER/REPO with the path from its '
      + 'GitHub URL.',
    template: true,
  },
  {
    label: 'Semgrep',
    url: 'https://mcp.semgrep.ai/mcp',
    blurb: 'Static security scanning. Give it code and it reports what a linter would miss.',
  },
  {
    label: 'Hugging Face',
    url: 'https://huggingface.co/mcp',
    blurb: 'Search models, datasets and Spaces. Needs a token from your Hugging Face '
      + 'settings pasted below.',
    needsToken: true,
  },
];

/**
 * Native tools that overlap a connected server's advertised capability.
 *
 * Deliberately a WARNING, not a block. Ty's instinct was to disable the hosted
 * tools when MCP connects; the reason not to is that they are provider-native
 * and cheaper — an MCP search server is for reaching things the provider
 * cannot, not for replacing what it already does well. Paying twice for the
 * same capability is worth flagging and not worth preventing.
 */
export function overlapWarnings(servers: McpServer[], enabledTools: string[]): string[] {
  const active = servers.filter(s => s.enabled);
  if (!active.length) return [];
  const hints: Array<[RegExp, string, string]> = [
    [/search|web|browse/i, 'webSearch', 'web search'],
    [/code|exec|python|sandbox/i, 'codeInterpreter', 'code execution'],
    [/file|doc|rag|vector/i, 'fileSearch', 'file search'],
  ];
  const out: string[] = [];
  for (const [re, toolId, human] of hints) {
    if (!enabledTools.includes(toolId)) continue;
    const hit = active.find(s => re.test(s.label) || re.test(s.url));
    if (hit) {
      out.push(`"${hit.label}" looks like it also does ${human}, which is switched on natively. Both will be offered — the model picks, and you pay for whichever it uses.`);
    }
  }
  return out;
}

export function newServer(): McpServer {
  return {
    id: `mcp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    label: '',
    url: '',
    enabled: false,
    addedAt: Date.now(),
  };
}
