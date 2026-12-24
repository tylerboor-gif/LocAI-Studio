// ── controls/hostApp.ts (v6.8.7.5 Gate 8) — the app hands TAI the Hub ──
//
// One registration, made where the Hub's engine lives (App.tsx): TAI gets the Hub's own commands (taiHub.ts keeps five of
// them), the Hub's own reading of a job (the phase the screen shows and what "Needs you" lists), the crew the "What do
// you want?" box would pick, and the two things a Hub row on Today can do. Nothing here decides anything.
import { hubCommands } from '../../hubCommands';
import { deriveJobPhase, ensureJobsLoaded, getJobs, getPresets, isJobPlanning, isJobRunning, subscribeJobs, type HubEngineDeps, type HubJob } from '../../hub';
import { needsYou } from '../../hubShell';
import { watchHubNeeds } from '../../hubNeeds';
import { pickCrew, type CrewInputs } from '../../hubBrief';
import { nativeInvoke } from '../nativeClient';
import { hubVoice, requestOpenHubJob, setHubHistory, setHubLinkDesk, setHubRowActions, setHubSense, type HubLinkDesk } from './seam';
import { cardIsStale, hasFinishedResult, reviewCardOf, reviewCards } from '../../hubReviewCard';
import { loadArtifactSnapshot } from '../../artifactSnapshots';
import { artifactPreviewAllowed, jobArtifactRecords } from '../../hub';
import { composeSrcdoc } from '../../interactiveArtifact';
import { writeTaiHubRow } from './probeRow';
import { taiHubSense } from './turn';
import { hubSwitchedOn, setTaiHubHost, stopHubJob, watchHubWork, type SameQuestion } from './taiHub';
import { startHubSpeed } from './speed';
import { pokeTaiHub, startTaiHubBridge } from './bridge';

const phaseOf = (j: HubJob) => deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) });

export function registerTaiHub(engine: HubEngineDeps, crew: () => Pick<CrewInputs, 'catalogs' | 'connections'>, showHub: () => void): () => void {
  const offHost = setTaiHubHost({
    commands: hubCommands(engine),
    jobs: getJobs,
    subscribe: subscribeJobs,
    crew: () => { const picked = pickCrew({ presets: getPresets().roles, ...crew() }); return { roles: picked.roles, ...(picked.problem ? { problem: picked.problem } : {}) }; },
    view: job => ({ phase: phaseOf(job), needs: needsYou([job], phaseOf).map(n => n.kind) }),
  });
  const offSense = setHubSense(taiHubSense);
  const offRows = setHubRowActions({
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
  const offDesk = setHubLinkDesk(linkDesk(hubCommands(engine)));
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
 *  From a phone, a code change is accepted at the Mac (it can go on to a pull request), and so is a rejection (it asks who is to blame). */
const LINK_CARDS = 20;
export function linkDesk(commands: Pick<ReturnType<typeof hubCommands>, 'accept' | 'sendBack'>): HubLinkDesk {
  const jobOf = (id: string) => getJobs().find(j => j.id === id);
  return {
    cards: () => getJobs().filter(j => !j.archivedAt && hasFinishedResult(j)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, LINK_CARDS).flatMap(j => reviewCards(j)).slice(0, LINK_CARDS),
    subscribe: subscribeJobs,
    async verdict(a) {
      const job = jobOf(a.jobId), card = job ? reviewCardOf(job, a.artifactId) : null;
      if (!job || !card) return { ok: false, code: 'not-found', reason: 'That result is no longer in the Hub.' };
      const stale = cardIsStale(job, a.artifactId, a); if (stale) return { ok: false, code: 'stale', reason: stale };
      if (a.remote && (card.kind === 'code' || a.action === 'reject')) return { ok: false, code: 'mac-only', reason: card.kind === 'code' ? 'A code change is judged at your Mac.' : 'A result is rejected at your Mac, where you say why.' };
      const expect = { revision: a.revision, contentHash: a.contentHash };
      if (a.action === 'accept') return commands.accept(a.jobId, { artifactId: a.artifactId, expect });
      return a.action === 'revise' ? commands.sendBack(a.jobId, a.note ?? '', { artifactId: a.artifactId, expect }) : { ok: false, code: 'mac-only', reason: 'A result is rejected in the Hub, where you say why.' };
    },
    async open(a) {
      const job = jobOf(a.jobId), card = job ? reviewCardOf(job, a.artifactId) : null, rec = job ? jobArtifactRecords(job).find(r => r.id === a.artifactId) : undefined;
      if (!job || !card || !rec || card.kind !== 'interactive-web') return { reason: 'That result is not a page that can be opened.' };
      const stale = cardIsStale(job, a.artifactId, a); if (stale) return { reason: stale };
      const may = artifactPreviewAllowed(job, rec.id, rec.revision); if (!may.allowed) return { reason: may.reason ?? 'It is not ready to open yet.' };
      const files = await loadArtifactSnapshot(rec.id, rec.revision);
      return files?.length ? { html: composeSrcdoc(files, rec.entry), title: rec.title } : { reason: 'The Hub kept no copy of that revision. Open it on your Mac.' };
    },
  };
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
