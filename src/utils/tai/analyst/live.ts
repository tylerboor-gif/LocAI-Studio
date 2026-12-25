// ── analyst/live.ts (v6.8.8 Gate A, item 2) — the real reads and the local model behind "look into it" ──
//
//   · The local model: Apple's on-device model, as a typed read (senses › appleModel › decide, temperature 0), the same
//     call the routing decision and the pointing question use. Nothing leaves this Mac. Clean-up has no other.
//   · v6.8.8.12 s2B (0.3): a new model's facts are read by her active deep brain first (deepAsk.ts, under his settings, free), and
//     by Apple's on-device model when none is ready. s3 (A1): or by the frontier reader he chose on the New models page, on his key,
//     given whole pages (utils/factReader.ts, wholeRead.ts); only a run he starts there can name one.
//   · Clean-up reads: open GitHub issues (githubClient, read only), the last commits (the launcher's `git log` on its own
//     clone), and Hub job history (ids, names, states, dates; handed over by the app, controls/seam.ts). Read only, all of it.
//   · Packet reads: LocAI Browser's free web search and page reader, through the one dispatcher (web.search, web.fetch;
//     Ty's "web pages" switch decides), the pages ranked into passages W1… with the web lookup's own ranker. Each page
//     read is recorded in TIA Activity the way a web lookup's pages are.
import { nativeInvoke, type WebDoc, type WebSearchOutcome } from '../nativeClient';
import { dispatchCapability, type RequestedBy } from '../capabilities/dispatch';
import { activityAppend, activityEvent } from '../activity/client';
import { newBrowserTaskId } from '../browser/browserTask';
import { browserStepOutcome } from '../browser/browserActivity';
import { ANSWER_PASSAGES, ANSWER_PASSAGES_CHARS, rankWebPassages, webPagesOn, webPageActivity } from '../browser/webLookup';
import { markdownToReaderText } from '../browser/textForm';
import { beginWork, endWork, publishExecution, settleExecution } from '../hands/events';
import { PRICE_SOURCES } from '../../pricingProvenance';
import { heavyIdleAllowed, idleCheck } from '../standing/client';
import { cloudBlockedReason } from '../cloudPrefs';
import type { BeatReason } from '../standing/heartbeat';
import { listGitHubIssues, listRecentCommits } from '../../githubClient';
import { directModelDocUrls, docHosts, learnAndIntegrate, onSites, packetFor, pendingDiscoveries, providerSites, updatePacketFact, type DiscoveredModel } from '../../modelDiscovery';
import { intakeKey } from '../../modelIntake';
import { resolveModelName } from '../../modelNames';
import { cleanupStore, loadAnalyst, setLastCleanupAt, writeFinding } from './store';
import { lookInto } from './lookInto';
import { cleanupInDowntime, type DowntimeOutcome } from './downtime';
import type { CleanupReads, JobRead } from './cleanup';
import type { PacketProgress, PacketWeb, RankedPassage, WebPage, WebSeen, WholeReader } from './packet';
import { createDeepAsk, jsonShape, readJson } from './deepAsk';
import { paidRead } from '../brains/paidBrain';
import { factReaderNow, type FactReaderId } from '../../factReader';
import type { LocalAsk } from './verify';
import { hubHistory } from '../controls/seam';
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
    const why = cloudBlockedReason(); if (why) throw new Error(why);   // v6.8.8.13 s1 (Gate 0.3): GitHub is asked, by her
    const list = await listGitHubIssues('open');
    return list.filter(i => i.state === 'open').map(i => ({ number: i.number, title: i.title, body: i.body ?? '', url: i.url, createdAt: i.createdAt, updatedAt: i.updatedAt, labels: i.labels.map(l => l.name), milestone: i.milestone?.title ?? null, isIndex: i.isIndex }));
  },
  async commits() { return (await listRecentCommits()).commits; },
  /* v6.8.8.12 s1 (A1): the Hub's job history comes through the seam (controls/seam.ts HubHistory), handed over by the app where
     the Hub's engine lives (controls/hostApp.ts). Without the Hub there is none, as when it can't be read (cleanup.ts). */
  jobs: async (): Promise<JobRead[]> => (await hubHistory()?.jobs()) ?? [],
  packTouches: async jobId => (await hubHistory()?.packTouches(jobId)) ?? null,
};

