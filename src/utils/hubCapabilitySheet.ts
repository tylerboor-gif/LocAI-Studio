// ── hubCapabilitySheet.ts (v6.8.7.5 Gate 4) — WHAT THE HUB CAN BUILD AND CHECK, SAID ONCE ──
//
// Text generated from the registries and handed to the three turns that need it:
//   leadSheet          — the planning turn (plan shape, checks, criteria, host abilities, seats, limits)
//   checkWriterSheet   — the check-writing turn (the driver's steps, what the assembled page looks like, limits)
//   hostSheet          — the producer of a web page (the one page API and the exact locai.runtime.json)
//
// It replaces hand-written hints that said the same things in several prompts. Four statements are here because each one
// cost real money on 2026-11-18 when a turn got it wrong: acceptanceCriteria is a top-level list; local <link> and
// <script src> tags are inlined in the assembled page; a claim about source text is a file check; and the manifest must
// carry its "capabilities" list.
//
// Also here: the host abilities a plan declares (`hostAbilities`), and the manifest built from them, so the Lead, the
// producer and the checks all read one statement of what the page will ask the host for.

import type { HubJob, HubRole } from './hub';
import { RUNTIME_MANIFEST_FILE, DEFAULT_HOST_POLICY, canonicalManifestText, type RuntimeRequestManifest } from './runtimeAuthority';
import { CAPABILITY_REGISTRY, ENABLED_CAPABILITIES, type DeclarableCapability } from './artifactCapabilities';
import { ACCEPTANCE_LIMITS, ACCEPTANCE_STEP_OPS, ACCEPTANCE_ASSERT_PROPERTIES } from './artifactAcceptance';
import { MAX_PLAN_TASKS } from './hubPlanContract';
import { toolsFor } from './toolCapabilities';
import { registryKeyFor } from './providerNames';
import { selectableModelIds } from './hubSelectable';

// ── What a plan says its result will ask the host for ───────────────────────
export interface HostAbilities {
  /** The page keeps its state between visits (window.locai.state). */
  saveState: boolean;
  /** Exact model ids the page calls through the host. */
  models: string[];
  webSearch: boolean;
  readFiles: boolean;
}

const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,79}$/;

/** Read `hostAbilities` from a plan reply. Undefined when the plan declares none. Unknown fields are ignored. */
export function readHostAbilities(plan: unknown): HostAbilities | undefined {
  const raw = plan && typeof plan === 'object' ? (plan as { hostAbilities?: unknown }).hostAbilities : undefined;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  const models = Array.isArray(o.models) ? [...new Set(o.models.filter((m): m is string => typeof m === 'string' && MODEL_ID.test(m)))].slice(0, 8) : [];
  const abilities: HostAbilities = { saveState: o.saveState === true, models, webSearch: o.webSearch === true, readFiles: o.readFiles === true };
  return usesHost(abilities) ? abilities : undefined;
}

export const usesHost = (a: HostAbilities | undefined): boolean => !!a && (a.saveState || a.models.length > 0 || a.webSearch || a.readFiles);

/** Every capability name the page will use, in registry order. */
export function abilityCapabilities(a: HostAbilities): DeclarableCapability[] {
  const want = new Set<DeclarableCapability>([
    ...(a.saveState ? ENABLED_CAPABILITIES : []),
    ...(a.models.length ? ['model.invoke' as const] : []),
    ...(a.webSearch ? ['tool.invoke' as const] : []),
    ...(a.readFiles ? ['file.read' as const] : []),
  ]);
  return (Object.keys(CAPABILITY_REGISTRY) as DeclarableCapability[]).filter(c => want.has(c));
}

/** The request limits a page built from a plan asks for. The host and the owner can only lower them. */
export const PLAN_MANIFEST_LIMITS = { maxCallsPerSession: 20, maxSpendUsd: 0.5, maxOutputTokens: 300 } as const;

