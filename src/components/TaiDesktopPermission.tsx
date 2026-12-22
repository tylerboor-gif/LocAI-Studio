// ── TaiDesktopPermission.tsx (v6.8.8.11 session 2, Gate C) — "Test permission" on the Desktop Bridge's cards (Abilities › Permissions & Sources) ──
// macOS asks once per app whether LocAI Senses may control Finder, Chrome or Safari. This brings the question up when he presses, and
// says what each app answered. LocAI Senses asks the app only how many windows it has: nothing he selected or has open is read.
import { useEffect, useRef, useState } from 'react';
import { Button } from './ui';
import { DESKTOP_KIND_OF, DESKTOP_KINDS, testDesktopBridge } from '../utils/tai/senses/desktopBridge';

export function DesktopPermissionTest({ capability, test = testDesktopBridge }: { capability: string; /** tests only */ test?: typeof testDesktopBridge }) {
  const kind = DESKTOP_KINDS.find(k => DESKTOP_KIND_OF[k].capability === capability);
  const [asking, setAsking] = useState<string | null>(null), [lines, setLines] = useState<Awaited<ReturnType<typeof testDesktopBridge>> | null>(null);
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);
  if (!kind || kind === 'clipboard') return null;   // the clipboard needs no Automation permission
  const press = async () => {
    const ac = new AbortController(); run.current = ac; setLines(null);
    try { const out = await test(kind, { signal: ac.signal, onApp: setAsking }); if (!ac.signal.aborted) setLines(out); }
    catch (e) { if (!ac.signal.aborted) setLines([{ app: '', ok: false, line: (e as Error).message }]); }
    finally { if (!ac.signal.aborted) setAsking(null); }
  };
  return <div className="tai-capability-actions" data-tai-permission-test={kind}>
    <Button size="sm" variant="quiet" disabled={!!asking} onClick={() => void press()} data-tai-permission-test-run>Test permission</Button>
    {asking && <p className="ui-note" role="status" data-tai-permission-asking>Asking {asking}. If macOS asks, choose Allow.</p>}
    {lines?.map(l => <p key={l.app} className="ui-note" role={l.ok === false ? 'alert' : 'status'} data-tai-permission-result={l.ok === null ? 'not-asked' : l.ok ? 'allowed' : 'refused'}>{l.line}</p>)}
  </div>;
}
