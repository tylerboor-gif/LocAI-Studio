// ── scripts/probe/probes/hear-me.mjs (v6.8.8.9 session 9, 0.9; GATE_S8.md "A2 not built: the plan for the next builder") ──
//
// Does the local model hear Ty better than the transcriber does? Stage turn-1, runs only when named:
//   npm run probe -- --stage turn-1 --only hear-me --model gemma4-e4b --sha $(git rev-parse HEAD)
// About 5 minutes, his voice, nothing kept, no spend, 0 private-cloud calls.
//
// One capture session through the launcher's speech routes (as a live conversation starts LocAI Voice), with turn clips on
// (`/tai/speech/turn-clips`: LocAI Voice keeps the last 30 s in memory and, at each turn's close, that turn's clip). Twelve
// made-up sentences are shown one at a time on this terminal for him to read aloud. For each:
//   - the transcriber's words: the turn's `final` from LocAI Voice's event stream (the voice log keeps no words, by design;
//     its `close` rows are counted), held in memory only for the scoring below;
//   - the clip: the local model is asked with the turn's clip by reference (`audio: { turnId, ms }`), as the app's turn names
//     it: the launcher takes it from LocAI Voice once (`turnClip`) and puts it in the worker's request; it never reaches
//     this probe. "Write exactly what was said", as gemma-audio asks. v6.8.8.9 s10 (Z7): `ms` is asked as the app asks it
//     (heard.ts clipSpanMs): from his first word's start to the turn's close on LocAI Voice's audio clock, so Voice's half
//     second lies before his first word; the clip's length is reported against the turn's;
//   - both are scored against the shown sentence (words right, in order; the sentence whole; its name and its hard word);
//   - the clip is dropped (`turnClipDrop`) and the transcript and her answer are let go before the next sentence.
// At the end the capture stops and the turn-clips setting is put back as it was found. The receipt carries numbers and codes
// only. The listening switch (A7) is not touched, and heard.ts's threshold is only read, to count turns under it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launcher, LAUNCHER, sleep } from './launcher-client.mjs';
import { withSeatQwen } from './replay-readers-lib.mjs';

const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
/** The median of the finite numbers, not rounded (a confidence is a fraction), or NaN. Pure. */
const median = (xs) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!v.length) return NaN; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };

/** LocAI Voice's event stream (GET /tai/speech/events), as pickup-lib's speechEvents reads it: each event handed to `on` and
 *  dropped; a 409 means a LocAI view already listens. Its close also cancels the reader: an abort alone left a pending read
 *  waiting after several requests to the same launcher (seen in this step's test), so the step never ended. */
export async function voiceEvents(ctx, on) {
  const f = ctx.fetchImpl ?? fetch, ac = new AbortController();
  let r;
  try { r = await f(`${LAUNCHER}/tai/speech/events`, { headers: H, signal: ac.signal, redirect: 'error' }); }
  catch (e) { return { ok: false, notRunning: (e?.cause?.code ?? e?.code) === 'ECONNREFUSED', status: 0 }; }
  if (!r.ok) { await r.body?.cancel?.().catch(() => undefined); return { ok: false, status: r.status }; }
  const reader = r.body.getReader(), dec = new TextDecoder();
  const pump = (async () => {
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; try { const e = JSON.parse(line); if (e?.replayed !== true) on(e); } catch { /* a malformed line is skipped */ } }
      }
    } catch { /* closed */ }
    buf = '';
  })();
  return { ok: true, close: async () => { ac.abort(); await reader.cancel().catch(() => undefined); await pump; } };
}

/** Twelve made-up sentences, each with an ordinary first name (and some a place) and a word a transcriber may get wrong.
 *  No numbers and no contractions (a transcriber writes "9" or "nine", "do not" or "don't": both would be right).
 *  `keys`: the name and the hard word, scored on their own. */
