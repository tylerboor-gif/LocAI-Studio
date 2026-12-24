/** v6.8.8.2 Gate A — Apple's Private Cloud Compute through macOS 27's own `fm serve`, supervised by the launcher.
 *
 * `fm` is part of macOS 27 (`/usr/bin/fm`). Nothing is installed or downloaded for it (house rule 5). On a Mac without it
 * the service says so (state `missing`) and TIA keeps the "TAI Cloud" shortcut lane exactly as before.
 *
 *   A1  the supervisor: `fm serve` as a child process (the Qwen worker's pattern: locai-qwen-service.mjs), loopback only,
 *       on a port LocAI owns when `fm serve --help` offers `--port` (else the default 1976, and a clash is reported, never
 *       killed: LocAI stops only the child it started). A health check (`GET /health`) after start and every 30 s; a lost
 *       or unhealthy server restarts with backoff (1 s, 2 s, 5 s, 15 s, 30 s, then every 60 s); stopped on quit.
 *   A2  the client: OpenAI Chat Completions, `stream: true`, model `pcc` (or `system`, on device, for comparison), with
 *       abort and one receipt per call: time to first text, total time, prompt and output characters, HTTP status, and on
 *       failure the error body's first 200 characters. A receipt never holds prompt or reply text.
 *   A3  the quota log: every PCC call (this client, or the "TAI Cloud" shortcut reported by the page) appends
 *       {at, ok, httpStatus, appleState, resetAt, via} to `.locai/tai/pcc/usage.jsonl`, Apple's state read just after the
 *       call; 60 days are kept. From it: "Private cloud today" and how many calls fit before Apple says "approaching" and
 *       "reached" ("learned from N days").
 *
 *   A1b (Ty, 11-25) where `fm serve` runs. Ty's pcc-1 on c94ca5e7: every `pcc` call was HTTP 503 "Model 'pcc' is
 *       unavailable: Private Cloud Compute is not available in this context. Please use the Terminal app." In his Terminal,
 *       `fm respond --model pcc` works, and works under `env -i`, but fails the same way with stdin, stdout and stderr all
 *       redirected: fm serves `pcc` only when attached to a terminal. Gate A spawned it with stdio ['ignore','pipe','pipe'].
 *       So each start tries, in order, and keeps the first that one tiny `pcc` call proves (Ty's rulings: a real terminal,
 *       never an imitation; no entitlement path):
 *         tty      `npm run dev`'s own Terminal session: fm serve's stdin is the launcher's controlling terminal (/dev/tty),
 *                  its output still goes to LocAI's log. Skipped when LocAI has no controlling terminal.
 *         window   a Terminal window titled "LocAI private cloud" (AppleScript `do script`, minimised), its fm serve's
 *                  PID recorded, used as a client, stopped when LocAI quits. Closing that window turns the private cloud
 *                  off; LocAI does not reopen it until Ty restarts it.
 *         plain    neither worked: fm serve as Gate A ran it (on device only), and the "TAI Cloud" shortcut stays the
 *                  private cloud's lane. Native capabilities says why.
 *
 * Routes (the launcher's guard: loopback Host and Origin, X-LocAI-Client):
 *   GET  /tai/pcc/status     supervisor state, the last receipts, today and what was learned
 *   POST /tai/pcc/chat       {requestId, messages, model?, maxTokens?, temperature?, tools?, purpose?} → NDJSON:
 *                            {type:'text',text} … {type:'tool',name,arguments} … {type:'done',receipt} | {type:'error',code,message,receipt,call}
 *                            (v6.8.8.7 s1 P2: a tool call is sent once it is whole, its arguments bounded to TOOL_ARGUMENTS_CHARS;
 *                            at most MAX_TOOLS tools of MAX_TOOLS_CHARS are passed on)
 *   POST /tai/pcc/generate   the deep seat's call (Qwen's stream protocol); v6.8.8.7 s2 (T1): tools? as /chat, and the
 *                            messages may carry the model's tool call and the tool's result; {type:'tool',name,arguments,id}
 *   POST /tai/pcc/cancel     {requestId}
 *   POST /tai/pcc/usage      {ok, via:'shortcut', httpStatus?, route?, limit?, code?, purpose?}   a shortcut call, logged with Apple's state read now
 *   GET  /tai/pcc/quota      Apple's quota state, read now (the probe's before and after)
 *   GET  /tai/pcc/account    v6.8.8.7 s2 (Gate A): the account of the last 24 hours per route (locai-pcc-account.mjs)
 *   POST /tai/pcc/plan       {purpose, planned, route?}: may a check spend that many calls now, in words (A4)
 *   POST /tai/pcc/restart    the owner's restart (Native capabilities)
 */
import { ZERO_EGRESS_CODE } from './zero-egress.mjs';
import { spawn as nodeSpawn, execFile, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, openSync, closeSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { guardRequest, readBoundedJson, portAnswers } from './locai-local-services.mjs';
import { accountOf, planCheck, mayCall, isLimitReceipt, useOf } from './locai-pcc-account.mjs';

export const FM_PATHS = Object.freeze(['/usr/bin/fm', '/usr/local/bin/fm', '/opt/homebrew/bin/fm']);
/** `fm serve`'s own default (Ty's Terminal, 11-24) and the port LocAI owns for it when `--port` is offered. */
export const FM_DEFAULT_PORT = 1976;
export const LOCAI_FM_PORT = 8896;
export const PCC_MODELS = Object.freeze(['pcc', 'system']);
export const RESTART_BACKOFF_MS = Object.freeze([1000, 2000, 5000, 15_000, 30_000, 60_000]);
export const HEALTH_EVERY_MS = 30_000;
export const READY_TIMEOUT_MS = 20_000;
export const USAGE_KEEP_DAYS = 60;
export const RECEIPTS_KEPT = 50;
/** At most this many PCC calls at once (a live turn and a check-up step); more are refused as busy, never queued. */
export const MAX_IN_FLIGHT = 2;
const REQUEST_ID = /^[a-zA-Z0-9_:.-]{1,100}$/;
const ROLES = new Set(['system', 'user', 'assistant', 'tool']);
const APPLE_STATES = new Set(['below-limit', 'approaching-limit', 'limit-reached']);
/** v6.8.8.2 Gate B: the deep seat's prompt budget, from Gate A's measurement on Ty's Mac (pcc-1 on c2f7a714): every size to
 *  64,000 characters was accepted; first text 1.1 s at 8K, 1.7 s at 16K, 2.9 s at 32K, 5.5 s at 64K. B8 (Ty, 11-25): 64,000
 *  (his f7101dbb run: 64K accepted, 6.1 s first text at 64K; ordinary deep prompts are about 6,000 and answer in about 1.2 s). */
export const PCC_PROMPT_BUDGET_CHARS = 64_000;
/** v6.8.8.2 B6: what pcc-1's pcc1-image found the private cloud does with a picture. Only `taken` sends pictures there. */
export const PICTURE_VERDICTS = Object.freeze(['taken', 'ignored', 'refused']);
/** v6.8.8.2 B6: a picture handed to the private cloud, as one request carries it (the slot's own bound is 6 MB). */
export const PCC_IMAGE_MAX_BYTES = 6 * 1024 * 1024;
const IMAGE_MIME = new Set(['image/png', 'image/jpeg']);
/** The last user message with the picture beside its text (OpenAI Chat Completions content parts). Pure. */
export function withImage(messages, image) {
  if (!image) return messages;
  const out = messages.slice(), i = out.map(m => m.role).lastIndexOf('user');
  if (i < 0) return messages;
  out[i] = { role: 'user', content: [{ type: 'text', text: out[i].content }, { type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.base64}` } }] };
  return out;
}
/** What the page's PCC responder checks in place of Qwen's worker identity (`started` and status). */
export const PCC_IDENTITY = Object.freeze({ id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false });
/** One message's size: its text and, for an assistant's tool call (v6.8.8.7 s2, T1), the call itself. Pure. */
export const messageChars = (m) => (typeof m.content === 'string' ? m.content.length : 0) + (Array.isArray(m.tool_calls) ? JSON.stringify(m.tool_calls).length : 0);
/** Fit Qwen-shaped messages to the budget: the system message and the tail always stay; the oldest of the turns between go
 *  first. The tail is Ty's turn (the last user message) and, on a second call (v6.8.8.7 s2, T1), the model's tool call
 *  and the tool's result after it. The kept history always begins with one of his turns, so an answer, a tool call or a
 *  tool's result never stands without what it answered. Pure. Returns null when even the system and the tail are over. */
export function fitMessages(messages, budget = PCC_PROMPT_BUDGET_CHARS) {
  const size = (ms) => ms.reduce((n, m) => n + messageChars(m), 0);
  if (!messages.length) return null;
  const head = messages[0].role === 'system' ? [messages[0]] : [];
  const lastUser = messages.map(m => m.role).lastIndexOf('user');
  const from = lastUser >= head.length ? lastUser : messages.length - 1;
  const tail = messages.slice(from), middle = messages.slice(head.length, from);
  let kept = middle.slice(), dropped = 0;
  while (kept.length && size([...head, ...kept, ...tail]) > budget) { kept.shift(); dropped++; }
  // Anything left at the front that is not his turn has lost the question it answered: it goes too.
  while (kept.length && kept[0].role !== 'user') { kept.shift(); dropped++; }
  const out = [...head, ...kept, ...tail];
  return size(out) > budget ? null : { messages: out, dropped, chars: size(out) };
}
/** Purposes a call may name (they label receipts and the usage log; nothing else). */
const PURPOSES = new Set(['turn', 'escalation', 'probe', 'checkup', 'sleep', 'test', 'facts', /* v6.8.8.7 s3 (F5): the launcher's own proving call at start */ 'prove']);
/** v6.8.8.7 s3 (F4): a conversation's id as the usage log keeps it (an id, never text). Pure. */
export const conversationIdOf = (v) => (typeof v === 'string' && /^[\w.:-]{1,64}$/.test(v) ? v : null);

export const pccDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'pcc');

/* ── A1b: where fm serve runs (see the header) ── */
export const WINDOW_TITLE = 'LocAI private cloud';
export const ROUTES = Object.freeze(['tty', 'window', 'plain']);
/** The one tiny call each start spends to prove `pcc` answers on a route. */
export const CONTEXT_CHECK = Object.freeze({ messages: Object.freeze([Object.freeze({ role: 'user', content: 'Reply with the single word OK.' })]), maxTokens: 5 });
/** fm's refusal when it is not attached to a terminal (Ty's Mac, 11-25). Read from fm's error, never from TIA's words. */
/** v6.8.8.7 s3 (F5): did a call reach Apple? It answered, Apple refused it for its limit, or Apple's own error object came
 *  back in the stream. A call refused in the launcher, a transport error or fm's own refusal did not. Pure. */
export const reachedApple = (receipt) => !!receipt && (receipt.ok === true || isLimitReceipt(receipt) || receipt.error?.code === 'apple-error');
export const isContextRefusal = (receipt) => receipt?.httpStatus === 503 && /not available in this context|use the terminal app/i.test(String(receipt?.error?.body ?? ''));
const shq = (v) => `'${String(v).replace(/'/g, `'\\''`)}'`;
const asq = (v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
/** The shell line the window runs: record its own PID, then become fm serve (exec keeps the PID). Pure. */
export function terminalCommand({ fm, args, pidFile }) { return `echo $$ > ${shq(pidFile)}; exec ${[fm, ...args].map(shq).join(' ')}`; }
/** AppleScript: open the window, title it, minimise it, return its id. Pure. */
export function openWindowScript(command) {
  return ['tell application "Terminal"', `set t to do script ${asq(command)}`, `set custom title of t to ${asq(WINDOW_TITLE)}`, 'set title displays custom title of t to true',
    'set wid to id of front window', 'try', 'set miniaturized of window id wid to true', 'end try', 'return wid', 'end tell'].join('\n');
}
export const windowExistsScript = (id) => `tell application "Terminal" to return (exists window id ${Number(id)})`;
export const closeWindowScript = (id) => `tell application "Terminal" to if (exists window id ${Number(id)}) then close window id ${Number(id)}`;
/** Native capabilities' words for each route. Pure. */
export function routeWords(route, pccAvailable) {
  if (route === 'tty') return "Apple's private cloud runs through LocAI's own Terminal session (npm run dev). Closing that Terminal quits LocAI.";
  if (route === 'window') return `Apple's private cloud runs in a minimised Terminal window titled “${WINDOW_TITLE}”. Closing that window turns the private cloud off until you press Restart.`;
  if (route === 'plain' && pccAvailable === false) return "Apple serves its private cloud only to a Terminal session, and neither LocAI's own Terminal nor a Terminal window of its own worked. Private-cloud answers keep using the “TAI Cloud” shortcut; fm serve stays up for the on-device model.";
  return null;
}
const defaultOpenTty = () => openSync('/dev/tty', 'r');
const defaultOsascript = (script, timeoutMs = 90_000) => new Promise((resolve) => {
  execFile('/usr/bin/osascript', ['-e', script], { timeout: timeoutMs, encoding: 'utf8' }, (e, stdout, stderr) => resolve({ code: e ? (Number.isInteger(e.code) ? e.code : 1) : 0, stdout: String(stdout ?? '').trim(), stderr: String(stderr ?? '').trim().slice(0, 300) }));
});
const defaultOsascriptSync = (script) => { try { execFileSync('/usr/bin/osascript', ['-e', script], { timeout: 3000, stdio: 'ignore' }); } catch { /* best effort on quit */ } };
const defaultPidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e?.code === 'EPERM'; } };
const defaultProcName = (pid) => { try { return execFileSync('/bin/ps', ['-o', 'comm=', '-p', String(pid)], { encoding: 'utf8', timeout: 2000 }).trim(); } catch { return ''; } };

/** What `fm serve --help` offers, from its text. Pure. */
export function serveFlags(helpText) {
  const t = String(helpText ?? '');
  return { port: /(^|\s)--port\b/m.test(t), host: /(^|\s)--(host|hostname|bind)\b/m.test(t), hostFlag: (/(^|\s)(--(?:host|hostname|bind))\b/m.exec(t) ?? [])[2] ?? null };
}
/** `fm serve`'s banner lines: the URL it serves and whether it says loopback. Pure. */
export function readBanner(lines) {
  let url = null, loopback = null;
  for (const raw of lines) {
    const l = String(raw).slice(0, 300);
    const u = /https?:\/\/([^\s/:]+|\[[^\]]+\]):(\d{2,5})/i.exec(l);
    if (u && !url) url = { host: u[1].replace(/^\[|\]$/g, '').toLowerCase(), port: Number(u[2]) };
    if (/loopback/i.test(l)) loopback = true;
    else if (/\b(all interfaces|0\.0\.0\.0|lan|network-wide)\b/i.test(l) && /access|listen|bind/i.test(l)) loopback = false;
  }
  if (url && !['127.0.0.1', 'localhost', '::1'].includes(url.host)) loopback = false;
  return { url, loopback };
}
export const backoffFor = (attempt) => RESTART_BACKOFF_MS[Math.min(Math.max(0, attempt), RESTART_BACKOFF_MS.length - 1)];

