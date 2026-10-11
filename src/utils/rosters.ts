import {normalSurfacePriceGate} from './normalSurfacePricing';
import { modelConnectionIssue } from './connectionAvailability';
// ── rosters.ts (v6.4.2 §29/§30) — AVAILABILITY-DRIVEN MODEL ROSTERS ──────────
//
// ONE ANSWER TO "MAY THIS MODEL BE SELECTED RIGHT NOW".
//
// A picker that offers a model the app cannot call produces a failure the user
// cannot diagnose: the request 401s or 400s minutes later, on a surface that
// gave no hint anything was wrong. Eligibility is therefore resolved from the
// facts that actually decide it, in this order:
//
//   1. Is the provider CONNECTED — key present AND required config complete?
//      (An Alibaba key with no workspace is not a working connection.)
//   2. Is the model OFFERED in the connected deployment? Region governs
//      availability for Alibaba, not only price — Qwen Image 3.0 is not offered
//      in US Virginia at all.
//   3. Does the model have a PROFILE? A model with no capability or pricing
//      facts behind it cannot be reasoned about, so it is not offered.
//   4. Is it LIFECYCLE-eligible? Retired models are withheld; preview models
//      are offered WITH their status, because hiding a preview model is a
//      different lie from mislabelling it.
//
// Ineligible models are returned WITH THEIR REASON rather than filtered away.
// §5.6's rule holds here: a control that cannot work must be visibly disabled
// with its reason attached, not hidden. A silently short list is how a user
// concludes a model does not exist.

import type { CloudProviderId } from '../globalNavigation';
import type { ProviderConnection } from './providerConnections';
import { alibabaDeployment } from './providerConnections';
import {
  modelAvailableInRegion, profileFor, modelClass, type ModelClass, type ModelProfile, type ToolSupport,
} from './modelProfile';
import { seedProviderProfiles } from './providerProfiles';
import { authoritativeLifecycle, newlySelectable } from './modelLifecycle';

export type IneligibleReason =
  | 'connection-unavailable'
  | 'not-connected'
  | 'config-incomplete'
  | 'region-unavailable'
  | 'no-profile'
  | 'retired'
  | 'capability'
  | 'pricing-unqualified';

export interface RosterEntry {
  id: string;
  label: string;
  provider: CloudProviderId;
  eligible: boolean;
  reason?: IneligibleReason;
  /** A sentence the UI can attach to the disabled control. */
  detail?: string;
  /** 'preview' etc — offered, but the status travels with it. */
  lifecycle?: ModelProfile['lifecycle'];
  profile?: ModelProfile;
}

const REASON_TEXT: Record<IneligibleReason, string> = {
  'connection-unavailable': 'Unavailable on this connection.',
  'not-connected': 'No key saved for this provider yet.',
  'config-incomplete': 'This provider needs more connection settings before it can be called.',
  'region-unavailable': 'Not offered in the region this connection uses.',
  'no-profile': 'No capability or pricing facts are recorded for this model.',
  retired: 'This model has been retired by the provider.',
  capability: 'This model cannot do what the task requires.',
  'pricing-unqualified':'Exact pricing is not qualified for this normal surface.',
};

export interface RosterOptions {
  /* v6.4.3 (§22) — which audience this picker serves. A Hub role picker asks for
     'crew' and therefore never offers an image or video generator as a Reviewer.
     Creative pages ask for 'creative'. Omitted means no class filter, which is
     what a diagnostics or Models & Roles "all" view wants. */
  surface?:'interact'|'generate'|'hub'|'projects'|'roundtable';
  modelClass?: ModelClass;
  /** Restrict to models that verifiably support these tools. */
  requiredTools?: Array<keyof ToolSupport>;
  /** Restrict to models backing this creative service. */
  requiredCreative?: NonNullable<ModelProfile['creative']>[number];
  /** Include ineligible entries, carrying their reason. Default true (§5.6). */
  includeIneligible?: boolean;
}

/**
 * Resolve a provider's roster against live connection state.
 *
 * `candidates` is the provider's published model list; this decides which of
 * them may actually be selected, and why not for the rest.
 */
