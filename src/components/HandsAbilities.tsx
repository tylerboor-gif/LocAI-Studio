// ── HandsAbilities.tsx (v6.8.8.8 session 9, Gates H1 and H2) — Abilities › This Mac: her hands in his apps ──
// Two cards. "Typing in your apps": his one pill for typing, "Ask first" (a card with exactly the text and the app) or "On
// her own" [Ty, 12-12: it starts on "Ask first"]. Reading the window in front is done when he asks; sending, deleting and
// buying are not offered in this session (scripts/tai-native/hands-acts.mjs). "Apps she never touches": the four she
// never touches whatever the list says (Passwords, Keychain Access, System Settings, Terminal) and the ones he adds and
// removes; LocAI Senses checks the list by bundle id at every read and every typing.
import { useState, useSyncExternalStore } from 'react';
import { Button, ButtonRow, Card, Field, PillGroup, Segmented } from './ui';
import { NEVER_TOUCH_CARD, TYPING_PILL, addNeverTouch, appHandsRevision, neverTouchAdded, neverTouchSeeds, removeNeverTouch, setTypingChoice, subscribeAppHands, typingChoice, type TypingChoice } from '../utils/tai/hands/appHands';

const TYPING_TABS: ReadonlyArray<{ id: TypingChoice; label: string }> = [{ id: 'ask', label: 'Ask first' }, { id: 'free', label: 'On her own' }];
/** The typing card's line. Pure. */
export function typingLine(c: TypingChoice): string {
  return c === 'free' ? 'She types what you ask where the cursor is, then reads it back. Never a password, a card number or a code; never in an app she never touches.'
    : 'Before she types, a card shows exactly the text and the app; she types only after your yes, then reads it back. Never a password, a card number or a code.';
}
export function TypingPill() {
  useSyncExternalStore(subscribeAppHands, appHandsRevision, appHandsRevision);
  const c = typingChoice();
  return <Card title={TYPING_PILL} description={typingLine(c)} control={<Segmented<TypingChoice> label={TYPING_PILL} tabs={TYPING_TABS} value={c} onChange={setTypingChoice} />} data-tai-typing-pill />;
}
export function NeverTouchCard() {
  useSyncExternalStore(subscribeAppHands, appHandsRevision, appHandsRevision);
  const [name, setName] = useState(''), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const seeds = neverTouchSeeds(), added = neverTouchAdded();
  const items = [
    ...seeds.map(a => ({ id: a.bundleId, label: a.name, hint: 'Always', content: <p className="tai-fine">She never reads or touches {a.name}, whatever this list says.</p> })),
    ...added.map(a => ({ id: a.bundleId, label: a.name, content: <Button size="sm" onClick={() => removeNeverTouch(a.bundleId)} data-tai-never-touch-remove={a.bundleId}>Take {a.name} off the list</Button> })),
  ];
  const add = async () => { setBusy(true); const r = await addNeverTouch(name); setBusy(false); setNote('added' in r ? `${r.added.name} is on the list.` : r.why); if ('added' in r) setName(''); };
  return <Card title={NEVER_TOUCH_CARD} description="She does not read or type in these apps, by the app itself, never by a window's title." data-tai-never-touch>
    <PillGroup label={NEVER_TOUCH_CARD} items={items} />
    <ButtonRow>
      <Field aria-label="An app to add" placeholder="An app's name" value={name} maxLength={80} onChange={e => setName(e.target.value)} />
      <Button onClick={() => void add()} disabled={busy || !name.trim()} data-tai-never-touch-add>Add</Button>
    </ButtonRow>
    {note && <p className="tai-fine" role="status">{note}</p>}
  </Card>;
}
