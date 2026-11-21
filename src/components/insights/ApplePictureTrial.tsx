// ── ApplePictureTrial (v6.8.7.4 D1.10) — "Try Apple on a picture", a trial in the Workbench ──
// Ty picks one of five built-in test pictures (the probe's own synthetic ones) or drops a PNG/JPEG, types a question and
// presses Ask. Apple's on-device model answers through LocAI Senses on this Mac (`appleModel.respondImage`). A trial only:
// TAI's conversations still send pictures to Qwen, and nothing here is stored or added to Activity.
// v6.8.8 P0 (Ty, 2026-11-20): any PNG or JPEG is taken; one larger than Apple takes is made smaller here, and the panel
// says so. The single-look side-by-side became a table of the last eight desk looks (PictureCompare.tsx).
import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent } from 'react';
import { lastLook, lastLookVersion, subscribeLastLook } from '../../utils/tai/senses/lastLook';
import { Button, ButtonRow, Readout, ReadoutGrid, Segmented, Surface, SurfaceHead, TextArea } from '../ui';
import { askApplePictureAnySize, BUILT_IN_PICTURES, fittedFromDataUri, readDroppedPicture, type ApplePictureOutcome, type PictureImage } from '../../utils/tai/bench/applePicture';
import { PictureCompare } from './PictureCompare';

const DROPPED = 'dropped', LOOK = 'last-look';
/* v6.8.8 K2 (item 8b): the picture picker is the shared Segmented control in its one-line `fill` form, as the Apple Cloud
   card uses (TaiCloudLanes.tsx). Cause: it was a caret dropdown (the shared Select), against Ty's rule. Seven choices share
   one line, so each has a short name here; the preview's description keeps the full one. */
const SHORT: Readonly<Record<string, string>> = { [LOOK]: 'Last look', 'red-circle': 'Circle', 'blue-square': 'Square', 'word-locai': 'Word', 'three-triangles': 'Triangles', 'arrow-left': 'Arrow', [DROPPED]: 'Yours' };
const seconds = (ms: number) => (ms / 1000).toFixed(1);

