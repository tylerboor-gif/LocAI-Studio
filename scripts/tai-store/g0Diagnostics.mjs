/** v6.8.8.3 Gate 0 (G0.3) — the Mac diagnostics .3's plan depends on (probe stage `g0`). Pure functions over the stores the
 *  launcher already keeps; each returns numbers and true/false flags only: never memory text, turn text, ids or reasons in
 *  words (house rule 1; the probe kit drops anything else too). Each is a dry read: nothing here writes.
 *
 *  memoryLife     — why memories were retired, how old they were, what the noticer kept and refused.
 *  sleepLearning  — per sleep pass: private-cloud calls by step kind, candidates by kind and by who drafted them, re-tries
 *                   of the same candidate (by the stable key, sleepLearn.mjs candidateKey; older passes by their turns).
 *  sleepWatch     — learned lessons and pins still standing: each one's watch progress, and the undos.
 *  cutoffs        — the week's cut-off turns: the echo judge's verdict, how her reply ended, playback, the reply's length. */
import { candidateKey, watchdog, WATCH_TURNS } from './sleepLearn.mjs';
import { MAX_PER_SESSION } from './noticer.mjs';

const DAY = 86_400_000;
const median = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return -1; const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const q = (xs, p) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : -1; };
const pascal = (s) => String(s ?? '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('') || 'None';
const days = (ms) => Math.round((ms / DAY) * 10) / 10;
const bump = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };

/* ── memory life ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** The retirement codes, in the order .3's plan reads them. `verifiedOrOwner`: a verified-outcome memory deleted through
 *  the delete route, which LocAI's verifier (capabilities/phase2.ts forgetVerifiedEventMemories) and Ty's own Delete both
 *  use and both log as `deleted` by `owner`: the store cannot tell them apart. */
export const RETIRE_CODES = Object.freeze(['fade', 'superseded', 'guards', 'verifiedOrOwner', 'owner', 'sleep', 'other', 'notRecorded']);
const RETIRING = new Set(['expired', 'deleted', 'superseded', 'consolidated']);
/** The reason code of one retired memory, from the last retiring row of the learned log at or before its retirement.
 *  `sleepReasons` maps sleep.mjs's own reason sentences to their step kinds (LocAI's words, never Ty's). Pure. */
export function retireCode(m, rows, sleepReasons = {}) {
  const at = m?.deletedAt ?? 0;
  const row = (rows ?? []).filter((r) => r.memoryId === m?.id && RETIRING.has(r.action) && r.at <= at + 2000).sort((a, b) => a.at - b.at).at(-1);
  if (!row) return { code: 'notRecorded' };
  if (row.action === 'expired' || row.by === 'fade') return { code: 'fade' };
  if (row.action === 'superseded') return { code: 'superseded' };
  if (row.action === 'consolidated') {
    const step = sleepReasons[row.reason] ?? 'unknown';
    return step === 'reground' ? { code: 'guards', step } : { code: 'sleep', step };   // reground: grounding and invented-specifics, sleep.mjs planConsolidation
  }
  if (row.by === 'owner' || row.by === 'owner-correction') return { code: m.source === 'tai-verified' ? 'verifiedOrOwner' : 'owner' };
  return { code: 'other', by: row.by };
}
/** Noticer refusal reasons (noticer.mjs judgeProposal and the store's own refusals), bucketed. */
const refusalBucket = (reason) => { const r = String(reason ?? ''); return r === 'not-in-the-owners-words' ? 'grounding' : r === 'invented-specific' ? 'invented' : r.startsWith('explicit-only:') ? 'explicitOnly' : r.startsWith('category:') ? 'category' : r === 'model-unavailable' ? 'modelUnavailable' : 'other'; };

/** @param memories every memory row, deleted included (memory.mjs list({ includeDeleted })); @param rows the learned log's
 *  retiring and noticing rows (memory.mjs lifeRows); @param reports the noticer queue's reports since the launcher started
 *  (noticer.mjs createNoticeQueue reports: kept only in memory, the last 20). */
