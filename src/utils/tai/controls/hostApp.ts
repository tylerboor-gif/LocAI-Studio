// ── controls/hostApp.ts (v6.8.7.5 Gate 8) — the app hands TAI the Hub ──
//
// One registration, made where the Hub's engine lives (App.tsx): TAI gets the Hub's own commands (taiHub.ts keeps five of
// them), the Hub's own reading of a job (the phase the screen shows and what "Needs you" lists), the crew the "What do
// you want?" box would pick, and the two things a Hub row on Today can do. Nothing here decides anything.
import { hubCommands } from '../../hubCommands';
import { deriveJobPhase, ensureJobsLoaded, getJobs, getPresets, isJobPlanning, isJobRunning, jobsReady, subscribeJobs, type HubEngineDeps, type HubJob } from '../../hub';
import { needsYou } from '../../hubShell';
import { dismissHubNeed, lookAtHubNeeds, watchHubNeeds } from '../../hubNeeds';
import { canArchiveJob } from '../../hubMissionControl';
import { pickCrew, type CrewInputs } from '../../hubBrief';
import { nativeInvoke } from '../nativeClient';
import { hubVoice, requestOpenHubJob, setHubHistory, setHubLinkDesk, setHubRowActions, setHubSense, type HubLinkDesk } from './seam';
import { cardIsStale, hasFinishedResult, reviewCardOf, reviewCards, type ReviewCard } from '../../hubReviewCard';
import { loadArtifactSnapshot } from '../../artifactSnapshots';
import { artifactPreviewAllowed, jobArtifactRecords, outputFilesOf } from '../../hub';
import { ensureProjectsLoaded, isProjectsLoaded } from '../../projectStore';
import { fileBytes, binaryFile } from '../../executionFiles';
import { sha256Hex } from '../../sourceCapture';
import { composeSrcdoc } from '../../interactiveArtifact';
import { writeTaiHubRow } from './probeRow';
import { taiHubSense } from './turn';
import { hubSwitchedOn, setTaiHubHost, stopHubJob, watchHubWork, type SameQuestion } from './taiHub';
import { startHubSpeed } from './speed';
import { pokeTaiHub, startTaiHubBridge } from './bridge';

const phaseOf = (j: HubJob) => deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) });

export function registerTaiHub(engine: HubEngineDeps, crew: () => Pick<CrewInputs, 'catalogs' | 'connections'>, showHub: () => void): () => void {
  const commands = hubCommands(engine);
  const offHost = setTaiHubHost({
    commands,
    jobs: getJobs,
    subscribe: subscribeJobs,
    crew: () => { const picked = pickCrew({ presets: getPresets().roles, ...crew() }); return { roles: picked.roles, ...(picked.problem ? { problem: picked.problem } : {}) }; },
    view: job => ({ phase: phaseOf(job), needs: needsYou([job], phaseOf).map(n => n.kind) }),
  });
  const offSense = setHubSense(taiHubSense);
  const rowJob = (id: string) => getJobs().find(j => j.id === id);
  const offRows = setHubRowActions({
    archives: jobId => { const job = rowJob(jobId); return !!job && canArchiveJob(job); },
    clear: jobId => {
      const job = rowJob(jobId); if (!job) return { ok: false, text: 'That job is no longer in the Hub.' };
      if (canArchiveJob(job) && commands.archive(jobId).ok) { lookAtHubNeeds(); return { ok: true, text: `“${job.name}” is archived. Everything it made is kept, in the Hub’s archive.` }; }
      return dismissHubNeed(jobId) ? { ok: true, text: `“${job.name}” is off this list. It still waits in the Hub, and comes back here when something about it changes.` } : { ok: false, text: 'That job does not wait for you any more.' };
    },
    open: jobId => { requestOpenHubJob(jobId); showHub(); },
    stop: jobId => { const job = getJobs().find(j => j.id === jobId); const r = job ? stopHubJob(job) : { ok: false, text: 'That job no longer exists.' }; pokeTaiHub(); return r; },
  });
  // v6.8.8.12 s1 (A1): what her idle clean-up look reads of the Hub's jobs. Handed over here so her mind never imports the engine.
  const offHistory = setHubHistory({
    jobs: async () => { await ensureJobsLoaded(); return getJobs().map(j => ({ id: j.id, name: j.name, goal: j.goal, status: j.status, createdAt: j.createdAt, updatedAt: j.updatedAt, ...(j.finishedAt ? { finishedAt: j.finishedAt } : {}), archived: !!j.archivedAt })); },
    packTouches: async jobId => {
      const v = await (await import('../../hubPacks')).loadPack(jobId);
      if (!v.ok || !v.pack) return null;
      const t = v.choice?.touches?.length ? v.choice.touches : v.pack.kind === 'task' ? v.pack.touches : [];
      return t.length ? t : null;
    },
  });
  const offDesk = setHubLinkDesk(linkDesk(commands));
  const offNeeds = watchHubNeeds();   // v6.8.8.12 s1 (A3): what waits for Ty in the Hub (needsTy.ts)
  // One job, two views: the row on Today, and what TAI does and says between turns. TAI's host lends its voice through
  // the seam; while it has none, the row carries the line.
  const offBridge = startTaiHubBridge({ judge: (asked, earlier, signal) => appleSameQuestion(asked, earlier, signal), writeRow: writeTaiHubRow,
    say: text => hubVoice()?.say(text) ?? Promise.resolve(false), conversation: () => hubVoice()?.conversation() ?? { live: false, replyActive: false, ownerSpeaking: false } });
  // Measurement only: what the routing decision costs a spoken turn, with the switch on and off (the hub-tai probe row).
  const offSpeed = startHubSpeed(hubSwitchedOn, pokeTaiHub);
  // v6.8.8.6 Gate V (V1): a job she started shows as her working while it plans or works.
  const offWork = watchHubWork();
  return () => { offWork(); offSpeed(); offBridge(); offNeeds(); offDesk(); offHistory(); offRows(); offSense(); offHost(); };
}

