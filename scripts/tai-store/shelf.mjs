/**
 * LocAI v6.8.6.5 Gate 6 — the Shelf, launcher side: the only code that touches the owner's chosen folders.
 *
 * What lives here: the folders Ty chose (consent saved per folder with the policy revision), the preview walk, the scan
 * used to reconcile, and a contained read. Nothing here extracts, indexes, embeds or sends anything anywhere: the LocAI
 * window does extraction and word search (src/utils/knowing/shelf.ts), through the Gate 3 limits, and keeps the derived
 * index, which is replaceable. Source truth stays the file on disk.
 *
 *   · Preview first: counts, types, sizes and reasons, before anything is read. Adding a folder is bound to the exact
 *     preview Ty saw (its digest); if the folder changed since, he previews again.
 *   · Excluded by default: credential files, hidden folders and app stores, version control, build, dependency and cache
 *     folders, app packages, model files, symlinks and iCloud placeholders. Archives and unsupported types are listed with
 *     a reason, never skipped silently. A list can't catch every secret: Ty's choice of folder is the real protection.
 *   · Containment at use time: every read re-walks the path from the folder's real root, refuses any symlink on the way,
 *     opens the file without following a link, re-checks the exclusion rules and the folder's consent and identity.
 *   · Refused locations: the home folder itself, system folders, ~/Library, volume roots, and any folder macOS does not
 *     confirm is on a local drive (v6.8.6.6 Gate 3a: network and unknown volumes are refused at add and at read time). A folder whose drive is missing is reported offline, never guessed.
 *   · No network: nothing here opens a socket or follows a link inside a document.
 *   · His phone (v6.9 S1, Gate C2): what a paired phone may find of these folders beyond their documents' names is two switches of his, both off until he
 *     turns them on at this Mac (`phone`): the pictures in them, and a search by content and details through macOS's own Spotlight index, one folder at a
 *     time (`mdfind -onlyin <folder>`), never the whole disk. A phone can turn them off and never on. What Spotlight finds counts only when the scan
 *     above lists it too, so every rule here holds for it. Neither changes what TIA reads or indexes.
 *
 * State: .locai/tai/shelf/shelf.json (mode 600). Routes: /tai/shelf/* (behind the launcher's ingress boundary).
 */
import { execFile } from 'node:child_process';
import { closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes } from 'node:crypto';
import { homedir } from 'node:os';

export const SHELF_POLICY_REVISION = 'shelf@1';
export const SHELF_LAUNCHER_LIMITS = Object.freeze({ maxFolders: 5, maxFiles: 2000, maxFileBytes: 25 * 1024 * 1024, maxTotalBytes: 500 * 1024 * 1024, maxWalkEntries: 50_000, maxDepth: 16, listed: 400 });
export const shelfDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'shelf');

