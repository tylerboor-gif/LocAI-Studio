// v6.8.8.3 corrective G1, stage `route-1` (for G4; house rule 15: the numbers decide the routing fix). The full check-up's
// routing (the base router, no lessons) went 47 (11-24), 43 (11-27), 41 of 61 (11-28), the misses coming back as intent
// `unknown`. v6.8.8.2 added `request` and `continues_topic` to the decision and the sleep pass's lessons to its
// instructions. This stage decides all 61 routing cases of the check-up dataset (scripts/tai-native/evals/datasets/
// routing-accuracy.json; never Ty's words) under five variants, interleaved, twice each, on device only (Apple's model
// through LocAI Senses' `decide`, as a turn asks it; no private-cloud call):
//   a  today: the app's schema plus continues_topic (8 fields), the instructions as a turn sends them (with the lessons)
//   b  without request
//   c  without continues_topic
//   d  without both
//   e  without both, and the instructions without the lessons (the pre-.2 instructions, 186 characters)
// Per variant: cases right on both samples (of 61), decisions right (of 122), decisions answered `unknown`, the median and
// p90 ms, the instructions' characters and fields, and the ids missed as two bitmasks (a passing receipt carries numbers
// only: `aMissLo` bit i is r(i+1) for r01–r31, `aMissHi` bit i is r(i+32) for r32–r61; `missedIds` decodes them). About
// 610 decisions, roughly 13 minutes, no spend.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';
import { launcher } from './launcher-client.mjs';

export const ROUTE1_VARIANTS = Object.freeze(['a', 'b', 'c', 'd', 'e']);
export const ROUTE1_SAMPLES = 2;
/** Seconds per on-device decision, from the check-up's median (1,377 ms) and the probe's own overhead. */
export const SECONDS_PER_DECISION = 1.3;
export const appCode = (root) => bundleApp(root, "export { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, REQUEST_FIELD, CONTINUES_TOPIC_FIELD, TURN_FACTS_INSTRUCTIONS, turnFactsSchema, decisionPrompt } from './src/utils/tai/router/intents';", 'route1');

/* v6.8.8.6 session 4 (S2): the dataset's `requestSamples` ("keep going" after her offer, a real "hang on, wait") are asked
   with the app's own turn-facts call (TURN_FACTS_INSTRUCTIONS, turnFactsSchema, decisionPrompt with the exchange), on
   device, ROUTE1_SAMPLES times each, after the 61 intent cases. They do not change the intent counts. A case is right when
   every sample's request is one of its allowed values. Pure. */
export function route1RequestMetrics(rows, samples) {
  const ok = new Map(samples.map((c) => [c.id, c.request]));
  const right = (r) => r.ok && (ok.get(r.id) ?? []).includes(r.request);
  const missed = samples.filter((c) => { const mine = rows.filter((r) => r.id === c.id); return !mine.length || !mine.every(right); });
  let mask = 0; for (const c of missed) { const i = samples.indexOf(c); if (i >= 0 && i < 31) mask |= 1 << i; }
  return { requestCases: samples.length, requestCorrect: samples.length - missed.length, requestMissMask: mask >>> 0 };
}

/** The five variants' schema and instructions. `lessons`: the sleep pass's lessons slice a turn sends today (or null). Pure. */
export function route1Variants(m, lessons) {
  /* v6.8.8.3 G4 took variant d: the live ROUTER_SCHEMA no longer has `request`. Variant a stays the decision as it was
     measured (the 7 base fields with `request`, then `continues_topic`), so the stage still measures what it measured. */
  const base = m.ROUTER_SCHEMA.fields.filter((f) => f.name !== m.REQUEST_FIELD.name), today = [...base, m.REQUEST_FIELD, m.CONTINUES_TOPIC_FIELD];
  const without = (names) => today.filter((f) => !names.includes(f.name));
  const live = `${m.ROUTER_INSTRUCTIONS}${lessons ? `\n${lessons}` : ''}`;
  const schema = (fields) => ({ name: m.ROUTER_SCHEMA.name, fields: fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) });
  const req = m.REQUEST_FIELD.name, topic = m.CONTINUES_TOPIC_FIELD.name;
  return {
    a: { instructions: live, schema: schema(today) },
    b: { instructions: live, schema: schema(without([req])) },
    c: { instructions: live, schema: schema(without([topic])) },
    d: { instructions: live, schema: schema(without([req, topic])) },
    e: { instructions: m.ROUTER_INSTRUCTIONS, schema: schema(without([req, topic])) },
  };
}

const caseNo = (id) => Number(/^r(\d+)$/.exec(String(id))?.[1] ?? NaN);
/** The missed case ids as two 31-bit masks. Pure. */
export function missMasks(ids) {
  let lo = 0, hi = 0;
  for (const id of ids) { const n = caseNo(id); if (n >= 1 && n <= 31) lo |= 1 << (n - 1); else if (n >= 32 && n <= 62) hi |= 1 << (n - 32); }
  return { lo: lo >>> 0, hi: hi >>> 0 };
}
/** The ids two masks name, in order (`r01`, `r20`, …). Pure. */
export function missedIds(lo, hi) {
  const out = [];
  for (let i = 0; i < 31; i++) if ((lo >>> i) & 1) out.push(`r${String(i + 1).padStart(2, '0')}`);
  for (let i = 0; i < 31; i++) if ((hi >>> i) & 1) out.push(`r${String(i + 32).padStart(2, '0')}`);
  return out;
}
const p90 = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? Math.round(v[Math.min(v.length - 1, Math.ceil(v.length * 0.9) - 1)]) : -1; };

