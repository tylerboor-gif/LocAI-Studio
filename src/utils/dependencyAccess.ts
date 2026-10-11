// ── dependencyAccess.ts (v6.6.6 §6/§7) — BOUNDED ACQUISITION, NOT INTERNET ──
//
// Contained execution is offline by default. Controlled Dependency Access adds
// one narrow exception: a NAMED package, from an APPROVED registry, for a
// STATED reason, approved by the owner, with a receipt.
//
// What it is emphatically not:
//   - arbitrary URLs;
//   - general web access because something was missing;
//   - a per-feature network exception (§7 — Test Bench, Mission Control code
//     jobs, Audio Clip materialization and later Artifact Runtime II all come
//     through here, or they do not get network at all).
//
// THE REQUEST IS NOT THE PERMISSION. `requestDependency` produces a request;
// `approveDependency` is a separate act by the owner; only an approved request
// can be handed to an acquirer. There is no function here that both asks and
// proceeds, because that is how "controlled" quietly becomes "automatic".

export type DependencyEcosystem = 'npm' | 'pip' | 'cargo' | 'system';

/** §6 — the only registries acquisition may reach, per ecosystem. */
export const APPROVED_REGISTRIES: Record<DependencyEcosystem, string[]> = {
  npm: ['registry.npmjs.org'],
  pip: ['pypi.org', 'files.pythonhosted.org'],
  cargo: ['crates.io', 'static.crates.io'],
  system: [],
};

export type AccessMode = 'offline' | 'controlled';

export interface DependencyRequest {
  id: string;
  ecosystem: DependencyEcosystem;
  /** Package NAME. Never a URL — see `validateDependencyRequest`. */
  name: string;
  /** Exact version or a range. Recorded as asked. */
  version: string;
  registry: string;
  /** Why, in a sentence the owner can judge. */
  reason: string;
  /** Which job, lane or feature is asking. */
  requestedBy: string;
  /** One-time approval, or reusable for this ecosystem+name+version. */
  scope: 'one-time' | 'reusable';
  sizeHint?: number;
  requestedAt: number;
}

export interface DependencyApproval {
  id: string;
  requestId: string;
  approvedAt: number;
  approvedBy: 'owner';
  approved: true;
  scope: DependencyRequest['scope'];
}

export interface DependencyReceipt {
  approvalId?: string;
  requestId: string;
  ecosystem: DependencyEcosystem;
  name: string;
  /** What was actually resolved, which may differ from a requested range. */
  resolvedVersion?: string;
  registry: string;
  requestedBy: string;
  at: number;
  ok: boolean;
  bytes?: number;
  sha256?: string;
  error?: string;
}

