// ── utils/capabilityNotes.ts (v5.2.3) ────────────────────────────────────────
//
// WHAT EACH PROVIDER CAN DO, IN ONE PLACE, IN PLAIN LANGUAGE.
//
// v5.2.2 hand-wrote an "Agentic behaviour" block for Claude because Claude was
// the space being worked on. Ty's note: "we added more tools but only added
// tips for things I specified." That is drift by construction — a capability
// whose explanation lives at the call site gets an explanation only when
// someone remembers, and the surface then disagrees with the wire.
//
// Same posture as `toolCapabilities.ts`, one level up: that registry says which
// HOSTED tools a provider has and what they are called on the wire; this one
// says what a provider does that has no switch, what its switches mean, and
// where it differs from its neighbours. A provider that gains a capability
// gains its note here and nowhere else.
//
// THREE KINDS, and the distinction is the useful part:
//   · switches  — change what is sent, so they need a control
//   · passives  — how the turn already runs; there is nothing to turn on, and
//                 saying so stops people hunting for a toggle that should not
//                 exist
//   · caveats   — a real limit of this build or this provider, stated rather
//                 than discovered

import type { ProviderKey } from '../types';

export interface CapabilitySwitchSpec {
  /** Must match a ChatConfig key. */
  id: 'memory' | 'parallelTools';
  glyph: string;
  label: string;
  blurb: string;
  /** How to invoke it, or that it is passive. */
  hint: string;
  /** Undefined-means-on switches render checked when the value is undefined. */
  defaultOn?: boolean;
}

export interface PassiveNote {
  title: string;
  body: string;
}

export interface CapabilityNotes {
  switches: CapabilitySwitchSpec[];
  passives: PassiveNote[];
  caveats: string[];
}

const MEMORY_NATIVE: CapabilitySwitchSpec = {
  id: 'memory', glyph: '❖', label: 'Memory', defaultOn: true,
  blurb: 'Keeps notes between conversations, in this browser only. Read at the start of a '
    + 'task and updated as it works.',
  hint: 'Ask it to “remember” something, or just work — it files what it learns.',
};

const MEMORY_PORTABLE: CapabilitySwitchSpec = {
  ...MEMORY_NATIVE, defaultOn: true,
  blurb: 'The same /memories store Claude uses, offered here as a function this model can '
    + 'call. A note one model writes, another can read.',
};

const PARALLEL: CapabilitySwitchSpec = {
  id: 'parallelTools', glyph: '⇉', label: 'Parallel tool calls',
  blurb: 'Lets one reply request several tools at once instead of one after another. On by '
    + 'default at the API; switching this off forces them into sequence.',
  hint: 'Passive. Turn it off only when the order of two tools matters.',
  defaultOn: true,
};

const CHAINING = (rounds: number, how: string): PassiveNote => ({
  title: 'Chaining',
  body: `A tool result does not end the reply. The model reads it and keeps going — searching, `
    + `then acting on what it found, then answering — up to ${rounds} rounds in one turn. `
    + `${how} Each round appears in the work log below.`,
});

