// v6.8.8.2 Gate A (A4) — stage pcc-1: Apple's Private Cloud Compute through macOS 27's `fm serve`, measured on Ty's Mac
// before it sits in TIA's deep seat (house rule 15). The launcher supervises `fm serve` and owns the client
// (scripts/locai-pcc-service.mjs); every call here goes through its /tai/pcc/chat route, so each one also lands in the
// launcher's receipts and the usage log. The stage spends about 10 calls of Apple's private-cloud allowance:
//   (a) 2 × "count slowly from 1 to 40" and 3 × a real-size prompt (5 calls)
//   (b) the largest prompt it accepts: 8K, 16K, 32K, 64K characters of filler, stopping at the first error (up to 4 calls)
//   (c) one harmless test tool in the request (1 call)
//   (e) the same real-size prompt on `system` (Apple's on-device model, through the same server): no private-cloud calls
//   (d) Apple's quota state before (first step) and after (last step)
// The real-size prompt is Qwen's own, built from the app's code (persona, capability list, handover note, recalled
// memories in Qwen's full form, a six-turn history, the turn note) with synthetic memories, note and history written
// here: never Ty's. Results are numbers, booleans and codes; never a prompt or a reply.
import { launcher, planCalls, allowanceNotRun } from './launcher-client.mjs';
import { PICTURES, pictureImage, answerHits } from './onit-a-apple-picture-pictures.mjs';
import { bundleApp } from './pickup-lib.mjs';

export const STAGE = 'pcc-1';
export const CALLS_LINE = "pcc-1 spends about 11 calls of Apple's private-cloud allowance (5 for speed, up to 4 for the size limit, 1 for tools, 1 for a picture). Apple's on-device comparison spends none.";
/** Gate A's stop rule (PLAN.md): over this on median, the real-size prompt is too slow for the deep seat. */
export const FIRST_TEXT_LIMIT_MS = 4000;
/** Gate A's stop rule: the largest accepted prompt must be at least this many characters. */
export const MIN_LARGEST_CHARS = 16_000;
export const SIZE_STEPS = Object.freeze([8_000, 16_000, 32_000, 64_000]);
export const REAL_SIZE_TARGET_CHARS = 6_000;   // about 1,500 tokens at four characters a token
export const COUNT_PROMPT = 'Count slowly from 1 to 40, one number per line, nothing else.';
export const REAL_QUESTION = 'Given what we talked about, what should I do first tomorrow morning, and why?';
export const TEST_TOOL = Object.freeze({ type: 'function', function: { name: 'probe_time_of_day', description: 'Returns the time of day as a short word (morning, afternoon or evening). It changes nothing.', parameters: { type: 'object', properties: {}, required: [] } } });
export const TOOL_PROMPT = 'Use the probe_time_of_day tool to find the time of day, then say it in one word.';

/** Synthetic memories, handover note and history: a made-up owner, unrelated to Ty. */
export const SYNTHETIC_MEMORIES = Object.freeze([
  'The owner keeps a spare set of guitar strings in the top drawer of the desk.',
  'The owner prefers meetings after ten in the morning.',
  'The owner is learning to bake sourdough and feeds the starter on Sundays.',
  'The owner asked to be reminded to renew the library card in the spring.',
  'The owner likes replies that get to the point.',
  'The owner is mixing a four-track demo and wants the vocals brighter.',
]);
export const SYNTHETIC_NOTE = 'Last time: the owner planned the week around a demo mix, asked for a reminder about the library card, and wanted short answers.';
export const SYNTHETIC_HISTORY = Object.freeze([
  ['I want to get the demo finished this week. Where do I start?', 'Start with the rough balance: set the drums and bass first, then bring the vocals in on top. Once the balance holds, you can brighten the vocals with a gentle high shelf.'],
  ['The vocals sound dull next to the guitars.', 'Try a small boost around 8 to 10 kHz on the vocal and a little cut around 2 to 3 kHz on the guitars, so they stop competing for the same space.'],
  ['Should I compress the vocals before or after that?', 'Usually EQ first to remove what you do not want, compress, then a final gentle EQ for tone. Keep the compression light so the take still breathes.'],
  ['What about the library card?', 'You asked to be reminded in the spring. It is not due yet; I will bring it up when spring comes.'],
  ['I also need to bake on Sunday.', 'Then feed the starter on Saturday evening so it is lively by Sunday morning. That leaves the afternoon for the mix.'],
  ['Can you keep it short tomorrow?', 'Yes. I will keep answers short and to the point.'],
]);

