#!/usr/bin/env node
// plan-check.mjs (v6.8.7.5 Gate 7 corrective 3): a free check before a planning call is paid for.
//
//   node scripts/hub/plan-check.mjs --copy <folder> --issue <file.md> --lead gemini:gemini-3.8-flash-lite
//
// Assembles the planning request the Hub would send for a repository job on that folder and that issue text, with the
// app's own code, and prints its size in tokens and its estimate for the named Lead model. No network. Nothing is sent.
//
//   --copy <folder>      the staged copy, or any checkout of the repository (default: this repository)
//   --issue <file>       the issue text; its first line is the title ("-" reads standard input)
//   --title / --body     the issue given inline instead of --issue
//   --lead <provider:model>     the Lead (providers: anthropic, gpt, gemini, xai, kimi, deepseek, zai, alibaba)
//   --builder <provider:model>  the member that writes (default: the Lead's model)
//   --ceiling <usd>      the job's ceiling (default 2)
//   --json               print numbers as JSON        --print   also print the whole request
import { build } from 'esbuild';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url)), repo = resolve(here, '../..');
const fail = m => { console.error(`plan-check: ${m}`); process.exit(2); };

export function parseArgs(argv) {
  const o = { flags: new Set() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json' || a === '--print') o.flags.add(a.slice(2));
    else if (a.startsWith('--') && i + 1 < argv.length) o[a.slice(2)] = argv[++i];
    else return { error: `unknown argument ${a}` };
  }
  return o;
}
const pair = (s, what) => { const i = String(s ?? '').indexOf(':'); if (i < 1 || i === s.length - 1) fail(`${what} must be provider:model, for example gemini:gemini-3.8-flash-lite`); return { provider: s.slice(0, i), model: s.slice(i + 1) }; };

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.error) fail(o.error);
  if (!o.lead) fail('name the Lead model with --lead provider:model');
  const copy = resolve(o.copy ?? repo);
  if (!existsSync(copy) || !statSync(copy).isDirectory()) fail(`no folder at ${copy}`);
  let title = o.title ?? '', body = o.body ?? '';
  if (o.issue) { const text = readFileSync(o.issue === '-' ? 0 : o.issue, 'utf8'); const nl = text.indexOf('\n'); title = (nl < 0 ? text : text.slice(0, nl)).replace(/^#+\s*/, '').trim(); body = nl < 0 ? '' : text.slice(nl + 1).trim(); }
  if (!title.trim()) fail('give the issue with --issue <file> or --title "..." [--body "..."]');
  const ceilingUsd = o.ceiling == null ? 2 : Number(o.ceiling);
  if (!(ceilingUsd >= 0)) fail('--ceiling must be a number of dollars');
  const input = { copy, title, body, ...pair(o.lead, '--lead'), ...(o.builder ? { builder: pair(o.builder, '--builder') } : {}), ceilingUsd, print: o.flags.has('print') };

  const dir = mkdtempSync(join(tmpdir(), 'locai-plan-check-'));
  try {
    const outfile = join(dir, 'plan-check.mjs');
    await build({
      entryPoints: [join(here, 'planCheckEntry.ts')], outfile, bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', logLevel: 'error',
      loader: { '.css': 'empty', '.woff': 'empty', '.woff2': 'empty', '.ttf': 'empty' }, define: { 'import.meta.env': '{}' },
      plugins: [{ name: 'url-assets', setup(ctx) { ctx.onResolve({ filter: /\?url$/ }, a => ({ path: a.path, namespace: 'url-asset' })); ctx.onLoad({ filter: /.*/, namespace: 'url-asset' }, () => ({ contents: 'export default "about:blank";', loader: 'js' })); } }],
      banner: { js: "import { createRequire as __locaiCreateRequire } from 'node:module'; const require = __locaiCreateRequire(import.meta.url);" },
    });
    const r = spawnSync(process.execPath, [outfile], { cwd: repo, stdio: 'inherit', env: { ...process.env, LOCAI_PLAN_CHECK: JSON.stringify(input), LOCAI_PLAN_CHECK_JSON: o.flags.has('json') ? '1' : '0' } });
    process.exitCode = r.status ?? 1;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
