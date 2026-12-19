// ── scripts/probe/receipt.mjs (v6.8.6.4 Gate 1b) — the exact-SHA probe receipt ──
//
// Pure functions only (no git, no network, no filesystem), so Linux CI can test every rule with fixtures.
// The receipt is the deliverable: a machine-readable block that anyone can check without the owner.
//
// House rule 1: a receipt carries counts, timings, pass/fail and error codes. Nothing else is allowed in.
// `sanitizeResult` drops every field it does not know, and `privacyFindings` is a last check on the rendered text.
import { createHash } from 'node:crypto';

export const RECEIPT_SCHEMA = 'locai.probe-receipt/1';
export const KIT_VERSION = '1.3.0';   // v6.8.8.9 s9 (0.1): a receipt per run, and its `run`; s10 (Z3): the seat hold and the put-back (`run.seat`)
export const REPOSITORY = 'tylerboor-gif/LocAI-Studio';
/* v6.8.8.4 A6 (item 10): 'not-applicable' is a step that cannot apply on this machine by design (the evals package on the
   CI VM, which has the Command Line Tools only); it is neither a pass, a fail, nor something left undone. v6.8.8.5 Gate 0:
   also a native-simulation step on a push that did not change scripts/tai-native/ (NATIVE_UNCHANGED). */
export const STATUSES = Object.freeze(['pass', 'fail', 'not-run', 'not-applicable']);
export const INVALID_REASONS = Object.freeze(['DIRTY_TREE', 'HEAD_MISMATCH', 'NOT_A_GIT_CHECKOUT']);

const SHA40 = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const STAGE = /^[a-z][a-z0-9-]{1,47}$/;
const PROBE_ID = /^[a-z][a-z0-9-]{1,63}$/;
const CODE = /^[A-Z][A-Z0-9_]{0,63}$/;
const METRIC = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const MACOS = /^\d{1,3}(\.\d{1,3}){0,2}$/;
const MACOS_BUILD = /^[0-9]{2}[A-Z][0-9]{1,5}[a-z]?$/;
const CHIP = /^(Apple M\d{1,2}( Pro| Max| Ultra)?|Apple Silicon|Intel|unknown)$/;
const VERSION = /^\d+(\.\d+){1,4}$/;
const MAX_METRICS = 64;
// v6.8.7.1 (ci stage): a failing or not-run result from a probe marked `"detail": true` in the probe list may carry a
// small map of scrubbed strings (first error line, test title, last event before a timeout, fixture page title). A
// passing result never carries text, and no other probe can. Strings are scrubbed here, not trusted to the probe.
const MAX_DETAIL = 48;
const MAX_DETAIL_CHARS = 240;
/** Budget for the whole comment (GitHub's limit is 65,536 characters). */
export const COMMENT_BUDGET = 60000;

export const isSha = v => typeof v === 'string' && SHA40.test(v);
export const isStage = v => typeof v === 'string' && STAGE.test(v);
export const sha256 = v => createHash('sha256').update(v).digest('hex');

/** Deterministic JSON: object keys sorted at every level. The payload hash is taken over this. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

/** Hash of everything in the receipt except the hash itself. */
export function payloadHash(receipt) {
  const { payloadSha256: _ignored, ...rest } = receipt;
  return sha256(canonical(rest));
}

/** The dedupe key: one comment per exact commit and stage.
 *  v6.8.8 Gate M (item 4c): a run with `--only` gets its own comment. Cause: its key was the stage's, so posting one
 *  step replaced the stage's full receipt for that commit. With `only` the key also names the selected steps (sorted;
 *  a short hash of them when the names do not fit the 120-character key). A full stage run keeps today's key. */
export const RECEIPT_KEY_MAX = 120;
/* v6.8.8.9 s9 (0.1): with a run stamp the key ends `:run.<stamp>`, so every run posts its own comment and two runs of the
   same commit and stage never replace each other. Without one (a receipt from before 0.1) the key is as it was. */
export const RUN_STAMP = /^\d{8}-\d{9}$/;
export function receiptKey(commit, stage, only = null, stamp = null) {
  const base = `probe:${commit}:${stage}`;
  const run = typeof stamp === 'string' && RUN_STAMP.test(stamp) ? `:run.${stamp}` : '';
  const steps = [...new Set((Array.isArray(only) ? only : []).map(s => String(s).trim()).filter(Boolean))].sort();
  if (!steps.length) return base + run;
  const named = `${base}:only.${steps.join('.')}${run}`;
  return named.length <= RECEIPT_KEY_MAX ? named : `${base}:only.${sha256(steps.join(',')).slice(0, 16)}${run}`;
}
/** The full-stage keys of one commit and stage, as a pattern over a comment's upsert marker (with or without a run stamp). */
export const fullStageKeyPattern = (commit, stage) => new RegExp(`<!-- locai:upsert:probe:${commit}:${stage.replace(/[-]/g, '\\-')}(?::run\\.(\\d{8}-\\d{9}))? -->`);

