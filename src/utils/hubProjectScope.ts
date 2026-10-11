// ── hubProjectScope.ts (v6.6.4.2) — ONE New Job Project-file authority ───────
// selected Project durable files → New Job inventory → selected source IDs →
// Hub job settings → worker-readable bytes. Composer and newJob both use this.
// Do not invent a second list of files for the UI.

import type { JobSettings } from './hub';

export interface ProjectFileRef {
  id?: string;
  name: string;
  text?: string;
  bytes?: number;
}

export type ProjectScope = Pick<JobSettings, 'filesInScope' | 'namedSources' | 'sourcePolicy'>;

export function projectFileInventory(project: { files: ProjectFileRef[] } | null | undefined): Array<{ id: string; name: string; bytes: number; text: string }> {
  return (project?.files ?? []).map(f => ({
    id: f.id || f.name,
    name: f.name,
    bytes: typeof f.bytes === 'number' ? f.bytes : (f.text?.length ?? 0),
    text: f.text ?? '',
  }));
}

/**
 * The Project's own files, all of them.
 *
 * ⚠️ v6.6.4.2 — an EMPTY Project still returns `all-project-sources`, not
 * `none`. `none` is the owner's explicit answer and is honoured forever;
 * collapsing "this Project happens to have no files yet" into the same value
 * made a draft created against an empty Project permanently deaf to files
 * added afterwards. `all-project-sources` re-resolves, and "all of nothing"
 * is still zero files in scope.
 */
export function defaultProjectScope(project: { files: ProjectFileRef[] } | null | undefined): ProjectScope {
  const names = projectFileInventory(project).map(f => f.name);
  return { filesInScope: names, namedSources: names, sourcePolicy: 'all-project-sources' };
}

/**
 * The DYNAMIC binding: "whatever this Project holds, whenever it is read".
 *
 * ⚠️ v6.6.4.2 — this is deliberately NOT `defaultProjectScope`. That function
 * resolves the Project's files into a list, which is the right thing for the
 * composer to DISPLAY and the wrong thing to PERSIST at a draft's birth: a
 * stored list is a snapshot, and a snapshot taken before the owner has added
 * a file is a frozen subset wearing an `all-project-sources` label. The stored
 * form carries the policy and no names; `effectiveSourceNames` re-resolves it
 * against the live Project every time it is asked.
 */
export function dynamicProjectScope(): ProjectScope {
  return { filesInScope: [], namedSources: [], sourcePolicy: 'all-project-sources' };
}

/** The FROZEN binding: exactly these names, and no others, until the owner says otherwise. */
export function scopeForSelectedFiles(project: { files: ProjectFileRef[] } | null | undefined, selected: string[]): ProjectScope {
  const all = projectFileInventory(project).map(f => f.name);
  const allowed = new Set(all);
  const filesInScope = [...new Set(selected.filter(n => allowed.has(n)))];
  if (!filesInScope.length) return { filesInScope: [], namedSources: [], sourcePolicy: 'none' };
  if (all.length && filesInScope.length === all.length) {
    return { filesInScope, namedSources: filesInScope, sourcePolicy: 'all-project-sources' };
  }
  return { filesInScope, namedSources: filesInScope, sourcePolicy: 'named-sources' };
}

/**
 * Switching Project A → B: keep names that still exist on B; otherwise default
 * to all of B. An explicit `none` is the owner speaking, so it survives the
 * switch instead of being re-read as "nothing selected yet, pick everything".
 */
export function scopeAfterProjectSwitch(
  previous: Partial<ProjectScope>,
  nextProject: { files: ProjectFileRef[] } | null | undefined,
): ProjectScope {
  if (previous.sourcePolicy === 'none') return { filesInScope: [], namedSources: [], sourcePolicy: 'none' };
  const prevSelected = previous.filesInScope?.length ? previous.filesInScope : (previous.namedSources ?? []);
  const kept = scopeForSelectedFiles(nextProject, prevSelected);
  if ((kept.filesInScope?.length ?? 0) > 0) return kept;
  return defaultProjectScope(nextProject);
}

/**
 * Bind composer settings to a Project's durable files.
 *
 * Explicit `none` on a saved draft stays empty — that is the owner's answer,
 * not an absence of one. `selected` and an absent policy mean "never bound to
 * a Project yet" and resolve to the Project's real files, so New Job never
 * shows "0 files in scope" for a Project that has files.
 *
 * ⚠️ v6.6.4.2 — this function cannot tell a fresh draft apart from a draft on
 * which the owner pressed `none`, because both look like `sourcePolicy:
 * 'none'` once `newJob` has applied DEFAULT_SETTINGS. The draft must therefore
 * be CREATED already bound (see `beginDraft` / `newJobForProject`); passing an
 * unbound draft through here is what produced the v6.6.4.1 regression.
 */