export function memoryLife({ memories = [], rows = [], reports = [], sleepReasons = {}, now = Date.now() } = {}) {
  const out = {}, mems = memories.filter((m) => m && m.kind !== 'handover');
  const retired = mems.filter((m) => m.deletedAt), live = mems.filter((m) => !m.deletedAt);
  out.live = live.length; out.retired = retired.length;
  out.reasonColumn = false;          // the store keeps no retirement reason: these are inferred from the learned log
  out.inferredFromLog = true;
  const ages = {}, byCode = {}, cross = {}, steps = {};
  for (const m of retired) {
    const r = retireCode(m, rows, sleepReasons);
    bump(byCode, r.code); bump(cross, `${r.code}|${m.source}`);
    if (r.step) bump(steps, r.step);
    (ages[r.code] ??= []).push(m.deletedAt - (m.createdAt ?? m.deletedAt));
  }
  for (const c of RETIRE_CODES) out[`retired${pascal(c)}`] = byCode[c] ?? 0;
  for (const [k, n] of Object.entries(cross)) { const [c, s] = k.split('|'); out[`r${pascal(c)}${pascal(s)}`.slice(0, 48)] = n; }
  for (const [s, n] of Object.entries(steps)) out[`sleepStep${pascal(s)}`.slice(0, 48)] = n;
  out.retiredAgeMedianDays = days(median(retired.map((m) => m.deletedAt - (m.createdAt ?? m.deletedAt))));
  for (const c of ['fade', 'owner', 'sleep', 'guards']) out[`ageMedianDays${pascal(c)}`] = ages[c]?.length ? days(median(ages[c])) : -1;
  // Noticed facts created in the last 30 days (episodes are summaries, not facts).
  const since = now - 30 * DAY;
  const noticed = mems.filter((m) => m.source === 'tai-noticed' && m.kind !== 'episode' && (m.createdAt ?? 0) >= since);
  out.noticed30Created = noticed.length; out.noticed30Alive = noticed.filter((m) => !m.deletedAt).length;
  const n30 = {};
  for (const m of noticed.filter((x) => x.deletedAt)) bump(n30, retireCode(m, rows, sleepReasons).code);
  for (const [c, n] of Object.entries(n30)) out[`noticed30Retired${pascal(c)}`] = n;
  // The noticer's last 30 days. What it kept and reinforced is in the learned log (by `noticer`); what it read, proposed and
  // refused lives only in its in-memory reports (the last 20 sessions since the launcher started): said so, never guessed.
  const nRows = rows.filter((r) => r.at >= since && r.by === 'noticer');
  out.noticerKept30 = nRows.filter((r) => r.action === 'noticed' || r.action === 'learned').length;
  const recent = (reports ?? []).filter((r) => (r?.at ?? 0) >= since && !r?.skipped);
  out.noticerRefusalsStored = false;
  out.noticerReports = recent.length;
  out.noticerReportsSpanH = recent.length ? Math.round(((now - Math.min(...recent.map((r) => r.at))) / 3_600_000) * 10) / 10 : -1;
  out.noticerRead = recent.reduce((n, r) => n + (r.read ?? 0), 0);
  out.noticerProposed = recent.reduce((n, r) => n + (r.proposed ?? 0), 0);
  out.noticerKept = recent.reduce((n, r) => n + (r.kept?.length ?? 0), 0);
  out.noticerReinforced = recent.reduce((n, r) => n + (r.reinforced?.length ?? 0), 0);
  const refused = {};
  for (const r of recent) for (const x of r.refused ?? []) bump(refused, refusalBucket(x?.reason));
  for (const b of ['grounding', 'invented', 'explicitOnly', 'category', 'modelUnavailable', 'other']) out[`noticerRefused${pascal(b)}`] = refused[b] ?? 0;
  out.noticerCapHit = recent.filter((r) => (r.kept?.length ?? 0) + (r.reinforced?.length ?? 0) >= MAX_PER_SESSION).length;
  return out;
}

