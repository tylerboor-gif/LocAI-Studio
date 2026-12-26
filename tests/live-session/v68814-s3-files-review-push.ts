// v6.8.8.14 session 3 (A1, A2, Gate 0.2): a phone finds and opens a Shelf file, answers the Hub's results, and a conversation his phone began ends by itself.
// Real here: tia-link.mjs createTiaLink and remote-tai.mjs createRemoteTai on real 127.0.0.1 sockets (tickets, sealed pages); scripts/tai-store/shelf.mjs on a real temp
// folder; the phone's own pocket/{deviceKey,pairing,link,state}.ts; LocAI's window end link/desktopLink.ts with its mind, relay and remote/phoneSettle.ts; the Hub's own job
// store, job files, artifact snapshots, linkDesk (controls/hostApp.ts), hubCommands, hubReviewCard and hubNeeds; TaiSessionController, typedTurn.ts, speechLost.ts and the
// TaiConversation screen. Stand-ins: the responder (an adapter that answers a made-up line, no model), the Hub's engine (heldEngine: a call is held, never sent), LocAI
// Voice's operations (`invokeVoice` says yes), the launcher's speech status route, the Shelf's drive check (local) and IndexedDB (fake-indexeddb). Made-up files and
// words. Home's clock is held by the test; the settle times are small and real. No network outside 127.0.0.1, no model. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { createServer, request } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { createTiaLink } from '../../scripts/remote/tia-link.mjs';
import { createRemoteTai } from '../../scripts/remote/remote-tai.mjs';
import { RUN_HEADERS } from '../../scripts/remote/link-tickets.mjs';
import { sealPage } from '../../scripts/remote/sealed-lockdown.mjs';
import { LINK } from '../../scripts/remote/tia-link-protocol.mjs';
import { createShelf } from '../../scripts/tai-store/shelf.mjs';
import { ingressDecision } from '../../scripts/launcher-boundary.mjs';
import { guardRequest } from '../../scripts/locai-local-services.mjs';
import { CLOUD_PREFS_KEY, zeroEgressReader } from '../../scripts/zero-egress.mjs';
import { OWNER, openLine, phoneHeaders } from '../support/linkClient.mjs';
import { beginPairing, finishPairing } from '../../src/pocket/pairing';
import type { PocketDevice } from '../../src/pocket/deviceKey';
import { createPocketLink, type PocketLink } from '../../src/pocket/link';
import { startDesktopLink, desktopLink, type DesktopLinkDeps } from '../../src/utils/tai/link/desktopLink';
import { linkDesk } from '../../src/utils/tai/controls/hostApp';
import { setHubLinkDesk } from '../../src/utils/tai/controls/seam';
import { hubCommands } from '../../src/utils/hubCommands';
import { watchHubNeeds } from '../../src/utils/hubNeeds';
import { activeNeeds, resetNeedsForTests } from '../../src/utils/needsTy';
import { ensureJobsLoaded, jobsReady, setJobs, getJobs, newJob, jobReviewRecords, isJobBusy, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { reviewCards, type ReviewCard } from '../../src/utils/hubReviewCard';
import { LEGACY_KEY } from '../../src/utils/hubJobStore';
import { idbPutStrict } from '../../src/utils/idb';
import { putJobFile } from '../../src/utils/jobFiles';
import { pinArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { composeSrcdoc, defaultManifest, encodeManifestNote, interactiveRef, mergeArtifactNote } from '../../src/utils/interactiveArtifact';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { submitTypedTurn } from '../../src/utils/tai/typedTurn';
import type { TaiVoiceAdapter, TaiAdapterConnectContext } from '../../src/utils/tai/voiceAdapter';
import { ON_HIS_PHONE, SPEECH_EVENTS_LOST, transcriptLines, type TaiSessionMode, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { watchSpeechLost } from '../../src/utils/tai/speechLost';
import { SETTLED_BY_PHONE } from '../../src/utils/tai/remote/phoneSettle';
import { requestToolApproval, settleApproval, getPendingApprovals, setApprovalSurface } from '../../src/utils/toolApproval';
import { TaiConversation, type TaiConversationProps } from '../../src/components/tai/TaiConversation';
import { heldEngine, role } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, IS_REACT_ACT_ENVIRONMENT: true });
/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};

const proof = (name: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: ['production-behavior', 'production-callsite'], id: `v68814.s3.${name}`, sourceRef }, check);
const until = async (f: () => unknown, what: string, ms = 6000) => { const end = Date.now() + ms; for (;;) { if (await f()) return; if (Date.now() > end) throw new Error(`never: ${what}`); await new Promise(r => setTimeout(r, 5)); } };
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');