/** The app's own code for the real-size prompt, bundled once per run. */
export const appCode = (root) => bundleApp(root, [
  "import { qwenSystemPrefix } from './src/utils/tai/qwenPrompt';",
  "import { BRAIN_MANIFESTS } from './src/utils/tai/brains/manifests';",
  "export { qwenSystemPrefix, BRAIN_MANIFESTS };",
  "export { QWEN_TURN_NOTE_HEADER } from './src/utils/tai/persona';",
  "export { nowLine } from './src/utils/tai/now';",
  "export { packMemory } from './src/utils/tai/memory/packer';",
  "export { resolveTaiCapabilities } from './src/utils/tai/capabilities/resolve';",
  "export { fullCapabilityFacts } from './src/utils/tai/capabilities/capabilityList';",
  "export { CLOUD_PREF_DEFAULTS } from './src/utils/tai/cloudPrefs';",
].join('\n'), 'pcc-1');

/** A fixed capability snapshot (LocAI's read senses as the resolver gives them), as afm-3's probe uses. Pure. */
export function capabilityFacts(m) {
  const mod = (id, extra = {}) => ({ id, version: '1', operations: [], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
  const snap = m.resolveTaiCapabilities({ asOf: 1, native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming'], permission: { calendar: 'granted' } }), mod('spotlight', { operations: ['search'] }), mod('shortcuts', { operations: ['list', 'run'] })] } } },
    consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }, { id: 'spotlight', kind: 'standing', armed: true, scopes: ['/Users/probe'] }] },
    shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { ...m.CLOUD_PREF_DEFAULTS },
    reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': false, 'TAI ChatGPT': false }, navigator: true });
  return m.fullCapabilityFacts(snap);
}

/** Qwen's messages for one real-size turn (qwenResponder.ts's order: system; history; the final user message with the turn
 *  note, recalled memory and "Ty asks: "). History replies are lengthened with more of the same synthetic text until the
 *  whole prompt is about REAL_SIZE_TARGET_CHARS. Pure given `m`. */
export function realSizeMessages(m, { target = REAL_SIZE_TARGET_CHARS } = {}) {
  const system = m.qwenSystemPrefix({ brain: m.BRAIN_MANIFESTS.qwen, capabilityFacts: capabilityFacts(m), handoverNote: SYNTHETIC_NOTE });
  const memory = m.packMemory(SYNTHETIC_MEMORIES.map((text, i) => ({ memory: { id: `probe-pcc1-${i}`, text, tier: 'noticed', kind: 'fact' } })), 'full').text;
  const note = `${m.QWEN_TURN_NOTE_HEADER}\n${m.nowLine()}`;
  const final = { role: 'user', content: [note, memory, `Ty asks: ${REAL_QUESTION}`].filter(Boolean).join('\n\n') };
  const history = SYNTHETIC_HISTORY.flatMap(([q, a]) => [{ role: 'user', content: `Ty asks: ${q}` }, { role: 'assistant', content: a }]);
  const chars = () => system.length + final.content.length + history.reduce((n, x) => n + x.content.length, 0);
  for (let round = 0; chars() < target && round < 8; round++)
    for (const h of history) if (h.role === 'assistant' && chars() < target) h.content += ` ${SYNTHETIC_HISTORY[round % SYNTHETIC_HISTORY.length][1]}`;
  const messages = [{ role: 'system', content: system }, ...history, final];
  return { messages, chars: chars(), systemChars: system.length, historyTurns: SYNTHETIC_HISTORY.length };
}
/** Filler of exactly `n` characters (plain sentences, nothing personal) and a short question after it. Pure. */
export function fillerMessages(n) {
  const unit = 'The quick brown fox jumps over the lazy dog near the quiet river bank. ';
  const body = unit.repeat(Math.ceil(n / unit.length)).slice(0, n);
  return [{ role: 'user', content: `${body}\n\nHow many words are in the first sentence above? Answer with one number.` }];
}

/** Reads the launcher's NDJSON from /tai/pcc/chat: the receipt (and how many text pieces and tool calls came). */
export async function pccCall(ctx, body, timeoutMs = 120_000) {
  const f = ctx.fetchImpl ?? fetch;
  try {
    const r = await f('http://127.0.0.1:8890/tai/pcc/chat', { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' }, body: JSON.stringify({ purpose: 'probe', ...body }), signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });
    if (!r.ok) return { ok: false, status: r.status, receipt: null };
    const text = await r.text();
    let receipt = null, pieces = 0, tools = 0;
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      let j; try { j = JSON.parse(line); } catch { continue; }
      if (j.type === 'text') { pieces++; if (typeof j.text === 'string') ctx.onText?.(j.text); }
      if (j.type === 'tool') tools++;   // v6.8.8.7 s1 (P2): a whole tool call (was 'tool-call', its name only)
      if (j.type === 'done' || j.type === 'error') receipt = j.receipt ?? null;
    }
    return { ok: !!receipt?.ok, status: r.status, receipt, pieces, tools };
  } catch (e) {
    const code = e?.cause?.code ?? e?.code;
    return { ok: false, status: 0, notRunning: code === 'ECONNREFUSED', timeout: e?.name === 'TimeoutError', receipt: null };
  }
}
const median = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2); };
const errDetail = (rc) => (rc?.error ? { errorCode: String(rc.error.code).slice(0, 40), ...(rc.error.body ? { errorBody: String(rc.error.body).slice(0, 200) } : {}), httpStatus: rc.httpStatus ?? 0 } : {});
const QUOTA_CODE = { 'below-limit': 0, 'approaching-limit': 1, 'limit-reached': 2 };
/** Ty, 11-25: a 503 is fm saying the model is unavailable ("Private Cloud Compute is not available in this context"),
 *  so nothing about tools or size was measured. That is NOT RUN, never an answer about the request. */
