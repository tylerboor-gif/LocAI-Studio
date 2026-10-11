// v6.6.6.9 reissue B1 — the Tablature benchmark's semantics (moved out of generic Hub code).
import { registerBenchmarkAdapter, type AdapterHelpers } from '../benchmarkAdapters';
import type { HubJob, HubTask, TaskCheck } from '../hub';

/** Does this task owe tablature.md? (Tablature vocabulary lives HERE, not in the Hub.) */
export function taskOwnsTablatureArtifact(task: Pick<HubTask, 'title' | 'detail'> & Partial<Pick<HubTask, 'requiresAudio' | 'listenOnly'>>, h: Pick<AdapterHelpers, 'isAudioAnalysisTask' | 'taskDisclaimsFileWrites'>): boolean {
  if (task.listenOnly || h.taskDisclaimsFileWrites(task)) return false;
  if (h.isAudioAnalysisTask({ requiresAudio: task.requiresAudio, listenOnly: task.listenOnly, title: task.title, detail: task.detail })) return false;
  return /(?:draft|write|create|produce|author|render|format|materiali[sz]e|apply|patch|revise|update).*(?:tablature|guitar tab)|(?:tablature|guitar tab).*(?:draft|write|create|produce|author|render|format|materiali[sz]e|apply|patch|revise|update)/i.test(`${task.title} ${task.detail}`);
}

/** SPLIT LISTENING FROM WRITING when the listener cannot write (listen task + text writer). */
export function splitListenAndWrite(job: Pick<HubJob, 'roles'>, tasks: HubTask[], h: AdapterHelpers): { tasks: HubTask[]; warnings: string[] } {
  const warnings: string[] = []; const out: HubTask[] = [];
  for (const task of tasks) {
    if (task.requiresAudio !== true || task.listenOnly || !taskOwnsTablatureArtifact(task, h) || h.listenerCanWrite(job, task)) { out.push(task); continue; }
    const listener = job.roles.find(r => r.id === task.roleId);
    const listen: HubTask = {
      ...task, id: `${task.id}_listen`, title: `Listen: ${task.title}`.slice(0, 120),
      detail: 'Listen to the selected clip and RETURN a transcription as your reply — do not write files. Include: tuning if identifiable; phrase/measure boundaries; per note, string and fret candidates; rhythm/timing where identifiable; bends, slides, vibrato, hammer-ons/pull-offs; and mark anything uncertain explicitly. '
        + `The next task writes tablature.md from exactly what you report.\n\nOriginal task: ${task.detail}`,
      requiresAudio: true, listenOnly: true, checks: [], expectedArtifact: undefined, artifactFile: undefined, order: task.order - 0.001,
    };
    const writer: HubTask = {
      ...task, requiresAudio: undefined,
      detail: `Write tablature.md with write_file from the transcription in "Results of tasks this depends on". Use standard six-string tab (e|B|G|D|A|E lines with fret numbers and technique marks). Invent no notes the transcription did not give; carry its uncertainty markers into the file.\n\nOriginal task: ${task.detail}`,
      dependsOn: [...new Set([...task.dependsOn, listen.id])],
    };
    out.push(listen, writer);
    warnings.push(`“${task.title}” was split: ${listener?.name ?? 'the listener'} (${listener?.model ?? '?'}) listens and reports the transcription; a text-capable writer writes tablature.md from it, because ${listener?.model ?? 'the listener'} cannot write workspace files on the Hub route.`);
  }
  return { tasks: out, warnings };
}

registerBenchmarkAdapter({
  id: 'tablature',
  specialistEvidence: true,
  plannerGuidance: ({ listenerWrites }) => listenerWrites
    ? ' For tablature work, the listening/analysis task and the task that drafts tablature.md must set "requiresAudio": true and receive the selected clip.'
    : ' For tablature work, SEPARATE LISTENING FROM WRITING, because no listener on this crew can write files: '
      + '(1) audio tasks ("requiresAudio": true, an audio worker) analyze and transcribe the selected clip and RETURN the transcription as their reply — tuning if identifiable, phrase/measure boundaries, string/fret candidates, rhythm, bends/slides/vibrato, and explicit uncertainty markers — and write no files; '
      + '(2) a text-capable writer with May write on ("requiresAudio": false) depends on that transcription and writes tablature.md with write_file, inventing no notes the transcription did not give; '
      + '(3) optionally an audio proof-listen task depends on the writer, compares tablature.md (supplied in its prompt) with the clip, and replies with bounded corrections; '
      + 'a text-capable writer then applies those corrections to tablature.md. A text-only documentation or review task uses a text-capable worker.',
  normalizePlan: (job, tasks, h) => {
    const split = splitListenAndWrite(job, tasks, h);
    const out = split.tasks.map(task => {
      if (!taskOwnsTablatureArtifact(task, h) || task.listenOnly) return task;
      if (task.requiresAudio === true && !h.listenerCanWrite(job, task)) return task;
      const hasTabCheck = (task.checks ?? []).some(c => (c.kind === 'artifact' || c.kind === 'project-file') && c.path === 'tablature.md');
      const checks: TaskCheck[] = [...(task.checks ?? []), ...(hasTabCheck ? [] : [{ kind: 'artifact' as const, path: 'tablature.md' }])];
      return { ...task, expectedArtifact: { kind: 'file' as const, path: 'tablature.md', shape: 'tablature' as const, required: true, authority: h.outputAuthorityFor(job) }, checks: h.alignChecksToOutputAuthority(job, checks) };
    });
    return { tasks: out, warnings: split.warnings };
  },
  repairDetail: (task, failures) => [
    `Your previous reply to "${task.title}" was not usable evidence.`,
    failures.length ? `Why:\n${failures.map(f => `- ${f.detail}`).join('\n')}` : '',
    'Listen to the selected clip again and reply with the transcription evidence itself: tuning, string/fret candidates, notes/chords, phrase/measure mapping, rhythm/tempo/technique. If part of the clip cannot be determined, say exactly which part and why. Do not reply with a preamble or a plan of what you will do.',
    `Original task: ${task.detail}`,
  ].filter(Boolean).join('\n\n'),
});
