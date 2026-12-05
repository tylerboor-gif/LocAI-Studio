// v6.8.8.5 session 4, Gate G: Compare video's elapsed clock ticks by itself.
// Cause: a one-second timer rewrote the page's whole `panes` object while any render ran, so every pane, and a finished pane's <video>, re-rendered each
// second. Now only the ElapsedClock re-renders. Fixtures only: no provider, no network; fake timers with a fixed start (no real clock, no date dependence).
// Proves (observable from outside the component):
//   C1 the running pane's clock text follows the fake clock: 0, then 3 (whole seconds since the pane started), then 7;
//   C2 while it ticks, a FINISHED pane's <video> (next to the running pane) is not re-rendered: the same host node, with the very same props object
//      (React hands a bailed-out node its previous props; a re-render hands it a new object). A Profiler cannot show this: it also counts the clock's own commits;
//   C3 control: a real page state change (typing in the prompt) DOES hand the <video> new props, so the identity check in C2 can tell a re-render from none;
//   C4 the clock stops when the pane stops (no timer is left running after unmount).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { CompareVideoPage, type VideoRunArgs, type VideoRunResult } from '../../src/pages/CompareVideo';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = async () => { throw new Error('no network'); };
console.warn = () => {};
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const claim = undefined as never;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const host = (r: R | N, pred: (n: N) => boolean) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && pred(n));
const START = Date.parse('2026-12-02T12:00:00Z');

await provesAsync({ claim, id: 'v6885.s4.compare_video.clock_ticks_without_re_rendering_the_panes', evidence: 'production-mount', sourceRef: 'CompareVideoPage → ElapsedClock (react-test-renderer, fake timers)' }, async () => {
  mock.timers.enable({ apis: ['setInterval', 'Date'], now: START });
  let r: R | undefined;
  const pending: Array<(res: VideoRunResult) => void> = [];
  const calls: VideoRunArgs[] = [];
  try {
    /* two engines: xai finishes at once, gpt stays running until the test ends */
    const runVideo = (args: VideoRunArgs): Promise<VideoRunResult> => {
      calls.push(args);
      if (args.provider === 'xai') return Promise.resolve({ videoUrl: 'https://example.invalid/xai.mp4', costUsd: 0.1, model: 'fixture' });
      return new Promise<VideoRunResult>(res => { pending.push(res); args.signal.addEventListener('abort', () => res({ videoUrl: '' })); });
    };
    await act(async () => {
      r = TestRenderer.create(
        <CompareVideoPage mode="t2v" hasKey={{ xai: true, gpt: true, gemini: false }} runVideo={runVideo} onGenerated={() => {}} />);
    });
    await settle();
    const root = r!;
    const area = host(root, n => n.type === 'textarea')[0];
    await act(async () => { area.props.onChange({ target: { value: 'a boat at dawn' } }); });
    const go = host(root, n => n.type === 'button' && /Render on all 2/.test(textOf(n)))[0];
    assert.ok(go, 'the Render button is there for two engines');
    await act(async () => { go.props.onClick(); });
    await settle();
    assert.equal(calls.length, 2, 'both engines were asked');
    const clockText = () => host(root, n => /^\d+s elapsed · usually about \d+s$/.test(textOf(n)) && n.parent !== null && !/elapsed.*elapsed/.test(textOf(n))).map(textOf);
    const video = () => host(root, n => n.type === 'video');
    assert.equal(video().length, 1, 'the finished engine shows its video');
    assert.equal(clockText().length, 1, 'one running pane, one clock');
    assert.match(clockText()[0], /^0s elapsed/);
    const v0 = video()[0], props0 = v0.props;

    /* C1 + C2: three seconds on the fake clock */
    await act(async () => { mock.timers.tick(3000); });
    assert.match(clockText()[0], /^3s elapsed/, 'C1: the clock text follows the clock, 3 s');
    assert.equal(video().length, 1);
    assert.equal(video()[0], v0, 'C2: the same <video> node');
    assert.equal(video()[0].props, props0, 'C2: the <video> got no new props object: its pane was not re-rendered');
    await act(async () => { mock.timers.tick(4000); });
    assert.match(clockText()[0], /^7s elapsed/, 'C1: and 7 s after another four');
    assert.equal(video()[0].props, props0, 'C2: still untouched after seven seconds');
    for (let i = 0; i < 10; i++) await act(async () => { mock.timers.tick(1000); });
    assert.match(clockText()[0], /^17s elapsed/);

    /* C3 control: a state change on the page does re-render the pane */
    await act(async () => { area.props.onChange({ target: { value: 'a boat at dusk' } }); });
    assert.notEqual(video()[0].props, props0, 'C3: and then the <video> does get new props, so the identity check above can tell');
    assert.match(clockText()[0], /^17s elapsed/, 'the clock reads on (a re-render of the page does not reset it)');
    /* C4: stop all, unmount: no clock left running */
    await act(async () => { r!.unmount(); r = undefined; });
    assert.doesNotThrow(() => mock.timers.tick(5000), 'ticking after unmount calls nothing');
  } finally {
    if (r) await act(async () => { r!.unmount(); });
    pending.forEach(res => res({ videoUrl: '' }));
    mock.timers.reset();
  }
});

finishEvidenceSuite();