/* 0.1: the receipt names the steps asked for and the settings in force (the kit's own flags). Optional, so every receipt
   made before it still validates. */
const STEP_NAME = /^[a-z][a-z0-9-]{1,63}$/;
const MODEL_KEY = /^[a-z0-9][a-z0-9.-]{1,40}$/;
/* v6.8.8.9 s10 (Z3): the kit's seat hold for the stage and whether it put back the model that was in the seat (kit.mjs
   runStage). Codes only; optional, so a receipt from before it still validates. */
export const SEAT_HOLD_STATES = Object.freeze(['not-needed', 'held', 'refused', 'no-route', 'unreachable', 'none']);
export const PUT_BACK_CODES = Object.freeze(['as-found', 'relaunched', 'stopped', 'held', 'launch-refused', 'stop-refused', 'not-ready', 'unreachable', 'threw', 'not-needed']);
const sanitizeSeat = (s) => (s && typeof s === 'object' && !Array.isArray(s) ? { hold: SEAT_HOLD_STATES.includes(s.hold) ? s.hold : 'none', putBack: PUT_BACK_CODES.includes(s.putBack) ? s.putBack : 'not-needed', putBackDone: s.putBackDone === true } : null);
export function sanitizeRun(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const asked = (Array.isArray(raw.asked) ? raw.asked : []).filter(x => typeof x === 'string' && STEP_NAME.test(x)).slice(0, 64);
  const seat = sanitizeSeat(raw.seat);
  return { asked, only: raw.only === true, withCalls: raw.withCalls === true, onlyList: typeof raw.onlyList === 'string' && STEP_NAME.test(raw.onlyList) ? raw.onlyList : null, model: typeof raw.model === 'string' && MODEL_KEY.test(raw.model) ? raw.model : null, ...(seat ? { seat } : {}) };
}

