import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLabShell } from '../../src/components/TestLabShell';
import { StudioPageHeader } from '../../src/components/StudioRail';
import { EYEBROW_LINES, greetingFor, localDateKey } from '../../src/utils/welcomeLines';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await provesAsync({ claim: undefined as never, id: 'v6854.header.canonical_publication_clock_and_lifecycle', evidence: ['production-mount','production-behavior'], sourceRef: 'TestLabShell → LocalSurfaceHeader → canonical StudioPageHeader/BannerSlot; real DOM with controlled clock' }, async () => {
  const RealDate = Date, realSet = setTimeout, realClear = clearTimeout;
  const visibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');
  let clock = new RealDate(2026,9,24,11,59,57).getTime(), seq = 0, mounts = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  globalThis.Date = class extends RealDate { constructor(value?: number | string) { super(value ?? clock); } static now() { return clock; } } as DateConstructor;
  globalThis.setTimeout = ((fn: () => void, ms = 0) => { const id = ++seq; timers.set(id, { at: clock + ms, fn }); return id; }) as unknown as typeof setTimeout;
  globalThis.clearTimeout = ((id: number) => { timers.delete(id); }) as unknown as typeof clearTimeout;
  const advance = async (ms: number) => {
    const end = clock + ms;
    await act(async () => {
      for (;;) {
        const next = [...timers.entries()].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
        if (!next) break; timers.delete(next[0]); clock = next[1].at; next[1].fn();
      }
      clock = end;
    });
  };
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  function Sentinel() { useEffect(()=>{ mounts++; },[]); return <div data-persistent-tai/>; }
  /* v6.8.8.3 Gate B: the shell has no tabs (the sidebar is TIA's navigation); the greeting is the Companion page's header row only. */
  const NAMES: Record<string,string> = { 'tai-companion': 'Companion', 'tai-today': 'Today' };
  const render = async (selected = 'tai-companion', active = true) => { await act(async()=>root.render(<><StudioPageHeader space="Lab" page="Test Lab"/><TestLabShell view={selected} name={NAMES[selected]} companion={selected==='tai-companion'} active={active}><Sentinel/></TestLabShell></>)); };
  const hello = () => host.querySelector('.test-lab-hello')?.textContent;
  try {
    Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});
    await render();
    const row = host.querySelector('.studio-pagehead-row')!, nav = row.querySelector('[data-page-header-nav="test-lab"]')!, greeting = row.querySelector('[data-test-lab-greeting]')!;
    assert.ok(greeting, 'greeting lives in the real canonical header');
    assert.equal(greeting.parentElement, nav.parentElement, 'greeting and navigation are semantic siblings');
    assert.equal(nav.contains(greeting),false); assert.equal(nav.querySelectorAll('[role="tab"]').length,0,'no tabs'); assert.equal(nav.getAttribute('role'),null,'an empty slot is not a tablist');
    assert.equal(greeting.getAttribute('aria-live'),'off');
    assert.equal(hello(),'Good morning');
    await advance(3000); assert.equal(hello(),'Good afternoon','daypart updates at noon without waiting for another cycle');
    await advance(11999); assert.equal(hello(),'Good afternoon');
    await advance(1); assert.equal(hello(),EYEBROW_LINES[0]);
    for (const line of EYEBROW_LINES.slice(1)) { await advance(15000); assert.equal(hello(),line); }
    await advance(15000); assert.equal(hello(),'Good afternoon'); assert.equal(mounts,1);
    assert.equal(timers.size,1,'one header-local timer');
    Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});
    await act(async()=>document.dispatchEvent(new document.defaultView!.Event('visibilitychange'))); assert.equal(timers.size,0);
    clock = new RealDate(2026,9,24,23,59,57).getTime();
    Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});
    await act(async()=>document.dispatchEvent(new document.defaultView!.Event('visibilitychange')));
    assert.equal(hello(),'Good evening'); await advance(3000); assert.equal(hello(),'Good night');
    assert.equal(host.querySelector('[data-test-lab-greeting] time')?.getAttribute('dateTime'),'2026-10-25');
    await render('tai-today'); assert.equal(host.querySelector('[data-test-lab-greeting]'),null,'only the Companion page carries the greeting'); assert.equal(timers.size,0,'no greeting, no timer'); assert.equal(mounts,1,'the stage subtree is not remounted by a page change');
    await render('tai-companion',false); assert.equal(host.querySelector('[data-test-lab-greeting]'),null); assert.equal(timers.size,0,'route-away cleans timer');
    await render(); assert.equal(mounts,1,'the TAI subtree stays mounted');
    for (const [hour,line] of [[0,'Good night'],[5,'Good morning'],[12,'Good afternoon'],[18,'Good evening']] as const) assert.equal(greetingFor(new RealDate(2026,9,24,hour)),line);
    assert.equal(localDateKey(new RealDate(2026,9,24,23,59)),'2026-10-24');
  } finally {
    await act(async()=>root.unmount()); host.remove(); assert.equal(timers.size,0);
    globalThis.Date=RealDate; globalThis.setTimeout=realSet; globalThis.clearTimeout=realClear;
    if(visibility) Object.defineProperty(document,'visibilityState',visibility); else delete (document as unknown as {visibilityState?:string}).visibilityState;
  }
});
finishEvidenceSuite('v6.8.5.4 Test Lab header — canonical ownership and bounded local clock');
