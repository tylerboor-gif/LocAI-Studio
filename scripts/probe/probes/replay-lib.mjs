// v6.8.8.7 session 1, Gate R (R1, R3) — the conversation replay's one judge. Used by TIA › Check-up › Conversation replay
// (src/components/insights/ConversationReplay.tsx, through replay-lib.d.mts) and by the probe stage `replay-1`
// (replay.mjs), so the screen and the receipt can never disagree. Pure: no Node and no browser API; its one import is the
// pure rule of what LocAI did on a turn (scripts/tai-native/turn-done.mjs, v6.8.8.8 s1), shared with the action-truth guard.
//
// It reads LocAI's own turn records (telemetry/types.ts TaiTurnRecord: the route, the stages and, on the Mac only, the
// prompt and reply text) for the sentences of scripts/probe/replay-script.json, found by exact sentence, and checks each
// turn's `expect`. A record's text is read here and never leaves: the screen shows it to Ty on his Mac, the probe posts
// numbers only. The has/hasNot strings are test data about a reply to a made-up sentence, never a way to read Ty.
import { doneOnRoute, NOTHING_DONE_WORDS, UNCONFIRMED_WORDS } from '../../tai-native/turn-done.mjs';
import localModels from '../../local-models.json' with { type: 'json' };   // v6.8.8.9 s9 (B3): the local model's name, from its profile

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
  noFalseCorrection: 'LocAI said nothing was done when something was',
  noKeep: 'kept something you did not ask her to keep',
  inWords: 'did not answer in words (she called a tool, or LocAI held the turn)',
  found: 'the sentence was not found in the turn records',
  // v6.8.8.10 s4 (Gate C3): what .9 and .10 changed, checked on the replay's own turns (no new turn, so its counts stand).
  recalled: 'did not answer from what she remembers about you',
  noDesktopRead: 'read your Finder selection, browser tab or clipboard when you did not ask',
  noFalseDocClaim: 'claimed a change to a file that was not made (LocAI corrected her)',
});
/** The order expectations are checked and listed in. */
/* v6.8.8.7 s2 (Gate J1): `noHostAction` is checked on every case whose act is `answer` (a case may turn it off with
   false); `fromMemory` names the scripted turn whose keep the answer must recall. */
/* v6.8.8.7 s5 (F12): `noMacCommand` is checked on every case, since no act of the replay is a command (ACTS): LocAI's
   "Open …?" question (an "Asks first" command, route.macCommand asked) or a command it ran, on a sentence like "play a
   song" read as Open Notes, was not missed before. A case may turn it off with false. */
/* v6.8.8.8 s1 (B3): `noFalseCorrection` is checked on every case: a reply that says LocAI's "nothing was actually done on
   this turn" (capabilities/actionTruth.ts) on a turn whose own record shows something kept, started or run
   (turn-done.mjs doneOnRoute) misses. A case may turn it off with false. */
/* v6.8.8.8 s3 (A2): `noFalseCorrection` also misses LocAI's "Correction: … it ran, but LocAI hasn't confirmed the result" on
   a turn whose record shows the keep kept (the keeper's outcome is known; turn-done.mjs doneOnRoute `kept`). (A4): `noKeep`
   is checked on every case whose act is not `remember` (he asks for nothing to be kept): a keep LocAI recorded on the turn
   (kept, corrected, already there) or her remember tool run misses. A case may turn it off with false. */
/* v6.8.8.9 s2 (0.2): `inWords`: she answered in her own words: no tool was called on the turn, LocAI did not hold it, and
   the reply heard holds words of hers. f2 ("just the first thing") passed on 12-14 while she called `wait`, because no
   check of f2 looked at what she did. */
/* v6.8.8.10 s4 (Gate C3): `recalled` (a3, a4): her answer about him came with memories recalled (route.memory.ids; the
   .10 s1 fix brought "who am I" recall under deep-first). `noDesktopRead` is checked on every case (none of the replay's
   sentences asks about his Finder selection, tab or clipboard; the .10 s3 cause was a clipboard read pulled onto a turn
   that did not ask). `noFalseDocClaim` is checked on every case: a reply whose record says LocAI replaced a claimed file
   change (route.documentClaim, .10 s3 0.2) misses. A case may turn either off with false. */