const NOTES: Record<ProviderKey, CapabilityNotes> = {
  /* ── v6.4.2 — the three new providers ───────────────────────────────────────
     Only documented behaviour appears here. Where a control would be a guess it
     is omitted, and where a provider's behaviour is FIXED it is stated as a
     passive note rather than offered as a switch the user cannot actually
     change (C5.6: a control that cannot work is worse than a stated fact). */
  deepseek: {
    switches: [PARALLEL],
    passives: [
      CHAINING(6, 'Tools run here, on this machine, and the turn resumes with the result.'),
      {
        title: 'Stateless by design',
        body: 'DeepSeek\'s Responses API stores nothing between calls, so this app sends the '
          + 'conversation each turn. That is why a Project\'s history and sources are the durable '
          + 'record and the provider holds no copy of them.',
      },
      {
        title: 'Peak and off-peak pricing',
        body: 'The same model costs double between 01:00–04:00 and 06:00–10:00 UTC on weekdays. '
          + 'Weekends are always off-peak. Each receipt records which tier it was charged at.',
      },
    ],
    caveats: [
      'Only function tools and DeepSeek\'s own web search are accepted; any other hosted tool type is ignored without an error.',
      'Images may be sent in your messages but not in system or assistant messages.',
    ],
  },
  zai: {
    switches: [PARALLEL],
    passives: [
      CHAINING(6, 'Tools run here, on this machine, and the turn resumes with the result.'),
      {
        title: 'Thinking is always on',
        body: 'GLM-5.3-Flash reasons on every turn and cannot be told not to, so there is no '
          + 'thinking switch to offer. Reasoning is billed at the output rate.',
      },
    ],
    caveats: ['GLM-Image generates from text only — there is no edit path, and each call returns exactly one image.'],
  },
  alibaba: {
    switches: [PARALLEL],
    passives: [
      CHAINING(6, 'Tools run here, on this machine, and the turn resumes with the result.'),
      {
        title: 'Region decides price and availability',
        body: 'Qwen models are billed at different rates by region, and not every model is offered '
          + 'in every one. The region on your Alibaba connection is what resolves both.',
      },
    ],
    caveats: ['Hosted web search availability varies by region and is not yet confirmed for this build, so it is not offered here.'],
  },
  anthropic: {
    switches: [MEMORY_NATIVE, PARALLEL],
    passives: [
      CHAINING(6, 'Tools run here, on this machine, and the turn resumes with the result.'),
      {
        title: 'Reasoning carried across tools',
        body: 'The thinking Claude did before calling a tool is preserved — signature and all — '
          + 'and handed back with the result, so the second half of a turn continues the first '
          + 'rather than starting over. Nothing to switch on; it costs nothing extra.',
      },
      {
        title: 'Remote MCP',
        body: 'Anthropic connects to an MCP server from THEIR network, so nothing runs on this '
          + 'machine. Add servers in the MCP panel below.',
      },
      {
        title: 'Computer / browser use',
        body: 'Switches are in the Tools list. Claude asks for a screenshot or a click; a card '
          + 'appears here. Nothing runs on your desktop — skip, or paste a picture of the current '
          + 'screen so the turn can continue. Computer use adds ~4,500 extra input tokens; '
          + 'browser use ~6,600. Text editor is still unwired.',
      },
    ],
    caveats: [],
  },

  xai: {
    switches: [MEMORY_PORTABLE, PARALLEL],
    passives: [
      CHAINING(4, 'Hosted tools — web search, X search, code — run on xAI\u2019s machines; this '
        + 'app\u2019s tools run here after you approve them.'),
      {
        title: 'The turn is held server-side',
        body: 'xAI keeps the conversation between rounds, so continuing after a tool result '
          + 'sends an id rather than the whole transcript again. That is why a long tool-using '
          + 'turn does not re-bill everything said so far.',
      },
      {
        title: 'Remote MCP',
        body: 'xAI connects to MCP servers on their side. Tool invocations through MCP are not '
          + 'billed per call, unlike their hosted search and code tools.',
      },
    ],
    caveats: [
      'Hosted tools bill per invocation on top of tokens — about $5 per 1,000 searches or code '
      + 'runs. A turn that searches three times has three of those on it.',
    ],
  },

  openai: {
    switches: [MEMORY_PORTABLE, PARALLEL],
    passives: [
      CHAINING(4, 'The Responses API is itself an agent loop: hosted tools run on OpenAI\u2019s '
        + 'side within one request, and this app\u2019s tools come back here for approval.'),
      {
        title: 'The turn is held server-side',
        body: 'OpenAI keeps the response between rounds, so a continuation references it by id '
          + 'instead of resending the conversation.',
      },
      {
        title: 'Remote MCP',
        body: 'Connects from OpenAI\u2019s network. Nothing runs on this machine.',
      },
      {
        title: 'Computer use',
        body: 'The Tools list has a Computer use switch. GPT asks to look at a screen or click; '
          + 'you approve and can paste a screenshot back. LocAI does not drive your desktop. '
          + 'Uses the Responses `{type:\'computer\'}` tool on GPT-5.6.',
      },
    ],
    caveats: [],
  },

  gemini: {
    switches: [MEMORY_PORTABLE, PARALLEL],
    passives: [
      CHAINING(4, 'Gemini answers with a function call instead of text; this app runs it and '
        + 'sends the result straight back.'),
      {
        title: 'Compositional calls',
        body: 'Gemini can chain calls where one depends on another\u2019s answer — find the '
          + 'location, then look up the weather there — inside a single turn.',
      },
    ],
    caveats: [
      'On Gemini 3 and newer, this app\u2019s tools and Google\u2019s built-in ones share a turn '
      + 'freely. On 2.x they cannot, so offering a tool of this app\u2019s drops Google Search, '
      + 'code execution and URL context for that request \u2014 pick a 3-series model if you '
      + 'want both.',
      'Remote MCP is not available: this app talks to generateContent, which answers a request '
      + 'carrying an MCP server with \u201cUnknown name mcp\u201d. It lives on Google\u2019s newer '
      + 'Interactions API, which is a build of its own.',
    ],
  },

  kimi: {
    switches: [MEMORY_PORTABLE, PARALLEL],
    passives: [
      CHAINING(4, 'Kimi has no server-side conversation state on chat/completions, so each round resends the '
        + 'transcript — which is why the round limit is lower than it looks.'),
      {
        title: 'Responses API (new)',
        body: 'Moonshot now documents /v1/responses as well as chat/completions. When this turn needs '
          + 'both tools and a thinking effort, LocAI tries Responses first so the two can coexist. '
          + 'If that endpoint is missing on this key (404/400), the app falls back to completions '
          + 'and may drop effort for that turn — the work log will say so. Plain chats without '
          + 'tools stay on completions and are unchanged.',
      },
      {
        title: 'How to invoke tools',
        body: 'Switch Memory on in this rail (on by default). Then ask in plain language: '
          + '“write one line to your core memory and one line to shared memory.” '
          + 'Hosted web search stays hidden — Moonshot says it is not for production. '
          + 'Effort on K3 is low / high / max only (this control maps medium→high and extra→max). '
          + 'Temperature is locked at 1 on K3; that is theirs, not a missing slider.',
      },
      {
        title: 'Reasoning carried across turns',
        body: 'Kimi keeps its reasoning between tool calls rather than re-deriving it, which is '
          + 'what makes a multi-step turn stay consistent with itself. On Responses, effort and '
          + 'function tools ride the same request; on completions they cannot, which is why the '
          + 'fallback exists.',
      },
    ],
    caveats: [
      'Standalone Web tools are permission-gated: Kimi asks, LocAI runs the authorized service '
      + 'and returns real results for continuation, preserving reasoning. Search Basic is the default; Pro and URL Fetch require explicit authorization.',
      'Remote MCP is not available on Moonshot\u2019s chat endpoint.',
    ],
  },
};

export function capabilityNotesFor(provider: ProviderKey | undefined): CapabilityNotes {
  return (provider && NOTES[provider]) || { switches: [], passives: [], caveats: [] };
}

/** Does this provider offer the memory store at all? Drives the rail's viewer. */
export function offersMemory(provider: ProviderKey | undefined): boolean {
  return capabilityNotesFor(provider).switches.some(s => s.id === 'memory');
}
