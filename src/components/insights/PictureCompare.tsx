// ── PictureCompare (v6.8.8 P0, item 3) — Apple against Qwen on the recent desk pictures, in the Workbench ──
// One row per kept desk look (at most eight, this page's memory only): the picture, the question, Qwen's answer and time
// from the desk, Apple's answer and time once asked here, and Right / Wrong for each answer, which Ty presses. Totals
// under it. "Ask Apple about all of them" puts each picture and its question to Apple, one at a time. Nothing goes to
// Qwen from here, and only numbers are saved for the probe (bench/pictureCompare.ts). Built from the shared blocks.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { forgetLastLook, lastLookVersion, recentLooks, subscribeLastLook, type LastLook } from '../../utils/tai/senses/lastLook';
import { askApplePictureAnySize, fittedFromDataUri } from '../../utils/tai/bench/applePicture';
import { compareEntry, compareTotals, compareVersion, forgetCompare, keepOnly, markAnswer, noteAppleTry, pictureCompareRow, subscribeCompare, writePictureCompareRow, type Mark, type ModelTotals } from '../../utils/tai/bench/pictureCompare';
import { Button, ButtonRow, Surface, SurfaceHead } from '../ui';

const seconds = (ms: number | null | undefined) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)} s`);

function Marks({ at, model, label }: { at: number; model: 'apple' | 'qwen'; label: string }) {
  const mark = model === 'apple' ? compareEntry(at).appleMark : compareEntry(at).qwenMark;
  const chip = (m: Mark, word: string) => (
    <Button size="sm" variant={mark === m ? 'primary' : 'quiet'} aria-pressed={mark === m} aria-label={`${label}: ${word}`}
      onClick={() => markAnswer(at, model, m)} data-wb-compare-mark={`${model}-${m}`}>{word}</Button>
  );
  return <ButtonRow>{chip('right', 'Right')}{chip('wrong', 'Wrong')}</ButtonRow>;
}

function TotalsLine({ who, t }: { who: string; t: ModelTotals }) {
  return <li data-wb-compare-total={who.toLowerCase()}>{who}: {t.right} right of {t.asked} asked{t.marked < t.answered ? ` (${t.answered - t.marked} not marked yet)` : ''} · median {seconds(t.medianMs)}</li>;
}

export function PictureCompare() {
  useSyncExternalStore(subscribeLastLook, lastLookVersion, lastLookVersion);
  useSyncExternalStore(subscribeCompare, compareVersion, compareVersion);
  const looks = recentLooks();
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => { keepOnly(looks); }, [looks]);
  const anyApple = looks.some(l => compareEntry(l.at).apple);
  const row = pictureCompareRow(looks);
  useEffect(() => { if (anyApple) writePictureCompareRow(row); });   // numbers only; the writer stores a row only when it changed

  if (!looks.length) return null;
  const totals = compareTotals(looks);
  const askAll = async () => {
    abort.current?.abort(); const ac = new AbortController(); abort.current = ac;
    const order: LastLook[] = [...looks];
    setProgress({ done: 0, of: order.length });
    for (const [i, look] of order.entries()) {
      if (ac.signal.aborted) break;
      const fitted = await fittedFromDataUri(look.dataUri);
      if (ac.signal.aborted) break;
      const outcome = fitted ? await askApplePictureAnySize(look.question, fitted.image, ac.signal)
        : { ok: false as const, code: 'decode-failed', message: "This picture couldn't be read here." };
      if (ac.signal.aborted && !outcome.ok) break;
      noteAppleTry(look.at, { outcome, scaled: !!fitted?.scaled });
      setProgress({ done: i + 1, of: order.length });
    }
    setProgress(null);
  };

  return (
    <Surface level={2} as="div" data-wb-compare>
      <SurfaceHead title="Apple and Qwen on your desk pictures" help="The pictures and questions from your last desk looks (up to eight). Qwen answered them at the desk; ask Apple here, then mark each answer." />
      <p className="ins-fine" data-wb-compare-qwen-line>A picture you drop in this panel goes to Apple only. Qwen is shown only what the camera or screen captured for TIA.</p>
      <ButtonRow>
        <Button variant="primary" disabled={!!progress} onClick={() => void askAll()} data-wb-compare-ask-all>Ask Apple about all of them</Button>
        {progress && <Button variant="quiet" onClick={() => abort.current?.abort()} data-wb-compare-stop>Stop</Button>}
        <Button variant="quiet" disabled={!!progress} onClick={() => { forgetLastLook(); forgetCompare(); }} data-wb-compare-forget>Forget these pictures</Button>
      </ButtonRow>
      {progress && <p className="ins-run-state" role="status" data-wb-compare-busy>Apple is looking at {Math.min(progress.done + 1, progress.of)} of {progress.of}…</p>}
      <div style={{ overflowX: 'auto' }}>
        <table className="ins-table" data-wb-compare-table>
          <thead><tr><th scope="col">Picture and question</th><th scope="col">Qwen</th><th scope="col">Apple</th></tr></thead>
          <tbody>
            {looks.map((l, i) => {
              const apple = compareEntry(l.at).apple;
              return (
                <tr key={l.at} data-wb-compare-row={i}>
                  <td><img src={l.dataUri} alt={`Desk picture ${i + 1}`} width={64} height={64} style={{ objectFit: 'contain' }} /><div>{l.question}</div></td>
                  <td data-wb-compare-qwen>
                    {l.qwenAnswer != null ? <><div>{l.qwenAnswer || 'No answer.'}</div><div className="ins-fine">{seconds(l.qwenMs)}</div><Marks at={l.at} model="qwen" label={`Qwen, picture ${i + 1}`} /></>
                      : <div className="ins-fine">Not finished at the desk</div>}
                  </td>
                  <td data-wb-compare-apple>
                    {!apple ? <div className="ins-fine">Not asked yet</div>
                      : apple.outcome.ok ? <><div>{apple.outcome.text || 'No answer.'}</div><div className="ins-fine">{seconds(apple.outcome.ms)}{apple.scaled ? ' · made smaller to fit' : ''}</div><Marks at={l.at} model="apple" label={`Apple, picture ${i + 1}`} /></>
                      : <div className="wb-error" data-wb-compare-apple-error={apple.outcome.code}>{apple.outcome.message}</div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="ins-fine" data-wb-compare-totals>
        <TotalsLine who="Qwen" t={totals.qwen} />
        <TotalsLine who="Apple" t={totals.apple} />
      </ul>
      <p className="ins-fine" data-wb-compare-privacy>These pictures stay in this page on this Mac and are forgotten when it reloads. Only the counts and times are saved, for the probe.</p>
    </Surface>
  );
}