/** Replace anything that looks personal or secret, drop control characters, cap the length. Idempotent. */
export function scrubText(v) {
  let t = String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/(\/Users\/|\/home\/)[^/\s`'"]+/g, '[home]').replace(/~\/(?=[A-Za-z])/g, '[home]/')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, '[token]')
    .replace(/\b(sk-[A-Za-z0-9_-]{16,}|xai-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,})\b/g, '[key]')
    .replace(/Bearer\s+[A-Za-z0-9._-]{12,}/gi, 'Bearer [token]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----/g, '[private key]')
    .replace(/\b[a-z0-9-]+\.[a-z0-9-]+\.ts\.net\b/gi, '[tailnet host]');
  return t.length > MAX_DETAIL_CHARS ? `${t.slice(0, MAX_DETAIL_CHARS - 1)}…` : t;
}

/** The detail map of a failing/not-run result: METRIC-shaped keys, scrubbed strings, at most MAX_DETAIL entries. */
export function sanitizeDetail(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (Object.keys(out).length >= MAX_DETAIL) break;
    if (!METRIC.test(k) || (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean')) continue;
    const t = scrubText(v);
    if (t) out[k] = t;
  }
  return out;
}

// v6.8.8 Gate 0b (item 4): a probe marked `"freezes": true` in the probe list may carry, in any status, what was running in
// the five longest screen freezes during a Hub job (src/utils/perf/longTasks.ts). Names and numbers only, each in a fixed
// shape: a fixed source word, the entry types the browser offers, and per freeze its length, how many Long Animation
// Frames overlapped it and up to three scripts as file name, function name, invoker type and duration. Anything else in
// it is dropped here, not trusted to the probe.
export const FREEZE_SOURCES = Object.freeze(['LOAF_SCRIPTS', 'LOAF_NO_SCRIPTS', 'LOAF_NO_FRAMES', 'LOAF_UNSUPPORTED', 'NO_FREEZES', 'NOT_MEASURED']);
const FREEZE_NAME = /^[A-Za-z0-9._$<>-]{0,80}$/;
const FREEZE_INVOKER = /^[a-z-]{1,32}$/;
const ENTRY_TYPE = /^[a-z-]{1,40}$/;
export function sanitizeFreezes(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !FREEZE_SOURCES.includes(raw.source)) return null;
  const n = v => (Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
  const script = x => x && typeof x === 'object' && typeof x.file === 'string' && FREEZE_NAME.test(x.file) && typeof x.fn === 'string' && FREEZE_NAME.test(x.fn)
    && typeof x.invoker === 'string' && FREEZE_INVOKER.test(x.invoker);
  return {
    source: raw.source,
    entryTypes: (Array.isArray(raw.entryTypes) ? raw.entryTypes : []).filter(t => typeof t === 'string' && ENTRY_TYPE.test(t)).slice(0, 24),
    worst: (Array.isArray(raw.worst) ? raw.worst : []).filter(w => w && typeof w === 'object' && !Array.isArray(w)).slice(0, 5)
      .map(w => ({ ms: n(w.ms), frames: n(w.frames), scripts: (Array.isArray(w.scripts) ? w.scripts : []).filter(script).slice(0, 3).map(x => ({ file: x.file, fn: x.fn, invoker: x.invoker, ms: n(x.ms) })) })),
  };
}

/**
 * Only a known status, a code, a duration and numeric/boolean metrics survive. Anything else is dropped.
 * `allowDetail` (the probe list's `"detail": true`) lets a failing or not-run result keep a scrubbed `detail` map.
 */
export function sanitizeResult(id, raw, { allowDetail = false, allowFreezes = false } = {}) {
  const status = STATUSES.includes(raw?.status) ? raw.status : 'fail';
  let code = typeof raw?.code === 'string' && CODE.test(raw.code) ? raw.code : (status === 'pass' ? 'OK' : 'UNSPECIFIED');
  if (!STATUSES.includes(raw?.status)) code = 'BAD_PROBE_OUTPUT';
  const durationMs = Number.isFinite(raw?.durationMs) && raw.durationMs >= 0 ? Math.round(raw.durationMs) : 0;
  const metrics = {};
  for (const [k, v] of Object.entries(raw?.metrics ?? {}).slice(0, MAX_METRICS)) {
    if (!METRIC.test(k)) continue;
    if (typeof v === 'boolean') metrics[k] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) metrics[k] = Math.round(v * 1000) / 1000;
  }
  /* v6.8.8.5 session 2 (Gate B, B2): a probe marked `"detailOnPass": true` keeps its (scrubbed) detail on a pass too, so a
     passing ci-model-integration row still says which model's request-shape test passed. `allowDetail === 'always'`. */
  const detail = allowDetail && (status !== 'pass' || allowDetail === 'always') ? sanitizeDetail(raw?.detail) : {};
  const freezes = allowFreezes ? sanitizeFreezes(raw?.freezes) : null;
  return { id, status, code, durationMs, metrics, ...(Object.keys(detail).length ? { detail } : {}), ...(freezes ? { freezes } : {}) };
}

/** Keep the rendered comment under budget: trim passing rows' metrics first, then the longest detail strings. */
export function fitResults(results, size, budget = COMMENT_BUDGET) {
  let out = results.map(r => ({ ...r, metrics: { ...r.metrics }, ...(r.detail ? { detail: { ...r.detail } } : {}), ...(r.freezes ? { freezes: structuredClone(r.freezes) } : {}) }));
  for (const r of out) { if (size(out) <= budget) return out; if (r.freezes) delete r.freezes; }   // Gate 0b: freezes go first
  for (const r of out) { if (size(out) <= budget) return out; if (r.status === 'pass' && Object.keys(r.metrics).length) r.metrics = {}; }
  while (size(out) > budget) {
    const withDetail = out.filter(r => r.detail && Object.keys(r.detail).length);
    if (!withDetail.length) break;
    const r = withDetail.reduce((a, b) => (Object.keys(a.detail).length >= Object.keys(b.detail).length ? a : b));
    const keys = Object.keys(r.detail); delete r.detail[keys[keys.length - 1]];
    if (!Object.keys(r.detail).length) delete r.detail;
  }
  return out;
}

/** Mac facts reduced to their allowed shapes; anything unexpected reads "unknown". */
export function sanitizeMac(raw = {}) {
  const pick = (v, re) => typeof v === 'string' && re.test(v.trim()) ? v.trim() : 'unknown';
  return { macos: pick(raw.macos, MACOS), build: pick(raw.build, MACOS_BUILD), chip: pick(raw.chip, CHIP), locaiVersion: pick(raw.locaiVersion, VERSION), platform: raw.platform === 'darwin' ? 'darwin' : (typeof raw.platform === 'string' && /^[a-z0-9]{2,16}$/.test(raw.platform) ? raw.platform : 'unknown') };
}

export function countResults(results) {
  const notApplicable = results.filter(r => r.status === 'not-applicable').length;
  // Present only when there is one, so every receipt made before the status existed still validates (COUNTS).
  return { pass: results.filter(r => r.status === 'pass').length, fail: results.filter(r => r.status === 'fail').length, notRun: results.filter(r => r.status === 'not-run').length, ...(notApplicable ? { notApplicable } : {}) };
}

/**
 * Build a receipt. `identity` comes from git: { commit, tree, dirty, head, expectedCommit }.
 * The receipt is INVALID (and says why) when the tree is dirty or HEAD is not the commit the stage names.
 */
export function buildReceipt({ identity, stage, probeListSha256, mac, results, startedAt, finishedAt, detailFor = () => false, freezesFor = () => false, run = null }) {
  const reasons = [];
  if (!isSha(identity?.commit)) reasons.push('NOT_A_GIT_CHECKOUT');
  if (identity?.dirty) reasons.push('DIRTY_TREE');
  if (identity?.expectedCommit && identity.expectedCommit !== identity.commit) reasons.push('HEAD_MISMATCH');
  let clean = results.map(r => { const d = detailFor(r.id); return sanitizeResult(r.id, r, { allowDetail: d === 'always' ? 'always' : !!d, allowFreezes: !!freezesFor(r.id) }); });
  const receipt = {
    schema: RECEIPT_SCHEMA,
    repo: REPOSITORY,
    commit: isSha(identity?.commit) ? identity.commit : '0'.repeat(40),
    expectedCommit: isSha(identity?.expectedCommit) ? identity.expectedCommit : null,
    tree: isSha(identity?.tree) ? identity.tree : '0'.repeat(40),
    stage,
    kitVersion: KIT_VERSION,
    probeListSha256,
    validity: reasons.length ? 'INVALID' : 'VALID',
    invalidReasons: reasons,
    mac: sanitizeMac(mac),
    startedAt,
    finishedAt,
    results: clean,
    counts: countResults(clean),
    ...(sanitizeRun(run) ? { run: sanitizeRun(run) } : {}),
  };
  clean = fitResults(clean, rs => renderComment({ ...receipt, results: rs, payloadSha256: '0'.repeat(64) }).length);
  receipt.results = clean;
  receipt.payloadSha256 = payloadHash(receipt);
  return receipt;
}

/** Strict shape check. Returns a list of problems (empty = well formed). Does not judge git facts. */
export function receiptShapeProblems(r) {
  const p = [];
  if (!r || typeof r !== 'object' || Array.isArray(r)) return ['NOT_AN_OBJECT'];
  const keys = ['schema', 'repo', 'commit', 'expectedCommit', 'tree', 'stage', 'kitVersion', 'probeListSha256', 'validity', 'invalidReasons', 'mac', 'startedAt', 'finishedAt', 'results', 'counts', 'payloadSha256'];
  for (const k of Object.keys(r)) if (!keys.includes(k) && k !== 'run') p.push(`UNKNOWN_FIELD:${k}`);
  if ('run' in r && JSON.stringify(sanitizeRun(r.run)) !== JSON.stringify(r.run)) p.push('RUN_SHAPE');
  for (const k of keys) if (!(k in r)) p.push(`MISSING_FIELD:${k}`);
  if (r.schema !== RECEIPT_SCHEMA) p.push('SCHEMA');
  if (r.repo !== REPOSITORY) p.push('REPO');
  if (!isSha(r.commit)) p.push('COMMIT_FORMAT');
  if (r.expectedCommit !== null && !isSha(r.expectedCommit)) p.push('EXPECTED_COMMIT_FORMAT');
  if (!isSha(r.tree)) p.push('TREE_FORMAT');
  if (!isStage(r.stage)) p.push('STAGE_FORMAT');
  if (typeof r.kitVersion !== 'string' || !VERSION.test(r.kitVersion)) p.push('KIT_VERSION');
  if (typeof r.probeListSha256 !== 'string' || !SHA256.test(r.probeListSha256)) p.push('PROBE_LIST_HASH_FORMAT');
  if (!['VALID', 'INVALID'].includes(r.validity)) p.push('VALIDITY');
  if (!Array.isArray(r.invalidReasons) || !r.invalidReasons.every(x => INVALID_REASONS.includes(x))) p.push('INVALID_REASONS');
  else if ((r.validity === 'VALID') !== (r.invalidReasons.length === 0)) p.push('VALIDITY_REASONS_DISAGREE');
  const mac = r.mac && typeof r.mac === 'object' ? r.mac : null;
  if (!mac || JSON.stringify(sanitizeMac(mac)) !== JSON.stringify(Object.fromEntries(['macos', 'build', 'chip', 'locaiVersion', 'platform'].map(k => [k, mac[k]])))) p.push('MAC_FACTS');
  else if (Object.keys(mac).length !== 5) p.push('MAC_FACTS');
  if (typeof r.startedAt !== 'string' || !ISO.test(r.startedAt) || typeof r.finishedAt !== 'string' || !ISO.test(r.finishedAt)) p.push('TIMES');
  else if (Date.parse(r.finishedAt) < Date.parse(r.startedAt)) p.push('TIMES_ORDER');
  if (!Array.isArray(r.results)) p.push('RESULTS');
  else {
    const ids = new Set();
    for (const x of r.results) {
      if (!x || !PROBE_ID.test(x.id ?? '') || ids.has(x.id)) { p.push('RESULT_ID'); continue; }
      ids.add(x.id);
      const hasDetail = 'detail' in x, hasFreezes = 'freezes' in x;
      const expect = { id: x.id, status: x.status, code: x.code, durationMs: x.durationMs, metrics: x.metrics, ...(hasDetail ? { detail: x.detail } : {}), ...(hasFreezes ? { freezes: x.freezes } : {}) };
      if (JSON.stringify(sanitizeResult(x.id, x, { allowDetail: hasDetail ? 'always' : false, allowFreezes: hasFreezes })) !== JSON.stringify(expect) || Object.keys(x).length !== 5 + Number(hasDetail) + Number(hasFreezes)) p.push(`RESULT_SHAPE:${x.id}`);
    }
    if (JSON.stringify(countResults(r.results)) !== JSON.stringify(r.counts)) p.push('COUNTS');
  }
  if (typeof r.payloadSha256 !== 'string' || !SHA256.test(r.payloadSha256)) p.push('PAYLOAD_HASH_FORMAT');
  return p;
}

const RECEIPT_OPEN = '<!-- locai:probe-receipt:begin -->';
const RECEIPT_CLOSE = '<!-- locai:probe-receipt:end -->';

/** A short "what failed and why" list for the human part of the comment (the JSON carries the same detail). */
function failureDetailLines(results) {
  const rows = results.filter(r => r.status !== 'pass' && r.detail);
  if (!rows.length) return [];
  const md = t => String(t).replace(/[|`]/g, "'");
  const out = ['**Failure detail**', ''];
  for (const r of rows) {
    out.push(`- \`${r.id}\` · \`${r.code}\``);
    for (const [k, v] of Object.entries(r.detail)) out.push(`  - ${k}: ${md(v)}`);
  }
  out.push('');
  return out;
}

