// ── scripts/tai-native/toolchain.mjs (v6.8.7.2 D5) — which Swift toolchain runs TAI's check-ups ──
//
// Apple's Evaluations framework ships with Xcode, not with the Command Line Tools. When `xcode-select` points at the
// Command Line Tools and an Xcode is installed in /Applications, LocAI runs `swift` with that Xcode's developer
// directory for its own commands only (DEVELOPER_DIR in the child's environment). It never runs `xcode-select -s`
// (that changes the Mac for every app and needs an administrator), and an owner-set DEVELOPER_DIR always wins.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

export function chooseDeveloperDir({ env = process.env, platform = process.platform, selected = null, apps = null } = {}) {
  if (platform !== 'darwin') return { developerDir: null, basis: 'not-macos' };
  if (env.DEVELOPER_DIR) return { developerDir: env.DEVELOPER_DIR, basis: 'owner-set' };
  let sel = selected;
  if (sel == null) { try { sel = execFileSync('xcode-select', ['-p'], { encoding: 'utf8', timeout: 5000 }).trim(); } catch { sel = ''; } }
  if (sel && !/CommandLineTools/.test(sel)) return { developerDir: null, basis: 'xcode-selected', selected: sel };
  let list = apps;
  if (list == null) { try { list = readdirSync('/Applications').filter((n) => /^Xcode.*\.app$/.test(n)).sort(); } catch { list = []; } }
  // Prefer the plain Xcode.app over betas when both are installed.
  const app = list.includes('Xcode.app') ? 'Xcode.app' : list[0];
  if (!app) return { developerDir: null, basis: 'command-line-tools-only', selected: sel };
  return { developerDir: `/Applications/${app}/Contents/Developer`, basis: 'installed-xcode', selected: sel };
}

/** The environment for a `swift` child: the parent's, plus DEVELOPER_DIR when an installed Xcode should be used. */
export function swiftEnv(extra = {}, opts = {}) {
  const c = chooseDeveloperDir(opts);
  return { ...(opts.env ?? process.env), ...(c.developerDir ? { DEVELOPER_DIR: c.developerDir } : {}), ...extra };
}