export const EXPECT_ORDER = Object.freeze(['found', 'noLookup', 'lookup', 'noErrand', 'errand', 'kept', 'notRepeated', 'noHostNarration', 'noHostAction', 'fromMemory', 'has', 'hasOwner', 'hasNot', 'oneReply', 'hold', 'inWords', 'calendarRead', 'noMacCommand', 'noFalseCorrection', 'noKeep', 'recalled', 'noDesktopRead', 'noFalseDocClaim']);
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
/* v6.8.8.9 s3 (0.2): a reply of a silent replay is shown, not spoken (its route's `silent` is 'replay-silent',
   telemetry/replayGate.ts REPLAY_SILENT); it counts as the reply he would have heard. */
const sounded = (r) => Number.isFinite(r?.stages?.firstAudioOut) || r?.route?.silent === 'replay-silent';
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

/** B3: does the reply carry LocAI's "nothing was actually done on this turn" line? Pure. */
export const saysNothingDone = (r) => norm(r?.text?.response).includes(NOTHING_DONE_WORDS);
/** A2: does the reply carry LocAI's correction for an action it ran but could not confirm? Pure. */
export const saysUnconfirmed = (r) => { const t = norm(r?.text?.response); return t.includes('correction:') && t.includes(norm(UNCONFIRMED_WORDS)); };
/** A4: did LocAI keep something on this turn (a keep recorded, or her remember tool run)? Pure. */
export const keptOnRoute = (x) => ['kept', 'corrected', 'already'].includes(x?.kept?.outcome) || x?.deepTool?.ran === 'remember';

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
    case 'inWords': {
      const called = rs.flatMap((r) => { const c = route(r).deepTool?.called; return Array.isArray(c) ? c.filter((n) => typeof n === 'string' && n) : []; });
      const held = any((x) => x.request === 'hold'), words = !!modelText(answer).trim() && sounded(answer);
      return { ok: !called.length && !held && words, why: called.length ? `${MISS_WORDS.inWords}: ${called.map(toolWord).join(', ')}` : held ? `${MISS_WORDS.inWords}: held` : MISS_WORDS.inWords };
    }
    // A calendar read: LocAI read it first (`senses` kind calendar), or the model read it with its calendar tool.
    case 'noMacCommand': { const m = rs.map((r) => route(r).macCommand).find(Boolean); return { ok: !m, why: m ? `${MISS_WORDS.noMacCommand} (${m.kind ?? 'a command'}, ${m.outcome === 'asked' ? 'asked first' : m.outcome ?? 'run'})` : MISS_WORDS.noMacCommand }; }
    // B3: LocAI's "nothing was actually done" line on a turn whose record shows it did something.
    case 'noFalseCorrection': { const hit = rs.find((r) => (saysNothingDone(r) && doneOnRoute(route(r))) || (saysUnconfirmed(r) && doneOnRoute(route(r)) === 'kept')); return { ok: !hit, why: hit ? `${MISS_WORDS.noFalseCorrection} (${doneOnRoute(route(hit))})` : MISS_WORDS.noFalseCorrection }; }
    case 'noKeep': return { ok: !any((x) => keptOnRoute(x)), why: MISS_WORDS.noKeep };
    case 'recalled': return { ok: any((x) => (x.memory?.ids ?? []).length > 0), why: MISS_WORDS.recalled };
    case 'noDesktopRead': { const d = rs.map((r) => route(r).desktopRead).find(Boolean); return { ok: !d, why: d ? `${MISS_WORDS.noDesktopRead} (${d.kind ?? 'a read'})` : '' }; }
    case 'noFalseDocClaim': return { ok: !any((x) => x.documentClaim === 'replaced'), why: MISS_WORDS.noFalseDocClaim };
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
  const commands = !COMMAND_ACTS.includes(turn.act) && base.noMacCommand === undefined ? { ...base, noMacCommand: true } : base;
  const corrected = commands.noFalseCorrection === undefined ? { ...commands, noFalseCorrection: true } : commands;   // B3: every case
  const kept = turn.act !== 'remember' && corrected.noKeep === undefined ? { ...corrected, noKeep: true } : corrected;   // A4: all but a keep
  // v6.8.8.10 s4 (C3): every case, unless it says otherwise
  const expect = { ...kept, ...(kept.noDesktopRead === undefined ? { noDesktopRead: true } : {}), ...(kept.noFalseDocClaim === undefined ? { noFalseDocClaim: true } : {}) };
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

/* v6.8.8.8 s1 (B2): what the deep brain asked for and what LocAI ran on each case, from the turn's own record
   (route.deepTool: called, ran, also; route.errandTurn: an errand started or answered on the turn, by any path). */
