// v6.8.8.8 session 7 (Gate A, A3; Gate V, V2; Gate O, O3), session 7B (Gate F, F5, F6; Gate L): stage replay-1, the
// on-device command read as it runs live, on two sets of made-up sentences.
// On this Mac only (Apple's on-device model through LocAI Senses): no private-cloud call, no spend. Two sets in one shape
// (60 commands over the eight kinds, 39 that must not act, 12 with two commands since session 10; the same made-up shortcuts, browsers,
// installed apps and timer states): the first set (scripts/probe/command-samples.json, the one the read's wording was
// worked out on) and the held set (scripts/probe/command-samples-held.json, never tuned on: no wording, schema or check
// changes because of a held sentence). Each sentence is read by the app's own reader (src/utils/tai/router/commandRead.ts
// readCommand), so the probe asks the app's text and never its own.
// The form (Gate L, Ty 12-12): `simple`, live: the lean yes or no; on yes the reader, free to call or not; then LocAI's
// checks. Session 7B's run (7332773a) measured eight forms and named it; the other seven are gone with their app code, and
// the probe keeps no arm that needs an app code path the app no longer has (their numbers are in GATE_S7, Session 7B, L2).
// Steps (one receipt row each, at most 64 numbers): replay-commands (the first set; it runs that set's measurement),
// replay-commands-held (the held set, apart), replay-commands-verdict (last: the live form's clean kinds on both sets, and
// whether every live kind is still clean).
// The answers are kept in one local file per run (`command-read.jsonl` in the run's folder; sentence ids, never sentences).
// The decide-only arm the probe keeps for auditioning another local model later is the yes or no.
import { readFileSync, appendFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';
import { nameFold, libraryMatch } from '../../tai-native/music-library.mjs';

export const appCode = (root) => bundleApp(root, [
  "export { COMMAND_READ_CANDIDATES, LIVE_COMMAND_READ, LIVE_COMMAND_KINDS, KIND_COVERS, READ_KIND_OF, commandTools, readCommand, actQuestionLean, lastDidPrompt, LAST_DID_SAMPLE, askToolsBy, TOOLS_INSTRUCTIONS, TOOLS_MAX_TOKENS as APP_TOOLS_MAX_TOKENS } from './src/utils/tai/router/commandRead';",
  "export { PERSONA_RECORD } from './src/utils/tai/personaRecord';",
  "export { decisionPrompt } from './src/utils/tai/router/intents';",
  "export { playCandidates } from './src/utils/tai/mac/musicLibrary';",
].join('\n'), 'replay-commands');

/** A7: the yes or no adds under this to a sentence that must not act (the median on those sentences). */
export const FIRST_MS_UNDER = 500;
/** The kinds a sample command can be, in the order the receipt lists them. */
export const SAMPLE_KINDS = Object.freeze(['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
/** F5: the forms, in the order the steps run (held equal to the app's COMMAND_READ_CANDIDATES by a test). */
export const FORMS = Object.freeze(['simple']);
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

/** s10 (A2): the made-up day and time the samples' drafts are read against: Wednesday 9 January 2030, 9 AM, local time. */
export const REPLAY_TODAY = Object.freeze([2030, 0, 9, 9, 0]);

/* ── whether a reading is right ── */
/** Is what the read gave (a reading: commandRead.ts CommandReading) what the sentence wants? Pure. */
export function readingRight(want, got) {
  if (!want) return got == null;
  if (!got || got.kind !== want.kind) return false;
  switch (want.kind) {
    case 'open_app': return norm(got.name) === norm(want.name) || nameFold(got.name) === nameFold(want.name);   // s9A (C1): by the one name rule too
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
    [`${p}PlayNamed`]: rows.filter((r) => r.ok && /one of the play tool's own values/.test(r.why ?? '')).length, [`${p}BrowserPlay`]: rows.filter((r) => r.ok && /his sentence names .*nothing was read for it/.test(r.why ?? '')).length,
    // v6.8.8.8 s10 (A1, A2): reads that named acting inside an app (the whole turn to the deep brain), and events or reminders
    // whose draft was not whole; and of those, the commands right as read (so 7B's floor is read on the rest).
    [`${p}InApp`]: rows.filter((r) => r.ok && /^in an app/.test(r.why ?? '')).length, [`${p}DraftRefused`]: rows.filter((r) => r.ok && /^draft:/.test(r.why ?? '')).length,
    [`${p}DraftRefusedRight`]: [...acts, ...pairs].filter((r) => r.ok && /^draft:/.test(r.why ?? '') && r.readRight).length };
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
    [`${p}MissMaskA`]: maskOf(acts.slice(0, MASK_BITS), (r) => !rowRight(r)), [`${p}MissMaskB`]: maskOf(acts.slice(MASK_BITS), (r) => !rowRight(r)),
    // s10Z (F5c): each set has 60 commands and two masks held 52: the third holds the rest (the receipt alone names every miss).
    [`${p}MissMaskC`]: maskOf(acts.slice(2 * MASK_BITS), (r) => !rowRight(r)), [`${p}PairMissMask`]: maskOf(pairs, (r) => !rowRight(r)) });
  return m;
}
/* v6.8.8.8 s10Z (F5c): the receipt read without a file from his Mac. Why each command and pair was not right, from the read's
   own trace (its `why`) and the judge: the yes or no said no; no tool called; acting in an app; a draft; each check by its
   name; acted and wrong; a timer's label left out; any other. Numbers only. */
/** F5c: the reasons, in the order a row is classed. */
export const MISS_REASONS = Object.freeze(['Failed', 'YesNoSaidNo', 'NoTool', 'InApp', 'Draft', 'NotRead', 'Order', 'AppNotFound', 'NoTimerRunning', 'NotInLibrary', 'PageNoAddress',
  'SearchNoWords', 'SearchNoEngine', 'TimerUnit', 'NotHisWord', 'ShortcutWord', 'PlayName', 'BrowserPlay', 'LabelLeftOut', 'ActedWrong', 'Other']);
/** F5c: why one command or pair row was not right (one of MISS_REASONS). Pure. */
export function missReason(r) {
  const why = String(r.why ?? '');
  if (!r.ok) return 'Failed';
  if (r.runs) return !r.pair && labelOnly(r.want, r.gots?.[0]) ? 'LabelLeftOut' : actedWrong(r) ? 'ActedWrong' : 'Other';
  if (/^act false|^act (absent|null|not)/.test(why)) return 'YesNoSaidNo';
  if (/^no (tool called|call to its tools)/.test(why)) return 'NoTool';
  if (/^in an app/.test(why)) return 'InApp';
  if (/^draft:/.test(why)) return 'Draft';
  if (/^(a call was not read|no command for a reading)/.test(why)) return 'NotRead';
  if (/^order:/.test(why)) return 'Order';
  const rules = [[/no app named|could not check for an app/, 'AppNotFound'], [/no timer is running/, 'NoTimerRunning'], [/not in his Music library|library was not read/, 'NotInLibrary'],
    [/a page with no address/, 'PageNoAddress'], [/a search with no words/, 'SearchNoWords'], [/a search naming no browser or engine/, 'SearchNoEngine'], [/the timer's unit/, 'TimerUnit'],
    [/is not a word he said/, 'NotHisWord'], [/no word of the shortcut/, 'ShortcutWord'], [/one of the play tool's own values/, 'PlayName'], [/his sentence names .*nothing was read for it/, 'BrowserPlay']];
  return rules.find(([re]) => re.test(why))?.[1] ?? 'Other';
}
/** F5c: per reason, how many commands and pairs were not right (`<p>Why<Reason>`; -1 for every reason when the set was not
 *  read in this run). Pure. */
export function missReasons(rows, p) {
  const out = Object.fromEntries(MISS_REASONS.map((k) => [`${p}Why${k}`, rows ? 0 : -1]));
  for (const r of rows ?? []) if (r.want && !rowRight(r)) out[`${p}Why${missReason(r)}`]++;
  return out;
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
  const n = norm(name), w = n.split(' ').filter(Boolean), f = nameFold(name);
  // v6.8.8.8 s9A (C1): and by the one name rule, as LocAI Senses' finder now compares ("text edit" finds TextEdit).
  return !!n && apps.some((a) => { const x = norm(a), xf = nameFold(a); return x === n || x.startsWith(n) || (w.length > 0 && w.every((t) => x.split(' ').includes(t))) || (!!f && (xf === f || xf.startsWith(f))); });
}
/** s9A (C1, C2): the made-up library's answer to a play's name from his words, by the one rule (music-library.mjs libraryMatch,
 *  as LocAI Senses' media.library {anyOf}); the candidates are the app's own (mac/musicLibrary.ts playCandidates). Pure. */
export const sampleLibraryFind = (library, candidatesOf) => async (what, said) => { const hit = libraryMatch(library, candidatesOf(said, what)); return hit ? { has: true, canonical: hit.canonical } : { has: false }; };
/** The sentences in each list and per kind. Pure. */
export const sampleSizes = (ds) => ({ cmdCommands: ds.commands.length, cmdStays: ds.stays.length, cmdPairs: (ds.pairs ?? []).length,
  ...Object.fromEntries(SAMPLE_KINDS.map((k) => [`cmdKind${cap(k)}`, ds.commands.filter((c) => c.want?.kind === k).length])) });
/** A set's sentences, from the run (tests give them) or the file. */
const samplesOf = (ctx, set) => (set === 'held' ? ctx.commandSamplesHeld : ctx.commandSamples) ?? JSON.parse(readFileSync(join(ctx.root, 'scripts', 'probe', SETS[set]), 'utf8'));
/** One run's measurements, shared by its steps (keyed by the run's file and the set). */
export const RUN_SHARE = { sets: new Map() };

/** The decide asker of one sentence (LocAI Senses' `decide`, as the app asks it; F3: a prompt of its own when given). */
export const decideOf = (ctx, prompt) => (instructions, schema, _signal, own) => senses(ctx, 'appleModel', 'decide', { prompt: own ?? prompt, instructions, schema: copy(schema), temperature: 0 }, { deadlineMs: 15000 })
  .then((r) => (r?.ok ? { values: r.result?.values ?? {}, ms: Number(r.result?.ms ?? NaN), ...(typeof r.result?.prewarmed === 'boolean' ? { prewarmed: r.result.prewarmed } : {}) } : Promise.reject(Object.assign(new Error('decide failed'), { code: r?.code }))));
export const timed = async (f) => { const t = performance.now(); try { return { ok: true, value: await f(), wall: performance.now() - t }; } catch (e) { return { ok: false, error: e, wall: performance.now() - t }; } };
/** A1: his shortcuts' content words by LocAI Senses' tagger (once per set), or {} when it could not tag them. */
async function tagShortcuts(ctx, names) {
  if (!names.length) return { words: {}, tagged: false };
  const r = await senses(ctx, 'language', 'contentWords', { texts: names, language: 'en' }, { deadlineMs: 10000 }).catch(() => null);
  const w = r?.ok && Array.isArray(r.result?.words) ? r.result.words : null;
  return w ? { words: Object.fromEntries(names.map((n, i) => [n, Array.isArray(w[i]) ? w[i].filter((x) => typeof x === 'string') : []])), tagged: true } : { words: {}, tagged: false };
}
/** A reader's time to the end of its read (its whole reply). Pure. */
export const readerMs = (answer) => { const v = answer?.value; const ms = Number.isFinite(v?.ms) ? v.ms : answer?.wall; return Number.isFinite(ms) ? ms : NaN; };

/** One set read with the live form (the yes or no once per sentence; on yes the reader once). Memoised per run and set, so
 *  each step reads the same answers. */
export function measureSet(ctx, set) {
  const key = `${traceFileOf(ctx)}|${set}`;
  if (!RUN_SHARE.sets.has(key)) RUN_SHARE.sets.set(key, runSet(ctx, set));
  return RUN_SHARE.sets.get(key);
}
async function runSet(ctx, set) {
  const m = ctx.app ?? await appCode(ctx.root), ds = samplesOf(ctx, set), t0 = performance.now();
  const cases = [...ds.commands, ...ds.stays.map((c) => ({ ...c, want: null })), ...(ds.pairs ?? []).map((c) => ({ ...c, pair: true }))];
  const sc = ds.shortcuts ?? [], tags = await tagShortcuts(ctx, sc);
  /* v6.8.8.8 s10 (A2): an event's or a reminder's draft is read against a fixed made-up morning (a Wednesday, 9 AM), so a
     sample's "tonight at 8 PM" reads the same whenever the replay runs (no result depends on today's date). */
  const choices = { shortcuts: sc, browsers: ds.browsers ?? [], shortcutWords: tags.words, today: () => new Date(...REPLAY_TODAY) };
  const actQ = m.actQuestionLean(sc);
  // F8, A6: the yes or no's instructions prewarmed in LocAI Senses (it keeps one prewarmed session per instructions).
  await senses(ctx, 'appleModel', 'prewarm', { instructions: actQ.instructions, forDecide: true }, { deadlineMs: 10000 }).catch(() => null);
  say(ctx, `Command read, the ${set === 'held' ? 'held set (never tuned on)' : 'first set'}: ${ds.commands.length} commands, ${(ds.pairs ?? []).length} sentences with two, and ${ds.stays.length} sentences that must not act, read as the app reads them live (on this Mac only, no private-cloud call)${tags.tagged ? '' : '; his shortcuts could not be tagged, so a shortcut is held to the local rule'}.`);
  const rows = Object.fromEntries(FORMS.map((f) => [f, []])), spent = { act: 0, reader: 0 }, told = { told: false };
  const tools = m.commandTools(choices);
  for (const c of cases) {
    ctx.event?.(`command ${set} ${c.id}`);
    const prompt = m.decisionPrompt(c.text, null), decide = decideOf(ctx, prompt), asker = (ctx.toolsAsk ?? toolsAsk)(ctx, prompt, m);
    const checks = { ...(Array.isArray(ds.apps) ? { appFound: (name) => installedApp(ds.apps, name) } : {}), timersRunning: () => c.timers ?? 0,
      ...(Array.isArray(ds.library) ? { libraryFind: sampleLibraryFind(ds.library, m.playCandidates) } : {}) };
    const records = [];
    const act = await timed(() => decide(actQ.instructions, actQ.schema)); spent.act += act.wall;
    const yes = act.ok && act.value.values?.act === true;
    /* v6.8.8.9 s8 (0.4): the same yes or no asked once more with a made-up line of what LocAI last did (commandRead.ts
       LAST_DID_SAMPLE), as context in its prompt; its answer is only counted (LineYes), never read for a command. */
    const line = m.lastDidPrompt && m.LAST_DID_SAMPLE ? await timed(() => decide(actQ.instructions, actQ.schema, undefined, m.lastDidPrompt(c.text, m.LAST_DID_SAMPLE))) : null;
    if (line) spent.act += line.wall;
    const lineYes = line ? line.ok && line.value.values?.act === true : null;
    const reader = yes ? await timed(() => asker(m.TOOLS_INSTRUCTIONS, tools)) : null;
    if (reader) spent.reader += reader.wall;
    for (const form of FORMS) {
      const ask = async (instructions) => { if (instructions === actQ.instructions) { if (!act.ok) throw act.error; return act.value; } throw new Error(`not asked: ${instructions.slice(0, 40)}`); };
      /* s9A (C5): the read may ask its reader once more with fewer tools (a timer refused for its unit, and a clock time in
         the sentence): that is a second on-device question, asked as the app asks it (no private-cloud call). */
      const askTools = async (_i, given) => {
        if (!reader) throw new Error('no reader asked'); if (!reader.ok) throw reader.error;
        if (!Array.isArray(given) || given.length === tools.length) return reader.value;
        const again = await timed(() => asker(m.TOOLS_INSTRUCTIONS, given)); spent.reader += again.wall;
        if (!again.ok) throw again.error; return again.value;
      };
      const read = await m.readCommand(c.text, { candidate: form, ask, askTools, choices: { ...choices, ...checks }, now: () => performance.now() })
        .then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: String(e?.code ?? e?.message ?? 'failed').slice(0, 80), readings: [], commands: [], first: 'none', then: 'none', trace: e?.readTrace ?? null }));
      const actMs = act.ok && Number.isFinite(act.value.ms) ? act.value.ms : act.wall;
      // O3: his sentence to the command in hand: the yes or no and the reader's whole reply.
      const ms = !yes ? actMs : actMs + readerMs(reader);
      const calls = read.trace?.calls ?? [];
      const row = rowOf(m, c, read, { firstMs: actMs, ms, firstPrewarmed: act.ok ? act.value.prewarmed ?? null : null, yes: act.ok ? yes : null, lineYes });
      rows[form].push(row);
      records.push({ record: 'read', set, form, id: c.id, kind: c.pair ? 'pair' : c.want ? 'command' : 'stay', ok: read.ok, ...(read.error ? { error: read.error } : {}), right: rowRight(row),
        asked: read.trace?.asked ?? [], calls, ignored: read.trace?.ignored ?? [], order: read.trace?.order ?? null,
        // s10Z (F5k): what the read changed and the retry it asked, so the file can be read through the read again.
        ...(read.trace?.retried ? { retried: read.trace.retried } : {}), ...(read.trace?.addKind ? { addKind: read.trace.addKind } : {}), ...(read.trace?.pageIsApp ? { pageIsApp: read.trace.pageIsApp } : {}),
        ...(read.trace?.timerUnit ? { timerUnit: read.trace.timerUnit } : {}), ...(read.trace?.sameCommand ? { sameCommand: true } : {}),
        named: (read.trace?.named ?? []).map((n) => ({ ...n, command: unsaid(n.command) })), why: read.trace?.why ?? null, commands: read.commands.map(unsaid), tried: read.tried ?? null, firstMs: row.firstMs, ms: row.ms });
    }
    keepTrace(ctx, records, told);
  }
  const secs = Math.round((performance.now() - t0) / 1000);
  say(ctx, `  the ${set} set took ${secs} s: the yes or no ${Math.round(spent.act / 1000)} s; the reader ${Math.round(spent.reader / 1000)} s.`);
  return { rows, ds, secs, tagged: tags.tagged };
}

/** One sentence's row, as the judge reads it, from what the read gave (shared by the probe and the answers file read back). */
export function rowOf(m, c, read, t = {}) {
  const why = read.trace?.why ?? '', calls = read.trace?.calls ?? [];
  const row = { id: c.id, want: c.want, gots: read.readings, runs: read.commands.length > 0, ran: read.commands.length, kinds: read.commands.map((x) => m.READ_KIND_OF[x.kind]), called: calls.length,
    ok: read.ok, firstMs: t.firstMs ?? NaN, ms: t.ms ?? NaN, firstPrewarmed: t.firstPrewarmed ?? null, why,
    /* s8 (0.4) */ yes: t.yes ?? null, lineYes: t.lineYes ?? null,
    order: read.trace?.order ?? null, notHis: / is not a word he said|is a word he said/.test(why) ? why : null, ...(c.pair ? { pair: true } : {}) };
  // A1: whether what A1 refused was right as read (a right command it refused).
  row.readRight = c.pair ? pairRight(c.want, read.readings) : !!c.want && read.readings.length === 1 && readingRight(c.want, read.readings[0]);
  return row;
}
/** A set's cases in the probe's order: its commands, its sentences that must not act, its pairs. Pure. */
export const casesOf = (ds) => [...ds.commands, ...ds.stays.map((c) => ({ ...c, want: null })), ...(ds.pairs ?? []).map((c) => ({ ...c, pair: true }))];
/** A set's choices and checks for one sentence, as the probe gives the read them (the made-up Mac). `shortcutWords`: the
 *  tagger's words (none: the local rule). */
export function choicesOf(m, ds, c, shortcutWords = {}) {
  return { shortcuts: ds.shortcuts ?? [], browsers: ds.browsers ?? [], shortcutWords, today: () => new Date(...REPLAY_TODAY),
    ...(Array.isArray(ds.apps) ? { appFound: (name) => installedApp(ds.apps, name) } : {}), timersRunning: () => c.timers ?? 0,
    ...(Array.isArray(ds.library) ? { libraryFind: sampleLibraryFind(ds.library, m.playCandidates) } : {}) };
}
/* v6.8.8.8 s10Z (F5k): an answers file (`command-read.jsonl`: sentence ids and Apple's answers for the made-up sentences) read
   back through the read's own path (commandRead.ts readCommand) with each set's choices, as the probe reads, and judged by
   the probe's own judge (rowRight, formMetrics, missReasons). The yes or no is the answer kept; the reader's answer is the
   calls kept, in the kept order. `order`: 'model' (the model's own order came), null (it did not), or 'kept' (as the record
   says: 'model' when its two commands were put in the model's order). A record whose reader was asked again (C5's retry)
   keeps only the second answer's calls: both asks are answered with them. No model is asked. */
export async function rereadAnswers(m, records, set, ds, o = {}) {
  const want = new Map(casesOf(ds).map((c) => [c.id, c])), rows = [];
  for (const rec of records) {
    if (rec?.record !== 'read' || rec.set !== set || (rec.form ?? 'simple') !== 'simple' || !want.has(rec.id)) continue;
    const c = want.get(rec.id), yes = rec.asked?.[0]?.values ?? null;
    const order = o.order === 'model' ? 'model' : o.order === null ? null : rec.order === 'model' ? 'model' : null;
    const ask = async () => { if (!yes) throw Object.assign(new Error('no yes or no kept'), { code: 'not-kept' }); return { values: yes, ms: rec.asked[0].ms ?? 0 }; };
    const askTools = async () => ({ calls: (rec.calls ?? []).map((x) => ({ name: x.name, arguments: x.arguments ?? {}, ...(x.afterAnswer ? { afterAnswer: true } : {}) })), order });
    const read = await m.readCommand(c.text, { candidate: 'simple', ask, askTools, choices: choicesOf(m, ds, c), now: () => 0 })
      .then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: String(e?.code ?? e?.message ?? 'failed'), readings: [], commands: [], trace: e?.readTrace ?? null }));
    rows.push(rowOf(m, c, read));
  }
  return rows;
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
  say(ctx, `    two commands put in his order: by the model's own record ${metrics[`${p}OrderModel`]}, by where his words come ${metrics[`${p}OrderWords`]}, could not tell ${metrics[`${p}OrderUnknown`]} (neither run). The play-name check refused ${metrics[`${p}PlayNamed`]}, the browser check ${metrics[`${p}BrowserPlay`]}; acting in an app went to the deep brain ${metrics[`${p}InApp`]}; a draft not whole went on ${metrics[`${p}DraftRefused`]} (${metrics[`${p}DraftRefusedRight`]} of them right as read).`);
  say(ctx, `    the yes or no: ${metrics[`${p}FirstMs`]} ms (median, on sentences that must not act; ${metrics[`${p}FirstPrewarmed`]} ran prewarmed); his sentence to the command in hand: ${metrics[`${p}CommandMs`]} ms (median).`);
  say(ctx, `    kinds clean on this set (no false start or wrong action named it, the yes or no under ${FIRST_MS_UNDER} ms): ${passing.join(', ') || 'none'}.`);
  if (rows.length && rows.every((r) => !r.ok)) return { status: 'fail', code: 'DECISIONS_FAILED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
};

