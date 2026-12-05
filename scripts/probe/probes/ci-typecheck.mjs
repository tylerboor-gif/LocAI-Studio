// v6.8.7.1 ci stage: TypeScript project typecheck (`tsc -b`). On failure the receipt names each error: file, line,
// TS code and message, plus the error count. v6.8.8.5 session 2 (Gate R, R1): every error up to TSC_ERRORS_SHOWN (40), not
// only the first: a Hub repair is given these lines in CI's words.
import { join } from 'node:path';
import { commandDetail, runCommand, tscErrors } from './ci-lib.mjs';

/** How many errors the receipt names (the receipt's detail map holds 48 entries; four are the command's own). */
export const TSC_ERRORS_SHOWN = 40;

export async function run(ctx) {
  ctx.event?.('tsc -b started');
  const r = await runCommand(process.execPath, [join(ctx.root, 'node_modules', 'typescript', 'bin', 'tsc'), '-b', '--pretty', 'false'], { cwd: ctx.root, timeoutMs: 900000 });
  const errs = tscErrors(r.output);
  const metrics = { errors: errs.length, errorsShown: Math.min(errs.length, TSC_ERRORS_SHOWN), filesWithErrors: new Set(errs.map(e => e.file)).size, ms: r.ms };
  if (r.code === 0) return { status: 'pass', code: 'OK', metrics };
  const detail = commandDetail(r);
  errs.slice(0, TSC_ERRORS_SHOWN).forEach((e, i) => { detail[`error${i + 1}`] = `${e.file}:${e.line} ${e.code} ${e.message}`; });
  if (r.timedOut) return { status: 'fail', code: 'TIMEOUT', metrics, detail };
  return { status: 'fail', code: errs.length ? `TS_ERRORS` : `EXIT_${r.code}`, metrics, detail };
}
