// ── LocAI Studio — Windows dev launcher (UI only) ───────────────────────────
//
// `npm run dev` runs scripts/dev-local.mjs, which is macOS-only and will not
// even start on Windows: it spawns `npx` with `shell: false` (Windows needs
// `npx.cmd`, so that throws ENOENT before anything else runs), it launches
// backends via `./webui.sh` and `start-forge.command`, and it shuts them down
// with a negative-PID process-group kill that has no Windows equivalent.
//
// This launcher is deliberately NOT a port of that. It starts the UI and
// nothing else, because that is the whole Windows story today:
//
//   * All four cloud spaces (xAI, GPT, Gemini, Kimi), Compare, Roundtable,
//     Projects, the Gallery and the archive work exactly as they do on macOS.
//     They are browser features; the operating system underneath is irrelevant.
//   * Forge and unComfy are LOCAL backends. They run on Windows perfectly well,
//     but you start them yourself with their own .bat files. The app then
//     connects over HTTP to 127.0.0.1 and never touches your filesystem — so
//     nothing here needs to know where they live.
//   * With neither installed, the app boots normally and marks Forge and
//     unComfy "offline" in the sidebar. Nothing is locked or broken.
//
// If you later want one-command backend startup on Windows, that is a real
// piece of work (process groups, taskkill, .bat discovery) and it should be
// written by someone who can test it on Windows. This file will not pretend.
//
// Run it with:  npm run dev:win

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bold = (t) => `\x1b[1m${t}\x1b[0m`;
const dim = (t) => `\x1b[2m${t}\x1b[0m`;

// Resolve Vite's own binary rather than shelling out to `npx`. This sidesteps
// the .cmd resolution problem entirely, works identically on every platform,
// and does not depend on a shell being present or on PATH being sane.
function viteBin() {
  // The direct path first: Vite's package.json "exports" map does not expose
  // ./bin/vite.js, so require.resolve() on that subpath throws
  // ERR_PACKAGE_PATH_NOT_EXPORTED even when the file is right there. Checked,
  // not assumed — this is what actually happens on Vite 6.
  const direct = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  if (existsSync(direct)) return direct;
  // Fallback for a hoisted or linked install: resolve the package entry point
  // (which IS exported) and walk to the bin beside it.
  try {
    const require = createRequire(join(root, 'package.json'));
    const pkg = require.resolve('vite/package.json');
    const alt = join(dirname(pkg), 'bin', 'vite.js');
    return existsSync(alt) ? alt : null;
  } catch {
    return null;
  }
}

function main() {
  console.log(bold('\nLocAI Studio — Windows dev launcher'));

  if (!existsSync(join(root, 'node_modules'))) {
    console.log(bold('\n[setup] Dependencies are not installed.'));
    console.log(dim('  Run this first, from this folder:'));
    console.log('\n    npm ci --ignore-scripts\n');
    process.exit(1);
  }

  const bin = viteBin();
  if (!bin) {
    console.log(bold('\n[error] Could not find Vite in node_modules.'));
    console.log(dim('  Try: npm ci --ignore-scripts'));
    process.exit(1);
  }

  console.log(dim('  Starting the UI only. Local backends are not launched on Windows —'));
  console.log(dim('  start ComfyUI or Forge yourself if you use them, then press Reconnect'));
  console.log(dim('  on that space\'s Backend tab. Cloud providers need nothing extra.\n'));
  console.log(dim('  When Vite prints a Local URL, open it in your browser.'));
  console.log(dim('  Keep this window open — closing it stops the app. Ctrl-C to quit.\n'));

  const child = spawn(process.execPath, [bin], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });

  const stop = () => { try { child.kill(); } catch { /* already gone */ } };
  process.on('SIGINT', () => { stop(); process.exit(0); });
  process.on('SIGTERM', () => { stop(); process.exit(0); });
  child.on('exit', (code) => process.exit(code ?? 0));
  child.on('error', (err) => {
    console.log(bold('\n[error] Could not start Vite.'));
    console.log(dim(`  ${err.message}`));
    process.exit(1);
  });
}

main();