/** The manifest a producer must write for these abilities: the "capabilities" list plus one object per host-mediated ability. */
export function manifestForAbilities(a: HostAbilities): Omit<RuntimeRequestManifest, 'version'> {
  return {
    capabilities: abilityCapabilities(a),
    ...(a.models.length ? { 'model.invoke': { models: [...a.models], ...PLAN_MANIFEST_LIMITS, structuredOutput: true, purpose: 'Calls the model the owner asked for.' } } : {}),
    ...(a.webSearch ? { 'tool.invoke': { tools: [...DEFAULT_HOST_POLICY.tools], maxCallsPerSession: PLAN_MANIFEST_LIMITS.maxCallsPerSession, purpose: 'Searches the web through the host.' } } : {}),
    ...(a.readFiles ? { 'file.read': { sources: ['artifact' as const], purpose: 'Reads its own files through the host.' } } : {}),
  };
}

export const manifestTextForAbilities = (a: HostAbilities): string => canonicalManifestText(manifestForAbilities(a));

// ── The page side ────────────────────────────────────────────────────────────
const EXAMPLE_ABILITIES: HostAbilities = { saveState: true, models: ['<exact model id>'], webSearch: false, readFiles: false };

/**
 * The one page API and the manifest, for whoever writes the page. With `abilities`, the exact file text for this plan is
 * included; without, the shape is shown with a placeholder model id.
 */
export function hostSheet(abilities?: HostAbilities, exactManifest?: string): string {
  const exact = exactManifest ?? (abilities && usesHost(abilities) ? manifestTextForAbilities(abilities) : undefined);
  return [
    'HOST ABILITIES. A page never calls a provider, fetch() or a key. It asks the LocAI host, which asks the owner and enforces spend.',
    'The one page API (nothing else exists; write no postMessage code):',
    '  await window.locai.ready',
    '  window.locai.state.read()  → the saved value, or null on a first visit',
    '  window.locai.state.write(value)',
    '  window.locai.invokeModel({ model, prompt, schema: { type: "object", required: [...], properties: {...} }, maxOutputTokens })  → { json, text }',
    `  window.locai.invokeTool({ tool: ${JSON.stringify(DEFAULT_HOST_POLICY.tools[0])}, input: { query } })   (the only tool${DEFAULT_HOST_POLICY.tools.length === 1 ? '' : 's'}: ${DEFAULT_HOST_POLICY.tools.join(', ')})`,
    '  window.locai.readFile({ path, source: "artifact" })',
    `${RUNTIME_MANIFEST_FILE} sits beside index.html and lists EVERYTHING the page calls. A call it does not list is refused by the host, and the page fails its checks.`,
    `"capabilities" is required: every ability the page uses, from ${(Object.keys(CAPABILITY_REGISTRY) as string[]).join(', ')}. model.invoke, tool.invoke and file.read each ALSO need their own object. A "requests" array is rejected.`,
    exact ? `Write ${RUNTIME_MANIFEST_FILE} with EXACTLY this text:\n${exact}` : `Shape (a page that saves state and calls one model):\n${manifestTextForAbilities(EXAMPLE_ABILITIES)}`,
    `Host limits no page can raise: ${DEFAULT_HOST_POLICY.maxCallsPerSession} calls and $${DEFAULT_HOST_POLICY.maxSpendUsd.toFixed(2)} per session, ${DEFAULT_HOST_POLICY.maxOutputTokens} output tokens per call.`,
    'A call can reject with err.code (permission-denied, spend-policy, malformed-result, timeout, undeclared, …): show that to the user, never retry blindly, never assume success.',
    'Define window.locaiSelfTest = async () => { … } that exercises every listed ability once through window.locai and returns { exercised: [ability names] }. It must not throw on a well-formed but unusable model reply (for example an illegal move). LocAI rehearses it on a stand-in host at $0.',
    'Each saved revision starts with fresh state and no permissions.',
  ].join('\n');
}

