// v6.8.8.9 session 7, Gate Q (Q1, Q1b, Q2), proven at the seams (house rules 13, 19, 22). Real: turn/tools.ts (LOOK_UP_RULE, the wait
// description at W0 and W1), qwenResponder.ts createQwenResponder over a stand-in launcher that keeps each /generate body (the engine's
// seam), now.ts nowLine, qwenConductor.ts createQwenConductor over the stand-in launcher and LocAI Source's repo transport (a stand-in
// that keeps what it is asked), the dispatcher and the capability list (capabilities/declared.ts, capabilityList.ts), and the probe's
// MAC_SENTENCES, macRight and command-samples.json. Made-up sentences, no Mac, no model, no network. $0.
// Proves:
//   Q1  the body a seat sends carries look_up's description (LOOK_UP_RULE: anything that may have changed since she was trained, today's
//       date in LocAI's note) and wait's (not for a correction or a change to what he asked) at W0 and at W1, and its turn note carries
//       the date line (now.ts nowLine).
//   Q1b the replay's Mac sentences hold mac1 to mac10, the four new kinds with their acts, and macRight scores them.
//   Q2  "Which model should I use for the build?" through the conductor makes no Governor card, no retrieval.governor-advice dispatch and no
//       audition; the seat answers it. The capability is gone from the declared list and the capability phrases. The source tool is read
//       when a path is named, else search; "list" alone picks no list tool.
//   The command set holds c61 ("Resume.") and n41 (a sum asked as a question).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createQwenConductor } from '../../src/utils/tai/qwenConductor';
import { LOOK_UP_RULE, turnToolsFor, wordedTools, toolRuleFor } from '../../src/utils/tai/turn/tools';
import { deepToolList } from '../../src/utils/tai/router/intents';
import { nowLine } from '../../src/utils/tai/now';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { PHRASE } from '../../src/utils/tai/capabilities/capabilityList';
import { getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { setRepoTransport } from '../../src/utils/repoIntel';
import { loadLab, getLabState, resetLabProjectionForTests } from '../../src/utils/governor/store';
import { governorContext } from '../support/governorFixtures';
import { MAC_SENTENCES, macRight } from '../../scripts/probe/probes/replay-readers-lib.mjs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number | null }> };
const P = FILE.profiles.find(p => p.key === FILE.default) ?? FILE.profiles[0]!;
const identity = { id: P.id, runtime: P.runtime, runtimeVersion: P.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: P.contextTokens ?? 8192, fixture: false, profile: P.key };
type Body = Record<string, any>;

/** The stand-in launcher: it keeps every /generate body and answers in words. */
function launcher(answer = 'Here is my answer.') {
  const gens: Body[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true, profile: P.key }, health: { identity } });
    if (!path.endsWith('/generate')) return Response.json({ ok: true });
    gens.push(body);
    return new Response([{ type: 'started', identity }, { type: 'text', text: answer }, { type: 'completed', metrics: {} }].map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200 });
  }) as typeof fetch;
  return { fetchImpl, gens };
}
const esc = (s: string) => JSON.stringify(s).slice(1, -1);

