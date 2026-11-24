// ── analyst/live.ts (v6.8.8 Gate A, item 2) — the real reads and the local model behind "look into it" ──
//
//   · The local model: Apple's on-device model, as a typed read (senses › appleModel › decide, temperature 0), the same
//     call the routing decision and the pointing question use. Nothing leaves this Mac. No cloud or paid model is wired.
//   · Clean-up reads: open GitHub issues (githubClient, read only), the last commits (the launcher's `git log` on its own
//     clone), and Hub job history (ids, names, states, dates; the Hub's own store). Read only, all of it.
//   · Packet reads: LocAI Browser's free web search and page reader, through the one dispatcher (web.search, web.fetch;
//     Ty's "web pages" switch decides), the pages ranked into passages W1… with the web lookup's own ranker. Each page
//     read is recorded in TIA Activity the way a web lookup's pages are.
import { nativeInvoke, type WebDoc, type WebSearchOutcome } from '../nativeClient';
import { dispatchCapability, type RequestedBy } from '../capabilities/dispatch';
import { activityAppend, activityEvent } from '../activity/client';
import { newBrowserTaskId } from '../browser/browserTask';
import { browserStepOutcome } from '../browser/browserActivity';
import { rankWebPassages, webPagesOn, webPageActivity } from '../browser/webLookup';
import { heavyIdleAllowed, idleCheck } from '../standing/client';
import type { BeatReason } from '../standing/heartbeat';
import { listGitHubIssues, listRecentCommits } from '../../githubClient';
import { learnAndIntegrate, onSites, packetFor, pendingDiscoveries, providerSites, updatePacketFact, type DiscoveredModel } from '../../modelDiscovery';
import { intakeKey } from '../../modelIntake';
import { squash } from './finding';
import { cleanupStore, loadAnalyst, setLastCleanupAt, writeFinding } from './store';
import { lookInto } from './lookInto';
import { cleanupInDowntime, type DowntimeOutcome } from './downtime';
import type { CleanupReads, JobRead } from './cleanup';
import type { PacketProgress, PacketWeb, WebPage } from './packet';
import type { LocalAsk } from './verify';
import { packetRunFor, setPacketRun as setRun, WEB_OFF_TEXT, type PacketRun } from './runs';

export const APPLE_ASK_MS = 30_000;
/** One typed question to Apple's on-device model. */
export const appleAsk: LocalAsk = async (q, signal) => {
  const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide',
    { prompt: q.prompt, instructions: q.instructions, schema: { name: q.schema.name, fields: q.schema.fields.map(f => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) }, temperature: 0 },
    { signal, deadlineMs: APPLE_ASK_MS, trace: false });
  return result?.values ?? {};
};

// ── clean-up ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export const liveCleanupReads: CleanupReads = {
  async issues() {
    const list = await listGitHubIssues('open');
    return list.filter(i => i.state === 'open').map(i => ({ number: i.number, title: i.title, body: i.body ?? '', url: i.url, createdAt: i.createdAt, updatedAt: i.updatedAt, labels: i.labels.map(l => l.name), milestone: i.milestone?.title ?? null, isIndex: i.isIndex }));
  },
  async commits() { return (await listRecentCommits()).commits; },
  async jobs(): Promise<JobRead[]> {
    const hub = await import('../../hub');
    await hub.ensureJobsLoaded();
    return hub.getJobs().map(j => ({ id: j.id, name: j.name, goal: j.goal, status: j.status, createdAt: j.createdAt, updatedAt: j.updatedAt, ...(j.finishedAt ? { finishedAt: j.finishedAt } : {}), archived: !!j.archivedAt }));
  },
  async packTouches(jobId) {
    const { loadPack } = await import('../../hubPacks');
    const v = await loadPack(jobId);
    if (!v.ok || !v.pack) return null;
    const t = v.choice?.touches?.length ? v.choice.touches : v.pack.kind === 'task' ? v.pack.touches : [];
    return t.length ? t : null;
  },
};

