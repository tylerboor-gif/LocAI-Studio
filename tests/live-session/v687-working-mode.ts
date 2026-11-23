import '../support/setup';
import assert from 'node:assert/strict';
import { createAppleBrain, NO_TOOLS_LINE } from '../../src/utils/tai/brains/appleBrain';
import { APPLE_EXIT_LINE } from '../../src/utils/tai/router/conversation';
import { resetDispatcherForTests, setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { loadTaiProfile, saveTaiProfile, loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { loadWorkingMode, saveWorkingMode, workingProfileFrom, workingGuidance } from '../../src/utils/tai/workingMode';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
await provesAsync({ id: 'v687.continuity.working_mode_preserves_style_and_session', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'workingMode → AppleBrain.respond → same native session; independent behaviorPrefs' }, async () => {
  const beforeStyle = loadTaiProfile(), beforeMode = loadWorkingMode();
  const calls: Array<{op:string;args:any}> = [];
  const brain = createAppleBrain({ invoke: async (_app, _module, op, args) => {
    calls.push({op,args});
    const result = op === 'availability' ? {state:'available'} : op === 'respond' ? {text:'A scoped reply.',ttftMs:1,totalMs:2,chars:15,estTokens:4,prewarmed:false,turn:1,compacted:false,overflowEvents:0} : {};
    return {result,receipt:{resultClass:'ok',osBuild:'fixture',ms:2}} as any;
  }});
  try {
    saveTaiProfile('family'); const style = loadTaiBehavior().hash;
    saveWorkingMode('planning'); await brain.respond("Let's plan the next build",{turnIndex:1,toolScope:'none'});
    saveWorkingMode('verification'); await brain.respond('Where were we? Check the decisions.',{turnIndex:2,toolScope:'none'});
    assert.equal(calls.filter(c=>c.op==='open').length,1,'working guidance changes do not reset the transcript');
    assert.deepEqual(calls.filter(c=>c.op==='respond').map(c=>c.args.workingMode),['planning','verification']);
    assert.equal(loadTaiProfile(),'family'); assert.equal(loadTaiBehavior().hash,style);
    const sent = calls.filter(c=>c.op==='respond'); assert.match(sent[0].args.prompt,/Propose changes for review/); assert.match(sent[1].args.prompt,/never repeat an uncertain submission/i);
    assert.equal(calls.some(c=>c.op==='grant'||c.op==='acquire'||c.op==='press'),false,'a working mode supplies no action authority');
    // v6.8.8 P1a (item 4): Auto reads the turn's state, never its words (the keyword list is gone).
    assert.equal(workingProfileFrom({ intent: 'planning' },'auto'),'planning'); assert.equal(workingProfileFrom({ look: true },'auto'),'inspection');
    assert.equal(workingProfileFrom({},'auto'),'conversation','no state known: conversation');
    // v6.8.8 P1a (item 3): LocAI Senses is sent TypeScript's own line with each turn.
    assert.deepEqual(sent.map(c=>c.args.workingLine),[workingGuidance('planning'),workingGuidance('verification')]);
    // v6.8.7.4 D2 (audit C2): research mode no longer says web research is unavailable (the capability list may say it is on).
    assert.equal(workingGuidance('research'),'Working state: research. Review only supplied or explicitly authorized sources.');
    assert.throws(()=>saveWorkingMode('unrestricted' as never));
  } finally { await brain.close!(); saveTaiProfile(beforeStyle); saveWorkingMode(beforeMode); }
});
/* v6.8.7.4 Gate 1: a light turn (LocAI's own rule: a short answer, no tools) runs on a second native session that declares
   no tool schemas, with a shorter prompt; every (re)open is prewarmed off the turn; each session is caught up on the turns
   it did not see. */
await provesAsync({ id: 'v6874.g1.light_turn_tool_less_session_caught_up_and_warm', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'appleBrain.respond (context light) → light slot open/prewarm, light prompt; settle after the reply; appleCatchUpDetail per session' }, async () => {
  const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
  let armed = true;
  const inputs = () => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming'], permission: { calendar: 'granted' } }), mod('appleModel', { operations: ['respond', 'toolResult'] })] }, voice: { state: 'ready', modules: [] } } },
    consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed }] }, shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false },
    reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': false, 'TAI ChatGPT': false }, navigator: true }) as never;
  resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  const beforeMode = loadWorkingMode(); saveWorkingMode('auto');
  const calls: Array<{ op: string; args: any }> = [];
  const brain = createAppleBrain({ sessionPrefix: 'lt', tools: true, invoke: (async (_app: string, _module: string, op: string, args: any) => {
    calls.push({ op, args });
    const result = op === 'availability' ? { state: 'available', osBuild: 'x' } : op === 'respond' ? { text: 'ok', ttftMs: 1, totalMs: 2, chars: 2, estTokens: 1, prewarmed: true, turn: 1, compacted: false, overflowEvents: 0 } : {};
    return { result, receipt: { resultClass: 'ok', osBuild: 'x', ms: 1 } };
  }) as never });
  const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 0, updatedAt: 0, revisions: 0 }) as unknown as TaiTurnV1;
  const reply = (id: string, text: string) => ({ id, role: 'assistant', responseId: id, source: 'apple-intelligence', generatedText: text, delivery: 'heard' }) as unknown as TaiTurnV1;
  const history: TaiTurnV1[] = [];
  const turn = async (id: string, text: string, extra: Record<string, unknown> = {}) => {
    const n = calls.length;
    await brain.respond(text, { turnIndex: history.length / 2 + 1, currentTurnId: id, history: [...history], ...extra } as TaiResponderContext);
    history.push(user(id, text), reply(`${id}-r`, `reply to ${text}`));
    return calls.slice(n).find(c => c.op === 'respond')!.args as { sessionId: string; prompt: string };
  };
  const settled = async () => { for (let i = 0; i < 50; i++) await new Promise(r => setTimeout(r, 2)); };
  try {
    await brain.prepare!(new AbortController().signal);
    const opens = calls.filter(c => c.op === 'open');
    assert.equal(opens.length, 2, 'prepare opens the tool session and the light session');
    const [tool, light] = [opens.find(o => !/-light-/.test(o.args.sessionId))!, opens.find(o => /-light-/.test(o.args.sessionId))!];
    assert.ok(tool.args.tools?.length > 0, 'the tool session declares the offered read tools');
    assert.equal(light.args.tools, undefined, 'the light session declares no tool schemas');
    assert.match(tool.args.instructions, /look things up/); assert.doesNotMatch(light.args.instructions, /look things up/, 'the light session is not told it may ask for reads');
    assert.deepEqual(calls.filter(c => c.op === 'prewarm').map(c => c.args.sessionId).sort(), [tool.args.sessionId, light.args.sessionId].sort(), 'both prewarmed once');

    // Non-light: the tool session, the full prompt (date line, scope line, working guidance) as before.
    const full = await turn('u1', 'How does sidechain compression work?');
    assert.equal(full.sessionId, tool.args.sessionId);
    assert.match(full.prompt, /Right now it is .* by Ty's Mac clock\. Use this for/); assert.match(full.prompt, /Working state: conversation\./);
    assert.ok(full.prompt.includes(NO_TOOLS_LINE), 'an unrelated question keeps its no-tools line');

    // Light: the light session; no date, scope or conversation guidance; the hand-up line when asked; caught up on u1.
    const lt = await turn('u2', 'thanks, that helps', { light: true, appleExit: true });
    assert.equal(lt.sessionId, light.args.sessionId, 'a light turn runs on the tool-less session');
    assert.doesNotMatch(lt.prompt, /Right now it is|Working state:|No tools are needed/); assert.ok(!lt.prompt.includes(NO_TOOLS_LINE));
    assert.ok(lt.prompt.includes(APPLE_EXIT_LINE), 'the hand-up line stays');
    // v6.8.8 close (F14): the catch-up says Ty's lines as "Ty said:" and hers as "You replied:" (was "Ty:" and "TIA:", a script
    // Apple went on with under her name: run c's reply began "TIA:").
    assert.match(lt.prompt, /Ty said: How does sidechain compression work\?\nYou replied: reply to How does sidechain/, 'the light session is caught up on the turn the tool session answered');
    // v6.8.8 Gate T: like for like. The light turn's own prompt is shorter than the full turn's; the catch-up block it carries for
    // the turn it did not answer is context, not its prompt. (Compared whole, the two were 2 characters apart, and the full
    // prompt's two "the owner" → "Ty" lines made them equal.) v6.8.8 close (F14): the catch-up's labels are "Ty said" and "You replied".
    assert.ok(lt.prompt.replace(/^Earlier in this conversation[^\n]*\n(?:(?:Ty said|You replied): [^\n]*\n)+\n/, '').length < full.prompt.length - 100, 'the light prompt is shorter by far more than a label');
    const dated = await turn('u3', 'what day is it tomorrow?', { light: true });
    assert.match(dated.prompt, /^It is \w+day, .*, by Ty's Mac clock\.\n\n/m, 'a date question keeps a short date line'); assert.doesNotMatch(dated.prompt, /Use this for/);
    assert.doesNotMatch(dated.prompt, /sidechain|thanks, that helps/, 'nothing the light session already has is sent again');

    // Back on the tool session: caught up on both light turns, not on its own u1.
    const back = await turn('u4', 'How does a gate differ from an expander?');
    assert.equal(back.sessionId, tool.args.sessionId);
    assert.match(back.prompt, /Ty said: thanks, that helps[\s\S]*Ty said: what day is it tomorrow\?/); assert.doesNotMatch(back.prompt, /Ty said: How does sidechain/);
    const again = await turn('u5', 'cool', { light: true });
    assert.match(again.prompt, /Ty said: How does a gate differ/); assert.doesNotMatch(again.prompt, /You replied: reply to thanks|You replied: reply to what day|sidechain/, 'its own earlier replies are not offered back to it');

    // After a reply, idle: both sessions prewarmed again.
    await settled();
    const warmedAfter = calls.slice(calls.findLastIndex(c => c.op === 'respond')).filter(c => c.op === 'prewarm').map(c => c.args.sessionId).sort();
    assert.deepEqual(warmedAfter, [tool.args.sessionId, light.args.sessionId].sort(), 'prewarmed again after the reply');
    assert.equal(calls.filter(c => c.op === 'open').length, 2, 'an unchanged snapshot reopens nothing');

    // A real change (calendar reading disarmed): the reopen happens after the reply, not on the next turn, and is prewarmed.
    armed = false;
    await turn('u6', 'and a limiter?');
    await settled();
    const reopened = calls.filter(c => c.op === 'open').slice(2);
    assert.ok(reopened.length >= 1, 'the changed session reopens in the background');
    for (const o of reopened) assert.ok(calls.some(c => c.op === 'prewarm' && c.args.sessionId === o.args.sessionId), `${o.args.sessionId} prewarmed after its reopen`);
    const n = calls.filter(c => c.op === 'open').length;
    const next = await turn('u7', 'thanks', { light: true });
    assert.equal(calls.filter(c => c.op === 'open').length, n, 'the next turn finds its session already open');
    assert.ok(reopened.some(o => o.args.sessionId === next.sessionId) || next.sessionId === light.args.sessionId);
    assert.match(next.prompt, /Ty said: and a limiter\?/);
  } finally { await brain.close!(); setDispatchInputsForTests(null); resetDispatcherForTests(); saveWorkingMode(beforeMode); }
  assert.equal(calls.filter(c => c.op === 'close').length >= 2, true, 'close ends both sessions');
});
finishEvidenceSuite('Local working guidance, independent style, no new action authority');