export const HEAR_SENTENCES = Object.freeze([
  { text: 'Ask Nora to pick up the cardamom on her way home.', keys: ['Nora', 'cardamom'] },
  { text: 'The train to Worcester leaves before the market closes.', keys: ['Worcester', 'market'] },
  { text: 'Felix left his scarf in the foyer of the old library.', keys: ['Felix', 'foyer'] },
  { text: 'We should buy quinoa and chorizo for dinner with Hugo.', keys: ['Hugo', 'quinoa'] },
  { text: 'Clara found a quiet cafe near Greenwich after the rain.', keys: ['Clara', 'Greenwich'] },
  { text: 'Tell Simon the gnocchi needs a little more paprika.', keys: ['Simon', 'gnocchi'] },
  { text: 'Grace is driving to Leicester to see her cousin.', keys: ['Grace', 'Leicester'] },
  { text: 'Oliver wants clementines and almond butter from the shop.', keys: ['Oliver', 'clementines'] },
  { text: 'The colonel from Edinburgh brought a jar of honey.', keys: ['colonel', 'Edinburgh'] },
  { text: 'Ruth asked whether the sorbet has any lemon in it.', keys: ['Ruth', 'sorbet'] },
  { text: 'Ingrid will meet us by the fountain in Gloucester.', keys: ['Ingrid', 'Gloucester'] },
  { text: 'Victor keeps his bicycle in the shed behind the bakery.', keys: ['Victor', 'bicycle'] },
].map((s) => Object.freeze({ ...s, keys: Object.freeze(s.keys) })));

/** What the local model is asked (gemma-audio's words, so the two measures compare). */
export const HEAR_SYSTEM = 'You are a helpful assistant. Answer in one short sentence.';
export const HEAR_ASK = 'Write exactly what was said. Reply with the sentence only.';
export const OWNER_TIME = 'About 5 minutes, your voice, nothing kept. No spend; 0 private-cloud calls.';