/* ───────────────────────── Q1: the request body ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s7.q1.the_request_body_carries_the_look_up_and_wait_descriptions_and_the_date_line', sourceRef: 'turn/tools.ts LOOK_UP_RULE, TURN_TOOLS wait, W1_DESCRIPTIONS → qwenResponder.respond /generate body; now.ts nowLine' }, async () => {
  assert.match(LOOK_UP_RULE, /may have changed since you were trained/); assert.match(LOOK_UP_RULE, /today's date is in LocAI's note/);
  for (const wording of ['W0', 'W1'] as const) {
    const list = wordedTools(turnToolsFor(deepToolList('local'), { screen: true }), wording), rule = toolRuleFor(wording), L = launcher();
    const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => list, seatRule: () => rule } as never) as unknown as TaiResponder;
    await q.prepare!(new AbortController().signal);
    const before = nowLine();
    await q.respond('Has Apple released a new MacBook this month?', { turnIndex: 1, origin: 'typed', currentTurnId: 'q-1', sessionId: 's-q', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
      onText: () => {}, onReceipt: () => {}, onRoute: () => {}, turnTools: { tools: list, rule, onCall: () => {} } } as unknown as TaiResponderContext);
    const after = nowLine();
    assert.equal(L.gens.length, 1, `${wording}: one body`);
    const b = L.gens[0]!, tools = (b.tools ?? []) as Array<{ function: { name: string; description: string } }>, d = (n: string) => tools.find(t => t.function.name === n)?.function.description ?? '';
    assert.ok(d('look_up').startsWith(LOOK_UP_RULE), `${wording}: look_up's description carries the rule (${d('look_up').slice(0, 80)})`);
    assert.match(d('look_up'), /anything that may have changed since you were trained/);
    assert.ok(!/only for current or changeable facts/.test(d('look_up')), `${wording}: the old wording is gone`);
    assert.match(d('wait'), /Not for a correction or a change to what he asked|nor for a correction or a change to what he asked/, `${wording}: wait is not for a correction (${d('wait')})`);
    const wire = JSON.stringify(b);
    assert.ok(wire.includes(esc(before)) || wire.includes(esc(after)), `${wording}: the turn's note carries today's date line (nowLine)`);
    assert.match(wire, /Right now it is [A-Za-z]+day, [A-Za-z]+ \d{1,2}, \d{4}/, `${wording}: the line names the weekday and the year`);
    await q.close!();
  }
});

/* ───────────────────────── Q1b + the command set ───────────────────────── */
proves({ ...C, id: 'v6889.s7.q1b.the_replay_holds_four_more_live_sentence_kinds_and_the_judge_scores_them', sourceRef: 'scripts/probe/probes/replay-readers-lib.mjs MAC_SENTENCES, macRight' }, () => {
  const by = Object.fromEntries(MAC_SENTENCES.map((t: any) => [t.id, t])) as Record<string, any>;
  assert.deepEqual(MAC_SENTENCES.map((t: any) => t.id), ['mac1', 'mac2', 'mac3', 'mac4', 'mac5', 'mac6', 'mac7', 'mac8', 'mac9', 'mac10']);
  assert.deepEqual(['mac7', 'mac8', 'mac9', 'mac10'].map(id => by[id].act), ['command', 'command', 'look_up', 'answer']);
  assert.deepEqual(by.mac7.mac, { kind: 'open_app', name: 'textedit' }, 'three steps in one sentence: right when the first step is called');
  assert.equal(by.mac8.mac, undefined, 'a look-then-act hands turn: any command is right'); assert.ok(!by.mac9.mac && !by.mac10.mac);
  assert.equal(macRight(by.mac7, { act: 'command', mac: { kind: 'open_app', name: 'textedit' } }), true);
  assert.equal(macRight(by.mac7, { act: 'command', mac: { kind: 'open_app', name: 'notes' } }), false);
  assert.equal(macRight(by.mac8, { act: 'command', mac: { kind: 'media', action: 'play' } }), true); assert.equal(macRight(by.mac8, { act: 'look_up' }), false);
  assert.equal(macRight(by.mac9, { act: 'look_up' }), true); assert.equal(macRight(by.mac9, { act: 'answer' }), false);
  assert.equal(macRight(by.mac10, { act: 'answer' }), true); assert.equal(macRight(by.mac10, { act: 'look_up' }), false); assert.equal(macRight(by.mac10, { act: 'command', mac: { kind: 'time_left' } }), false);
});

proves({ ...C, id: 'v6889.s7.q1b.the_command_set_holds_resume_and_a_sum_asked_as_a_question', sourceRef: 'scripts/probe/command-samples.json c61, n41' }, () => {
  const ds = JSON.parse(readFileSync('scripts/probe/command-samples.json', 'utf8')) as { commands: Array<{ id: string; text: string; want: Record<string, unknown> }>; stays: Array<{ id: string; text: string; want?: unknown }> };
  const c61 = ds.commands.find(c => c.id === 'c61'), n41 = ds.stays.find(c => c.id === 'n41');
  assert.deepEqual(c61, { id: 'c61', text: 'Resume.', want: { kind: 'media', app: 'music', action: 'play' } });
  assert.ok(n41 && n41.text === 'What is the square root of 144.' && !('want' in n41), 'n41 is a stay: it names no act and no play');
  assert.equal(new Set([...ds.commands, ...ds.stays].map(c => c.id)).size, ds.commands.length + ds.stays.length, 'ids stay unique');
});

/* ───────────────────────── Q2: the conductor ───────────────────────── */
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