const unavailable = (t) => (t?.receipt?.httpStatus ?? t?.status) === 503;

/** Not ready → a NOT RUN or FAIL row with the launcher's words. Pure. */
export function serveResult(s, quota) {
  if (s.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!s.ok) return { status: 'fail', code: `HTTP_${s.status || 'ERROR'}` };
  const b = s.body ?? {};
  const metrics = { serveReady: b.state === 'ready', fmFound: !!b.fm, portOffered: b.flags?.port === true, port: b.port ?? 0, restarts: b.restarts ?? 0, upMinutes: b.upMs != null ? Math.round(b.upMs / 60_000) : -1,
    loopbackSaid: b.banner?.loopback === true, quotaBefore: QUOTA_CODE[quota?.appleState] ?? -1, callsToday: b.usage?.today?.calls ?? 0, learnedFrom: b.usage?.learned?.learnedFrom ?? 0,
    // A1b (Ty, 11-25): which route proved pcc at start (tty 1, Terminal window 2, none 0; -1 an older launcher) and its check
    pccRoute: ({ tty: 1, window: 2, plain: 0 })[b.route] ?? -1, pccAvailable: b.pccCheck?.available === true ? 1 : b.pccCheck?.available === false ? 0 : -1 };
  const routeDetail = b.pccCheck ? { route: String(b.route ?? 'none'), tried: (b.pccCheck.tried ?? []).map(t => `${t.route}:${t.code}${t.httpStatus ? `:${t.httpStatus}` : ''}`).join(',').slice(0, 160) } : {};
  if (b.state === 'missing' || b.state === 'unsupported') return { status: 'not-run', code: 'FM_MISSING', metrics, detail: { reason: String(b.reason ?? '').slice(0, 200) } };
  if (b.state !== 'ready') return { status: 'fail', code: b.state === 'port-clash' ? 'PORT_CLASH' : b.state === 'window-closed' ? 'WINDOW_CLOSED' : 'SERVE_NOT_RUNNING', metrics, detail: { state: String(b.state), reason: String(b.reason ?? '').slice(0, 200), ...(b.lastExit ? { lastExit: `${b.lastExit.signal ?? b.lastExit.code}` } : {}) } };
  if (b.pccCheck?.available === false) return { status: 'fail', code: 'PCC_NOT_IN_TERMINAL', metrics, detail: routeDetail };
  return { status: 'pass', code: 'SERVE_RUNNING', metrics, ...(b.pccCheck ? { detail: routeDetail } : {}) };
}
/** (a) Pure verdict over the five calls. */
export function speedResult(count, real, realChars) {
  const ms = (xs, k) => median(xs.map(x => x.receipt?.[k]));
  const metrics = { countCalls: count.length, countOk: count.filter(x => x.ok).length, countFirstTextMs: ms(count, 'firstTextMs') ?? -1, countTotalMs: ms(count, 'totalMs') ?? -1,
    realCalls: real.length, realOk: real.filter(x => x.ok).length, realFirstTextMedianMs: ms(real, 'firstTextMs') ?? -1, realTotalMedianMs: ms(real, 'totalMs') ?? -1,
    realFirstTextWorstMs: Math.max(-1, ...real.map(x => x.receipt?.firstTextMs ?? -1)), realPromptChars: realChars, realPromptTokensEstimate: Math.round(realChars / 4), realOutputChars: median(real.map(x => x.receipt?.outputChars)) ?? -1, limitMs: FIRST_TEXT_LIMIT_MS };
  const failed = [...count, ...real].find(x => !x.ok);
  if (!metrics.realOk) return { status: 'fail', code: 'REAL_SIZE_FAILED', metrics, detail: errDetail(failed?.receipt) };
  if (metrics.realFirstTextMedianMs > FIRST_TEXT_LIMIT_MS) return { status: 'fail', code: 'FIRST_TEXT_OVER_4S', metrics };
  return { status: 'pass', code: metrics.realOk < real.length || metrics.countOk < count.length ? 'FAST_ENOUGH_SOME_FAILED' : 'FAST_ENOUGH', metrics, ...(failed ? { detail: errDetail(failed.receipt) } : {}) };
}
/** (b) Pure verdict over the size steps tried in order. */
export function sizeResult(tries) {
  const ok = tries.filter(t => t.ok), firstFail = tries.find(t => !t.ok);
  const largest = ok.length ? Math.max(...ok.map(t => t.chars)) : 0;
  const metrics = { stepsTried: tries.length, largestAcceptedChars: largest, firstRefusedChars: firstFail?.chars ?? -1, firstRefusedStatus: firstFail?.receipt?.httpStatus ?? firstFail?.status ?? -1, minimumChars: MIN_LARGEST_CHARS,
    ...Object.fromEntries(tries.map(t => [`firstTextMsAt${Math.round(t.chars / 1000)}k`, t.receipt?.firstTextMs ?? -1])) };
  if (largest < MIN_LARGEST_CHARS && unavailable(firstFail)) return { status: 'not-run', code: 'PCC_UNAVAILABLE', metrics, detail: errDetail(firstFail?.receipt) };
  if (largest < MIN_LARGEST_CHARS) return { status: 'fail', code: 'LARGEST_UNDER_16K', metrics, detail: errDetail(firstFail?.receipt) };
  return { status: 'pass', code: firstFail ? 'LIMIT_FOUND' : 'ALL_SIZES_ACCEPTED', metrics, ...(firstFail ? { detail: errDetail(firstFail.receipt) } : {}) };
}
/** (c) Pure verdict: honoured (a tool call came back), ignored (an answer without one) or rejected (an error). */
export function toolsResult(t) {
  const metrics = { toolCallsReturned: t.receipt?.toolCalls ?? t.tools ?? 0, httpStatus: t.receipt?.httpStatus ?? t.status ?? -1, finishedWithToolCalls: t.receipt?.finishReason === 'tool_calls' };
  if (!t.receipt) return { status: 'fail', code: t.notRunning ? 'LOCAI_NOT_RUNNING' : 'NO_RECEIPT', metrics };
  if (!t.ok && unavailable(t)) return { status: 'not-run', code: 'PCC_UNAVAILABLE', metrics, detail: errDetail(t.receipt) };
  // Rejected means the request was refused (4xx). Any other failure (5xx, transport, ended early) measured nothing.
  if (!t.ok && metrics.httpStatus >= 400 && metrics.httpStatus < 500) return { status: 'pass', code: 'TOOLS_REJECTED', metrics, detail: errDetail(t.receipt) };
  if (!t.ok) return { status: 'fail', code: 'TOOLS_CALL_FAILED', metrics, detail: errDetail(t.receipt) };
  return { status: 'pass', code: metrics.toolCallsReturned > 0 ? 'TOOLS_HONOURED' : 'TOOLS_IGNORED', metrics };
}
/** (e) Pure: the on-device model through the same server. */
export function systemResult(real, realChars) {
  const ms = (k) => median(real.map(x => x.receipt?.[k]));
  const metrics = { calls: real.length, ok: real.filter(x => x.ok).length, firstTextMedianMs: ms('firstTextMs') ?? -1, totalMedianMs: ms('totalMs') ?? -1, promptChars: realChars };
  if (!metrics.ok) return { status: 'fail', code: 'SYSTEM_FAILED', metrics, detail: errDetail(real.find(x => !x.ok)?.receipt) };
  return { status: 'pass', code: 'SYSTEM_MEASURED', metrics };
}
/** (d) Pure: Apple's state after against before. */
export function quotaAfterResult(before, after, spent) {
  const metrics = { quotaBefore: QUOTA_CODE[before?.appleState] ?? -1, quotaAfter: QUOTA_CODE[after?.appleState] ?? -1, callsSpent: spent, resetInHours: Number.isFinite(after?.resetAt) ? Math.round((after.resetAt - Date.now()) / 360_000) / 10 : -1 };
  if (metrics.quotaAfter < 0) return { status: 'not-run', code: 'QUOTA_NOT_READ', metrics, ...(after?.problem ? { detail: { problem: String(after.problem).slice(0, 80) } } : {}) };
  return { status: 'pass', code: metrics.quotaAfter === metrics.quotaBefore ? 'QUOTA_UNCHANGED' : 'QUOTA_CHANGED', metrics };
}

