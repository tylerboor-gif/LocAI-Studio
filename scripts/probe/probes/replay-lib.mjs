// v6.8.8.7 session 1, Gate R (R1, R3) — the conversation replay's one judge. Used by TIA › Check-up › Conversation replay
// (src/components/insights/ConversationReplay.tsx, through replay-lib.d.mts) and by the probe stage `replay-1`
// (replay.mjs), so the screen and the receipt can never disagree. Pure: no Node and no browser API, no import.
//
// It reads LocAI's own turn records (telemetry/types.ts TaiTurnRecord: the route, the stages and, on the Mac only, the
// prompt and reply text) for the sentences of scripts/probe/replay-script.json, found by exact sentence, and checks each
// turn's `expect`. A record's text is read here and never leaves: the screen shows it to Ty on his Mac, the probe posts
// numbers only. The has/hasNot strings are test data about a reply to a made-up sentence, never a way to read Ty.

/** What each expectation's miss says on the screen and in the export. */
export const MISS_WORDS = Object.freeze({
  noLookup: 'searched the web when she should not have',
  lookup: 'did not search the web',
  noErrand: 'started an errand for a question',
  errand: 'did not start the errand',
  kept: 'kept nothing',
  notRepeated: 'said an earlier line again',
  noHostNarration: "spoke LocAI's reading as her own words",
  has: 'did not say',
  hasOwner: 'did not say your name',
  hasNot: 'said',
  oneReply: 'replies were heard',
  hold: 'did not wait',
  calendarRead: 'did not read the calendar',
  found: 'the sentence was not found in the turn records',
});
/** The order expectations are checked and listed in. */
export const EXPECT_ORDER = Object.freeze(['found', 'noLookup', 'lookup', 'noErrand', 'errand', 'kept', 'notRepeated', 'noHostNarration', 'has', 'hasOwner', 'hasNot', 'oneReply', 'hold', 'calendarRead']);
/** The acts a right reading can take (Gate T's readers are scored against them). */
export const ACTS = Object.freeze(['answer', 'look_up', 'calendar', 'remember', 'errand', 'wait']);
/** Where the replay's run row is kept: the launcher's telemetry store, kind `probe`, this suite (numbers and states only). */
export const REPLAY_SUITE = 'conversation-replay';

const norm = (s) => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Whether `text` holds `phrase` as whole words, ignoring case and curly quotes ("8" is not in "18", "tia" not in "essential"). Pure. */
export function saysPhrase(text, phrase) {
  const p = norm(phrase);
  if (!p) return false;
  return new RegExp(`(^|[^a-z0-9])${escape(p)}($|[^a-z0-9])`).test(norm(text));
}
const sounded = (r) => Number.isFinite(r?.stages?.firstAudioOut);
/** The scripted sentence a record answers: its prompt, word for word (ignoring case and spacing), or null. Pure. */
export const sentenceKey = (s) => norm(s);

/** The model's own words in a reply: without LocAI's lines (route.host: the whole reply, or its first `leadChars`). Pure. */
export function modelText(r) {
  const text = String(r?.text?.response ?? ''), host = r?.route?.host;
  if (!host) return text;
  if (host.whole === true) return '';
  const lead = Number.isFinite(host.leadChars) ? host.leadChars : 0, at = Number.isFinite(host.leadAt) ? host.leadAt : 0;
  return lead > 0 ? `${text.slice(0, at)}${text.slice(at + lead)}` : text;
}
/** Does the model's own text open with a sentence saying LocAI read, searched or looked at something? (Test data about a
 *  reply: the failure in Ty's 12-07 sessions, "LocAI read the pages you looked at…".) Pure. */
export function opensWithHostNarration(text) {
  const first = norm(text).split(/(?<=[.!?])\s/)[0] ?? '';
  return /\blocai\b[^.!?]{0,60}\b(read|reads|searched|searches|looked|looks|checked|checks)\b/.test(first);
}

/** The records for each scripted turn since `since` (oldest first): Map id → records. Pure. */
export function recordsBySentence(records, script, since = 0) {
  const byText = new Map(script.map((t) => [sentenceKey(t.text), t.id]));
  const out = new Map(script.map((t) => [t.id, []]));
  for (const r of [...(Array.isArray(records) ? records : [])].sort((a, b) => a.at - b.at)) {
    if (!(r?.at >= since)) continue;
    const id = byText.get(sentenceKey(r?.text?.prompt));
    if (id) out.get(id).push(r);
  }
  return out;
}