/** The local calendar day of a time, as YYYY-MM-DD. */
export const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

const CHECK_PURPOSES = new Set(['checkup', 'probe', 'test', /* v6.8.8.12 s2B: a new model's pages read for its facts */ 'facts']);
/** "Private cloud today" from the log's rows: calls today, Apple's last state and when it last changed. Pure. */
export function todayOf(rows, now) {
  const today = dayOf(now), mine = rows.filter(r => dayOf(r.at) === today);
  const withState = rows.filter(r => APPLE_STATES.has(r.appleState));
  const last = withState.at(-1) ?? null;
  let changedAt = null;
  for (let i = withState.length - 1; i > 0; i--) if (withState[i].appleState !== withState[i - 1].appleState) { changedAt = withState[i].at; break; }
  // v6.8.8.3 Gate E2 / v6.8.8.4 B4: the day's drawdown by what the call was for: sleep's own calls, check-ups, probes and
  // tests, and the rest (her conversation: a turn, an escalation, or a row from before purposes were kept).
  const sleepCalls = mine.filter(r => r.purpose === 'sleep').length, checkCalls = mine.filter(r => CHECK_PURPOSES.has(r.purpose)).length;
  return { calls: mine.length, sleepCalls, checkCalls, liveCalls: mine.length - sleepCalls - checkCalls, answered: mine.filter(r => r.ok).length, viaServe: mine.filter(r => r.via === 'serve').length, viaShortcut: mine.filter(r => r.via === 'shortcut').length,
    appleState: last?.appleState ?? null, appleStateAt: last?.at ?? null, lastChangedAt: changedAt, resetAt: last?.resetAt ?? null };
}
/** How many calls fit before Apple said "approaching" and "reached", learned per quota period. A period is the span up to
 *  Apple's reset time when Apple gave one, otherwise a calendar day. A period counts only when its first logged call was
 *  "below the limit" (so the count started from a fresh allowance as far as LocAI can see). LocAI counts its own calls
 *  only; Ty's other uses of the private cloud are invisible to it, so these are upper bounds. Pure. */
export function learnThresholds(rows) {
  const periods = new Map();
  for (const r of rows) {
    const key = Number.isFinite(r.resetAt) ? `reset:${r.resetAt}` : `day:${dayOf(r.at)}`;
    if (!periods.has(key)) periods.set(key, []);
    periods.get(key).push(r);
  }
  const approaching = [], reached = [];
  let learnedFrom = 0;
  for (const list of periods.values()) {
    list.sort((a, b) => a.at - b.at);
    if (list[0]?.appleState !== 'below-limit') continue;
    const a = list.findIndex(r => r.appleState === 'approaching-limit' || r.appleState === 'limit-reached');
    const z = list.findIndex(r => r.appleState === 'limit-reached');
    if (a > 0) approaching.push(a + 1);
    if (z > 0) reached.push(z + 1);
    if (a > 0 || z > 0) learnedFrom++;
  }
  return { learnedFrom, periods: periods.size, beforeApproaching: median(approaching), beforeReached: median(reached), approachingSamples: approaching.length, reachedSamples: reached.length };
}

/** The usage log (A3): one JSON line per PCC call, 60 days kept. Rows hold no text. */
export function createPccUsageLog({ dir, now = () => Date.now() }) {
  const file = join(dir, 'usage.jsonl');
  let pruneDay = null, cache = null;
  /* v6.8.8.7 s2: every call now reads the account before it goes (A2, A4), so the rows are kept in memory once read; this
     process is the only writer, and a prune or a write keeps the copy true. */
  const rows = () => { cache ??= read(); return cache.slice(); };
  const read = () => {
    if (!existsSync(file)) return [];
    const out = [];
    for (const line of readFileSync(file, 'utf8').split('\n')) { if (!line.trim()) continue; try { const r = JSON.parse(line); if (Number.isFinite(r?.at)) out.push(r); } catch { /* a damaged line is skipped */ } }
    return out;
  };
  const prune = () => {
    const today = dayOf(now());
    if (pruneDay === today) return;
    pruneDay = today;
    const cut = now() - USAGE_KEEP_DAYS * 86_400_000, rows = read(), keep = rows.filter(r => r.at >= cut);
    if (keep.length === rows.length) return;
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, keep.map(r => JSON.stringify(r)).join('\n') + (keep.length ? '\n' : ''), { mode: 0o600 });
    renameSync(tmp, file);
    cache = keep;
  };
  return {
    file,
    append(row) {
      mkdirSync(dir, { recursive: true });
      const clean = { at: Number.isFinite(row.at) ? row.at : now(), ok: row.ok === true, httpStatus: Number.isInteger(row.httpStatus) ? row.httpStatus : null,
        appleState: APPLE_STATES.has(row.appleState) ? row.appleState : null, resetAt: Number.isFinite(row.resetAt) ? row.resetAt : null,
        via: row.via === 'shortcut' ? 'shortcut' : 'serve', ...(PURPOSES.has(row.purpose) ? { purpose: row.purpose } : {}),
        // v6.8.8.7 s2 (Gate A): which allowance the call spent (the "TAI Cloud Pro" shortcut has its own), whether Apple
        // refused it for its limit, and Apple's own code when it failed (a code, never text).
        ...(row.route === 'cloud-pro' ? { route: 'cloud-pro' } : {}), ...(row.limit === true ? { limit: true } : {}),
        // v6.8.8.7 s3 (F3, F4): a call made under Ty's "Run it anyway", and the conversation a call was for (its id).
        ...(row.override === true ? { override: true } : {}), ...(conversationIdOf(row.conversation) ? { conversation: row.conversation } : {}),
        ...(!row.ok && typeof row.code === 'string' && row.code ? { code: row.code.replace(/[^\w.:-]/g, '').slice(0, 40) } : {}) };
      appendFileSync(file, JSON.stringify(clean) + '\n', { mode: 0o600 });
      if (cache) cache.push(clean);
      try { prune(); } catch { /* pruning is best effort */ }
      return clean;
    },
    rows,
    /** v6.8.8.7 s2 (Gate A1): the account of the last 24 hours, per route. */
    account() { return accountOf(rows(), now()); },
    summary() { const all = rows(); return { today: todayOf(all, now()), learned: learnThresholds(all), keptDays: USAGE_KEEP_DAYS, account: accountOf(all, now()) }; },
    /** v6.8.8.7 s3 (F4): the use view: a row per day for the last 30 days, a row per conversation today. */
    use(o) { return useOf(rows(), now(), o); },
  };
}