/** The words of a text: accents and apostrophes dropped, lower case, letters and digits only. Pure. */
export const hearWords = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/['‘’`]/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
/** Which of the shown sentence's words were heard, in order (the longest common run of words, LCS): one true or false per
 *  shown word. A word heard out of order, or added, is not counted right. Pure. */
export function wordsHeard(heard, shown) {
  const a = hearWords(shown), b = hearWords(heard), n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const hit = new Array(n).fill(false);
  for (let i = 0, j = 0; i < n && j < m;) { if (a[i] === b[j]) { hit[i] = true; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return hit;
}
/** One sentence scored: words right of shown, the sentence whole (exactly its words, nothing added), and its keys heard. Pure. */
export function scoreSentence(heard, sentence) {
  const hit = wordsHeard(heard, sentence.text), have = hearWords(heard), want = hearWords(sentence.text);
  return { hit, right: hit.filter(Boolean).length, of: want.length, whole: have.length === want.length && have.every((w, i) => w === want[i]),
    keys: sentence.keys.filter((k) => { const kw = hearWords(k); return have.some((_, i) => kw.every((x, j) => have[i + j] === x)); }).length };
}

/** The receipt's numbers from the per-sentence rows (numbers and booleans only; no words). Pure.
 *  A row: { heard, split, asked, ok, clipMs, turnMs, askMs, firstMs, confidence, t: score | null, g: score | null }. */
export function hearMetrics(rows, threshold = null) {
  const heard = rows.filter((r) => r.heard), both = heard.filter((r) => r.t && r.g);
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : -1);
  const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
  const m = { sentencesShown: rows.length, sentencesHeard: heard.length, sentencesSplit: rows.filter((r) => r.split).length,
    gemmaAsked: rows.filter((r) => r.asked).length, gemmaFailed: rows.filter((r) => r.asked && !r.ok).length,
    clipsMissing: rows.filter((r) => r.asked && r.ok && !(r.clipMs > 0)).length, clipsDropped: rows.filter((r) => r.dropped).length };
  // Words right (percent of the shown sentence's words), over the sentences both were scored on, so the two compare.
  const words = sum(both, (r) => r.t.of);
  m.wordsShown = words;
  m.transcriberWordsPercent = pct(sum(both, (r) => r.t.right), words);
  m.gemmaWordsPercent = pct(sum(both, (r) => r.g.right), words);
  m.wordsGemmaOnly = sum(both, (r) => r.t.hit.filter((h, i) => !h && r.g.hit[i]).length);
  m.wordsTranscriberOnly = sum(both, (r) => r.t.hit.filter((h, i) => h && !r.g.hit[i]).length);
  m.keysShown = sum(both, (r) => r.keysOf ?? 2);
  m.transcriberKeysRight = sum(both, (r) => r.t.keys);
  m.gemmaKeysRight = sum(both, (r) => r.g.keys);
  // Sentences whole: the bar GATE_S8.md sets for A7 (Gemma right on at least a quarter of those the transcriber got wrong,
  // and wrong on none it got right).
  const tWrong = both.filter((r) => !r.t.whole), tRight = both.filter((r) => r.t.whole);
  m.sentencesScored = both.length;
  m.transcriberSentencesRight = tRight.length;
  m.gemmaSentencesRight = both.filter((r) => r.g.whole).length;
  m.transcriberWrong = tWrong.length;
  m.gemmaRightWhereTranscriberWrong = tWrong.filter((r) => r.g.whole).length;
  m.gemmaWrongWhereTranscriberRight = tRight.filter((r) => !r.g.whole).length;
  m.gemmaRightWhereWrongPercent = pct(m.gemmaRightWhereTranscriberWrong, tWrong.length);
  m.gemmaWrongWhereRightPercent = pct(m.gemmaWrongWhereTranscriberRight, tRight.length);
  m.barMet = tWrong.length > 0 && m.gemmaRightWhereTranscriberWrong * 4 >= tWrong.length && m.gemmaWrongWhereTranscriberRight === 0 ? 1 : 0;
  // Time per ask (the whole ask, and to her first word), and the clip's length.
  const askMs = median(rows.filter((r) => r.asked && r.ok).map((r) => r.askMs)), firstMs = median(rows.filter((r) => r.asked && r.ok).map((r) => r.firstMs));
  const maxAsk = Math.max(-1, ...rows.filter((r) => r.asked && r.ok && Number.isFinite(r.askMs)).map((r) => r.askMs));
  const clipMs = median(rows.filter((r) => r.clipMs > 0).map((r) => r.clipMs));
  m.askMedianMs = Number.isFinite(askMs) ? Math.round(askMs) : -1;
  m.askMaxMs = Math.round(maxAsk);
  m.firstWordMedianMs = Number.isFinite(firstMs) ? Math.round(firstMs) : -1;
  m.clipMedianMs = Number.isFinite(clipMs) ? Math.round(clipMs) : -1;
  // Z7: the turn's length (his first word's start to its close, LocAI Voice's audio clock) against the clip's: the clip
  // should be the turn and Voice's half second before his first word. Turns asked without both stamps are counted.
  const turnMs = median(rows.filter((r) => r.asked && r.turnMs > 0).map((r) => r.turnMs));
  const over = median(rows.filter((r) => r.asked && r.ok && r.clipMs > 0 && r.turnMs > 0).map((r) => r.clipMs - r.turnMs));
  m.turnMedianMs = Number.isFinite(turnMs) ? Math.round(turnMs) : -1;
  m.clipOverTurnMedianMs = Number.isFinite(over) ? Math.round(over) : -1;
  m.turnsUnstamped = rows.filter((r) => r.asked && !(r.turnMs > 0)).length;
  // The transcriber's own least confidence per turn (LocAI Voice `wordsConfidence`; none when the build did not compile it),
  // against whether it was right: what HEARD_UNSURE_BELOW would have sent. Thousandths.
  const withC = both.filter((r) => Number.isFinite(r.confidence)), milli = (v) => (Number.isFinite(v) ? Math.round(v * 1000) : -1);
  const cWrong = withC.filter((r) => !r.t.whole).map((r) => r.confidence), cRight = withC.filter((r) => r.t.whole).map((r) => r.confidence);
  m.confidenceTurns = withC.length;
  m.confidenceWrongMedianMilli = milli(median(cWrong));
  m.confidenceRightMedianMilli = milli(median(cRight));
  m.confidenceWrongMaxMilli = cWrong.length ? milli(Math.max(...cWrong)) : -1;
  m.confidenceRightMinMilli = cRight.length ? milli(Math.min(...cRight)) : -1;
  if (Number.isFinite(threshold)) {
    m.thresholdMilli = milli(threshold);
    m.wrongUnderThreshold = cWrong.filter((c) => c < threshold).length;
    m.rightUnderThreshold = cRight.filter((c) => c < threshold).length;
    // Of the turns the threshold would send, how many Gemma got whole where the transcriber did not.
    m.sentUnderThresholdGemmaFixed = withC.filter((r) => r.confidence < threshold && !r.t.whole && r.g.whole).length;
  }
  return m;
}

/** heard.ts's HEARD_UNSURE_BELOW, read from its source (only read; never changed here), or null. */
export function unsureThreshold(root) {
  try { const m = /export const HEARD_UNSURE_BELOW\s*=\s*([0-9.]+)\s*;/.exec(readFileSync(join(root, 'src', 'utils', 'tai', 'heard.ts'), 'utf8')); const v = m ? Number(m[1]) : NaN; return Number.isFinite(v) ? v : null; }
  catch { return null; }
}

/** Z7: a turn's close on LocAI Voice's audio clock, as the app reads it (appleSpeechAdapter.ts voiceAudioMs): the final's
 *  `micAudioMs` when Voice sends one, else its own stamp `at` from the microphone's start (`anchor`, micStarted's `at`;
 *  null after inputRecovered or micStopped); null when neither is known. Pure. */
export function closeOnAudioClock(e, anchor) {
  if (Number.isFinite(e?.micAudioMs)) return e.micAudioMs;
  return anchor != null && Number.isFinite(e?.at) ? e.at - anchor : null;
}
/** Z7: the turn's length and the clip's length to ask for, by the app's rule (heard.ts clipSpanMs) over the sentence's
 *  turns: from the first turn's first word's start to the last turn's close (its clip is the one kept), both on LocAI
 *  Voice's audio clock; `turnMs` null without both. No close: the words' span, as the app falls back. No word range at all
 *  (the app would send no length and its turn asks 30 s, whose clip is over the launcher's 1 MiB frame): an estimate from
 *  the shown sentence's words with 3 s to spare, as before, and counted. At most 30 s. Pure. */
export function turnClipMs(turns, sentence) {
  const ranges = turns.map((t) => t.audioMs).filter((a) => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite));
  if (!ranges.length) return { ms: Math.min(30000, hearWords(sentence?.text).length * 600 + 1000 + 3000), turnMs: null };
  const first = Math.min(...ranges.map((a) => a[0])), last = Math.max(...ranges.map((a) => a[1])), close = turns.at(-1)?.closeMs;
  if (Number.isFinite(close) && close >= first) { const turnMs = Math.max(last, close) - first; return { ms: turnMs, turnMs }; }
  return { ms: last - first, turnMs: null };
}

/** One ask with the turn's clip by reference. Her text is returned to the caller to score and then let go. */
async function askWithClip(ctx, i, turnId, ms) {
  const f = ctx.fetchImpl ?? fetch, t0 = Date.now();
  const body = { requestId: `hear-me-s${i + 1}-${t0.toString(36)}`, temperature: 0, maxTokens: 60,
    messages: [{ role: 'system', content: HEAR_SYSTEM }, { role: 'user', content: HEAR_ASK }], audio: { turnId, ms } };
  let r, raw;
  try {
    r = await f(`${LAUNCHER}/tai/local/generate`, { method: 'POST', headers: H, redirect: 'error', signal: AbortSignal.timeout(120_000), body: JSON.stringify(body) });
    raw = await r.text();
  } catch (e) { return { ok: false, code: e?.name === 'TimeoutError' ? 'timeout' : 'request-failed' }; }
  const clipMs = Number(r.headers?.get?.('x-locai-clip-ms'));
  if (!r.ok) { let code = `http-${r.status}`; try { const j = JSON.parse(raw); code = String(j?.error?.code ?? j?.code ?? code).slice(0, 40); } catch { /* not JSON */ } return { ok: false, code, clipMs }; }
  let text = '', firstMs = null, failed = null;
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    let j; try { j = JSON.parse(line); } catch { continue; }
    if (j.type === 'text' && typeof j.text === 'string') text += j.text;
    if (j.type === 'metrics' && Number.isFinite(j.firstGeneratedTokenMs)) firstMs = j.firstGeneratedTokenMs;
    if (j.type === 'completed' && Number.isFinite(j.metrics?.firstGeneratedTokenMs)) firstMs = j.metrics.firstGeneratedTokenMs;
    if (j.type === 'error') failed = String(j.code ?? 'error');
  }
  if (failed) return { ok: false, code: failed, clipMs };
  return { ok: true, text, firstMs, askMs: Date.now() - t0, clipMs: Number.isFinite(clipMs) ? clipMs : -1 };
}

