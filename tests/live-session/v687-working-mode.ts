import '../support/setup';
import assert from 'node:assert/strict';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { loadTaiProfile, saveTaiProfile, loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { loadWorkingMode, saveWorkingMode, workingProfileFor, workingGuidance } from '../../src/utils/tai/workingMode';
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
    assert.equal(workingProfileFor('plan a trip','auto'),'planning'); assert.equal(workingProfileFor('inspect this window','auto'),'inspection');
    assert.match(workingGuidance('research'),/General web research and unrestricted navigation are unavailable/);
    assert.throws(()=>saveWorkingMode('unrestricted' as never));
  } finally { await brain.close!(); saveTaiProfile(beforeStyle); saveWorkingMode(beforeMode); }
});
finishEvidenceSuite('Local working guidance, independent style, no new action authority');