/** v6.8.8.6 session 6C (K5): what came back from a call that did not answer: why (the receipt's code), the HTTP status, the
 *  finish reason, the bytes received and the time. The check-up's row and the turn record carry it, so the next run can
 *  tell a limit from a dropped stream. v6.8.8.7 s1 (P1): and what Apple said (`message`, at most MESSAGE_CHARS), when it
 *  said anything: the check-up's line, the turn record and Health show it in words. Probe receipts keep codes and numbers
 *  only (they never read `message`). Pure. */
export const MESSAGE_CHARS = 200;
export function callFacts(receipt) {
  const message = !receipt?.ok && typeof receipt?.error?.body === 'string' && receipt.error.body.trim() ? receipt.error.body.trim().slice(0, MESSAGE_CHARS) : null;
  return { code: String(receipt?.error?.code ?? (receipt?.ok ? 'ok' : 'error')).slice(0, 40), httpStatus: Number.isInteger(receipt?.httpStatus) ? receipt.httpStatus : null,
    finishReason: typeof receipt?.finishReason === 'string' ? receipt.finishReason.slice(0, 32) : null, bytes: Number.isFinite(receipt?.bytes) ? receipt.bytes : 0, ms: Number.isFinite(receipt?.totalMs) ? receipt.totalMs : null,
    ...(message ? { message } : {}) };
}

/** v6.8.8.7 s1 (P2): a whole tool call's arguments are kept up to this many characters. */
export const TOOL_ARGUMENTS_CHARS = 4000;
/** v6.8.8.7 s1 (P2): at most this many tools, of at most this many characters in all, are passed on to Apple. */
/* v6.8.8.7 s4 (Gate H, C): her tools grew from five to the five, her Mac commands, his shortcuts and the timer's three (11);
   the bound rises to fit them. What fm serve accepts at this size is for Ty's run to confirm (the tests' stand-in takes it).
   v6.8.8.8 s1 (D3): calculate joins the five, so the whole list (the five, calculate, two Mac commands, the timer's three, his
   shortcuts, an errand's answer) is 13; the bound rises by that one. The characters' bound is unchanged.
   v6.8.8.8 s3 (Gate C): the full list gains open_in_browser, add_event and add_reminder (C3, C5), so at most 16 (about 6,800
   characters with twenty shortcuts and an errand's answer); the bound rises by those three. The characters' bound is
   unchanged. (The private cloud is handed the short list live, at most 9.)
   v6.8.8.8 s9 (Gates H1, H2): the full list gains reading the window in front (or the private cloud's read of it) and typing
   in an app, so at most 18; the bound rises by those two. The characters' bound is unchanged.
   v6.8.8.8 s10 (H1): and pressing a button or a menu item in an app (press_in_app), so at most 19; the characters' bound is
   unchanged (the full list with every optional tool stays inside it: v6887-s1-turn-tools).
   v6.8.8.11 s3 (Gate A1): her two look tools join either list, beside a document, the Desktop Bridge and the Governor's
   advice. The short list with every one of them is 14 tools of about 12,700 characters (the document tool alone took it to
   11,800), and the full list, which a replay hands the private cloud, is 24 of about 14,600; before, that list with a document
   was already refused whole. Both bounds hold the longest list there is; 24 is the local worker's own (locai-qwen-worker.py). */
export const MAX_TOOLS = 26, MAX_TOOLS_CHARS = 16384;   // v6.8.8.11 s4: 24 held the longest list before recall_past; a replay's full list with every switch on is 25
/** v6.8.8.7 s1 (P1): an object in the stream that is not a chat chunk (Apple's error, or anything else): its type or code and
 *  the first MESSAGE_CHARS characters of its message. Pure. */
export function streamProblem(j) {
  const e = j?.error && typeof j.error === 'object' ? j.error : null;
  const code = String(e?.code ?? e?.type ?? j?.code ?? j?.type ?? j?.object ?? (typeof j?.error === 'string' ? 'error' : 'not-a-chunk')).slice(0, 40);
  const raw = e?.message ?? (typeof j?.error === 'string' ? j.error : null) ?? j?.message ?? j?.detail ?? JSON.stringify(j);
  return { code, message: String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, MESSAGE_CHARS) };
}

/** Reads one Server-Sent-Events stream of chat.completion.chunk objects. Calls onText for each content delta and onTool
 *  once for each whole tool call (v6.8.8.7 s1, P2: its name and its arguments, gathered piece by piece by index, bounded
 *  to TOOL_ARGUMENTS_CHARS; whole when the stream finishes); resolves {finishReason, chunks, toolCalls, sawDone, problem,
 *  head}. v6.8.8.6 6C (K5): `onBytes` is told the size of each piece read, as it arrives. v6.8.8.7 s1 (P1): a line that is
 *  not a chat chunk (Apple's error object, on a `data:` line or alone) is kept as `problem` ({code, message}), the first
 *  one only; `head` is the first MESSAGE_CHARS characters of what arrived, for a stream that said nothing readable. */
export async function readChatStream(body, { onText = () => {}, onTool = () => {}, onBytes = () => {}, signal } = {}) {
  const reader = body.getReader(), dec = new TextDecoder();
  let buf = '', finishReason = null, chunks = 0, done = false, problem = null, head = '', sent = false;
  const calls = [];   // { name, args } by the stream's index
  const handle = (line) => {
    if (!line.trim()) return;
    if (head.length < MESSAGE_CHARS) head = `${head}${head ? ' ' : ''}${line.trim()}`.slice(0, MESSAGE_CHARS);
    const sse = line.startsWith('data:'), data = sse ? line.slice(5).trim() : line.trim();
    if (data === '[DONE]') { done = true; return; }
    let j; try { j = JSON.parse(data); } catch { return; }
    if (!j || typeof j !== 'object') return;
    // A chat chunk carries `choices` (a usage-only chunk has none in it); anything else is not a chunk.
    if (!Array.isArray(j.choices) && j.object !== 'chat.completion.chunk') { if (!problem) problem = streamProblem(j); return; }
    chunks++;
    const c = Array.isArray(j.choices) ? j.choices[0] : null;
    if (!c) return;
    const text = c.delta?.content;
    if (typeof text === 'string' && text) onText(text);
    for (const t of Array.isArray(c.delta?.tool_calls) ? c.delta.tool_calls : []) {
      const name = typeof t?.function?.name === 'string' && t.function.name ? t.function.name.slice(0, 64) : null;
      const at = Number.isInteger(t?.index) ? t.index : name ? calls.length : Math.max(0, calls.length - 1);
      const call = calls[at] ?? (calls[at] = { name: null, args: '', id: null });
      if (name && !call.name) call.name = name;
      if (typeof t?.id === 'string' && t.id && !call.id) call.id = t.id.slice(0, 64);   // v6.8.8.7 s2 (T1): a second call names it
      if (typeof t?.function?.arguments === 'string') call.args = (call.args + t.function.arguments).slice(0, TOOL_ARGUMENTS_CHARS);
    }
    if (c.finish_reason) finishReason = String(c.finish_reason).slice(0, 32);
  };
  const whole = () => { if (sent) return; sent = true; for (const [i, k] of calls.entries()) if (k?.name) onTool(k.name, k.args, k.id ?? `call_${i}`); };
  try {
    while (!done) {
      if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      const { value, done: end } = await reader.read();
      if (end) break;
      onBytes(value?.byteLength ?? 0);
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1); handle(line); if (done) break; }
    }
    if (!done && buf.trim()) handle(buf.trim());
    if (done || finishReason) whole();
  } finally { await reader.cancel().catch(() => {}); }
  return { finishReason, chunks, toolCalls: calls.filter(k => k?.name).length, sawDone: done, problem, head };
}

/** v6.8.8.7 s2 (T1): one tool call as an assistant message carries it (OpenAI format), bounded; null when it is not one. */
function cleanToolCall(c) {
  const name = c?.function?.name, args = c?.function?.arguments;
  if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !/^[\w.:-]{1,64}$/.test(c.id) || typeof name !== 'string' || !/^[a-z_][a-z0-9_]{0,63}$/i.test(name) || typeof args !== 'string' || args.length > TOOL_ARGUMENTS_CHARS) return null;
  return { id: c.id, type: 'function', function: { name, arguments: args } };
}
/** Validates a chat request's messages: an array of {role, content}, total text bounded. v6.8.8.7 s2 (T1): an assistant
 *  message may be a tool call (`tool_calls`, its text empty), and a `tool` message carries one call's result
 *  (`tool_call_id`); a tool message stands only after the assistant message that made that call (or the call's other
 *  results). Anything else is refused whole. */