const ASK_START = [
  'hear-me: does the model on this Mac hear you better than the transcriber? ' + OWNER_TIME,
  'End any TIA voice session in LocAI first. Twelve made-up sentences appear here one at a time: read each aloud in your normal voice,',
  'then wait for the next. Your recording of each stays in memory on this Mac and is dropped after one ask; no words are kept.',
  'Start? Type y (yes) or s (skip):',
].join('\n');

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const status = await launcher(ctx, '/tai/speech/status');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (status.body?.path === 'legacy') return { status: 'not-run', code: 'LEGACY_VOICE_PATH' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const ok = await ctx.ask(ASK_START);
  if (!/^y/i.test(String(ok ?? '').trim())) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  return withSeatQwen(ctx, 'hear-me', async () => {
    const st = await launcher(ctx, '/tai/local/status');
    if (st.body?.health?.features?.audio?.enabled !== true) return { status: 'not-run', code: 'AUDIO_UNSUPPORTED' };
    // The turn-clips setting as found (a drop changes nothing else and answers with it), so it is put back at the end.
    const found = await launcher(ctx, '/tai/speech/turn-clips', { drop: true });
    if (!found.ok || typeof found.body?.enabled !== 'boolean') return { status: 'not-run', code: 'TURN_CLIPS_ROUTE_MISSING' };
    const wasOn = found.body.enabled;
    let launched = await launcher(ctx, '/tai/speech/launch', {});
    for (let waited = 0; launched.ok && launched.body?.building === true; waited += 2000) {
      if (waited > 240_000) return { status: 'fail', code: 'VOICE_BUILD_TIMEOUT' };
      await sleep(ctx.pollMs ?? 2000); launched = await launcher(ctx, '/tai/speech/launch', {});
    }
    if (!launched.ok) return { status: 'fail', code: `VOICE_LAUNCH_HTTP_${launched.status || 0}` };
    const on = await launcher(ctx, '/tai/speech/turn-clips', { enabled: true });
    if (!on.ok || on.body?.enabled !== true) { await launcher(ctx, '/tai/speech/turn-clips', { enabled: wasOn }); return { status: 'fail', code: 'TURN_CLIPS_NOT_ON' }; }
    // LocAI Voice's events: a final's words and turn are held only until its sentence is scored. Nothing else is kept.
    let ready = false, open = null, finals = [], anchor = null;
    const stream = await voiceEvents(ctx, (e) => {
      if (e?.type === 'ready') ready = true;
      if (e?.type === 'micStarted') anchor = Number.isFinite(e.at) ? e.at : null;   // Z7: the audio clock's 0, as the app takes it
      if (e?.type === 'inputRecovered' || e?.type === 'micStopped') anchor = null;
      if (e?.type === 'wordsConfidence' && Number.isFinite(e.confidence)) open = open == null ? e.confidence : Math.min(open, e.confidence);
      if (e?.type === 'final' && e.ambient !== true && typeof e.turnId === 'string') { finals.push({ turnId: e.turnId, text: String(e.text ?? ''), audioMs: e.audioMs, closeMs: closeOnAudioClock(e, anchor), confidence: open, at: Date.now() }); open = null; }
    });
    if (!stream.ok) { await launcher(ctx, '/tai/speech/turn-clips', { enabled: wasOn }); return stream.notRunning ? { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } : stream.status === 409 ? { status: 'not-run', code: 'SPEECH_STREAM_BUSY' } : { status: 'fail', code: `EVENTS_HTTP_${stream.status}` }; }
    const since = Date.now(), rows = [];
    let started = false;
    try {
      await launcher(ctx, '/tai/speech/command', { cmd: 'hello' });
      for (let i = 0; i < 150 && !ready; i++) await sleep(100);
      if (!ready) return { status: 'fail', code: 'VOICE_NOT_READY' };
      const start = await launcher(ctx, '/tai/speech/command', { cmd: 'start', maxSeconds: 1200, idleSeconds: 600 });
      if (!start.ok) return { status: 'fail', code: `START_${start.status || 'FAILED'}` };
      started = true;
      await sleep(ctx.settleMs ?? 1500);
      const waitMs = ctx.sentenceWaitMs ?? 45_000, quietMs = ctx.quietMs ?? 2500;
      for (const [i, s] of HEAR_SENTENCES.entries()) {
        finals = []; open = null;
        say(ctx, `\n  (${i + 1} of ${HEAR_SENTENCES.length}) Read aloud: "${s.text}"`);
        const end = Date.now() + waitMs;
        while (!finals.length && Date.now() < end) await sleep(50);
        // A sentence split in two turns: wait until he has been quiet, then take every turn of it.
        let last = finals.length;
        for (let quietEnd = Date.now() + quietMs; finals.length && Date.now() < quietEnd;) { await sleep(50); if (finals.length !== last) { last = finals.length; quietEnd = Date.now() + quietMs; } }
        const turns = finals.splice(0);
        const row = { heard: turns.length > 0, split: turns.length > 1, asked: false, ok: false, dropped: false, keysOf: s.keys.length, t: null, g: null, confidence: null };
        if (row.heard) {
          const conf = turns.map((t) => t.confidence).filter(Number.isFinite);
          row.confidence = conf.length ? Math.min(...conf) : null;
          row.t = scoreSentence(turns.map((t) => t.text).join(' '), s);
          const span = turnClipMs(turns, s);   // Z7: asked as the app asks
          const a = await askWithClip(ctx, i, turns.at(-1).turnId, Math.max(0, Math.min(30000, Math.round(span.ms))));
          row.asked = true; row.ok = a.ok; row.clipMs = a.clipMs; row.turnMs = span.turnMs; row.askMs = a.askMs; row.firstMs = a.firstMs; row.code = a.code;
          if (a.ok) row.g = scoreSentence(a.text, s);
          const drop = await launcher(ctx, '/tai/speech/turn-clips', { drop: true });
          row.dropped = drop.ok;
          say(ctx, `    heard: transcriber ${row.t.right}/${row.t.of} words, model ${row.g ? `${row.g.right}/${row.g.of}` : `not answered (${a.code})`}${a.ok ? `, ${a.askMs} ms, clip ${a.clipMs} ms` : ''}${span.turnMs != null ? `, turn ${Math.round(span.turnMs)} ms` : ''}.`);
        } else say(ctx, '    nothing heard within the wait; on to the next.');
        rows.push(row);
        if (rows.length >= 3 && rows.every((r) => r.asked && !r.ok)) break;   // the model refuses every ask: stop asking him
      }
    } finally {
      if (started) await launcher(ctx, '/tai/speech/command', { cmd: 'stop' });
      await stream.close();
      await launcher(ctx, '/tai/speech/turn-clips', { drop: true });
      await launcher(ctx, '/tai/speech/turn-clips', { enabled: wasOn });   // put back as found (the switch's own state)
      finals = []; open = null;
    }
    const metrics = hearMetrics(rows, unsureThreshold(ctx.root ?? process.cwd()));
    const log = await launcher(ctx, `/tai/speech/voice-log?from=${Math.floor(since)}&to=${Math.ceil(Date.now())}`);
    metrics.closesLogged = Array.isArray(log.body?.events) ? log.body.events.filter((e) => e?.kind === 'close').length : -1;
    say(ctx, `  hear-me: words right, transcriber ${metrics.transcriberWordsPercent}% and model ${metrics.gemmaWordsPercent}%; sentences whole ${metrics.transcriberSentencesRight} and ${metrics.gemmaSentencesRight} of ${metrics.sentencesScored}; the model right where the transcriber was wrong ${metrics.gemmaRightWhereTranscriberWrong} of ${metrics.transcriberWrong}, wrong where it was right ${metrics.gemmaWrongWhereTranscriberRight} of ${metrics.transcriberSentencesRight}; ${metrics.askMedianMs} ms per ask.`);
    if (!metrics.sentencesHeard) return { status: 'not-run', code: 'NOTHING_HEARD', metrics };
    if (metrics.gemmaAsked && metrics.gemmaFailed === metrics.gemmaAsked) return { status: 'not-run', code: `AUDIO_${String(rows.find((r) => r.code)?.code ?? 'failed').toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 40)}`, metrics };
    if (metrics.clipsMissing && metrics.clipsMissing === metrics.gemmaAsked - metrics.gemmaFailed) return { status: 'fail', code: 'NO_CLIP_REACHED_HER', metrics };
    return { status: 'pass', code: 'MEASURED', metrics };
  });
}