/** v6.8.8.13 s4 (Gate B2): the Hub on TIA Link. The cards are the ones Mission Control shows (hubReviewCard.ts), an answer is held to the
 *  revision and content he saw, by the Hub's own commands, and what opens is that revision's pinned bytes, never a later file of the same name.
 *  From a phone, a code change is accepted at the Mac (it can go on to a pull request), and so is a rejection (it asks who is to blame).
 *  v6.8.8.14 s3 (A2): one of a result's own files can be read there. v6.9 S1 (C1; Ty, 12-26): nothing of the Hub's is revised from a phone, whatever
 *  kind it is, until the Hub's harness is rebuilt after v6.9. */
const LINK_CARDS = 20;
/** What waits for him is told first, then what is open for another reason, then what is over. */
const rank = (c: ReviewCard) => (c.actions.includes('accept') ? 0 : c.actions.length ? 1 : c.settled ? 3 : 2);
/** v6.8.8.14 Z.1. Causes of an empty Results on Ty's iPhone with finished jobs in his Hub: the saved jobs are read when something first opens the Hub (hub.ts `jobsReady`), so after
 *  LocAI was reloaded there were none to tell and that was told as "none"; and a job he had archived was left out. The newest twenty results, a job that waits before any that is over. */
function linkCards(): ReviewCard[] | null {
  if (!jobsReady() || !isProjectsLoaded()) return null;
  const waits = (j: HubJob) => !j.archivedAt && (!!j.finalReview?.artifactIds.length || j.tasks.some(t => t.status === 'review')), at = (j: HubJob) => j.finishedAt ?? j.updatedAt;
  const jobs = getJobs().filter(hasFinishedResult).sort((a, b) => Number(waits(b)) - Number(waits(a)) || at(b) - at(a)), cards: ReviewCard[] = [];
  for (const j of jobs) { if (cards.length >= LINK_CARDS) break; cards.push(...reviewCards(j)); }
  return cards.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).slice(0, LINK_CARDS).map(x => x.c);
}
const readHub = async () => { await Promise.all([ensureJobsLoaded(), ensureProjectsLoaded()]); };
/** The largest file a phone is given of a result (it crosses LocAI's own line to the launcher in one piece). */
export const LINK_FILE_BYTES = 8 * 1024 * 1024;
export function linkDesk(commands: Pick<ReturnType<typeof hubCommands>, 'accept' | 'sendBack'>): HubLinkDesk {
  const jobOf = (id: string) => getJobs().find(j => j.id === id);
  return {
    cards: linkCards, load: readHub,
    subscribe: subscribeJobs,
    async verdict(a) {
      await readHub();
      const job = jobOf(a.jobId), card = job ? reviewCardOf(job, a.artifactId) : null;
      if (!job || !card) return { ok: false, code: 'not-found', reason: 'That result is no longer in the Hub.' };
      const stale = cardIsStale(job, a.artifactId, a); if (stale) return { ok: false, code: 'stale', reason: stale };
      if (card.settled) return { ok: false, code: 'already-settled', reason: 'That result is settled already. Nothing was changed.' };
      if (a.remote && a.action === 'revise') return { ok: false, code: 'mac-only', reason: 'Revising a Hub job stays on your Mac for now.' };
      if (a.remote && a.action === 'reject') return { ok: false, code: 'mac-only', reason: 'A result is rejected at your Mac, where you say why.' };
      if (a.remote && a.action === 'accept' && card.kind === 'code') return { ok: false, code: 'mac-only', reason: 'A code change is accepted at your Mac.' };
      if (a.remote && a.action === 'accept' && card.body.kind === 'answer' && card.body.cut) return { ok: false, code: 'mac-only', reason: 'This answer is longer than your phone shows, so it is accepted at your Mac.' };
      const expect = { revision: a.revision, contentHash: a.contentHash };
      if (a.action === 'accept') return commands.accept(a.jobId, { artifactId: a.artifactId, expect });
      return a.action === 'revise' ? commands.sendBack(a.jobId, a.note ?? '', { artifactId: a.artifactId, expect }) : { ok: false, code: 'mac-only', reason: 'A result is rejected in the Hub, where you say why.' };
    },
    async open(a) {
      await readHub();
      const job = jobOf(a.jobId), card = job ? reviewCardOf(job, a.artifactId) : null, rec = job ? jobArtifactRecords(job).find(r => r.id === a.artifactId) : undefined;
      if (job && card && a.file) return fileOf(job, card, a);
      if (!job || !card || !rec || card.kind !== 'interactive-web') return { reason: 'That result is not a page that can be opened.', code: 'not-found' };
      const stale = cardIsStale(job, a.artifactId, a); if (stale) return { reason: stale, code: 'stale' };
      const may = artifactPreviewAllowed(job, rec.id, rec.revision); if (!may.allowed) return { reason: may.reason ?? 'It is not ready to open yet.' };
      const files = await loadArtifactSnapshot(rec.id, rec.revision);
      return files?.length ? { html: composeSrcdoc(files, rec.entry), title: rec.title } : { reason: 'The Hub kept no copy of that revision. Open it on your Mac.' };
    },
  };
}
/** One file of a result as the card names it: the pinned bytes of a page's revision, or what the job wrote, held to the hash on the card. */
async function fileOf(job: HubJob, card: ReviewCard, a: { artifactId: string; revision: number; contentHash: string; file?: string }): Promise<{ base64: string; name: string } | { reason: string; code?: 'stale' | 'not-found' }> {
  const stale = cardIsStale(job, a.artifactId, a); if (stale) return { reason: stale, code: 'stale' };
  const names: Array<{ name: string; sha256?: string }> = card.body.kind === 'document' ? card.body.files : card.body.kind === 'interactive-web' ? card.body.files.map(name => ({ name })) : [], told = names.find(f => f.name === a.file);
  if (!told) return { reason: card.kind === 'code' ? 'A code change is read at your Mac.' : 'That result has no such file.', code: 'not-found' };
  const files = card.body.kind === 'document' ? await outputFilesOf(job.id) : await loadArtifactSnapshot(card.artifactId, card.revision), f = files?.find(x => x.name === told.name);
  if (!f) return { reason: 'The Hub kept no copy of that file. Open it on your Mac.', code: 'not-found' };
  const bytes = fileBytes(f); if (bytes.byteLength > LINK_FILE_BYTES) return { reason: 'That file is too large to show here. Open it on your Mac.' };
  if (told.sha256 && await sha256Hex(bytes) !== told.sha256) return { reason: 'That file has changed since this result was made. Look at it again on your Mac.', code: 'stale' };
  return { base64: binaryFile('file', bytes).dataBase64!, name: told.name };
}
/** Is a member's question the same as one Ty already answered for this job? Asked of the model on this Mac, as a typed
 *  choice: the number of the earlier question, or none. Anything unclear is none, and the question is relayed to Ty. */
export const SAME_QUESTION_INSTRUCTIONS = 'You compare one new question with a numbered list of earlier questions. Return the number of the earlier question that asks for exactly the same fact, or none. When unsure, none. Do not answer the question.';
export const appleSameQuestion: SameQuestion = async (asked, earlier, signal) => {
  const choices = ['none', ...earlier.slice(0, 6).map((_, i) => String(i + 1))];
  const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide', {
    prompt: `New question: ${asked.slice(0, 600)}\nEarlier questions:\n${earlier.slice(0, 6).map((q, i) => `${i + 1}. ${q.slice(0, 300)}`).join('\n')}`,
    instructions: SAME_QUESTION_INSTRUCTIONS, temperature: 0,
    schema: { name: 'SameQuestion', fields: [{ name: 'same_as', kind: 'enum', choices, description: 'The number of the earlier question that asks for exactly the same fact, or none.' }] },
  }, { signal, deadlineMs: 8000, trace: false });
  const n = Number(result?.values?.same_as);
  return Number.isInteger(n) && n >= 1 && n <= earlier.length ? n - 1 : null;
};