/** The heartbeat's hook (standing/live.ts): a timer beat may run the clean-up look, under downtime.ts's rules. */
export async function cleanupOnBeat(reason: BeatReason): Promise<DowntimeOutcome> {
  if (cloudBlockedReason()) return { ran: false, why: 'zero-egress' };   // v6.8.8.13 s1 (Gate 0.3): the look starts with GitHub's issues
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
/** The provider's own price pages LocAI already holds (pricingProvenance), read first for prices. */
export const providerPricePages = (provider: string): string[] => PRICE_SOURCES.filter(s => s.provider === (provider === 'openai' ? 'gpt' : provider)).map(s => s.sourceUrl);
const hostOfUrl = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u.slice(0, 40); } };
/** v6.8.8.5 session 3 (Gate C1): why a search found nothing, in words, from the dispatcher's status and the engines' codes. */
function searchMiss(s: { status: string; reason?: string; result?: { value: WebSearchOutcome } }): string {
  if (s.status !== 'ran') return `the search did not run (${s.status}${s.reason ? `: ${String(s.reason).slice(0, 80)}` : ''})`;
  const v = s.result?.value;
  if (!v) return 'the search gave no answer';
  if (v.code === 'all-engines-blocked') return 'every search engine showed a bot check';
  const codes = [...new Set((v.attempts ?? []).map(a => `${a.engine} ${a.code}`))].join(', ');
  return `the search found no page${codes ? ` (${codes})` : ''}`;
}
/** v6.8.8.5 session 3 (Gate C1): a page read in its text form (browser-web.mjs, method "text-form") is markdown; it is
 *  turned into the reader's shape (tables one sentence per row) so every check reads it as any page. */
const readerText = (d: WebDoc) => d.method === 'text-form' ? markdownToReaderText(d.text) : d.text;

/** `sites`: the provider's own sites (modelDiscovery.providerSites). v6.8.8.5 session 3 (Gate C1): the provider's own
 *  pages are searched for first (the same words on its sites), then the open web; pages LocAI already knows as the
 *  provider's (`first`) are read before any result. TIA's working state says what she searches for and which pages she is
 *  reading, as it happens (Mini TIA's pill, publishExecution; the card, `seen`). A read that finds nothing for a reason
 *  other than "no results" throws that reason in words. */
