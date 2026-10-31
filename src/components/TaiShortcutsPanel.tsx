/**
 * v6.8.6 Gate D — TAI's Shortcuts panel (Test Lab rail). The owner's "TAI" Shortcuts folder: its status, the two
 * reserved brain shortcuts (shown as brains, not tools), and every other shortcut with its approval: Not approved
 * (the start), Ask first or Run freely. A shortcut that left the folder is Missing until it returns or is removed.
 * Approvals are by exact name, so a renamed shortcut is new and unapproved. Opening the panel checks the folder; the run
 * path enforces approval again at execution, so this panel is the owner's choice, not the lock.
 */
import { useState, useSyncExternalStore } from 'react';
import { loadShortcutPrefs, setShortcutApproval, removeShortcut, subscribeShortcutPrefs, shortcutPrefsRevision, type ShortcutApproval } from '../utils/tai/shortcutPrefs';
import { discoverTaiShortcuts, type DiscoverySummary } from '../utils/tai/ownerShortcuts';
import { LANE_SHORTCUTS, NOTES_SHORTCUT, openShortcut } from '../utils/tai/senses/shortcuts';

const STATE: Record<'none' | ShortcutApproval | 'missing', { label: string; state: string }> = {
  none: { label: 'Discovered · not approved', state: 'unknown' }, ask: { label: 'Ask first', state: 'ask' }, free: { label: 'Run freely', state: 'ready' }, missing: { label: 'Missing', state: 'missing' },
};

export function TaiShortcutsPanel() {
  useSyncExternalStore(subscribeShortcutPrefs, shortcutPrefsRevision);
  const doc = loadShortcutPrefs();
  const [busy, setBusy] = useState(false), [last, setLast] = useState<DiscoverySummary | null>(null), [note, setNote] = useState('');
  const refresh = async () => { setBusy(true); setLast(await discoverTaiShortcuts()); setBusy(false); };
  // Rendering reads nothing (the panel lives in the rail): the folder is checked on Refresh, or when TAI is asked to run one.
  const open = async (name?: string) => { try { await openShortcut(name); setNote(''); } catch (e) { setNote(`Shortcuts could not be opened: ${String((e as Error).message ?? e).slice(0, 120)}`); } };
  const folder = busy ? { label: 'Checking…', state: 'checking' } : last && !last.ok ? { label: 'Unavailable', state: 'unavailable' } : (last?.folderMissing ?? doc.folderMissing) ? { label: 'No TAI folder', state: 'not-set-up' } : doc.listedAt ? { label: 'TAI folder found', state: 'ready' } : { label: 'Not checked', state: 'unknown' };
  return <section className="tai-shortcuts" aria-labelledby="tai-shortcuts-h" data-tai-shortcuts>
    <header className="tai-shortcuts-head">
      <h3 id="tai-shortcuts-h">Shortcuts</h3>
      <span className="tai-chip" data-state={folder.state} data-tai-shortcuts-folder={folder.state}>{folder.label}</span>
      <button type="button" className="locai-pill tai-pill-tertiary" disabled={busy} onClick={() => void refresh()}>Refresh</button>
      <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void open()}>Open in Shortcuts</button>
    </header>
    {last && !last.ok && <p className="tai-fine" role="status">{last.error}</p>}
    {(last?.folderMissing ?? doc.folderMissing) && <p className="tai-fine">Make a folder named TAI in the Shortcuts app and put the shortcuts TAI may use in it.</p>}
    <ul className="tai-shortcut-list" aria-label="TAI’s brain shortcuts">
      {(Object.entries(LANE_SHORTCUTS) as Array<[string, string]>).map(([lane, name]) => <li key={name} className="tai-shortcut-row" data-tai-shortcut-brain={lane}>
        <span className="tai-shortcut-name" title={name}>{name}</span><span className="tai-chip is-passive">{lane === 'macgpt' ? 'MacGPT brain' : 'Apple Cloud brain'}</span>
      </li>)}
      {/* v6.8.6.1 Gate D — the minutes lane: reserved like the brains, never approved as a tool; runs from a minutes card. */}
      <li className="tai-shortcut-row" data-tai-shortcut-lane="notes"><span className="tai-shortcut-name" title={NOTES_SHORTCUT}>{NOTES_SHORTCUT}</span><span className="tai-chip is-passive">Minutes → Apple Notes</span></li>
    </ul>
    {doc.shortcuts.length === 0 ? <p className="tai-fine">No other shortcuts in your TAI folder yet.</p> : <ul className="tai-shortcut-list" aria-label="Your shortcuts">
      {doc.shortcuts.map(s => { const st = STATE[s.missing ? 'missing' : s.approval ?? 'none']; return <li key={s.name} className="tai-shortcut-row" data-tai-shortcut={s.name} data-approval={s.missing ? 'missing' : s.approval ?? 'none'}>
        <span className="tai-shortcut-name" title={s.name}>{s.name}</span>
        <span className="tai-chip" data-state={st.state}>{st.label}</span>
        {s.missing
          ? <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => removeShortcut(s.name)}>Remove</button>
          : <div className="locai-pill-group tai-shortcut-approval" role="radiogroup" aria-label={`${s.name} approval`}>
              {([[null, 'Not approved'], ['ask', 'Ask first'], ['free', 'Run freely']] as const).map(([v, label]) => <button key={label} type="button" role="radio" aria-checked={s.approval === v} className={`locai-pill tai-pill-tertiary${s.approval === v ? ' on' : ''}`} onClick={() => setShortcutApproval(s.name, v)}>{label}</button>)}
              <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void open(s.name)}>Open</button>
            </div>}
      </li>; })}
    </ul>}
    <p className="tai-fine">Say “run my ⟨name⟩ shortcut”. Approval is by exact name: a renamed shortcut appears as new and needs approval again. Shortcuts synced from your iPhone show up here too; actions that only work on iPhone fail with their own message.</p>
    {note && <p className="tai-fine" role="status">{note}</p>}
  </section>;
}