/* ── Home: the real link, Remote access and a real Shelf, with a clock the test holds ── */
const PAGE = 'http://localhost:5173';
const closers: Array<() => Promise<void> | void> = [], dirs: string[] = [];
const temp = (p: string) => { const d = mkdtempSync(join(tmpdir(), p)); dirs.push(d); return d; };
const freePort = () => new Promise<number>(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)); }); });
const activity: any[] = [];
const R: any = { t: Date.UTC(2031, 0, 5, 12), prefs: {} as Record<string, string>, lines: [] as any[], log: [] as string[] };
{
  const dir = temp('pocket-files-'), now = () => R.t, egress = zeroEgressReader(() => R.prefs);
  R.shelf = createShelf({ dir: join(dir, 'shelf'), now, locationPolicy: () => null, volumeCheck: () => ({ verdict: 'local' }) } as never);
  let localPort = 0;
  R.link = createTiaLink({ dir, version: '1.0.0', now, egress, log: (m: string) => { R.log.push(m); if (process.env.S3_LOG) console.log(m); },
    /* the Shelf as the launcher hands it to the link (scripts/dev-local.mjs) */
    shelf: { folders: () => R.shelf.status().folders.filter((f: any) => f.state === 'active').map((f: any) => ({ id: f.id, name: f.label })), scan: (id: string) => R.shelf.scan(id), read: (id: string, rel: string) => R.shelf.read(id, rel) },
    activity: async (e: unknown) => { activity.push(e); }, invokeVoice: (async () => ({})) as never,
    times: { pingEvery: 60_000, egressLook: 50, tabAck: 1500, settle: 5, lastWords: 100, windowBack: 300 } as never,
    guard: (req: any) => { const gate = ingressDecision(req, { port: localPort }); return gate.ok ? guardRequest(req) : gate; },
    setZeroEgress: async () => { R.prefs[CLOUD_PREFS_KEY] = JSON.stringify({ zeroEgress: true }); } } as never);
  R.port = await freePort();
  R.remote = createRemoteTai({ dir, port: R.port, link: R.link, egress, now } as never);
  const sockets = new Set<any>();
  const server = createServer((req, res) => { const json = (c: number, b: unknown) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!R.link.handleLocal(new URL(req.url!, 'http://127.0.0.1'), req, json)) json(404, {}); });
  server.on('upgrade', (req, socket, head) => R.link.handleLocalUpgrade(req, socket, head));
  server.on('connection', s => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); localPort = R.localPort = (server.address() as { port: number }).port;
  R.mac = async (path: string, body?: unknown) => { let out: any; await R.remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code: number, b: unknown) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  R.ticket = () => new Promise<string>((ok, no) => { const r = request({ host: '127.0.0.1', port: R.localPort, path: '/tai/link/ticket', method: 'POST', headers: { Origin: PAGE, 'x-locai-client': 'locai-app' } }, res => { let b = ''; res.on('data', c => { b += c; }); res.on('end', () => ok(JSON.parse(b).ticket)); }); r.on('error', no); r.end(); });
  closers.push(async () => { for (const l of R.lines) l.cut?.(); R.link.shutdown(); await R.remote.shutdown(); for (const s of sockets) s.destroy(); await new Promise<void>(r => server.close(() => r())); });
  assert.equal((await R.mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
}
const door = (path: string, { method = 'GET', body, headers = {} }: { method?: string; body?: Buffer | string; headers?: Record<string, string> } = {}) => new Promise<{ status: number; bytes: Buffer; headers: Record<string, any> }>((ok, no) => {
  const r = request({ host: '127.0.0.1', port: R.port, path, method, headers: phoneHeaders({ ...(body === undefined ? {} : { 'Content-Length': String(Buffer.byteLength(body)) }), ...headers } as never) }, res => {
    const parts: Buffer[] = []; res.on('data', c => parts.push(c)); res.on('end', () => ok({ status: res.statusCode ?? 0, bytes: Buffer.concat(parts), headers: res.headers }));
  });
  r.on('error', no); r.end(body);
});

/* ── the phone ── */
const fetchFor = (): typeof fetch => ((input: any, init: any = {}) => (async () => {
  const body = init.body === undefined ? undefined : typeof init.body === 'string' ? init.body : Buffer.from(await (init.body as Blob).arrayBuffer());
  const r = await door(String(input), { method: init.method ?? 'GET', body, headers: { ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) } });
  return new Response(new Uint8Array(r.bytes), { status: r.status });
})()) as typeof fetch;
function socketFor(got: any[]) {
  return class {
    readyState = 0; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null; private line: any = null; private gone = false;
    constructor(_url: string, protocols: string[]) {
      void openLine({ port: R.port, protocols, headers: phoneHeaders() }).then((line: any) => {
        if (line.status !== 101 || this.gone) { line.cut?.(); this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); return; }
        this.line = line; R.lines.push(line);
        const push = line.got.push.bind(line.got);
        line.got.push = (m: any) => { const n = push(m); got.push(m); this.onmessage?.({ data: JSON.stringify(m) }); return n; };
        void line.closed.then(({ code, reason }: any) => { this.readyState = 3; this.onclose?.({ code, reason }); });
        this.readyState = 1; this.onopen?.({});
      }, () => { this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); });
    }
    send(s: string) { this.line.raw(s); }
    close(code = 1000) { this.gone = true; this.readyState = 3; if (this.line) void this.line.close(code); }
  };
}
async function pairPhone(): Promise<PocketDevice> {
  const f = fetchFor(), code = (await R.mac('pair/start', {})).body.code;
  const pending = await beginPairing(code, 'iPhone', f);
  assert.equal((await R.mac('pair/confirm', { id: pending.id, match: true })).code, 200);
  return finishPairing(pending, { f, every: 5 });
}
const device = await pairPhone();
interface Phone { link: PocketLink; got: any[] }
async function connectPhone(): Promise<Phone> {
  const got: any[] = [], link = createPocketLink({ device, version: '1.0.0', host: 'mac.tailnet-1234.ts.net', secure: false, f: fetchFor(), client: { WebSocketImpl: socketFor(got) as any, times: { backFirst: 20, backMost: 80 } } });
  closers.unshift(() => link.stop());
  link.start();
  await until(() => link.view().line.state === 'ready', `the phone on the line (${link.view().line.why} ${link.view().door})`);
  return { link, got };
}
const phonesGone = () => until(() => !R.link.view().phones.length, 'the phone to be gone');