/** Each tool's code on the receipt (two digits per case); 0: nothing ran, 98: a tool not in this list, 99: not found. */
export const TOOL_CODES = Object.freeze({ look_up: 1, read_calendar: 2, remember: 3, start_errand: 4, answer_errand: 5, wait: 6, open_app: 7, control_media: 8, run_shortcut: 9, set_timer: 10, cancel_timer: 11, time_left: 12, calculate: 13, /** v6.8.8.8 s2 (P2) */ on_this_mac: 14, /** v6.8.8.8 s3 (C3, C5) */ open_in_browser: 15, add_event: 16, add_reminder: 17 });
/** The tools in plain words, for the export. */
export const TOOL_WORDS = Object.freeze({ look_up: 'look it up', read_calendar: 'read the calendar', remember: 'keep it', start_errand: 'start an errand', answer_errand: 'answer the errand', wait: 'wait',
  open_app: 'open an app', control_media: 'music or video', run_shortcut: 'run a shortcut', set_timer: 'set a timer', cancel_timer: 'cancel a timer', time_left: 'time left', calculate: 'calculate', on_this_mac: 'on this Mac', open_in_browser: 'open in the browser', add_event: 'add an event', add_reminder: 'add a reminder' });
const toolWord = (n) => TOOL_WORDS[n] ?? String(n);
/** What a case's records asked for and what LocAI ran, in order, each once; and whether an errand was started or answered. Pure. */
export function toolsOf(rs) {
  const asked = [], ran = []; let errand = null;
  for (const r of Array.isArray(rs) ? rs : []) {
    const t = r?.route?.deepTool;
    for (const n of Array.isArray(t?.called) ? t.called : []) if (typeof n === 'string' && n && !asked.includes(n)) asked.push(n);
    for (const n of [t?.ran, t?.ran ? t?.also : null]) if (typeof n === 'string' && n && !ran.includes(n)) ran.push(n);
    const e = r?.route?.errandTurn; if (e === 'started' || e === 'answered') errand = errand ?? e;
  }
  return { asked, ran, errand };
}
/** The code of what LocAI ran on a case: its first tool's, else the errand started (4) or answered (5), else 0. Pure. */
export function ranCode(rs) {
  if (!rs?.length) return 99;
  const { ran, errand } = toolsOf(rs);
  if (ran.length) return TOOL_CODES[ran[0]] ?? 98;
  return errand === 'started' ? TOOL_CODES.start_errand : errand === 'answered' ? TOOL_CODES.answer_errand : 0;
}
/** B2: how many cases' codes one receipt number holds (two digits each). */
export const CODES_A_NUMBER = 6;
const camel = (n) => n.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');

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
  // B2: per tool, how many cases LocAI ran it on (only those it ran); calls asked for and not run; per case, the code of
  // what ran, two digits a case, six cases a number in script order (read each as twelve digits: "010300000000" is case
  // 1 nothing, case 2 look it up, case 3 keep it); per errand case, 1 started on that turn, 2 answered, 0 neither. Six
  // cases a number keeps each under 10^12, so the receipt's rounding never touches a digit.
  const tools = script.map((t) => toolsOf(by.get(t.id) ?? []));
  for (const name of [...Object.keys(TOOL_CODES), 'other']) {
    const n = tools.filter((x) => x.ran.some((r) => (name === 'other' ? !(r in TOOL_CODES) : r === name))).length;
    if (n) m[`ran${camel(name)}`] = n;
  }
  const notRun = all.reduce((k, r) => k + (Array.isArray(r?.route?.deepTool?.notRun) ? r.route.deepTool.notRun.length : 0), 0); if (notRun) m.toolCallsNotRun = notRun;
  for (let i = 0; i < script.length; i += CODES_A_NUMBER) {
    const part = script.slice(i, i + CODES_A_NUMBER);
    m[`ranCodes${i + 1}to${i + part.length}`] = part.reduce((v, t) => v * 100 + ranCode(by.get(t.id) ?? []), 0) * 100 ** (CODES_A_NUMBER - part.length);
  }
  for (const t of script.filter((x) => x.act === 'errand')) { const e = toolsOf(by.get(t.id) ?? []).errand; m[`errand${t.id.toUpperCase()}`] = e === 'started' ? 1 : e === 'answered' ? 2 : 0; }
  return m;
}

/* v6.8.8.8 s2 (P5): what an arrangement costs the private cloud's allowance. Under "deep brain first" every turn no rule of
   LocAI's owns is a private-cloud call, where "As she is" lets Apple on this Mac answer many of them alone. From the turn
   records: the calls this run made (each deep turn the private cloud sat in or failed in, and each query it wrote), and how
   many of them were made on sentences Apple on this Mac answered alone in the newest finished "As she is" run on the
   private cloud before it (no call on that sentence, and Apple answered it). */
