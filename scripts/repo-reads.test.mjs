// v6.8.8.13 session 5, Gate A: what the launcher reads of a repository (scripts/repo-reads.mjs), over a made-up repository on disk with
// the real prepared index (scripts/heal/repoIndex.mjs refreshIndex, as dev-local.mjs preparedIndex builds it). No network, no model.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { refreshIndex } from './heal/repoIndex.mjs';
import { READ_EXT, readable, repoReadRoute, outlineOf, SELF_READ_DIRS } from './repo-reads.mjs';

const MARK = 'zzforbiddenmarker';
const base = mkdtempSync(join(tmpdir(), 'locai-repo-reads-'));
after(() => rmSync(base, { recursive: true, force: true }));
const repo = join(base, 'repo');
const put = (rel, text, at = repo) => { mkdirSync(dirname(join(at, rel)), { recursive: true }); writeFileSync(join(at, rel), text); };
const pad = (n, word = 'filler') => Array.from({ length: n }, (_, i) => `// ${word} ${i + 1}`);

/* allowed */
put('src/a.ts', ['export function madeUpBudget() {', '  return 1;', '}', 'const local = () => 2;', 'export interface Shape { a: number }', ''].join('\n'));
put('src/big.ts', pad(500).join('\n'));
put('src/tie.ts', [...pad(4), '// zebraLimit is the cap: zebraLimit', ...pad(30), 'export function zebraLimit() { return "the cap: zebraLimit"; }', ''].join('\n'));
put('scripts/tool.mjs', 'export async function runTool() {}\nclass Box {}\n');
put('src/view.swift', 'public struct Card {}\nfinal class Deck {}\nfunc deal() {}\n');
put('scripts/job.py', 'class Job:\n    pass\n\nasync def run_job():\n    pass\n');
put('docs/NOTES.md', '# Title\n\ntext\n\n## Part two\n');
put('src/styles.css', '.a { color: red; }\n');
put('server/s.ts', 'export const port = () => 1;\n');
put('package.json', '{"name":"made-up","scripts":{"go":"echo"}}\n');
put('README.md', '# Made up\n');
/* forbidden */
const FORBIDDEN = ['.env', '.env.local', 'scripts/.env', 'scripts/keys.env', 'src/x.env', 'src/id_rsa', 'docs/secrets.json', 'scripts/made.pem', 'scripts/service-account.json', 'src/service-account-prod.json', '.locai/tai/x.json', '.git/config',
  'node_modules/p/index.js', 'src/node_modules/p/index.ts', 'src/.hidden.ts', 'src/.cache/c.ts', 'tests/t.ts', 'notes.txt', 'dist/d.js'];
for (const f of FORBIDDEN) put(f, `const ${MARK} = "${MARK} ${f}";\n`);
const outside = join(base, 'outside.ts'); writeFileSync(outside, `const ${MARK} = "outside";\n`);
/* links */
symlinkSync('../.env', join(repo, 'src/link.ts'));
symlinkSync(outside, join(repo, 'src/out.ts'));
symlinkSync('a.ts', join(repo, 'src/inside.ts'));
symlinkSync('../.locai', join(repo, 'src/linkdir'));
symlinkSync('../tests/t.ts', join(repo, 'src/to-tests.ts'));
symlinkSync('nowhere.ts', join(repo, 'src/dangling.ts'));

const SELF = { id: 'self', label: 'Made up', path: repo, self: true };
const indexOf = (root) => () => refreshIndex(root.path, { id: root.id, readable: (rel) => readable(root, rel) && READ_EXT.test(rel) });
const ask = (sub, query, root = SELF) => { const q = new URLSearchParams(query); return repoReadRoute(sub, (n) => q.get(n), root, indexOf(root)); };
const read = (path, extra = {}, root = SELF) => ask('read', { path, ...extra }, root);
const names = (path) => ask('index-summary', { path }).body.file;

test('the allowlist: src, server, docs, scripts and the root files are read, on all three routes', () => {
  assert.deepEqual([...SELF_READ_DIRS], ['src', 'server', 'docs', 'scripts']);
  for (const p of ['src/a.ts', 'server/s.ts', 'docs/NOTES.md', 'scripts/tool.mjs', 'package.json', 'README.md']) assert.equal(read(p).code, 200, p);
  const sum = ask('index-summary', {});
  assert.equal(sum.code, 200);
  for (const p of ['src/a.ts', 'server/s.ts', 'docs/NOTES.md', 'scripts/tool.mjs', 'package.json', 'README.md']) assert.ok(sum.body.tree.includes(p), p);
  for (const p of [...FORBIDDEN, 'src/link.ts', 'src/out.ts', 'src/inside.ts', 'src/to-tests.ts']) assert.ok(!sum.body.tree.includes(p), p);
  assert.ok(ask('index-search', { q: 'madeUpBudget' }).body.hits.some((h) => h.path === 'src/a.ts'));
});