// ── The check-writing turn ───────────────────────────────────────────────────
/** What the check-writing turn may write, and what the page it drives really looks like. */
export function checkWriterSheet(): string {
  const L = ACCEPTANCE_LIMITS;
  return [
    `SCRIPT RULES. Each script has 1–${L.maxSteps} steps and at least one assert. Steps (${ACCEPTANCE_STEP_OPS.join(', ')}):`,
    '  {op:"click",selector}   {op:"type",selector,value}   {op:"reload"}   {op:"wait",ms}',
    `  {op:"assert",selector,property:"${ACCEPTANCE_ASSERT_PROPERTIES.join('|')}",expected,attribute?}`,
    'Expected values: count is a whole JSON number, never a quoted string; checked is true or false; text, value and attribute are strings.',
    `Limits: one wait is at most ${L.maxWaitMs} ms, all waits together at most ${L.totalWaitMs} ms, at most ${L.maxReloads} reloads.`,
    `The driver already waits like a person: after a load or reload it starts only when the page has settled, a click waits for its control to exist and be enabled, and an assertion is retried for about ${L.patienceMs / 1000} s before it fails. While the page is waiting on the host (a live model answering), the driver keeps waiting, up to ${L.hostWaitMs / 1000} s. Do not add waits or withinMs for those.`,
    'THE ASSEMBLED PAGE. Local <link> stylesheets and local <script src> files are inlined into the page before it runs: they become style[data-locai-inline] and script[data-locai-inline]. A script may not select a link or script by its href or src; that tag is not there.',
    'A claim about source text (no localStorage, no modules, tag order, a file name) is a file check, not a page-clicking script. A selector such as script[src*=\'localStorage\'] tests nothing. If a criterion can only be settled by reading files, write the closest observable behaviour and nothing about the source.',
    'A script sees what a person sees on the page: text, values, counts, checked state, attributes. It cannot see canvas pixels or motion; never invent a pass for those.',
    'Use stable, meaningful selectors taken from the goal and the controls it asks for; they become part of what the producer must build. No eval, no JavaScript, no reading of the page\'s own "success" flag: assert the state that was asked for.',
  ].join('\n');
}

// ── The planning turn ────────────────────────────────────────────────────────
function seatLine(r: HubRole): string {
  if (r.resource === 'ollama') return `- ${r.id}: retired local seat; assign nothing to it`;
  const tools = toolsFor(registryKeyFor(r.provider), r.model).filter(t => (r.tools as Record<string, boolean | undefined> | undefined)?.[t.id]).map(t => t.id);
  return `- ${r.id}: ${r.canWrite ? 'may write files' : 'read-only (reads, reviews, checks; writes nothing)'}${tools.length ? `; hosted tools on: ${tools.join(', ')}` : ''}`;
}

