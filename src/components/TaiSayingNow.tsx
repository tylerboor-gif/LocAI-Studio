// ── TaiSayingNow.tsx (v6.8.7.3 D4) — what TIA is saying for an automation, with Stop ───────────────────────────────────
// Mounted once by the app shell, so it shows on every page whether or not a conversation is open. Nothing while TIA is
// not saying anything. Stop (or Ctrl+Alt+.) cuts the sentence; nothing of it plays later.
import { useSyncExternalStore } from 'react';
import { Button, Surface } from './ui';
import { sayingNow, stopSaying, subscribeSaying } from '../utils/tai/triggers/sayAloud';
import { FIRST_LIGHT_SAY } from '../utils/firstLight';

export function TaiSayingNow() {
  const s = useSyncExternalStore(subscribeSaying, sayingNow, sayingNow);
  if (!s || s.id === FIRST_LIGHT_SAY) return null;   // First Light shows its own line, with its own Stop
  return <Surface as="aside" level={1} className="tai-saying-now" data-tai-saying={s.id} aria-label="TIA is speaking an automation">
    <p role="status"><strong>TIA is saying</strong> “{s.text}” <small>· {s.name}</small></p>
    <Button variant="danger" size="sm" data-tai-saying-stop title="Stop · Ctrl+Alt+." onClick={() => stopSaying()}>Stop</Button>
  </Surface>;
}