/** Gate 0b: what was running in the longest freezes, for the human part (the JSON carries the same). */
function freezeLines(results) {
  const rows = results.filter(r => r.freezes);
  if (!rows.length) return [];
  const out = ['**Longest screen freezes and what was running**', ''];
  for (const r of rows) {
    const f = r.freezes;
    out.push(`- \`${r.id}\` · \`${f.source}\`${f.source === 'LOAF_UNSUPPORTED' ? ` · entry types offered: ${f.entryTypes.join(', ') || 'none'}` : ''}`);
    for (const w of f.worst) out.push(`  - ${w.ms} ms · ${w.frames} frame${w.frames === 1 ? '' : 's'} · ${w.scripts.length ? w.scripts.map(x => `${x.fn || '(no name)'} in ${x.file || '(no file)'} (${x.invoker}, ${x.ms} ms)`).join('; ') : 'no scripts named'}`);
  }
  out.push('');
  return out;
}

/** The GitHub comment: a short human summary, then the fenced JSON receipt between markers. */
export function renderComment(receipt, { titles = {} } = {}) {
  const icon = { pass: 'PASS', fail: 'FAIL', 'not-run': 'NOT RUN', 'not-applicable': 'NOT APPLICABLE' };
  const head = receipt.validity === 'VALID'
    ? `### LocAI probe receipt · stage \`${receipt.stage}\` · \`${receipt.commit.slice(0, 12)}\``
    : `### INVALID LocAI probe receipt · stage \`${receipt.stage}\` · \`${receipt.commit.slice(0, 12)}\`\n\n**INVALID — not evidence of passing.** Reasons: ${receipt.invalidReasons.join(', ')}.`;
  const rows = receipt.results.map(r => `| ${titles[r.id] ? `${titles[r.id]} (\`${r.id}\`)` : `\`${r.id}\``} | ${icon[r.status]} | \`${r.code}\` | ${r.durationMs} ms |`);
  const { pass, fail, notRun, notApplicable = 0 } = receipt.counts;
  return [
    head,
    // v6.8.8.5 session 2 (Gate 0): a focus run says so on its first lines.
    ...(receipt.stage === 'sandbox-focus' ? ['', '**FOCUS RUN** (typecheck and the named test files only): not a gate\'s green and not a job\'s CI evidence.'] : []),
    '',
    `macOS ${receipt.mac.macos} (${receipt.mac.build}) · ${receipt.mac.chip} · LocAI ${receipt.mac.locaiVersion} · ${pass} pass · ${fail} fail · ${notRun} not run${notApplicable ? ` · ${notApplicable} not applicable` : ''}`,
    ...(receipt.run ? ['', `Run started ${receipt.startedAt} · steps asked: ${receipt.run.only ? receipt.run.asked.join(', ') : `the whole stage (${receipt.run.asked.length})`} · settings: --with-calls ${receipt.run.withCalls ? 'on' : 'off'}${receipt.run.onlyList ? ` · --only-list ${receipt.run.onlyList}` : ''}${receipt.run.model ? ` · --model ${receipt.run.model}` : ''}${receipt.run.seat ? ` · seat hold: ${receipt.run.seat.hold} · put back: ${receipt.run.seat.putBack}${receipt.run.seat.putBackDone ? '' : ' (not done)'}` : ''}`] : []),
    '',
    '| Probe | Result | Code | Time |',
    '|---|---|---|---|',
    ...rows,
    '',
    ...failureDetailLines(receipt.results),
    ...freezeLines(receipt.results),
    (receipt.results.some(r => r.detail) ? 'Counts, timings, codes and scrubbed failure detail only.' : 'Counts, timings and codes only.') + (receipt.results.some(r => r.freezes) ? ' Freezes: file and function names, invoker types and durations only.' : '') + ' Check this receipt without the owner: `npm run probe:verify -- --sha ' + receipt.commit + ' --stage ' + receipt.stage + '`',
    '',
    RECEIPT_OPEN,
    '```json',
    JSON.stringify(receipt, null, 2),
    '```',
    RECEIPT_CLOSE,
  ].join('\n');
}

