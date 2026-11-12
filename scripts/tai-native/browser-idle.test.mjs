// v6.8.7.1.1 — LocAI Browser quits after 60 s unused and starts again on demand (scripted supervisor; fake clock).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserIdle, BROWSER_IDLE_QUIT_MS } from './browser-idle.mjs';

function fakeSupervisor() {
  const listeners = new Set();
  const app = { state: 'ready', inFlight: 0 };
  return {
    app, stops: 0,
    onEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit(e) { for (const fn of listeners) fn(e); },
    status() { return { apps: { browser: { ...app } } }; },
    async stop() { this.stops++; app.state = 'stopped'; return { state: 'stopped' }; },
  };
}

test('quits after 60 s with no call, no watched frame and no owner input; never while a call is in flight', async () => {
  let t = 0;
  const sup = fakeSupervisor();
  let framesStopped = 0;
  const idle = createBrowserIdle({ supervisor: sup, now: () => t, onQuit: () => framesStopped++, checkEveryMs: 1e9 });
  try {
    assert.equal(BROWSER_IDLE_QUIT_MS, 60_000);
    t = 59_000; assert.equal(await idle.check(), false, 'not yet a minute');
    sup.emit({ app: 'browser', event: { type: 'owner-input', kind: 'pointer' } });   // Ty clicks in the window: in use
    t = 100_000; assert.equal(await idle.check(), false, 'an owner click keeps the page in use');
    sup.app.inFlight = 1; t = 200_000; assert.equal(await idle.check(), false, 'a call in flight is a task');
    sup.app.inFlight = 0; t = 230_000; assert.equal(await idle.check(), false, 'the in-flight call counted as use');
    idle.touch(); t = 289_999; assert.equal(await idle.check(), false);
    t = 290_000; assert.equal(await idle.check(), true, 'a minute with nothing: LocAI Browser quits');
    assert.equal(sup.stops, 1); assert.equal(framesStopped, 1, 'the live frames stop with it');
    assert.equal(await idle.check(), false, 'already stopped: nothing more to quit');
    const st = idle.status();
    assert.equal(st.ownerInputsReceived, 1, 'owner-input events the launcher received are counted'); assert.equal(st.quits, 1);
  } finally { idle.dispose(); }
});

test('the launcher quits LocAI Browser when unused and starts it again on the next call (twin)', async () => {
  const { createNativeServices } = await import('./services.mjs');
  const svc = createNativeServices({ selfRoot: process.cwd(), envValue: (k) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_BROWSER_FIXTURES: '1' })[k] ?? '', supervisorOptions: { browserIdleMs: 300 } });
  try {
    await svc.ready('browser');
    assert.equal(svc.supervisor.status().apps.browser.state, 'ready');
    for (let i = 0; i < 40 && svc.supervisor.status().apps.browser.state === 'ready'; i++) await new Promise(r => setTimeout(r, 50));
    assert.notEqual(svc.supervisor.status().apps.browser.state, 'ready', 'quit after the idle time');
    await svc.ready('browser');
    assert.equal(svc.supervisor.status().apps.browser.state, 'ready', 'relaunched on demand');
  } finally { await svc.shutdown(); }
});
