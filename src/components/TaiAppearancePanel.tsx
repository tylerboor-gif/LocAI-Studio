/** v6.8.5.1 #57 — TAI Tuning → Appearance: the saved look on this Mac. The controls stay where they are (TAI Companion →
 *  Visualization & advanced graphics, with "Save appearance" beside them): this view adds no second set of settings. It
 *  reads the saved file when opened (and only then), brings this browser's copy up to date, which restores the look
 *  when the copy was missing or older, and offers one step back to the previous save. */
import { useEffect, useState } from 'react';
import { cacheAppearance, readSavedAppearance, restorePreviousAppearance, type SavedAppearanceDoc } from '../utils/tai/appearancePrefs';

export function TaiAppearancePanel({ current, onDoc }: { current: SavedAppearanceDoc | null; onDoc: (doc: SavedAppearanceDoc) => void }) {
  const [file, setFile] = useState<SavedAppearanceDoc | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    readSavedAppearance().then(doc => {
      if (!live) return;
      setFile(doc); setError('');
      if (doc.source === 'saved' && doc.savedAt !== current?.savedAt) { cacheAppearance(doc); onDoc(doc); setNotice('This browser\'s copy was brought up to date from the saved file, and TAI now uses it.'); }
    }).catch(e => { if (live) setError(String((e as Error).message ?? e)); });
    return () => { live = false; };
    // Read once per opening; `current` is compared at that moment only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const restore = async () => {
    setBusy(true); setNotice('');
    try { const doc = await restorePreviousAppearance(); setFile(doc); cacheAppearance(doc); onDoc(doc); setNotice('The previous save is back, and TAI now uses it. Restore again to undo.'); setError(''); }
    catch (e) { setError(String((e as Error).message ?? e)); }
    finally { setBusy(false); }
  };
  const when = (at?: number | null) => (at ? new Date(at).toLocaleString() : 'Unknown time');
  return (
    <section className="ttune-card tai-appearance-panel" data-tai-appearance-panel aria-label="Saved appearance">
      <dl className="ttune-status" aria-label="Saved appearance">
        <div><dt>Saved file</dt><dd data-appearance-file={file?.source ?? (error ? 'error' : 'loading')}>{error ? 'Could not be read' : !file ? 'Reading…' : file.source === 'saved' ? `Saved ${when(file.savedAt)}${file.appVersion ? ` · LocAI ${file.appVersion}` : ''}` : file.source === 'none' ? 'Nothing saved yet' : 'Unreadable (kept unchanged)'}</dd></div>
        <div><dt>This browser</dt><dd data-appearance-copy={current ? 'copy' : 'none'}>{current ? `Copy of the save from ${when(current.savedAt)}` : 'No copy: TAI starts with the default look until a save is read'}</dd></div>
      </dl>
      {error && <p className="ttune-banner is-error" role="alert">LocAI could not read the saved appearance: {error}</p>}
      {file?.source === 'unreadable' && <p className="ttune-banner is-warn" role="status">{file.note}</p>}
      {!!file?.dropped?.length && <p className="ttune-banner is-warn" role="status">Some saved values were not recognised by this version and were left out: {file.dropped.join(', ')}. Everything else was kept.</p>}
      {notice && <p className="ttune-banner" role="status">{notice}</p>}
      <p className="tai-fine">Change TAI's look in TAI Companion → Visualization &amp; advanced graphics, then press <strong>Save appearance</strong> there. Mini and full TAI share it. Saved on this Mac in <code>.locai/tai/preferences/appearance.json</code>; the save before it is kept beside it.</p>
      <button type="button" className="btn btn-ghost" disabled={busy || !file?.hasPrevious} onClick={() => void restore()}>{file?.hasPrevious ? 'Restore previous save' : 'No previous save'}</button>
    </section>
  );
}