test('a forbidden path is refused with 403 or 415, by every way of writing it', () => {
  const ways = [...FORBIDDEN, '../outside.ts', '../../etc/passwd', 'src/../.env', 'src/../../outside.ts', 'src/a.ts/../../.env', '/etc/passwd', join(repo, '.env'), join(repo, 'src/a.ts'), outside,
    'src\\..\\.env', '..\\.env', 'src\\a.ts', '.locai/tai/x.json', './.env', 'src/./.hidden.ts', '%2e%2e%2f.env', 'src/linkdir/tai/x.json'];
  for (const p of ways) for (const sub of ['read', 'index-summary']) {
    const r = ask(sub, { path: p });
    assert.ok(r.code === 403 || r.code === 415, `${sub} ${p}: ${r.code}`);
    assert.doesNotMatch(JSON.stringify(r.body), new RegExp(`${MARK} = `), p);
  }
  // as an address carries them: decoded once by the URL, never a second time
  for (const [raw, codes] of [['..%2F.env', [403, 415]], ['%2E%2E%2Foutside.ts', [403]], ['src%2F..%2F.env', [403, 415]], ['%2Fetc%2Fpasswd', [403]], ['src%5C..%5C.env', [403, 415]], ['..%252F.env', [403, 415]]]) {
    const u = new URL(`http://127.0.0.1/repo/read?path=${raw}`), r = repoReadRoute('read', (n) => u.searchParams.get(n), SELF, indexOf(SELF));
    assert.ok(codes.includes(r.code), `${raw}: ${r.code}`);
  }
  assert.equal(read('.env', { raw: '1' }).code, 403);
  assert.equal(read('scripts/keys.env', { raw: '1' }).code, 403);
});

test('no byte of a forbidden file is in a search hit', () => {
  for (const q of [MARK, `const ${MARK}`, 'outside', 'keys.env', 'id_rsa']) {
    const r = ask('index-search', { q, limit: '20' });
    assert.equal(r.code, 200);
    assert.doesNotMatch(JSON.stringify(r.body.hits), new RegExp(`${MARK} = `), q);
  }
  assert.equal(ask('index-search', { q: MARK }).body.hits.length, 0);
  assert.equal(ask('index-search', { q: '' }).code, 400);
});

test('a link is judged by where it goes', () => {
  for (const p of ['src/link.ts', 'src/out.ts', 'src/to-tests.ts']) { const r = read(p, { raw: '1' }); assert.equal(r.code, 403, p); assert.equal(r.body.text, undefined); assert.equal(ask('index-summary', { path: p }).code, 403, p); }
  const r = read('src/inside.ts');
  assert.equal(r.code, 200); assert.match(r.body.text, /madeUpBudget/);
});

test('404 for a file that is not there, a dangling link and a directory with a file-like name', () => {
  mkdirSync(join(repo, 'src/folder.ts'), { recursive: true });
  for (const p of ['src/none.ts', 'docs/none.md', 'src/dangling.ts', 'src/folder.ts']) for (const sub of ['read', 'index-summary']) assert.equal(ask(sub, { path: p }).code, 404, `${sub} ${p}`);
});

test('outline: ts, mjs, swift, py and md with their lines; a css file is not known', () => {
  const at = (p) => names(p).names.map((n) => `${n.line} ${n.exported ? 'export ' : ''}${n.kind} ${n.name}`);
  assert.deepEqual(at('src/a.ts'), ['1 export function madeUpBudget', '4 const local', '5 export interface Shape']);
  assert.deepEqual(at('scripts/tool.mjs'), ['1 export function runTool', '2 class Box']);
  assert.deepEqual(at('src/view.swift'), ['1 export struct Card', '2 class Deck', '3 func deal']);
  assert.deepEqual(at('scripts/job.py'), ['1 class Job', '4 def run_job']);
  assert.deepEqual(at('docs/NOTES.md'), ['1 heading Title', '5 heading Part two']);
  const css = names('src/styles.css');
  assert.equal(css.known, false); assert.deepEqual(css.names, []); assert.equal(css.path, 'src/styles.css');
  assert.equal(names('src/a.ts').known, true); assert.equal(names('src/a.ts').lines, 6);
  assert.deepEqual(outlineOf('x.json', '{}'), { path: 'x.json', lines: 1, names: [], known: false });
});

