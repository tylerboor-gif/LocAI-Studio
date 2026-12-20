// ── HandsAbilities.tsx (v6.8.8.8 session 9, Gates H1 and H2) — Abilities › This Mac: her hands in his apps ──
// Two cards. "Typing in your apps": his one pill for typing, "Ask first" (a card with exactly the text and the app) or "On
// her own" [Ty, 12-12: it starts on "Ask first"]. Reading the window in front is done when he asks; sending, deleting and
// buying are not offered in this session (scripts/tai-native/hands-acts.mjs). s10 (H4): "Pressing in your apps", the same two
// choices for pressing a button or a menu item; in this build a send or a delete has its own card, and paying is not offered. "Apps she never touches": his list [Ty,
// 12-13]: the four it starts with (Passwords, Keychain Access, System Settings, Terminal) and the ones he adds, each of
// which he can pause or take off, and the four he can put back; LocAI Senses checks the list by bundle id at every read and
// every typing. A secure or sensitive field is never read or typed in, whatever is on the list.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button, ButtonRow, Card, Field, PillGroup, Segmented, SettingRow } from './ui';
import { activityList } from '../utils/tai/activity/client';
import { NEVER_TOUCH_CARD, TYPING_PILL, PRESSING_PILL, pressingChoice, setPressingChoice, addNeverTouch, appHandsRevision, neverTouchAdded, neverTouchSeeds, neverTouchSeedsOff, removeNeverTouch, restoreNeverTouchSeeds, setNeverTouchPaused, setTypingChoice, subscribeAppHands, typingChoice, relaxChoice, setRelaxChoice, pressTrust, EARNED_STREAK, type NeverTouchApp, type TypingChoice, type RelaxKind, type PressTrust } from '../utils/tai/hands/appHands';

const TYPING_TABS: ReadonlyArray<{ id: TypingChoice; label: string }> = [{ id: 'ask', label: 'Ask first' }, { id: 'free', label: 'On her own' }];
/** The typing card's line. Pure. */
export function typingLine(c: TypingChoice): string {
  const stops = 'Move the mouse or type before she starts, or between parts of a long text, and she stops; each part goes in at once.';
  return c === 'free' ? `She types what you ask where the cursor is, then reads it back. ${stops} Never a password, a card number or a code; never in an app she never touches.`
    : `Before she types, a card shows exactly the text and the app; she types only after your yes, then reads it back. ${stops} Never a password, a card number or a code.`;
}
export function TypingPill() {
  useSyncExternalStore(subscribeAppHands, appHandsRevision, appHandsRevision);
  const c = typingChoice();
  return <Card title={TYPING_PILL} description={typingLine(c)} control={<Segmented<TypingChoice> label={TYPING_PILL} tabs={TYPING_TABS} value={c} onChange={setTypingChoice} />} data-tai-typing-pill />;
}
/** v6.8.8.8 s10 (H4): the pressing card's line, said as this build's policy (a later build may let her earn more). Pure. */
export function pressingLine(c: TypingChoice): string {
  const kinds = 'A button that sends or deletes follows its own row below; she never presses anything that pays or buys, or anything in a window with a password or payment field.';
  return c === 'free' ? `She presses the button or menu item you name, then says what is in front. ${kinds}`
    : `Before she presses, a card shows the app and exactly the button or menu item; she presses only after your yes. ${kinds}`;
}
/* v6.8.8.10 s1 (Gate B, Ty 12-19/12-20: earned autonomy). Under the pressing pill, one row each for a press that sends and
   one that deletes, his to change at once whatever the count, with what the Activity Ledger says of her presses beside
   them: done ones nothing undid, ones undone, and her run of clean presses (earned at EARNED_STREAK with nothing undone).
   The count never changes a pill. Paying or buying stays off, whatever these say. */
