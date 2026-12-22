// v6.8.8.11 session 1: the Python the tests use on the sandbox Mac, built once and kept between runs.
//
//   node scripts/ci-python.mjs        puts the environment's bin folder first on PATH for the job's later steps
//
// The tests start `python3` from PATH and need the packages in ci-python-requirements.txt. Every run used to build a new
// environment and install them again. Now one environment lives in ~/.locai-ci/python/<key>, where the key is the hash of
// the pinned list, so a changed pin gets a new one and the old one is removed. A kept environment is used only after its
// own Python has imported every package and read back its pinned version: one that is half built, or whose Python was
// upgraded or removed, fails that check and is built again.
//
// The first installed Python, newest stable first, that installs every pin from ready-made wheels is used; nothing is
// compiled (run 43265247548: the sandbox Mac's own `python3` is a pre-release with no ready-made Pillow).
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REQUIREMENTS = join(dirname(fileURLToPath(import.meta.url)), 'ci-python-requirements.txt');
export const CANDIDATES = Object.freeze(['python3.13', 'python3.12', 'python3.11', 'python3.10', '/usr/bin/python3', 'python3']);
/** What each pinned package is imported as. `PIL._imaging` is Pillow's compiled part, so a wheel for another Python fails. */
export const IMPORTS = Object.freeze({ Pillow: 'PIL._imaging', 'python-docx': 'docx', 'python-pptx': 'pptx', openpyxl: 'openpyxl' });

/** [{ name, version }] from the requirements text. Every line is an exact pin with a known import, or this throws. */
export function pinsOf(text) {
  return String(text).split('\n').map(l => l.replace(/#.*$/, '').trim()).filter(Boolean).map(l => {
    const m = /^([A-Za-z0-9._-]+)==([A-Za-z0-9.]+)$/.exec(l);
    if (!m) throw new Error(`ci-python-requirements.txt: "${l}" is not an exact pin (name==version)`);
    if (!IMPORTS[m[1]]) throw new Error(`ci-python-requirements.txt: ${m[1]} has no import name in ci-python.mjs (IMPORTS)`);
    return { name: m[1], version: m[2] };
  });
}
/** The environment's folder name: the pins and nothing else, so a comment does not rebuild it. */
export const envKey = (pins) => createHash('sha256').update(pins.map(p => `${p.name}==${p.version}`).sort().join('\n')).digest('hex').slice(0, 16);
/** The Python program that proves an environment: every package imports and is at its pinned version. */
export const checkSource = (pins) => ['import importlib, importlib.metadata as m, sys',
  ...pins.map(p => `importlib.import_module(${JSON.stringify(IMPORTS[p.name])}); assert m.version(${JSON.stringify(p.name)}) == ${JSON.stringify(p.version)}`),
  'print(sys.version.split()[0])'].join('\n');

const defaultRun = (file, args) => { const r = spawnSync(file, args, { encoding: 'utf8' }); return { ok: r.status === 0, out: String(r.stdout ?? '').trim(), err: String(r.stderr ?? r.error?.message ?? '').trim() }; };

/**
 * The environment for these pins, reused when it still proves itself, else built.
 * @returns {{ bin: string, reused: boolean, version: string } | null} null when no installed Python can host the pins
 */
export function ensurePython({ home = join(homedir(), '.locai-ci', 'python'), requirements = REQUIREMENTS, candidates = CANDIDATES, run = defaultRun, log = console.log } = {}) {
  const pins = pinsOf(readFileSync(requirements, 'utf8')), dir = join(home, envKey(pins)), bin = join(dir, 'bin'), python = join(bin, 'python');
  const proven = () => { const r = run(python, ['-c', checkSource(pins)]); return r.ok ? { bin, version: r.out } : null; };
  if (existsSync(dir)) {
    const kept = proven();
    if (kept) { log(`Python ${kept.version} reused from ${dir}`); return { ...kept, reused: true }; }
    log(`${dir} no longer has every pinned package; building it again`);
  }
  mkdirSync(home, { recursive: true });
  for (const py of candidates) {
    if (!run(py, ['--version']).ok) continue;
    rmSync(dir, { recursive: true, force: true });
    if (!run(py, ['-m', 'venv', dir]).ok) { log(`${py}: cannot make a virtual environment; trying the next Python`); continue; }
    const install = run(python, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '--only-binary=:all:', '-r', requirements]);
    const built = install.ok ? proven() : null;
    if (built) {
      for (const old of readdirSync(home)) if (join(home, old) !== dir) rmSync(join(home, old), { recursive: true, force: true });   // an older list's environment
      log(`Python ${built.version} built in ${dir} from ${py}`);
      return { ...built, reused: false };
    }
    log(`${py}: the pinned packages could not be installed ready-made; trying the next Python${install.err ? ` (${install.err.split('\n').pop().slice(0, 200)})` : ''}`);
  }
  rmSync(dir, { recursive: true, force: true });
  return null;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const env = ensurePython();
  if (!env) { console.log('::error::No installed Python has ready-made wheels for scripts/ci-python-requirements.txt (the Qwen-fixture and document tests need them)'); process.exit(1); }
  if (process.env.GITHUB_PATH) appendFileSync(process.env.GITHUB_PATH, `${env.bin}\n`);
  else console.log(`PATH=${env.bin}${delimiter}$PATH`);
}