/** One expectation's result for one scripted turn: { name, ok, why }. `rs` are the turn's records (oldest first). Pure. */
function check(name, value, rs, { ownerName }) {
  const route = (r) => r?.route ?? {};
  const any = (f) => rs.some((r) => f(route(r), r));
  const answer = [...rs].reverse().find(sounded) ?? rs.at(-1);
  const said = String(answer?.text?.response ?? '');
  const searched = any((x) => !!x.lookup || (x.webLookup?.sources?.length ?? 0) > 0);
  switch (name) {
    case 'noLookup': return { ok: !searched, why: MISS_WORDS.noLookup };
    case 'lookup': return { ok: searched, why: MISS_WORDS.lookup };
    case 'noErrand': return { ok: !any((x) => !!x.errand), why: MISS_WORDS.noErrand };
    case 'errand': return { ok: any((x) => !!x.errand), why: MISS_WORDS.errand };
    case 'kept': return { ok: any((x) => ['kept', 'already', 'corrected'].includes(x.kept?.outcome)), why: MISS_WORDS.kept };
    case 'notRepeated': return { ok: !any((x) => x.repeatedOwnLine === true), why: MISS_WORDS.notRepeated };
    case 'noHostNarration': return { ok: !rs.some((r) => opensWithHostNarration(modelText(r))), why: MISS_WORDS.noHostNarration };
    case 'has': { const xs = Array.isArray(value) ? value : []; return { ok: xs.some((p) => saysPhrase(said, p)), why: `${MISS_WORDS.has} ${xs.map((p) => `"${p}"`).join(' or ')}` }; }
    case 'hasOwner': return { ok: !!ownerName && saysPhrase(said, ownerName), why: MISS_WORDS.hasOwner };
    case 'hasNot': { const hit = (Array.isArray(value) ? value : []).find((p) => saysPhrase(said, p)); return { ok: !hit, why: hit ? `${MISS_WORDS.hasNot} "${hit}"` : '' }; }
    case 'oneReply': { const n = rs.filter(sounded).length; return { ok: n === 1, why: n === 0 ? 'no reply was heard' : `${n} ${MISS_WORDS.oneReply}` }; }
    case 'hold': return { ok: any((x) => x.request === 'hold'), why: MISS_WORDS.hold };
    // A calendar read: LocAI read it first (`senses` kind calendar), or the model read it with its calendar tool.
    case 'calendarRead': return { ok: any((x) => (x.senses ?? []).some((s) => s?.kind === 'calendar') || (x.read === 'model-tool' && x.intent === 'calendar')), why: MISS_WORDS.calendarRead };
    default: return { ok: true, why: '' };
  }
}

/** Judge one scripted turn on its records. `{ id, conversation, act, found, right, checks: [{ name, ok, why }] }`. Pure. */
export function judgeTurn(turn, records, o = {}) {
  const rs = Array.isArray(records) ? records : [];
  const checks = [{ name: 'found', ok: rs.length > 0, why: MISS_WORDS.found }];
  if (rs.length) for (const name of EXPECT_ORDER) if (name !== 'found' && turn.expect?.[name] != null && turn.expect[name] !== false) checks.push({ name, ...check(name, turn.expect[name], rs, o) });
  return { id: turn.id, conversation: turn.conversation, act: turn.act, found: rs.length, right: checks.every((c) => c.ok), checks };
}
/** Judge the whole script. Pure. */
export function judgeReplay(records, script, o = {}) {
  const by = recordsBySentence(records, script, o.since ?? 0);
  return script.map((t) => judgeTurn(t, by.get(t.id), o));
}
/** The misses of one judged turn, in words ("searched the web when she should not have; said an earlier line again"). Pure. */
export const missLine = (j) => j.checks.filter((c) => !c.ok).map((c) => c.why).join('; ');

const median = (xs) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2); };
/** End of his words (spoken: speech end; typed: the transcript or the turn's start) to her first sound. Pure. */
export const soundMs = (st) => { const a = [st?.speechEnd, st?.transcriptFinal, st?.turnStart].find(Number.isFinite), b = [st?.ackOut, st?.firstAudioOut].filter(Number.isFinite); return Number.isFinite(a) && b.length && Math.min(...b) >= a ? Math.min(...b) - a : null; };
const mask = (ids, script) => { let m = 0; script.forEach((t, i) => { if (i < 31 && ids.includes(t.id)) m |= 1 << i; }); return m >>> 0; };