export function ApplePictureTrial() {
  const [choice, setChoice] = useState<string>(BUILT_IN_PICTURES[0].id);
  const [dropped, setDropped] = useState<{ image: PictureImage; name: string; scaled: boolean } | null>(null);
  const [question, setQuestion] = useState(BUILT_IN_PICTURES[0].question);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ApplePictureOutcome | null>(null);
  const [dragging, setDragging] = useState(false);
  const file = useRef<HTMLInputElement | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  // Checkpoint A (C8): the last desk look's picture, kept in this page only (senses/lastLook.ts).
  useSyncExternalStore(subscribeLastLook, lastLookVersion, lastLookVersion);
  const look = lastLook();
  const [lookImage, setLookImage] = useState<{ at: number; image: PictureImage; scaled: boolean } | null>(null);
  useEffect(() => {
    if (!look) return;   // a look that is gone leaves a stale entry; `image` below checks it is this look's
    let live = true;
    void fittedFromDataUri(look.dataUri).then(r => { if (live) setLookImage(r ? { at: look.at, image: r.image, scaled: r.scaled } : null); });
    return () => { live = false; };
  }, [look]);
  const builtIn = BUILT_IN_PICTURES.find(p => p.id === choice) ?? null;
  const image: PictureImage | null = choice === LOOK ? (look && lookImage?.at === look.at ? lookImage.image : null) : choice === DROPPED ? dropped?.image ?? null : builtIn?.image ?? null;
  const preview = choice === LOOK ? look?.dataUri ?? null : choice === DROPPED ? (dropped ? `data:${dropped.image.mime};base64,${dropped.image.base64}` : null) : builtIn?.dataUrl ?? null;
  const options = [...(look ? [{ id: LOOK, label: SHORT[LOOK]! }] : []), ...BUILT_IN_PICTURES.map(p => ({ id: p.id, label: SHORT[p.id] ?? p.label })), ...(dropped ? [{ id: DROPPED, label: SHORT[DROPPED]! }] : [])];

  const choose = (id: string) => {
    setChoice(id); setOutcome(null);
    const p = BUILT_IN_PICTURES.find(x => x.id === id);
    if (p) setQuestion(p.question);
    if (id === LOOK && look) setQuestion(look.question);   // the same question Ty asked Qwen
  };
  const take = async (f: File | undefined | null) => {
    if (!f) return;
    const r = await readDroppedPicture(f);
    if ('problem' in r) { setProblem(r.problem); return; }
    setProblem(null); setOutcome(null); setDropped({ image: r.image, name: f.name, scaled: r.scaled }); setChoice(DROPPED);
  };
  const onDrop = (e: DragEvent<HTMLElement>) => { e.preventDefault(); setDragging(false); void take(e.dataTransfer?.files?.[0]); };
  const ask = async () => {
    if (!image || !question.trim()) return;
    abort.current?.abort(); const ac = new AbortController(); abort.current = ac;
    setBusy(true); setOutcome(null);
    const o = await askApplePictureAnySize(question.trim(), image, ac.signal);
    if (!ac.signal.aborted || !o.ok) setOutcome(o);
    setBusy(false);
  };

  return (
    <Surface data-wb-picture>
      <SurfaceHead title="Try Apple on a picture" help="Ask Apple's on-device model one question about one picture and see how long it takes." />
      <p className="ins-fine" data-wb-picture-trial>A trial. TAI's conversations still send pictures to Qwen.</p>
      <div className="wb-control">
        <div data-wb-picture-choice><Segmented fill label="Picture" tabs={options} value={choice} onChange={choose} /></div>
        <Button variant="quiet" onClick={() => file.current?.click()} data-wb-picture-pick>Choose a picture…</Button>
        <input ref={file} type="file" accept="image/png,image/jpeg" hidden onChange={e => void take(e.target.files?.[0])} data-wb-picture-file />
      </div>
      <Surface level={2} as="div" className={dragging ? 'is-dragging' : undefined}
        onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop} data-wb-picture-drop>
        {preview ? <img src={preview} alt={choice === LOOK ? 'The last desk look’s picture' : choice === DROPPED ? `Your picture${dropped ? `, ${dropped.name}` : ''}` : builtIn?.label ?? ''} width={128} height={128} style={{ objectFit: 'contain' }} data-wb-picture-preview />
          : null}
        <p className="ins-fine">Drop a PNG or JPEG of any size here to use your own picture.</p>
      </Surface>
      {(choice === DROPPED && dropped?.scaled) || (choice === LOOK && lookImage?.scaled) ? <p className="ins-fine" data-wb-picture-scaled>This picture was made smaller to fit what Apple takes (4 MB, 2,048 pixels), here on this Mac.</p> : null}
      {problem && <p className="wb-error" role="status" data-wb-picture-problem>{problem}</p>}
      <TextArea width="full" rows={2} aria-label="Question about the picture" value={question} onChange={e => setQuestion(e.target.value)} data-wb-picture-question />
      <ButtonRow>
        <Button variant="primary" disabled={busy || !image || !question.trim()} onClick={() => void ask()} data-wb-picture-ask>Ask</Button>
        {busy && <Button variant="quiet" onClick={() => abort.current?.abort()} data-wb-picture-stop>Stop</Button>}
      </ButtonRow>
      {busy && <p className="ins-run-state" role="status" data-wb-picture-busy>Apple is looking…</p>}
      {outcome?.ok && (
        <>
          <div className="wb-text" aria-live="polite" data-wb-picture-answer>{outcome.text || 'No answer.'}</div>
          <ReadoutGrid>
            <Readout label="Time" value={seconds(outcome.ms)} unit="s" hint="From handing Apple the picture to its whole answer." data-wb-picture-time />
            <Readout label="First words" value={outcome.ttftMs == null ? 'Not measured' : seconds(outcome.ttftMs)} unit={outcome.ttftMs == null ? undefined : 's'} hint={outcome.ttftMs == null ? 'Apple answers about a picture all at once.' : 'When the answer started.'} data-wb-picture-ttft />
          </ReadoutGrid>
        </>
      )}
      {outcome && !outcome.ok && <p className="wb-error" role="status" data-wb-picture-error={outcome.code}>{outcome.message}</p>}
      <PictureCompare />
      <p className="ins-fine" data-wb-picture-privacy>Your picture stays on this Mac: it goes only to Apple's on-device model, through LocAI on this Mac. Nothing is saved or added to Activity.</p>
    </Surface>
  );
}