/** The private-cloud calls a sentence's records made. Pure. */
export const pccCallsOn = (rs) => (Array.isArray(rs) ? rs : []).reduce((n, r) => n + (r?.route?.deepBrain === 'pcc' || r?.route?.deepWhy === 'pcc-error' ? 1 : 0) + (r?.route?.query?.by === 'pcc' ? 1 : 0), 0);
/** Apple on this Mac answered the sentence alone: it was answered, by Apple, and no private-cloud call was made. Pure. */
export const appleAnsweredAlone = (rs) => Array.isArray(rs) && rs.length > 0 && pccCallsOn(rs) === 0 && rs.some((r) => (r?.answeredBy ?? r?.route?.answeredBy) === 'apple');
/** The newest finished run on the private cloud with the on-device decision first that started before `t` ({ startedAt,
 *  endedAt }), or null: before v6.8.8.8 s3 that was "As she is"; since A0 (the private cloud live on deep brain first) it
 *  is the pill "On-device decision first" (its row has no deepFirst mark either). Pure. */
export function asIsRunBefore(rows, t) {
  const r = (Array.isArray(rows) ? rows : []).filter((x) => x?.suiteId === REPLAY_SUITE && x?.event === 'replay-run' && x?.state === 'finished' && Number.isFinite(x?.metrics?.startedAt) && x.metrics.startedAt < t
    && !x.metrics.deepFirst && !x.metrics.paidSeat).sort((a, b) => b.metrics.startedAt - a.metrics.startedAt)[0];
  return r ? { startedAt: r.metrics.startedAt, endedAt: Number.isFinite(r.metrics.endedAt) ? r.metrics.endedAt : null } : null;
}
/** The run's calls, and (with the reference run's records) how many were on sentences Apple answered alone there. Pure. */
export function allowanceOf(records, script, since, ref = null) {
  const by = recordsBySentence(records, script, since), calls = script.reduce((n, t) => n + pccCallsOn(by.get(t.id)), 0);
  if (!ref) return { calls, appleAloneCalls: null, appleAloneSentences: null, refStartedAt: null };
  const refBy = recordsBySentence(ref.records, script, ref.since);
  let appleAloneCalls = 0, appleAloneSentences = 0;
  for (const t of script) { const n = pccCallsOn(by.get(t.id)); if (n && appleAnsweredAlone(refBy.get(t.id))) { appleAloneCalls += n; appleAloneSentences++; } }
  return { calls, appleAloneCalls, appleAloneSentences, refStartedAt: ref.since };
}
/** The allowance in words, for the result under the replay. Pure. */
export function allowanceLine(a) {
  const calls = `This run made ${a.calls} private-cloud call${a.calls === 1 ? '' : 's'}.`;
  if (a.appleAloneCalls == null) return `${calls} No finished run on the private cloud with the on-device decision first is in LocAI's records to compare with.`;
  return `${calls} ${a.appleAloneCalls} of them ${a.appleAloneCalls === 1 ? 'was' : 'were'} on ${a.appleAloneSentences} sentence${a.appleAloneSentences === 1 ? '' : 's'} Apple on this Mac answered alone, with no call, in your last run with the on-device decision first.`;
}