/* Keep in step with src/utils/knowing/extractionLimits.ts (classifyFile); a fixture checks they agree. */
const TYPES = { txt: 'text', text: 'text', md: 'markdown', markdown: 'markdown', pdf: 'pdf', docx: 'docx' };
/** v6.9 S1 (C2): the pictures his phone may be shown, when he has allowed it. Not SVG: that is a page, not a picture. */
export const SHELF_PICTURES = Object.freeze(['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic']);
const ARCHIVES = /\.(zip|tar|gz|tgz|bz2|xz|7z|rar|zst|dmg|iso|jar)$/i;
const VERSION_CONTROL = new Set(['.git', '.svn', '.hg', '.bzr', 'CVS']);
const BUILD_DIRS = new Set(['node_modules', 'bower_components', 'jspm_packages', 'vendor', 'build', 'dist', 'out', 'target', 'DerivedData', '__pycache__', 'venv', 'env', 'Pods', 'Carthage', 'coverage', 'Caches', 'cache', 'tmp', 'temp']);
const PACKAGE = /\.(app|bundle|framework|photoslibrary|musiclibrary|tvlibrary|logicx|band|lrlibrary|lrdata|xcodeproj|xcworkspace|mlpackage|mlmodelc|pkg|plugin|kext|sparsebundle|fcpbundle|imovielibrary)$/i;
const CREDENTIAL = /^(?:\.env(?:\..*)?|.*\.(?:pem|key|p8|p12|pfx|cer|crt|der|keychain|keychain-db|kdbx|kdb|ovpn|asc|gpg|pgp|jks|keystore)|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?|credentials?(?:\..*)?|.*(?:secret|password|passwd|token|apikey|api_key).*|\.netrc|\.npmrc|\.pypirc|\.pgpass|known_hosts|authorized_keys|wallet\.dat)$/i;
const MODEL = /\.(?:gguf|ggml|safetensors|onnx|mlmodel|pt|pth|ckpt|bin|tflite|h5|pb|npz|mlx)$/i;
/** Why something was left out. The window shows these words. */
export const EXCLUSION_REASONS = Object.freeze({
  credential: 'looks like a credential or secret',
  hidden: 'hidden folder or file (app data)',
  'version-control': 'version-control data',
  'dependency-or-build': 'build, dependency or cache folder',
  'app-package': 'an app or library package',
  'model-file': 'a model file',
  symlink: 'a link (links are never followed)',
  'not-a-file': 'not a regular file',
  'cloud-placeholder': 'not downloaded from iCloud (the Shelf never downloads)',
  'archive-excluded': 'archives are not read in this build',
  'unsupported-type': 'only text, Markdown, PDF and Word (.docx) are read',
  'too-large': 'larger than the per-file limit',
  'over-limit': 'past the Shelf’s file-count or total-size limit',
  'too-deep': 'nested too deeply',
  unreadable: 'could not be read',
});

/** A file or folder name → included type, or the reason it is left out. Pure; used at preview, scan and every read. */
export function classifyName(name, { dir = false, pictures = false } = {}) {
  if (dir) {
    if (VERSION_CONTROL.has(name)) return { reason: 'version-control' };
    if (name.startsWith('.')) return { reason: 'hidden' };
    if (BUILD_DIRS.has(name)) return { reason: 'dependency-or-build' };
    if (PACKAGE.test(name)) return { reason: 'app-package' };
    if (name === 'Library') return { reason: 'hidden' };
    return { ok: true };
  }
  if (/\.icloud$/i.test(name)) return { reason: 'cloud-placeholder' };
  if (CREDENTIAL.test(name)) return { reason: 'credential' };
  if (name.startsWith('.')) return { reason: 'hidden' };
  if (MODEL.test(name)) return { reason: 'model-file' };
  if (ARCHIVES.test(name)) return { reason: 'archive-excluded' };
  const end = name.toLowerCase().split('.').pop() ?? '', type = TYPES[end] ?? (pictures && SHELF_PICTURES.includes(end) ? 'image' : undefined);
  return type && name.includes('.') ? { ok: true, type } : { reason: 'unsupported-type' };
}

const realHome = () => { try { return realpathSync(homedir()); } catch { return homedir(); } };
/** Locations that can never be a Shelf folder (pure path rules; the volume itself is checked by `classifyVolume`). */
/* v6.8.7.1 D6: LocAI's own data folder (.locai: the Gallery PIN record, TAI's evidence frames, probe output) and the
   Gallery's storage (the browser's IndexedDB, inside ~/Library, refused below) are never a Shelf source. */