/* ── sleep learning ──────────────────────────────────────────────────────────────────────────────────────────────────── */
/** A private-cloud call's step kind: the row's own (from G0.2 on), else what it was for. */
const pccKind = (r) => (r.step === 'draft' || r.what === 'lesson' ? 'draft' : r.step === 'note' || r.what === 'note' ? 'note' : r.what === 'merge' ? 'merge' : r.what === 'second-opinion' ? 'pair' : 'other');
/** What a step's candidate was about, across builds: G0.2 rows carry `candidateKey`; older drafts are keyed by their turn,
 *  older learn steps by candidateKey of the planned candidate. Pure. */
export function retryKey(step, done) {
  if (done?.candidateKey) return done.candidateKey;
  if (step?.kind === 'draft') return step.key ?? `turn:${step.turnId}`;
  if (step?.kind === 'learn' && step.candidate) return step.candidate.key ?? candidateKey(step.candidate);
  return null;
}
/** Per pass (the last `passes`, newest first, `p1` the newest), and the last 24 hours. */
export function sleepLearning({ journal = [], now = Date.now(), passes = 5 } = {}) {
  const plans = journal.filter((r) => r.type === 'plan');
  const seenKeys = new Map();   // key → first pass index it was tried in
  const per = plans.map((plan, i) => {
    const rows = journal.filter((r) => r.passId === plan.passId);
    const done = new Map(rows.filter((r) => r.type === 'done').map((r) => [r.stepId, r]));
    const pcc = {}; for (const r of rows.filter((x) => x.type === 'pcc')) bump(pcc, pccKind(r));
    const cand = {}; let retries = 0, kept = 0;
    for (const s of plan.steps ?? []) {
      if (s.kind !== 'learn' && s.kind !== 'draft') continue;
      const d = done.get(s.id);
      if (!d) continue;
      const k = retryKey(s, d);
      if (k) { if (seenKeys.has(k) && seenKeys.get(k) < i) retries++; else if (!seenKeys.has(k)) seenKeys.set(k, i); }
      if (d.verdict) { bump(cand, s.kind === 'draft' ? 'draft' : s.candidate?.kind === 'routing-pin' ? 'pin' : 'lesson'); if (d.verdict.keep) kept++; }
    }
    const by = {}; for (const r of rows.filter((x) => x.type === 'dream' && x.what === 'lesson')) bump(by, r.proposed ?? 'none');
    for (const s of plan.steps ?? []) if (s.kind === 'learn' && done.get(s.id)?.verdict) bump(by, 'rules');
    return { at: plan.at, quiet: plan.summary?.quiet === true, steps: (plan.steps ?? []).length, finished: rows.some((r) => r.type === 'finished'), pcc, cand, by, retries, kept };
  });
  // The 24-hour totals first (the figure the stage exists for), then the passes: 8 + 11 × 5 = 63, within a receipt's 64.
  const out = { passesN: per.length };
  const day = journal.filter((r) => r.type === 'pcc' && r.at > now - DAY), d = {};
  for (const r of day) bump(d, pccKind(r));
  for (const k of ['draft', 'note', 'merge', 'pair', 'other']) out[`pcc24h${pascal(k)}`] = d[k] ?? 0;
  out.pcc24hFailed = day.filter((r) => r.ok === false).length;
  out.retriesAll = per.reduce((n, p) => n + p.retries, 0);
  per.slice(-passes).reverse().forEach((p, i) => {
    const k = `p${i + 1}`;
    out[`${k}AgoH`] = Math.round(((now - p.at) / 3_600_000) * 10) / 10;
    out[`${k}PccDraft`] = p.pcc.draft ?? 0; out[`${k}PccNote`] = p.pcc.note ?? 0; out[`${k}PccOther`] = (p.pcc.merge ?? 0) + (p.pcc.pair ?? 0) + (p.pcc.other ?? 0);
    out[`${k}CandLesson`] = (p.cand.lesson ?? 0) + (p.cand.draft ?? 0); out[`${k}CandPin`] = p.cand.pin ?? 0;
    out[`${k}ByPcc`] = p.by.pcc ?? 0; out[`${k}ByAfm`] = p.by.afm ?? 0;   // the rest of the candidates were LocAI's own rules
    out[`${k}Retries`] = p.retries; out[`${k}Kept`] = p.kept; out[`${k}Quiet`] = p.quiet;
  });
  return out;
}