export function resolveRoster(
  provider: CloudProviderId,
  candidates: Array<{ id: string; label?: string }>,
  connection: ProviderConnection | undefined,
  opts: RosterOptions = {},
): RosterEntry[] {
  seedProviderProfiles();
  const includeIneligible = opts.includeIneligible !== false;
  const region = provider === 'alibaba' && connection
    ? alibabaDeployment(connection.configValues)?.region
    : undefined;

  const out: RosterEntry[] = [];
  for (const c of candidates) {
    const profile = profileFor(provider, c.id, region) ?? undefined;
    const entry: RosterEntry = {
      id: c.id,
      label: c.label ?? profile?.label ?? c.id,
      provider,
      eligible: true,
      lifecycle: authoritativeLifecycle(provider, c.id, region),
      profile,
    };

    const fail = (reason: IneligibleReason, detail?: string) => {
      entry.eligible = false;
      entry.reason = reason;
      entry.detail = detail ?? REASON_TEXT[reason];
    };

    if (!connection || !connection.credentialPresent) fail('not-connected');
    else if (!connection.configComplete) {
      const missing = (connection.configFields ?? [])
        .filter(f => f.required && !connection.configValues[f.id]?.trim())
        .map(f => f.label);
      fail('config-incomplete', missing.length
        ? `Needs ${missing.join(' and ')} before this provider can be called.`
        : undefined);
    } else if (modelConnectionIssue(provider, c.id)) fail('connection-unavailable', modelConnectionIssue(provider, c.id));
    else if (!newlySelectable(authoritativeLifecycle(provider, c.id, region))) fail('retired');
    else if (region && modelAvailableInRegion(c.id, region) === false) {
      fail('region-unavailable', `Not offered in ${region}. Connect a workspace in another region to use it.`);
    } else if (!profile && ['deepseek', 'zai', 'alibaba'].includes(provider)) {
      /* The three v6.4.2 providers are declared-profile rosters: an unknown id
         there is not executable. Incumbent providers still obtain live model
         catalogs whose ids may post-date this release; those remain selectable
         for ordinary text use, while every hard capability requirement below
         still fails without evidence. */
      fail('no-profile');
    }
    else if (opts.requiredCreative && !(profile?.creative ?? []).includes(opts.requiredCreative)) {
      fail('capability', `This model does not do ${opts.requiredCreative.replace(/-/g, ' ')}.`);
    } else if (opts.modelClass && profile && modelClass(profile) !== opts.modelClass) {
      fail('capability', opts.modelClass === 'crew'
        ? 'This is a creative service, not a crew model — it cannot take a crew role.'
        : 'This is a crew model, not a creative service.');
    } else if (opts.requiredTools?.length) {
      /* Only a verified `true` qualifies. An `unknown` capability fails — that
         is the D13 rule, and it is why an unresolved Web Search matrix cannot
         cause a model to be offered for a search task. */
      const missing = opts.requiredTools.filter(t => profile?.tools[t] !== true);
      if (missing.length) {
        const unverified = missing.filter(t => !profile || profile.tools[t] === 'unknown');
        fail('capability', unverified.length
          ? `${unverified.join(', ')} is not verified for this model, so it is not offered for a task that requires it.`
          : `This model does not support ${missing.join(', ')}.`);
      }
    }

    if(entry.eligible && (opts.surface==='interact'||opts.surface==='generate')) {
      const kind=opts.surface==='interact'?'text':profile?.output.video===true?'video':'image';
      const price=normalSurfacePriceGate(provider,c.id,kind,region);if(!price.ok)fail('pricing-unqualified',price.detail);
    }
    if (entry.eligible || includeIneligible) out.push(entry);
  }

  // Eligible first, then by lifecycle (GA before preview), then as published.
  return out.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    const rank = (e: RosterEntry) => (e.lifecycle === 'preview' ? 1 : 0);
    return rank(a) - rank(b);
  });
}

/** Just the selectable ids, for a caller that has already shown the reasons. */
export const eligibleIds = (roster: RosterEntry[]): string[] =>
  roster.filter(e => e.eligible).map(e => e.id);

/**
 * The label a picker should render, including status.
 *
 * A preview model keeps its marker in the list rather than only in a tooltip,
 * because "why did this behave oddly" is asked after selection, not before.
 */
export function rosterLabel(e: RosterEntry): string {
  if (e.lifecycle === 'preview') return `${e.label} · preview`;
  if (e.lifecycle === 'deprecated') return `${e.label} · deprecated`;
  return e.label;
}

/** Whether a whole provider can be selected at all, and why not. */
export function providerSelectable(connection: ProviderConnection | undefined): { ok: boolean; detail?: string } {
  if (!connection || !connection.credentialPresent) return { ok: false, detail: REASON_TEXT['not-connected'] };
  if (!connection.configComplete) return { ok: false, detail: REASON_TEXT['config-incomplete'] };
  return { ok: true };
}