const LOCAI_DATA = (() => { const d = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.locai'); try { return realpathSync(d); } catch { return d; } })();
export function refusedLocation(real, home = realHome(), locaiData = LOCAI_DATA) {
  if (real === locaiData || real.startsWith(locaiData + sep)) return 'LocAI’s own data folder (Gallery and TIA’s records) can’t be on the Shelf.';
  if (real === sep || real === home) return 'The whole home folder or disk can’t be a Shelf folder. Choose a folder of documents inside it.';
  if (/^\/(System|Library|Applications|private|usr|bin|sbin|etc|var|opt|dev|cores)(\/|$)/.test(real)) return 'System folders can’t be on the Shelf.';
  if (real === join(home, 'Library') || real.startsWith(join(home, 'Library') + sep)) return 'App data in ~/Library can’t be on the Shelf.';
  if (/^\/(Volumes|Users|home|mnt|media)\/?$/.test(real) || /^\/Volumes\/[^/]+$/.test(real)) return 'A whole drive or the Users folder can’t be a Shelf folder. Choose a folder of documents on it.';
  return null;
}

/* v6.8.6.6 Gate 3a — "local only" is decided by the operating system, and it fails closed.
   macOS: LocAI Senses asks macOS about the folder's volume (statfs MNT_LOCAL, and the volume's own local / network
   resource values). Before, a Linux file-system number list let every Mac volume it did not recognise through.
   Linux (CI, tests): statfs's file-system type must be one known to be a local disk; anything else is unknown.
   Network → refused. Unknown (Senses not answering, a file system nobody recognises) → refused, with the reason. */
const LINUX_LOCAL_FS = new Set([0xef53 /* ext2/3/4 */, 0x01021994 /* tmpfs */, 0x9123683e /* btrfs */, 0x58465342 /* xfs */, 0x794c7630 /* overlayfs */, 0x2fc12fc1 /* zfs */, 0x4d44 /* vfat */, 0x5346544e /* ntfs */, 0xf2f52010 /* f2fs */, 0x3153464a /* jfs */]);
const LINUX_NETWORK_FS = new Set([0x6969 /* nfs */, 0x517b /* smb */, 0xff534d42 /* cifs */, 0xfe534d42 /* smb2 */, 0x564c /* ncp */, 0x47504653 /* gpfs */, 0x5346414f /* afs */, 0x65735546 /* fuse (sshfs and friends) */, 0x00c36400 /* ceph */]);
export const VOLUME_REFUSAL = Object.freeze({
  'network-volume': 'That folder is on a network volume. The Shelf reads only drives attached to this Mac.',
  'unknown-volume': 'LocAI couldn’t confirm that this folder is on a drive attached to this Mac, so it isn’t read.',
});
/**
 * @returns {Promise<{ verdict: 'local' | 'network' | 'unknown', detail: string, internal?: boolean, removable?: boolean, format?: string }>}
 * @param senses async (path) → LocAI Senses' `volume.classify` result (macOS only).
 */
export async function classifyVolume(real, { platform = process.platform, senses = null, statfs = statfsSync } = {}) {
  if (platform === 'darwin') {
    if (!senses) return { verdict: 'unknown', detail: 'LocAI Senses is not available to check the drive.' };
    let r; try { r = await senses(real); } catch (e) { return { verdict: 'unknown', detail: `LocAI Senses could not check the drive (${String(e?.code ?? e?.message ?? 'error').slice(0, 60)}).` }; }
    const facts = { ...(typeof r?.internal === 'boolean' ? { internal: r.internal } : {}), ...(typeof r?.removable === 'boolean' ? { removable: r.removable } : {}), ...(typeof r?.format === 'string' ? { format: r.format.slice(0, 40) } : {}) };
    if (r?.network === true) return { verdict: 'network', detail: 'macOS reports a network volume.', ...facts };
    if (r?.local === true && r?.network === false) return { verdict: 'local', detail: r.internal ? 'An internal drive.' : 'A drive attached to this Mac.', ...facts };
    return { verdict: 'unknown', detail: 'macOS did not confirm the drive is local.', ...facts };
  }
  let t; try { t = Number(statfs(real).type); } catch { return { verdict: 'unknown', detail: 'The drive could not be checked.' }; }
  if (LINUX_NETWORK_FS.has(t)) return { verdict: 'network', detail: 'A network file system.' };
  if (LINUX_LOCAL_FS.has(t)) return { verdict: 'local', detail: 'A local file system.' };
  return { verdict: 'unknown', detail: `An unrecognised file system (0x${t.toString(16)}).` };
}

/* v6.9 S1 (Gate C2): a search of ONE folder in macOS's own index, by what is in a file and what is known of it. The question is written here from his words, each
   in quotes with everything that means something to `mdfind` taken out, so no word of his is an option or a query of its own. */
export const SPOTLIGHT_LIMITS = Object.freeze({ timeoutMs: 4000, maxBytes: 2 * 1024 * 1024, maxWords: 8, minChars: 2 });
const SPOTLIGHT_OF = Object.freeze(['kMDItemTextContent', 'kMDItemDisplayName', 'kMDItemTitle', 'kMDItemDescription', 'kMDItemKeywords', 'kMDItemAuthors']);
export function spotlightQuery(words) {
  const plain = words.flatMap((w) => String(w).normalize('NFC').split(/[^\p{L}\p{N}._@#&+-]+/u)).filter((w) => w.length >= SPOTLIGHT_LIMITS.minChars && /[\p{L}\p{N}]/u.test(w)).slice(0, SPOTLIGHT_LIMITS.maxWords);
  return plain.length ? plain.map((w) => `(${SPOTLIGHT_OF.map((k) => `${k} == "${w}*"cdw`).join(' || ')})`).join(' && ') : null;
}
/** `mdfind`, in that folder only. The paths it names; they never leave this file. */
export const spotlightArgs = (folder, query) => ['-onlyin', folder, '-0', query];
const mdfind = (folder, query) => new Promise((ok, no) => {
  if (process.platform !== 'darwin') { no(Object.assign(new Error('Spotlight is part of macOS.'), { code: 'not-here' })); return; }
  execFile('/usr/bin/mdfind', spotlightArgs(folder, query), { timeout: SPOTLIGHT_LIMITS.timeoutMs, killSignal: 'SIGKILL', maxBuffer: SPOTLIGHT_LIMITS.maxBytes, encoding: 'utf8' }, (e, out) => (e ? no(e) : ok(out.split('\0').filter(Boolean))));
});

/** Walk a folder without following links, classifying everything; then apply the count and size limits. `pictures` (v6.9 S1): its pictures too, in a list of
 *  their own with a limit of their own, so that a folder of photographs never pushes a document out. */
export function walkShelf(root, limits = SHELF_LAUNCHER_LIMITS, { pictures = false } = {}) {
  const included = [], excluded = [], shown = [];
  let entries = 0, truncated = false;
  const stack = [{ abs: root, rel: '', depth: 0 }];
  while (stack.length) {
    const { abs, rel, depth } = stack.pop();
    let names;
    try { names = readdirSync(abs).sort(); } catch { excluded.push({ rel: rel || '.', reason: 'unreadable', dir: true }); continue; }
    const dirs = [];
    for (const name of names) {
      if (++entries > limits.maxWalkEntries) { truncated = true; break; }
      const childAbs = join(abs, name), childRel = rel ? `${rel}/${name}` : name;
      let st; try { st = lstatSync(childAbs); } catch { excluded.push({ rel: childRel, reason: 'unreadable' }); continue; }
      if (st.isSymbolicLink()) { excluded.push({ rel: childRel, reason: 'symlink' }); continue; }
      if (st.isDirectory()) {
        const c = classifyName(name, { dir: true });
        if (!c.ok) { excluded.push({ rel: childRel, reason: c.reason, dir: true }); continue; }
        if (depth + 1 > limits.maxDepth) { excluded.push({ rel: childRel, reason: 'too-deep', dir: true }); continue; }
        dirs.push({ abs: childAbs, rel: childRel, depth: depth + 1 });
        continue;
      }
      if (!st.isFile()) { excluded.push({ rel: childRel, reason: 'not-a-file' }); continue; }
      const c = classifyName(name, { pictures });
      if (!c.ok) { excluded.push({ rel: childRel, reason: c.reason, size: st.size }); continue; }
      if (st.size > limits.maxFileBytes) { excluded.push({ rel: childRel, reason: 'too-large', size: st.size }); continue; }
      (c.type === 'image' ? shown : included).push({ rel: childRel, type: c.type, size: st.size, mtimeMs: Math.floor(st.mtimeMs), ino: String(st.ino), dev: String(st.dev) });
    }
    if (truncated) break;
    for (const d of dirs.reverse()) stack.push(d);
  }
  included.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  const kept = []; let bytes = 0;
  for (const f of included) {
    if (kept.length >= limits.maxFiles || bytes + f.size > limits.maxTotalBytes) { excluded.push({ rel: f.rel, reason: 'over-limit', size: f.size }); continue; }
    kept.push(f); bytes += f.size;
  }
  excluded.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  if (shown.length > limits.maxFiles) { shown.sort((a, b) => b.mtimeMs - a.mtimeMs); shown.length = limits.maxFiles; }   // the newest of them
  return { included: kept, excluded, bytes, truncated, ...(pictures ? { pictures: shown } : {}) };
}

const count = (rows, key) => rows.reduce((m, r) => { m[r[key]] = (m[r[key]] ?? 0) + 1; return m; }, {});
const digestOf = (root, w) => createHash('sha256').update(JSON.stringify([SHELF_POLICY_REVISION, root, w.included.map((f) => [f.rel, f.size, f.mtimeMs]), w.excluded.map((e) => [e.rel, e.reason]), w.truncated])).digest('hex');

export function createShelf({ dir, now = () => Date.now(), limits = SHELF_LAUNCHER_LIMITS, log = () => {}, locationPolicy = refusedLocation, volumeCheck = (real) => classifyVolume(real), volumeCacheMs = 15_000, spotlight = mdfind, phoneChanged = () => {} }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, 'shelf.json');
  let state = { schema: 'locai-shelf/1', folders: [], revoked: [] }, loadError = null;
  try { if (existsSync(file)) { const s = JSON.parse(readFileSync(file, 'utf8')); if (s?.schema === 'locai-shelf/1' && Array.isArray(s.folders)) state = { revoked: [], ...s }; else loadError = 'The Shelf’s saved state is not readable; nothing was changed.'; } }
  catch { loadError = 'The Shelf’s saved state is not readable; nothing was changed.'; }
  const save = () => { const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`; writeFileSync(tmp, JSON.stringify(state, null, 1), { mode: 0o600 }); renameSync(tmp, file); };

  /* v6.9 S1 (Gate C2): what a paired phone may find here. Anything but a saved `true` is off; an unreadable record is off. */
  const phone = () => ({ pictures: !loadError && state.phone?.pictures === true, spotlight: !loadError && state.phone?.spotlight === true });
  /** His switch. `from`: this Mac's own window, or a phone, which may only turn one off. */
  function setPhone(change, { from = 'mac' } = {}) {
    if (loadError) return { code: 409, body: { error: loadError } };
    const wanted = Object.entries(change ?? {}).filter(([k]) => k === 'pictures' || k === 'spotlight');
    if (!wanted.length || wanted.some(([, v]) => typeof v !== 'boolean')) return { code: 400, body: { error: 'Say which switch, on or off.' } };
    if (from !== 'mac' && wanted.some(([, v]) => v)) return { code: 403, body: { error: 'That is turned on at your Mac.', reason: 'mac-only' } };
    state.phone = { ...phone(), ...Object.fromEntries(wanted), changedAt: now() }; save();
    log(`[shelf] phone: pictures ${state.phone.pictures ? 'on' : 'off'}, Spotlight ${state.phone.spotlight ? 'on' : 'off'}`);
    try { phoneChanged(phone()); } catch { /* telling a phone never breaks his switch */ }
    return { code: 200, body: { phone: phone() } };
  }

  /** Resolve what Ty typed into a real folder he may choose, or say why not. */
  function resolveFolder(input) {
    const p = typeof input === 'string' ? input.trim() : '';
    if (!p || p.length > 1024 || p.includes('\0')) return { error: 'Type the full path of a folder, for example /Users/you/Documents/Shelf.' };
    const expanded = p === '~' || p.startsWith('~/') ? join(homedir(), p.slice(1)) : p;
    if (!isAbsolute(expanded)) return { error: 'Type the full path of a folder (it starts with / or ~/).' };
    let real; try { real = realpathSync(resolve(expanded)); } catch { return { error: 'That folder doesn’t exist, or its drive isn’t connected.', code: 'missing' }; }
    let st; try { st = statSync(real); } catch { return { error: 'That folder can’t be read.', code: 'missing' }; }
    if (!st.isDirectory()) return { error: 'That is a file, not a folder.' };
    const refused = locationPolicy(real);
    if (refused) return { error: refused, code: 'refused-location' };
    return { real, dev: String(st.dev), ino: String(st.ino) };
  }

  /* v6.8.6.6 Gate 3a: the folder's volume must be local, checked when Ty previews and adds a folder (always fresh) and
     before every scan and read (remembered per drive for a few seconds, so indexing 2,000 files is not 2,000 checks). */
  const volumeSeen = new Map();   // dev → { at, v }
  async function volumeRefusal(real, dev, { fresh = false } = {}) {
    const hit = volumeSeen.get(dev);
    let v = !fresh && hit && now() - hit.at < volumeCacheMs ? hit.v : null;
    if (!v) { try { v = await volumeCheck(real); } catch { v = { verdict: 'unknown', detail: 'The drive could not be checked.' }; } volumeSeen.set(dev, { at: now(), v }); }
    if (v.verdict === 'local') return null;
    const reason = v.verdict === 'network' ? 'network-volume' : 'unknown-volume';
    return { code: 403, body: { error: `${VOLUME_REFUSAL[reason]} ${v.detail ?? ''}`.trim(), reason } };
  }

  async function preview(input) {
    const r = resolveFolder(input);
    if (r.error) return { code: 400, body: { error: r.error, reason: r.code ?? 'invalid' } };
    const vr = await volumeRefusal(r.real, r.dev, { fresh: true }); if (vr) return vr;
    const w = walkShelf(r.real, limits);
    return { code: 200, body: {
      path: r.real, policyRevision: SHELF_POLICY_REVISION, digest: digestOf(r.real, w), truncated: w.truncated,
      summary: { included: w.included.length, excluded: w.excluded.length, bytes: w.bytes, byType: count(w.included, 'type'), byReason: count(w.excluded, 'reason') },
      included: w.included.slice(0, limits.listed).map(({ rel, type, size }) => ({ rel, type, size })), excluded: w.excluded.slice(0, limits.listed),
      limits: { maxFiles: limits.maxFiles, maxFileBytes: limits.maxFileBytes, maxTotalBytes: limits.maxTotalBytes },
    } };
  }

  /** Is the folder's root still the same directory it was when Ty chose it? */
  function online(f) {
    try { const real = realpathSync(f.realPath); const st = statSync(real); return real === f.realPath && st.isDirectory() && String(st.dev) === f.dev && String(st.ino) === f.ino ? 'online' : 'replaced'; }
    catch { return 'offline'; }
  }
  const view = (f) => ({ id: f.id, label: f.label, path: f.realPath, state: f.state, consentedAt: f.consentedAt, policyRevision: f.policyRevision, lastScanAt: f.lastScanAt ?? null, availability: online(f) });
  const status = () => ({ phone: phone(), policyRevision: SHELF_POLICY_REVISION, folders: state.folders.map(view), limits: { maxFolders: limits.maxFolders, maxFiles: limits.maxFiles, maxFileBytes: limits.maxFileBytes, maxTotalBytes: limits.maxTotalBytes }, loadError });

  async function add(body) {
    if (loadError) return { code: 409, body: { error: loadError } };
    const r = resolveFolder(body?.path);
    if (r.error) return { code: 400, body: { error: r.error, reason: r.code ?? 'invalid' } };
    const vr = await volumeRefusal(r.real, r.dev, { fresh: true }); if (vr) return vr;
    const w = walkShelf(r.real, limits);
    if (typeof body?.previewDigest !== 'string' || body.previewDigest !== digestOf(r.real, w)) return { code: 409, body: { error: 'The folder changed since the preview you saw. Preview it again before adding it.', reason: 'preview-stale' } };
    if (state.folders.some((f) => f.realPath === r.real)) return { code: 409, body: { error: 'That folder is already on your Shelf.', reason: 'duplicate' } };
    if (state.folders.some((f) => r.real.startsWith(f.realPath + sep) || f.realPath.startsWith(r.real + sep))) return { code: 409, body: { error: 'That folder is inside (or contains) a folder already on your Shelf. Choose one or the other.', reason: 'nested' } };
    if (state.folders.length >= limits.maxFolders) return { code: 409, body: { error: `The Shelf holds ${limits.maxFolders} folders in this build. Remove one first.`, reason: 'limit' } };
    const f = { id: `shf-${randomBytes(6).toString('hex')}`, label: basename(r.real), realPath: r.real, dev: r.dev, ino: r.ino, state: 'active', consentedAt: now(), policyRevision: SHELF_POLICY_REVISION, previewDigest: body.previewDigest, lastScanAt: null };
    state.folders.push(f); save();
    log(`[shelf] folder added (${w.included.length} files previewed)`);
    return { code: 200, body: { folder: view(f) } };
  }

  const folderFor = (id) => state.folders.find((f) => f.id === id);
  /** Consent and availability, checked on every scan and read. */
  function usable(id) {
    const f = folderFor(id);
    if (!f) return state.revoked.some((r) => r.id === id) ? { code: 410, body: { error: 'That folder was removed from your Shelf.', reason: 'revoked' } } : { code: 404, body: { error: 'No such Shelf folder.', reason: 'unknown' } };
    if (f.state === 'paused') return { code: 409, body: { error: 'That Shelf folder is paused.', reason: 'paused' } };
    const a = online(f);
    if (a !== 'online') return { code: 503, body: { error: a === 'offline' ? 'That Shelf folder isn’t available (its drive may be disconnected).' : 'That Shelf folder was replaced by a different folder; it isn’t read until you add it again.', reason: a } };
    return { f };
  }

  async function scan(id) {
    const u = usable(id); if (!u.f) return u;
    const vr = await volumeRefusal(u.f.realPath, u.f.dev); if (vr) return vr;
    const w = walkShelf(u.f.realPath, limits);
    u.f.lastScanAt = now(); save();
    return { code: 200, body: { id, scannedAt: u.f.lastScanAt, files: w.included, excluded: w.excluded, truncated: w.truncated } };
  }

  /** What a phone may be told of a folder: its documents, and its pictures when he has allowed them. TIA's own reading (`scan`) is not touched by that. */
  async function scanForPhone(id) {
    const u = usable(id); if (!u.f) return u;
    const vr = await volumeRefusal(u.f.realPath, u.f.dev); if (vr) return vr;
    const w = walkShelf(u.f.realPath, limits, { pictures: phone().pictures });
    return { code: 200, body: { id, files: [...w.included, ...(w.pictures ?? [])], truncated: w.truncated } };
  }
  /** Which files of a folder Spotlight finds his words in, as places inside it. The caller keeps only the ones `scanForPhone` lists. */
  async function searchForPhone(id, words) {
    if (!phone().spotlight) return { code: 403, body: { error: 'Searching with Spotlight is off.', reason: 'off' } };
    const u = usable(id); if (!u.f) return u;
    const vr = await volumeRefusal(u.f.realPath, u.f.dev); if (vr) return vr;
    const query = spotlightQuery(words); if (!query) return { code: 200, body: { id, rels: [] } };
    // macOS keeps a folder's name as it was made and finds it however it was typed; Spotlight answers with the name as it was made.
    let folder = u.f.realPath; try { folder = realpathSync.native(folder); } catch { /* as he chose it */ }
    let found; try { found = await spotlight(folder, query); } catch (e) { return { code: 503, body: { error: 'Spotlight did not answer.', reason: e?.code === 'not-here' ? 'not-here' : 'failed' } }; }
    const root = `${folder}${sep}`.normalize('NFC');
    return { code: 200, body: { id, rels: found.map((p) => String(p).normalize('NFC').replace(/^\/System\/Volumes\/Data(?=\/)/, '')).filter((p) => p.startsWith(root)).map((p) => p.slice(root.length)) } };
  }

  /** Read one file, re-checking containment at use time. Never follows a link; refuses anything the rules exclude. `forPhone`: a picture too, while he allows it. */
  async function read(id, relIn, { forPhone = false } = {}) {
    const u = usable(id); if (!u.f) return u;
    const vr = await volumeRefusal(u.f.realPath, u.f.dev); if (vr) return vr;
    const rel = typeof relIn === 'string' ? relIn : '';
    const refuse = (reason, error) => ({ code: reason === 'missing' ? 404 : 403, body: { error, reason } });
    if (!rel || rel.length > 4096 || rel.includes('\0') || isAbsolute(rel) || rel.includes('\\')) return refuse('outside', 'Not a path inside this Shelf folder.');
    const parts = rel.split('/');
    if (parts.some((p) => !p || p === '.' || p === '..')) return refuse('outside', 'Not a path inside this Shelf folder.');
    let abs = u.f.realPath;
    for (let i = 0; i < parts.length; i++) {
      abs = join(abs, parts[i]);
      let st; try { st = lstatSync(abs); } catch { return refuse('missing', 'That file is no longer there.'); }
      if (st.isSymbolicLink()) return refuse('symlink', 'That path is a link now; links are never followed.');
      const last = i === parts.length - 1;
      const c = classifyName(parts[i], { dir: !last, pictures: forPhone && phone().pictures });
      if (!c.ok) return refuse('excluded', `That ${last ? 'file' : 'folder'} is left out (${EXCLUSION_REASONS[c.reason]}).`);
      if (!last && !st.isDirectory()) return refuse('missing', 'That file is no longer there.');
      if (last && !st.isFile()) return refuse('excluded', 'Not a regular file.');
    }
    let real; try { real = realpathSync(abs); } catch { return refuse('missing', 'That file is no longer there.'); }
    if (!real.startsWith(u.f.realPath + sep)) return refuse('outside', 'That file is outside this Shelf folder.');
    let fd;
    try { fd = openSync(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)); }
    catch (e) { return e?.code === 'ELOOP' ? refuse('symlink', 'That path is a link now; links are never followed.') : refuse('missing', 'That file can’t be opened.'); }
    try {
      const st = fstatSync(fd);
      if (!st.isFile()) return refuse('excluded', 'Not a regular file.');
      /* The path could have been swapped between the checks and the open: what was opened must still be the file at a real
         path inside the folder. */
      let again; try { again = realpathSync(abs); } catch { return refuse('missing', 'That file is no longer there.'); }
      const now2 = (() => { try { return lstatSync(again); } catch { return null; } })();
      if (!again.startsWith(u.f.realPath + sep) || !now2 || String(now2.ino) !== String(st.ino) || String(now2.dev) !== String(st.dev)) return refuse('outside', 'That file changed while it was being opened; it was not read.');
      if (st.size > limits.maxFileBytes) return refuse('too-large', 'That file is larger than the per-file limit.');
      const buf = Buffer.alloc(st.size); let off = 0;
      while (off < st.size) { const n = readSync(fd, buf, off, st.size - off, off); if (!n) break; off += n; }
      const bytes = buf.subarray(0, off);
      return { code: 200, body: { id, rel, size: off, mtimeMs: Math.floor(st.mtimeMs), ino: String(st.ino), dev: String(st.dev), sha256: createHash('sha256').update(bytes).digest('hex'), base64: bytes.toString('base64') } };
    } finally { closeSync(fd); }
  }

  function setState(id, next) {
    const f = folderFor(id); if (!f) return { code: 404, body: { error: 'No such Shelf folder.' } };
    f.state = next; save(); return { code: 200, body: { folder: view(f) } };
  }
  function revoke(id) {
    const f = folderFor(id); if (!f) return { code: 404, body: { error: 'No such Shelf folder.' } };
    state.folders = state.folders.filter((x) => x.id !== id);
    state.revoked = [...state.revoked.filter((r) => r.id !== id), { id, at: now() }].slice(-50);
    save(); log('[shelf] folder removed');
    return { code: 200, body: { ok: true, id } };
  }

  async function handleLocal(url, req, json, readBody) {
    if (!url.pathname.startsWith('/tai/shelf')) return false;
    const p = url.pathname.slice('/tai/shelf'.length).replace(/^\//, ''), get = req.method === 'GET';
    if (get && p === 'status') { json(200, status()); return true; }
    if (req.method !== 'POST') { json(405, { error: 'POST required.' }); return true; }
    const b = await readBody(req); if (b.error) { json(400, { error: 'Bad or oversized request.' }); return true; }
    const body = b.body ?? {};
    const out = p === 'preview' ? await preview(body.path) : p === 'add' ? await add(body) : p === 'scan' ? await scan(body.id) : p === 'read' ? await read(body.id, body.rel)
      : p === 'phone' ? setPhone(body) : p === 'pause' ? setState(body.id, 'paused') : p === 'resume' ? setState(body.id, 'active') : p === 'revoke' ? revoke(body.id) : { code: 404, body: { error: 'unknown shelf route' } };
    json(out.code, out.body); return true;
  }
  return { handleLocal, status, preview, add, scan, read, revoke, phone, setPhone, scanForPhone, searchForPhone, pause: (id) => setState(id, 'paused'), resume: (id) => setState(id, 'active'), _state: () => state };
}
