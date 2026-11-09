// Probe (v6.8.6.6 Gate 3c, ready-b): the Shelf's synthetic relevance set (src/utils/knowing/shelfRelevance.ts) ranked with
// Apple's REAL sentence vectors from the running LocAI (/tai/knowing/embed: LocAI Senses, under Ty's Language switch).
// Reports hit rates for words only and hybrid side by side, per kind (meaning, exact, similar, no-answer), and the
// similarity of the right answers vs the best no-answer passage, so the meaning threshold can be set from real numbers.
// Synthetic sentences only; nothing of Ty's Shelf is read. Numbers only (house rule 1).
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { launcher } from './launcher-client.mjs';

export async function run(ctx, { bundle = defaultBundle } = {}) {
  const ping = await launcher(ctx, '/tai/knowing/embed', { sentences: ['Probe check.'], purpose: 'query' });
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (ping.status === 403) return { status: 'not-run', code: 'LANGUAGE_OFF' };
  if (!ping.ok) return { status: 'fail', code: `EMBED_${String(ping.body?.code ?? ping.status).toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 24)}` };
  let mod; try { mod = await bundle(ctx.root ?? process.cwd()); } catch { return { status: 'fail', code: 'BUNDLE_FAILED' }; }
  const embed = async (texts) => { const r = await launcher(ctx, '/tai/knowing/embed', { sentences: texts, purpose: 'index' }, 60_000); if (!r.ok) throw new Error(String(r.status)); return r.body; };
  const rep = await mod.evaluateRelevance(embed);
  const sweep = await mod.sweepThresholds(embed).catch(() => null);   // v6.8.6.6 corrective: one embedding pass, ranked at each threshold
  const k = (s, kind) => s.byKind[kind].hits;
  const h = rep.hybrid;
  const metrics = {
    questions: rep.words.total, wordsHits: rep.words.hits, ...(h ? { hybridHits: h.hits } : {}),
    wordsMeaning: k(rep.words, 'meaning'), wordsExact: k(rep.words, 'exact'), wordsSimilar: k(rep.words, 'similar'), wordsNoAnswer: k(rep.words, 'no-answer'),
    ...(h ? { hybridMeaning: k(h, 'meaning'), hybridExact: k(h, 'exact'), hybridSimilar: k(h, 'similar'), hybridNoAnswer: k(h, 'no-answer') } : {}),
    ...(typeof rep.similarity.answeredP50 === 'number' ? { answeredSimilarityP50: rep.similarity.answeredP50 } : {}),
    ...(typeof rep.similarity.noAnswerMax === 'number' ? { noAnswerSimilarityMax: rep.similarity.noAnswerMax } : {}),
    meaningThreshold: mod.SHELF_MIN_SIMILARITY,
    ...(sweep ? { sweepBestPct: sweep.best === null ? 0 : Math.round(sweep.best * 100), ...Object.fromEntries(sweep.rows.flatMap(r => { const t = String(Math.round(r.threshold * 100)); return [[`t${t}Hits`, r.hits], [`t${t}Meaning`, r.meaning], [`t${t}FalsePos`, r.falsePositives]]; })) } : {}),
  };
  if (!h) return { status: 'fail', code: 'MODEL_CHANGED_MID_RUN', metrics };
  // Pass: hybrid never loses an exact match or a no-answer, and finds at least one meaning-only answer words cannot.
  const ok = k(h, 'exact') === h.byKind.exact.total && k(h, 'no-answer') === h.byKind['no-answer'].total && k(h, 'meaning') > k(rep.words, 'meaning');
  return { status: ok ? 'pass' : 'fail', code: ok ? 'OK' : 'RELEVANCE_BELOW_BAR', metrics };
}

/** esbuild (a dev dependency) bundles the TypeScript relevance module so the probe ranks with the app's own code. */
async function defaultBundle(root) {
  const esbuild = await import('esbuild');
  const dir = mkdtempSync(join(tmpdir(), 'locai-probe-relevance-')), out = join(dir, 'relevance.mjs');
  try {
    await esbuild.build({ entryPoints: [join(root, 'src/utils/knowing/shelfRelevance.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent' });
    return await import(pathToFileURL(out).href);
  } finally { /* removed after import */ setTimeout(() => rmSync(dir, { recursive: true, force: true }), 1000).unref?.(); }
}
