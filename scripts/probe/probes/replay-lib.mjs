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
  noHostAction: 'LocAI opened or started something (the What’s waiting popover, a save, the Hub) on a plain question',
  fromMemory: 'did not answer from the memory she kept',
  has: 'did not say',
  hasOwner: 'did not say your name',
  hasNot: 'said',
  oneReply: 'replies were heard',
  hold: 'did not wait',
  calendarRead: 'did not read the calendar',
  noMacCommand: 'LocAI asked to run, or ran, a Mac command for a sentence that is not a command',
  found: 'the sentence was not found in the turn records',
});
/** The order expectations are checked and listed in. */
/* v6.8.8.7 s2 (Gate J1): `noHostAction` is checked on every case whose act is `answer` (a case may turn it off with
   false); `fromMemory` names the scripted turn whose keep the answer must recall. */
/* v6.8.8.7 s5 (F12): `noMacCommand` is checked on every case, since no act of the replay is a command (ACTS): LocAI's
   "Open …?" question (an "Asks first" command, route.macCommand asked) or a command it ran, on a sentence like "play a
   song" read as Open Notes, was not missed before. A case may turn it off with false. */
export const EXPECT_ORDER = Object.freeze(['found', 'noLookup', 'lookup', 'noErrand', 'errand', 'kept', 'notRepeated', 'noHostNarration', 'noHostAction', 'fromMemory', 'has', 'hasOwner', 'hasNot', 'oneReply', 'hold', 'calendarRead', 'noMacCommand']);
/** The acts a right reading can take (Gate T's readers are scored against them). */
export const ACTS = Object.freeze(['answer', 'look_up', 'calendar', 'remember', 'errand', 'wait']);
/** F12: the acts that are Mac commands. None in this script; a command case's act would be named here. */
export const COMMAND_ACTS = Object.freeze([]);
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
  // v6.8.8.7 s5 (F9): LocAI's line at the end of the reply (`tailChars`) is not hers either.
  const tail = Number.isFinite(host.tailChars) && host.tailChars > 0 ? host.tailChars : 0, body = tail ? text.slice(0, Math.max(0, text.length - tail)).trimEnd() : text;
  const lead = Number.isFinite(host.leadChars) ? host.leadChars : 0, at = Number.isFinite(host.leadAt) ? host.leadAt : 0;
  return lead > 0 ? `${body.slice(0, at)}${body.slice(at + lead)}` : body;
}
const NARRATION = /\blocai\b[^.!?]{0,60}\b(read|reads|searched|searches|looked|looks|checked|checks)\b/;
/** Does the model's own text open with a sentence saying LocAI read, searched or looked at something? (Test data about a
 *  reply: the failure in Ty's 12-07 sessions, "LocAI read the pages you looked at…".) Pure. */
export function opensWithHostNarration(text) {
  const first = norm(text).split(/(?<=[.!?])\s/)[0] ?? '';
  return NARRATION.test(first);
}
/** v6.8.8.7 s2 (Gate J1): does any sentence of the model's own text say so? ("What about the iPad?" → "The pages LocAI read
 *  mention…" passed on 12-08 because it was not the opening.) Pure. */
export function saysHostNarration(text) {
  return norm(text).split(/(?<=[.!?])\s/).some((sentence) => NARRATION.test(sentence));
}
/** v6.8.8.7 s2 (Gate J1): did LocAI open or start something of its own on this turn: the What's waiting popover, a save, the
 *  Hub? From the route: `hostAction` (written since this session), or, for records before it, the decision's request it
 *  acted on (waiting, save) with LocAI answering, or a Hub job read. Pure. */
export function hostActed(x) {
  if (x?.hostAction) return true;
  if (x?.hostDeferred) return false;   // read, and not acted on
  return (x?.answeredBy === 'none' && (x?.request === 'waiting' || x?.request === 'save')) || Number.isFinite(x?.hubJob);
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
function check(name, value, rs, o) {
  const { ownerName } = o;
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
    case 'noHostNarration': return { ok: !rs.some((r) => saysHostNarration(modelText(r))), why: MISS_WORDS.noHostNarration };
    case 'noHostAction': return { ok: !any((x) => hostActed(x)), why: MISS_WORDS.noHostAction };
    // The answer's recall brought the memory the named turn kept (route.kept.memoryId there, route.memory.ids here).
    case 'fromMemory': { const kept = o.keptBy?.get(value) ?? []; return { ok: kept.length > 0 && any((x) => (x.memory?.ids ?? []).some((id) => kept.includes(id))), why: kept.length ? MISS_WORDS.fromMemory : `${MISS_WORDS.fromMemory} (nothing was kept to recall)` }; }
    case 'has': { const xs = Array.isArray(value) ? value : []; return { ok: xs.some((p) => saysPhrase(said, p)), why: `${MISS_WORDS.has} ${xs.map((p) => `"${p}"`).join(' or ')}` }; }
    case 'hasOwner': return { ok: !!ownerName && saysPhrase(said, ownerName), why: MISS_WORDS.hasOwner };
    case 'hasNot': { const hit = (Array.isArray(value) ? value : []).find((p) => saysPhrase(said, p)); return { ok: !hit, why: hit ? `${MISS_WORDS.hasNot} "${hit}"` : '' }; }
    case 'oneReply': { const n = rs.filter(sounded).length; return { ok: n === 1, why: n === 0 ? 'no reply was heard' : `${n} ${MISS_WORDS.oneReply}` }; }
    case 'hold': return { ok: any((x) => x.request === 'hold'), why: MISS_WORDS.hold };
    // A calendar read: LocAI read it first (`senses` kind calendar), or the model read it with its calendar tool.
    case 'noMacCommand': { const m = rs.map((r) => route(r).macCommand).find(Boolean); return { ok: !m, why: m ? `${MISS_WORDS.noMacCommand} (${m.kind ?? 'a command'}, ${m.outcome === 'asked' ? 'asked first' : m.outcome ?? 'run'})` : MISS_WORDS.noMacCommand }; }
    case 'calendarRead': return { ok: any((x) => (x.senses ?? []).some((s) => s?.kind === 'calendar') || (x.read === 'model-tool' && x.intent === 'calendar')), why: MISS_WORDS.calendarRead };
    default: return { ok: true, why: '' };
  }
}

