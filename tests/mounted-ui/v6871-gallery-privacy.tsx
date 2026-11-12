// v6.8.7.1 D6 — Gallery privacy, mounted: the PIN (salted PBKDF2 through WebCrypto; the launcher keeps only the hash),
// the lock gate (nothing of the Gallery mounted while locked), the locked placeholder in "Recent on this tab", its
// Show / Hide remembered per tab, and the capture-shield lock (no PIN: images hidden until "Show the Gallery again").
// The launcher is a scripted fetch; no provider, no Mac. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { GalleryLockGate, LockedThumb } from '../../src/components/GalleryLock';
import { StudioRail } from '../../src/components/StudioRail';
import { derivePinHash, galleryLockState, loadGalleryLock, lockGallery, resetGalleryLockForTests, setGalleryPin, unlockGallery, startCaptureShield } from '../../src/utils/galleryLock';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

let stored: any = null; const posts: any[] = []; let shieldLock: number | null = null, shieldRelease: number | null = null;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input), body = init?.body ? JSON.parse(String(init.body)) : null;
  if (path.endsWith('/tai/preferences/gallery-pin') && (!init?.method || init.method === 'GET')) return Response.json(stored ? { configured: true, ...stored } : { configured: false });
  if (path.endsWith('/tai/preferences/gallery-pin')) {
    posts.push(body);
    if (stored && body.currentHash !== stored.hash) return Response.json({ error: 'Enter the current PIN first.' }, { status: 403 });
    if (body.action === 'set') stored = body.record; else stored = null;
    return Response.json({ ok: true });
  }
  if (path.endsWith('/gallery-shield/state')) { posts.push({ shield: body }); return Response.json({ ok: true }); }
  if (path.endsWith('/gallery-shield/poll')) { await new Promise(r => setTimeout(r, 5)); const lock = shieldLock; shieldLock = null; const release = lock === null ? shieldRelease : null; if (release !== null) shieldRelease = null; return Response.json({ lock, ...(release !== null ? { release } : {}) }); }
  return realFetch(input, init);
}) as typeof fetch;

const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
const settle = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };

await provesAsync({ claim: ['v6871.gallery_privacy'], id: 'v6871.d6.pin_lock_gate', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'GalleryLockGate → utils/galleryLock (WebCrypto PBKDF2) → launcher /tai/preferences/gallery-pin' }, async () => {
  resetGalleryLockForTests(); stored = null;
  await act(async () => root.render(<GalleryLockGate><div data-gallery-content>images</div></GalleryLockGate>));
  await settle();
  assert.ok(host.querySelector('[data-gallery-content]'), 'no PIN: the Gallery shows');
  assert.match(host.textContent ?? '', /privacy screen, not encryption/, 'the settings say plainly what the PIN is');
  assert.equal((await setGalleryPin('12')).ok, false, 'fewer than 4 digits is refused');
  assert.equal((await setGalleryPin('123456789')).ok, false, 'more than 8 digits is refused');
  assert.equal((await setGalleryPin('2468')).ok, true);
  assert.ok(stored && !JSON.stringify(stored).includes('2468'), 'the launcher keeps a hash, never the PIN');
  assert.equal(stored.iterations >= 100_000, true);
  const salt = Uint8Array.from(atob(stored.salt), c => c.charCodeAt(0));
  assert.equal(await derivePinHash('2468', salt, stored.iterations), stored.hash, 'salted PBKDF2-SHA-256');
  // Locked at app start: a fresh load with a PIN set comes up locked.
  resetGalleryLockForTests(); await loadGalleryLock(); await settle();
  assert.equal(galleryLockState().locked, true);
  assert.equal(host.querySelector('[data-gallery-content]'), null, 'nothing of the Gallery is mounted while locked');
  assert.ok(host.querySelector('[data-gallery-unlock]'));
  assert.equal(await unlockGallery('1111'), false, 'a wrong PIN keeps it locked'); await settle();
  assert.equal(host.querySelector('[data-gallery-content]'), null);
  assert.equal(await unlockGallery('2468'), true); await settle();
  assert.ok(host.querySelector('[data-gallery-content]'));
  // The Lock button.
  const lockBtn = host.querySelector('[data-gallery-lock]') as HTMLButtonElement;
  assert.equal(lockBtn.getAttribute('aria-label'), 'Lock the Gallery');
  await act(async () => lockBtn.click()); await settle();
  assert.equal(host.querySelector('[data-gallery-content]'), null);
  // Changing needs the current PIN.
  await unlockGallery('2468');
  assert.equal((await setGalleryPin('1357', '0000')).ok, false, 'the wrong current PIN does not change it');
  assert.equal((await setGalleryPin('1357', '2468')).ok, true);
  await act(async () => root.unmount());
});