/** Learned lessons and pins still standing, newest first: each one's watch progress (turns seen of WATCH_TURNS, the
 *  friction rate before and after), and the undos (by Ty, by the watchdog). `changes` is sleep.mjs changeList. */
export function sleepWatch({ changes = [], turns = [], max = 6 } = {}) {
  const learned = changes.filter((c) => c.kind === 'routing-pin' || c.kind === 'decision-lesson');
  const standing = learned.filter((c) => !c.undoneAt && !c.removed);
  const out = { lessonsLive: standing.filter((c) => c.kind === 'decision-lesson').length, pinsLive: standing.filter((c) => c.kind === 'routing-pin').length,
    proven: standing.filter((c) => c.proven).length, undoneByOwner: learned.filter((c) => c.undoneAt && c.undoneBy === 'owner').length,
    undoneByWatchdog: learned.filter((c) => c.undoneAt && c.undoneBy === 'watchdog').length, removedFromSlice: learned.filter((c) => c.removed).length, watchTurns: WATCH_TURNS };
  standing.slice(0, max).forEach((c, i) => {
    const w = watchdog({ change: c, records: turns }), k = `c${i + 1}`;
    out[`${k}Pin`] = c.kind === 'routing-pin'; out[`${k}Seen`] = w.after.n; out[`${k}RateBefore`] = w.before.rate; out[`${k}RateAfter`] = w.after.rate;
    out[`${k}Proven`] = !!c.proven; out[`${k}IntentUnknown`] = c.intent === 'unknown';
  });
  return out;
}

/* ── cut-offs ────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const ENDED = ['barge-in', 'interrupt-control', 'session-stopped', 'error'];
const LATE = ['restarted', 'joined', 'new-turn', 'kept-reply-audible', 'kept-look-in-progress', 'absorbed'];
/** The week's cut-off turns (turn records with outcome.cutOff): the echo judge's verdict on the late words, whether Ty
 *  barged in or pressed Stop (the reply's endedBy), whether her reply was replaced (the late revision restarted or joined
 *  it), whether her playback was running, and her reply's length then. Also how many count toward a pin (sleep's own
 *  measure: Apple-answered, qwen-apple). Facts recorded from G0.3 on; older cut-offs say `notRecorded`. */
export function cutoffs({ turns = [], now = Date.now(), days: n = 7 } = {}) {
  const week = turns.filter((r) => (r?.at ?? 0) >= now - n * DAY);
  const cut = week.filter((r) => r?.outcome?.cutOff === true);
  const out = { turns: week.length, cutOffs: cut.length, withFacts: cut.filter((r) => r.outcome.cutOffFacts).length };
  const e = {}, ended = {}, late = {};
  for (const r of cut) {
    bump(e, r.outcome.cutOffFacts?.echo ?? 'notRecorded');
    bump(ended, ENDED.includes(r.outcome.endedBy) ? r.outcome.endedBy : 'none');
    bump(late, LATE.includes(r.outcome.lateRevision) ? r.outcome.lateRevision : 'none');
  }
  for (const k of ['drop', 'trim', 'none', 'notRecorded']) out[`echo${pascal(k)}`] = e[k] ?? 0;
  for (const k of [...ENDED, 'none']) out[`ended${pascal(k)}`] = ended[k] ?? 0;
  for (const k of [...LATE, 'none']) out[`late${pascal(k)}`] = late[k] ?? 0;
  out.replaced = (late.restarted ?? 0) + (late.joined ?? 0);
  const facts = cut.map((r) => r.outcome.cutOffFacts).filter(Boolean);
  out.playingYes = facts.filter((f) => f.playing).length; out.playingNo = facts.filter((f) => !f.playing).length;
  out.replyStarted = facts.filter((f) => f.replyStarted).length;
  const chars = facts.map((f) => f.replyChars);
  out.replyCharsMedian = median(chars); out.replyCharsP75 = q(chars, 0.75); out.replyCharsMax = chars.length ? Math.max(...chars) : -1;
  /* A late revision that restarts or joins the turn leaves two reply records carrying the cut-off: the reply the late
     words cut (unheardReason late-revision) and the answer that followed. The reply that was cut is the one the facts
     are about; counted apart, so a restart's zeros never thin them. */
  const cutReplies = cut.filter((r) => r.outcome.unheardReason === 'late-revision');
  out.cutReplies = cutReplies.length; out.cutReplyPlaying = cutReplies.filter((r) => r.outcome.cutOffFacts?.playing).length;
  out.cutReplyCharsMedian = median(cutReplies.map((r) => r.outcome.cutOffFacts?.replyChars));
  out.cutReplyEchoDrop = cutReplies.filter((r) => r.outcome.cutOffFacts?.echo === 'drop').length;
  const finals = cut.map((r) => String(r?.text?.response ?? '').length);
  out.finalReplyCharsMedian = median(finals);
  const apple = cut.filter((r) => r.mode === 'qwen-apple' && r.route && !['qwen', 'apple-then-qwen', 'cloud'].includes(r.answeredBy) && r.route.deepBrain == null);
  out.pinEvidence = apple.length; out.pinEvidenceEchoDrop = apple.filter((r) => r.outcome.cutOffFacts?.echo === 'drop').length;
  out.pinEvidenceIntentMissing = apple.filter((r) => typeof r.route?.intent !== 'string').length;
  return out;
}

