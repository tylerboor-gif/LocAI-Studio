// v6.8.8.9 session 3 Gate A (A1): the worker's PinnedOrder and pin_order (scripts/locai-qwen-worker.py), imported with no mlx.
// The prefix cache's snapshots are dropped oldest first by popitem(last=False) and, against the ceiling, by taking
// next(iter(...)); the pinned snapshot (the local seat's stable start) must come last for both and go only when alone.
// Made-up token ids. $0: no model, no worker process.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { proves, finishEvidenceSuite } from '../support/evidence';

const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const workerPath = join(process.cwd(), 'scripts/locai-qwen-worker.py');
const loadWorker = `import importlib.util, json\nfrom collections import OrderedDict\nspec=importlib.util.spec_from_file_location('w', ${JSON.stringify(workerPath)}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)\n` +
  `class E:\n    def __init__(s, ids): s.token_ids = tuple(ids)\n` +
  `def mk(): return OrderedDict([('a', E([1])), ('b', E([2, 2])), ('c', E([3])), ('d', E([4]))])\n` +
  `class M:\n    def __init__(s, c): s._exact_cache = c\n`;
const run = (script: string): any => { const r = spawnSync(python, ['-I', '-c', loadWorker + script], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout.trim().split('\n').at(-1)!); };
const C = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v6889.s3.a1.the_pinned_snapshot_is_popped_last_by_popitem_and_by_next_iter_and_dropped_only_when_alone', sourceRef: 'scripts/locai-qwen-worker.py PinnedOrder (popitem, __iter__, _order)' }, () => {
  const r = run(`
c = w.PinnedOrder(mk()); c.pinned = (2, 2)
out = {'order': list(c), 'first': next(iter(c)), 'items': [k for k, _ in c.items()]}
drops = []
while c: drops.append(c.popitem(last=False)[0])
out['drops'] = drops
print(json.dumps(out))`);
  assert.deepEqual(r.order, ['a', 'c', 'd', 'b'], 'the pinned snapshot is last in the order the cache walks');
  assert.equal(r.first, 'a', 'next(iter()) is never the pinned one while another is held');
  assert.deepEqual(r.items, ['a', 'b', 'c', 'd'], 'a lookup over .items() reads the same entries as before');
  assert.deepEqual(r.drops, ['a', 'c', 'd', 'b'], 'dropped oldest first, the pinned one last, when it is alone');
  const alone = run(`
c = w.PinnedOrder(); c.pinned = (2, 2); c['b'] = E([2, 2])
print(json.dumps({'first': next(iter(c)), 'drop': c.popitem(last=False)[0], 'left': len(c)}))`);
  assert.deepEqual(alone, { first: 'b', drop: 'b', left: 0 }, 'alone, it is the one dropped');
});

proves({ ...C, id: 'v6889.s3.a1.with_nothing_pinned_the_order_is_the_plain_ordered_dict_and_a_newer_pin_replaces_the_older', sourceRef: 'scripts/locai-qwen-worker.py PinnedOrder (pinned None); pin_order' }, () => {
  const r = run(`
c = w.PinnedOrder(mk())
first = [list(c), c.popitem(last=False)[0], c.popitem()[0]]
d = w.PinnedOrder(mk()); d.pinned = (2, 2); d.pinned = (4,)
print(json.dumps({'plain': first, 'moved': list(d)}))`);
  assert.deepEqual(r.plain, [['a', 'b', 'c', 'd'], 'a', 'd'], 'no pin: oldest first, newest last, as an OrderedDict');
  assert.deepEqual(r.moved, ['a', 'b', 'c', 'd'], 'a new pin on the last snapshot leaves the order; the old one is no longer kept back');
  assert.equal(run(`
try:
    w.PinnedOrder().popitem(last=False)
    print(json.dumps('no error'))
except KeyError:
    print(json.dumps('KeyError'))`), 'KeyError', 'an empty cache raises as an OrderedDict does');
});

proves({ ...C, id: 'v6889.s3.a1.pin_order_installs_it_once_keeping_what_the_manager_holds_and_declines_what_is_not_an_ordered_dict', sourceRef: 'scripts/locai-qwen-worker.py pin_order' }, () => {
  const r = run(`
m = M(mk()); ok1 = w.pin_order(m); first = m._exact_cache; ok2 = w.pin_order(m)
m._exact_cache.pinned = (1,)
bad = M({}); 
print(json.dumps({'ok1': ok1, 'ok2': ok2, 'same': first is m._exact_cache, 'kind': type(m._exact_cache).__name__, 'keys': list(m._exact_cache.items().mapping.keys()) if hasattr(m._exact_cache.items(), 'mapping') else [k for k, _ in m._exact_cache.items()], 'bad': w.pin_order(bad), 'badKind': type(bad._exact_cache).__name__, 'none': w.pin_order(object()), 'pinnedFirst': list(m._exact_cache)}))`);
  assert.equal(r.ok1, true); assert.equal(r.ok2, true, 'again is a no-op that still says it is installed'); assert.equal(r.same, true, 'installed once, not wrapped again');
  assert.equal(r.kind, 'PinnedOrder'); assert.deepEqual(r.keys, ['a', 'b', 'c', 'd'], 'it keeps what the manager held');
  assert.deepEqual(r.pinnedFirst, ['b', 'c', 'd', 'a'], 'with the first snapshot pinned it goes last');
  assert.equal(r.bad, false); assert.equal(r.badKind, 'dict', 'a plain dict is left alone'); assert.equal(r.none, false, 'a manager without snapshots is left alone');
});

finishEvidenceSuite('v6.8.8.9 s3 Gate A: the worker\'s PinnedOrder and pin_order');