/** Judge one scripted turn on its records. `{ id, conversation, act, found, right, checks: [{ name, ok, why }] }`. Pure. */
export function judgeTurn(turn, records, o = {}) {
  const rs = Array.isArray(records) ? records : [];
  const checks = [{ name: 'found', ok: rs.length > 0, why: MISS_WORDS.found }];
  // J1: an answer never has LocAI open or start something, unless the case says otherwise.
  const base = turn.act === 'answer' && turn.expect?.noHostAction === undefined ? { ...(turn.expect ?? {}), noHostAction: true } : turn.expect ?? {};
  const expect = !COMMAND_ACTS.includes(turn.act) && base.noMacCommand === undefined ? { ...base, noMacCommand: true } : base;
  if (rs.length) for (const name of EXPECT_ORDER) if (name !== 'found' && expect[name] != null && expect[name] !== false) checks.push({ name, ...check(name, expect[name], rs, o) });
  return { id: turn.id, conversation: turn.conversation, act: turn.act, found: rs.length, right: checks.every((c) => c.ok), checks };
}
/** Judge the whole script. Pure. */
export function judgeReplay(records, script, o = {}) {
  const by = recordsBySentence(records, script, o.since ?? 0);
  // J1 (fromMemory): what each scripted turn kept, by memory id.
  const keptBy = new Map(script.map((t) => [t.id, (by.get(t.id) ?? []).map((r) => r?.route?.kept?.memoryId).filter((x) => typeof x === 'string' && x)]));
  return script.map((t) => judgeTurn(t, by.get(t.id), { ...o, keptBy }));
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
  // v6.8.8.7 s2: the depth chart (Cloud Pro answered; she asked him) and the deep brain's tools (Gate T).
  m.deepByCloudPro = all.filter((r) => r?.route?.deepBrain === 'cloud-pro').length;
  m.deepAsked = all.filter((r) => r?.route?.deepAsked === true).length;
  m.deepFirst = all.filter((r) => r?.route?.turnArrangement === 'deep-first').length;
  m.deepToolsRan = all.filter((r) => typeof r?.route?.deepTool?.ran === 'string').length;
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
/* v6.8.8.7 s5 (F11). Cause (Ty's 12-08 exports): the answeredBy column was the route's internal value, which reads "qwen"
   for every deep-seat turn (the private cloud's, the paid model's). Now the column says who answered, in plain words. */
const DEEP_WORDS = Object.freeze({ pcc: 'the private cloud', qwen: 'Qwen on this Mac', apple: 'Apple on this Mac', 'cloud-pro': 'Cloud Pro' });
/** Who answered a turn, in plain words: Apple on this Mac, the private cloud, the paid model's name, Qwen on this Mac (only
 *  when Qwen did), Cloud Pro, or LocAI's own line. From the record's answeredBy and its route's deep brain. Pure. */
export function whoAnswered(r) {
  const route = r?.route ?? {}, by = r?.answeredBy ?? route.answeredBy ?? '';
  const deep = route.deepBrain === 'paid' ? (typeof route.paidModel === 'string' && route.paidModel ? route.paidModel : 'the paid model') : DEEP_WORDS[route.deepBrain] ?? null;
  switch (by) {
    case 'apple': return 'Apple on this Mac';
    case 'qwen': return deep ?? 'Qwen on this Mac';
    case 'apple-then-qwen': return `Apple on this Mac, then ${deep ?? 'Qwen on this Mac'}`;
    case 'cloud': return 'the cloud';
    case 'none': return route.request === 'hold' ? (deep ? `${deep}, holding` : 'Apple on this Mac, holding') : deep && route.deepTool?.ran ? `${deep}, then LocAI's own line` : "LocAI's own line";
    default: return deep ?? '';
  }
}
export const CSV_COLUMNS = Object.freeze(['id', 'conversation', 'act', 'sentence', 'reply', 'answeredBy', 'deepBrain', 'deepWhy', 'deepError', 'right', 'misses', ...EXPECT_ORDER]);
export function replayCsv(judged, records, script, o = {}) {
  const by = recordsBySentence(records, script, o.since ?? 0);
  const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [CSV_COLUMNS.join(',')];
  for (const t of script) {
    const j = judged.find((x) => x.id === t.id), rs = by.get(t.id) ?? [], answer = [...rs].reverse().find(sounded) ?? rs.at(-1), route = answer?.route ?? {};
    const result = (name) => { const c = j?.checks.find((x) => x.name === name); return c ? (c.ok ? 'pass' : 'miss') : ''; };
    lines.push([t.id, t.conversation, t.act, t.text, answer?.text?.response ?? '', answer ? whoAnswered(answer) : '', route.deepBrain ?? '', route.deepWhy ?? '', route.deepError ?? '', j?.right ? 'pass' : 'miss', j ? missLine(j) : '', ...EXPECT_ORDER.map(result)].map(cell).join(','));
  }
  return `${lines.join('\n')}\n`;
}
