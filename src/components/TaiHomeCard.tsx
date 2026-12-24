// ── TaiHomeCard.tsx (v6.8.8.13 session 3, Gate A2) — TIA with LocAI closed: his switch, and what is true now ──
// Settings › System & Remote. The launcher keeps the switch and says who has TIA (scripts/tai-home/service.mjs). While he reads this, his
// open window has her; what the card adds is what happens when he closes it, and why it did not work last time.
import { useCallback, useEffect, useState } from 'react';
import { Badge, Card, CardGrid, Toggle } from './ui';
import { homeStatus, setHomeMode, type HomeStatus } from '../utils/tai/home/windowHold';

/** One honest sentence about now, from the launcher's status. Pure. */
export function homeLine(s: HomeStatus | null): string {
  if (!s) return 'LocAI’s launcher did not say. She runs in this window either way.';
  if (s.mode === 'off') return 'Off: when you close LocAI, her reminders, timers and automations stop until you open it again.';
  if (!s.startsHere) return 'This works on a Mac. Here she runs only while LocAI is open.';
  if (s.last?.code === 'locked') return 'Another copy of LocAI has her in the background, so this one leaves her there.';
  if (s.last) return `The last time LocAI closed, she could not start: ${s.last.why}`;
  return s.holder === 'window' ? 'She is in this window now. Close LocAI and she carries on by herself within half a minute, on this Mac.' : 'She is running by herself, with no window.';
}
export function TaiHomeCard() {
  const [s, setS] = useState<HomeStatus | null>(null), [read, setRead] = useState(false), [busy, setBusy] = useState(false);
  const look = useCallback(async () => { setS(await homeStatus()); setRead(true); }, []);
  useEffect(() => { void look(); }, [look]);
  const change = async (on: boolean) => { setBusy(true); const next = await setHomeMode(on ? 'auto' : 'off'); if (next) setS(next); else await look(); setBusy(false); };
  const on = s?.mode === 'auto';
  return <CardGrid>
    <Card data-tai-home={s?.holder ?? 'unknown'} title="Keep going when LocAI is closed" status={<Badge tone={s?.last && on ? 'warn' : 'neutral'}>{!read ? 'Checking' : on ? 'On' : s ? 'Off' : 'Unknown'}</Badge>}
      control={<Toggle checked={on} disabled={!s || busy} onChange={v => void change(v)} label="Keep going when LocAI is closed" showState={false} />}
      description="Her reminders, timers, automations and speaking up go on with every LocAI window closed, as long as the launcher runs. Plugged in, the Mac stays awake for her; the screen still sleeps. She opens no microphone, and anything that needs your yes waits for a window."
      foot={read ? homeLine(s) : 'Asking the launcher.'} />
  </CardGrid>;
}