const id = () => `dep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

/** A package name, not a URL and not a path. Enforced, not trusted. */
const NAME_OK: Record<DependencyEcosystem, RegExp> = {
  npm: /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i,
  pip: /^[A-Za-z0-9][\w.-]*$/,
  cargo: /^[A-Za-z0-9][\w-]*$/,
  system: /^[A-Za-z0-9][\w.+-]*$/,
};

export function validateDependencyRequest(req: Omit<DependencyRequest, 'id' | 'requestedAt'>): string[] {
  const problems: string[] = [];
  if (!req.name?.trim()) problems.push('A package name is required.');
  /* The single most important check here: a request must name a PACKAGE. If a
     URL could pass as a name, "controlled dependency access" would be a
     download function with extra paperwork. */
  else if (/^[a-z]+:\/\//i.test(req.name) || req.name.includes('/') && req.ecosystem !== 'npm') {
    problems.push('Dependencies are requested by package name, never by URL or path.');
  } else if (!NAME_OK[req.ecosystem].test(req.name)) {
    problems.push(`"${req.name}" is not a valid ${req.ecosystem} package name.`);
  }
  if (!req.version?.trim()) problems.push('A version or range is required — "latest" is not a version.');
  else if (/^latest$/i.test(req.version)) problems.push('"latest" is not reproducible; state a version or range.');
  const allowed = APPROVED_REGISTRIES[req.ecosystem] ?? [];
  if (!allowed.length) problems.push(`No approved registry exists for ${req.ecosystem} in this release.`);
  else if (!allowed.includes(req.registry)) {
    problems.push(`${req.registry} is not an approved ${req.ecosystem} registry (${allowed.join(', ')}).`);
  }
  if (!req.reason?.trim() || req.reason.trim().length < 8) problems.push('A specific reason is required.');
  if (!req.requestedBy?.trim()) problems.push('The requesting job or lane must be named.');
  return problems;
}

export function requestDependency(req: Omit<DependencyRequest, 'id' | 'requestedAt'>): { ok: boolean; request?: DependencyRequest; problems?: string[] } {
  const problems = validateDependencyRequest(req);
  if (problems.length) return { ok: false, problems };
  return { ok: true, request: { ...req, id: id(), requestedAt: Date.now() } };
}

/** §6 — exactly what the owner is shown before approving. No schema dumps. */
export function describeDependencyRequest(req: DependencyRequest): string[] {
  return [
    `Dependency: ${req.name}@${req.version} (${req.ecosystem})`,
    `Source: ${req.registry} — an approved registry`,
    `Requested by: ${req.requestedBy}`,
    `Why: ${req.reason}`,
    'Network scope: package retrieval only. No other host is reachable.',
    req.scope === 'reusable'
      ? 'Approval: reusable for this exact package and version.'
      : 'Approval: this one acquisition only.',
  ];
}

export function approveDependency(req: DependencyRequest): DependencyApproval {
  return { id: `approval_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, requestId: req.id, approvedAt: Date.now(), approvedBy: 'owner', approved: true, scope: req.scope };
}

/**
 * The gate every acquirer must pass. Offline refuses everything — including an
 * approved request, because the mode is the outer boundary and an approval
 * inside an offline job is a contradiction the owner should see, not a silent
 * upgrade.
 */
export function mayAcquire(
  mode: AccessMode,
  req: DependencyRequest,
  approval: DependencyApproval | null,
): { ok: boolean; reason?: string } {
  if (mode === 'offline') {
    return { ok: false, reason: 'This job runs offline. Missing prerequisites are reported as blockers rather than downloaded.' };
  }
  if (!approval) return { ok: false, reason: 'This dependency has not been approved.' };
  if (approval.requestId !== req.id) return { ok: false, reason: 'That approval belongs to a different request.' };
  const problems = validateDependencyRequest(req);
  if (problems.length) return { ok: false, reason: problems[0] };
  return { ok: true };
}

export function receiptFor(
  req: DependencyRequest,
  outcome: { ok: boolean; resolvedVersion?: string; bytes?: number; sha256?: string; error?: string },
): DependencyReceipt {
  return {
    requestId: req.id, ecosystem: req.ecosystem, name: req.name,
    resolvedVersion: outcome.resolvedVersion, registry: req.registry,
    requestedBy: req.requestedBy, at: Date.now(),
    ok: outcome.ok, bytes: outcome.bytes, sha256: outcome.sha256, error: outcome.error,
  };
}

/** Browser controller for the one bounded Node acquisition route. */
export async function acquireDependency(jobId: string, request: DependencyRequest, approval: DependencyApproval, workspaceKind: 'code' | 'job' = 'code'): Promise<DependencyReceipt> {
  const response = await fetch('/launcher/dependency/acquire', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId, workspaceKind, request: { ...request, networkPolicy: 'controlled' }, approval }),
  });
  const body = await response.json().catch(() => ({})) as DependencyReceipt & { error?: string };
  if (!response.ok) return receiptFor(request, { ok: false, error: body.error || `Acquisition failed (HTTP ${response.status}).` });
  return body;
}

/**
 * §6 — a blocker an offline job reports instead of reaching for the network.
 * Honest and actionable: it names what is missing and what would authorise it.
 */
export function offlineBlocker(name: string, requestedBy: string): string {
  return `${requestedBy} needs ${name}, which is not available in the contained workspace. `
    + 'This job is offline, so nothing was downloaded. Approve Controlled Dependency Access for this exact package to continue.';
}