await provesAsync({ claim: ['v6871.gallery_privacy'], id: 'v6871.d6.recent_locked_and_show_hide_per_tab', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'StudioRail → RecentOnThisTab (localStorage per tab) + LockedThumb' }, async () => {
  const r2 = createRoot(host);
  try { localStorage.clear(); } catch { /* jsdom */ }
  const rail = (tab: string) => <StudioRail pageLabel={tab} pinned onTogglePin={() => {}} spend={[]} queueCount={0} history={<img data-recent-thumb alt="recent" />} />;
  await act(async () => { await unlockGallery('1357'); });
  await act(async () => r2.render(rail('Text to Image'))); await settle();
  assert.ok(host.querySelector('[data-recent-thumb]'), 'unlocked: the recent thumbnails show');
  await act(async () => { lockGallery('button'); }); await settle();
  assert.equal(host.querySelector('[data-recent-thumb]'), null, 'locked: no Gallery thumbnail');
  assert.ok(host.querySelector('[data-gallery-locked-thumb]'), 'locked placeholder instead');
  await act(async () => { await unlockGallery('1357'); }); await settle();
  const toggle = () => host.querySelector('[data-recent-toggle]') as HTMLButtonElement;
  assert.equal(toggle().getAttribute('aria-label'), 'Hide recent on this tab');
  await act(async () => toggle().click());
  assert.equal(host.querySelector('[data-recent-thumb]'), null, 'hidden');
  assert.equal(toggle().getAttribute('aria-label'), 'Show recent on this tab');
  await act(async () => r2.render(rail('Image to Video'))); await settle();
  assert.ok(host.querySelector('[data-recent-thumb]'), 'another tab keeps its own choice');
  await act(async () => r2.render(rail('Text to Image'))); await settle();
  assert.equal(host.querySelector('[data-recent-thumb]'), null, 'remembered per tab');
  await act(async () => r2.unmount());
});

await provesAsync({ claim: ['v6871.gallery_privacy'], id: 'v6871.d6.capture_shield_locks_and_confirms', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'utils/galleryLock startCaptureShield → /tai/native/gallery-shield/poll → lock → state ack' }, async () => {
  resetGalleryLockForTests(); stored = null; await loadGalleryLock();
  const r3 = createRoot(host);
  await act(async () => r3.render(<GalleryLockGate><div data-gallery-content>images</div></GalleryLockGate>)); await settle();
  assert.ok(host.querySelector('[data-gallery-content]'));
  const ac = new AbortController(); shieldLock = 7; startCaptureShield(ac.signal);
  for (let i = 0; i < 50 && !posts.some(p => p.shield?.ack === 7); i++) await settle();
  const ack = posts.find(p => p.shield?.ack === 7);
  assert.ok(ack, 'the app confirmed lock 7');
  assert.deepEqual(ack.shield, { open: true, unlocked: false, ack: 7 }, 'two booleans only, and the lock is in place before the confirmation');
  assert.equal(host.querySelector('[data-gallery-content]'), null, 'with no PIN the images are hidden while TAI looks');
  // The capture finishes: with no PIN set the images come back by themselves (Ty, v6.8.7.1: no click needed).
  shieldRelease = 7;
  for (let i = 0; i < 50 && !host.querySelector('[data-gallery-content]'); i++) await settle();
  assert.ok(host.querySelector('[data-gallery-content]'), 'no PIN: the Gallery comes back when the capture is over');
  // With a PIN set, the same release does not unlock it.
  await act(async () => { await setGalleryPin('8642'); });
  await act(async () => { lockGallery('capture'); }); shieldRelease = 8;
  for (let i = 0; i < 20; i++) await settle();
  assert.equal(host.querySelector('[data-gallery-content]'), null, 'a set PIN keeps the Gallery locked after the capture');
  ac.abort();
  await act(async () => r3.unmount());
  assert.ok(<LockedThumb />);
});
// v6.8.7.1.1 (Ty, Checkpoint B): the Lock button is always in the Gallery's header bar. With no PIN it opens the PIN
// settings (it locks nothing it could not unlock); with a PIN it locks the Gallery at once.
await provesAsync({ claim: ['v6871.gallery_privacy'], id: 'v68711.gallery_lock_always_visible', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'GalleryLockGate → GalleryLockBar (Lock button) → GalleryPinSettings (controlled Disclosure) → utils/galleryLock' }, async () => {
  resetGalleryLockForTests(); stored = null; await loadGalleryLock();
  const r4 = createRoot(host);
  await act(async () => r4.render(<GalleryLockGate><div data-gallery-content>images</div></GalleryLockGate>)); await settle();
  const lockBtn = () => host.querySelector('[data-gallery-lock]') as HTMLButtonElement | null;
  const pinOpen = () => host.querySelector('[data-gallery-pin-settings] .ui-disclosure-button')!.getAttribute('aria-expanded');
  assert.ok(lockBtn(), 'no PIN: the Lock button is still shown');
  assert.match(lockBtn()!.textContent!, /Lock/, 'it says Lock in words');
  assert.equal(lockBtn()!.getAttribute('aria-label'), 'Lock the Gallery: set a PIN first');
  assert.equal(pinOpen(), 'false', 'the PIN settings start collapsed');
  await act(async () => lockBtn()!.click()); await settle();
  assert.equal(pinOpen(), 'true', 'with no PIN, Lock opens the PIN settings');
  assert.ok(host.querySelector('#gallery-pin-new'), 'ready to set a PIN');
  assert.ok(host.querySelector('[data-gallery-content]'), 'nothing was locked without a PIN');
  await act(async () => { await setGalleryPin('9753'); }); await settle();
  assert.equal(lockBtn()!.getAttribute('aria-label'), 'Lock the Gallery');
  await act(async () => lockBtn()!.click()); await settle();
  assert.equal(host.querySelector('[data-gallery-content]'), null, 'with a PIN, Lock locks the Gallery');
  await act(async () => r4.unmount());
});
globalThis.fetch = realFetch;
finishEvidenceSuite('v6.8.7.1 D6 Gallery privacy (scripted launcher; no Mac)');