/* ── v6.8.8.6 session 2 (Gate B6): probe stage recall-0 ─────────────────────────────────────────────────────────────────
   The week's recall, from the stored turn records (route.memory and the named waits). Counts only, a dry read:
   · recallAsked: turns that asked memory (route.memory present, or a `memory-recall` wait);
   · gaveUp: recall gave up at the turn's wait (route.memory.gaveUpAfterMs, or a `memory-recall-gave-up` wait);
   · embeddingSlow: the store answered by keyword because the query embedding passed QUERY_EMBED_WAIT_MS;
   · helperUnloaded: the language helper (LocAI Senses' embedder) did not answer at all. NOT stored before this build (it was
     only logged): records from before it read 0 here. `helperUnloadedStored` says the launcher stores it now;
   · wordGateEmpty: the word gate found no content word (route.memory.reason 'no content words'); tagger failures apart.
   Pure. */
export function recallWeek({ turns = [], now = Date.now(), days: n = 7 } = {}) {
  const week = turns.filter((r) => (r?.at ?? 0) >= now - n * DAY);
  const waits = (r) => (Array.isArray(r?.waits) ? r.waits.map((w) => w?.name) : []);
  const asked = week.filter((r) => (r?.route?.memory && typeof r.route.memory === 'object') || waits(r).includes('memory-recall'));
  const mem = (r) => (r?.route?.memory && typeof r.route.memory === 'object' ? r.route.memory : {});
  const gave = asked.filter((r) => Number.isFinite(mem(r).gaveUpAfterMs) || waits(r).includes('memory-recall-gave-up'));
  return {
    turns: week.length, recallAsked: asked.length,
    recalledSome: asked.filter((r) => (mem(r).recalled ?? 0) > 0).length,
    recalledNone: asked.filter((r) => mem(r).recalled === 0).length,
    gaveUp: gave.length, gaveUpMedianMs: median(gave.map((r) => mem(r).gaveUpAfterMs)),
    embeddingSlow: asked.filter((r) => mem(r).fallback === 'query-embedding-slow').length,
    helperUnloaded: asked.filter((r) => mem(r).fallback === 'embedder-unavailable').length, helperUnloadedStored: true,
    wordGateEmpty: asked.filter((r) => mem(r).reason === 'no content words').length,
    gateTagger: asked.filter((r) => mem(r).gate === 'tagger').length, gateWords: asked.filter((r) => mem(r).gate === 'words').length,
    taggerTimeout: asked.filter((r) => mem(r).tagFailed === 'timeout').length, taggerError: asked.filter((r) => mem(r).tagFailed === 'error').length,
    byEmbedding: asked.filter((r) => ['embedding', 'hybrid'].includes(mem(r).basis)).length, byKeyword: asked.filter((r) => ['keyword', 'fts5'].includes(mem(r).basis)).length,
    recallMsMedian: median(asked.map((r) => mem(r).ms)), recallMsP75: q(asked.map((r) => mem(r).ms), 0.75),
  };
}