/* ── the steps (ctx: the kit's; ctx.pcc1 carries what earlier steps learned within one run) ── */
const shared = (ctx) => (ctx.pcc1 ??= globalThis.__locaiPcc1 ??= { spent: 0, before: null, prompt: null });
/* v6.8.8.7 s2 (Gate A4): the stage asks the account once, in its first step, for its whole spend; a step that spends finds
   the answer here and does not run when it was no. */
const PCC1_CALLS = 11;
const readyOr = async (ctx) => { const sh = shared(ctx); sh.allowance ??= await planCalls(ctx, { planned: PCC1_CALLS }); if (!sh.allowance.allowed) return { notRun: allowanceNotRun(sh.allowance) }; const s = await launcher(ctx, '/tai/pcc/status'); if (s.notRunning) return { notRun: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } }; if (s.body?.state !== 'ready') return { notRun: { status: 'not-run', code: 'SERVE_NOT_RUNNING', detail: { state: String(s.body?.state ?? 'unknown') } } }; return {}; };
async function realPrompt(ctx) { const sh = shared(ctx); if (!sh.prompt) sh.prompt = realSizeMessages(ctx.app ?? await appCode(ctx.root)); return sh.prompt; }

export async function runServe(ctx) {
  ctx.out?.write?.(`  ${CALLS_LINE}\n`);
  shared(ctx).allowance = await planCalls(ctx, { planned: PCC1_CALLS });
  ctx.event?.('reading fm serve and Apple\'s quota');
  const s = await launcher(ctx, '/tai/pcc/status');
  const q = s.ok ? (await launcher(ctx, '/tai/pcc/quota')).body : null;
  shared(ctx).before = q;
  return serveResult(s, q);
}
export async function runSpeed(ctx) {
  const r = await readyOr(ctx); if (r.notRun) return r.notRun;
  const p = await realPrompt(ctx), count = [], real = [];
  for (let i = 0; i < 2; i++) { ctx.event?.(`count to 40, call ${i + 1} of 2`); count.push(await pccCall(ctx, { requestId: `probe-pcc1-count-${i}`, messages: [{ role: 'user', content: COUNT_PROMPT }] })); shared(ctx).spent++; }
  for (let i = 0; i < 3; i++) { ctx.event?.(`real-size prompt, call ${i + 1} of 3`); real.push(await pccCall(ctx, { requestId: `probe-pcc1-real-${i}`, messages: p.messages, maxTokens: 300 })); shared(ctx).spent++; }
  return speedResult(count, real, p.chars);
}
export async function runSize(ctx) {
  const r = await readyOr(ctx); if (r.notRun) return r.notRun;
  const tries = [];
  for (const n of SIZE_STEPS) {
    ctx.event?.(`${n / 1000}K characters`);
    const t = await pccCall(ctx, { requestId: `probe-pcc1-size-${n}`, messages: fillerMessages(n), maxTokens: 20 }, 180_000); shared(ctx).spent++;
    tries.push({ ...t, chars: n });
    if (!t.ok) break;
  }
  return sizeResult(tries);
}
export async function runTools(ctx) {
  const r = await readyOr(ctx); if (r.notRun) return r.notRun;
  ctx.event?.('one harmless test tool');
  const t = await pccCall(ctx, { requestId: 'probe-pcc1-tools', messages: [{ role: 'user', content: TOOL_PROMPT }], tools: [TEST_TOOL], maxTokens: 60 }); shared(ctx).spent++;
  return toolsResult(t);
}
export async function runSystem(ctx) {
  const r = await readyOr(ctx); if (r.notRun) return r.notRun;
  const p = await realPrompt(ctx), real = [];
  for (let i = 0; i < 3; i++) { ctx.event?.(`on-device model, call ${i + 1} of 3`); real.push(await pccCall(ctx, { requestId: `probe-pcc1-system-${i}`, model: 'system', messages: p.messages, maxTokens: 300 })); }
  return systemResult(real, p.chars);
}
export async function runQuotaAfter(ctx) {
  const s = await launcher(ctx, '/tai/pcc/quota');
  if (s.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const sh = shared(ctx);
  return quotaAfterResult(sh.before, s.body, sh.spent);
}

/* ── v6.8.8.2 Gate B (B4): Qwen's cold load on this Mac, for "Qwen on demand" ── */
export const QWEN_COLD_LIMIT_MS = 8000;
/** Pure verdict. Over 8 s is not a failure: GATE_B.md then offers keeping Qwen resident while a conversation is live. */
export function qwenColdResult(r) {
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (r.notInstalled) return { status: 'not-run', code: 'QWEN_NOT_INSTALLED' };
  const metrics = { coldLoadMs: r.ms ?? -1, wasLoaded: r.wasLoaded === true, limitMs: QWEN_COLD_LIMIT_MS };
  if (!r.ready) return { status: 'fail', code: r.failed ? 'QWEN_FAILED' : 'QWEN_NOT_READY_IN_120S', metrics, ...(r.reason ? { detail: { reason: String(r.reason).slice(0, 200) } } : {}) };
  return { status: 'pass', code: r.ms > QWEN_COLD_LIMIT_MS ? 'COLD_LOAD_OVER_8S' : 'COLD_LOAD_UNDER_8S', metrics };
}
export async function runQwenCold(ctx) {
  const s0 = await launcher(ctx, '/tai/local/status');
  if (s0.notRunning) return qwenColdResult({ notRunning: true });
  const c = s0.body?.configured;
  if (c && (!c.pythonExists || !c.modelExists)) return qwenColdResult({ notInstalled: true });
  const wasLoaded = s0.body?.state === 'ready';
  if (wasLoaded) { ctx.event?.('stopping Qwen to time a cold load'); await launcher(ctx, '/tai/local/stop', {}); for (let i = 0; i < 40; i++) { const s = await launcher(ctx, '/tai/local/status'); if (s.body?.state !== 'ready' && s.body?.state !== 'stopping') break; await new Promise(r => setTimeout(r, 250)); } }
  ctx.event?.('loading Qwen from cold');
  const t0 = Date.now();
  const l = await launcher(ctx, '/tai/local/launch', {});
  if (!l.ok) return qwenColdResult({ ready: false, wasLoaded, reason: l.body?.error });
  for (let end = t0 + 120_000; Date.now() < end; await new Promise(r => setTimeout(r, 200))) {
    const s = await launcher(ctx, '/tai/local/status');
    if (s.body?.state === 'ready') { const ms = Date.now() - t0; if (!wasLoaded) await launcher(ctx, '/tai/local/stop', {}); return qwenColdResult({ ready: true, ms, wasLoaded }); }
    if (s.body?.state === 'failed') return qwenColdResult({ ready: false, failed: true, wasLoaded, reason: s.body?.lastError?.message });
  }
  return qwenColdResult({ ready: false, wasLoaded });
}

/* ── v6.8.8.2 after Gate B (B6, Ty 11-25): does the private cloud take a picture? ── */
/** The synthetic picture asked about (one of the probe kit's own five; never Ty's). */
export const IMAGE_PICTURE_ID = 'blue-square';
/** Pure verdict: taken (a right answer about the picture), ignored (an answer that does not see it), refused (the request was
 *  turned down), or NOT RUN when the private cloud was unavailable. The verdict word is recorded on this Mac for TIA's
 *  picture routing (/tai/pcc/capability); the answer text never leaves the probe. */
export function imageResult(t, hit) {
  const metrics = { httpStatus: t.receipt?.httpStatus ?? t.status ?? -1, firstTextMs: t.receipt?.firstTextMs ?? -1, totalMs: t.receipt?.totalMs ?? -1, outputChars: t.receipt?.outputChars ?? 0, answerRight: hit === true };
  if (!t.receipt) return { status: 'fail', code: t.notRunning ? 'LOCAI_NOT_RUNNING' : 'NO_RECEIPT', metrics };
  if (!t.ok && unavailable(t)) return { status: 'not-run', code: 'PCC_UNAVAILABLE', metrics, detail: errDetail(t.receipt) };
  if (!t.ok && metrics.httpStatus >= 400 && metrics.httpStatus < 500) return { status: 'pass', code: 'IMAGE_REFUSED', verdict: 'refused', metrics, detail: errDetail(t.receipt) };
  if (!t.ok) return { status: 'fail', code: 'IMAGE_CALL_FAILED', metrics, detail: errDetail(t.receipt) };
  return hit ? { status: 'pass', code: 'IMAGE_TAKEN', verdict: 'taken', metrics } : { status: 'pass', code: 'IMAGE_IGNORED', verdict: 'ignored', metrics };
}
export async function runImage(ctx) {
  const r = await readyOr(ctx); if (r.notRun) return r.notRun;
  const pic = PICTURES.find(p => p.id === IMAGE_PICTURE_ID), image = pictureImage(IMAGE_PICTURE_ID);
  ctx.event?.('one synthetic picture (a blue square)');
  let answer = '';
  const t = await pccCall({ ...ctx, onText: (x) => { answer += x; } }, { requestId: 'probe-pcc1-image', messages: [{ role: 'user', content: pic.question }], image: { mime: image.mime, base64: image.base64 }, maxTokens: 60 }); shared(ctx).spent++;
  const out = imageResult(t, answerHits(pic, answer));
  if (out.verdict) { const w = await launcher(ctx, '/tai/pcc/capability', { image: out.verdict }); out.metrics.recorded = w.ok === true; }
  const { verdict: _v, ...row } = out;
  return row;
}