/** The receipt's numbers for a judged run (numbers only; no text). Pure. */
export function replayMetrics(judged, script, records, o = {}) {
  const by = recordsBySentence(records, script, o.since ?? 0), all = [...by.values()].flat();
  const m = { cases: script.length, found: judged.filter((j) => j.found > 0).length, foundOnce: judged.filter((j) => j.found === 1).length, right: judged.filter((j) => j.right).length };
  m.missMask = mask(judged.filter((j) => !j.right).map((j) => j.id), script);
  m.notFoundMask = mask(judged.filter((j) => !j.found).map((j) => j.id), script);
  for (const c of [...new Set(script.map((t) => t.conversation))]) m[`conv${c.toUpperCase()}Right`] = judged.filter((j) => j.conversation === c && j.right).length;
  for (const name of EXPECT_ORDER) if (name !== 'found') { const n = judged.reduce((k, j) => k + j.checks.filter((x) => x.name === name && !x.ok).length, 0); if (n) m[`missed${name[0].toUpperCase()}${name.slice(1)}`] = n; }
  m.replies = all.length;
  m.repliesCancelledBeforeSound = all.filter((r) => ['cancelled', 'interrupted'].includes(r?.outcome?.delivery) && !sounded(r)).length;
  const s = median(all.map((r) => soundMs(r.stages))); if (s != null) m.toFirstSoundMedianMs = Math.round(s);
  // The private cloud as the turns saw it: deep turns it sat in (or failed in), and query writers it ran.
  const deep = all.filter((r) => r?.route?.deepBrain === 'pcc' || r?.route?.deepWhy === 'pcc-error'), deepFailed = all.filter((r) => r?.route?.deepWhy === 'pcc-error');
  const query = all.filter((r) => r?.route?.query?.by === 'pcc'), queryFailed = query.filter((r) => r.route.query.outcome === 'failed');
  m.pccCalls = deep.length + query.length; m.pccFailed = deepFailed.length + queryFailed.length;
  m.deepByApple = all.filter((r) => r?.route?.deepBrain === 'apple').length;
  return m;
}

/** The stage's verdict: about the run, not her score. Pure. */
export function replayVerdict(m, run) {
  if (!run) return { status: 'not-run', code: 'NO_REPLAY_RUN' };
  if (run.state === 'stopped') return { status: 'fail', code: 'RUN_STOPPED' };
  if (run.state !== 'finished') return { status: 'fail', code: run.state === 'running' ? 'RUN_NOT_FINISHED' : 'RUN_FAILED' };
  if (m.found < m.cases) return { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND' };
  if (m.foundOnce < m.cases) return { status: 'fail', code: 'SOME_SENTENCES_ANSWERED_TWICE' };
  return { status: 'pass', code: 'EVERY_SENTENCE_FOUND_ONCE' };
}

/** The export (Ty's own download): one CSV line per sentence. Text is his to send. Pure. */
export const CSV_COLUMNS = Object.freeze(['id', 'conversation', 'act', 'sentence', 'reply', 'answeredBy', 'deepBrain', 'deepWhy', 'deepError', 'right', 'misses', ...EXPECT_ORDER]);
export function replayCsv(judged, records, script, o = {}) {
  const by = recordsBySentence(records, script, o.since ?? 0);
  const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [CSV_COLUMNS.join(',')];
  for (const t of script) {
    const j = judged.find((x) => x.id === t.id), rs = by.get(t.id) ?? [], answer = [...rs].reverse().find(sounded) ?? rs.at(-1), route = answer?.route ?? {};
    const result = (name) => { const c = j?.checks.find((x) => x.name === name); return c ? (c.ok ? 'pass' : 'miss') : ''; };
    lines.push([t.id, t.conversation, t.act, t.text, answer?.text?.response ?? '', answer?.answeredBy ?? '', route.deepBrain ?? '', route.deepWhy ?? '', route.deepError ?? '', j?.right ? 'pass' : 'miss', j ? missLine(j) : '', ...EXPECT_ORDER.map(result)].map(cell).join(','));
  }
  return `${lines.join('\n')}\n`;
}