/* ── v6.8.8.3 Gate E1: probe stage memory-1 ──────────────────────────────────────────────────────────────────────────
   The noticer's stored decisions (memory.mjs notice_sessions): for the last sessions, how many of Ty's turns there were,
   how many were shown to the model and why the rest were not, what the model proposed, what was kept and why the rest
   was refused. Counts and reason codes only. It names why no fact or preference has been noticed. Pure. */
const cap = (s) => String(s).split(/[^A-Za-z0-9]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join('');
const REFUSED_BUCKET = (reason) => reason.startsWith('explicit-only') ? 'ExplicitOnly' : reason.startsWith('category') ? 'Category' : cap(reason).slice(0, 30) || 'Other';
export function noticeLogMetrics({ rows = [], queue = null, now = Date.now(), sessions = 20 } = {}) {
  const recent = rows.slice(0, sessions), sum = (k) => recent.reduce((n, r) => n + (Number(r[k]) || 0), 0);
  const m = {
    sessionsStored: rows.length, sessionsRead: recent.length,
    userTurns: sum('userTurns'), candidates: sum('candidates'), read: sum('read'), proposed: sum('proposed'), kept: sum('kept'), reinforced: sum('reinforced'),
    sessionsNoCandidates: recent.filter(r => !r.skipped && r.candidates === 0).length,
    sessionsNothingProposed: recent.filter(r => !r.skipped && r.candidates > 0 && r.proposed === 0).length,
    sessionsKept: recent.filter(r => r.kept + r.reinforced > 0).length,
    skippedMode: recent.filter(r => r.skipped === 'mode').length, skippedOther: recent.filter(r => r.skipped && r.skipped !== 'mode').length,
    episodesSaved: recent.filter(r => r.episode === 'saved').length,
    hoursSinceLastSession: rows[0] ? Math.round((now - rows[0].at) / 3_600_000) : -1,
    hoursSinceLastKept: (() => { const k = rows.find(r => r.kept > 0); return k ? Math.round((now - k.at) / 3_600_000) : -1; })(),
    ...(queue ? { queued: Number(queue.queued) || 0, running: queue.running === true, conversationActive: queue.active === true } : {}),
  };
  for (const r of recent) {
    for (const [k, v] of Object.entries(r.dropped ?? {})) { const key = `dropped${cap(k)}`; m[key] = (m[key] ?? 0) + v; }
    for (const [k, v] of Object.entries(r.refused ?? {})) { const key = `refused${REFUSED_BUCKET(k)}`; m[key] = (m[key] ?? 0) + v; }
  }
  const last = recent[0];
  if (last) Object.assign(m, { lastUserTurns: last.userTurns, lastCandidates: last.candidates, lastProposed: last.proposed, lastKept: last.kept, lastReinforced: last.reinforced });
  return m;
}
/** Retired memories by the reason on the row (v6.8.8.3 on), and what is live now, by tier and kind. Pure. */
export function retiredMetrics({ byReason = {}, memories = [] } = {}) {
  const live = memories.filter(x => !x.deletedAt && x.kind !== 'handover');
  const m = { liveTotal: live.length, liveEpisodes: live.filter(x => x.kind === 'episode').length, liveFacts: live.filter(x => x.kind === 'fact').length, livePreferences: live.filter(x => x.kind === 'preference').length,
    liveNoticed: live.filter(x => x.tier === 'noticed').length, liveKnown: live.filter(x => x.tier === 'known').length, liveCore: live.filter(x => x.tier === 'core').length };
  for (const [k, v] of Object.entries(byReason)) m[`retired${cap(k)}`] = v;
  return m;
}