/** The heartbeat's hook (standing/live.ts): a timer beat may run the clean-up look, under downtime.ts's rules. */
export async function cleanupOnBeat(reason: BeatReason): Promise<DowntimeOutcome> {
  return cleanupInDowntime(reason, {
    now: () => Date.now(),
    idleAllowed: now => heavyIdleAllowed(now, 'apple'),
    macIdle: async () => (await idleCheck('apple')).ok,
    lastRunAt: async () => (await loadAnalyst()).lastCleanupAt,
    setLastRunAt: at => setLastCleanupAt(at),
    run: async ({ mayContinue }) => { await loadAnalyst(); return lookInto({ subject: 'cleanup' }, { reads: liveCleanupReads, ask: appleAsk, now: () => Date.now(), store: cleanupStore(), mayContinue }); },
  });
}

// ── packets ───────────────────────────────────────────────────────────────────────────────────────────────────────────
/** `sites`: the provider's own sites (modelDiscovery.providerSites). Their search results are read first. */
export function liveWeb(requestedBy: RequestedBy, sites: readonly string[] = []): PacketWeb {
  return {
    pagesOn: () => webPagesOn(),
    async read(query, signal) {
      const taskId = newBrowserTaskId(), why = `Prepare a model packet: ${query.slice(0, 120)}`;
      const s = await dispatchCapability<WebSearchOutcome>({ id: 'web.search', args: { query: query.slice(0, 300), taskId }, requestedBy, why, ...(signal ? { signal } : {}) });
      const results = s.status === 'ran' && s.result?.value.ok ? s.result.value.results ?? [] : [];
      if (!results.length || signal?.aborted) return [];
      /* v6.8.8 close (F6, F8): the provider's own pages win, so its results are read first (the top three are read). */
      const ordered = [...results.filter(r => onSites(r.url, sites)), ...results.filter(r => !onSites(r.url, sites))];
      const f = await dispatchCapability<{ docs: Array<WebDoc | { url: string; code: string }> }>({ id: 'web.fetch', args: { urls: ordered.slice(0, 3).map(r => r.url), taskId }, requestedBy, why, ...(signal ? { signal } : {}) });
      const docs = (f.status === 'ran' ? f.result?.value.docs ?? [] : []).filter((d): d is WebDoc => 'docId' in d && d.chars > 0);
      docs.forEach((d, i) => { void activityAppend(webPageActivity(taskId, i + 1, d, query), AbortSignal.timeout(3000)).then(e => activityEvent(e.id, 'verification', browserStepOutcome({ frame: null, frameError: 'read in a hidden reader; LocAI kept the text hash' }))).catch(() => null); });
      return docs.map(d => ({ url: d.url, title: d.title, text: d.text, fetchedAt: d.fetchedAt }));
    },
    async rank(question, pages, limit) {
      const docs = pages.map((p, i) => ({ docId: `p${i}`, url: p.url, title: p.title, origin: '', text: p.text, chars: p.text.length, fullChars: p.text.length, truncated: false, method: 'analyst', textSha256: '', fetchedAt: p.fetchedAt, loadMs: 0, fetchMs: 0 }) as WebDoc);
      const { passages } = await rankWebPassages(question, docs, { limit });
      const byUrl = new Map(pages.map(p => [p.url, p]));
      return passages.map(p => ({ label: p.label, text: p.text, page: byUrl.get(p.doc.url) as WebPage })).filter(p => p.page);
    },
  };
}

export { packetRunFor, subscribePacketRuns, packetRunsRevision, WEB_OFF_TEXT, type PacketRun } from './runs';

