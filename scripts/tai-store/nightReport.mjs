// ── nightReport.mjs (v6.8.8.6 session 4, Gate M) — the last night, as counts and codes ──
// Probe stage night-1 reads it (GET /tai/diagnostics/g0?part=night) and Check-up › Health › Sleep says it in words. One
// report from the stores, changing nothing: each sleep pass in the window (steps, changes, private-cloud calls, times it
// stopped for a conversation, the heavier step's stop code, the codes of what was not kept), the memories made in the
// window by source and kind, and the conversations the noticer took in against those it skipped (as scripted, or for
// its mode, or interrupted). Never a word of memory or turn text, never an id: counts, codes and booleans (house rule 1).
// Pure: every input is passed in, and `now` is the caller's clock.

export const NIGHT_WINDOW_MS = 24 * 3_600_000;
export const NIGHT_PASSES_SHOWN = 4;   // passes listed one by one (receipt metrics are bounded at 64)
const METRIC = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const code = (v) => { const s = String(v ?? 'unknown'); return /^[A-Za-z][A-Za-z0-9:_-]{0,39}$/.test(s) ? s : 'other'; };   // a code, never squashed text
const bump = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; return o; };
const pascal = (s) => String(s ?? '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('') || 'None';

/**
 * @param passes sleep.history().passes (any order); @param memories store.list({ includeDeleted: true }) rows;
 * @param noticeRows store.noticeLog({ since }) rows; @param scripted store.scriptedSkips({ since }) → { noticer, tai }.
 */
/* v6.8.8.8 s8 (Gate R3): `readScore` is the week's on-device read scored on his own sentences (sleepRead.mjs readScoreWeek). */
export function nightReport({ passes = [], memories = [], noticeRows = [], scripted = null, readScore = null, now = Date.now(), windowMs = NIGHT_WINDOW_MS } = {}) {
  const since = now - windowMs;
  const inWindow = (Array.isArray(passes) ? passes : []).filter((p) => p && num(p.startedAt) >= since).sort((a, b) => num(b.startedAt) - num(a.startedAt));
  const changesByKind = {};
  const list = inWindow.map((p) => {
    const changes = Array.isArray(p.changes) ? p.changes : [];
    for (const c of changes) bump(changesByKind, code(c?.kind));
    const notKept = {};
    for (const v of Array.isArray(p.verdicts) ? p.verdicts : []) if (v && v.kept !== true) bump(notKept, code(v.why));
    return {
      startedAt: num(p.startedAt), finished: p.finished === true, quiet: p.quiet === true, steps: num(p.steps), yields: num(p.yields),
      pccCalls: num(p.privateCloud?.calls), changes: changes.length, undone: changes.filter((c) => c?.undoneAt).length,
      heavy: p.heavy ? { asked: p.heavy.asked === true, stop: p.heavy.stop ? code(p.heavy.stop) : null } : null, notKept,
      // v6.8.8.8 s9 (Y7, Y8): the read-score step and the teacher, per pass (absent: the step did not run in that pass).
      // v6.8.8.8 s9A (E2): from the pass's own plan row: read-score planned, ran, and how it ended (one code).
      // s10 (A6): the launcher commit that planned the pass (hex only; null before session 10).
      launcherSha: typeof p.launcherSha === 'string' && /^[0-9a-f]{7,40}$/.test(p.launcherSha) ? p.launcherSha : null,
      readStep: p.readStep ? { planned: p.readStep.planned === true, ran: p.readStep.ran === true, code: code(p.readStep.code) } : null,
      read: p.readScore ? { scored: num(p.readScore.scored), failed: num(p.readScore.failed), labelled: num(p.readScore.labelled), testRun: num(p.readScore.testRun), code: p.readScore.code ? code(p.readScore.code) : null } : null,
      teacher: p.teacher ? { qualified: num(p.teacher.qualified), free: num(p.teacher.free), diffs: Object.fromEntries(Object.entries(p.teacher.diffs ?? {}).map(([k, v]) => [code(k), num(v)])), candidates: num(p.teacher.candidates), kept: num(p.teacher.kept), why: p.teacher.why ? code(p.teacher.why) : null, lessonWaiting: p.teacher.lessonWaiting === true } : null,
    };
  });
  const made = (Array.isArray(memories) ? memories : []).filter((m) => m && num(m.createdAt) >= since && m.kind !== 'handover');
  const bySource = {}, byKind = {};
  for (const m of made) { bump(bySource, code(m.source)); bump(byKind, code(m.kind)); }
  const rows = (Array.isArray(noticeRows) ? noticeRows : []).filter((r) => r && num(r.at) >= since);
  const skippedBy = {};
  for (const r of rows) if (r.skipped) bump(skippedBy, code(r.skipped));
  const takenIn = rows.filter((r) => !r.skipped);
  return {
    since, windowMs,
    passes: list,
    totals: { passes: list.length, finished: list.filter((p) => p.finished).length, quiet: list.filter((p) => p.quiet).length, heavy: list.filter((p) => p.heavy).length,
      changes: list.reduce((n, p) => n + p.changes, 0), undone: list.reduce((n, p) => n + p.undone, 0), pccCalls: list.reduce((n, p) => n + p.pccCalls, 0), yields: list.reduce((n, p) => n + p.yields, 0) },
    changesByKind,
    memoriesMade: { total: made.length, live: made.filter((m) => !m.deletedAt).length, bySource, byKind },
    noticer: {
      takenIn: takenIn.length, kept: takenIn.reduce((n, r) => n + num(r.kept), 0), reinforced: takenIn.reduce((n, r) => n + num(r.reinforced), 0),
      // a conversation skipped as scripted never reaches the noticer's own log: the memory store counts it (memory.mjs scriptedSession)
      skippedScripted: num(scripted?.noticer), skipped: skippedBy,
    },
    ...(readScore ? { readScore: readTotals(readScore) } : {}),
  };
}

/** R3: the week's read in totals (and per kind), numbers only. Pure. */
export function readTotals(w) {
  const kinds = Object.entries(w?.byKind ?? {}), sum = (f) => kinds.reduce((n, [, v]) => n + num(v?.[f]), 0);
  return { sentences: num(w?.sentences), none: num(w?.none?.n), noneFalseStarts: num(w?.none?.falseStarts), right: sum('right'), wrong: sum('wrong'), falseStarts: sum('falseStarts'), missed: sum('missed'), stray: num(w?.stray),
    byKind: Object.fromEntries(kinds.map(([k, v]) => [k, { right: num(v?.right), wrong: num(v?.wrong), falseStarts: num(v?.falseStarts), missed: num(v?.missed) }])), refusals: { ...(w?.refusals ?? {}) } };
}
/** The report as receipt metrics: camelCase names, numbers and booleans, at most 64 (63 plus `metricsDropped`). Pure. */
export function nightMetrics(r) {
  const out = {};
  const t = r?.totals ?? {};
  out.passesN = num(t.passes); out.passesFinished = num(t.finished); out.passesQuiet = num(t.quiet); out.passesHeavy = num(t.heavy);
  out.changesN = num(t.changes); out.changesUndone = num(t.undone); out.pccCalls = num(t.pccCalls); out.yields = num(t.yields);
  const mm = r?.memoriesMade ?? {};
  out.memoriesMade = num(mm.total); out.memoriesMadeLive = num(mm.live);
  for (const [k, v] of Object.entries(mm.bySource ?? {})) out[`madeSource${pascal(k)}`.slice(0, 48)] = num(v);
  for (const [k, v] of Object.entries(mm.byKind ?? {})) out[`madeKind${pascal(k)}`.slice(0, 48)] = num(v);
  const n = r?.noticer ?? {};
  out.noticerTookIn = num(n.takenIn); out.noticerKept = num(n.kept); out.noticerReinforced = num(n.reinforced); out.noticerSkippedScripted = num(n.skippedScripted);
  for (const [k, v] of Object.entries(n.skipped ?? {})) out[`noticerSkipped${pascal(k)}`.slice(0, 48)] = num(v);
  for (const [k, v] of Object.entries(r?.changesByKind ?? {})) out[`changeKind${pascal(k)}`.slice(0, 48)] = num(v);
  (Array.isArray(r?.passes) ? r.passes : []).slice(0, NIGHT_PASSES_SHOWN).forEach((p, i) => {
    const pre = `p${i + 1}`;
    out[`${pre}Steps`] = num(p.steps); out[`${pre}Changes`] = num(p.changes); out[`${pre}PccCalls`] = num(p.pccCalls); out[`${pre}Yields`] = num(p.yields);
    out[`${pre}Finished`] = p.finished === true; out[`${pre}Heavy`] = !!p.heavy;
    if (p.heavy?.stop) out[`${pre}HeavyStop${pascal(p.heavy.stop)}`.slice(0, 48)] = true;
    for (const [k, v] of Object.entries(p.notKept ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 3)) out[`${pre}NotKept${pascal(k)}`.slice(0, 48)] = num(v);
  });
  // v6.8.8.8 s8 (R3): the week's read on this Mac, in totals (the per-kind numbers are on Check-up › Health).
  const rs = r?.readScore;
  if (rs) { out.readSentences = num(rs.sentences); out.readRight = num(rs.right); out.readWrong = num(rs.wrong); out.readFalseStarts = num(rs.falseStarts); out.readMissed = num(rs.missed); out.readNone = num(rs.none); out.readStray = num(rs.stray); }
  const ok = Object.entries(out).filter(([k, v]) => METRIC.test(k) && (typeof v === 'boolean' || Number.isFinite(v)));
  return ok.length <= 64 ? Object.fromEntries(ok) : { ...Object.fromEntries(ok.slice(0, 63)), metricsDropped: ok.length - 63 };
}

/** v6.8.8.8 s9 (Y7, Y8): the night's read-score step and teacher as receipt metrics (stage night-1, result `night1-learn`),
 *  per pass for the newest NIGHT_PASSES_SHOWN passes: the score's scored, labelled and test-run counts and its code; the
 *  teacher's qualified paid turns, free answers, differences by kind, candidates, kept, why none was kept, and whether a
 *  lesson's rows were waiting. Counts and codes only. Pure. */
/* v6.8.8.8 s10 (A6): `r.readerWired`, whether the running launcher gave sleep its command reader (absent: not said), and
   `sha`, the commit the probe ran for: each pass says whether this build's launcher planned it. A commit is compared, never
   posted. */
export function nightLearnMetrics(r, { sha = null } = {}) {
  const out = {}, passes = (Array.isArray(r?.passes) ? r.passes : []).slice(0, NIGHT_PASSES_SHOWN);
  if (typeof r?.readerWired === 'boolean') out.readerWired = r.readerWired;
  const probeSha = typeof sha === 'string' && /^[0-9a-f]{7,40}$/i.test(sha) ? sha.toLowerCase() : null;
  const sameBuild = (p) => !!(probeSha && p.launcherSha && (probeSha.startsWith(p.launcherSha) || p.launcherSha.startsWith(probeSha)));
  out.readStepPasses = passes.filter((p) => p.read).length; out.teacherPasses = passes.filter((p) => p.teacher).length;
  // s9A (E2): of the passes shown, how many planned read-score and how many ran it; each pass's end code below.
  out.readStepPlanned = passes.filter((p) => p.readStep?.planned).length; out.readStepRan = passes.filter((p) => p.readStep?.ran).length;
  out.lessonWaiting = passes.some((p) => p.teacher?.lessonWaiting === true);
  passes.forEach((p, i) => {
    const pre = `p${i + 1}`;
    if (p.readStep?.code) out[`${pre}ReadEnd${pascal(p.readStep.code)}`.slice(0, 48)] = true;
    out[`${pre}LauncherKnown`] = !!p.launcherSha; if (probeSha) out[`${pre}LauncherThisBuild`] = sameBuild(p);
    if (p.read) { out[`${pre}ReadScored`] = num(p.read.scored); out[`${pre}ReadLabelled`] = num(p.read.labelled); out[`${pre}ReadTestRun`] = num(p.read.testRun); out[`${pre}ReadFailed`] = num(p.read.failed); if (p.read.code) out[`${pre}ReadWhy${pascal(p.read.code)}`.slice(0, 48)] = true; }
    if (p.teacher) {
      out[`${pre}TeachQualified`] = num(p.teacher.qualified); out[`${pre}TeachFree`] = num(p.teacher.free); out[`${pre}TeachCandidates`] = num(p.teacher.candidates); out[`${pre}TeachKept`] = num(p.teacher.kept);
      for (const [k, v] of Object.entries(p.teacher.diffs ?? {})) out[`${pre}TeachDiff${pascal(k)}`.slice(0, 48)] = num(v);
      if (p.teacher.why) out[`${pre}TeachWhy${pascal(p.teacher.why)}`.slice(0, 48)] = true;
    }
  });
  const ok = Object.entries(out).filter(([k, v]) => METRIC.test(k) && (typeof v === 'boolean' || Number.isFinite(v)));
  return ok.length <= 64 ? Object.fromEntries(ok) : { ...Object.fromEntries(ok.slice(0, 63)), metricsDropped: ok.length - 63 };
}

const HEAVY_STOP_WORDS = { kept: 'kept a change', 'nothing-to-try': 'had nothing to work on', 'no-draft': 'drafted nothing', unsupported: 'found no supported edit', 'composed-failed': 'failed its re-run',
  'set-lost': 'would have cost the routing set a case', 'check-unavailable': 'could not run a check and waits', cap: 'found the night’s drafts used up', conversation: 'stopped for a conversation' };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The report in words, a few sentences for Check-up › Health › Sleep. Pure. */
export function nightWords(r) {
  const t = r?.totals ?? {};
  if (!num(t.passes)) return ['No sleep pass in the last 24 hours.'];
  const lines = [];
  const quiet = num(t.quiet), heavyPass = (r.passes ?? []).find((p) => p.heavy);
  lines.push(`${plural(num(t.passes), 'pass', 'passes')} in the last 24 hours${quiet ? ` (${quiet} quiet)` : ''}: ${plural(num(t.changes), 'change')}${num(t.undone) ? `, ${num(t.undone)} undone` : ''}, ${plural(num(t.pccCalls), 'private-cloud call')}${num(t.yields) ? `, stopped ${plural(num(t.yields), 'time')} for a conversation` : ''}.`);
  if (heavyPass) lines.push(`The heavier step ${HEAVY_STOP_WORDS[heavyPass.heavy.stop] ?? (heavyPass.heavy.stop ? `stopped (${heavyPass.heavy.stop})` : 'did not finish')}.`);
  const mm = r.memoriesMade ?? {};
  lines.push(num(mm.total) ? `She made ${plural(num(mm.total), 'memory', 'memories')} (${Object.entries(mm.bySource ?? {}).map(([k, v]) => `${v} ${k}`).join(', ')}).` : 'She made no new memory.');
  const n = r.noticer ?? {}, other = Object.values(n.skipped ?? {}).reduce((a, b) => a + num(b), 0);
  lines.push(`The noticer took in ${plural(num(n.takenIn), 'conversation')} and kept ${plural(num(n.kept), 'memory', 'memories')}; it skipped ${num(n.skippedScripted)} as scripted${other ? ` and ${other} for other reasons` : ''}.`);
  // v6.8.8.8 s8 (R3): the read on this Mac, on his own sentences this week.
  const rs = r.readScore;
  if (rs && num(rs.sentences)) lines.push(`Mac commands read on this Mac, on ${plural(num(rs.sentences), 'of your sentences', 'of your sentences')} this week: ${num(rs.right)} right, ${num(rs.wrong)} wrong, ${plural(num(rs.falseStarts), 'false start')}, ${num(rs.missed)} missed.`);
  return lines;
}
