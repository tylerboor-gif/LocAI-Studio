import { NativeHandsRehearsal } from './NativeHandsRehearsal';
import { useEffect, useRef, useState } from 'react';
import { Button, ButtonRow, Disclosure, Field, Select, SettingRow, Surface, SurfaceHead, Toggle } from './ui';
import { nativeInvoke } from '../utils/tai/nativeClient';
import { inspectWindow, invalidateWindowObservations, type WindowObservation } from '../utils/tai/hands/observation';

/** One explicit owner read. Raw window text lives only in this mounted view. */
export function HandsWindowInspection() {
  const [windows, setWindows] = useState<Array<{ id: string; label: string; title?: string; applicationBundleId?: string }>>([]);
  const [target, setTarget] = useState(''), [ocr, setOCR] = useState(false);
  const [question, setQuestion] = useState('What is in this window?'), [imagesAvailable, setImagesAvailable] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [observation, setObservation] = useState<WindowObservation | null>(null);
  const active = useRef<AbortController | null>(null), generation = useRef(0);
  function clear() {
    generation.current++; active.current?.abort(); active.current = null;
    setBusy(false); setObservation(null);
    return invalidateWindowObservations().catch(() => {});
  }
  useEffect(() => {
    const hide = () => { if (document.hidden) clear(); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); generation.current++; active.current?.abort(); void invalidateWindowObservations().catch(() => {}); };
  }, []);
  async function refresh() {
    clear(); setError('');
    const gen = generation.current;
    try {
      const { result } = await nativeInvoke<{ targets: Array<{ kind: string; id: string; label: string; title?: string; applicationBundleId?: string }> }>('senses', 'imageSource', 'targets', {}, { deadlineMs: 8000 });
      if (gen !== generation.current) return;
      const status = await nativeInvoke<{ imageProfile: boolean; appleModelAvailable: boolean }>('senses', 'hands', 'availability');
      if (gen !== generation.current) return;
      setImagesAvailable(status.result.imageProfile && status.result.appleModelAvailable);
      setWindows(result.targets.filter(w => w.kind === 'window')); setTarget('');
    } catch (e) { if (gen === generation.current) setError((e as Error).message); }
  }
  async function inspect(interpret = false) {
    const discarded = clear(); setError(''); const gen = generation.current;
    const controller = new AbortController(); active.current = controller; setBusy(true);
    const taskId = `inspect-${crypto.randomUUID()}`;
    try {
      await discarded; controller.signal.throwIfAborted();
      const selected=windows.find(w=>w.id===target);
      const result = await inspectWindow({ ...(selected?.title?{expectedWindowTitle:selected.title}:{}),...(selected?.applicationBundleId?{applicationBundleId:selected.applicationBundleId}:{}),target, taskId, taskRevision: 0, includeOCR: interpret || ocr, ...(interpret ? { interpret: true, question } : {}) }, controller.signal);
      if (gen !== generation.current) return;
      setObservation(result);

    } catch (e) { if (gen === generation.current && !controller.signal.aborted) setError((e as Error).message); }
    finally { if (gen === generation.current) { active.current = null; setBusy(false); } }
  }
  return <Surface level={2} as="article" data-hands-window-inspection>
    <SurfaceHead level={4} title="Inspect one window" help="Read controls in a window you choose. Optional text recognition captures that window once. Everything stays on this Mac." />
    <SettingRow label="Window" help="Refresh to see windows currently on screen." control={<Select label="Window to inspect" width="md" value={target} onChange={v => { clear(); setTarget(v); }} options={[{ value: '', label: 'Choose a window' }, ...windows.map(w => ({ value: w.id, label: w.label }))]} />} />
    <SettingRow label="Read text from pixels" help="Includes one screen capture. Sensitive fields or an incomplete control tree prevent capture." control={<Toggle checked={ocr} onChange={v => { clear(); setOCR(v); }} label="Read text from pixels" />} />
    <SettingRow label="Question for TAI" help="Capture this window once and ask the on-device Apple model. Window contents cannot authorize actions." htmlFor="hands-inspect-question" control={<Field id="hands-inspect-question" width="md" maxLength={500} value={question} disabled={busy} onChange={e => setQuestion(e.target.value)} />} />
    <ButtonRow><Button size="sm" variant="quiet" onClick={() => void refresh()} disabled={busy}>Refresh windows</Button><Button size="sm" variant="primary" onClick={() => void inspect()} disabled={!target || busy}>{busy ? 'Inspecting…' : 'Inspect window'}</Button><Button size="sm" title={imagesAvailable ? "Capture this selected window for the local Apple model" : "Requires the native Apple image adapter and a ready on-device model"} onClick={() => void inspect(true)} disabled={!target || busy || !imagesAvailable || !question.trim()}>Capture & ask TAI</Button><Button size="sm" variant="danger" onClick={clear} disabled={!busy && !observation}>Stop & discard</Button></ButtonRow>
    <NativeHandsRehearsal target={target} />
    {error && <p className="ui-alert" role="alert">{error}</p>}
    {observation && <div aria-live="polite">
      <p className="ui-note">{observation.application.name} · {observation.window.title} · {observation.controls.length} controls · {observation.ocr.length} text lines. Captured {new Date(observation.capturedAt).toLocaleTimeString()}. This is a read-only snapshot; inspect again before any action.</p>
      {(observation.sensitiveOmitted || observation.truncated) && <p className="ui-note">{observation.sensitiveOmitted ? 'Sensitive controls were omitted. ' : ''}{observation.truncated ? 'The control tree exceeded the read limit. ' : ''}This view is incomplete.</p>}
      {observation.interpretation && <Surface level={2}><SurfaceHead level={4} title="TAI’s reading" help={`Apple on-device · ${(observation.interpretation.inferenceMs / 1000).toFixed(1)} s · image token usage unknown`} /><p>{observation.interpretation.text}</p></Surface>}
      <Disclosure title="Controls and text"><ul>{observation.controls.filter(c => c.label || c.description || c.value).map(c => <li key={c.id}><strong>{c.label || c.description || c.role}</strong> · {c.role}{c.value !== undefined ? ` · ${c.value}` : ''}{!c.enabled ? ' · unavailable' : ''}</li>)}</ul>{observation.ocr.length > 0 && <ul aria-label="Recognized text">{observation.ocr.map((line, i) => <li key={i}>{line.text}</li>)}</ul>}</Disclosure>
    </div>}
  </Surface>;
}
