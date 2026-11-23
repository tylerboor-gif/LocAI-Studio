// ── capabilities/bindings.ts (v6.8.6.2 Gate D) — bindings with no other natural home ────────────────────────────────
// `shortcut.run` (an approved owner shortcut, when the dispatcher runs it for a model tool call: the owner-intent path in
// ownerShortcuts.ts injects its own) and `projects.files.list` (names and dates of one Project's files). Each runs only
// through dispatchCapability, which has already checked readiness, switches, policy and the requester.
import { registerCapabilityExecutor } from './dispatch';
import { runShortcut } from '../senses/shortcuts';
import { ensureProjectsLoaded, getProjects } from '../../projectStore';

registerCapabilityExecutor('shortcut.run', async (args, { capability, signal }) => {
  const name = capability.binding.shortcutName!;
  const input = typeof args.input === 'string' && args.input ? args.input.slice(0, 24000) : null;
  const r = await runShortcut(name, input, { auth: { kind: 'owner' }, signal });
  return { value: r, evidence: { outcome: r.outcome, outputKind: r.outputKind, outputBytes: r.outputBytes, text: (r.text ?? '').slice(0, 4000) } };
});

export interface ProjectFileLine { name: string; addedAt: number; bytes: number }
registerCapabilityExecutor('projects.files.list', async (args) => {
  await ensureProjectsLoaded();
  const want = String(args.project ?? '').trim().toLowerCase();
  const project = getProjects().find(p => p.name.trim().toLowerCase() === want) ?? getProjects().find(p => want && p.name.trim().toLowerCase().includes(want));
  if (!project) return { value: { project: null, files: [] as ProjectFileLine[], known: getProjects().map(p => p.name).slice(0, 20) } };
  const files = [...project.files].sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0)).slice(0, 25).map(f => ({ name: f.name, addedAt: f.addedAt ?? 0, bytes: f.bytes ?? 0 }));
  return { value: { project: project.name, files }, evidence: { project: project.name, count: files.length } };
});

/* v6.8.8 Gate A — `prepare.model-packet`: resolve the name against the detected models and start TIA's packet look-up
   (tai/analyst/live.ts). Returns at once with what happens; the look-up reads web pages only through web.search and
   web.fetch, so Ty's web pages switch still decides. Loaded on first use. */
registerCapabilityExecutor('prepare.model-packet', async (args) => {
  const { packetFromAsk } = await import('../analyst/live');
  return packetFromAsk(String(args.model ?? '').slice(0, 120));
});
