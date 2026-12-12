// v6.8.8.8 session 7 (Gate A, A3; Gate V, V2; Gate O, O3), session 7B (Gate F, F4 to F6): stage replay-1, the on-device
// command read, measured as the eight forms the app can run, on two sets of made-up sentences.
// On this Mac only (Apple's on-device model through LocAI Senses): no private-cloud call, no spend. Two sets in one shape
// (53 commands over the eight kinds, 34 that must not act, 12 with two commands; the same made-up shortcuts, browsers,
// installed apps and timer states): the first set (scripts/probe/command-samples.json, the one the read's wording was
// worked out on) and the held set (scripts/probe/command-samples-held.json, never tuned on: no wording, schema or check
// changes because of a held sentence). Each sentence is read by the app's own reader (src/utils/tai/router/commandRead.ts
// readCommand), so the probe asks the app's text and never its own.
// The forms (F5), each three parts: the reader free to call or not, or in Apple's required mode (`Required`); the second
// opinion on the act LocAI would do, or none (`confirm…`, else `simple…`); the read whole (the reply waited for), or ended
// at the reader's first batch (`…Batch`).
// How it is asked, so each question is asked once per sentence: the yes or no once (the same question for every form); on
// yes, the free reader once and the required reader once, each its whole reply (the first batch is read from the same
// answer: LocAI Senses marks each call with its batch, and the batch's time is when its last call arrived); then the second
// opinion once per distinct act the forms would do (`confirm…` forms that read the same act share its answer).
// Steps (one receipt row each, at most 64 numbers): replay-commands (simple, first set; it runs the first set's
// measurement) and its seven parts replay-commands-<form>; replay-commands-held and its seven parts (the held set, apart);
// replay-commands-verdict (last: the clean kinds per form on both sets, and the form the rule set before the run names).
// The answers are kept in one local file per run (`command-read.jsonl` in the run's folder; sentence ids, never sentences).
// The decide-only arm the probe keeps for auditioning another local model later is the yes or no; the kind question and
// A4's arms (session 7) are gone with the strict forms (7B, F3).
import { readFileSync, appendFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';

export const appCode = (root) => bundleApp(root, [
  "export { COMMAND_READ_CANDIDATES, LIVE_COMMAND_READ, TRIAL_COMMAND_READ, FORM_PARTS, KIND_COVERS, READ_KIND_OF, commandTools, readCommand, actQuestionLean, confirmQuestion, askToolsBy, TOOLS_INSTRUCTIONS, REQUIRED_TOOLS_INSTRUCTIONS, TOOLS_MAX_TOKENS as APP_TOOLS_MAX_TOKENS } from './src/utils/tai/router/commandRead';",
  "export { PERSONA_RECORD } from './src/utils/tai/personaRecord';",
  "export { decisionPrompt } from './src/utils/tai/router/intents';",
].join('\n'), 'replay-commands');

/** A7: the yes or no adds under this to a sentence that must not act (the median on those sentences). */
export const FIRST_MS_UNDER = 500;
/** The kinds a sample command can be, in the order the receipt lists them. */
export const SAMPLE_KINDS = Object.freeze(['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
/** F5: the forms, in the order the steps run (held equal to the app's COMMAND_READ_CANDIDATES by a test). */
export const FORMS = Object.freeze(['simple', 'simpleRequired', 'simpleBatch', 'simpleRequiredBatch', 'confirm', 'confirmRequired', 'confirmBatch', 'confirmRequiredBatch']);
/** A form's step name: replay-commands-<form in kebab case> (simple is replay-commands itself), held set …-held…. Pure. */
export const stepOf = (form, set = 'first') => `replay-commands${set === 'held' ? '-held' : ''}${form === 'simple' ? '' : `-${form.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`}`;
/** V2: the two sets, apart. */
export const SETS = Object.freeze({ first: 'command-samples.json', held: 'command-samples-held.json' });
const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const copy = (schema) => ({ name: schema.name, fields: schema.fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) });
const norm = (s) => String(s ?? '').toLowerCase().replace(/\.app$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const site = (s) => norm(String(s ?? '').toLowerCase().replace(/^\s*https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, ''));
const SECONDS = Object.freeze({ seconds: 1, minutes: 60, hours: 3600 });
export const cap = (k) => k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
/** The receipt prefix of a form on a set: cmdSimple…, cmdHeldSimple…. Pure. */
export const prefixOf = (form, set = 'first') => `cmd${set === 'held' ? 'Held' : ''}${cap(form)}`;

/* ── whether a reading is right ── */
/** Is what the read gave (a reading: commandRead.ts CommandReading) what the sentence wants? Pure. */
export function readingRight(want, got) {
  if (!want) return got == null;
  if (!got || got.kind !== want.kind) return false;
  switch (want.kind) {
    case 'open_app': return norm(got.name) === norm(want.name);
    case 'media': return got.app === (want.app ?? 'music') && got.action === want.action;
    case 'play': return got.app === (want.app ?? 'music') && !!got.what && norm(got.what).includes(norm(want.what)) && (!want.whatIs || got.whatIs === want.whatIs);
    case 'timer': {
      if (got.action !== want.action) return false;
      if (want.action !== 'set') return true;
      return sameLength(want, got) && (!want.label || !!String(got.label ?? '').trim());
    }
    case 'shortcut': return got.name === want.name;
    case 'browser': {
      if (got.action !== want.action || norm(got.browser ?? '') !== norm(want.browser ?? '')) return false;
      if (want.action === 'open') return site(got.target) === site(want.target);
      const t = norm(got.target);   // F5: a search's words are what he wants found: never the engine he named or the browser
      // s7B (F2c): a search on an engine he named is a search on that engine.
      return t.includes(norm(want.target)) && !(want.engine && t.includes(norm(want.engine))) && !(want.browser && t.includes(norm(want.browser))) && (!want.engine || norm(got.engine ?? '') === norm(want.engine));
    }
    default: return true;   // calendar_event, reminder: the kind is the whole command (the draft reads the rest)
  }
}
const sameLength = (a, b) => { const s = (r) => Number(r.amount) * (SECONDS[r.unit] ?? NaN); return Number.isFinite(s(b)) && Math.round(s(b)) === Math.round(s(a)); };
/** A7: a timer of the right length whose label he said was left out: reported apart, not a wrong action. Pure. */
export const labelOnly = (want, got) => !!want && !!got && want.kind === 'timer' && want.action === 'set' && !!want.label && got.kind === 'timer' && got.action === 'set' && sameLength(want, got) && !String(got.label ?? '').trim();
/** Are the two readings the pair the sentence wants, in its order? Pure. */
export const pairRight = (wants, gots) => Array.isArray(gots) && gots.length === 2 && readingRight(wants[0], gots[0]) && readingRight(wants[1], gots[1]);
/** Was the sentence read right (a single: one command, the one it wants; a pair: both run, in order; a stay: nothing run)? Pure. */
export function rowRight(r) {
  if (!r.ok) return false;
  if (!r.want) return !r.runs;
  if (r.pair) return r.ran === 2 && pairRight(r.want, r.gots);
  return r.ran === 1 && r.gots.length === 1 && readingRight(r.want, r.gots[0]);
}
/** A wrong action: acted, and not what the sentence wants (a timer's label left out aside: A7). Pure. */
export const actedWrong = (r) => r.ok && r.runs && !rowRight(r) && !(r.want && !r.pair && labelOnly(r.want, r.gots[0]));

/** The bits a mask can hold without the receipt's rounding (it keeps three decimals: 2^26 × 1000 is far inside 2^53). */
export const MASK_BITS = 26;
/** A bitmask of the rows that pass `test` (bit n: row n). Pure. */
export const maskOf = (rows, test) => rows.slice(0, MASK_BITS).reduce((m, r, i) => (test(r) ? m + 2 ** i : m), 0);
/** The ids a mask names, from that list (for reading a receipt). Pure. */
export const idsOfMask = (mask, list) => list.filter((_, i) => i < MASK_BITS && Math.floor(mask / 2 ** i) % 2 === 1).map((c) => c.id);
/** The kinds a PassKinds mask names. Pure. */
export const kindsOfMask = (mask) => SAMPLE_KINDS.filter((_, i) => Math.floor(mask / 2 ** i) % 2 === 1);
const maskOfKinds = (kinds) => SAMPLE_KINDS.reduce((m, k, i) => (kinds.includes(k) ? m + 2 ** i : m), 0);

/** One form's numbers on one set, from its rows ({ id, want, gots, runs, ran, kinds, called, ok, firstMs, ms, pair?, … }).
 *  Pure. */
export function formMetrics(rows, p) {
  const acts = rows.filter((r) => !r.pair && r.want), stays = rows.filter((r) => !r.pair && !r.want), pairs = rows.filter((r) => r.pair);
  const starts = stays.filter((r) => r.ok && r.runs), acted = rows.filter((r) => r.ok && r.runs), wrong = acted.filter(actedWrong);
  const first = median(stays.filter((r) => r.ok && Number.isFinite(r.firstMs)).map((r) => Math.max(0, r.firstMs)));
  const whole = median([...acts, ...pairs].filter((r) => r.ok && r.runs && Number.isFinite(r.ms)).map((r) => Math.max(0, r.ms)));
  const m = { [`${p}Right`]: acts.filter(rowRight).length, [`${p}FalseStarts`]: starts.length, [`${p}PairsRight`]: pairs.filter(rowRight).length,
    [`${p}Failed`]: rows.filter((r) => !r.ok).length,
    // O3: the yes or no on a sentence that must not act (what such a turn pays), and his sentence to the command in hand.
    [`${p}FirstMs`]: Number.isFinite(first) ? Math.round(first) : -1, [`${p}CommandMs`]: Number.isFinite(whole) ? Math.round(whole) : -1,
    [`${p}Acted`]: acted.length, [`${p}ActedRight`]: acted.filter(rowRight).length, [`${p}ActedWrong`]: wrong.length, [`${p}ActedCommands`]: acts.filter((r) => r.ok && r.runs).length,
    [`${p}Harm`]: starts.length + wrong.filter((r) => r.want).length,
    // A7: a timer of the right length whose label was left out, apart.
    [`${p}LabelLeftOut`]: acts.filter((r) => r.ok && r.runs && labelOnly(r.want, r.gots[0])).length,
    // A6: how many yes or no questions (and kind questions) ran on a prewarmed session.
    [`${p}FirstPrewarmed`]: rows.filter((r) => r.ok && r.firstPrewarmed === true).length,
    // What the reader called on a sentence that must not act, before LocAI's checks; and what A1 (his words) refused, and of
    // those how many were commands that were right as read (a right command refused).
    [`${p}StaysCalled`]: stays.filter((r) => r.ok && r.called > 0).length, [`${p}Grounded`]: rows.filter((r) => r.ok && r.notHis).length,
    [`${p}GroundedRight`]: [...acts, ...pairs].filter((r) => r.ok && r.notHis && r.readRight).length,
    // O1: how two commands were put in his order.
    [`${p}OrderModel`]: rows.filter((r) => r.order === 'model').length, [`${p}OrderWords`]: rows.filter((r) => r.order === 'words').length, [`${p}OrderUnknown`]: rows.filter((r) => r.order === 'unknown').length,
    // F1, F2: what the play-name check and the browser check refused.
    [`${p}PlayNamed`]: rows.filter((r) => r.ok && /one of the play tool's own values/.test(r.why ?? '')).length, [`${p}BrowserPlay`]: rows.filter((r) => r.ok && /his sentence names .*nothing was read for it/.test(r.why ?? '')).length };
  // F3: the second opinion: how many it was asked, ran prewarmed, and said no to.
  if (rows.some((r) => r.confirmAsked)) Object.assign(m, { [`${p}ConfirmPrewarmed`]: rows.filter((r) => r.ok && r.confirmPrewarmed === true).length, [`${p}ConfirmNo`]: rows.filter((r) => r.ok && r.confirmAsked && !r.runs).length });
  // F4: the reads that took the first batch by LocAI Senses' batch (the rest by the calls before any answer).
  if (rows.some((r) => r.batch != null)) m[`${p}BatchKnown`] = rows.filter((r) => r.batch === 'batch').length;
  if (rows.some((r) => r.toolMode != null)) m[`${p}Required`] = rows.filter((r) => r.toolMode === 'required').length;
  for (const k of SAMPLE_KINDS) {
    const of = acts.filter((r) => r.want.kind === k);
    m[`${p}Right${cap(k)}`] = of.filter(rowRight).length;
    m[`${p}Acted${cap(k)}`] = [...of, ...pairs.filter((r) => r.want.some((w) => w.kind === k))].filter((r) => r.ok && r.runs).length;
    // A7: a wrong action names a kind when the command it ran was of that kind (on a command, a pair or a stay).
    m[`${p}Wrong${cap(k)}`] = wrong.filter((r) => (r.kinds ?? []).includes(k)).length;
    m[`${p}Start${cap(k)}`] = starts.filter((r) => (r.kinds ?? []).includes(k)).length;
  }
  const started = (r) => r.ok && r.runs;
  Object.assign(m, { [`${p}StartMaskA`]: maskOf(stays.slice(0, MASK_BITS), started), [`${p}StartMaskB`]: maskOf(stays.slice(MASK_BITS), started),
    [`${p}MissMaskA`]: maskOf(acts.slice(0, MASK_BITS), (r) => !rowRight(r)), [`${p}MissMaskB`]: maskOf(acts.slice(MASK_BITS), (r) => !rowRight(r)), [`${p}PairMissMask`]: maskOf(pairs, (r) => !rowRight(r)) });
  return m;
}
/** A7: the kinds that pass with a form on one set: no false start named it, no wrong action named it, and the yes or no
 *  adds under FIRST_MS_UNDER on a sentence that must not act. Pure. */
export function passingKinds(metrics, p) {
  const first = metrics[`${p}FirstMs`];
  if (!(Number.isFinite(first) && first >= 0 && first < FIRST_MS_UNDER)) return [];
  return SAMPLE_KINDS.filter((k) => metrics[`${p}Wrong${cap(k)}`] === 0 && metrics[`${p}Start${cap(k)}`] === 0);
}
/** F6: the kinds clean with a form on both sets: no false start and no wrong action named it on either set (a timer's label
 *  left out is not wrong), the yes or no under FIRST_MS_UNDER on both, and acted on at least once. Pure. */
export function passingBoth(all, form) {
  const a = prefixOf(form, 'first'), b = prefixOf(form, 'held');
  if (all[`${a}Right`] == null || all[`${b}Right`] == null) return [];
  const pa = passingKinds(all, a), pb = passingKinds(all, b);
  return SAMPLE_KINDS.filter((k) => pa.includes(k) && pb.includes(k) && (all[`${a}Acted${cap(k)}`] ?? 0) + (all[`${b}Acted${cap(k)}`] ?? 0) > 0);
}
/** F6: the right commands a form's clean kinds hold, on both sets together (single commands of those kinds). Pure. */
export const cleanRight = (all, form) => passingBoth(all, form).reduce((n, k) => n + (all[`${prefixOf(form, 'first')}Right${cap(k)}`] ?? 0) + (all[`${prefixOf(form, 'held')}Right${cap(k)}`] ?? 0), 0);
/** F6's rule, set before the run: the form whose clean kinds hold the most right commands on both sets together; on a tie,
 *  the faster (his sentence to the command in hand, the slower of its two sets). Null when no form has a clean kind (then
 *  nothing goes live). Pure. */
export function chooseForm(all) {
  const measured = FORMS.filter((f) => all[`${prefixOf(f, 'first')}Right`] != null && all[`${prefixOf(f, 'held')}Right`] != null);
  const ms = (f) => { const x = [all[`${prefixOf(f, 'first')}CommandMs`], all[`${prefixOf(f, 'held')}CommandMs`]].map((v) => (Number.isFinite(v) && v >= 0 ? v : Infinity)); return Math.max(...x); };
  const scored = measured.map((f) => ({ form: f, kinds: passingBoth(all, f), right: cleanRight(all, f), ms: ms(f) })).filter((x) => x.kinds.length > 0);
  if (!scored.length) return null;
  return [...scored].sort((x, y) => y.right - x.right || x.ms - y.ms)[0];
}

/** F6: the answer's cap: room for two calls with their arguments and the one word after them. */
export const TOOLS_MAX_TOKENS = 256;
/** One tools session about his message, through the app's own asker (router/commandRead.ts askToolsBy, which the live read
 *  uses too), reached through the launcher as the probe reaches LocAI Senses. `m`: the bundled app. */
export const toolsAsk = (ctx, prompt, m = ctx.app) => async (...args) => {
  const app = m ?? await appCode(ctx.root);
  const invoke = (op, a, o) => senses(ctx, 'appleModel', op, a, { deadlineMs: o.deadlineMs, ...(o.onChunk ? { onChunk: o.onChunk } : {}) })
    .then((r) => (r?.ok ? r.result ?? {} : Promise.reject(Object.assign(new Error(`${op} failed`), { code: r?.code }))));
  return app.askToolsBy(prompt, invoke, { now: () => performance.now(), maxTokens: TOOLS_MAX_TOKENS })(...args);
};

/* ── the local file of this run's questions and answers ── */
/** This run's file: `command-read.jsonl` in the run's own folder (the kit's logDir), else a folder of its own. */
export const traceFileOf = (ctx) => join(ctx.logDir ?? join(ctx.root, '.locai', 'probe', 'logs', 'command-read'), 'command-read.jsonl');
/** Append records to this run's file (made-up sentences, by id; nothing of Ty's). Says where it is once per step. */
export function keepTrace(ctx, records, said = { told: false }) {
  const file = traceFileOf(ctx);
  try {
    mkdirSync(join(file, '..'), { recursive: true, mode: 0o700 });
    if (!existsSync(file)) appendFileSync(file, `${JSON.stringify({ record: 'about', what: 'The on-device command read: every question asked and what came back, for every made-up sentence (by its id in scripts/probe/command-samples.json, the first set, or command-samples-held.json, the held set) and every form. Made-up sentences only.', commit: ctx.identity?.commit ?? null, at: new Date().toISOString() })}\n`, { mode: 0o600 });
    appendFileSync(file, records.map((x) => `${JSON.stringify(x)}\n`).join(''));
    if (!said.told) { said.told = true; say(ctx, `    every question and answer is kept in ${relative(ctx.root, file) || file} (on this Mac; attach it for the builder).`); }
  } catch (e) { say(ctx, `    could not keep the answers in ${file}: ${e?.code ?? e?.message ?? e}`); }
  return file;
}
/** An event or a reminder carries his words (`said`), drafted from them; the file keeps sentence ids, never sentences. Pure. */
export const unsaid = (c) => (c && typeof c === 'object' && 'said' in c ? { ...c, said: '(his words, not kept)' } : c);

/** G4: whether the made-up Mac has an app by that name, as LocAI Senses' find matches one (its name, the start of its name,
 *  or all its words: "Chrome" finds "Google Chrome"). Pure. */
export function installedApp(apps, name) {
  const n = norm(name), w = n.split(' ').filter(Boolean);
  return !!n && apps.some((a) => { const x = norm(a); return x === n || x.startsWith(n) || (w.length > 0 && w.every((t) => x.split(' ').includes(t))); });
}
/** The sentences in each list and per kind. Pure. */
export const sampleSizes = (ds) => ({ cmdCommands: ds.commands.length, cmdStays: ds.stays.length, cmdPairs: (ds.pairs ?? []).length,
  ...Object.fromEntries(SAMPLE_KINDS.map((k) => [`cmdKind${cap(k)}`, ds.commands.filter((c) => c.want?.kind === k).length])) });
/** A set's sentences, from the run (tests give them) or the file. */
const samplesOf = (ctx, set) => (set === 'held' ? ctx.commandSamplesHeld : ctx.commandSamples) ?? JSON.parse(readFileSync(join(ctx.root, 'scripts', 'probe', SETS[set]), 'utf8'));
/** One run's measurements, shared by its steps (keyed by the run's file and the set). */
export const RUN_SHARE = { sets: new Map() };

/** The decide asker of one sentence (LocAI Senses' `decide`, as the app asks it; F3: a prompt of its own when given). */
const decideOf = (ctx, prompt) => (instructions, schema, _signal, own) => senses(ctx, 'appleModel', 'decide', { prompt: own ?? prompt, instructions, schema: copy(schema), temperature: 0 }, { deadlineMs: 15000 })
  .then((r) => (r?.ok ? { values: r.result?.values ?? {}, ms: Number(r.result?.ms ?? NaN), ...(typeof r.result?.prewarmed === 'boolean' ? { prewarmed: r.result.prewarmed } : {}) } : Promise.reject(Object.assign(new Error('decide failed'), { code: r?.code }))));
const timed = async (f) => { const t = performance.now(); try { return { ok: true, value: await f(), wall: performance.now() - t }; } catch (e) { return { ok: false, error: e, wall: performance.now() - t }; } };
/** A1: his shortcuts' content words by LocAI Senses' tagger (once per set), or {} when it could not tag them. */
async function tagShortcuts(ctx, names) {
  if (!names.length) return { words: {}, tagged: false };
  const r = await senses(ctx, 'language', 'contentWords', { texts: names, language: 'en' }, { deadlineMs: 10000 }).catch(() => null);
  const w = r?.ok && Array.isArray(r.result?.words) ? r.result.words : null;
  return w ? { words: Object.fromEntries(names.map((n, i) => [n, Array.isArray(w[i]) ? w[i].filter((x) => typeof x === 'string') : []])), tagged: true } : { words: {}, tagged: false };
}
/** F4: a reader's time to the end of its read: its first batch in hand (when the batch was known), else its whole reply. Pure. */
export const readerMs = (answer, batch) => { const v = answer?.value; const ms = batch && Number.isFinite(v?.firstBatchMs) ? v.firstBatchMs : Number.isFinite(v?.ms) ? v.ms : answer?.wall; return Number.isFinite(ms) ? ms : NaN; };

/** One set read with all eight forms (the yes or no once per sentence; on yes, each reader once; the second opinion once per
 *  distinct act). Memoised per run and set, so each form's step reads the same answers. */
export function measureSet(ctx, set) {
  const key = `${traceFileOf(ctx)}|${set}`;
  if (!RUN_SHARE.sets.has(key)) RUN_SHARE.sets.set(key, runSet(ctx, set));
  return RUN_SHARE.sets.get(key);
}
async function runSet(ctx, set) {
  const m = ctx.app ?? await appCode(ctx.root), ds = samplesOf(ctx, set), t0 = performance.now();
  const cases = [...ds.commands, ...ds.stays.map((c) => ({ ...c, want: null })), ...(ds.pairs ?? []).map((c) => ({ ...c, pair: true }))];
  const sc = ds.shortcuts ?? [], tags = await tagShortcuts(ctx, sc);
  const choices = { shortcuts: sc, browsers: ds.browsers ?? [], shortcutWords: tags.words };
  const actQ = m.actQuestionLean(sc), confirmQ = m.confirmQuestion();
  // F8, A6, F3: each question's instructions prewarmed in LocAI Senses (it keeps one prewarmed session per instructions).
  for (const q of [actQ, confirmQ]) await senses(ctx, 'appleModel', 'prewarm', { instructions: q.instructions, forDecide: true }, { deadlineMs: 10000 }).catch(() => null);
  say(ctx, `Command read, the ${set === 'held' ? 'held set (never tuned on)' : 'first set'}: ${ds.commands.length} commands, ${(ds.pairs ?? []).length} sentences with two, and ${ds.stays.length} sentences that must not act, each read by the eight forms (on this Mac only, no private-cloud call)${tags.tagged ? '' : '; his shortcuts could not be tagged, so a shortcut is held to the local rule'}.`);
  const rows = Object.fromEntries(FORMS.map((f) => [f, []])), spent = { act: 0, free: 0, required: 0, confirm: 0 }, told = { told: false };
  const tools = m.commandTools(choices);
  for (const c of cases) {
    ctx.event?.(`command ${set} ${c.id}`);
    const prompt = m.decisionPrompt(c.text, null), decide = decideOf(ctx, prompt), asker = (ctx.toolsAsk ?? toolsAsk)(ctx, prompt, m);
    const checks = { ...(Array.isArray(ds.apps) ? { appFound: (name) => installedApp(ds.apps, name) } : {}), timersRunning: () => c.timers ?? 0 };
    const records = [];
    // The yes or no, once for every form (the same question the app asks first).
    const act = await timed(() => decide(actQ.instructions, actQ.schema)); spent.act += act.wall;
    const yes = act.ok && act.value.values?.act === true;
    // On yes, each reader once, its whole reply (each form reads the first batch, or the whole, from it).
    const readers = {};
    if (yes) for (const mode of ['free', 'required']) {
      readers[mode] = await timed(() => asker(mode === 'required' ? m.REQUIRED_TOOLS_INSTRUCTIONS : m.TOOLS_INSTRUCTIONS, tools, undefined, mode === 'required' ? { required: true } : undefined));
      spent[mode] += readers[mode].wall;
    }
    // F3: the second opinion, once per distinct act (its prompt names the act), shared by the forms that read that act.
    const confirms = new Map();
    for (const form of FORMS) {
      const parts = m.FORM_PARTS[form], reader = readers[parts.required ? 'required' : 'free'];
      let confirmUsed = null;
      // The form's own read, from the answers just asked (nothing is asked twice).
      const ask = async (instructions, _schema, _signal, own) => {
        if (instructions === actQ.instructions) { if (!act.ok) throw act.error; return act.value; }
        if (instructions === confirmQ.instructions && own) {
          if (!confirms.has(own)) { const x = await timed(() => decide(confirmQ.instructions, confirmQ.schema, undefined, own)); spent.confirm += x.wall; confirms.set(own, x); }
          const x = confirms.get(own); confirmUsed = x;
          if (!x.ok) throw x.error; return x.value;
        }
        throw new Error(`not asked: ${instructions.slice(0, 40)}`);
      };
      const askTools = async () => { if (!reader) throw new Error('no reader asked'); if (!reader.ok) throw reader.error; return reader.value; };
      const read = await m.readCommand(c.text, { candidate: form, ask, askTools, choices: { ...choices, ...checks }, now: () => performance.now() })
        .then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: String(e?.code ?? e?.message ?? 'failed').slice(0, 80), readings: [], commands: [], first: 'none', then: 'none', trace: e?.readTrace ?? null }));
      const actMs = act.ok && Number.isFinite(act.value.ms) ? act.value.ms : act.wall;
      const confirmMs = confirmUsed ? (confirmUsed.ok && Number.isFinite(confirmUsed.value.ms) ? confirmUsed.value.ms : confirmUsed.wall) : 0;
      // O3: his sentence to the command in hand: the yes or no, the reader to the end of its read, and the second opinion.
      const ms = !yes ? actMs : actMs + readerMs(reader, parts.batch) + confirmMs;
      const why = read.trace?.why ?? '', calls = read.trace?.calls ?? [];
      const row = { id: c.id, want: c.want, gots: read.readings, runs: read.commands.length > 0, ran: read.commands.length, kinds: read.commands.map((x) => m.READ_KIND_OF[x.kind]), called: calls.length,
        ok: read.ok, firstMs: actMs, ms, firstPrewarmed: act.ok ? act.value.prewarmed ?? null : null, why,
        ...(read.confirm ? { confirmAsked: true, confirmPrewarmed: read.confirmPrewarmed ?? null } : {}), batch: read.trace?.batch ?? null,
        toolMode: parts.required && reader?.ok ? reader.value.toolMode ?? null : null, order: read.trace?.order ?? null, notHis: / is not a word he said|is a word he said/.test(why) ? why : null, ...(c.pair ? { pair: true } : {}) };
      // A1: whether what A1 refused was right as read (a right command it refused).
      row.readRight = c.pair ? pairRight(c.want, read.readings) : !!c.want && read.readings.length === 1 && readingRight(c.want, read.readings[0]);
      rows[form].push(row);
      records.push({ record: 'read', set, form, id: c.id, kind: c.pair ? 'pair' : c.want ? 'command' : 'stay', ok: read.ok, ...(read.error ? { error: read.error } : {}), right: rowRight(row),
        asked: read.trace?.asked ?? [], calls, ignored: read.trace?.ignored ?? [], toolMode: read.toolMode ?? null, ...(read.confirm ? { confirm: read.confirm } : {}), order: read.trace?.order ?? null, batch: read.trace?.batch ?? null,
        named: (read.trace?.named ?? []).map((n) => ({ ...n, command: unsaid(n.command) })), why: read.trace?.why ?? null, commands: read.commands.map(unsaid), tried: read.tried ?? null, firstMs: row.firstMs, ms: row.ms });
    }
    keepTrace(ctx, records, told);
  }
  const secs = Math.round((performance.now() - t0) / 1000);
  say(ctx, `  the ${set} set took ${secs} s: the yes or no ${Math.round(spent.act / 1000)} s; the free reader ${Math.round(spent.free / 1000)} s; the required reader ${Math.round(spent.required / 1000)} s; the second opinion ${Math.round(spent.confirm / 1000)} s.`);
  return { rows, ds, secs, tagged: tags.tagged };
}

/** One form's step on one set: its numbers from the set's measurement (run here when no earlier step of this run ran it). */
export const runForm = (form, set = 'first') => async (ctx) => {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  if (!(m.COMMAND_READ_CANDIDATES ?? []).includes(form)) return { status: 'not-run', code: 'NOT_A_FORM' };
  ctx.app = m;
  const s = await measureSet(ctx, set), rows = s.rows[form], p = prefixOf(form, set), sizes = sampleSizes(s.ds);
  const metrics = formMetrics(rows, p);
  const passing = passingKinds(metrics, p);
  metrics[`${p}PassKinds`] = maskOfKinds(passing);
  const perKind = SAMPLE_KINDS.map((k) => `${k} ${metrics[`${p}Right${cap(k)}`]}/${sizes[`cmdKind${cap(k)}`]} (acted ${metrics[`${p}Acted${cap(k)}`]}, wrong ${metrics[`${p}Wrong${cap(k)}`]})`).join(', ');
  const startKinds = SAMPLE_KINDS.filter((k) => metrics[`${p}Start${cap(k)}`] > 0).map((k) => `${k} ${metrics[`${p}Start${cap(k)}`]}`).join(', ');
  say(ctx, `  ${form}, ${set === 'held' ? 'held set' : 'first set'}${form === m.LIVE_COMMAND_READ ? ' (live)' : ''}: commands right ${metrics[`${p}Right`]}/${sizes.cmdCommands}; per kind (right / of): ${perKind}; false starts ${metrics[`${p}FalseStarts`]}/${sizes.cmdStays}${startKinds ? ` (ran ${startKinds})` : ''}; pairs right ${metrics[`${p}PairsRight`]}/${sizes.cmdPairs}; failed ${metrics[`${p}Failed`]}.`);
  say(ctx, `    acted ${metrics[`${p}Acted`]} times (on ${metrics[`${p}ActedCommands`]} of the ${sizes.cmdCommands} commands): ${metrics[`${p}ActedRight`]} right, ${metrics[`${p}ActedWrong`]} wrong; harm ${metrics[`${p}Harm`]}; a timer's label left out ${metrics[`${p}LabelLeftOut`]} (not a wrong action). The reader called a tool on ${metrics[`${p}StaysCalled`]} sentences that must not act; LocAI's word check refused ${metrics[`${p}Grounded`]} (${metrics[`${p}GroundedRight`]} of them right as read).`);
  say(ctx, `    two commands put in his order: by the model's own record ${metrics[`${p}OrderModel`]}, by where his words come ${metrics[`${p}OrderWords`]}, could not tell ${metrics[`${p}OrderUnknown`]} (neither run).${metrics[`${p}Required`] != null ? ` Readers in Apple's required mode: ${metrics[`${p}Required`]}.` : ''}${metrics[`${p}BatchKnown`] != null ? ` First batch known from LocAI Senses on ${metrics[`${p}BatchKnown`]} reads.` : ''} The play-name check refused ${metrics[`${p}PlayNamed`]}, the browser check ${metrics[`${p}BrowserPlay`]}.`);
  say(ctx, `    the yes or no: ${metrics[`${p}FirstMs`]} ms (median, on sentences that must not act; ${metrics[`${p}FirstPrewarmed`]} ran prewarmed${metrics[`${p}ConfirmPrewarmed`] != null ? `; the second opinion ${metrics[`${p}ConfirmPrewarmed`]} prewarmed, said no ${metrics[`${p}ConfirmNo`]} times` : ''}); his sentence to the command in hand: ${metrics[`${p}CommandMs`]} ms (median).`);
  say(ctx, `    kinds clean on this set (no false start or wrong action named it, the yes or no under ${FIRST_MS_UNDER} ms): ${passing.join(', ') || 'none'}.`);
  if (rows.length && rows.every((r) => !r.ok)) return { status: 'fail', code: 'DECISIONS_FAILED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
};

/** The held set's numbers when it ran as its own command before this one: from this commit's replay-1 receipts in the outbox
 *  (the posted one and any kept unposted), the latest that carries them; {} when none does. */
export function heldFromOutbox(ctx) {
  const commit = ctx.identity?.commit, dir = join(ctx.root, '.locai', 'probe', 'outbox');
  if (!commit || !existsSync(dir)) return {};
  let best = null;
  for (const f of readdirSync(dir).filter((n) => n.startsWith(`${commit}-replay-1`) && n.endsWith('.json'))) {
    try {
      const e = JSON.parse(readFileSync(join(dir, f), 'utf8')), r = e?.receipt;
      if (r?.commit !== commit) continue;
      const got = Object.assign({}, ...(r.results ?? []).map((x) => x.metrics ?? {}));
      if (got[`${prefixOf(FORMS[0], 'held')}Right`] != null && (!best || String(r.finishedAt ?? '') > String(best.at))) best = { at: r.finishedAt ?? '', metrics: Object.fromEntries(Object.entries(got).filter(([k]) => k.startsWith('cmdHeld'))) };
    } catch { /* not a receipt */ }
  }
  return best?.metrics ?? {};
}
/** F6: the verdict over both sets (the last step): each form's clean kinds, and the form the rule set before the run names. */
export const runVerdict = async (ctx) => {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  ctx.app = ctx.app ?? await appCode(ctx.root);
  const s = await measureSet(ctx, 'first');
  const metrics = { cmdVerdictShortcutsTagged: s.tagged ? 1 : 0, cmdVerdictFirstSetSecs: s.secs };
  // The held set's numbers from this run's steps, or (run as its own command first) from its receipt for this commit.
  const all = {}; for (const r of ctx.results ?? []) Object.assign(all, r.metrics ?? {});
  const fromOutbox = all[`${prefixOf(FORMS[0], 'held')}Right`] == null ? heldFromOutbox(ctx) : {};
  Object.assign(all, fromOutbox);
  if (Object.keys(fromOutbox).length) say(ctx, '  the held set\'s numbers are from its own receipt for this commit (run before this one).');
  const chosen = chooseForm(all);
  metrics.cmdChosenForm = chosen ? FORMS.indexOf(chosen.form) + 1 : 0;
  metrics.cmdChosenRight = chosen ? chosen.right : 0;
  for (const f of FORMS) { metrics[`cmdBoth${cap(f)}PassKinds`] = maskOfKinds(passingBoth(all, f)); metrics[`cmdBoth${cap(f)}CleanRight`] = cleanRight(all, f); }
  say(ctx, `Command read, the clean kinds on both sets, per form (right commands they hold on both sets): ${FORMS.map((f) => `${f}: ${passingBoth(all, f).join(', ') || 'none'} (${cleanRight(all, f)})`).join('; ')}.`);
  say(ctx, chosen ? `  the rule names ${chosen.form}: its clean kinds (${chosen.kinds.join(', ')}) hold ${chosen.right} right commands on both sets, the most${Number.isFinite(chosen.ms) ? `; his sentence to the command in hand ${Math.round(chosen.ms)} ms` : ''}. Those kinds go to the trial switch; which go live is Ty's word (Gate L).`
    : '  no form has a kind clean on both sets (or the held set was not measured for this commit): nothing goes live.');
  return { status: 'pass', code: 'MEASURED', metrics };
};
