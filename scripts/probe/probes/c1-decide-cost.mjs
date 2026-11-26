// v6.8.8.2 Gate C (C1): what the routing decision's newer parts cost, measured on Ty's Mac (house rule 15). The check-up's
// decision takes about 1.17 s against about 0.98 s on 11-13, and real turns 1.3–1.7 s. Four variants of the live decision
// (the app's own schema and instructions, bundled from src/utils/tai/router/intents.ts), the same quick routing questions
// each, through LocAI Senses' `decide` as a turn asks it:
//   today       the schema as sent with the Desk Lab off (about_ty last)
//   no-about    the same without v6.8.8's about_ty field
//   desk-scan   the Desk Lab's field added with its four choices (v6.8.8.1's scan included), as sent while it runs
//   desk-noscan the Desk Lab's field with three choices (no scan)
// Per variant: the instructions-plus-schema characters (as `decisionParts.instructionChars` counts what the model reads),
// the model's median and p90 milliseconds, and how many decisions came back. Numbers only; the questions are the check-up
// dataset's own (r01, r06, … r61), never Ty's words. About 13 × 4 × 2 = 104 decisions, roughly two minutes, no spend.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundleApp, senses, appleReady } from './pickup-lib.mjs';

// v6.8.8.2 Gate F (F1): continues-topic, today's schema with router v7's continues_topic field (sent only with an exchange).
export const VARIANTS = Object.freeze(['today', 'no-about', 'short-about', 'desk-scan', 'desk-noscan', 'continues-topic']);
/** A shorter about_ty description to measure beside today's (a candidate only: adopting it also needs afm3-about-ty's
 *  accuracy on it). */
export const SHORT_ABOUT_DESCRIPTION = 'True if the question is about Ty or his own things, people, plans or what he told you.';
export const SAMPLES = 2;
export const appCode = (root) => bundleApp(root, "export { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, DESK_LOOK_FIELD, ABOUT_TY_FIELD, CONTINUES_TOPIC_FIELD } from './src/utils/tai/router/intents';", 'c1-decide');

/** The four schemas. Pure given the app's router. */
export function variants(m) {
  const base = m.ROUTER_SCHEMA.fields, noAbout = base.filter(f => f.name !== m.ABOUT_TY_FIELD.name);
  const desk = m.DESK_LOOK_FIELD, noScan = { ...desk, choices: desk.choices.filter(c => c !== 'scan'), description: desk.description.replace(/ scan: [^.]*\./, '') };
  const shortAbout = base.map(f => (f.name === m.ABOUT_TY_FIELD.name ? { ...f, description: SHORT_ABOUT_DESCRIPTION } : f));
  const schema = (fields) => ({ name: m.ROUTER_SCHEMA.name, fields: fields.map(f => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) });
  return { today: schema(base), 'no-about': schema(noAbout), 'short-about': schema(shortAbout), 'desk-scan': schema([...base, desk]), 'desk-noscan': schema([...base, noScan]), 'continues-topic': schema([...base, m.CONTINUES_TOPIC_FIELD]) };
}
export const charsOf = (instructions, schema) => instructions.length + JSON.stringify(schema).length;
const median = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return -1; const k = v.length >> 1; return Math.round(v.length % 2 ? v[k] : (v[k - 1] + v[k]) / 2); };
const p90 = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? Math.round(v[Math.min(v.length - 1, Math.ceil(v.length * 0.9) - 1)]) : -1; };

/** The receipt's metrics from the measured rows. Pure. */
export function costMetrics(rows, chars) {
  const m = {};
  for (const v of VARIANTS) {
    const mine = rows.filter(r => r.variant === v), ms = mine.filter(r => r.ok).map(r => r.ms);
    const key = v.replace(/-(\w)/g, (_, c) => c.toUpperCase());
    m[`${key}Chars`] = chars[v]; m[`${key}MedianMs`] = median(ms); m[`${key}P90Ms`] = p90(ms); m[`${key}Ok`] = ms.length; m[`${key}Asked`] = mine.length;
  }
  if (m.todayMedianMs >= 0 && m.noAboutMedianMs >= 0) m.aboutTyCostMs = m.todayMedianMs - m.noAboutMedianMs;
  if (m.todayMedianMs >= 0 && m.shortAboutMedianMs >= 0) m.shortAboutSavesMs = m.todayMedianMs - m.shortAboutMedianMs;
  if (m.deskScanMedianMs >= 0 && m.deskNoscanMedianMs >= 0) m.scanChoiceCostMs = m.deskScanMedianMs - m.deskNoscanMedianMs;
  if (m.deskScanMedianMs >= 0 && m.todayMedianMs >= 0) m.deskFieldCostMs = m.deskScanMedianMs - m.todayMedianMs;
  if (m.continuesTopicMedianMs >= 0 && m.todayMedianMs >= 0) m.continuesTopicCostMs = m.continuesTopicMedianMs - m.todayMedianMs;   // Gate F (F1)
  return m;
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  const ds = JSON.parse(readFileSync(join(ctx.root, 'scripts/tai-native/evals/datasets/routing-accuracy.json'), 'utf8'));
  const questions = ds.quick.map(id => ds.samples.find(s => s.id === id)?.text).filter(Boolean);
  const schemas = variants(m), chars = Object.fromEntries(VARIANTS.map(v => [v, charsOf(m.ROUTER_INSTRUCTIONS, schemas[v])]));
  const rows = [];
  // Interleaved (each question asks every variant in turn), so drift on the Mac falls on all four alike.
  for (let s = 0; s < (ctx.samples ?? SAMPLES); s++) for (const q of questions) for (const v of VARIANTS) {
    ctx.event?.(`sample ${s + 1}: ${v}`);
    const r = await senses(ctx, 'appleModel', 'decide', { prompt: q, instructions: m.ROUTER_INSTRUCTIONS, schema: schemas[v], temperature: 0 }, { deadlineMs: 15000 });
    rows.push({ variant: v, ok: r.ok, ms: r.ok ? Number(r.result?.ms ?? r.totalMs) : NaN });
  }
  const metrics = costMetrics(rows, chars);
  const failed = rows.filter(r => !r.ok).length;
  return { status: failed > rows.length / 4 ? 'fail' : 'pass', code: failed > rows.length / 4 ? 'DECISIONS_FAILED' : 'MEASURED', metrics: { questions: questions.length, ...metrics } };
}