export type PacketTarget = Pick<DiscoveredModel, 'provider' | 'model' | 'firstSeenAt' | 'account' | 'facts'>;
/** Prepare one detected model's packet (the card's button, or TIA's ask). One run per model at a time. */
export async function preparePacketFor(d: PacketTarget, o: { requestedBy?: RequestedBy; ask?: LocalAsk; web?: PacketWeb; signal?: AbortSignal } = {}): Promise<PacketRun> {
  const key = intakeKey(d);
  const cur = packetRunFor(key);
  if (cur?.state === 'running') return cur;
  setRun({ key, state: 'running', step: 'Starting', done: 0, total: 0, at: Date.now() });
  try {
    await loadAnalyst();
    const packet = learnAndIntegrate({ provider: d.provider, model: d.model, firstSeenAt: d.firstSeenAt, account: d.account });
    const sites = providerSites(d.provider, d.model);   // the model came from this provider's list: its sites are known
    const result = await lookInto({ subject: 'model-packet', modelKey: key }, {
      model: { key, provider: d.provider, model: d.model, providerSites: sites, ...(d.facts?.displayName ? { displayName: d.facts.displayName } : {}) },
      web: o.web ?? liveWeb(o.requestedBy ?? 'owner-intent', sites), ask: o.ask ?? appleAsk, now: () => Date.now(),
      facts: () => packetFor(d.provider, d.model)?.facts ?? packet.facts,
      writeFact: (field, fact) => updatePacketFact(packet.id, field, fact),
      writeFinding, signal: o.signal,
      onProgress: (p: PacketProgress) => setRun({ key, state: 'running', step: p.step, done: p.done, total: p.total, at: Date.now() }),
    });
    const r: PacketRun = result.webOff ? { key, state: 'web-off', step: 'Web pages are off', done: 0, total: 0, at: Date.now(), text: WEB_OFF_TEXT, result }
      : { key, state: result.stopped ? 'stopped' : 'done', step: result.stopped ? 'Stopped' : 'Done', done: result.fields.filter(f => f.state !== 'already-known').length, total: result.fields.filter(f => f.state !== 'already-known').length, at: Date.now(), result };
    setRun(r); return r;
  } catch (e) {
    const r: PacketRun = { key, state: 'failed', step: 'Didn’t finish', done: 0, total: 0, at: Date.now(), text: `It didn’t finish: ${e instanceof Error ? e.message.slice(0, 160) : 'an error'}.` };
    setRun(r); return r;
  }
}

/** Which detected model Ty meant, by name: an exact id or display name first, then one containing his words. */
export function resolveDetectedModel(name: string, list: readonly PacketTarget[] = pendingDiscoveries()): { model: PacketTarget } | { choices: string[] } {
  const q = squash(name);
  if (q.length < 2) return { choices: list.map(d => d.facts?.displayName || d.model).slice(0, 8) };
  const exact = list.filter(d => squash(d.model) === q || squash(d.facts?.displayName ?? '') === q);
  if (exact.length === 1) return { model: exact[0] };
  const near = (exact.length ? exact : list.filter(d => squash(d.model).includes(q) || squash(d.facts?.displayName ?? '').includes(q)));
  return near.length === 1 ? { model: near[0] } : { choices: (near.length ? near : list).map(d => d.facts?.displayName || d.model).slice(0, 8) };
}

/** v6.8.8.1 B7: the one model the Hub detected that a message names (its id or its display name, compared without case,
 *  spaces or punctuation, at least 4 characters), or null when none or more than one is named. The names are the Hub's
 *  own detected models, not a list of phrases. */
export function detectedModelIn(text: string, list: readonly PacketTarget[] = pendingDiscoveries()): PacketTarget | null {
  const t = squash(text);
  const hits = list.filter(d => [d.model, d.facts?.displayName ?? ''].some(n => { const s = squash(n); return s.length >= 4 && t.includes(s); }));
  return hits.length === 1 ? hits[0] : null;
}

/** The capability `prepare.model-packet` (a model asked): resolve the name, start the run, say what happens. The run goes
 *  on after the turn; its result is on the model's card in Hub › Squad › New models. */
export async function packetFromAsk(name: string): Promise<{ value: string; evidence: Record<string, unknown> }> {
  const r = resolveDetectedModel(name);
  if ('choices' in r) return { value: r.choices.length ? `No single new model matches “${name.slice(0, 60)}”. Detected and not wired in: ${r.choices.join(', ')}.` : 'There are no new models detected right now.', evidence: { resolved: false, choices: r.choices.length } };
  if (!(await webPagesOn())) return { value: WEB_OFF_TEXT, evidence: { resolved: true, webOff: true } };
  const key = intakeKey(r.model);
  if (packetRunFor(key)?.state === 'running') return { value: `Already looking up the facts for ${r.model.model}.`, evidence: { resolved: true, already: true } };
  void preparePacketFor(r.model, { requestedBy: 'system' });
  return { value: `Started looking up the facts for ${r.model.model}. They show on its card in Hub › Squad › New models: every fact with its source page, or unknown after looking. Prices wait for you to confirm.`, evidence: { resolved: true, started: true } };
}
