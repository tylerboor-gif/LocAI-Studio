/**
 * v6.8.6 Gate D — TAI's Shortcuts panel (Test Lab rail). The owner's "TAI" Shortcuts folder: its status, the two
 * reserved brain shortcuts (shown as brains, not tools), and every other shortcut with its approval: Not approved
 * (the start), Ask first or Run freely. A shortcut that left the folder is Missing until it returns or is removed.
 * Approvals are by exact name, so a renamed shortcut is new and unapproved. Opening the panel checks the folder; the run
 * path enforces approval again at execution, so this panel is the owner's choice, not the lock.
 *
 * v6.8.6.2 Gate C — tool cards. When the owner approves a shortcut (or later, from its row), three questions — what it
 * takes in, what it gives back, what it does to the world — plus an optional one-line description (the model-facing tool
 * description) and an optional verify-with shortcut become its tool card, stored with the approval (same exact-name key).
 * The effect sets its policy: reads run once approved, creates follow Ask first / Run freely, sends and deletes ask every
 * time, spending is listed but cannot run in this build. A shortcut approved before tool cards shows "Add tool details"
 * and asks every time until its card is complete. Shortcut contents are never read.
 */
import { useState, useSyncExternalStore } from 'react';
import { DetailPill, Segmented, Select } from './ui';
import { loadShortcutPrefs, setShortcutApproval, removeShortcut, subscribeShortcutPrefs, shortcutPrefsRevision, setShortcutToolCard, type ShortcutApproval, type ShortcutToolCard, type KnownShortcut } from '../utils/tai/shortcutPrefs';
import { discoverTaiShortcuts, type DiscoverySummary } from '../utils/tai/ownerShortcuts';
import { LANE_SHORTCUTS, NOTES_SHORTCUT, READ_NOTE_SHORTCUT, RESERVED_RECIPES, openShortcut } from '../utils/tai/senses/shortcuts';

const STATE: Record<'none' | ShortcutApproval | 'missing', { label: string; state: string }> = {
  none: { label: 'Discovered · not approved', state: 'unknown' }, ask: { label: 'Approved · confirm each run', state: 'ask' }, free: { label: 'Runs freely', state: 'ready' }, missing: { label: 'Missing', state: 'missing' },
};
/** v6.8.8.7 s5 (F8): his "Run freely" from this build on (shortcutPrefs.ts); an older one reads as approved. */
const chosenFreely = (s: KnownShortcut) => s.approval === 'free' && Number.isFinite(s.freelyAt);
/** F8: the one line under a "Run freely" shortcut: what it does without asking, bounded by its tool card. */
export function freelyLine(s: Pick<KnownShortcut, 'card'>): string {
  const bound = !s.card ? 'Until you add its tool details, it still asks every time.' : s.card.effect === 'read' || s.card.effect === 'create' ? 'It runs when you ask, without a question.' : 'It sends, deletes or spends, so it still asks every time.';
  return `${bound} LocAI cannot see edits to a shortcut: if you change what it does, choose again.`;
}

type CardDraft = Omit<ShortcutToolCard, 'at'>;
export const TOOL_CARD_QUESTIONS = Object.freeze({
  input: { q: 'What does it take in?', options: [['none', 'None'], ['text', 'Text'], ['file', 'A file'], ['other', 'Other']] as const },
  output: { q: 'What does it give back?', options: [['text', 'Text'], ['file', 'A file'], ['nothing', 'Nothing'], ['not-sure', 'Not sure']] as const },
  effect: { q: 'What does it do to the world?', options: [['read', 'Only looks something up'], ['create', 'Creates something'], ['send', 'Sends something to someone'], ['delete', 'Deletes something'], ['spend', 'Spends money']] as const },
});
export const EFFECT_CHIP: Record<ShortcutToolCard['effect'], { label: string; note: string }> = {
  read: { label: 'Looks up', note: 'Runs once approved.' },
  create: { label: 'Creates', note: 'Follows Ask first or Run freely.' },
  send: { label: 'Sends', note: 'Asks every time.' },
  delete: { label: 'Deletes', note: 'Asks every time.' },
  spend: { label: 'Spends · cannot run', note: 'Listed, but it cannot run in this build: spending arrives in a later build.' },
};