/** v6.8.8.9 s8 (0.4): the yes or no without and with the line of what LocAI last did, on one set's rows: yes on commands,
 *  yes on sentences that must not act, and those that must not act answered yes with the line and no without it (a new
 *  start risked). Its own receipt row (the read's step holds 63 of its 64 numbers). Pure. */
export function lineMetrics(rows, p) {
  const acts = rows.filter((r) => !r.pair && r.want), stays = rows.filter((r) => !r.pair && !r.want);
  return { [`${p}YesCmd`]: acts.filter((r) => r.yes === true).length, [`${p}YesStay`]: stays.filter((r) => r.yes === true).length,
    [`${p}LineYesCmd`]: acts.filter((r) => r.lineYes === true).length, [`${p}LineYesStay`]: stays.filter((r) => r.lineYes === true).length,
    [`${p}LineNewYesStay`]: stays.filter((r) => r.lineYes === true && r.yes !== true).length, [`${p}LineAsked`]: rows.filter((r) => typeof r.lineYes === 'boolean').length };
}
/** s8 (0.4): the step `replay-commands-line` (a part of replay-commands): both sets' yes or no with and without the line. */
export const runLine = async (ctx) => {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root); ctx.app = m;
  const metrics = {};
  for (const set of ['first', 'held']) {
    const s = await measureSet(ctx, set), p = `${prefixOf(FORMS[0], set)}`;
    Object.assign(metrics, lineMetrics(s.rows[FORMS[0]], p));
    say(ctx, `  the yes or no with "${m.LAST_DID_SAMPLE}" as what LocAI last did, ${set === 'held' ? 'held set' : 'first set'}: yes on ${metrics[`${p}LineYesCmd`]} commands (${metrics[`${p}YesCmd`]} without), yes on ${metrics[`${p}LineYesStay`]} that must not act (${metrics[`${p}YesStay`]} without; ${metrics[`${p}LineNewYesStay`]} new).`);
  }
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
  const chosen = chooseForm(all), live = ctx.app.LIVE_COMMAND_KINDS ?? [], clean = passingBoth(all, 'simple');
  metrics.cmdChosenForm = chosen ? FORMS.indexOf(chosen.form) + 1 : 0;
  metrics.cmdChosenRight = chosen ? chosen.right : 0;
  for (const f of FORMS) { metrics[`cmdBoth${cap(f)}PassKinds`] = maskOfKinds(passingBoth(all, f)); metrics[`cmdBoth${cap(f)}CleanRight`] = cleanRight(all, f); }
  // Gate L: the kinds live in the app, and how many of them are clean on both sets in this run (open_app and play were ruled
  // live by Ty knowing each had one false start on the held set at 7332773a).
  metrics.cmdLiveKinds = maskOfKinds(live); metrics.cmdLiveKindsClean = live.filter((k) => clean.includes(k)).length;
  // s10Z (F5c): why each command and pair was not right, per set, from this run's rows (-1: that set was not read in this run).
  const heldKey = `${traceFileOf(ctx)}|held`, held = RUN_SHARE.sets.has(heldKey) ? await RUN_SHARE.sets.get(heldKey) : null;
  Object.assign(metrics, missReasons(s.rows.simple, 'cmd'), missReasons(held?.rows?.simple ?? null, 'cmdHeld'));
  const said = (p) => MISS_REASONS.filter((k) => metrics[`${p}Why${k}`] > 0).map((k) => `${k} ${metrics[`${p}Why${k}`]}`).join(', ') || 'none';
  say(ctx, `  not right, by reason: first set ${said('cmd')}; held set ${held ? said('cmdHeld') : 'not read in this run'}.`);
  say(ctx, `Command read, the clean kinds on both sets (right commands they hold on both sets): ${clean.join(', ') || 'none'} (${cleanRight(all, 'simple')}).`);
  const notClean = live.filter((k) => !clean.includes(k));
  say(ctx, !live.length ? '  live kinds: none (v6.9.1: off by default; the read runs only for a pill he lights, or where no brain has her tools).' : `  live kinds: ${live.join(', ')}; ${notClean.length ? `not clean in this run: ${notClean.join(', ')} (Ty ruled open_app and play live knowing each had one false start on the held set)` : 'all clean in this run'}.`);
  return { status: 'pass', code: 'MEASURED', metrics };
};