/** The receipt's metrics from the measured rows ({ variant, id, sample, ok, intent, ms }). Pure. */
export function route1Metrics(rows, cases, variants) {
  const m = { cases: cases.length };
  for (const v of ROUTE1_VARIANTS) {
    const mine = rows.filter((r) => r.variant === v), want = new Map(cases.map((c) => [c.id, c.intent]));
    const right = (r) => r.ok && r.intent === want.get(r.id);
    const missed = cases.filter((c) => !mine.filter((r) => r.id === c.id).every(right) || !mine.some((r) => r.id === c.id)).map((c) => c.id);
    const masks = missMasks(missed), ms = mine.filter((r) => r.ok).map((r) => r.ms);
    m[`${v}Correct`] = cases.length - missed.length;
    m[`${v}Right`] = mine.filter(right).length;
    m[`${v}Unknown`] = mine.filter((r) => r.ok && r.intent === 'unknown').length;
    m[`${v}Failed`] = mine.filter((r) => !r.ok).length;
    const med = median(ms); m[`${v}MedianMs`] = Number.isFinite(med) ? Math.round(med) : -1; m[`${v}P90Ms`] = p90(ms);
    m[`${v}Fields`] = variants[v].schema.fields.length; m[`${v}InstructionChars`] = variants[v].instructions.length;
    m[`${v}MissLo`] = masks.lo; m[`${v}MissHi`] = masks.hi;
  }
  return m;
}

const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  const ds = JSON.parse(readFileSync(join(ctx.root, 'scripts/tai-native/evals/datasets/routing-accuracy.json'), 'utf8'));
  const cases = ds.samples.map((s) => ({ id: s.id, text: s.text, intent: s.intent }));
  // The lessons slice a turn sends today, as the router reads it (the launcher's rules, without the change log).
  const rules = ctx.lessons !== undefined ? { body: { lessons: ctx.lessons == null ? null : { text: ctx.lessons } } } : await launcher(ctx, '/tai/telemetry/rules?changes=0');
  const lessons = typeof rules?.body?.lessons?.text === 'string' && rules.body.lessons.text.trim() ? rules.body.lessons.text : null;
  const variants = route1Variants(m, lessons), samples = ctx.samples ?? ROUTE1_SAMPLES;
  const total = cases.length * ROUTE1_VARIANTS.length * samples;
  say(ctx, `route-1: ${total} on-device decisions (${cases.length} cases × ${ROUTE1_VARIANTS.length} variants × ${samples}), about ${Math.round(total * SECONDS_PER_DECISION / 60)} minutes. No spend; nothing leaves the Mac.`);
  const rows = [];
  // Interleaved: each case asks every variant in turn, so drift on the Mac falls on all five alike.
  for (let s = 0; s < samples; s++) for (const c of cases) for (const v of ROUTE1_VARIANTS) {
    ctx.event?.(`sample ${s + 1}: ${c.id} ${v}`);
    const r = await senses(ctx, 'appleModel', 'decide', { prompt: c.text, ...variants[v], temperature: 0 }, { deadlineMs: 15000 });
    rows.push({ variant: v, id: c.id, sample: s, ok: r.ok, intent: r.ok ? r.result?.values?.intent ?? null : null, ms: r.ok ? Number(r.result?.ms ?? r.totalMs) : NaN });
  }
  const asks = ds.requestSamples ?? [], reqRows = [];
  for (let k = 0; k < samples; k++) for (const c of asks) {
    ctx.event?.(`sample ${k + 1}: ${c.id} request`);
    const ex = c.exchange ?? null, schema = m.turnFactsSchema(!!ex);
    const r = await senses(ctx, 'appleModel', 'decide', { prompt: m.decisionPrompt(c.text, ex), instructions: `${m.TURN_FACTS_INSTRUCTIONS}${ex && lessons ? `\n${lessons}` : ''}`, schema: { name: schema.name, fields: schema.fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) }, temperature: 0 }, { deadlineMs: 15000 });
    reqRows.push({ id: c.id, ok: r.ok, request: r.ok ? r.result?.values?.request ?? null : null });
  }
  const metrics = { lessonsChars: lessons ? lessons.length : 0, ...route1Metrics(rows, cases, variants), ...(asks.length ? route1RequestMetrics(reqRows, asks) : {}) };
  for (const v of ROUTE1_VARIANTS) say(ctx, `  ${v}: ${metrics[`${v}Correct`]}/${cases.length}, unknown ${metrics[`${v}Unknown`]}, median ${metrics[`${v}MedianMs`]} ms, missed ${missedIds(metrics[`${v}MissLo`], metrics[`${v}MissHi`]).join(' ') || 'none'}`);
  if (asks.length) say(ctx, `  request: ${metrics.requestCorrect}/${asks.length} ("keep going" is not a hold; "hang on, wait" is)`);
  const failed = rows.filter((r) => !r.ok).length;
  return { status: failed > rows.length / 4 ? 'fail' : 'pass', code: failed > rows.length / 4 ? 'DECISIONS_FAILED' : 'MEASURED', metrics };
}