/** Pull the receipt back out of a comment body. Returns { receipt } or { error }. */
export function extractReceipt(body) {
  if (typeof body !== 'string') return { error: 'NO_BODY' };
  const a = body.indexOf(RECEIPT_OPEN), b = body.indexOf(RECEIPT_CLOSE);
  if (a < 0 || b < a) return { error: 'NO_RECEIPT_BLOCK' };
  if (body.indexOf(RECEIPT_OPEN, a + 1) >= 0) return { error: 'MULTIPLE_RECEIPT_BLOCKS' };
  const m = /^\s*```json\n([\s\S]*)\n```\s*$/.exec(body.slice(a + RECEIPT_OPEN.length, b));
  if (!m) return { error: 'RECEIPT_NOT_FENCED_JSON' };
  try { return { receipt: JSON.parse(m[1]) }; } catch { return { error: 'RECEIPT_JSON_PARSE' }; }
}

/**
 * Last line of defence for house rule 1: refuse to post text that looks personal or secret.
 * Returns finding codes (empty = nothing found). The receipt itself can't carry free text, so a finding here
 * means a bug; the kit refuses to post rather than trusting itself.
 */
export function privacyFindings(text) {
  const checks = [
    ['HOME_PATH', /(\/Users\/[^/\s`]+|\/home\/[^/\s`]+|~\/[A-Za-z])/],
    ['EMAIL', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/],
    ['GITHUB_TOKEN', /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
    ['API_KEY', /\b(sk-[A-Za-z0-9_-]{16,}|xai-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,})\b/],
    ['BEARER', /Bearer\s+[A-Za-z0-9._-]{12,}/i],
    ['PRIVATE_KEY', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
    ['TAILNET_HOST', /\b[a-z0-9-]+\.[a-z0-9-]+\.ts\.net\b/i],
  ];
  return checks.filter(([, re]) => re.test(text)).map(([code]) => code);
}