export function liveWeb(requestedBy: RequestedBy, sites: readonly string[] = [], /** s2B (0.3): the hosts of the API documentation, asked first */ docSites: readonly string[] = []): PacketWeb {
  const pageOfDoc = (d: WebDoc): WebPage => ({ url: d.url, title: d.title, text: readerText(d), fetchedAt: d.fetchedAt, ...(d.requested && d.requested !== d.url ? { requestedUrl: d.requested } : {}) });
  const note = (taskId: string, docs: readonly WebDoc[], query: string) => docs.forEach((d, i) => { void activityAppend(webPageActivity(taskId, i + 1, d, query), AbortSignal.timeout(3000)).then(e => activityEvent(e.id, 'verification', browserStepOutcome({ frame: null, frameError: 'read in a hidden reader; LocAI kept the text hash' }))).catch(() => null); });
  return {
    pagesOn: () => webPagesOn(),
    /* v6.8.8.12 s3 (A1): the pages at their known addresses. One that is not there is left out; the caller searches instead. */
    async open(urls: readonly string[], signal?: AbortSignal, seen?: (s: WebSeen) => void) {
      const taskId = newBrowserTaskId(), list = [...new Set(urls)].slice(0, 3), what = `Open ${list.map(hostOfUrl).join(', ')}`;
      if (!list.length) return [];
      seen?.({ reading: list.map(url => ({ url })) });
      publishExecution({ taskId, step: 1, caption: `Reading ${[...new Set(list.map(hostOfUrl))].join(', ')}`, origin: '', title: '', state: 'working', environment: 'browser', goal: 'Gather a model’s facts from its own page' });
      try {
        const f = await dispatchCapability<{ docs: Array<WebDoc | { url: string; code: string }> }>({ id: 'web.fetch', args: { urls: list, taskId }, requestedBy, why: `Prepare a model packet: ${what}`, ...(signal ? { signal } : {}) });
        const docs = (f.status === 'ran' ? f.result?.value.docs ?? [] : []).filter((d): d is WebDoc => 'docId' in d && d.chars > 0);
        publishExecution({ taskId, state: docs.length ? 'done' : 'stopped', caption: docs.length ? `Read ${docs.length} page${docs.length === 1 ? '' : 's'}` : 'Its own page did not open.' });
        note(taskId, docs, what);
        return docs.map(pageOfDoc);
      } catch { settleExecution(taskId); return []; }
    },
    async read(query, signal, seen, first = []) {
      const taskId = newBrowserTaskId(), why = `Prepare a model packet: ${query.slice(0, 120)}`;
      const goal = `Gather a model's facts: ${query.slice(0, 120)}`;
      const search = async (q: string) => {
        seen?.({ searching: q });
        publishExecution({ taskId, step: 1, caption: `Searching for ${q.slice(0, 100)}`, origin: '', title: '', state: 'working', environment: 'browser', goal });
        return dispatchCapability<WebSearchOutcome>({ id: 'web.search', args: { query: q.slice(0, 300), taskId }, requestedBy, why, ...(signal ? { signal } : {}) });
      };
      const results: Array<{ url: string }> = first.map(url => ({ url }));
      let miss = '';
      for (const site of [...docSites.slice(0, 2), ...sites.slice(0, 2)]) {
        if (signal?.aborted || results.filter(r => onSites(r.url, sites)).length >= 3) break;
        const s = await search(`${query} site:${site}`);
        if (s.status === 'ran' && s.result?.value.ok) results.push(...(s.result.value.results ?? []));
      }
      if (!signal?.aborted && results.length < 3) {
        const s = await search(query);
        if (s.status === 'ran' && s.result?.value.ok) results.push(...(s.result.value.results ?? []));
        else miss = searchMiss(s as never);
      }
      const unique = [...new Map(results.map(r => [r.url, r])).values()];
      if (signal?.aborted) { settleExecution(taskId); return []; }
      if (!unique.length) { publishExecution({ taskId, state: 'stopped', caption: 'No page found.' }); if (miss) throw new Error(miss); return []; }
      /* v6.8.8 close (F6, F8): the provider's own pages win, so its results are read first (the top three are read). */
      const rank = (r: { url: string }) => (onSites(r.url, docSites) ? 0 : onSites(r.url, sites) ? 1 : 2);
      const ordered = [...unique].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
      seen?.({ reading: ordered.map(r => ({ url: r.url })) });
      publishExecution({ taskId, step: 2, caption: `Reading ${ordered.map(r => hostOfUrl(r.url)).join(', ')}`, state: 'working' });
      const f = await dispatchCapability<{ docs: Array<WebDoc | { url: string; code: string }> }>({ id: 'web.fetch', args: { urls: ordered.map(r => r.url), taskId }, requestedBy, why, ...(signal ? { signal } : {}) });
      const all = f.status === 'ran' ? f.result?.value.docs ?? [] : [];
      const docs = all.filter((d): d is WebDoc => 'docId' in d && d.chars > 0);
      publishExecution({ taskId, state: docs.length ? 'done' : 'stopped', caption: docs.length ? `Read ${docs.length} page${docs.length === 1 ? '' : 's'}` : 'The pages did not load.' });
      if (!docs.length && !signal?.aborted) {
        const codes = all.map(d => 'code' in d && (d as { code?: string }).code ? `${hostOfUrl(d.url)} ${(d as { code: string }).code}` : `${hostOfUrl(d.url)} read empty`).join(', ');
        throw new Error(f.status !== 'ran' ? `the pages were not read (${f.status})` : `none of the ${ordered.length} page${ordered.length === 1 ? '' : 's'} loaded${codes ? ` (${codes})` : ''}`);
      }
      note(taskId, docs, query);
      return docs.map(pageOfDoc);
    },
    async rank(question, pages, limit) {
      /* v6.8.8.5 session 3 (Gate C1). Cause (the recorded gemini-4-neon pages): ranked together, a feature page's many
         passages (eleven code samples on "Structured outputs") filled the pool, and the model page's one capabilities row,
         which says "Structured outputs supported" for this model, never reached it. Every page read now puts its own best
         passage in first (pages in the order of their best passage); the rest follow in the order of all pages ranked
         together, so no page that was read goes unheard and the best rows of the best page still come next. A page where no passage
         matched (the ranker's "opening" fallback) puts nothing in first. */
      const docOf = (p: WebPage, i: number) => ({ docId: `p${i}`, url: p.url, title: p.title, origin: '', text: p.text, chars: p.text.length, fullChars: p.text.length, truncated: false, method: 'analyst', textSha256: '', fetchedAt: p.fetchedAt, loadMs: 0, fetchMs: 0 }) as WebDoc;
      const budgetChars = ANSWER_PASSAGES_CHARS * Math.max(1, Math.ceil(limit / ANSWER_PASSAGES));
      const byUrl = new Map(pages.map(p => [p.url, p]));
      const together = (await rankWebPassages(question, pages.map(docOf), { limit, budgetChars })).passages;
      const bests = pages.length > 1 ? (await Promise.all(pages.map(async (p, i) => { const r = await rankWebPassages(question, [docOf(p, i)], { limit: 1 }); return r.mode === 'opening' ? undefined : r.passages[0]; }))).filter((x): x is NonNullable<typeof x> => !!x) : [];
      const at = (x: { doc: { url: string }; text: string }) => { const k = together.findIndex(t => t.doc.url === x.doc.url && t.text === x.text); return k < 0 ? Infinity : k; };
      bests.sort((x, y) => at(x) - at(y) || (y.score ?? 0) - (x.score ?? 0));
      const seen = new Set<string>(), out: RankedPassage[] = [];
      for (const x of [...bests, ...together]) {
        const key = `${x.doc.url}\n${x.text}`, page = byUrl.get(x.doc.url);
        if (seen.has(key) || !page || out.length >= limit) continue;
        seen.add(key); out.push({ label: `W${out.length + 1}`, text: x.text, page });
      }
      return out;
    },
  };
}

