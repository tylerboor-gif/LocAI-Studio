// ── components/GalleryLock.tsx (v6.8.7.1 D6) — the Gallery's privacy screen ──
// The gate around the Gallery page, the locked placeholder used by every Gallery thumbnail elsewhere, and the PIN
// settings. The PIN is a privacy screen, not encryption (utils/galleryLock.ts).
import { useEffect, useState, type ReactNode } from 'react';
import { Button, ButtonRow, Disclosure, Field, Icon, SettingRow, Surface, SurfaceHead } from './ui';
import { galleryPageOpened, lockGallery, noteOwnerActivity, removeGalleryPin, setGalleryPin, unlockGallery, useGalleryLock } from '../utils/galleryLock';

/** A small locked placeholder where a Gallery thumbnail would be. */
export function LockedThumb({ label = 'Gallery locked' }: { label?: string }) {
  return <span className="gallery-locked-thumb" role="img" aria-label={label} title={label} data-gallery-locked-thumb><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 7.5h8v6H4zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>;
}

function UnlockForm({ shielded }: { shielded: boolean }) {
  const [pin, setPin] = useState(''), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  // No PIN: the images come back by themselves when TIA's capture finishes. The button is only a fallback.
  if (shielded) return (
    <ButtonRow><Button variant="quiet" onClick={() => void unlockGallery('')} data-gallery-show-again>Show the Gallery now</Button></ButtonRow>
  );
  const submit = async () => { setBusy(true); const ok = await unlockGallery(pin); setBusy(false); setPin(''); setError(ok ? null : 'That PIN did not match.'); };
  return (
    <form onSubmit={e => { e.preventDefault(); void submit(); }} data-gallery-unlock>
      <SettingRow label="PIN" htmlFor="gallery-unlock-pin" help={error ?? 'Forgot it? Run npm run gallery:reset-pin at the Mac.'}
        control={<ButtonRow><Field id="gallery-unlock-pin" width="sm" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} aria-invalid={!!error} /><Button variant="primary" type="submit" disabled={busy || pin.length < 4}>Unlock</Button></ButtonRow>} />
    </form>
  );
}

/** Wraps the Gallery page. While locked, nothing of the Gallery is mounted: only the unlock screen. */
export function GalleryLockGate({ active = true, children }: { active?: boolean; children: ReactNode }) {
  const lock = useGalleryLock();
  // The lock state is read once at app start (main.tsx), which also starts the capture shield.
  useEffect(() => (active ? galleryPageOpened() : undefined), [active]);
  useEffect(() => {
    if (!active) return;
    const note = () => noteOwnerActivity();
    window.addEventListener('pointerdown', note, { passive: true }); window.addEventListener('keydown', note);
    return () => { window.removeEventListener('pointerdown', note); window.removeEventListener('keydown', note); };
  }, [active]);
  if (lock.locked) return (
    <Surface className="gallery-lock-screen" data-gallery-locked aria-live="polite">
      <SurfaceHead title="Gallery locked" help={lock.shielded ? 'Hidden while TIA looks at the screen. Your images come back when she’s done.' : 'Enter your PIN to show your images.'} />
      <UnlockForm shielded={lock.shielded} />
    </Surface>
  );
  return <GalleryLockBar>{children}</GalleryLockBar>;
}

/** v6.8.7.1.1 (Ty, Checkpoint B: the lock was hidden behind a collapsed "Gallery PIN · Off" row and appeared only once a
 *  PIN existed). The Lock button is always in the Gallery's header bar; with no PIN it opens the PIN settings to set one. */
function GalleryLockBar({ children }: { children: ReactNode }) {
  const lock = useGalleryLock();
  const [pinOpen, setPinOpen] = useState(false);
  const onLock = () => {
    if (lock.configured) { lockGallery('button'); return; }
    setPinOpen(true);
    setTimeout(() => (document.getElementById('gallery-pin-new') as HTMLInputElement | null)?.focus(), 0);
  };
  return <>
    <div className="gallery-lock-bar" data-gallery-header-lock>
      <Button variant="secondary" size="sm" className="gallery-lock-button" data-gallery-lock data-gallery-lock-needs-pin={lock.configured ? undefined : 'true'}
        aria-label={lock.configured ? 'Lock the Gallery' : 'Lock the Gallery: set a PIN first'} title={lock.configured ? 'Lock the Gallery' : 'Set a PIN to lock the Gallery'} onClick={onLock}>
        <Icon name="lock" /><span>Lock</span>
      </Button>
      <GalleryPinSettings open={pinOpen} onOpenChange={setPinOpen} />
    </div>
    {children}
  </>;
}

/** PIN settings: set, change, remove. Plain words: a privacy screen, not encryption. */
export function GalleryPinSettings({ open, onOpenChange }: { open?: boolean; onOpenChange?: (open: boolean) => void } = {}) {
  const lock = useGalleryLock();
  const [pin, setPin] = useState(''), [current, setCurrent] = useState(''), [note, setNote] = useState<string | null>(null);
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 8);
  return (
    <Disclosure title="Gallery PIN" hint={lock.configured ? 'On' : 'Off'} open={open} onOpenChange={onOpenChange} data-gallery-pin-settings>
      <p className="ui-surface-help">A privacy screen, not encryption: it hides your images in LocAI behind a 4 to 8 digit PIN. The files on this Mac are not encrypted. With a PIN, the Gallery locks when LocAI starts, after 10 minutes without use, with the Lock button, and before TIA looks at your screen. Without one, your images are only hidden while TIA looks at your screen.</p>
      {lock.configured && <SettingRow label="Current PIN" htmlFor="gallery-pin-current" control={<Field id="gallery-pin-current" width="sm" type="password" inputMode="numeric" autoComplete="off" value={current} onChange={e => setCurrent(digits(e.target.value))} />} />}
      <SettingRow label={lock.configured ? 'New PIN' : 'PIN'} htmlFor="gallery-pin-new" help={note ?? '4 to 8 digits.'}
        control={<Field id="gallery-pin-new" width="sm" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={e => setPin(digits(e.target.value))} />} />
      <ButtonRow>
        <Button variant="primary" disabled={pin.length < 4 || (lock.configured && current.length < 4)} onClick={async () => { const r = await setGalleryPin(pin, lock.configured ? current : undefined); setNote(r.ok ? 'PIN saved.' : r.error ?? 'Not saved.'); if (r.ok) { setPin(''); setCurrent(''); } }}>{lock.configured ? 'Change PIN' : 'Set PIN'}</Button>
        {lock.configured && <Button variant="danger" disabled={current.length < 4} onClick={async () => { const r = await removeGalleryPin(current); setNote(r.ok ? 'PIN removed.' : r.error ?? 'Not removed.'); if (r.ok) setCurrent(''); }}>Remove PIN</Button>}
      </ButtonRow>
    </Disclosure>
  );
}
