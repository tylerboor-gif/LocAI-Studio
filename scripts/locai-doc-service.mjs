// ── scripts/locai-doc-service.mjs (v6.8.8.9 session 3, Gate D1) — the document worker, supervised by the launcher ──────
// On the Qwen service's pattern (locai-qwen-service.mjs): one owned Python process (scripts/locai-doc-worker.py) on a
// loopback port the OS chooses, a per-spawn token, bounded bodies, started on first use and stopped when idle. Python at
// ~/locai-docs/.venv/bin/python (LOCAI_DOCS_PYTHON overrides); the worker checks python-docx 1.2.0, python-pptx 1.0.2 and
// openpyxl 3.1.5 at start. Missing: every call answers DOCS_NOT_INSTALLED, and she says so in one line.
//
// What may be read and written is decided here, never by the page or the model (D1.5):
//   · read: a file inside a folder he approved under the standing consent `documents-write`, or LocAI's own working copies
//     (.locai/tai/documents/: a file he attached with "+", D4);
//   · write: only inside a `documents-write` folder; a copy beside the original ("<name> v2.<ext>", then v3), or, for a
//     working copy, in his save folder (the folder `save-folder` governs) when that folder is one he approved for
//     documents, else his first approved folder; never over an existing file (the worker links a new file into place).
// Nothing a file links to is fetched. Numbers, names and paths only in the answers; a part's text only to the page.
import { spawn, execFile as nodeExecFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { resolvePath } from './locai-local-services.mjs';
import { createDocumentStore } from './tai-store/documents.mjs';   // v6.8.8.9 s3 (Gate D2)

export const DOCS_PYTHON_DEFAULT = '~/locai-docs/.venv/bin/python';
export const DOCS_LIBRARIES = Object.freeze({ 'python-docx': '1.2.0', 'python-pptx': '1.0.2', openpyxl: '3.1.5' });
/** The one-line install he runs (RESUME names it); also what she says when it is missing. */
export const DOCS_INSTALL_LINE = 'The document tools are not installed on this Mac, so I cannot open or change that file yet.';
export const DOCS_KINDS = Object.freeze({ word: '.docx', deck: '.pptx', sheet: '.xlsx', markdown: '.md', text: '.txt' });
export const DOC_EXTENSIONS = Object.freeze(['.docx', '.pptx', '.xlsx', '.md', '.markdown', '.txt']);
/** The Shelf's file bound (src/utils/knowing/extractionLimits.ts SHELF_LIMITS.maxFileBytes). */
export const DOC_MAX_BYTES = 25 * 1024 * 1024;
const BODY_BOUND = 2 * 1024 * 1024, ATTACH_BOUND = Math.ceil(DOC_MAX_BYTES * 4 / 3) + 64 * 1024;
const OPS = new Set(['inspect', 'read', 'edit', 'create', 'export']);

const inside = (p, folder) => p === folder || p.startsWith(folder.endsWith(sep) ? folder : folder + sep);
/** A path as the file system has it (links resolved); a missing file is resolved through its folder. */
function real(p) {
  const abs = resolve(p);
  try { return realpathSync(abs); } catch { try { return join(realpathSync(dirname(abs)), basename(abs)); } catch { return abs; } }
}
/** A file name with nothing that could leave its folder. Pure. */
export const cleanName = (n, fallback = 'Document') => String(n ?? '').replace(/[\/\\:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 120) || fallback;

/* v6.8.8.9 s5 (0.5). Cause (12-17: with a file attached with "+" and no save folder approved, the folder card asked him to
   type a path): LocAI had no folder chooser (the save folder's sheet is typed too). This is the one: the Mac's own folder
   chooser (System Events' "choose folder", through osascript), opened by the launcher on his click and answered with the
   folder's path, or that he cancelled. Nothing is read or written; the path is shown to him before he approves anything. */
export function chooseFolderWith({ platform = process.platform, execFile = nodeExecFile, prompt = 'Choose the folder TIA may save into' } = {}) {
  if (platform !== 'darwin') return Promise.resolve({ status: 424, body: { ok: false, code: 'NOT_A_MAC', error: 'The folder chooser opens on a Mac only.' } });
  const script = `POSIX path of (choose folder with prompt ${JSON.stringify(String(prompt).slice(0, 120))})`;
  return new Promise((done) => execFile('osascript', ['-e', script], { timeout: 300_000 }, (err, out, errText) => {
    if (err) return done(/-128|User canceled/i.test(String(errText ?? err.message)) ? { status: 200, body: { ok: true, cancelled: true } } : { status: 500, body: { ok: false, code: 'CHOOSER_FAILED', error: 'The folder chooser did not open.' } });
    const path = String(out ?? '').trim().replace(/\/$/, '');
    done(isAbsolute(path) ? { status: 200, body: { ok: true, path } } : { status: 500, body: { ok: false, code: 'CHOOSER_FAILED', error: 'The folder chooser gave no folder.' } });
  }));
}
export function createDocService({ selfRoot, envValue = () => undefined, consent = null, spawnImpl = spawn, fetchImpl = fetch, platform = process.platform, now = () => Date.now(),
  workDir = null, idleStopMs = 10 * 60_000, opTimeoutMs = 60_000, startTimeoutMs = 20_000, workerPath = null, /** 0.5: tests' stand-in for the Mac's folder chooser */ chooseFolder = null } = {}) {
  const python = resolvePath(envValue('LOCAI_DOCS_PYTHON') || DOCS_PYTHON_DEFAULT, selfRoot);
  const worker = workerPath ?? join(selfRoot, 'scripts', 'locai-doc-worker.py');
  const work = resolve(workDir ?? (envValue('LOCAI_TAI_DOCUMENTS_DIR') || join(selfRoot, '.locai', 'tai', 'documents')));
  let child = null, port = null, token = null, installed = null, starting = null, idle = null, lastError = null;
  /* v6.8.8.9 s3 (Gate D2): one record per document with its versions, and each conversation's open draft. */
  const store = createDocumentStore({ dir: work, now });

  const stop = () => { if (idle) { clearTimeout(idle); idle = null; } const c = child; child = null; port = null; token = null; starting = null; if (c && !c.killed) { try { c.kill('SIGTERM'); } catch { /* gone */ } } };
  const touch = () => { if (idle) clearTimeout(idle); idle = setTimeout(stop, idleStopMs); idle.unref?.(); };
  process.once?.('exit', stop);

  function start() {
    if (child && port) return Promise.resolve();
    if (starting) return starting;
    if (!existsSync(python)) { installed = { ok: false, python: false }; return Promise.reject(Object.assign(new Error(DOCS_INSTALL_LINE), { code: 'DOCS_NOT_INSTALLED' })); }
    token = randomBytes(24).toString('hex');
    starting = new Promise((ok, fail) => {
      const c = spawnImpl(python, [worker], { env: { ...process.env, LOCAI_DOCS_TOKEN: token, LOCAI_DOCS_PORT: '0', PYTHONDONTWRITEBYTECODE: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
      child = c;
      const timer = setTimeout(() => { stop(); fail(Object.assign(new Error('The document worker did not start in time.'), { code: 'DOCS_START_TIMEOUT' })); }, startTimeoutMs);
      timer.unref?.();
      const lines = createInterface({ input: c.stdout });
      lines.once('line', (line) => {
        clearTimeout(timer);
        let first = null; try { first = JSON.parse(line); } catch { /* below */ }
        if (!first?.port) { stop(); fail(Object.assign(new Error('The document worker did not start.'), { code: 'DOCS_START_FAILED' })); return; }
        port = first.port; installed = { ok: first.installed?.ok === true, python: true, versions: first.installed?.versions ?? {}, ...(Number.isFinite(first.startMs) ? { startMs: first.startMs } : {}), ...(typeof first.python === 'string' ? { pythonVersion: first.python.slice(0, 20) } : {}) };
        ok();
      });
      c.stderr?.on?.('data', (d) => { lastError = String(d).slice(-300); });
      /* v6.8.8.9 s3 (CI run 49416679568): a worker that exits before its first line (it could not start: a syntax error on
         an older Python, a missing module) fails the start at once with its own last error line, instead of waiting out
         the start bound and saying it was slow. */
      c.on('exit', (code) => {
        const started = child === c && !!port;
        if (child === c) { child = null; port = null; }
        if (!started) { clearTimeout(timer); const why = (lastError ?? '').trim().split('\n').filter(Boolean).at(-1) ?? `exit ${code}`; fail(Object.assign(new Error(`The document worker could not start: ${why.slice(0, 200)}`), { code: 'DOCS_START_FAILED' })); }
      });
      c.on('error', (e) => { clearTimeout(timer); if (child === c) { child = null; port = null; } fail(Object.assign(new Error(String(e?.message ?? e)), { code: 'DOCS_START_FAILED' })); });
    }).finally(() => { starting = null; });
    return starting;
  }

  let inFlight = 0;
  async function call(op, body) {
    await start();
    if (!installed?.ok) throw Object.assign(new Error(DOCS_INSTALL_LINE), { code: 'DOCS_NOT_INSTALLED', status: 424 });
    touch(); inFlight++;
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), opTimeoutMs); t.unref?.();
    try {
      const r = await fetchImpl(`http://127.0.0.1:${port}/${op}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Docs-Token': token }, body: JSON.stringify(body), signal: ac.signal });
      const b = await r.json().catch(() => ({}));
      return { status: r.status, body: b };
    } catch (e) {
      if (ac.signal.aborted) { stop(); return { status: 504, body: { ok: false, code: 'TIMEOUT', error: 'It took too long and was stopped.' } }; }
      stop(); return { status: 503, body: { ok: false, code: 'DOCS_UNREACHABLE', error: 'The document worker stopped.' } };
    } finally { clearTimeout(t); inFlight--; }
  }

  /** The folders he approved for documents (the standing consent `documents-write`), resolved; [] when it is off. */
  /* v6.8.8.9 s8 (0.5): read with the ledger's standingScopes, which records nothing (authorize logged a refusal for a look). */
  function writeFolders() {
    if (!consent) return [];
    const scopes = consent.standingScopes?.('documents', 'write') ?? null;
    return (scopes ?? []).filter((x) => typeof x === 'string').map(real);
  }
  /** His save folder (`save-folder`), if he approved it for documents too. */
  function saveFolder(folders) {
    const f = consent?.standingScopes?.('files', 'saveMarkdown')?.[0] ?? null;
    return f && folders.some((w) => inside(real(f), w)) ? real(f) : null;
  }
  const isWorkCopy = (p) => inside(p, real(work));
  /** Where a file may be read from: a documents folder, or a working copy. Returns the real path or a refusal. */
  function readable(p) {
    if (typeof p !== 'string' || !isAbsolute(p) || p.length > 1024) return { refuse: 'BAD_PATH' };
    const r = real(p);
    if (isWorkCopy(r)) return { path: r, work: true };
    const folders = writeFolders();
    if (!folders.length) return { refuse: 'DOCUMENTS_WRITE_OFF' };
    return folders.some((f) => inside(r, f)) ? { path: r } : { refuse: 'OUTSIDE_APPROVED_FOLDER' };
  }
  /** The folder a copy of `source` goes to: beside it, or (a working copy) his save folder or his first documents folder. */
  function outFolder(source, folders) {
    if (!isWorkCopy(source)) return folders.some((f) => inside(dirname(source), f)) ? dirname(source) : null;
    return saveFolder(folders) ?? folders[0] ?? null;
  }
  function writableTarget(target, folders) {
    if (typeof target !== 'string' || !isAbsolute(target)) return null;
    const t = real(target);
    return folders.some((f) => inside(dirname(t), f)) ? t : null;
  }

  const refusal = (code) => ({ status: code === 'DOCUMENTS_WRITE_OFF' ? 403 : code === 'OUTSIDE_APPROVED_FOLDER' ? 403 : 422, body: { ok: false, code,
    error: code === 'DOCUMENTS_WRITE_OFF' ? 'LocAI may not change documents until you approve a folder for it.' : code === 'OUTSIDE_APPROVED_FOLDER' ? 'That file is not in a folder you approved for documents.' : 'That is not a file LocAI can use.' } });

  /** One operation, with the folder rules above. Returns { status, body }. */
  async function run(op, b = {}) {
    if (!OPS.has(op)) return { status: 404, body: { ok: false, code: 'UNKNOWN_OP' } };
    const out = await runOp(op, b);
    if (out.status !== 200 || !out.body?.ok) return out;
    const conversation = typeof b.conversation === 'string' ? b.conversation : null;
    // D2: what this operation did to the document's record (paths and numbers only).
    const record = op === 'edit' ? store.wrote(out.body.from, out.body.path, out.body.partsChanged, conversation)
      : op === 'create' ? store.made(out.body.path, conversation)
      : op === 'export' ? null : store.opened(out.body.from, conversation);
    return { status: 200, body: { ...out.body, ...(record ? { document: { id: record.id, versions: record.versions.length, original: record.original } } : {}) } };
  }
  async function runOp(op, b) {
    if (op === 'create') {
      const folders = writeFolders();
      if (!folders.length) return refusal('DOCUMENTS_WRITE_OFF');
      const kind = String(b.kind ?? ''), ext = DOCS_KINDS[kind];
      if (!ext) return { status: 422, body: { ok: false, code: 'BAD_KIND', error: 'A new file is a Word file, a deck, a sheet, Markdown or text.' } };
      const folder = b.folder ? writableTarget(join(String(b.folder), 'x'), folders) && real(String(b.folder)) : saveFolder(folders) ?? folders[0];
      if (!folder) return refusal('OUTSIDE_APPROVED_FOLDER');
      const target = join(folder, `${cleanName(b.name).replace(/\.(docx|pptx|xlsx|md|markdown|txt)$/i, '')}${ext}`);
      return call('create', { target, kind, parts: b.parts });
    }
    let r = readable(b.path);
    if (r.refuse) return refusal(r.refuse);
    // D2.2: an edit of a document she has versions of lands on its newest version, never on an older copy.
    if (op === 'edit' && b.target == null) { const n = store.newestOf(r.path); if (n !== r.path) { const nr = readable(n); if (!nr.refuse && existsSync(nr.path)) r = nr; } }
    const from = r.path, withFrom = (x) => (x.status === 200 && x.body?.ok ? { ...x, body: { ...x.body, from } } : x);
    if (op === 'inspect' || op === 'read') return withFrom(await call(op, { path: r.path, ...(op === 'read' ? { from: b.from, maxChars: b.maxChars } : {}) }));
    const folders = writeFolders();
    if (!folders.length) return refusal('DOCUMENTS_WRITE_OFF');
    let target = null;
    if (b.target != null) { target = writableTarget(b.target, folders); if (!target) return refusal('OUTSIDE_APPROVED_FOLDER'); }
    else {
      const out = outFolder(r.path, folders);
      if (!out) return refusal('OUTSIDE_APPROVED_FOLDER');
      if (out !== dirname(r.path)) target = nextFree(join(out, basename(r.path)), op === 'export');
    }
    return withFrom(await call(op, { path: r.path, ...(op === 'edit' ? { changes: b.changes } : {}), ...(target ? { target } : {}) }));
  }
  /** "<name> v2.<ext>" in its folder (the next free number), or for an export "<name>.pdf". Pure but for the file check. */
  function nextFree(p, pdf) {
    const dir = dirname(p), ext = pdf ? '.pdf' : extname(p), stem = basename(p, extname(p)), m = /^(.*) v(\d{1,4})$/.exec(stem);
    if (pdf && !existsSync(join(dir, `${stem}.pdf`))) return join(dir, `${stem}.pdf`);
    let root = m ? m[1] : stem, n = m ? Number(m[2]) + 1 : 2;
    while (existsSync(join(dir, `${root} v${n}${ext}`)) && n < 10000) n++;
    return join(dir, `${root} v${n}${ext}`);
  }

  /** D4: a file he gave her with "+": kept as LocAI's working copy (never his original), bounded as the Shelf bounds files. */
  function attach(b) {
    const name = cleanName(b?.name, 'Attached'), ext = extname(name).toLowerCase();
    if (!DOC_EXTENSIONS.includes(ext) && ext !== '.pdf') return { status: 422, body: { ok: false, code: 'UNSUPPORTED_TYPE', error: 'Word, PowerPoint, Excel, Markdown, text and PDF files can be attached.' } };
    if (typeof b?.data !== 'string') return { status: 422, body: { ok: false, code: 'BAD_REQUEST' } };
    const bytes = Buffer.from(b.data, 'base64');
    if (!bytes.length || bytes.length > DOC_MAX_BYTES) return { status: 413, body: { ok: false, code: 'TOO_LARGE', error: 'That file is too large.' } };
    const dir = join(work, `${now().toString(36)}-${randomBytes(4).toString('hex')}`);
    mkdirSync(dir, { recursive: true });
    const path = join(dir, name);
    writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
    return { status: 200, body: { ok: true, path, name, bytes: bytes.length } };
  }

  return {
    workDir: work, python, store,
    run, attach, stop,
    /** v6.8.8.9 s5 (0.1b): stop the worker when it is running and doing nothing (a local model needs the room). True when stopped. */
    releaseIdle() { if (!child || inFlight > 0 || starting) return false; stop(); return true; },
    async status() {
      const pythonThere = existsSync(python);
      if (pythonThere && !installed) await start().catch(() => undefined);
      return { python: pythonThere, installed: !!installed?.ok, ...(installed?.versions ? { versions: installed.versions } : {}), ...(installed?.startMs != null ? { startMs: installed.startMs } : {}), ...(installed?.pythonVersion ? { pythonVersion: installed.pythonVersion } : {}), required: DOCS_LIBRARIES,
        ...(installed?.ok ? {} : { code: 'DOCS_NOT_INSTALLED', line: DOCS_INSTALL_LINE }), writeFolders: writeFolders().length, running: !!port, ...(lastError ? { lastError } : {}) };
    },
    async handle(url, req, json, res, { guardRequest, readBoundedJson }) {
      if (!url.pathname.startsWith('/tai/docs/')) return false;
      const get = req.method === 'GET';
      const g = guardRequest(req, { mutating: !get });
      if (!g.ok) { json(g.code, { error: g.error }); return true; }
      if (get && url.pathname === '/tai/docs/status') { json(200, await this.status()); return true; }
      // D2.2: a conversation's open draft (its record: the original, the newest version, each version's path and time).
      if (get && url.pathname === '/tai/docs/draft') { json(200, { draft: store.draft(url.searchParams.get('conversation')) }); return true; }
      if (get && url.pathname === '/tai/docs/file') {   // D4: the bytes of a file he may read, for "Preview"
        const r = readable(url.searchParams.get('path'));
        if (r.refuse) { const x = refusal(r.refuse); json(x.status, x.body); return true; }
        try { if (statSync(r.path).size > DOC_MAX_BYTES) { json(413, { ok: false, code: 'TOO_LARGE' }); return true; } res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(readFileSync(r.path)); }
        catch { json(404, { ok: false, code: 'NOT_FOUND' }); }
        return true;
      }
      if (get) { json(404, { error: 'Unknown documents route.' }); return true; }
      const attaching = url.pathname === '/tai/docs/attach';
      const { body, error } = await readBoundedJson(req, attaching ? ATTACH_BOUND : BODY_BOUND);
      if (error) { json(error === 'too-large' ? 413 : 400, { ok: false, code: error === 'too-large' ? 'TOO_LARGE' : 'BAD_JSON' }); return true; }
      if (attaching) { const r = attach(body); json(r.status, r.body); return true; }
      if (url.pathname === '/tai/docs/choose-folder') { const r = await (chooseFolder ?? chooseFolderWith)({ platform, prompt: typeof body?.prompt === 'string' ? body.prompt : undefined }); json(r.status, r.body); return true; }   // 0.5
      /* v6.8.8.9 s4 (D3): start the worker now (a document came into play), not on her first call. Reads no file. */
      if (url.pathname === '/tai/docs/warm') {
        const already = !!(child && port), t0 = now();
        try { await start(); json(200, { ok: !!installed?.ok, already, ms: now() - t0, ...(installed?.startMs != null ? { startMs: installed.startMs } : {}), ...(installed?.ok ? {} : { code: 'DOCS_NOT_INSTALLED' }) }); }
        catch (e) { json(200, { ok: false, already: false, ms: now() - t0, code: e?.code ?? 'DOCS_START_FAILED' }); }
        if (installed?.ok) touch();
        return true;
      }
      if (url.pathname === '/tai/docs/reveal') {   // D4: "Reveal in Finder" (macOS); only a file he may read
        const r = readable(body?.path);
        if (r.refuse) { const x = refusal(r.refuse); json(x.status, x.body); return true; }
        if (platform !== 'darwin') { json(501, { ok: false, code: 'NOT_MAC' }); return true; }
        try { spawnImpl('open', ['-R', r.path], { stdio: 'ignore' }).on?.('error', () => undefined); json(200, { ok: true }); } catch { json(500, { ok: false, code: 'FAILED' }); }
        return true;
      }
      try {
        const out = await run(url.pathname.slice('/tai/docs/'.length), body ?? {});
        json(out.status, out.body);
      } catch (e) { json(e?.status ?? 503, { ok: false, code: e?.code ?? 'DOCS_UNAVAILABLE', error: String(e?.message ?? e).slice(0, 200) }); }
      return true;
    },
  };
}