/** The tool-card questions for one shortcut, inside its own row (no orphaned text). */
export function TaiToolCardEditor({ shortcut, others, onDone }: { shortcut: KnownShortcut; others: readonly KnownShortcut[]; onDone: () => void }) {
  const [d, setD] = useState<CardDraft>(() => shortcut.card ? { input: shortcut.card.input, output: shortcut.card.output, effect: shortcut.card.effect, ...(shortcut.card.inputFileType ? { inputFileType: shortcut.card.inputFileType } : {}), ...(shortcut.card.description ? { description: shortcut.card.description } : {}), ...(shortcut.card.verifyWith ? { verifyWith: shortcut.card.verifyWith } : {}) } : { input: 'none', output: 'text', effect: 'read' });
  const verifiers = others.filter(o => o.name !== shortcut.name && o.approval && !o.missing && o.card?.effect === 'read');
  const group = <K extends 'input' | 'output' | 'effect'>(key: K) => <div className="tai-toolcard-q" role="radiogroup" aria-label={`${shortcut.name}: ${TOOL_CARD_QUESTIONS[key].q}`} data-tai-toolcard-q={key}>
    <span className="tai-toolcard-label">{TOOL_CARD_QUESTIONS[key].q}</span>
    <div className="locai-pill-group">{TOOL_CARD_QUESTIONS[key].options.map(([v, label]) => <button key={v} type="button" role="radio" aria-checked={d[key] === v} className={`locai-pill tai-pill-tertiary${d[key] === v ? ' on' : ''}`} onClick={() => setD(x => ({ ...x, [key]: v }))}>{label}</button>)}</div>
  </div>;
  const save = () => { if (setShortcutToolCard(shortcut.name, { ...d, ...(d.input === 'file' ? {} : { inputFileType: undefined }) })) onDone(); };
  return <div className="tai-toolcard" role="group" aria-label={`Tool details for ${shortcut.name}`} data-tai-toolcard={shortcut.name}>
    {group('input')}
    {d.input === 'file' && <label className="tai-toolcard-field"><span className="tai-toolcard-label">File type (optional)</span><input type="text" maxLength={40} value={d.inputFileType ?? ''} placeholder="for example PDF" onChange={e => setD(x => ({ ...x, inputFileType: e.target.value || undefined }))} /></label>}
    {group('output')}
    {group('effect')}
    {d.effect === 'spend' && <p className="tai-toolcard-note" data-tai-toolcard-spend>{EFFECT_CHIP.spend.note}</p>}
    <label className="tai-toolcard-field"><span className="tai-toolcard-label">One line for TIA (optional)</span><input type="text" maxLength={200} value={d.description ?? ''} placeholder="What it does, in a few words" onChange={e => setD(x => ({ ...x, description: e.target.value || undefined }))} /></label>
    {d.effect !== 'read' && d.effect !== 'spend' && <div className="tai-toolcard-field"><span className="tai-toolcard-label">Check it with (optional)</span>
      <Select label="Check it with" value={d.verifyWith?.shortcut ?? ''} disabled={!verifiers.length} title={verifiers.length ? undefined : 'Needs another approved shortcut whose tool details say it only looks something up'}
        options={[{ value: '', label: verifiers.length ? 'No check' : 'No read shortcut to check with yet' }, ...verifiers.map(v => ({ value: v.name, label: v.name }))]}
        onChange={v => setD(x => ({ ...x, verifyWith: v ? { shortcut: v, expect: x.verifyWith?.expect ?? 'non-empty' } : undefined }))} />
      {d.verifyWith && <Segmented label="What the check expects" value={d.verifyWith.expect} tabs={[{ id: 'non-empty', label: 'Returns something' }, { id: 'contains-input', label: 'Contains what was sent' }, { id: 'equals-input', label: 'Equals what was sent' }]}
        onChange={v => setD(x => ({ ...x, verifyWith: { shortcut: x.verifyWith!.shortcut, expect: v } }))} />}
    </div>}
    <div className="tai-toolcard-actions"><button type="button" className="locai-pill tai-pill-primary" onClick={save}>Save tool details</button><button type="button" className="locai-pill tai-pill-tertiary" onClick={onDone}>Cancel</button></div>
  </div>;
}

