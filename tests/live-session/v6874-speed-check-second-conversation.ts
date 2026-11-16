// v6.8.7.4 Gate 3 (D3) — the speed check starts a second conversation by itself, so the onit-a probe can see a
// conversation within four hours carry the first, and the handover note get written, without Ty doing anything extra.
// The real runSpeedScript against a recording host. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { registerSpeedScriptHost, runSpeedScript, speedScriptPart, SPEED_SCRIPT as WHOLE_SCRIPT } from '../../src/utils/tai/telemetry/speedScript';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

// Checkpoint A (P1): the second conversation is the script's own part, run by "Run the continuity check".
const SPEED_SCRIPT = speedScriptPart('continuity');
const C = { claim: undefined as never, evidence: 'production-behavior' as const };

await provesAsync({ ...C, id: 'v6874.d3.speed_check_starts_a_second_conversation', sourceRef: 'speedScript.runSpeedScript → SpeedScriptHost.endConversation (TaiAppHost: controller.stop)' }, async () => {
  const second = SPEED_SCRIPT.filter(t => t.kind === 'second-conversation');
  assert.equal(second.length, 1, 'one scripted sentence starts the second conversation');
  assert.equal(SPEED_SCRIPT.at(-1)!.kind, 'second-conversation', 'it comes last, after every measured turn');
  const log: string[] = [];
  let active = false;
  registerSpeedScriptHost({
    say: async text => { assert.equal(active, false); log.push(text === second[0]!.text ? 'say:second' : 'say'); active = true; return { accepted: true, done: new Promise<void>(r => setTimeout(() => { active = false; r(); }, 1)) }; },
    replyActive: () => active,
    endConversation: async () => { log.push('end'); },
  });
  try {
    const end = await runSpeedScript({ part: 'continuity', settleMs: 0, restartSettleMs: 0, noteWaitMs: 0 });
    assert.deepEqual([end.state, end.done, end.total], ['finished', SPEED_SCRIPT.length, SPEED_SCRIPT.length]);
    assert.deepEqual(log.slice(-3), ['end', 'say:second', 'end'], 'ends the first conversation, types the sentence (a new conversation starts), then ends that one so the note is written');
    assert.equal(log.filter(x => x === 'end').length, 2, 'nothing else is ended');
    // Stop during the pause after ending: nothing more is typed and nothing else is ended.
    log.length = 0;
    const ac = new AbortController();
    registerSpeedScriptHost({ say: async () => { log.push('say'); return { accepted: true }; }, replyActive: () => false, endConversation: async () => { log.push('end'); ac.abort(); } });
    const stopped = await runSpeedScript({ part: 'continuity', settleMs: 0, restartSettleMs: 50, noteWaitMs: 0, signal: ac.signal });
    assert.equal(stopped.state, 'stopped'); assert.equal(log.at(-1), 'end'); assert.equal(log.filter(x => x === 'end').length, 1);
    // A host that cannot end a conversation: the sentence is still typed (in the same conversation); the probe then says so.
    log.length = 0;
    registerSpeedScriptHost({ say: async () => { log.push('say'); return { accepted: true }; }, replyActive: () => false });
    assert.equal((await runSpeedScript({ part: 'continuity', settleMs: 0 })).state, 'finished'); assert.equal(log.length, SPEED_SCRIPT.length);
    assert.ok(!speedScriptPart('speed').some(t => t.kind === 'second-conversation') && WHOLE_SCRIPT.length === speedScriptPart('speed').length + SPEED_SCRIPT.length, 'the speed part never ends a conversation');
  } finally { registerSpeedScriptHost(null); }
});

finishEvidenceSuite('v6.8.7.4 speed check: a second conversation');
