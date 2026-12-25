// ── pocket/Pair.tsx (v6.8.8.14 session 1, Gate A2) — getting here: onto the Home Screen, then three words ──
import { useEffect, useRef, useState } from 'react';
import { abortPairing, beginPairing, cleanCode, finishPairing, PairError } from './pairing';
import type { PocketDevice } from './deviceKey';
import { Hers, Icon } from './parts';

/** In Safari itself. Nothing is made or stored here: the Home Screen app would not have it. */
export function InstallGuide({ ios, onAnyway }: { ios: boolean; onAnyway: () => void }) {
  return <section className="view pair" data-view="install"><div className="body">
    <Hers>Put me on your Home Screen first.</Hers>
    <p>There I have my own app and my own key. Safari would keep them in a different place, so pairing starts there.</p>
    <ol className="steps">
      <li><Icon name="share" /><span>Tap <b>Share</b> in Safari’s bar.</span></li>
      <li><Icon name="plus" /><span>Tap <b>Add to Home Screen</b>, with <b>Open as Web App</b> on. Then <b>Add</b>.</span></li>
      <li><Icon name="phone" /><span>Open <b>TIA</b> from your Home Screen to pair.</span></li>
    </ol>
    {!ios && <button type="button" className="quiet" onClick={onAnyway}>Pair in browser anyway (for desktop testing)</button>}
  </div></section>;
}

type Stage = { at: 'code'; error?: string; warn?: boolean } | { at: 'words'; device: PocketDevice };
export function PairScreen({ pending, notice, onPaired, onStage }: { pending: PocketDevice | null; notice?: string | null; onPaired: (d: PocketDevice) => void; onStage?: (s: Stage['at']) => void }) {
  const [stage, setStage] = useState<Stage>(pending ? { at: 'words', device: pending } : { at: 'code', ...(notice ? { error: notice } : {}) }), [code, setCode] = useState(''), [name, setName] = useState('iPhone'), [busy, setBusy] = useState(false);
  useEffect(() => { onStage?.(stage.at); }, [stage.at, onStage]);
  const waiting = stage.at === 'words' ? stage.device : null, poll = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!waiting) return; const ac = poll.current = new AbortController();
    void finishPairing(waiting, { signal: ac.signal }).then(d => { if (!ac.signal.aborted) onPaired(d); }, (e: unknown) => { if (!ac.signal.aborted) setStage({ at: 'code', warn: true, error: e instanceof Error ? e.message : String(e) }); });
    return () => ac.abort();
  }, [waiting, onPaired]);
  async function begin(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { const d = await beginPairing(code, name.trim().slice(0, 40) || 'iPhone'); setCode(''); setStage({ at: 'words', device: d }); }
    catch (x) { setStage({ at: 'code', error: x instanceof PairError ? x.message : `This phone could not make its key: ${String((x as Error)?.message ?? x).slice(0, 160)}` }); } finally { setBusy(false); }
  }
  /** Whatever stood between them, nothing of this pairing stays, and he is back where it starts, told why. */
  async function different() {
    if (!waiting) return; poll.current?.abort(); setBusy(true);   // nothing that answers from here on can pair it
    const r = await abortPairing(waiting).catch((e: unknown) => String((e as Error)?.message ?? e)), kept = typeof r === 'string', told = kept || r.told;
    setBusy(false); setStage({ at: 'code', warn: true, error: `Stopped. This phone was not paired${kept ? `, but the key it made could not be deleted here: ${r} It opens nothing.` : ', and the key it made is deleted.'}${told ? '' : ' Your Mac could not be told: if it still asks about these words, press “They differ” there, and if it lists this phone, remove it.'} Different words mean something stood between this phone and your Mac, or a mistyped code. Start a new code on your Mac.` });
  }
  if (stage.at === 'words') return <section className="view pair" data-view="words"><div className="body">
    <Hers>Same three words on your Mac?</Hers>
    <div className="words" role="group" aria-label={`The three words are ${stage.device.words?.join(', ')}`}>{stage.device.words?.map(w => <span key={w}>{w}</span>)}</div>
    <p role="status">If they match, press <b>They match</b> on your Mac, in TIA › Settings › System &amp; Remote. This phone is waiting for that.</p>
    <button type="button" className="act alt" disabled={busy} onClick={() => void different()}>They’re different</button>
  </div></section>;
  return <section className="view pair" data-view="pair"><form className="body" onSubmit={e => void begin(e)}>
    <Hers>Let’s find home.</Hers>
    {stage.error ? <p className={stage.warn ? 'warning' : 'error'} role="alert">{stage.warn && <Icon name="warn" />}<span>{stage.error}</span></p> : null}
    <p>On your Mac, open TIA › Settings › System &amp; Remote and press <b>Pair a phone</b>. Type the code it shows.</p>
    <label className="field"><span>Code from your Mac</span><input value={code} onChange={e => setCode(cleanCode(e.target.value))} autoCapitalize="characters" autoCorrect="off" autoComplete="one-time-code" spellCheck={false} inputMode="text" enterKeyHint="go" placeholder="8 characters" maxLength={12} /></label>
    <label className="field"><span>What your Mac calls this phone</span><input value={name} onChange={e => setName(e.target.value)} maxLength={40} autoComplete="off" enterKeyHint="go" /></label>
    <button type="submit" className="act" disabled={busy || cleanCode(code).length !== 8}>{busy ? 'Asking your Mac…' : 'Pair'}</button>
  </form></section>;
}