export { packetRunFor, subscribePacketRuns, packetRunsRevision, WEB_OFF_TEXT, type PacketRun } from './runs';

export type PacketTarget = Pick<DiscoveredModel, 'provider' | 'model' | 'firstSeenAt' | 'account' | 'facts'>;
/** v6.8.8.12 s3 (A1): the frontier reader he chose, as the packet asks it: one JSON answer, its cost told as soon as it is known. */
function wholeReaderOf(id: FactReaderId, contextRef: string, onSpend: (usd: number | null, provider: string) => void): WholeReader | null {
  const r = factReaderNow(id);
  if (r.id === 'local') return null;
  if (!r.ready) throw new Error(`${r.label} cannot read now: ${r.reason}`);
  return { label: r.label, ask: async (q, { search }, signal) => {
    const v = readJson(await paidRead(r.model, `${q.instructions} ${jsonShape(q)}`, q.prompt, { signal, search, contextRef, onSpend }), q);
    if (!v) throw new Error('its answer was not in the asked shape');
    return v;
  } };
}
/** Prepare one detected model's packet (the card's button, or TIA's ask). One run per model at a time. */
export async function preparePacketFor(d: PacketTarget, o: { requestedBy?: RequestedBy; ask?: LocalAsk; /** her deep brain; a caller's own `ask` alone asks no other */ deep?: { ask: LocalAsk; reader: () => string }; /** the reader he chose on the New models page; never for a run TIA starts */ reader?: FactReaderId; /** what that reader cost */ onSpend?: (usd: number | null, provider: string) => void; web?: PacketWeb; signal?: AbortSignal } = {}): Promise<PacketRun> {
  const key = intakeKey(d);
  const cur = packetRunFor(key);
  if (cur?.state === 'running') return cur;
  const name = d.facts?.displayName || d.model;
  let cost: { usd?: number | null } = {}, whole: WholeReader | null = null;
  try { whole = o.reader && o.reader !== 'local' ? wholeReaderOf(o.reader, key, (usd, provider) => { cost = { usd }; o.onSpend?.(usd, provider); }) : null; }
  catch (e) { const r: PacketRun = { key, name, state: 'failed', step: 'Didn’t start', done: 0, total: 0, at: Date.now(), text: `${(e as Error).message}` }; setRun(r); return r; }
  const deep = whole ? { reader: () => whole!.label, ask: undefined } : o.deep ?? (o.ask ? undefined : createDeepAsk());
  setRun({ key, name, state: 'running', step: 'Starting', done: 0, total: 0, at: Date.now(), ...(deep ? { reader: deep.reader() } : {}) });
  /* v6.8.8.6 V1 (Ty, 12-05: "Ask TIA to gather the facts" showed nothing of her working): the whole run is working,
     from Starting to its end however it ends. */
  const workId = `packet:${key}`;
  beginWork(workId, `Gathering the facts on ${name}`);
  try {
    await loadAnalyst();
    const packet = learnAndIntegrate({ provider: d.provider, model: d.model, firstSeenAt: d.firstSeenAt, account: d.account });
    const sites = providerSites(d.provider, d.model), docs = docHosts(d.provider);   // the model came from this provider's list: its sites are known
    const result = await lookInto({ subject: 'model-packet', modelKey: key }, {
      model: { key, provider: d.provider, model: d.model, providerSites: sites, docHosts: docs, pricePages: providerPricePages(d.provider), directPages: directModelDocUrls(d.provider, d.model), ...(d.facts?.displayName ? { displayName: d.facts.displayName } : {}) },
      web: o.web ?? liveWeb(o.requestedBy ?? 'owner-intent', sites, docs), ask: o.ask ?? appleAsk, ...(deep?.ask ? { deep: deep.ask } : {}), ...(whole ? { whole } : {}), now: () => Date.now(),
      facts: () => packetFor(d.provider, d.model)?.facts ?? packet.facts,
      writeFact: (field, fact) => updatePacketFact(packet.id, field, fact),
      writeFinding, signal: o.signal,
      onProgress: (p: PacketProgress) => setRun({ key, name, state: 'running', step: p.step, done: p.done, total: p.total, at: Date.now(), ...(deep ? { reader: deep.reader() } : {}), ...(p.searching ? { searching: p.searching } : {}), ...(p.reading ? { reading: p.reading.map(r => r.url) } : {}) }),
    });
    const r: PacketRun = result.webOff ? { key, state: 'web-off', step: 'Web pages are off', done: 0, total: 0, at: Date.now(), text: WEB_OFF_TEXT, result }
      : { key, state: result.stopped ? 'stopped' : 'done', step: result.stopped ? 'Stopped' : 'Done', done: result.fields.filter(f => f.state !== 'already-known').length, total: result.fields.filter(f => f.state !== 'already-known').length, at: Date.now(), result, ...cost, ...(whole ? { reader: whole.label } : {}) };
    setRun(r); return r;
  } catch (e) {
    const r: PacketRun = { key, state: 'failed', step: 'Didn’t finish', done: 0, total: 0, at: Date.now(), ...cost, ...(whole ? { reader: whole.label } : {}), text: `It didn’t finish: ${e instanceof Error ? e.message.slice(0, 160) : 'an error'}.` };
    setRun(r); return r;
  } finally { endWork(workId); }
}

/** Which detected model Ty meant, by name (modelNames.ts), among the ones the Hub detected. */
export const resolveDetectedModel = (name: string, list: readonly PacketTarget[] = pendingDiscoveries()) => resolveModelName(name, list);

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