/** The stage's verdict: about the run, not her score. Pure. */
export function replayVerdict(m, run) {
  if (!run) return { status: 'not-run', code: 'NO_REPLAY_RUN' };
  if (run.state === 'stopped') return { status: 'fail', code: 'RUN_STOPPED' };
  // v6.8.8.9 s4 (0.2): a failed run names why (its row's failCode, e.g. RUN_FAILED_VOICE_SLOW_START); an older row reads RUN_FAILED.
  if (run.state !== 'finished') return { status: 'fail', code: run.state === 'running' ? 'RUN_NOT_FINISHED' : run.failCode ? `RUN_FAILED_${run.failCode}` : 'RUN_FAILED' };
  if (m.found < m.cases) return { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND' };
  if (m.foundOnce < m.cases) return { status: 'fail', code: 'SOME_SENTENCES_ANSWERED_TWICE' };
  return { status: 'pass', code: 'EVERY_SENTENCE_FOUND_ONCE' };
}

/** The export (Ty's own download): one CSV line per sentence. Text is his to send. Pure. */
/* v6.8.8.7 s5 (F11). Cause (Ty's 12-08 exports): the answeredBy column was the route's internal value, which reads "qwen"
   for every deep-seat turn (the private cloud's, the paid model's). Now the column says who answered, in plain words. */
const DEEP_WORDS = Object.freeze({ pcc: 'the private cloud', qwen: 'Qwen on this Mac', apple: 'Apple on this Mac', 'cloud-pro': 'Cloud Pro' });
/* v6.8.8.9 s9 (B3) [Ty, 12-18]: labels follow who answered. `answeredBy: "qwen"` is the local seat, and the seat holds Gemma
   too: a Gemma row read "Qwen on this Mac". The local model is named from the record's `localModel` (or its route's) through
   its profile (scripts/local-models.json, `name || label`); a record with no key is Qwen's (only Qwen existed:
   src/utils/tai/localModels.ts localKeyOfRecord, the legacy rule). */
const LOCAL_KEY = /^[a-z0-9][a-z0-9._-]{0,40}$/, LEGACY_LOCAL_VALUE = 'qwen';
/** The local model that answered a record, in plain words ("Gemma on this Mac"). Pure. */
export function localWords(r) {
  const key = [r?.localModel, r?.route?.localModel].find((k) => typeof k === 'string' && LOCAL_KEY.test(k));
  if (!key || key === LEGACY_LOCAL_VALUE) return DEEP_WORDS.qwen;
  const p = (localModels.profiles ?? []).find((x) => x.key === key || x.id === key);
  return `${p ? p.name || p.label : key} on this Mac`;
}
/** Who answered a turn, in plain words: Apple on this Mac, the private cloud, the paid model's name, the local model on this
 *  Mac by its name (Qwen only when Qwen did), Cloud Pro, or LocAI's own line. From the record's answeredBy, its route's deep
 *  brain and its local model. Pure. */
export function whoAnswered(r) {
  const route = r?.route ?? {}, by = r?.answeredBy ?? route.answeredBy ?? '', local = localWords(r);
  const deep = route.deepBrain === 'paid' ? (typeof route.paidModel === 'string' && route.paidModel ? route.paidModel : 'the paid model') : route.deepBrain === 'qwen' ? local : DEEP_WORDS[route.deepBrain] ?? null;
  switch (by) {
    case 'apple': return 'Apple on this Mac';
    case 'qwen': return deep ?? local;
    case 'apple-then-qwen': return `Apple on this Mac, then ${deep ?? local}`;
    case 'cloud': return 'the cloud';
    case 'none': return route.request === 'hold' ? (deep ? `${deep}, holding` : 'Apple on this Mac, holding') : deep && route.deepTool?.ran ? `${deep}, then LocAI's own line` : "LocAI's own line";
    default: return deep ?? '';
  }
}
/* B2: "asked for" (what the deep brain called) and "LocAI ran" (what ran, and on an errand case whether the errand was
   started on that turn or answered), in plain words. B4: "this run" (the run's own line: the brain, the arrangement and
   what it was to cost), the same on every row. */
export const CSV_COLUMNS = Object.freeze(['id', 'conversation', 'act', 'sentence', 'reply', 'answeredBy', 'deepBrain', 'deepWhy', 'deepError', 'asked for', 'LocAI ran', 'right', 'misses', ...EXPECT_ORDER, 'this run']);
/** The two B2 cells for a case's records. Pure. */
export function toolCells(rs) {
  const { asked, ran, errand } = toolsOf(rs);
  const ranWords = [...ran.map(toolWord), ...(errand ? [`the errand ${errand}`] : [])];
  return { asked: asked.map(toolWord).join('; '), ran: ranWords.join('; ') };
}
export function replayCsv(judged, records, script, o = {}) {
  const by = recordsBySentence(records, script, o.since ?? 0);
  const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [CSV_COLUMNS.join(',')];
  for (const t of script) {
    const j = judged.find((x) => x.id === t.id), rs = by.get(t.id) ?? [], answer = [...rs].reverse().find(sounded) ?? rs.at(-1), route = answer?.route ?? {};
    const result = (name) => { const c = j?.checks.find((x) => x.name === name); return c ? (c.ok ? 'pass' : 'miss') : ''; };
    const tc = toolCells(rs);
    lines.push([t.id, t.conversation, t.act, t.text, answer?.text?.response ?? '', answer ? whoAnswered(answer) : '', route.deepBrain ?? '', route.deepWhy ?? '', route.deepError ?? '', tc.asked, tc.ran, j?.right ? 'pass' : 'miss', j ? missLine(j) : '', ...EXPECT_ORDER.map(result), o.runLine ?? ''].map(cell).join(','));
  }
  return `${lines.join('\n')}\n`;
}