/* ── LocAI's own window ── */
let endWindow: (() => void) | null = null;
const remoteFetch = (async (input: any, init?: any) => { const path = String(input); if (!path.startsWith('/launcher/tai/remote/')) return new Response('{}', { status: 404 }); const out = await R.mac(path.slice('/launcher/tai/remote/'.length), init?.body ? JSON.parse(init.body) : undefined); return new Response(JSON.stringify(out?.body ?? {}), { status: out?.code ?? 404 }); }) as typeof fetch;
const stillSession = () => ({ sessionId: 'window-session', state: 'idle', mode: 'qwen-apple', activeResponseId: null, turns: [] }) as unknown as TaiSessionV1;
async function openWindow(more: Partial<DesktopLinkDeps> = {}) {
  const deps: DesktopLinkDeps = { session: stillSession, subscribe: () => () => {}, mode: () => 'qwen-apple', stop: async () => {}, submit: async () => ({ accepted: false as const, reason: 'no' }), fetchImpl: remoteFetch, idleRetryMs: 200, ...more };
  const Native = globalThis.WebSocket as any;
  function PageSocket(url: string, protocols: string[]) { return new Native(url, { protocols, headers: { Origin: PAGE } }); }
  endWindow = startDesktopLink(deps, { composer: false, WebSocketImpl: PageSocket as never, times: { backFirst: 20, backMost: 80 }, where: async () => ({ url: `ws://127.0.0.1:${R.localPort}${LINK.path.local}`, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${await R.ticket()}`] }) });
  await until(() => desktopLink().status.state === 'ready' && R.link.view().windows === 1, `the window on the line (${desktopLink().status.why})`);
}
const closeWindow = async () => { endWindow?.(); endWindow = null; await until(() => R.link.view().windows === 0, 'the window to be gone'); };

/* ═══════════════════════════════ A1: files ═══════════════════════════════ */
const root = temp('made-up-shelf-'), folder = join(root, 'Made Up Papers'), inner = join(folder, 'old-drafts');
mkdirSync(inner, { recursive: true });
const NOTES = '# A made-up note\nabout kettles.\n';
const put = (path: string, text: string, atSeconds: number) => { writeFileSync(path, text); utimesSync(path, atSeconds, atSeconds); };
put(join(inner, 'oldest.txt'), 'made-up oldest', 1_000_000);
put(join(folder, 'notes.md'), NOTES, 3_000_000);
put(join(folder, 'middle.txt'), 'made,up', 2_000_000);
const preview = await R.shelf.preview(folder);
assert.equal(preview.code, 200, JSON.stringify(preview.body));
const added = await R.shelf.add({ path: folder, previewDigest: preview.body.digest });
assert.equal(added.code, 200, JSON.stringify(added.body));
const files = await connectPhone();
const NO_PATH = (v: unknown) => { const s = JSON.stringify(v); for (const p of [root, folder, inner, 'old-drafts', tmpdir()]) assert.ok(!s.includes(p), `the answer holds a path (${p}): ${s}`); };

await proof('files.find_gives_names_and_ids_newest_first_and_never_a_path', 'tia-link.mjs find; shelf.mjs scan', async () => {
  const all = await files.link.send('file.find', { query: '' });
  assert.equal(all.ok, true, JSON.stringify(all)); NO_PATH(all);
  const list = all.result!.files as any[];
  assert.deepEqual(list.map(f => f.name), ['notes.md', 'middle.txt', 'oldest.txt'], 'the newest first');
  assert.deepEqual(Object.keys(list[0]).sort(), ['fileId', 'folder', 'kind', 'matchedBy', 'modifiedAt', 'name', 'size']);
  assert.deepEqual([list[0].folder, list[0].size, list[0].modifiedAt, list[0].kind], ['Made Up Papers', Buffer.byteLength(NOTES), 3_000_000_000, 'markdown']);
  assert.deepEqual(list.map(f => f.kind), ['markdown', 'text', 'text']);
  const one = await files.link.send('file.find', { query: 'NOTES' });
  assert.deepEqual((one.result!.files as any[]).map(f => f.name), ['notes.md']); NO_PATH(one);
});

await proof('files.open_is_a_ticket_for_this_phone_for_two_minutes_with_one_activity_row_and_ends_with_the_shelf', 'link-tickets.mjs createTickets; tia-link.mjs openFile, opened; shelf.mjs read, revoke', async () => {
  const id = ((await files.link.send('file.find', { query: 'notes' })).result!.files as any[])[0].fileId as string;
  const rows = activity.length;
  const o = await files.link.send('file.open', { fileId: id });
  assert.equal(o.ok, true, JSON.stringify(o)); NO_PATH(o);
  const url = o.result!.url as string; assert.match(url, /^\/link\/v1\/file\/[A-Za-z0-9_-]{43}$/);
  const got = await door(url);
  assert.equal(got.status, 200); assert.equal(got.bytes.toString(), NOTES); assert.equal(got.headers['content-type'], 'text/plain; charset=utf-8');
  assert.equal((await door(url, { headers: { 'X-Forwarded-For': '100.64.0.99' } })).status, 404, 'another address');
  assert.equal((await door(url)).status, 200); assert.equal((await door(url)).status, 200);
  await until(() => activity.length > rows, 'the Activity row');
  assert.deepEqual(activity.slice(rows), [{ kind: 'file', name: 'notes.md', device: 'iPhone' }], 'one row however often it is read');
  R.t += LINK.ticketMs - 1;
  assert.equal((await door(url)).status, 200, 'inside two minutes');
  R.t += 2;
  const late = await door(url); assert.equal(late.status, 404); assert.ok(!late.bytes.toString().includes('kettles'));
  const again = (await files.link.send('file.open', { fileId: id })).result!.url as string;
  assert.equal((await door(again)).status, 200);
  assert.equal(R.shelf.revoke(added.body.folder.id).code, 200);
  const gone = await door(again);
  assert.ok(gone.status >= 400, `the same ticket after the folder left the Shelf: ${gone.status}`); assert.ok(!gone.bytes.toString().includes('kettles'));
  assert.deepEqual(((await files.link.send('file.find', { query: '' })).result!.files), []);
});
files.link.stop(); await phonesGone();

/* ═══════════════════════════════ A2: review ═══════════════════════════════ */
resetNeedsForTests();   // nothing has read the Hub's saved jobs yet, as after LocAI was reloaded
const held = heldEngine(), commands = hubCommands(held.deps);
const offDesk = setHubLinkDesk(linkDesk(commands)), offNeeds = watchHubNeeds(0);
const J = (id: string) => getJobs().find(j => j.id === id)!;
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, attempts: 1, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small thing.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, consentAt: 1, ...over };
}
const PAGE_FILES = [{ name: 'index.html', text: '<!doctype html><title>Tiny</title><h1>made-up page</h1><script src="app.js"></script>' }, { name: 'app.js', text: 'document.title = "made up";' }];
let webs = 0;
async function web(): Promise<HubJob> {
  const aid = `web-art-${++webs}`, j = job(`Web job ${webs}`, { status: 'done' });
  j.tasks = [task('t1', { producedArtifactIds: [aid], artifactExpectation: 'interactive-web', verification: 'passed' } as never)];
  const manifest = { ...defaultManifest('Tiny page', ['index.html', 'app.js'], 'index.html', 1), contentHash: 'aaaa1111' };
  j.artifacts = [{ id: aid, title: 'Tiny page', ref: interactiveRef('', aid), createdAt: 1, lineage: { jobId: j.id, taskId: 't1', roleId: 'w' }, note: mergeArtifactNote(encodeManifestNote('', manifest), { verification: 'pass' }, 'Tiny page') }] as never;
  j.finalReview = { artifactIds: [aid], at: 1 } as never;
  assert.equal(await pinArtifactSnapshot(aid, 1, PAGE_FILES), true);
  return j;
}
const REPORT = '# made-up report\n', HTML_FILE = '<!doctype html><script>alert(1)</script>';
async function doc(): Promise<HubJob> {
  const j = job('Report job', { status: 'stopped' });
  const own = [['report.md', REPORT], ['page.html', HTML_FILE], ['moved.txt', 'now other bytes']] as const;
  j.tasks = [task('t1', { status: 'review', producedFiles: own.map(o => o[0]), outputCheckpoint: { files: own.map(([name, text]) => ({ name, sha256: name === 'moved.txt' ? sha('the bytes it was made with') : sha(text) })) } as never })];
  for (const [name, text] of own) await putJobFile(j.id, { name, text });
  await putJobFile(j.id, { name: 'not-on-the-card.txt', text: 'made-up other' });
  return j;
}
const answer = () => job('Question job', { status: 'stopped', tasks: [task('t1', { status: 'review', result: 'The answer is 42.' })] });
function code(): HubJob {
  const j = job('Code job', { status: 'stopped' });
  j.tasks = [task('t1')];
  j.codeJob = { mode: 'fix', lane: 'ci-verified', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 1, label: 'self' }, change: { id: 'change-1', kind: 'code-change', jobId: j.id, title: 'A made-up change', revision: 3, verification: 'pass', acceptance: 'pending', files: ['src/a.ts'], diffText: 'made-up diff', diffHash: 'beef', checks: [] } } as never;
  j.build = newBuildRecord(null, 'self') as never;
  j.finalReview = { artifactIds: ['change-1'], at: 1 } as never;
  return j;
}
const only = (j: HubJob): ReviewCard => { const c = reviewCards(j); assert.equal(c.length, 1, `one card for ${j.name}, got ${c.length} (${jobReviewRecords(j).length} records)`); return c[0]!; };
const ref = (c: ReviewCard) => ({ jobId: c.jobId, artifactId: c.artifactId, revision: c.revision, contentHash: c.contentHash });
const snapshot = () => JSON.stringify(getJobs());
const needsOf = (id: string) => activeNeeds().filter(n => n.id.startsWith(`hub:${id}:`)).map(n => n.id);

/* v6.8.8.14 Z.1. On Ty's iPhone Results was empty while his Hub held finished jobs: after LocAI was reloaded nothing had opened the Hub, so none were read, and an archived one was left out. */
const kept = { pending: answer(), accepted: await web(), archived: await doc(), rejected: await web(), stillOpen: await doc() };
{
  const settle = (j: HubJob, more: Partial<HubJob>) => Object.assign(j, { status: 'done', finalReview: undefined, startedAt: 1 }, more);
  const end = (j: HubJob, acceptance: 'accepted' | 'rejected') => { const a = j.artifacts![0]! as { note?: string; title: string }; a.note = mergeArtifactNote(a.note, { acceptance }, a.title); };
  Object.assign(kept.pending, { updatedAt: 10 });
  settle(kept.accepted, { name: 'Accepted job', finishedAt: 5000, objectiveDisposition: 'accepted' }); end(kept.accepted, 'accepted');
  settle(kept.archived, { name: 'Archived job', finishedAt: 4000, archivedAt: 9000, updatedAt: 9000 }); kept.archived.tasks[0] = { ...kept.archived.tasks[0]!, status: 'done', finalOutcome: 'accepted' };
  settle(kept.rejected, { name: 'Rejected job', finishedAt: 3000, objectiveDisposition: 'rejected' }); end(kept.rejected, 'rejected');
  Object.assign(kept.stillOpen, { name: 'Archived while it waited', archivedAt: 8000, updatedAt: 2000, startedAt: 1 });
  const older = Array.from({ length: 24 }, (_, i) => settle(job(`Older job ${i}`, { tasks: [task('t1', { result: `Made-up answer ${i}.` })] }), { finishedAt: 100 + i, updatedAt: 100 + i }));
  await idbPutStrict(LEGACY_KEY, JSON.stringify([...older, ...Object.values(kept)]));
}
await openWindow();
await proof('review.with_no_phone_the_saved_jobs_are_not_read_and_nothing_is_said_of_them', 'desktopLink.ts readDesk, tellCards; hostApp.ts linkCards null', async () => {
  await sleep(700); assert.equal(jobsReady(), false); assert.equal(linkDesk(commands).cards(), null, 'not read is not "none"');
});
const rv = await connectPhone();
await proof('review.a_phone_that_comes_gets_his_finished_and_accepted_jobs_though_nobody_opened_the_hub', 'desktopLink.ts tab.phones readDesk; hostApp.ts linkCards; hubReviewCard.ts settled', async () => {
  await until(() => rv.link.view().reviewsTold, 'the Hub’s results at the phone');
  assert.ok(rv.got.filter(m => m.type === 'review').every(m => m.body.cards.length), 'it was never told that there are none');
  const cards = rv.link.view().reviews as ReviewCard[]; assert.equal(cards.length, 20, 'the newest twenty');
  assert.deepEqual(cards.map(c => c.jobId).slice(0, 5), [kept.pending, kept.accepted, kept.archived, kept.rejected, kept.stillOpen].map(j => j.id), 'what waits first, though it is the oldest; then the newest');
  assert.deepEqual(cards[0]!.actions, ['accept', 'revise']); assert.equal(cards[0]!.settled, undefined);
  assert.deepEqual(cards.slice(1).map(c => c.actions).flat(), [], 'what is over asks for nothing'); assert.deepEqual(cards.slice(1, 6).map(c => c.settled), ['accepted', 'accepted', 'rejected', 'archived', 'finished']);
  assert.equal(activeNeeds().filter(n => n.id.startsWith('hub:') && !n.old).length, 0, 'reading them notifies nobody');
});
await proof('review.an_accepted_page_and_an_archived_jobs_file_open_and_take_no_verdict', 'hostApp.ts linkDesk open, verdict (settled); link-tickets.mjs run', async () => {
  const cards = rv.link.view().reviews as ReviewCard[], pageOf = cards.find(c => c.jobId === kept.accepted.id)!, fileOf = cards.find(c => c.jobId === kept.archived.id)!;
  const o = await rv.link.send('file.open', { run: ref(pageOf) }); assert.equal(o.ok, true, JSON.stringify(o)); assert.match(String(o.result!.url), /^\/link\/v1\/run\//);
  const got = await door(o.result!.url as string); assert.equal(got.status, 200); assert.equal(got.bytes.toString(), sealPage(composeSrcdoc(PAGE_FILES, 'index.html')));
  const f = await rv.link.send('file.open', { run: { ...ref(fileOf), file: 'report.md' } }); assert.equal(f.ok, true, JSON.stringify(f)); assert.equal((await door(f.result!.url as string)).bytes.toString(), REPORT);
  const before = snapshot(), calls = held.calls.length;
  for (const c of [pageOf, fileOf]) for (const a of [{ action: 'accept' }, { action: 'revise', note: 'Made-up words.' }]) { const no = await rv.link.send('verdict', { ...ref(c), ...a } as never); assert.equal(no.ok, false); assert.equal(no.code, 'already-settled', JSON.stringify(no)); }
  assert.equal(snapshot(), before); assert.equal(held.calls.length, calls);
});
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]); await until(() => !activeNeeds().some(n => n.id.startsWith('hub:')), 'those jobs’ needs to go');

const published = () => (rv.got.filter(m => m.type === 'review').at(-1)?.body.cards ?? []) as ReviewCard[];
const cleared = () => rv.got.filter(m => m.type === 'needs.cleared').flatMap(m => m.body.ids as string[]);
/** The Hub holds these, and the phone has their cards and needs. */
async function give(jobs: HubJob[]) {
  setJobs(jobs);
  await until(() => jobs.every(j => published().some(c => c.jobId === j.id && c.contentHash === only(J(j.id)).contentHash)), 'the cards at the phone').catch(e => { throw new Error(`${e.message}: has ${published().map(c => `${c.title} ${c.kind}`)}; wants ${jobs.map(j => `${j.name} ${only(J(j.id)).kind}`)}; ${rv.got.filter(m => m.type === 'review').length} review messages`); });
}

await proof('review.every_kind_of_finished_job_is_a_card_on_the_phone', 'desktopLink.ts tellCards; hostApp.ts linkDesk.cards; hubReviewCard.ts reviewCards', async () => {
  const jobs = [await web(), await doc(), code(), answer()];
  await give(jobs);
  assert.deepEqual(published().map(c => c.kind).sort(), ['answer', 'code', 'document', 'interactive-web']);
  for (const j of jobs) assert.deepEqual(published().find(c => c.jobId === j.id), JSON.parse(JSON.stringify(only(J(j.id)))));
});

await proof('review.accept_goes_through_the_hubs_own_command_and_the_need_clears_on_the_phone', 'tia-link.mjs verdict; hostApp.ts linkDesk.verdict; hubCommands accept; hubNeeds.ts; needs.cleared', async () => {
  for (const make of [answer, doc, web]) {
    const j = await make(); await give([j]);
    await until(() => needsOf(j.id).length && rv.link.view().needs.some(n => needsOf(j.id).includes(n.id)), `the need of ${j.name} at the phone`);
    const ids = needsOf(j.id), card = only(J(j.id));
    const a = await rv.link.send('verdict', { ...ref(card), action: 'accept' });
    assert.equal(a.ok, true, `${j.name}: ${JSON.stringify(a)}`);
    if (card.kind === 'interactive-web') assert.equal(jobReviewRecords(J(j.id))[0]!.acceptance, 'accepted');
    else assert.deepEqual([J(j.id).tasks[0]!.status, J(j.id).tasks[0]!.finalOutcome], ['done', 'accepted']);
    await until(() => ids.every(i => !needsOf(j.id).includes(i)), `the need of ${j.name} to clear (still ${needsOf(j.id)})`);
    await until(() => ids.every(i => cleared().includes(i) && !rv.link.view().needs.some(n => n.id === i)), `needs.cleared of ${j.name} at the phone`);
  }
});

await proof('review.revise_is_the_macs_from_a_phone_and_at_the_mac_needs_words', 'hostApp.ts linkDesk.verdict mac-only, sendBack', async () => {
  for (const make of [web, doc, answer]) {
    const j = await make(); await give([j]);
    const before = snapshot(), calls = held.calls.length;
    const no = await rv.link.send('verdict', { ...ref(only(J(j.id))), action: 'revise', note: 'A bigger made-up title.' });
    assert.equal(no.ok, false); assert.equal(no.code, 'mac-only', `${j.name}: ${JSON.stringify(no)}`); assert.match(no.reason!, /stays on your Mac/);
    const none = await linkDesk(commands).verdict({ ...ref(only(J(j.id))), action: 'revise', remote: false });
    assert.equal(none.ok, false); assert.match(none.reason ?? '', /Say what should change/);
    assert.equal(snapshot(), before); assert.equal(held.calls.length, calls);
    const a = await linkDesk(commands).verdict({ ...ref(only(J(j.id))), action: 'revise', note: 'A bigger made-up title.', remote: false });
    assert.equal(a.ok, true, `${j.name}: ${JSON.stringify(a)}`);
    assert.ok(JSON.stringify(J(j.id)).includes('A bigger made-up title.'), 'the note is on the job');
    /* the job goes on by itself with the stand-in engine, which holds the call; it is stopped there */
    await until(() => held.calls.length > calls, `the run of ${j.name} to reach the engine`); commands.stop(j.id); await until(() => !isJobBusy(j.id), 'stopped'); await sleep(30);
  }
});

await proof('review.code_accept_and_every_reject_are_the_macs_and_change_nothing', 'hostApp.ts linkDesk.verdict mac-only', async () => {
  const jobs = [await web(), await doc(), code(), answer()];
  await give(jobs);
  const before = snapshot(), calls = held.calls.length;
  for (const j of jobs) {
    const card = only(J(j.id)), no = await rv.link.send('verdict', { ...ref(card), action: 'reject', note: 'No.' });
    assert.equal(no.ok, false); assert.equal(no.code, 'mac-only', `${card.kind} reject: ${JSON.stringify(no)}`);
  }
  const c = await rv.link.send('verdict', { ...ref(only(J(jobs[2]!.id))), action: 'accept' });
  assert.equal(c.code, 'mac-only', JSON.stringify(c)); assert.match(c.reason!, /at your Mac/);
  assert.equal(snapshot(), before); assert.equal(held.calls.length, calls);
});

await proof('review.an_old_card_is_stale_for_accept_revise_and_opening', 'hostApp.ts linkDesk verdict/open; hubReviewCard.ts cardIsStale', async () => {
  const jobs = [await web(), await doc()];
  await give(jobs);
  const before = snapshot();
  for (const j of jobs) {
    const card = only(J(j.id)), file = card.kind === 'document' ? 'report.md' : 'app.js';
    for (const old of [{ ...ref(card), contentHash: 'f'.repeat(64) }, { ...ref(card), revision: card.revision + 1 }]) {
      for (const a of [await rv.link.send('verdict', { ...old, action: 'accept' }), await rv.link.send('verdict', { ...old, action: 'revise', note: 'x' }),
        await rv.link.send('file.open', { run: { ...old, file } }), ...(card.kind === 'interactive-web' ? [await rv.link.send('file.open', { run: old })] : [])]) {
        assert.equal(a.ok, false, `${card.kind}: ${JSON.stringify(a)}`); assert.equal(a.code, 'stale', `${card.kind}: ${JSON.stringify(a)}`);
      }
    }
  }
  assert.equal(snapshot(), before);
});

await proof('review.the_page_is_served_sealed_with_the_lockdown_first', 'tia-link.mjs openFile run; link-tickets.mjs RUN_HEADERS; sealed-lockdown.mjs sealPage', async () => {
  const j = await web(); await give([j]);
  const o = await rv.link.send('file.open', { run: ref(only(J(j.id))) });
  assert.equal(o.ok, true, JSON.stringify(o)); assert.equal(o.result!.kind, 'run');
  const got = await door(o.result!.url as string);
  assert.equal(got.status, 200);
  assert.equal(got.headers['content-security-policy'], RUN_HEADERS['Content-Security-Policy']);
  assert.match(String(got.headers['content-security-policy']), /sandbox allow-scripts.*default-src 'none'.*connect-src 'none'/);
  const body = got.bytes.toString(), composed = composeSrcdoc(PAGE_FILES, 'index.html'), lock = sealPage('');
  assert.equal(body, sealPage(composed));
  assert.ok(lock.length > 100 && body.startsWith(lock), 'the lockdown comes first');
  assert.match(body, /made-up page/); assert.match(body, /document\.title = "made up"/);
});

await proof('review.one_file_of_a_result_by_its_name_and_hash_and_never_as_a_page', 'hostApp.ts fileOf; tia-link.mjs openFile run.file; link-tickets.mjs typeOfFile', async () => {
  const j = await doc(), w = await web(); await give([j, w]);
  const card = only(J(j.id));
  for (const [file, text, as] of [['report.md', REPORT, 'markdown'], ['page.html', HTML_FILE, 'text']] as const) {
    const o = await rv.link.send('file.open', { run: { ...ref(card), file } });
    assert.equal(o.ok, true, JSON.stringify(o)); assert.deepEqual([o.result!.kind, o.result!.name, o.result!.as], ['file', file, as]);
    const got = await door(o.result!.url as string);
    assert.equal(got.status, 200); assert.equal(got.bytes.toString(), text); assert.equal(got.headers['content-type'], 'text/plain; charset=utf-8', file);
  }
  const src = await rv.link.send('file.open', { run: { ...ref(only(J(w.id))), file: 'index.html' } });
  assert.equal(src.ok, true, JSON.stringify(src));
  assert.equal((await door(src.result!.url as string)).headers['content-type'], 'text/plain; charset=utf-8', 'a page’s own file is its words');
  const other = await rv.link.send('file.open', { run: { ...ref(card), file: 'not-on-the-card.txt' } });
  assert.equal(other.ok, false); assert.equal(other.code, 'not-found', JSON.stringify(other));
  const moved = await rv.link.send('file.open', { run: { ...ref(card), file: 'moved.txt' } });
  assert.equal(moved.ok, false); assert.equal(moved.code, 'stale', JSON.stringify(moved)); assert.match(moved.reason!, /changed/);
});

await proof('review.an_answer_the_phone_is_shown_only_part_of_is_accepted_at_the_mac', 'hubReviewCard.ts body.cut; hostApp.ts linkDesk.verdict', async () => {
  const long = () => job('Long answer job', { status: 'stopped', tasks: [task('t1', { status: 'review', result: 'a'.repeat(25_000) })] });
  const j = long(); await give([j]);
  const shown = published().find(c => c.jobId === j.id)!;
  assert.ok(shown.body.kind === 'answer' && shown.body.cut === true && shown.body.text.length === 20_000, JSON.stringify(shown.body).slice(0, 80));
  const before = snapshot(), no = await rv.link.send('verdict', { ...ref(shown), action: 'accept' });
  assert.equal(no.ok, false); assert.equal(no.code, 'mac-only', JSON.stringify(no)); assert.equal(snapshot(), before);
  const calls = held.calls.length, back = await rv.link.send('verdict', { ...ref(shown), action: 'revise', note: 'A shorter made-up one.' });
  assert.equal(back.code, 'mac-only', JSON.stringify(back)); assert.equal(snapshot(), before); assert.equal(held.calls.length, calls);
  const m = long(); await give([m]);
  const mac = await linkDesk(commands).verdict({ ...ref(only(J(m.id))), action: 'accept', remote: false });
  assert.equal(mac.ok, true, JSON.stringify(mac)); assert.equal(J(m.id).tasks[0]!.finalOutcome, 'accepted');
});

await proof('review.with_no_window_the_answer_is_tab_not_awake_and_nothing_changes', 'tia-link.mjs askWindow(null)', async () => {
  const j = await web(), d = await doc(); await give([j, d]);
  const wc = ref(only(J(j.id))), dc = ref(only(J(d.id)));
  await closeWindow();
  const before = snapshot();
  for (const a of [await rv.link.send('verdict', { ...wc, action: 'accept' }), await rv.link.send('verdict', { ...dc, action: 'revise', note: 'x' }),
    await rv.link.send('file.open', { run: wc }), await rv.link.send('file.open', { run: { ...dc, file: 'report.md' } })]) {
    assert.equal(a.ok, false); assert.equal(a.code, 'tab-not-awake', JSON.stringify(a));
  }
  assert.equal(snapshot(), before);
});
rv.link.stop(); await phonesGone(); offNeeds(); offDesk(); setJobs([]); resetNeedsForTests();

/* ═══════════════════════════════ 0.2: a conversation his phone began ═══════════════════════════════ */
setApprovalSurface(true);
let gate: Promise<void> | null = null, micGate: Promise<void> | null = null;
function responder(): TaiVoiceAdapter & { lose(): void } {
  let ctx!: TaiAdapterConnectContext; let k = 0;
  return { mode: 'qwen-apple', label: 'fixture', capabilities: { capture: true, playback: true, responder: 'qwen-apple', remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: true, onDevice: true, bargeIn: 'natural' },
    disclosure: { egress: 'none', billing: 'Local', privacy: 'Local', ratePerMinuteUsd: null, rateSource: null, rateAsOf: null },
    async availability() { return { available: true }; }, async voices() { return []; },
    async connect(c: TaiAdapterConnectContext) { ctx = c; c.sink.emit({ type: 'session.connected', at: Date.now() }); },
    async startCapture() { if (micGate) await micGate; ctx.sink.emit({ type: 'mic.started', at: Date.now() }); }, async stopCapture() {},
    async sendText() {
      const responseId = `resp-${Date.now()}-${++k}`;
      ctx.sink.emit({ type: 'response.started', at: Date.now(), responseId, source: 'qwen-apple' });
      if (gate) await gate;
      ctx.sink.emit({ type: 'response.generated', at: Date.now(), responseId, text: 'A made-up reply.', cumulative: true });
      ctx.sink.emit({ type: 'response.completed', at: Date.now(), responseId, audible: false });
    },
    lose() { ctx.sink.emit({ type: 'error', at: Date.now(), reason: 'Speech events lost: made up', retryable: true, code: SPEECH_EVENTS_LOST }); },
    async interrupt() {}, async stop() {}, dispose() {} } as never;
}
const talk = () => {
  const reasons: string[] = [];
  const c = new TaiSessionController({ adapters: { 'qwen-apple': () => responder() }, observe: e => { if (e.type === 'session.stopped') reasons.push(e.reason); } });
  const starting = { current: false };
  const type = (text: string, origin?: never) => submitTypedTurn(c, text, { preferredMode: 'qwen-apple', starting, start: async (m: TaiSessionMode) => { await c.start(m, { capture: false }); }, ...(origin ? { origin } : {}) });
  return { c, reasons, type };
};
const OPEN = (s: TaiSessionV1) => !['idle', 'stopped', 'error'].includes(s.state);
async function settleRig(times: { quiet: number; gone: number }) {
  const t = talk();
  await openWindow({ session: () => t.c.getSnapshot(), subscribe: f => t.c.subscribe(f), stop: async () => { await t.c.interrupt('stop-control'); },
    end: reason => t.c.stop(reason), microphoneAsked: () => t.c.microphoneAsked, settleTimes: times, submit: (text, origin) => t.type(text, origin as never) });
  const phone = await connectPhone();
  const said = async (text: string) => {
    const before = t.c.getSnapshot(), had = OPEN(before) ? before.turns.length : 0;
    const a = await phone.link.send('say', { text }); assert.equal(a.ok, true, JSON.stringify(a));
    await until(() => { const s = t.c.getSnapshot(); return s.turns.length >= had + 2 && !s.activeResponseId; }, `the reply to “${text}” (${t.c.getSnapshot().state})`);
  };
  const stillOpen = async (ms: number, why: string) => { await sleep(ms); assert.equal(OPEN(t.c.getSnapshot()), true, `${why}: it ended (${t.reasons})`); };
  const ended = async (why: string, ms = 4000) => { await until(() => !OPEN(t.c.getSnapshot()), why, ms); assert.equal(t.reasons.at(-1), SETTLED_BY_PHONE); };
  const finish = async () => { phone.link.stop(); await phonesGone(); await closeWindow(); await t.c.stop('test over'); };
  return { ...t, phone, said, stillOpen, ended, finish };
}

await proof('settle.ends_after_the_quiet_time_and_the_link_takes_the_next_message', 'desktopLink.ts submit/opened; phoneSettle.ts look', async () => {
  const r = await settleRig({ quiet: 700, gone: 200 });
  await r.said('a made-up first message');
  const first = r.c.getSnapshot().sessionId;
  await r.stillOpen(300, 'inside the quiet time');
  await r.ended('the quiet time');
  assert.equal(desktopLink().status.state, 'ready'); assert.equal(r.phone.link.view().line.state, 'ready');
  await r.said('a made-up second message');
  assert.notEqual(r.c.getSnapshot().sessionId, first); assert.equal(OPEN(r.c.getSnapshot()), true);
  await r.ended('the second one too');
  await r.finish();
});

await proof('settle.ends_sooner_once_the_last_phone_is_gone_and_not_for_one_back_within_the_grace', 'tia-link.mjs tab.phones; phoneSettle.ts phones', async () => {
  const r = await settleRig({ quiet: 60_000, gone: 900 });
  await r.said('a made-up message');
  r.phone.link.stop(); await phonesGone();
  await sleep(150);
  const back = await connectPhone();
  await r.stillOpen(1200, 'a phone back within the grace');
  const at = Date.now(); back.link.stop(); await phonesGone();
  await r.stillOpen(400, 'inside the grace');
  await r.ended('the last phone gone', 3000);
  assert.ok(Date.now() - at < 5000);
  await closeWindow(); await r.c.stop('test over');
});

await proof('settle.not_while_a_reply_is_in_flight', 'phoneSettle.ts activeResponseId', async () => {
  const r = await settleRig({ quiet: 300, gone: 150 });
  let release!: () => void; gate = new Promise<void>(ok => { release = ok; });
  const a = await r.phone.link.send('say', { text: 'a slow made-up one' }); assert.equal(a.ok, true);
  await until(() => r.c.getSnapshot().activeResponseId, 'the reply to begin');
  await r.stillOpen(800, 'a reply in flight');
  release(); gate = null;
  await r.ended('after the reply');
  await r.finish();
});

await proof('settle.not_while_a_card_waits', 'desktopLink.ts busy (getPendingApprovals); phoneSettle.ts', async () => {
  const r = await settleRig({ quiet: 700, gone: 150 });
  await r.said('a made-up message');
  void requestToolApproval({ name: 'save_prompt', args: {}, providerLabel: 'on this Mac' });
  await until(() => getPendingApprovals().length === 1, 'the card');
  await r.stillOpen(1300, 'a card waits');
  settleApproval(getPendingApprovals()[0]!.id, { approved: false, args: {} });
  await r.ended('after the card');
  await r.finish();
});

await proof('settle.not_while_a_phone_has_her_ears', 'link-voice.mjs floor; desktopLink.ts settle.talking', async () => {
  const r = await settleRig({ quiet: 700, gone: 150 });
  await r.said('a made-up message');
  r.phone.link.tell('voice.start', { sampleRate: 16000, channels: 1 } as never);
  await until(() => r.phone.got.some(m => m.type === 'voice.go'), `her ears (${r.phone.got.filter(m => String(m.type).startsWith('voice')).map(m => JSON.stringify(m.body))})`);
  await r.stillOpen(1300, 'a phone has her ears');
  r.phone.link.tell('voice.end', {} as never);
  await r.ended('after the ears are given back');
  await r.finish();
});

await proof('settle.his_typed_turn_or_the_microphone_makes_it_his', 'phoneSettle.ts phonesOnly', async () => {
  for (const how of ['typed', 'mic'] as const) {
    const r = await settleRig({ quiet: 700, gone: 150 });
    await r.said('a made-up message');
    if (how === 'typed') assert.equal((await r.type('a made-up line typed at the Mac')).accepted, true);
    else assert.deepEqual(await r.c.startCapture(), { started: true });
    await r.stillOpen(1300, how);
    r.phone.link.stop(); await phonesGone();
    await r.stillOpen(500, `${how}, the phone gone`);
    await closeWindow(); await r.c.stop('test over');
  }
});

await proof('settle.his_from_the_press_on_the_microphone_while_it_is_still_opening', 'sessionController.ts microphoneAsked; desktopLink.ts; phoneSettle.ts phonesOnly', async () => {
  for (const times of [{ quiet: 700, gone: 150 }, { quiet: 60_000, gone: 300 }]) {   // the quiet timer, then the gone timer
    const r = await settleRig(times);
    await r.said('a made-up message');
    let fail!: (e: Error) => void; micGate = new Promise<void>((_ok, no) => { fail = no; });
    const press = r.c.startCapture();
    assert.equal(r.c.getSnapshot().captureActive, false, 'still opening');
    if (times.quiet < 1000) await r.stillOpen(1300, 'the quiet time, the microphone opening');
    r.phone.link.stop(); await phonesGone();
    await r.stillOpen(700, 'the phone gone, the microphone opening');
    fail(new Error('made-up: it did not open')); micGate = null;
    assert.equal((await press).started, false);
    await closeWindow(); await r.c.stop('test over');
  }
});

await proof('settle.one_he_had_open_before_never_ends_by_itself', 'desktopLink.ts openNow', async () => {
  const r = await settleRig({ quiet: 300, gone: 150 });
  await r.c.start('qwen-apple', { capture: false });
  const his = r.c.getSnapshot().sessionId;
  await r.said('a made-up message');
  assert.equal(r.c.getSnapshot().sessionId, his);
  await r.stillOpen(800, 'his own conversation');
  r.phone.link.stop(); await phonesGone();
  await r.stillOpen(500, 'his own conversation, the phone gone');
  await closeWindow(); await r.c.stop('test over');
});

/* ── 0.2: what the screen says, and the line that goes away ── */
await proof('badge.a_reply_his_phone_got_says_answered_on_iphone', 'sessionProtocol.ts transcriptLines; TaiConversation data-tai-on-phone', async () => {
  const at = Date.now();
  const session = (reason: string) => ({ ...talk().c.getSnapshot(), state: 'listening', mode: 'qwen-apple', turns: [
    { id: 'u1', role: 'user', source: 'typed', status: 'final', text: 'made-up', startedAt: at, updatedAt: at },
    { id: 'a1', role: 'assistant', responseId: 'resp-1', source: 'qwen-apple', generatedText: 'A made-up reply.', heardText: 'A made-up reply.', heardMs: 0, delivery: 'text-only', textOnlyReason: reason, speechPlayback: { held: reason }, startedAt: at, updatedAt: at },
  ] }) as unknown as TaiSessionV1;
  const note = (reason: string) => transcriptLines(session(reason)).find(l => l.who === 'TAI')!.note;
  assert.match(note(ON_HIS_PHONE), /answered on iPhone/); assert.doesNotMatch(note(ON_HIS_PHONE), /voice not ready/);
  assert.match(note('voice-start-timeout'), /text only, voice not ready/);
  const host = document.createElement('div'); document.body.append(host); const tree = createRoot(host);
  const props = (s: TaiSessionV1): TaiConversationProps => ({ session: s, transports: [], voices: {}, voiceIds: {}, onVoice: () => {}, onLoadVoices: () => {}, onStart: () => {}, onStop: () => {}, onInterrupt: () => {}, composer: null });
  try {
    await act(async () => tree.render(createElement(TaiConversation, props(session(ON_HIS_PHONE))))); await sleep(10);
    assert.equal(host.querySelector('[data-tai-on-phone]')?.textContent, 'Answered on iPhone', host.textContent ?? '');
    assert.equal(host.querySelector('[data-tai-voice-held]'), null);
    await act(async () => tree.render(createElement(TaiConversation, props(session('voice-start-timeout'))))); await sleep(10);
    assert.equal(host.querySelector('[data-tai-on-phone]'), null);
    assert.ok(host.querySelector('[data-tai-voice-held="voice-start-timeout"]'));
  } finally { await act(async () => tree.unmount()); host.remove(); }
});

await proof('speech.the_lost_events_line_goes_once_the_launcher_answers_and_nothing_else_does', 'speechLost.ts watchSpeechLost; sessionController.ts clearError; sessionProtocol.ts error.cleared', async () => {
  let built = false, asked = 0, hold: Promise<void> | null = null;
  const fetchImpl = (async (url: any) => { assert.equal(String(url), '/launcher/tai/speech/status'); asked++; if (hold) await hold; return new Response(JSON.stringify({ built })); }) as typeof fetch;
  let adapter!: ReturnType<typeof responder>;
  const c = new TaiSessionController({ adapters: { 'qwen-apple': () => (adapter = responder()) } });
  const lose = async () => { await c.start('qwen-apple', { capture: false }); adapter.lose(); await c.stop('the line broke'); assert.deepEqual([c.getSnapshot().state, c.getSnapshot().error?.code], ['stopped', SPEECH_EVENTS_LOST]); };
  const off = watchSpeechLost(c, { fetchImpl, everyMs: 15 });
  try {
    await c.start('qwen-apple', { capture: false }); adapter.lose();
    assert.equal(c.getSnapshot().state, 'error'); await sleep(60); assert.equal(asked, 0, 'only an ended conversation is looked at');
    await c.stop('the line broke'); assert.equal(c.getSnapshot().state, 'stopped');
    await until(() => asked >= 2, 'it to be asked'); assert.ok(c.getSnapshot().error, 'not built: the line stays');
    built = true; await until(() => !c.getSnapshot().error, 'the line to go'); assert.equal(c.getSnapshot().state, 'stopped');
    const n = asked; await sleep(60); assert.equal(asked, n, 'nothing more to ask');
    /* a newer error is not cleared by an older look */
    let release!: () => void; await lose(); await sleep(0); hold = new Promise<void>(r => { release = r; });
    const before = asked; await until(() => asked > before, 'the older look');
    const old = c.getSnapshot().error!.at;
    await sleep(5); built = false; await lose(); const newer = c.getSnapshot().error!.at; assert.notEqual(newer, old);
    built = true; const h = hold; hold = new Promise<void>(() => {}); release(); await h; await sleep(20);
    assert.equal(c.getSnapshot().error?.at, newer, 'the newer error stands until its own look answers');
    off(); hold = null;
    const stopped = asked; await sleep(60); assert.equal(asked, stopped, 'stopped watching: not asked again');
    /* another error stays */
    const other = new TaiSessionController({ adapters: { 'qwen-apple': () => ({ ...responder(), async connect() { throw new Error('made-up other failure'); } }) as never } });
    let asks = 0; const off2 = watchSpeechLost(other, { fetchImpl: (async () => { asks++; return new Response('{"built":true}'); }) as typeof fetch, everyMs: 10 });
    await other.start('qwen-apple', { capture: false }); await other.stop('over'); await sleep(50);
    assert.equal(asks, 0); assert.match(other.getSnapshot().error!.reason, /made-up other failure/); off2();
  } finally { off(); await c.stop('over'); }
});

for (const close of closers) await close();
for (const d of dirs) rmSync(d, { recursive: true, force: true });
finishEvidenceSuite('v6.8.8.14 s3 · files, review and a phone’s conversation on the phone’s own link · $0');
