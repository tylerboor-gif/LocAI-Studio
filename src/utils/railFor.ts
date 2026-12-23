// ── utils/railFor.ts (v5.2.8.2) ──────────────────────────────────────────────
//
// ONE helper for "what may this model be offered, and what must we snap
// before send". Chat, Code, Projects, Compare and Roundtable all ask this
// instead of each writing a guess.
//
// Ty, 3 Sep 2026: model selection must not leave an illegal pair on the rail.
// Display-only fallback (showing Medium while the store still holds Extra) is
// how GPT-5.5 would have been sent xhigh. Snap the stored config.
//
// Hosted tools are per MODEL, not only per provider. Computer use on Haiku is
// a 400; Extra effort on grok-4.20 is a 400. Generate image as THIS APP'S
// tool stays on Claude and Kimi — they borrow a neighbour's image engine
// (already wired in App.tsx). That is not a hosted tool.
//
// Deliberately does not import ChatConfigPanel — that panel imports this file.

import type { ProviderKey, ToolId } from '../types';
import {
  effortFor, temperatureFor, thinkingFor, type Effort, type Provider,
} from './modelCapabilities';
import { toolsFor, type ToolSpec } from './toolCapabilities';

const HOSTED: ToolId[] = ['attachmentSearch', 'mapsGrounding',
  'webSearch', 'webSearchPro', 'xSearch', 'codeInterpreter', 'imageGeneration',
  'fileSearch', 'urlContext', 'computerUse', 'browserUse',
  // v5.3.2 — GPT-6 Astra. `applyPatch` is listed here even though it executes
  // client-side, because what HOSTED governs is "may this model be offered it",
  // and Astra is the only model that emits apply_patch_call.
  'applyPatch', 'toolSearch', 'hostedShell', 'skills',
];

/** The fields this helper reads and may rewrite. Structural, so the panel
 *  can keep owning the full ChatConfig type. */
export interface RailSnapshot { attachmentSearch?: boolean; mapsGrounding?: boolean;
  model: string;
  reasoningEffort: Effort;
  thinkingMode?: 'adaptive' | 'off';
  temperature: number;
  /** v6.8.8.12 s2A (A2) */ fast?: boolean;
  webSearch?: boolean;
  webSearchPro?: boolean;
  xSearch?: boolean;
  codeInterpreter?: boolean;
  imageGeneration?: boolean;
  fileSearch?: boolean;
  urlContext?: boolean;
  computerUse?: boolean;
  browserUse?: boolean;
  applyPatch?: boolean;      // v5.3.2
  toolSearch?: boolean;      // v5.3.2
  hostedShell?: boolean;     // v5.3.2
  skills?: boolean;          // v5.3.2
}

export function providerToCapability(p: ProviderKey): Provider {
  return p;
}

/** Hosted tools this exact model may be offered. */
export function hostedToolsFor(provider: ProviderKey, model: string): ToolSpec[] {
  return toolsFor(provider, model);
}

/**
 * Patch that makes `config` legal for `model`. Always includes `model`.
 * Callers spread this into onChange when the picker moves.
 */
export function snapRail(
  provider: ProviderKey,
  model: string,
  config: RailSnapshot,
): Partial<RailSnapshot> {
  const cap = providerToCapability(provider);
  const effort = effortFor(cap, model);
  const thinking = thinkingFor(cap, model);
  const thinkingOn = (thinking.supported && config.thinkingMode !== 'off')
    || (!thinking.canDisable && thinking.style === 'adaptive');
  const temp = temperatureFor(cap, model, {
    thinking: thinkingOn,
    reasoning: cap === 'deepseek' && config.reasoningEffort !== 'none',
  });
  const hosted = new Set(hostedToolsFor(provider, model).map(t => t.id));

  const patch: Partial<RailSnapshot> = { model };

  if (effort.levels.length) {
    if (!effort.levels.includes(config.reasoningEffort)) {
      patch.reasoningEffort = effort.fallback;
    }
  } else if (cap !== 'kimi' && config.reasoningEffort && config.reasoningEffort !== 'none') {
    patch.reasoningEffort = 'none';
  }

  if (cap === 'kimi') {
    const k = config.reasoningEffort;
    if (!k || k === 'none' || k === 'medium' || !effort.levels.includes(k)) {
      patch.reasoningEffort = effort.fallback;
    }
  }

  if (!thinking.canDisable && config.thinkingMode === 'off') {
    patch.thinkingMode = 'adaptive';
  }

  // Fast mode costs more, so it never carries over to another model by itself: he turns it on for the one he means.
  if (config.fast && model !== config.model) patch.fast = false;

  if (!temp.supported && typeof temp.fixed === 'number') {
    patch.temperature = temp.fixed;
  }

  for (const id of HOSTED) {
    if (config[id] && !hosted.has(id)) {
      patch[id] = false;
    }
  }

  return patch;
}

/**
 * ⚠️ v5.3.0 — THE SAME RULE AS `snapRail`, FOR FLAT FLAG STORES.
 *
 * `snapRail` exists so there is ONE implementation of "clear the settings this
 * model cannot host". By 5.2.8.2 there were three: this one, a hand-rolled Set
 * filter per seat in RoundtableWorkspace, and two more inline in the Gemini
 * rail. Two of the three were added in a single build. The next capability
 * change would have been fixed in Chat and missed in the other two.
 *
 * Roundtable holds one boolean map per seat and the Gemini rail holds one keyed
 * by its own field names, so neither can pass a RailSnapshot. `keyMap` exists so
 * a store that renamed its keys keeps them: Gemini persists `googleSearch` and
 * `codeExecution` in the user's localStorage and renaming those would silently
 * reset everyone's toggles.
 */
export function snapToolFlags(
  provider: ProviderKey,
  model: string,
  flags: Record<string, boolean | undefined>,
  keyMap?: Partial<Record<ToolId, string>>,
): Record<string, boolean | undefined> {
  const hosted = new Set(hostedToolsFor(provider, model).map(t => t.id));
  let changed = false;
  const next = { ...flags };
  for (const id of HOSTED) {
    const key = keyMap?.[id] ?? id;
    if (next[key] && !hosted.has(id)) {
      next[key] = false;
      changed = true;
    }
  }
  return changed ? next : flags;
}

export function effortLevelsFor(provider: ProviderKey, model: string): Effort[] {
  return effortFor(providerToCapability(provider), model).levels;
}