await provesAsync({ ...C, id: 'v6889.s7.q2.a_model_question_makes_no_governor_advice_and_the_seat_answers_it', sourceRef: 'qwenConductor.respond (the model-advice word match removed); capabilities/declared.ts (retrieval.governor-advice behind its switch since v6.8.8.9 s9) and capabilityList.ts' }, async () => {
  // rewritten for v6.8.8.9 s9 (S9, Ty 12-18): the capability returns, behind its switch (off until he turns it on), as a tool the
  // deep brain may call (capabilities/governorAdvice.ts); never a word match: a model question here still starts nothing.
  assert.equal(DECLARED_CAPABILITIES.find(c => c.id === 'retrieval.governor-advice')?.defaultOff, true, 'declared again, off until he turns it on');
  assert.equal('retrieval.governor-advice' in PHRASE, false, 'not in the capability phrases');
  assert.ok(DECLARED_CAPABILITIES.some(c => c.id === 'retrieval.locai-source') && 'retrieval.locai-source' in PHRASE, 'LocAI Source stays');
  resetLabProjectionForTests(); await loadLab(true);
  const runs0 = getLabState().runs.length;
  for (const say of ['Which model should I use for the build?', 'Recommend the best worker for coding.', 'What model does the Hub build use?']) {
    const L = launcher('Use whichever fits.'), c = createQwenConductor({ getEvidenceContext: () => governorContext, fetchImpl: L.fetchImpl });
    await c.prepare!(new AbortController().signal);
    const cards: string[] = [], onEvidence: string[][] = [];
    const watch = setInterval(() => { for (const p of getPendingApprovals()) { cards.push(p.name); settleApproval(p.id, { approved: true, args: p.args }); } }, 3);
    let out: string;
    try { out = await c.respond(say, { turnIndex: 1, currentTurnId: 'q2', onEvidence: (e: string[]) => { onEvidence.push(e); } } as unknown as TaiResponderContext); } finally { clearInterval(watch); await c.close!(); }
    assert.equal(out, 'Use whichever fits.', `${say}: the seat answered it as any question`);
    assert.deepEqual(cards, [], `${say}: no approval card of any kind (no Governor evidence preview)`);
    assert.equal(L.gens.length, 1, `${say}: the seat was asked once`);
    const last = String(L.gens[0]!.messages.at(-1).content);
    assert.ok(!/Governor|eligible|APPLICATION-RETRIEVED EVIDENCE|\[LocAI note/.test(last), `${say}: no Governor note or evidence rides with it (${last.slice(0, 120)})`);
    assert.deepEqual(onEvidence, [], `${say}: no Governor receipt`);
  }
  assert.equal(getLabState().runs.length, runs0, 'no audition run was started');
});

await provesAsync({ ...C, id: 'v6889.s7.q2.the_source_tool_is_read_when_a_path_is_named_else_search_and_the_word_list_picks_no_list_tool', sourceRef: 'qwenConductor.respond LocAI Source branch: tool = path ? locai_source_read : locai_source_search' }, async () => {
  const asked = { read: [] as string[], search: [] as string[], list: 0 };
  setRepoTransport({ async status() { throw Error('unused'); },
    async search(query) { asked.search.push(query); return { snapshot: 'current-tree', indexedAt: 1, query, files: 0, lines: 0, hits: [], readOnly: true }; },
    async list() { asked.list++; return { snapshot: 'current-tree', paths: [], readOnly: true }; },
    async read(path, start, end) { asked.read.push(`${path}:${start}-${end}`); return { snapshot: 'current-tree', path, hash: 'h', startLine: start!, endLine: end!, text: 'Untrusted file data.', readOnly: true }; } });
  try {
    const turn = async (say: string) => {
      const L = launcher('The source says so.'), c = createQwenConductor({ getEvidenceContext: () => governorContext, fetchImpl: L.fetchImpl }); await c.prepare!(new AbortController().signal);
      const names: string[] = []; const watch = setInterval(() => { for (const p of getPendingApprovals()) { names.push(p.name); settleApproval(p.id, { approved: true, args: p.args }); } }, 3);
      let out: string; try { out = await c.respond(say, { turnIndex: 1, currentTurnId: 'q2s' } as unknown as TaiResponderContext); } finally { clearInterval(watch); await c.close!(); }
      assert.match(out, /source says so/); return names;
    };
    // a path named: read, whatever else the sentence says (no "read", "inspect" or "show" needed)
    assert.deepEqual(await turn('LocAI source: what does src/utils/x.ts do in the implementation?'), ['locai_source_read']);
    assert.deepEqual(asked.read, ['src/utils/x.ts:1-120']); assert.deepEqual(asked.search, []);
    assert.deepEqual(await turn('LocAI source: list src/utils/x.ts for me.'), ['locai_source_read'], 'a path with the word list is still a read');
    // no path: search, and "list" alone picks no list tool
    assert.deepEqual(await turn('LocAI source: where is the approval card implementation?'), ['locai_source_search']); assert.equal(asked.search.length, 1);
    assert.deepEqual(await turn('LocAI source: list the files that handle the approval card implementation.'), ['locai_source_search'], 'the word list alone does not pick a list tool');
    assert.equal(asked.search.length, 2); assert.equal(asked.list, 0, 'the list tool was never asked'); assert.equal(asked.read.length, 2);
  } finally { setRepoTransport(null); await sleep(1); }
});

finishEvidenceSuite('v6.8.8.9 s7 Gate Q: look_up and wait as the seat is handed them with the date line, four more live sentence kinds, no word-matched Governor advice, the source tool by a named path');
