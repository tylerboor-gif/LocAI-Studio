// v6.8.8.11 session 5, Gate B (Ty 12-22). (1) The Local brain switch is gone: a saved 'apple-first' or 'qwen-first' is never read and never deleted, so the
// policy a turn is given is Automatic. (2) brains/paidPins.ts: three pins a provider, the first three until he chooses, a fourth refused with why, a pin for
// an unknown id skipped on reading, and a newly added record first and pinned by itself. Real: localBrain.ts, paidPins.ts, paidChoice.ts, the records and
// the preference store. Made-up model records, removed again. The host's own closure is proven in v68811-s3-deep-first-audit.ts. No network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { loadLocalBrainPreference, localBrainChoice, appleFirstActive, conversationRoutingActive, type LocalBrainPolicy } from '../../src/utils/tai/localBrain';
import { modelsOf, pinnedModels, togglePaidPin, subscribePaidPins, paidPinsRevision, PAID_PINS_KEY, PAID_PINS_MAX } from '../../src/utils/tai/brains/paidPins';
import { taiPrefGet, taiPrefSet } from '../../src/utils/tai/prefsStore';
import { EXACT_MODEL_CONTRACTS, type ExactModelContract } from '../../src/data/exactModelContracts';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const KEY = 'locai:tai:local-brain:v1';

proves({ ...C, id: 'v68811.s5.gb.a_saved_local_brain_choice_is_never_read_and_never_deleted', sourceRef: 'utils/tai/localBrain.ts loadLocalBrainPreference (host.ts builds the policy from it)' }, () => {
  try {
    for (const saved of ['apple-first', 'qwen-first', 'automatic', 'nonsense']) {
      taiPrefSet(KEY, saved);
      assert.equal(loadLocalBrainPreference(), 'automatic', saved);
      for (const windowBasis of ['runtime-reported', 'fallback'] as const) {
        const policy: LocalBrainPolicy = { preference: loadLocalBrainPreference(), windowBasis };
        assert.equal(localBrainChoice(policy, { appleReady: true }), null, 'the typed route decides');
        assert.equal(appleFirstActive(policy), windowBasis === 'runtime-reported'); assert.equal(conversationRoutingActive(policy), windowBasis === 'runtime-reported');
      }
      assert.equal(taiPrefGet(KEY), saved, 'left where it is');
    }
  } finally { taiPrefSet(KEY, null); }
});

const ids = (p: 'gemini' | 'anthropic') => pinnedModels(p).map(m => m.id);
const first = (p: 'gemini' | 'anthropic') => modelsOf(p).slice(0, 3).map(m => m.id);
const clear = () => taiPrefSet(PAID_PINS_KEY, null);

proves({ ...C, id: 'v68811.s5.gb.pins_default_to_the_first_three_hold_at_most_three_and_are_kept_per_provider', sourceRef: 'brains/paidPins.ts pinnedModels, togglePaidPin' }, () => {
  clear(); let told = 0; const off = subscribePaidPins(() => told++);
  try {
    assert.equal(PAID_PINS_MAX, 3);
    for (const p of ['gemini', 'anthropic'] as const) { assert.ok(modelsOf(p).length > 3); assert.ok(modelsOf(p).every(m => m.provider === p), 'never mixed'); assert.deepEqual(ids(p), first(p)); }
    const fourth = modelsOf('gemini')[3]!.id, rev = paidPinsRevision();
    assert.deepEqual(togglePaidPin('gemini', fourth), { ok: false, why: '3 are pinned already. Unpin one first.' });
    assert.deepEqual(ids('gemini'), first('gemini'), 'none of his was swapped'); assert.equal(paidPinsRevision(), rev); assert.equal(told, 0); assert.equal(taiPrefGet(PAID_PINS_KEY), null);
    assert.deepEqual(togglePaidPin('gemini', first('gemini')[0]!), { ok: true }); assert.deepEqual(ids('gemini'), first('gemini').slice(1)); assert.equal(told, 1);
    assert.deepEqual(togglePaidPin('gemini', fourth), { ok: true }); assert.deepEqual(ids('gemini'), [...first('gemini').slice(1), fourth]);
    assert.deepEqual(ids('anthropic'), first('anthropic'), 'Claude\'s are its own');
    assert.equal(togglePaidPin('anthropic', fourth).ok, false, 'a Gemini model is not pinned under Claude');
    assert.equal(togglePaidPin('gemini', 'made-up-nothing').why, 'LocAI holds no record for that model.');
    for (const id of ids('anthropic')) togglePaidPin('anthropic', id);
    assert.deepEqual(ids('anthropic'), [], 'he may pin none'); assert.equal(ids('gemini').length, 3);
  } finally { off(); clear(); }
});

proves({ ...C, id: 'v68811.s5.gb.a_pin_for_an_unknown_id_is_skipped_not_deleted', sourceRef: 'brains/paidPins.ts pinnedModels, stored' }, () => {
  const saved = JSON.stringify({ gemini: ['gemini-gone-model', modelsOf('gemini')[1]!.id] });
  try {
    taiPrefSet(PAID_PINS_KEY, saved);
    assert.deepEqual(ids('gemini'), [modelsOf('gemini')[1]!.id]); assert.equal(taiPrefGet(PAID_PINS_KEY), saved, 'reading changes nothing');
    const second = modelsOf('gemini')[1]!.id, third = modelsOf('gemini')[2]!.id;
    assert.equal(togglePaidPin('gemini', third).ok, true); assert.equal(togglePaidPin('gemini', second).ok, true);
    assert.deepEqual(ids('gemini'), [third]); assert.deepEqual(JSON.parse(taiPrefGet(PAID_PINS_KEY)!).gemini, ['gemini-gone-model', third], 'his later presses keep it for when the record is back');
    taiPrefSet(PAID_PINS_KEY, 'not json'); assert.deepEqual(ids('gemini'), first('gemini'));
  } finally { clear(); }
});

proves({ ...C, id: 'v68811.s5.gb.a_newly_added_record_comes_first_and_is_a_default_pin_until_he_has_chosen', sourceRef: 'brains/paidPins.ts over paidChoice.ts paidModels' }, () => {
  clear();
  const claude = EXACT_MODEL_CONTRACTS as ExactModelContract[], had = claude.length, sonnet = claude.find(c => c.model === 'claude-sonnet-5-5')!;
  const before = first('anthropic');
  try {
    claude.push({ ...sonnet, model: 'claude-made-up-9', label: 'Claude Made Up 9', released: '2099-01-01' });
    assert.equal(modelsOf('anthropic')[0]!.id, 'claude-made-up-9'); assert.deepEqual(ids('anthropic'), ['claude-made-up-9', ...before.slice(0, 2)]);
    togglePaidPin('anthropic', 'claude-made-up-9'); assert.deepEqual(ids('anthropic'), before.slice(0, 2), 'his own choice from then on');
    claude.push({ ...sonnet, model: 'claude-made-up-10', label: 'Claude Made Up 10', released: '2099-02-01' });
    assert.deepEqual(ids('anthropic'), before.slice(0, 2), 'a later model does not push into pins he chose');
  } finally { claude.splice(had); clear(); }
});

finishEvidenceSuite('v6.8.8.11 s5 Gate B: the Local brain preference retired, the paid pins');
