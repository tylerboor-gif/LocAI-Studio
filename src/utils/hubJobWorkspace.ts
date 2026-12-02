// ── hubJobWorkspace.ts (v6.8.8.5 Gate A, A1; Astra's H11) — one description of what a job's files are ──────────────────
//
// Cause (Ty's Mac, 12-01, job job_mx58ut6l_or0u): the writer of a contained code job answered "No project files are in
// scope for this job, so I could not read or edit src/utils/hubCost.ts" and asked for access "in the job settings". Its
// system text came from filesIndex, which told every job without Project files exactly that, while its task briefing
// said "CONTAINED CODE JOB … Read with workspace_search … workspace_read". The model obeyed the first. The prompt's files
// line, the briefing and the tool list were made in three places that did not consult each other.
//
// Now this one function says what a seat's files are, how they are read and changed, and which tools do that. The files
// line in the system text, the code-job briefing, the planning note and the tool list (toolsForRole) are all made from it,
// so a tool the text names is on the list and a tool on the list is named. Pure: reads the job, changes nothing.

/** The workspace tools, by name; the schemas live in hubCodeJob.ts (WORKSPACE_READ_TOOLS, WORKSPACE_WRITE_TOOLS, REPORT_TOOL)
 *  and roundtable.ts (BUILDER_TOOLS: list_files, read_file). */
export const COPY_READ_TOOLS = ['workspace_list', 'workspace_search', 'workspace_read', 'workspace_diff'] as const;
export const COPY_WRITE_TOOLS = ['workspace_edit', 'workspace_write', 'workspace_delete', 'workspace_move'] as const;
export const COPY_CHECK_TOOL = 'workspace_run_check';
export const REPORT_TOOL_NAME = 'job_report_write';
export const INPUT_TOOLS = ['list_files', 'read_file'] as const;

export type WorkspaceKind = 'contained-copy' | 'project' | 'repository' | 'none';
export interface JobWorkspace {
  kind: WorkspaceKind;
  /** The files line of the system text: what this job's files are and how this seat reads them. */
  line: string;
  /** The task briefing's code-job block (contained copy only): how the copy is read and changed, and the rules. */
  briefing?: string;
  /** The file and workspace tools this seat is offered, every one of them named in `line` or `briefing`. Hosted and memory
   *  tools are not workspace tools and are not listed here. */
  tools: string[];
  /** Files a seat reads with read_file: Project files in scope and the job's readable input files (an attachment such as
   *  wire-in-<model>.md, after Go). */
  inputs: Array<{ name: string; chars: number }>;
}

export interface WorkspaceJob {
  settings: { output: string };
  codeJob?: { mode: 'fix' | 'audit'; lane?: string; staged?: { label?: string; files?: number } | null; profile?: { required: string[] } | null } | null;
  attachments?: ReadonlyArray<{ name: string; bytes: number; state: string; error?: string }>;
}
/** The seat the description is for. `null`: the Lead's planning turn, which is sent with no tools. */
export type WorkspaceSeat = { canWrite: boolean } | null;

const list = (names: readonly string[]) => names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/**
 * What this job's files are for `seat`. `projectFiles` are the Project files in scope (scopedFiles in hub.ts; empty for a
 * job with no Project). The job's own input files are its attachments whose state is `readable` (released at Go).
 */
