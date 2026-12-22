// v6.8.7.1 ci stage: the production build (`npm run build`: design rules, then the local build) without its typecheck, which
// ci-typecheck ran on the same tree just before (it stops the stage when it fails). On failure the
// receipt carries the first error line, the last line and up to 8 error lines.
import { commandDetail, runCommand } from './ci-lib.mjs';

export async function run(ctx) {
  ctx.event?.('npm run build started');
  const r = await runCommand('npm', ['run', '--silent', 'build', '--', '--typechecked'], { cwd: ctx.root, timeoutMs: 1200000, onLine: l => ctx.event?.(`build: ${l}`) });
  const metrics = { ms: r.ms };
  if (r.code === 0) return { status: 'pass', code: 'OK', metrics };
  const detail = commandDetail(r);
  String(r.output).split('\n').map(l => l.trim()).filter(l => /error|✘|violation/i.test(l)).slice(0, 8).forEach((l, i) => { detail[`errorLine${i + 1}`] = l; });
  return { status: 'fail', code: r.timedOut ? 'TIMEOUT' : `EXIT_${r.code}`, metrics, detail };
}
