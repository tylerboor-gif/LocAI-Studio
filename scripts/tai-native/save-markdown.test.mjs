// v6.8.8.2 Gate E (E3): POST /tai/native/save-markdown through createNativeServices (fixture env, loopback, the real consent ledger).
// No consent: 403. Armed folder: `<name>.md`, never over an existing file ("Name (2).md"), never outside the folder, empty text 422.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNativeServices } from './services.mjs';

const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
async function start() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'locai-save-md-root-')));
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'locai-save-md-')));
  const dir = join(parent, 'saves'); mkdirSync(dir);
  const n = createNativeServices({ selfRoot: root, envValue: k => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux' });
  const server = createServer(async (req, res) => {
    const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await n.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const post = (p, b) => fetch(`http://127.0.0.1:${port}${p}`, { method: 'POST', headers: H, body: JSON.stringify(b) });
  const stop = async () => { await n.shutdown(); await new Promise(r => server.close(r)); rmSync(root, { recursive: true, force: true }); rmSync(parent, { recursive: true, force: true }); };
  return { dir, parent, post, stop };
}

test('save-markdown: no consent is a 403 and nothing is written', async () => {
  const s = await start();
  try {
    const r = await s.post('/tai/native/save-markdown', { name: 'Plan', text: '# Plan\n- one\n' });
    assert.equal(r.status, 403);
    assert.deepEqual(readdirSync(s.dir), []);
  } finally { await s.stop(); }
});

test('save-markdown: armed folder writes Name.md, a second save picks Name (2).md and leaves the first alone', async () => {
  const s = await start();
  try {
    const arm = await s.post('/tai/native/consent/arm', { capability: 'save-folder', scopes: [s.dir], standing: true });
    assert.equal(arm.status, 200, 'the folder is armed');
    const a = await s.post('/tai/native/save-markdown', { name: 'Plan', text: '# Plan\nfirst\n' });
    assert.equal(a.status, 200);
    const ja = await a.json();
    assert.equal(ja.name, 'Plan.md'); assert.equal(ja.path, join(s.dir, 'Plan.md')); assert.equal(ja.folder, s.dir);
    assert.equal(readFileSync(join(s.dir, 'Plan.md'), 'utf8'), '# Plan\nfirst\n');
    const b = await s.post('/tai/native/save-markdown', { name: 'Plan.md', text: '# Plan\nsecond\n' });
    assert.equal(b.status, 200);
    assert.equal((await b.json()).name, 'Plan (2).md');
    assert.equal(readFileSync(join(s.dir, 'Plan.md'), 'utf8'), '# Plan\nfirst\n', 'the first file is unchanged');
    assert.equal(readFileSync(join(s.dir, 'Plan (2).md'), 'utf8'), '# Plan\nsecond\n');
    const c = await s.post('/tai/native/save-markdown', { name: 'Plan', text: 'third' });
    assert.equal((await c.json()).name, 'Plan (3).md');
  } finally { await s.stop(); }
});

test('save-markdown: a ../ or a slash in the name stays inside the folder; empty text is a 422', async () => {
  const s = await start();
  try {
    await s.post('/tai/native/consent/arm', { capability: 'save-folder', scopes: [s.dir], standing: true });
    for (const name of ['../escape', '../../escape', 'sub/dir/note', '..\\win', '/etc/passwd']) {
      const r = await s.post('/tai/native/save-markdown', { name, text: '# x\nbody' });
      assert.equal(r.status, 200, name);
      const j = await r.json();
      assert.equal(j.folder, s.dir); assert.ok(j.path.startsWith(s.dir + '/'), `${name} stays in the folder`);
      assert.equal(j.path, join(s.dir, j.name), 'directly in the folder, no subfolder');
    }
    assert.deepEqual(readdirSync(s.parent).sort(), ['saves'], 'nothing written beside the folder');
    const before = readdirSync(s.dir).length;
    for (const text of ['', '   \n ', undefined]) assert.equal((await s.post('/tai/native/save-markdown', { name: 'Empty', text })).status, 422);
    assert.equal(readdirSync(s.dir).length, before, 'empty text writes nothing');
  } finally { await s.stop(); }
});