/** The planning turn's sheet. `mayAsk` is false on routes whose reply shape cannot carry questions. */
export function leadSheet(job: Pick<HubJob, 'roles' | 'settings' | 'codeJob'> & { build?: unknown }, opts: { scripts?: readonly string[] } = {}): string {
  const scripts = opts.scripts?.length ? opts.scripts.join(', ') : 'none';
  /* v6.8.8.4 Gate C (C5): the Lead is told a repository job exists, how it is checked, and what its criteria may use. */
  const repository = job.build ? [
    'THIS IS A REPOSITORY JOB: a change to a code repository (its last commit), made in a contained copy with the file tools.',
    '  It is checked in one of two lanes, chosen by the owner on the consent sheet: "Checked on your CI Mac" (the default; the candidate is pushed to the job\'s branch and the owner\'s sandbox CI runs on that exact commit) or a provider sandbox. Nothing of it runs on the Mac LocAI runs on (the CI Mac is a separate machine).',
    /* v6.8.8.5 Gate A (A1): the writer on the CI Mac lane has no check to run; the Lead was offered script checks anyway. */
    '  The writer runs no checks: do not plan a task that runs tests, a build or a script. The CI run on the pushed commit is the check.',
    '  Its proof is three things: the CI result for the commit, a checker on a different provider reading the diff, and the owner\'s review of the draft pull request.',
    '  Its success criteria use mechanism "reviewer" or "owner" ONLY. "host-script" is for web pages and is never used here; there is no finished page to click.',
  ] : [];
  /* v6.8.8.5 session 2 (Gate B, Q3, answered yes): on a repository job the sheet carries only what applies to it. The web-page
     material (the check shapes for pages and project files, host-script criteria, host abilities, the models a page may call,
     a page's call limits) was long and not applicable (GATE_A, Q3). */
  if (job.build) return [
    'WHAT LOCAI CAN BUILD AND CHECK (the whole list; do not invent anything else).',
    ...repository,
    'PLAN SHAPE. One JSON object. "tasks" and "acceptanceCriteria" are both TOP-LEVEL lists, side by side. acceptanceCriteria never goes inside a task.',
    `TASKS. 1–${MAX_PLAN_TASKS}, normally 1–12, in proportion to what was asked. One role, one turn each. Tasks that can run at the same time must not write the same file.`,
    'TASK CHECKS. Do not add "verify" to a task: the CI run on the pushed commit is the check.',
    'SUCCESS CRITERIA. 3–8 concrete criteria taken from the goal, each {id,statement,evidenceKind,verification,required,mechanism}.',
    '  evidenceKind: structural, behavioral, persistence, runtime, network, content, quality or other.',
    '  mechanism "reviewer": a crew member reads the files or the result. Any claim about source text is a file check.',
    '  mechanism "owner": only the owner can judge it. It MUST carry "ownerDisclosure" saying why a machine cannot.',
    'SEATS (assign tasks by role id):',
    ...job.roles.map(seatLine),
  ].join('\n');
  return [
    'WHAT LOCAI CAN BUILD AND CHECK (the whole list; do not invent anything else).',
    ...repository,
    'PLAN SHAPE. One JSON object. "tasks" and "acceptanceCriteria" are both TOP-LEVEL lists, side by side. acceptanceCriteria never goes inside a task.',
    `TASKS. 1–${MAX_PLAN_TASKS}, normally 1–12, in proportion to what was asked. One role, one turn each. Tasks that can run at the same time must not write the same file.`,
    'TASK CHECKS. Add "verify" to a task only when a machine can check its result. Allowed shapes, nothing else:',
    `  {"script":"<name>"}   an allowlisted package script (${scripts})`,
    '  {"projectFile":"NAME.md","contains":"text"}   a Project file exists and holds that text',
    '  {"artifact":"path/in/workspace.txt"}   a file in the job workspace exists',
    '  {"interactiveWeb":true,"entry":"index.html"}   one web page made of local files; put it on the task that produces the finished page',
    'SUCCESS CRITERIA. 3–8 concrete criteria taken from the goal, each {id,statement,evidenceKind,verification,required,mechanism}.',
    '  evidenceKind: structural, behavioral, persistence, runtime, network, content, quality or other.',
    '  mechanism "host-script": LocAI clicks and types in the finished page and reads what it shows. Only for behaviour a person could see on the page. A separate turn that never sees the files writes the script; do not write scripts yourself.',
    '  mechanism "reviewer": a crew member reads the files or the result. Any claim about source text (no localStorage, no modules, tag order, file names) is a file check: give it "reviewer", never "host-script".',
    '  mechanism "owner": only the owner can judge it. It MUST carry "ownerDisclosure" saying why a machine cannot.',
    '  evidenceKind "runtime" means the criterion holds only if a live model or tool call really happened (for example "the model replies with a move"). LocAI will not pass it on a rehearsal.',
    '  A page that loads is not proof that it works. Do not call a structural check proof of behaviour.',
    'HOST ABILITIES. If the result is a web page that saves its state, calls a model, searches the web or reads its own files, say so with top-level "hostAbilities":{"saveState":true|false,"models":["<exact id from SELECTABLE MODELS>"],"webSearch":true|false,"readFiles":true|false}. LocAI builds the page\'s permission file from it and hands it to the producer; a model the crew does not include is listed for the owner before Go. Omit hostAbilities when the result needs none.',
    /* v6.8.7.5 Gate 6a — the Lead is told the ids it may name (the same test the plan check applies). */
    `SELECTABLE MODELS (exact ids the owner's accounts can call; a page may call only these; match the owner's words to one of them): ${selectableModelIds().join(', ') || 'none right now'}.`,
    'SEATS (assign tasks by role id):',
    ...job.roles.map(seatLine),
    `LIMITS. A page gets at most ${DEFAULT_HOST_POLICY.maxCallsPerSession} host calls and $${DEFAULT_HOST_POLICY.maxSpendUsd.toFixed(2)} per session. A check script has at most ${ACCEPTANCE_LIMITS.maxSteps} steps.`,
  ].join('\n');
}