export function composerScopeFromState(
  project: { files: ProjectFileRef[] } | null | undefined,
  existing?: Partial<JobSettings>,
  seedNames?: string[],
): ProjectScope {
  if (seedNames?.length) return scopeForSelectedFiles(project, seedNames);
  if (existing?.sourcePolicy === 'none') return { filesInScope: [], namedSources: [], sourcePolicy: 'none' };
  if (existing?.sourcePolicy === 'all-project-sources') return defaultProjectScope(project);
  const named = existing?.filesInScope ?? existing?.namedSources;
  if (named?.length) return scopeForSelectedFiles(project, named);
  return defaultProjectScope(project);
}

// ── v6.6.6.1 §A10 — ONE PROJECT-BINDING TRANSITION ─────────────────────────
//
// ⚠️ THE DEFECT THIS EXISTS TO CLOSE.
// Standalone was "projectId is empty". That is not a state, it is an absence,
// and three places treated the absence three different ways: the Composer set
// local state to '' and left the durable draft on Project #1; the scope helper
// ran `scopeAfterProjectSwitch(..., null)` and could leave
// `sourcePolicy: 'all-project-sources'` with no Project to source from; and the
// existing-job rail had no way to render it at all.
//
// Standalone is now an EXPLICIT, SELECTED state with one transition, used by
// the Composer, the existing-job controls and job creation alike. There is no
// second set of semantics to drift.

export type WorkspaceKind = 'standalone' | 'project';

export interface ProjectBinding {
  projectId: string;
  workspaceKind: WorkspaceKind;
  settings: ProjectScope & { output?: JobSettings['output'] };
}

/**
 * Bind (or unbind) a job to a Project. Pure; returns the patch.
 *
 * Standalone (`project === null`) produces, immediately and durably:
 *   projectId ''  ·  workspaceKind 'standalone'  ·  sourcePolicy 'none'
 *   filesInScope []  ·  namedSources []
 * and, where the current output depends on Project ownership, `output: 'job'`.
 * A Project-specific source policy never survives the transition.
 *
 * Binding to a Project keeps the existing switch semantics (`scopeAfterProjectSwitch`)
 * and, where the output was the standalone job workspace, returns it to the
 * Project's files.
 *
 * Repository / Audio / External sources are NOT touched here: they are
 * independent of Project identity and must not drag a job back into one.
 */
export function bindJobToProject(
  previous: Partial<JobSettings>,
  project: { id: string; files: ProjectFileRef[] } | null,
  /**
   * The kind the job is coming FROM. A standalone job's `sourcePolicy: 'none'`
   * is the standalone transition speaking, not the owner declining that
   * Project's files — so binding it to a Project is a FRESH binding and gets
   * the Project's default scope, exactly as a new draft would. Without this,
   * Standalone → Project would carry an empty scope into a Project full of
   * files: the mirror image of the leak the owner asked to prevent.
   */
  from: WorkspaceKind | undefined = undefined,
): ProjectBinding {
  if (!project) {
    return {
      projectId: '',
      workspaceKind: 'standalone',
      settings: {
        filesInScope: [], namedSources: [], sourcePolicy: 'none',
        ...(previous.output === 'project' || previous.output === undefined ? { output: 'job' } : {}),
      },
    };
  }
  return {
    projectId: project.id,
    workspaceKind: 'project',
    settings: {
      ...(from === 'standalone' ? defaultProjectScope(project) : scopeAfterProjectSwitch(previous, project)),
      ...(previous.output === 'job' ? { output: 'project' } : {}),
    },
  };
}

/** The label both selectors render for the explicit state. */
export const STANDALONE_OPTION_LABEL = 'Standalone — job files only';

/**
 * Truth for a selector: a job is standalone when it SAYS so, or — for jobs
 * saved before this state existed — when it has no Project. The second clause
 * is a read-side migration, not a new source of truth: writing goes through
 * `bindJobToProject`, which always sets `workspaceKind`.
 */
export function isStandaloneJob(job: { projectId: string; workspaceKind?: WorkspaceKind }): boolean {
  return job.workspaceKind === 'standalone' || (!job.projectId && job.workspaceKind !== 'project');
}
