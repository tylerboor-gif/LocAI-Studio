// v6.8.6.6 Gate 3a — the Shelf's "local only" is decided by the operating system and fails closed. On macOS LocAI
// Senses classifies the folder's volume (statfs MNT_LOCAL and the volume's own resource values); on Linux statfs's type
// must be a known local file system. Network and unknown volumes are refused at preview, add, scan and read; a drive that
// stops being confirmed mid-index stops the index without deleting what was indexed, and search drops its passages.
// Production scripts/tai-store/shelf.mjs and src/utils/knowing/shelf.ts; a real temporary folder; $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyVolume, createShelf } from '../../scripts/tai-store/shelf.mjs';
import { setShelfTransportForTests, previewShelfFolder, addShelfFolder, indexShelfFolder, searchShelf, verifyPassages, shelfSources, resetShelfForTests, ShelfRefusal } from '../../src/utils/knowing/shelf';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
type Verdict = { verdict: 'local' | 'network' | 'unknown'; detail: string };
const base = mkdtempSync(join(tmpdir(), 'locai-shelf-local-'));
const root = join(base, 'Docs');
mkdirSync(join(root, 'sub'), { recursive: true });
for (let i = 0; i < 4; i++) writeFileSync(join(root, `note-${i}.md`), `Note ${i}: the harbour ferry timetable changes in spring ${i}.`);
let volume: Verdict = { verdict: 'local', detail: 'An internal drive.' };
const checks: string[] = [];
const launcher = createShelf({ dir: join(base, 'state'), locationPolicy: () => null, volumeCacheMs: 0, volumeCheck: async (real: string) => { checks.push(real); return volume; } });
setShelfTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid'));
  let code = 0, body: unknown = null;
  await launcher.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; body = b; }, async () => ({ body: init?.body ? JSON.parse(String(init.body)) : {} }));
  return new Response(JSON.stringify(body), { status: code || 404 });
}) as typeof fetch);

await provesAsync({ ...C, id: 'v6866.g3a.macos_classifies_and_fails_closed', evidence: 'production-behavior', sourceRef: 'shelf.mjs classifyVolume (darwin through LocAI Senses volume.classify; Linux statfs)' }, async () => {
  const mac = (r: unknown) => classifyVolume('/Users/ty/Docs', { platform: 'darwin', senses: async () => r });
  assert.equal((await mac({ local: true, network: false, internal: true })).verdict, 'local');
  assert.equal((await mac({ local: true, network: false, internal: false, removable: true })).verdict, 'local', 'an attached USB drive is local');
  assert.equal((await mac({ local: false, network: true, format: 'smbfs' })).verdict, 'network');
  assert.equal((await mac({ local: false, network: false })).verdict, 'unknown', 'not confirmed local is not local');
  assert.equal((await mac(null)).verdict, 'unknown');
  assert.equal((await classifyVolume('/x', { platform: 'darwin', senses: async () => { throw Object.assign(new Error('x'), { code: 'broker-exited' }); } })).verdict, 'unknown', 'Senses not answering');
  assert.equal((await classifyVolume('/x', { platform: 'darwin' })).verdict, 'unknown', 'no Senses at all');
  const linux = (type: number) => classifyVolume('/x', { platform: 'linux', statfs: (() => ({ type })) as never });
  assert.equal((await linux(0xef53)).verdict, 'local');
  assert.equal((await linux(0x6969)).verdict, 'network', 'nfs');
  assert.equal((await linux(0x65735546)).verdict, 'network', 'fuse (sshfs) counts as network');
  assert.equal((await linux(0x1234)).verdict, 'unknown', 'an unrecognised file system is refused, not let through');
  assert.equal((await classifyVolume(join(base, 'missing'), { platform: 'linux' })).verdict, 'unknown');
  /* v6.8.8 Gate 0 (grid on the sandbox Mac): the real statfs of this test folder, read through the Linux rule. On Linux the
     folder is on a local Linux file system. On a Mac statfs reports APFS, which the Linux list does not hold, so the same
     rule cannot call it local (the darwin branch, through Senses, is what a Mac uses; above). Either way the real folder
     was read (not "could not be checked") and is never taken for a network volume. */
  const here = await classifyVolume(base, { platform: 'linux' });
  assert.notEqual(here.detail, 'The drive could not be checked.', 'the real folder was read');
  assert.notEqual(here.verdict, 'network', 'this test folder is not a network volume');
  if (process.platform === 'linux') assert.equal(here.verdict, 'local', 'this test folder');
});

let folderId = '';
await provesAsync({ ...C, id: 'v6866.g3a.network_and_unknown_refused_at_add', evidence: 'production-behavior', sourceRef: 'shelf.mjs preview/add → volumeRefusal (fresh)' }, async () => {
  volume = { verdict: 'network', detail: 'macOS reports a network volume.' };
  await assert.rejects(previewShelfFolder(root), (e: unknown) => e instanceof ShelfRefusal && e.reason === 'network-volume' && /network volume/.test(e.message));
  volume = { verdict: 'unknown', detail: 'macOS did not confirm the drive is local.' };
  await assert.rejects(previewShelfFolder(root), (e: unknown) => e instanceof ShelfRefusal && e.reason === 'unknown-volume' && /couldn’t confirm/.test(e.message));
  volume = { verdict: 'local', detail: 'An internal drive.' };
  const p = await previewShelfFolder(root);
  volume = { verdict: 'network', detail: 'macOS reports a network volume.' };
  await assert.rejects(addShelfFolder(root, p.digest), (e: unknown) => e instanceof ShelfRefusal && e.reason === 'network-volume', 'checked again at add time');
  volume = { verdict: 'local', detail: 'An internal drive.' };
  folderId = (await addShelfFolder(root, p.digest)).id;
  assert.ok(folderId);
});

await provesAsync({ ...C, id: 'v6866.g3a.checked_at_read_time_and_mid_index', evidence: 'production-behavior', sourceRef: 'shelf.mjs scan/read → volumeRefusal; knowing/shelf runIndex stop:not-local; verifyPassages' }, async () => {
  resetShelfForTests();
  let seen = 0;
  const report = await indexShelfFolder(folderId, { beforeFile: () => { if (++seen === 3) volume = { verdict: 'unknown', detail: 'The drive could not be checked.' }; } });
  assert.equal(report.stopped, 'not-local', 'the drive stopped being confirmed mid-index: the index stops');
  assert.equal(report.added, 2, 'the two files read before it are kept');
  assert.equal((await shelfSources(folderId)).length, 2, 'nothing already indexed is deleted for it');
  // Search still finds them, but nothing reaches a model: the read-time check refuses the drive.
  const found = await searchShelf('harbour ferry timetable', { folders: [folderId] });
  assert.ok(found.length >= 1);
  const v = await verifyPassages(found);
  assert.equal(v.kept.length, 0);
  assert.ok(v.dropped.every(d => d.reason === 'unknown-volume'), JSON.stringify(v.dropped));
  // A network share at scan time: refused before anything is listed.
  volume = { verdict: 'network', detail: 'macOS reports a network volume.' };
  assert.equal((await indexShelfFolder(folderId)).stopped, 'not-local');
  // Back on a local drive: it carries on, without redoing the files already indexed.
  volume = { verdict: 'local', detail: 'An internal drive.' };
  const again = await indexShelfFolder(folderId);
  assert.equal(again.stopped, undefined); assert.equal(again.added, 2); assert.equal(again.unchanged, 2);
  assert.ok(checks.length >= 10, 'checked on every scan and read');
});

finishEvidenceSuite();