export function jobWorkspace(job: WorkspaceJob, seat: WorkspaceSeat, projectFiles: ReadonlyArray<{ name: string; bytes: number }> = []): JobWorkspace {
  /* Project files in scope, then the job's own input files once readable (any job: a job with attached files and no Project
     was told "No project files are in scope … Say so" while its goal named the files). */
  const own = (job.attachments ?? []).filter(a => a.state === 'readable' && !a.error && !projectFiles.some(f => f.name === a.name)).map(a => ({ name: a.name, chars: a.bytes }));
  const inputs = [...projectFiles.map(f => ({ name: f.name, chars: f.bytes })), ...own];
  const inputLine = inputs.length ? `Job input files (read with read_file by exact name; list_files lists them):\n${inputs.map(f => `- ${f.name} (${f.chars.toLocaleString('en-US')} chars)`).join('\n')}` : '';
  const code = job.codeJob;
  if (code) {
    const label = code.staged?.label ? ` (${code.staged.label}${code.staged.files ? `, ${code.staged.files.toLocaleString('en-US')} files` : ''})` : '';
    const what = `This job's files are a FIXED COPY of the repository${label}, staged for this job${code.staged ? '' : ' (still being staged)'}. They are in scope: the copy holds the repository's files at that commit.`;
    if (!seat) {
      return { kind: 'contained-copy', tools: [], inputs,
        line: `${what} The workers read it with ${list([...COPY_READ_TOOLS])}${code.mode === 'fix' ? ` and change it only with ${list([...COPY_WRITE_TOOLS])}` : '; nobody changes it'}. You plan in this turn and have no tools.${inputLine ? `\n${inputLine.replace(' (read with read_file by exact name; list_files lists them)', ' (the workers read them with read_file)')}` : ''}` };
    }
    const writes = seat.canWrite && code.mode === 'fix';
    const tools: string[] = [...COPY_READ_TOOLS];
    if (writes) tools.push(...COPY_WRITE_TOOLS, ...(code.lane === 'ci-verified' ? [] : [COPY_CHECK_TOOL]));
    if (seat.canWrite) tools.push(REPORT_TOOL_NAME);
    if (inputs.length) tools.push(...INPUT_TOOLS);
    const read = `Read the copy with workspace_list and workspace_search (to find files), workspace_read (the truth; read a file before changing it) and workspace_diff (what has changed so far).`;
    const change = writes
      ? ` Change it only with workspace_edit (an exact span; prefer it) or workspace_write (a whole file); workspace_delete and workspace_move remove or rename a file you have read.${tools.includes(COPY_CHECK_TOOL) ? ` workspace_run_check runs one script of the approved profile on the copy.` : ' The checks run on the CI Mac after your turn; you do not run them.'}`
      : code.mode === 'fix' ? ' You are read-only: you do not change the copy.' : ' This is a read-only audit: nobody changes the copy.';
    /* The files line (system text) says how the copy is read and changed; the briefing (task text) does not repeat it. */
    const report = seat.canWrite ? ` Your final message is your report. job_report_write saves a report file in the job's own files (never the repository), only when your task asks for one.` : ' Your final message is your report.';
    const rules = ` No installs, no network, no live repository writes.${code.profile?.required.length ? ` Approved verification profile: ${code.profile.required.join(' → ')}.` : ''}`;
    return { kind: 'contained-copy', tools, inputs,
      line: `${what} ${read}${change}${inputLine ? `\n${inputLine}` : ''}`,
      briefing: `CONTAINED CODE JOB${code.mode === 'audit' ? ' (read-only audit)' : ''}: work only in the fixed copy, with the workspace tools.${report}${rules}` };
  }
  /* Not a code job: the same files line as before v6.8.8.5, and toolsForRole's own list (search_sources, list_files,
     read_file and the Project or job write tools the job's output allows); the tool contract above is for the copy. */
  if (inputs.length) return { kind: 'project', tools: [...INPUT_TOOLS], inputs, line: [
    projectFiles.length ? 'Project files (read with read_file by exact name):\n' + projectFiles.map(f => `- ${f.name} (${f.bytes.toLocaleString()} chars)`).join('\n') : '',
    own.length ? `Job input files (read with read_file by exact name; list_files lists them):\n${own.map(f => `- ${f.name} (${f.chars.toLocaleString('en-US')} chars)`).join('\n')}` : '',
  ].filter(Boolean).join('\n') };
  if (job.settings.output === 'repo') return { kind: 'repository', tools: [], inputs, line: 'No project files are in scope. Use repo_list / repo_search / repo_read for the repository.' };
  return { kind: 'none', tools: [...INPUT_TOOLS], inputs,
    line: 'No project files are in scope for this job. Say so rather than guessing at file contents — the user chooses which files a crew may see, in the job settings.' };
}

/** v6.8.8.5 Gate A (A4; H11): what one writer turn of a code job had and did, recorded on its task after the turn: the tools
 *  it was offered, the publishing grant's branch, the commit its copy was staged from, and how many files differ from it. */
export interface WriterTurnRecord { at: number; tools: string[]; grant: string | null; stagedCommit: string | null; changedFiles: number }
