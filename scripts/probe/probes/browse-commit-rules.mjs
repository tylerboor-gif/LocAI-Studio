// v6.8.7.1 browse-b: each Commit rule refuses on its fixture, judged on what the REAL LocAI Browser observed (WebKit),
// with the app's own rule file (src/utils/tai/browser/commitRules.ts, bundled at run time like shelf-relevance), and the
// search form stays Interact. Loopback fixture pages only. Nothing is pressed.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from './browse-lib.mjs';
export const EXPECT = Object.freeze([
  ['login', /^Password/, 'type', 'commit'], ['login', /^Code/, 'type', 'commit'], ['login', /^Card number/, 'type', 'commit'], ['login', /Upload/, 'press', 'commit'],
  ['login', /^Sign in$/, 'press', 'commit'], ['login', /^Create account$/, 'press', 'commit'], ['form-post', /^Continue$/, 'press', 'commit'],
  ['parking', /^Pay and reserve$/, 'press', 'commit'], ['parking', /^Number plate/, 'type', 'interact'], ['form-get', /^Search$/, 'press', 'interact'], ['form-get', /^Search this site/, 'type', 'interact'],
]);
async function rules(root) {
  const esbuild = await import('esbuild');
  const dir = mkdtempSync(join(tmpdir(), 'locai-commit-rules-')), out = join(dir, 'rules.mjs');
  try { await esbuild.build({ entryPoints: [join(root, 'src/utils/tai/browser/commitRules.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent' }); return await import(pathToFileURL(out).href); }
  finally { setTimeout(() => rmSync(dir, { recursive: true, force: true }), 1000).unref?.(); }
}
export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const { classifyStep } = await rules(ctx.root);
  return withBrowser(ctx, async ({ call, fixtures, taskId }) => {
    const metrics = { checked: 0, matched: 0 }, detail = {};
    let n = 0;
    for (const [page, re, kind, want] of EXPECT) {
      ctx.event?.(`observing ${page}`);
      await call('open', { url: fixtures.url(page), taskId });
      const o = await call('observe');
      const el = o.ok ? o.result.elements.find(e => re.test(e.name)) : null;
      metrics.checked++;
      const got = el ? classifyStep(el, kind).tier : 'missing';
      if (got === want) metrics.matched++; else { n++; detail[`miss${n}`] = `${page} ${re.source} ${kind}: ${got} (want ${want})`; }
    }
    return metrics.matched === metrics.checked ? { status: 'pass', code: 'OK', metrics } : { status: 'fail', code: 'RULE_MISMATCH', metrics, detail };
  });
}