export function trustLine(t: PressTrust | null): string {
  if (!t) return 'Reading her presses from Activity…';
  const base = `${t.clean} clean ${t.clean === 1 ? 'press' : 'presses'} · ${t.undone} undone${t.uncertain ? ` · ${t.uncertain} uncertain` : ''}`;
  return t.earned ? `${base} · earned: ${t.streak} in a row` : `${base} · ${t.streak} in a row (earned at ${EARNED_STREAK} with none undone)`;
}
const RELAX_ROWS: ReadonlyArray<{ kind: RelaxKind; label: string; free: string; ask: string }> = [
  { kind: 'send', label: 'Sending', free: 'A button that sends is pressed on her own.', ask: 'A button that sends shows its own card first.' },
  { kind: 'delete', label: 'Deleting', free: 'A button that deletes is pressed on her own.', ask: 'A button that deletes shows its own card first.' },
];
export function PressingPill() {
  useSyncExternalStore(subscribeAppHands, appHandsRevision, appHandsRevision);
  const c = pressingChoice(), [trust, setTrust] = useState<PressTrust | null>(null);
  useEffect(() => { let live = true; activityList({ limit: 500 }).then(es => { if (live) setTrust(pressTrust(es)); }, () => { if (live) setTrust(pressTrust([])); }); return () => { live = false; }; }, [appHandsRevision()]);
  return <Card title={PRESSING_PILL} description={pressingLine(c)} control={<Segmented<TypingChoice> label={PRESSING_PILL} tabs={TYPING_TABS} value={c} onChange={setPressingChoice} />} data-tai-pressing-pill>
    <p className="tai-fine" role="status" data-tai-press-trust={trust ? `${trust.clean}/${trust.undone}/${trust.streak}` : 'reading'} data-earned={trust?.earned ? 'yes' : 'no'}>{trustLine(trust)}</p>
    {RELAX_ROWS.map(r => { const v = relaxChoice(r.kind); return <SettingRow key={r.kind} label={r.label} help={v === 'free' ? r.free : r.ask}
      control={<Segmented<TypingChoice> label={r.label} tabs={TYPING_TABS} value={v} onChange={x => setRelaxChoice(r.kind, x)} />} data-tai-relax={r.kind} />; })}
  </Card>;
}
export function NeverTouchCard() {
  useSyncExternalStore(subscribeAppHands, appHandsRevision, appHandsRevision);
  const [name, setName] = useState(''), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const seeds = neverTouchSeeds(), added = neverTouchAdded(), seedsOff = neverTouchSeedsOff();
  const item = (a: NeverTouchApp) => ({ id: a.bundleId, label: a.name, ...(a.paused ? { hint: 'Paused' } : {}), content: <>
    <p className="tai-fine">{a.paused ? `Paused: she may read and type in ${a.name}. A password or other sensitive field stays off limits.` : `She does not read or type in ${a.name}.`}</p>
    <ButtonRow>
      <Button size="sm" variant="secondary" onClick={() => setNeverTouchPaused(a.bundleId, !a.paused)} data-tai-never-touch-pause={a.bundleId}>{a.paused ? `Hold ${a.name} again` : 'Pause'}</Button>
      <Button size="sm" variant="quiet" onClick={() => removeNeverTouch(a.bundleId)} data-tai-never-touch-remove={a.bundleId}>Take {a.name} off the list</Button>
    </ButtonRow>
  </> });
  const items = [...seeds, ...added].map(item);
  const add = async () => { setBusy(true); const r = await addNeverTouch(name); setBusy(false); setNote('added' in r ? `${r.added.name} is on the list.` : r.why); if ('added' in r) setName(''); };
  return <Card title={NEVER_TOUCH_CARD} description="Your list: she does not read or type in these apps, known by the app itself, never by a window's title. Pause or take any off; a password or other sensitive field stays off limits whatever is here." data-tai-never-touch>
    <PillGroup label={NEVER_TOUCH_CARD} items={items} />
    <ButtonRow>
      <Field aria-label="An app to add" placeholder="An app's name" value={name} maxLength={80} onChange={e => setName(e.target.value)} />
      <Button onClick={() => void add()} disabled={busy || !name.trim()} data-tai-never-touch-add>Add</Button>
      {seedsOff > 0 && <Button variant="quiet" onClick={restoreNeverTouchSeeds} data-tai-never-touch-restore>Put back the four it started with</Button>}
    </ButtonRow>
    {note && <p className="tai-fine" role="status">{note}</p>}
  </Card>;
}