export function cleanMessages(messages, maxChars = 200_000) {
  if (!Array.isArray(messages) || !messages.length || messages.length > 80) return null;
  let total = 0, open = new Set();
  const out = [];
  for (const m of messages) {
    if (!m || typeof m !== 'object' || !ROLES.has(m.role)) return null;
    const calls = m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length ? m.tool_calls.map(cleanToolCall) : null;
    if (calls && (calls.length > MAX_TOOLS || calls.some(c => !c))) return null;
    const content = typeof m.content === 'string' ? m.content : calls && (m.content === null || m.content === undefined) ? '' : null;
    if (content === null) return null;
    if (m.role === 'tool') {
      if (typeof m.tool_call_id !== 'string' || !open.has(m.tool_call_id)) return null;
      out.push({ role: 'tool', tool_call_id: m.tool_call_id, content });
    } else {
      open = calls ? new Set(calls.map(c => c.id)) : new Set();
      out.push(calls ? { role: 'assistant', content, tool_calls: calls } : { role: m.role, content });
    }
    total += messageChars(out.at(-1));
    if (total > maxChars) return null;
  }
  return { messages: out, chars: total };
}

export function createPccService({ selfRoot, envValue = () => '', platform = process.platform, spawnImpl = nodeSpawn, fetchImpl = fetch, now = () => Date.now(),
  exists = existsSync, readQuota = null, dir = null, log = () => {}, setTimer = setTimeout, clearTimer = clearTimeout,
  /* v6.8.8.2 B6: the confirmed picture slot (the Qwen service's single-use slot: bound to the hash Ty's preview showed) */
  takeImage = null,
  /* v6.8.8.13 s1 (Gate 0.3): why nothing may leave this Mac now (Zero-egress), or null */
  egress = () => null,
  /* A1b: the routes' injected edges (tests fake them all) */
  /* v6.8.8.10 s5 (Gate Z0.3): spend a proving call when fm serve becomes ready (off: the first real call proves the route) */
  proveOnStart = undefined,
  checkContext = true, openTty = defaultOpenTty, closeFd = closeSync, osascript = defaultOsascript, osascriptSync = defaultOsascriptSync,
  pidAlive = defaultPidAlive, killPid = (pid, sig) => process.kill(pid, sig), procName = defaultProcName,
  sleep = (ms) => new Promise(r => { const t = setTimeout(r, ms); t.unref?.(); }) } = {}) {
  const pccDir = dir ?? pccDirFor(selfRoot);
  const usage = createPccUsageLog({ dir: pccDir, now });
  const pidFile = join(pccDir, 'terminal.pid'), winFile = join(pccDir, 'terminal.json');
  /* v6.8.8.2 B6: what pcc1-image found (kept on this Mac; a verdict word and when, nothing else). */
  const capFile = join(pccDir, 'capabilities.json');
  const readCaps = () => { try { const c = JSON.parse(readFileSync(capFile, 'utf8')); return c && typeof c === 'object' ? c : {}; } catch { return {}; } };
  const writeCaps = (c) => { try { mkdirSync(pccDir, { recursive: true }); writeFileSync(capFile, JSON.stringify(c)); return true; } catch { return false; } };
  const configuredPort = Number(envValue('LOCAI_PCC_PORT') || LOCAI_FM_PORT);
  let quotaReader = readQuota;
  let state = 'stopped', reason = null, fmPath = null, flags = null, port = null, child = null, banner = { url: null, loopback: null };
  let startedAt = null, readyAt = null, lastExit = null, restartTimer = null, healthTimer = null, attempt = 0, restarts = 0, healthFails = 0, wanted = false, lastHealthAt = null, lastHealthOk = null;
  /* A1b: the route in use, the ones left to try this start, what each check said, and the window when there is one. */
  let route = null, routePlan = [], checkedRoute = null, childExited = null, win = null, winTimer = null, closing = null;
  let pccCheck = { available: null, via: null, checkedAt: null, checking: false, tried: [] };
  /* v6.8.8.7 s3 (F5): the routes this start has spent its one proving call on, whether a live "not available in this
     context" has already sent the route choice round again this start (once), and what LocAI says while the private
     cloud's Terminal is not open (the chip and Health read it from the account and the status). */
  let proveTried = new Set(), reopened = false, down = null;
  /* v6.8.8.10 s5 (Gate Z0.3) [Ty, 12-21, image_fe53bb: Health › Private cloud use showed "proving its window" with nothing
     said]. Cause: every start (and restart) of fm serve spent one private-cloud call of its own to prove the route. A start
     now spends none: the first call he makes (a turn, a check-up, a probe) proves the route when it reaches Apple, and a
     "not available in this context" refusal on it moves to the next route as before (reopenAfterContextRefusal). The old
     start call stays for a probe that asks for it: LOCAI_PCC_PROVE_ON_START=1, or `proveOnStart: true`. */
  const proveAtStart = () => proveOnStart ?? envValue('LOCAI_PCC_PROVE_ON_START') === '1';
  /** Z0.3: a real private-cloud call (model `pcc`, not the proving call) that reached Apple (an answer, a limit or Apple's own
   *  error) proves the route in use and ends any "down" line. */
  const provedBy = (model, receipt) => {
    if (model !== 'pcc' || receipt?.purpose === 'prove' || !route || route === 'plain' || !checkContext || !reachedApple(receipt)) return;
    if (checkedRoute !== route) { checkedRoute = route; pccCheck.via = route; pccCheck.available = true; pccCheck.checkedAt = now(); }
    down = null;
  };
  /* v6.8.8.7 s3 (F3): Ty's "Run it anyway": one grant per kind of run (a check-up, a probe, a replay), for the calls its
     plan named, ended by the run or after GRANT_MS. Calls under it are let through the budget and the reserve (never a
     limit) and are logged as his override. */
  const grants = new Map();
  const grantFor = (purpose) => { const key = purpose === 'turn' ? 'replay' : purpose; const g = grants.get(key); if (!g) return null; if (g.left <= 0 || now() > g.until) { grants.delete(key); return null; } return g; };
  const windowAllowed = () => platform === 'darwin' && !envValue('CI') && !envValue('GITHUB_ACTIONS') && envValue('LOCAI_PCC_TERMINAL') !== 'off';
  const planRoutes = () => [...(checkContext ? ['tty', ...(windowAllowed() ? ['window'] : [])] : ['tty']), 'plain'];
  const receipts = [];
  const inFlight = new Map();

  const findFm = () => FM_PATHS.find(p => exists(p)) ?? null;
  const helpOf = (fm) => new Promise((resolve) => {
    let out = '', done = false;
    let p;
    try { p = spawnImpl(fm, ['serve', '--help'], { stdio: ['ignore', 'pipe', 'pipe'] }); } catch { resolve(''); return; }
    const finish = () => { if (done) return; done = true; clearTimer(t); resolve(out.slice(0, 8000)); };
    const t = setTimer(() => { try { p.kill('SIGKILL'); } catch { /* gone */ } finish(); }, 5000);
    p.stdout?.on('data', (c) => { out += c; }); p.stderr?.on('data', (c) => { out += c; });
    p.on('error', finish); p.on('exit', finish);
  });

  const health = async () => {
    if (!port) return false;
    try { const r = await fetchImpl(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(3000) }); lastHealthAt = now(); lastHealthOk = r.ok; return r.ok; }
    catch { lastHealthAt = now(); lastHealthOk = false; return false; }
  };
  const clearTimers = () => { if (restartTimer) { clearTimer(restartTimer); restartTimer = null; } if (healthTimer) { clearTimer(healthTimer); healthTimer = null; } if (winTimer) { clearTimer(winTimer); winTimer = null; } };
  const scheduleHealth = () => {
    if (healthTimer) clearTimer(healthTimer);
    healthTimer = setTimer(async () => {
      healthTimer = null;
      if (!wanted || state !== 'ready') return;
      if (await health()) { healthFails = 0; attempt = 0; }
      else if (++healthFails >= 2) { log('fm serve stopped answering its health check; restarting it.'); kill(); scheduleRestart('unhealthy'); return; }
      scheduleHealth();
    }, HEALTH_EVERY_MS);
    healthTimer.unref?.();
  };
  const scheduleRestart = (why) => {
    if (!wanted || restartTimer) return;
    const wait = backoffFor(attempt++);
    state = 'restarting'; reason = `fm serve ${why}; restarting in ${Math.round(wait / 1000)} s.`;
    restartTimer = setTimer(() => { restartTimer = null; restarts++; void launch(); }, wait);
    restartTimer.unref?.();
  };
  const kill = () => {
    const mine = child; child = null;
    if (win) { const w = win; win = null; closing = closeWindow(w); }
    if (!mine) return;
    try { mine.kill('SIGTERM'); } catch { /* gone */ }
    const t = setTimer(() => { if (mine.exitCode === null && mine.signalCode === null) { try { mine.kill('SIGKILL'); } catch { /* gone */ } } }, 1500);
    t.unref?.();
  };
  /** Stops whatever runs fm serve now and waits (at most 3 s) until it is gone, so the next route finds the port free. */
  const stopNow = async () => {
    const exited = childExited, w = win;
    kill();
    if (exited) await Promise.race([exited, sleep(3000)]);
    if (w) await closeWindow(w);
  };

  /* ── the window route ── */
  const readPid = () => { try { const n = Number.parseInt(readFileSync(pidFile, 'utf8').trim(), 10); return Number.isInteger(n) && n > 1 ? n : null; } catch { return null; } };
  const forgetWindow = () => { try { rmSync(winFile, { force: true }); } catch { /* none */ } };
  /** Ends the window's fm serve (SIGTERM, then SIGKILL after 1.5 s) and closes the window. Never throws. */
  async function closeWindow(w) {
    if (w.closing) return w.closing;
    w.closing = (async () => {
      if (winTimer && win === null) { clearTimer(winTimer); winTimer = null; }
      try { if (pidAlive(w.pid)) killPid(w.pid, 'SIGTERM'); } catch { /* gone */ }
      for (let i = 0; i < 15 && pidAlive(w.pid); i++) await sleep(100);
      try { if (pidAlive(w.pid)) killPid(w.pid, 'SIGKILL'); } catch { /* gone */ }
      for (let i = 0; i < 5 && pidAlive(w.pid); i++) await sleep(100);
      try { await osascript(closeWindowScript(w.id), 10_000); } catch { /* best effort */ }
      forgetWindow();
    })();
    return w.closing;
  }
  /** A window LocAI opened in an earlier run that did not end cleanly: its own fm serve is stopped and its window closed. */
  async function clearStaleWindow() {
    let old = null; try { old = JSON.parse(readFileSync(winFile, 'utf8')); } catch { return; }
    if (!Number.isInteger(old?.pid) || !Number.isInteger(old?.id)) { forgetWindow(); return; }
    if (pidAlive(old.pid) && /(^|\/)fm$/.test(procName(old.pid))) { log(`Closing the “${WINDOW_TITLE}” window left from an earlier run (fm serve ${old.pid}).`); await closeWindow(old); }
    else { try { await osascript(closeWindowScript(old.id), 10_000); } catch { /* best effort */ } forgetWindow(); }
  }
  /** While the window route runs: its fm serve's PID is watched. Gone with the window still open: fm stopped, restart.
   *  Gone with the window closed: Ty closed it, and the private cloud stays off until he restarts it. */
  const watchWindow = (w) => {
    winTimer = setTimer(async () => {
      winTimer = null;
      if (win !== w) return;
      if (pidAlive(w.pid)) { watchWindow(w); return; }
      win = null; readyAt = null; lastExit = { at: now(), code: null, signal: 'window' };
      const open = await osascript(windowExistsScript(w.id), 10_000).then(r => r.stdout === 'true', () => false);
      if (open) { await closeWindow(w); if (wanted) scheduleRestart('exited in its Terminal window'); return; }
      forgetWindow(); wanted = false; state = 'window-closed';
      reason = `The “${WINDOW_TITLE}” Terminal window was closed, so Apple's private cloud is off. Press Restart to turn it back on.`;
      log(reason);
    }, 2000);
    winTimer.unref?.();
  };
  async function launchWindow(args) {
    state = 'starting'; reason = null; startedAt = now(); readyAt = null; banner = { url: null, loopback: null };
    try { mkdirSync(pccDir, { recursive: true }); rmSync(pidFile, { force: true }); } catch { /* the window writes it */ }
    log(`Starting fm serve in a Terminal window titled “${WINDOW_TITLE}” (macOS may ask once whether LocAI may control Terminal).`);
    const r = await osascript(openWindowScript(terminalCommand({ fm: fmPath, args, pidFile })));
    const id = Number.parseInt(String(r?.stdout ?? ''), 10);
    if (r?.code !== 0 || !Number.isInteger(id)) {
      const refused = /-1743|not authori[sz]ed/i.test(String(r?.stderr ?? ''));
      return advance({ route: 'window', ok: false, httpStatus: null, code: refused ? 'automation-refused' : 'window-failed', ...(r?.stderr ? { detail: String(r.stderr).slice(0, 160) } : {}) });
    }
    let pid = null;
    for (let i = 0; i < 40 && !pid; i++) { pid = readPid(); if (!pid) await sleep(250); }
    if (!pid) { await closeWindow({ id, pid: -1 }); return advance({ route: 'window', ok: false, httpStatus: null, code: 'no-pid' }); }
    const w = { id, pid };
    win = w;
    try { writeFileSync(winFile, JSON.stringify({ id, pid, at: now() }), { mode: 0o600 }); } catch { /* the PID is still kept in memory */ }
    watchWindow(w);
    const until = now() + READY_TIMEOUT_MS;
    while (win === w && now() < until) {
      if (await health()) { if (win !== w) break; return becameReady(); }
      await sleep(500);
    }
    if (win === w) { win = null; await closeWindow(w); scheduleRestart('did not answer its health check in time'); }
    return status();
  }

  /** The next route of this start (after a refusal, or when one could not be used). */
  async function advance(entry) {
    if (entry) pccCheck.tried.push(entry);
    route = routePlan.shift() ?? 'plain';
    if (route === 'plain' && checkContext && pccCheck.tried.some(t => t.code !== 'no-terminal')) {
      pccCheck.available = false; pccCheck.via = null;
      log("fm serve could not reach Apple's private cloud from a Terminal; private-cloud answers keep using the “TAI Cloud” shortcut.");
    }
    return launch();
  }
  /** Ready on a route: one tiny pcc call proves it once per start; fm's "not in this context" refusal moves on.
   *  v6.8.8.7 s3 (F5 addition). Cause on 12-08: the proving call was purpose `test`, a check, so with the checks' budget at
   *  0 of 40 the account refused it before it left the launcher; that refusal was not fm's context refusal, so the first
   *  route (tty) was kept as if proved, the "LocAI private cloud" window never opened, and every call got HTTP 503. Now the
   *  proving call is its own purpose (`prove`): never budgeted, never held back by the reserve or a limit, at most one per
   *  route per start, logged under its own name; and a route is proved only by a call that reached Apple (it answered, or
   *  Apple refused it with its own code). */
  async function becameReady() {
    state = 'ready'; reason = null; readyAt = now(); healthFails = 0; scheduleHealth();
    log(`fm serve ready on 127.0.0.1:${port}${route === 'tty' ? " (attached to LocAI's Terminal)" : route === 'window' ? ` (in the “${WINDOW_TITLE}” window)` : ''}.`);
    if (route === 'plain' || !checkContext || checkedRoute === route || proveTried.has(route) || !proveAtStart()) return status();
    proveTried.add(route);
    pccCheck.checking = true;
    const { receipt } = await chat({ messages: CONTEXT_CHECK.messages, model: 'pcc', maxTokens: CONTEXT_CHECK.maxTokens, purpose: 'prove', requestId: `pcc-prove-${route}-${now().toString(36)}` });
    pccCheck.checking = false; pccCheck.checkedAt = now();
    const refused = isContextRefusal(receipt), reached = reachedApple(receipt);
    const entry = { route, ok: receipt.ok, httpStatus: receipt.httpStatus, code: receipt.ok ? 'ok' : refused ? 'not-in-this-context' : String(receipt.error?.code ?? 'error').slice(0, 40), ...(reached ? {} : { proved: false }) };
    if (refused && wanted) { log(`Apple's private cloud refused fm serve on the ${route} route ("not available in this context"); trying the next.`); await stopNow(); return advance(entry); }
    pccCheck.tried.push(entry);
    if (!reached) { log(`The proving call on the ${route} route did not reach Apple (${entry.code}); the route is not marked proved.`); return status(); }
    checkedRoute = route; pccCheck.via = route; pccCheck.available = true; down = null;
    return status();
  }

  /* v6.8.8.7 s3 (F5): a live call refused with "not available in this context" means the private cloud's Terminal is not
     open: the private cloud is down, not a failed answer. The route choice starts again, once per start (the next route:
     the "LocAI private cloud" window); until fm serve is ready and proved there, nothing more is sent (generate refuses).
     It is not a refusal for the limit (the account keeps it apart: it never reached Apple).
     v6.8.8.11 s3 (Gate 0.2). Cause (Ty's 12-22 check, the first private-cloud turn after a start: "it isn't open; LocAI is
     reopening it, so Cloud Pro is answering", two seconds before the window was ready): a start opens no window (Z0.3), so
     the first real call is the one that finds the route closed, and it was failed at once while the window opened behind it.
     The reopening is now a promise the refused call waits on (chat, below): true once fm serve is ready on the next route,
     false when no Terminal route is left or none could be opened. Two calls refused together share the one reopening (the
     second used to read as "tried once and could not" while the first was still opening it). */
  let reopening = null;
  function reopenAfterContextRefusal() {
    if (!wanted || route === 'plain') return Promise.resolve(false);
    if (reopening) return reopening;
    if (reopened) {
      pccCheck.available = false;
      down = { why: 'not-in-this-context', at: now(), reopening: false, line: `Apple's private cloud needs its own Terminal window (“${WINDOW_TITLE}”), and it is not open; LocAI tried to reopen it once and could not. Press Restart beside the private cloud in This Mac, or quit LocAI and start it again.` };
      log(down.line); return Promise.resolve(false);
    }
    reopened = true;
    down = { why: 'not-in-this-context', at: now(), reopening: true, line: `Apple's private cloud needs its own Terminal window (“${WINDOW_TITLE}”), and it is not open; LocAI is reopening it.` };
    log(down.line);
    const was = route, plan = planRoutes();
    state = 'starting'; reason = down.line;
    const terminalLeft = plan.slice(plan.indexOf(was) + 1).some(x => x !== 'plain');   // nothing to wait for when only plain fm serve is left
    const run = (async () => {
      await stopNow();
      routePlan = plan.slice(plan.indexOf(was) + 1);
      checkedRoute = null;
      await advance({ route: was, ok: false, httpStatus: 503, code: 'not-in-this-context', live: true });
      if (state === 'ready' && pccCheck.available !== false && !proveAtStart()) down = null;   // Z0.3: open on the next route; his next call proves it
      if (state !== 'ready' || pccCheck.available === false) down = { ...down, reopening: false, line: `Apple's private cloud needs its own Terminal window (“${WINDOW_TITLE}”), and LocAI could not reopen it. Press Restart beside the private cloud in This Mac, or quit LocAI and start it again.` };
      return state === 'ready' && route !== 'plain' && pccCheck.available !== false;
    })().catch(() => false).finally(() => { if (reopening === run) reopening = null; });
    reopening = run;
    return terminalLeft ? run : Promise.resolve(false);
  }
  /** Gate 0.2: whether the private cloud's Terminal is open again, waited for at most READY_TIMEOUT_MS and never past the
   *  call's own stop. */
  const reopenedInTime = (opening, signal) => new Promise((resolve) => {
    const done = (ok) => { clearTimer(t); signal.removeEventListener('abort', stop); resolve(ok); };
    const stop = () => done(false), t = setTimer(() => done(false), READY_TIMEOUT_MS);
    t.unref?.(); signal.addEventListener('abort', stop, { once: true }); if (signal.aborted) return stop();
    opening.then(done, () => done(false));
  });

  async function launch() {
    if (!wanted) return status();
    if (platform !== 'darwin') { state = 'unsupported'; reason = 'Private Cloud Compute through fm serve needs macOS 27; this is not a Mac.'; return status(); }
    fmPath = findFm();
    if (!fmPath) { state = 'missing'; reason = "macOS's fm tool is not on this Mac (it comes with macOS 27). The private cloud keeps using the “TAI Cloud” shortcut."; return status(); }
    if (!flags) flags = serveFlags(await helpOf(fmPath));
    port = flags.port ? configuredPort : FM_DEFAULT_PORT;
    if (!Number.isInteger(port) || port < 1024 || port > 65535) { state = 'failed'; reason = 'LOCAI_PCC_PORT must be an unprivileged port.'; return status(); }
    if (!route) route = routePlan.shift() ?? 'plain';
    if (closing) { await closing; closing = null; }   // a window being closed frees its port first
    await clearStaleWindow();
    if (await portAnswers(port)) {
      state = 'port-clash'; reason = `Port ${port} is already in use by something LocAI did not start${flags.port ? '' : " (fm serve's own default; this fm offers no --port)"}. LocAI left it alone and is not using it.`;
      child = null; if (wanted) { const t = setTimer(() => { if (state === 'port-clash') void launch(); }, 60_000); t.unref?.(); }
      return status();
    }
    const args = ['serve', ...(flags.port ? ['--port', String(port)] : []), ...(flags.hostFlag ? [flags.hostFlag, '127.0.0.1'] : [])];
    if (route === 'window') return launchWindow(args);
    // A1b: on the tty route fm serve's input is the launcher's real controlling terminal (npm run dev's own Terminal
    // session); its output still comes here, to LocAI's log. Without one, this route is skipped.
    let tty = null;
    if (route === 'tty') { try { tty = openTty(); } catch (e) { return advance({ route: 'tty', ok: false, httpStatus: null, code: 'no-terminal', detail: String(e?.code ?? 'no controlling terminal').slice(0, 40) }); } }
    state = 'starting'; reason = null; startedAt = now(); readyAt = null; banner = { url: null, loopback: null };
    let mine;
    try { mine = spawnImpl(fmPath, args, { stdio: [tty ?? 'ignore', 'pipe', 'pipe'], detached: false, env: { PATH: process.env.PATH, HOME: process.env.HOME } }); }
    catch { state = 'failed'; reason = 'fm serve could not be started.'; scheduleRestart('could not start'); return status(); }
    finally { if (tty !== null) { try { closeFd(tty); } catch { /* the child keeps its own copy */ } } }
    child = mine;
    childExited = new Promise(r => mine.once('exit', r));
    const seen = [];
    const take = (line) => {
      if (child !== mine || seen.length >= 40) return;
      seen.push(String(line).slice(0, 300));
      banner = readBanner(seen);
      if (banner.loopback === false) { state = 'refused'; reason = 'fm serve said it is reachable beyond this Mac; LocAI stopped it (loopback only).'; wanted = false; kill(); }
    };
    const out = createInterface({ input: mine.stdout }), err = createInterface({ input: mine.stderr });
    out.on('line', take); err.on('line', take);
    mine.stdout?.on('error', () => {}); mine.stderr?.on('error', () => {});
    mine.on('error', (e) => { if (child === mine) { child = null; lastExit = { at: now(), code: e?.code ?? 'error', signal: null }; state = 'failed'; reason = `fm serve failed (${e?.code ?? 'error'}).`; scheduleRestart('failed to start'); } });
    mine.on('exit', (code, signal) => {
      out.close(); err.close();
      lastExit = { at: now(), code, signal };
      if (child !== mine) return;
      child = null; readyAt = null;
      if (wanted) scheduleRestart(`exited (${signal ?? code})`); else if (state !== 'refused') state = 'stopped';
    });
    const until = now() + READY_TIMEOUT_MS;
    while (child === mine && now() < until) {
      if (await health()) {
        if (child !== mine) break;
        if (banner.url && banner.url.port !== port) { log(`fm serve is serving on port ${banner.url.port}, not ${port}.`); port = banner.url.port; }
        return becameReady();
      }
      await sleep(500);
    }
    if (child === mine) { kill(); scheduleRestart('did not answer its health check in time'); }
    return status();
  }

  function status() {
    return { state, reason, fm: fmPath, flags, port, pid: child?.pid ?? win?.pid ?? null, owned: !!(child || win), startedAt, readyAt, upMs: readyAt ? now() - readyAt : null,
      restarts, lastExit, lastHealthAt, lastHealthOk, banner, inFlight: inFlight.size, receipts: receipts.slice(-12), usage: (() => { try { return usage.summary(); } catch { return null; } })(),
      route, down, routeLine: routeWords(route, pccCheck.available), pccCheck: { ...pccCheck, tried: pccCheck.tried.slice(-6) }, window: win ? { title: WINDOW_TITLE, id: win.id, pid: win.pid } : null,
      image: PICTURE_VERDICTS.includes(readCaps().image) ? readCaps().image : null, promptBudgetChars: PCC_PROMPT_BUDGET_CHARS };
  }
  async function readAppleQuota() {
    if (!quotaReader) return { appleState: null, resetAt: null, problem: 'not-readable' };
    try {
      const r = await quotaReader();
      const appleState = r?.limitReached === true ? 'limit-reached' : APPLE_STATES.has(r?.state) ? r.state : null;
      return { appleState, resetAt: Number.isFinite(r?.resetAtMs) ? r.resetAtMs : null, ...(appleState ? {} : { problem: String(r?.state ?? 'none').slice(0, 40) }) };
    } catch (e) { return { appleState: null, resetAt: null, problem: String(e?.message ?? e).slice(0, 80) }; }
  }
  async function logUsage(row) {
    // v6.8.8.7 s2 (A2): a limit refusal is written at once, so the very next call already finds the route limited (Apple's
    // gauge, read just after a call, can take seconds and does not count this route anyway).
    if (row.limit === true) { try { return usage.append({ ...row, appleState: null, resetAt: null }); } catch { return null; } }
    const q = await readAppleQuota();
    try { return usage.append({ ...row, appleState: q.appleState, resetAt: q.resetAt }); } catch { return null; }
  }

  /** One call (A2). Resolves {text, receipt}; never throws. `onText` receives each piece of text as it arrives. */
  async function chat({ messages, model = 'pcc', maxTokens, temperature, tools, signal, onText = () => {}, onTool = () => {}, purpose = 'turn', requestId = null, image = null, conversation = null }) {
    const at = now(), id = requestId ?? `pcc-${at.toString(36)}`;
    const receipt = { id: String(id).slice(0, 100), at, model, purpose: PURPOSES.has(purpose) ? purpose : 'turn', ok: false, httpStatus: null, firstTextMs: null, totalMs: null, promptChars: 0, outputChars: 0, finishReason: null, toolCalls: 0, bytes: 0, error: null };
    const finish = (extra = {}) => { Object.assign(receipt, extra, { totalMs: now() - at }); receipts.push(receipt); if (receipts.length > RECEIPTS_KEPT) receipts.shift(); return receipt; };
    const clean = cleanMessages(messages);
    if (!clean) return { text: '', receipt: finish({ error: { code: 'bad-request', body: 'messages must be 1–80 {role, content} with at most 200,000 characters' } }) };
    receipt.promptChars = clean.chars;
    if (!PCC_MODELS.includes(model)) return { text: '', receipt: finish({ error: { code: 'bad-request', body: 'model must be pcc or system' } }) };
    // Zero-egress, asked where every private-cloud call goes through: his turns, sleep, check-ups, probes, the proving call.
    const stays = model === 'pcc' ? egress() : null;
    if (stays) return { text: '', receipt: finish({ error: { code: 'zero-egress', body: stays } }) };
    if (state !== 'ready' || !port) return { text: '', receipt: finish({ error: { code: 'not-running', body: reason ?? `fm serve is ${state}` } }) };
    if (inFlight.size >= MAX_IN_FLIGHT) return { text: '', receipt: finish({ error: { code: 'busy', body: `At most ${MAX_IN_FLIGHT} private-cloud calls at once.` } }) };
    /* v6.8.8.7 s2 (A2, A4): a route at its limit takes nothing until its wait has passed, and then a conversation turn goes
       first; a check (sleep, a check-up, a probe) takes a call only inside the checks' budget and above conversation's
       reserve. Refused here, nothing reaches Apple and nothing is logged as a call. The on-device model is not counted. */
    let grant = null;
    if (model === 'pcc') {
      grant = receipt.purpose === 'prove' ? null : grantFor(receipt.purpose);
      let may = { ok: true };
      try { may = mayCall(usage.account(), { purpose: receipt.purpose, route: 'pcc', override: !!grant }); } catch { /* an unreadable log never blocks a turn */ }
      if (!may.ok) return { text: '', receipt: finish({ error: { code: may.code, body: may.message } }) };
      if (grant) grant.left--;
    }
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener('abort', onAbort, { once: true }); }
    inFlight.set(receipt.id, ctl);
    let text = '';
    try {
      const body = { model, messages: withImage(clean.messages, image), stream: true, ...(Number.isInteger(maxTokens) && maxTokens > 0 ? { max_tokens: Math.min(maxTokens, 8192) } : {}),
        ...(typeof temperature === 'number' && temperature >= 0 && temperature <= 2 ? { temperature } : {}), ...(Array.isArray(tools) && tools.length ? { tools } : {}) };
      const ask = () => fetchImpl(`http://127.0.0.1:${port}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'text/event-stream' }, body: JSON.stringify(body), signal: ctl.signal });
      let r = await ask(), all = null;
      receipt.httpStatus = r.status;
      /* v6.8.8.11 s3 (Gate 0.2): fm's "not in this context" on a real private-cloud call: nothing of it reached Apple and no
         word was said, so the call waits for the window LocAI is opening and is asked once more there, as the same call (its
         id stays in flight, so his Stop ends the wait too). The refused try keeps its own row in the log. */
      if (model === 'pcc' && receipt.purpose !== 'prove' && r.status === 503) {
        all = await r.text().catch(() => '');
        if (isContextRefusal({ httpStatus: 503, error: { body: all } }) && !ctl.signal.aborted) {
          const from = now(), ready = await reopenedInTime(reopenAfterContextRefusal(), ctl.signal);
          receipt.reopened = { ready, waitMs: now() - from };
          if (ctl.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
          if (ready) {
            void logUsage({ at, ok: false, httpStatus: 503, via: 'serve', purpose: receipt.purpose, code: 'not-in-this-context', override: !!grant, conversation });
            all = null; r = await ask(); receipt.httpStatus = r.status;
          }
        }
      }
      if (!r.ok || !r.body) {
        all ??= await r.text().catch(() => '');
        const got = finish({ bytes: Buffer.byteLength(all), error: { code: `http-${r.status}`, body: all.slice(0, 200) } });
        // F5: fm's "not available in this context" is the private cloud down (its Terminal is not open), said by its code.
        if (isContextRefusal(got)) { got.error.code = 'not-in-this-context'; if (receipt.purpose !== 'prove' && receipt.reopened?.ready !== false) void reopenAfterContextRefusal(); }   // refused again on the reopened route: the private cloud is down until his Restart
        else provedBy(model, got);   // Z0.3: a limit (429) or Apple's own error reached Apple too
        return { text: '', receipt: got };
      }
      const s = await readChatStream(r.body, { signal: ctl.signal, onBytes: (n) => { receipt.bytes += n; }, onText: (t) => { if (receipt.firstTextMs === null) receipt.firstTextMs = now() - at; text += t; onText(t); }, onTool: (n, a, id) => onTool(n, a, id) });
      /* v6.8.8.7 s1 (P1): a stream that ended with no finish reason and no [DONE] keeps what Apple said: its error object's
         message, or failing that (with no text) the first characters of what arrived. Before, the body was empty, so the
         failed calls of 12-07 (HTTP 200, 321 bytes) said nothing of why. */
      /* v6.8.8.7 s1 follow-up (F1): a stream in which Apple sent an object that is not a chat chunk (its error) is not
         ok, even with [DONE] or a finish reason after it; the receipt carries Apple's message and code. */
      const said = s.problem?.message || (text ? '' : s.head), ended = s.sawDone || !!s.finishReason;
      const error = s.problem ? { code: 'apple-error', body: said, apple: s.problem.code } : ended ? null : { code: 'stream-ended-early', body: said };
      const done = finish({ ok: !error, finishReason: s.finishReason, toolCalls: s.toolCalls, outputChars: text.length, ...(error ? { error } : {}) });
      provedBy(model, done);   // Z0.3: with no proving call at start, a real call that reached Apple proves the route
      return { text, receipt: done };
    } catch (e) {
      const aborted = e?.name === 'AbortError' || ctl.signal.aborted;
      return { text, receipt: finish({ outputChars: text.length, error: { code: aborted ? 'aborted' : 'transport', body: aborted ? '' : String(e?.message ?? e).slice(0, 200) } }) };
    } finally {
      inFlight.delete(receipt.id);
      signal?.removeEventListener?.('abort', onAbort);
      if (model === 'pcc') void logUsage({ at, ok: receipt.ok, httpStatus: receipt.httpStatus, via: 'serve', purpose: receipt.purpose, limit: isLimitReceipt(receipt), code: receipt.error?.apple ?? receipt.error?.code, override: !!grant, conversation });
    }
  }

  async function handle(url, req, json, res) {
    if (!url.pathname.startsWith('/tai/pcc/')) return false;
    const get = url.pathname === '/tai/pcc/status' || url.pathname === '/tai/pcc/quota' || url.pathname === '/tai/pcc/account' || url.pathname === '/tai/pcc/use';
    const g = guardRequest(req, { mutating: !get });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (url.pathname === '/tai/pcc/status') { json(200, status()); return true; }
    if (url.pathname === '/tai/pcc/quota') { json(200, await readAppleQuota()); return true; }
    // F5: the account carries what LocAI says while the private cloud's Terminal is not open (the chip reads it).
    if (url.pathname === '/tai/pcc/account') { json(200, { ...usage.account(), down }); return true; }
    if (url.pathname === '/tai/pcc/use') { json(200, usage.use()); return true; }
    const { body, error } = await readBoundedJson(req, 512 * 1024);
    if (error) { json(error === 'too-large' ? 413 : 400, { error: error === 'too-large' ? 'The request is over 512 KB.' : 'Invalid JSON.' }); return true; }
    if (url.pathname === '/tai/pcc/restart') { await stop(); json(202, await start()); return true; }
    if (url.pathname === '/tai/pcc/cancel') { const c = inFlight.get(String(body?.requestId ?? '')); c?.abort(); json(200, { ok: true, matched: !!c }); return true; }
    if (url.pathname === '/tai/pcc/usage') {
      if (body?.via !== 'shortcut' || typeof body?.ok !== 'boolean') { json(422, { error: 'A shortcut-lane call names via "shortcut" and ok true or false.' }); return true; }
      const purpose = PURPOSES.has(body.purpose) && body.purpose !== 'prove' ? body.purpose : 'turn', g = grantFor(purpose);
      if (g) g.left--;
      json(200, { ok: true, row: await logUsage({ at: now(), ok: body.ok, httpStatus: Number.isInteger(body.httpStatus) ? body.httpStatus : null, via: 'shortcut', purpose,
        route: body.route === 'cloud-pro' ? 'cloud-pro' : 'pcc', limit: body.ok === false && body.limit === true, code: typeof body.code === 'string' ? body.code : undefined, override: !!g, conversation: body.conversation }) });
      return true;
    }
    if (url.pathname === '/tai/pcc/plan') { json(200, plan(body)); return true; }
    if (url.pathname === '/tai/pcc/override') { json(200, override(body)); return true; }
    if (url.pathname === '/tai/pcc/override/end') { json(200, { ended: endOverride(body?.kind) }); return true; }
    if (url.pathname === '/tai/pcc/generate') return generate(body, json, res);
    if (url.pathname === '/tai/pcc/capability') {
      // v6.8.8.2 B6: pcc-1's pcc1-image records what the private cloud does with a picture (a word; nothing else).
      if (!PICTURE_VERDICTS.includes(body?.image)) { json(422, { error: `image must be one of ${PICTURE_VERDICTS.join(', ')}.` }); return true; }
      json(writeCaps({ ...readCaps(), image: body.image, imageAt: now() }) ? 200 : 500, { ok: true, image: body.image }); return true;
    }
    if (url.pathname !== '/tai/pcc/chat') { json(404, { error: 'Unknown private-cloud route.' }); return true; }
    if (typeof body?.requestId !== 'string' || !REQUEST_ID.test(body.requestId)) { json(422, { error: 'A bounded request identity is required.' }); return true; }
    if (inFlight.has(body.requestId)) { json(409, { error: 'That request is already running.', code: 'duplicate' }); return true; }
    /* v6.8.8.7 s1 follow-up (F2): tools over the bound are refused, never dropped. Before, the call went on without them,
       so a reader asked with tools was answered as if it had none and nothing said why. */
    if (body.tools !== undefined && body.tools !== null) {
      const ok = Array.isArray(body.tools) && body.tools.length <= MAX_TOOLS && JSON.stringify(body.tools).length <= MAX_TOOLS_CHARS;
      if (!ok) { json(422, { error: `At most ${MAX_TOOLS} tools, of at most ${MAX_TOOLS_CHARS.toLocaleString('en-US')} characters in all, can go to the private cloud; nothing was sent.`, code: 'too-many-tools' }); return true; }
    }
    const tools = Array.isArray(body.tools) && body.tools.length ? body.tools : undefined;
    const ctl = new AbortController();
    const gone = () => { if (!res.writableEnded) ctl.abort(); };
    res.on('close', gone);
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); res.flushHeaders?.();
    const send = (o) => { if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(o) + '\n'); };
    // v6.8.8.2 B6: a probe's synthetic picture (pcc1-image): PNG or JPEG, base64, inside this request's bound.
    const image = body.image && IMAGE_MIME.has(body.image.mime) && typeof body.image.base64 === 'string' && /^[A-Za-z0-9+/=]+$/.test(body.image.base64) ? { mime: body.image.mime, base64: body.image.base64 } : null;
    const { receipt } = await chat({ messages: body.messages, model: PCC_MODELS.includes(body.model) ? body.model : 'pcc', maxTokens: body.maxTokens, temperature: body.temperature, tools, signal: ctl.signal, image,
      purpose: body.purpose === 'prove' ? 'turn' : body.purpose, requestId: body.requestId, conversation: conversationIdOf(body.conversation), onText: (text) => send({ type: 'text', text }), onTool: (name, args, id) => send({ type: 'tool', name, arguments: String(args ?? ''), id }) });
    res.off('close', gone);
    send(receipt.ok ? { type: 'done', receipt } : { type: 'error', code: receipt.error?.code ?? 'error', message: receipt.error?.body ?? '', receipt, call: callFacts(receipt) });
    if (!res.destroyed && !res.writableEnded) res.end();
    return true;
  }

  /** v6.8.8.7 s2 (A4): may a check spend `planned` calls on a route now? In words, said before it starts. */
  function plan(body) {
    const planned = Number.isInteger(body?.planned) && body.planned >= 0 && body.planned <= 500 ? body.planned : 1;
    try { return planCheck(usage.account(), { purpose: PURPOSES.has(body?.purpose) ? body.purpose : 'probe', planned, route: body?.route === 'cloud-pro' ? 'cloud-pro' : 'pcc', upTo: body?.upTo === true }); }
    catch { return { allowed: false, why: 'no-account', line: 'LocAI could not read its account of private-cloud calls, so nothing was sent.' }; }
  }
  /* v6.8.8.7 s3 (F3): "Run it anyway". A check the account refused for the checks' budget or conversation's reserve (never
     for Apple's limit) is let through that once, for the calls its plan named, on Ty's press; its calls are logged as his
     override. kind: 'checkup' | 'probe' | 'replay' (the replay's own turns are conversation turns, purpose 'turn'). */
  const GRANT_MS = 2 * 3_600_000;
  function override(body) {
    const kind = ['checkup', 'probe', 'replay'].includes(body?.kind) ? body.kind : null;
    const planned = Number.isInteger(body?.planned) && body.planned >= 1 && body.planned <= 500 ? body.planned : null;
    if (!kind || !planned) return { granted: false, why: 'bad-request', line: 'An override names the run (a check-up, a probe or the replay) and its calls.' };
    let p;
    try { p = planCheck(usage.account(), { purpose: kind === 'replay' ? 'checkup' : kind, planned, route: 'pcc' }); }
    catch { return { granted: false, why: 'no-account', line: 'LocAI could not read its account of private-cloud calls, so nothing was sent.' }; }
    if (p.allowed) return { granted: false, why: 'not-needed', line: p.line };
    if (!p.overridable) return { granted: false, why: p.why, line: p.line };
    grants.set(kind, { kind, left: planned, until: now() + GRANT_MS, at: now() });
    log(`Ty's override: ${kind} may spend ${planned} private-cloud calls past the checks' budget.`);
    return { granted: true, why: null, line: `Running it anyway, on your word: up to ${planned} calls, leaving conversation about ${p.leftAfter} of about ${p.limit}.`, leftAfter: p.leftAfter };
  }
  const endOverride = (kind) => grants.delete(String(kind ?? ''));
  /** 6C (K5): a call refused before it reached Apple, kept like any receipt. */
  function refused(body, code) {
    const at = now();
    receipts.push({ id: String(body?.requestId ?? `pcc-${at.toString(36)}`).slice(0, 100), at, model: 'pcc', purpose: PURPOSES.has(body?.purpose) ? body.purpose : 'turn', ok: false, httpStatus: null, firstTextMs: null, totalMs: 0, promptChars: 0, outputChars: 0, finishReason: null, toolCalls: 0, bytes: 0, error: { code, body: '' } });
    if (receipts.length > RECEIPTS_KEPT) receipts.shift();
  }
  /** v6.8.8.2 Gate B: the deep seat's call. The page's PCC responder is Qwen's own (the same persona, capability list,
   *  note, memory, history, turn note, web passages), so this speaks the Qwen worker's stream: started, text, metrics,
   *  completed, or error / cancelled, each with the requestId. Text is never stored; the receipt and usage log are chat()'s. */
  async function generate(body, json, res) {
    if (typeof body?.requestId !== 'string' || !REQUEST_ID.test(body.requestId)) { json(422, { error: 'A bounded request identity is required.' }); return true; }
    if (typeof body.supersedes === 'string') inFlight.get(body.supersedes)?.abort();
    if (inFlight.has(body.requestId)) { json(409, { error: 'That request is already running.', code: 'duplicate' }); return true; }
    const clean = cleanMessages(body.messages);
    if (!clean) { json(422, { error: 'messages must be 1–80 {role, content}.', code: 'bad-request' }); return true; }
    /* v6.8.8.7 s2 (T1): the deep seat's route carries the tools it is given (the chat route's bound: refused over it, never
       dropped) and sends each whole tool call back; a second call carries the model's tool call and the tool's result. */
    if (body.tools !== undefined && body.tools !== null) {
      const ok = Array.isArray(body.tools) && body.tools.length <= MAX_TOOLS && JSON.stringify(body.tools).length <= MAX_TOOLS_CHARS;
      if (!ok) { json(422, { error: `At most ${MAX_TOOLS} tools, of at most ${MAX_TOOLS_CHARS.toLocaleString('en-US')} characters in all, can go to the private cloud; nothing was sent.`, code: 'too-many-tools' }); return true; }
    }
    const tools = Array.isArray(body.tools) && body.tools.length ? body.tools : undefined;
    const fit = fitMessages(clean.messages);
    if (!fit) { json(413, { error: `The prompt is over the private cloud's ${PCC_PROMPT_BUDGET_CHARS.toLocaleString('en-US')}-character budget even without earlier turns.`, code: 'too-long' }); return true; }
    // 6C (K5): a call refused here never reached Apple; it is still kept as a receipt (its code, no status, 0 bytes), so a
    // check-up step or a turn that made it can say what happened.
    const stays = egress(); if (stays) { refused(body, 'zero-egress'); json(403, { error: stays, code: ZERO_EGRESS_CODE }); return true; }   // before a picture's one use is taken
    if (state !== 'ready') { refused(body, 'not-running'); json(503, { error: reason ?? `fm serve is ${state}.`, code: 'not-running' }); return true; }
    if (pccCheck.available === false) { refused(body, 'pcc-unavailable'); json(503, { error: "Apple's private cloud is not available to fm serve here.", code: 'pcc-unavailable' }); return true; }
    /* v6.8.8.2 B6: a picture is named by the confirmed slot's reference and hash (the page never sends the bytes); the slot is
       single use: taken here whether or not the call succeeds, and its bytes are wiped once sent. */
    let image = null;
    if (body.image !== undefined) {
      const taken = typeof takeImage === 'function' && body.image && typeof body.image.ref === 'string' && typeof body.image.sha256 === 'string' ? takeImage(body.image.ref, body.image.sha256) : { error: 'image-expired' };
      if (!taken?.image) { json(taken?.error === 'image-mismatch' || taken?.error === 'image-not-confirmed' ? 409 : 410, { error: 'That picture expired, was not confirmed, or differs from the one you saw; nothing was sent.', code: taken?.error ?? 'image-expired' }); return true; }
      if (taken.image.bytes.length > PCC_IMAGE_MAX_BYTES) { taken.image.bytes.fill(0); json(413, { error: 'That picture is too large to send.', code: 'image-too-large' }); return true; }
      image = { mime: taken.image.format === 'png' ? 'image/png' : 'image/jpeg', base64: taken.image.bytes.toString('base64') };
      taken.image.bytes.fill(0);
    }
    const requestId = body.requestId, maxTokens = Number.isInteger(body.maxTokens) && body.maxTokens > 0 ? Math.min(body.maxTokens, 4096) : 512;
    const temperature = typeof body.temperature === 'number' ? body.temperature : undefined;
    const ctl = new AbortController();
    const gone = () => { if (!res.writableEnded) ctl.abort(); };
    res.on('close', gone);
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); res.flushHeaders?.();
    const send = (o) => { if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify({ requestId, ...o }) + '\n'); };
    send({ type: 'started', identity: PCC_IDENTITY, sampling: { temperature: temperature ?? 0.7, topP: typeof body.topP === 'number' ? body.topP : 1, maxTokens }, droppedTurns: fit.dropped, promptChars: fit.chars });
    const { receipt } = await chat({ messages: fit.messages, model: 'pcc', maxTokens, temperature, tools, signal: ctl.signal, purpose: PURPOSES.has(body.purpose) && body.purpose !== 'prove' ? body.purpose : 'turn', requestId, image, conversation: conversationIdOf(body.conversation), onText: (text) => send({ type: 'text', text }),
      onTool: (name, args, id) => send({ type: 'tool', name, arguments: String(args ?? ''), id }) });
    image = null;
    res.off('close', gone);
    send({ type: 'metrics', firstTextMs: receipt.firstTextMs, totalMs: receipt.totalMs, promptChars: receipt.promptChars, outputChars: receipt.outputChars, droppedTurns: fit.dropped, httpStatus: receipt.httpStatus });
    if (receipt.ok) send({ type: 'completed', finishReason: receipt.finishReason, toolCalls: receipt.toolCalls });
    else if (receipt.error?.code === 'aborted') send({ type: 'cancelled' });
    // v6.8.8.7 s1 (P1): what Apple said comes first, so a turn's record (deepError, bounded) keeps it.
    else { const said = callFacts(receipt).message; send({ type: 'error', code: receipt.error?.code ?? 'error', message: `Apple's private cloud did not answer${said ? `: "${said}"` : ''} (${receipt.error?.code ?? 'error'}${receipt.httpStatus ? `, HTTP ${receipt.httpStatus}` : ''}).`, httpStatus: receipt.httpStatus, call: callFacts(receipt) }); }
    if (!res.destroyed && !res.writableEnded) res.end();
    return true;
  }

  async function start() {
    wanted = true; attempt = 0; clearTimers(); if (child || win) return status();
    routePlan = planRoutes(); route = null; checkedRoute = null; pccCheck = { available: null, via: null, checkedAt: null, checking: false, tried: [] };
    proveTried = new Set(); reopened = false; down = null;
    return launch();
  }
  async function stop() { wanted = false; clearTimers(); for (const c of inFlight.values()) c.abort(); await stopNow(); if (!['missing', 'unsupported', 'refused'].includes(state)) state = 'stopped'; return status(); }
  /** LocAI is quitting: synchronous. The window's fm serve is killed and its window closed. */
  function shutdown() {
    wanted = false; clearTimers(); for (const c of inFlight.values()) c.abort();
    const mine = child; child = null; if (mine) { try { mine.kill('SIGKILL'); } catch { /* gone */ } }
    const w = win; win = null;
    if (w) {
      try { killPid(w.pid, 'SIGKILL'); } catch { /* gone */ }
      const lock = new Int32Array(new SharedArrayBuffer(4));
      for (let i = 0; i < 10 && pidAlive(w.pid); i++) Atomics.wait(lock, 0, 0, 50);
      osascriptSync(closeWindowScript(w.id)); forgetWindow();
    }
  }
  /** 6C (K5): the kept receipts (at most RECEIPTS_KEPT), oldest first; the check-up reads the ones its step made. */
  const receiptsKept = () => receipts.map(r => ({ ...r }));
  return { handle, start, stop, status, chat, receipts: receiptsKept, readAppleQuota, usage, plan, override, endOverride, setQuotaReader(f) { quotaReader = f; }, shutdown };
}