export function TaiShortcutsPanel() {
  useSyncExternalStore(subscribeShortcutPrefs, shortcutPrefsRevision);
  const doc = loadShortcutPrefs();
  const [busy, setBusy] = useState(false), [last, setLast] = useState<DiscoverySummary | null>(null), [note, setNote] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  // Approving a shortcut that has no tool card asks the three questions right there.
  const approve = (s: KnownShortcut, v: ShortcutApproval | null) => { setShortcutApproval(s.name, v); if (v && !s.card) setEditing(s.name); };
  const refresh = async () => { setBusy(true); setLast(await discoverTaiShortcuts()); setBusy(false); };
  // Rendering reads nothing (the panel lives in the rail): the folder is checked on Refresh, or when TIA is asked to run one.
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
    {(last?.folderMissing ?? doc.folderMissing) && <p className="tai-fine">Make a folder named TAI in the Shortcuts app and put the shortcuts TIA may use in it.</p>}
    <ul className="tai-shortcut-list" aria-label="TIA’s reserved shortcuts">
      {([...(Object.entries(LANE_SHORTCUTS) as Array<[string, string]>).map(([lane, name]) => ({ name, key: lane, role: lane === 'macgpt' ? 'MacGPT brain' : lane === 'cloud-pro' ? 'Cloud Pro brain' : 'Apple Cloud brain' })),
        { name: NOTES_SHORTCUT, key: 'notes', role: 'Saves to Apple Notes' }, { name: READ_NOTE_SHORTCUT, key: 'read-note', role: 'Checks saved notes' }]).map(r => {
        // Gate S R1 (UX-02, NOTES-01): installed, missing or not checked, from the last listing; never shown as working unchecked.
        const present = doc.reservedPresent?.[r.name], st = present === true ? { label: 'Installed', state: 'ready' } : present === false ? { label: 'Missing', state: 'missing' } : { label: 'Not checked', state: 'unknown' };
        const recipe = RESERVED_RECIPES[r.name];
        return <li key={r.name} className="tai-shortcut-row tai-shortcut-reserved" data-tai-shortcut-reserved={r.key} data-present={present === undefined ? 'unknown' : String(present)} {...(r.key === 'notes' || r.key === 'read-note' ? { 'data-tai-shortcut-lane': r.key } : { 'data-tai-shortcut-brain': r.key })}>
          <span className="tai-shortcut-name" title={r.name}>{r.name}</span>
          <span className="tai-shortcut-role tai-fine">{r.role}</span>
          <span className="tai-chip" data-state={st.state}>{st.label}</span>
          {present === false && recipe && <DetailPill title="How to make it" className="tai-shortcut-recipe" data-tai-shortcut-recipe={r.key}>
            <p className="tai-fine">In the Shortcuts app, in your TAI folder, make a shortcut named exactly “{r.name}”:</p>
            <ol className="tai-fine">{recipe.map(x => <li key={x}>{x}</li>)}</ol>
            <p className="tai-fine">Then click Refresh here. LocAI does not create shortcuts for you, and nothing is saved until it is there.</p>
            <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void open()}>Open Shortcuts</button></DetailPill>}
        </li>; })}
    </ul>
    {doc.shortcuts.length === 0 ? <p className="tai-fine">No other shortcuts in your TAI folder yet.</p> : <ul className="tai-shortcut-list" aria-label="Your shortcuts">
      {doc.shortcuts.map(s => { const st = STATE[s.missing ? 'missing' : s.approval === 'free' && !chosenFreely(s) ? 'ask' : s.approval ?? 'none']; return <li key={s.name} className="tai-shortcut-row" data-tai-shortcut={s.name} data-approval={s.missing ? 'missing' : s.approval ?? 'none'}>
        <span className="tai-shortcut-name" title={s.name}>{s.name}</span>
        <span className="tai-chip" data-state={st.state}>{st.label}</span>
        {s.missing
          ? <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => removeShortcut(s.name)}>Remove</button>
          : <div className="locai-pill-group tai-shortcut-approval" role="radiogroup" aria-label={`${s.name} approval`}>
              {/* v6.8.8.7 s5 (F8, Ty 12-08): "Run freely" again, as his standing consent bounded by the tool card's effect; an older "Run freely" (before this build) reads as approved until he chooses it again. */}
              {([[null, 'Not approved'], ['ask', 'Approved · confirm each run'], ['free', 'Run freely']] as const).map(([v, label]) => { const on = v === 'free' ? chosenFreely(s) : v === 'ask' ? !!s.approval && !chosenFreely(s) : s.approval === v; return <button key={label} type="button" role="radio" aria-checked={on} data-tai-shortcut-choice={v ?? 'none'} className={`locai-pill tai-pill-tertiary${on ? ' on' : ''}`} onClick={() => approve(s, v)}>{label}</button>; })}
              <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void open(s.name)}>Open</button>
            </div>}
        {!s.missing && s.approval && (s.card
          ? <button type="button" className="tai-chip tai-toolcard-chip" data-effect={s.card.effect} data-tai-toolcard-effect={s.card.effect} title={`${EFFECT_CHIP[s.card.effect].note} Edit tool details`} onClick={() => setEditing(editing === s.name ? null : s.name)}>{EFFECT_CHIP[s.card.effect].label}</button>
          : editing !== s.name && <button type="button" className="locai-pill" data-tai-add-tool-details={s.name} title="Until you add them, TIA asks before every run" onClick={() => setEditing(s.name)}>Add tool details</button>)}
        {!s.missing && chosenFreely(s) && <p className="tai-fine tai-shortcut-freely" data-tai-shortcut-freely={s.name}>{freelyLine(s)}</p>}
        {editing === s.name && !s.missing && <TaiToolCardEditor shortcut={s} others={doc.shortcuts} onDone={() => setEditing(null)} />}
      </li>; })}
    </ul>}
    <p className="tai-fine">Say “run my ⟨name⟩ shortcut”. Approval is by exact name: a renamed shortcut appears as new and needs approval again. Shortcuts synced from your iPhone show up here too; actions that only work on iPhone fail with their own message.</p>
    {note && <p className="tai-fine" role="status">{note}</p>}
  </section>;
}