test('line ranges: from and to, the first 400 without them, and where to go on', () => {
  const some = read('src/big.ts', { from: '10', to: '12' }).body;
  assert.equal(some.lines, 500);
  assert.deepEqual(some.text.split('\n').slice(0, 3), ['   10\t// filler 10', '   11\t// filler 11', '   12\t// filler 12']);
  assert.match(some.text, /from: 13 \}\)\.$/);
  const all = read('src/big.ts').body.text.split('\n');
  assert.equal(all.length, 401); assert.match(all.at(-1), /lines 1–400 of 500/);
  const end = read('src/big.ts', { from: '499', to: '900' }).body.text;
  assert.equal(end, '  499\t// filler 499\n  500\t// filler 500');
  assert.equal(read('src/big.ts', { raw: '1' }).body.text, pad(500).join('\n'));
});

test('index-search and index-summary without a path keep their shapes (search adds total)', () => {
  const s = ask('index-search', { q: 'madeUpBudget' }).body;
  assert.deepEqual(Object.keys(s).sort(), ['hits', 'root', 'stats', 'total']); assert.equal(s.root, 'self'); assert.ok(s.total >= s.hits.length);
  assert.deepEqual(Object.keys(s.hits[0]).sort(), ['excerpt', 'fingerprint', 'from', 'path', 'score', 'stale', 'symbols', 'to']);
  const i = ask('index-summary', {}).body;
  assert.deepEqual(Object.keys(i).sort(), ['files', 'label', 'root', 'scripts', 'stats', 'tree']); assert.deepEqual(i.scripts, { go: 'echo' });
  assert.equal(repoReadRoute('list', () => null, SELF, indexOf(SELF)), null);
  assert.equal(repoReadRoute('status', () => null, SELF, indexOf(SELF)), null);
});

test('of two lines that match as well, search opens on the one that declares the name', () => {
  const hit = ask('index-search', { q: 'zebraLimit' }).body.hits.find((h) => h.path === 'src/tie.ts');
  const declared = 36;
  assert.equal(readFileSync(join(repo, 'src/tie.ts'), 'utf8').split('\n')[declared - 1].startsWith('export function zebraLimit'), true);
  assert.equal(hit.from, declared - 4, 'the excerpt is around the declaration, not the comment on line 5');
  assert.match(hit.excerpt, /36\texport function zebraLimit/);
});

test('a folder he added himself is read in full, but for hidden files, secrets and links that leave it', () => {
  const own = join(base, 'own');
  put('lib/m.ts', 'export function ownThing() {}\n', own); put('tests/t.ts', 'export const t = () => 1;\n', own);
  for (const f of ['.env', 'config/.env', 'config/prod.env', 'keys/server.key', '.hidden/h.ts', 'node_modules/p/i.js', 'credentials.json', 'service-account.json', 'keys/service-account-prod.json']) put(f, `const ${MARK} = 1;\n`, own);
  symlinkSync(outside, join(own, 'lib/out.ts')); symlinkSync('../.env', join(own, 'lib/link.ts')); symlinkSync('m.ts', join(own, 'lib/in.ts'));
  const root = { id: 'root1', label: 'Own', path: own, self: false };
  for (const p of ['lib/m.ts', 'tests/t.ts', 'lib/in.ts']) assert.equal(read(p, {}, root).code, 200, p);
  for (const p of ['.env', 'config/.env', 'config/prod.env', 'keys/server.key', '.hidden/h.ts', 'node_modules/p/i.js', 'credentials.json', 'service-account.json', 'keys/service-account-prod.json', 'lib/out.ts', 'lib/link.ts', '../outside.ts', '/etc/passwd']) assert.ok([403, 415].includes(read(p, {}, root).code), `${p}: ${read(p, {}, root).code}`);
  assert.doesNotMatch(JSON.stringify(ask('index-search', { q: MARK }, root).body.hits), new RegExp(`${MARK} = `));
});

test('dev-local.mjs serves these three routes through repoReadRoute and holds no second allowlist', () => {
  const src = readFileSync(new URL('./dev-local.mjs', import.meta.url), 'utf8');
  assert.match(src, /import \{[^}]*\brepoReadRoute\b[^}]*\} from '\.\/repo-reads\.mjs';/);
  assert.equal([...src.matchAll(/repoReadRoute\(sub,/g)].length, 1);
  const route = src.slice(src.indexOf('async function repoRoute('), src.indexOf("if (sub === 'can-write')"));
  assert.ok(route.length > 500);
  assert.doesNotMatch(route, /sub === '(index-search|index-summary|read)'/);   // the workspace route's own `read` is another folder
  assert.doesNotMatch(src, /\b(const|let|var)\s+(SELF_READ_DIRS|SELF_ROOT_FILES|READ_DIRS|ROOT_FILES|READ_EXT|SKIP_DIR)\b/);
  assert.doesNotMatch(src, /function (readable|repoRel)\(/);
  assert.doesNotMatch(src, /\[\s*'src',\s*'server',\s*'docs'/);
});
