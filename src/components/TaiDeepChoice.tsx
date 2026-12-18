/**
 * v6.8.8.7 session 2 (Gate D2) — his choice when the private cloud could not answer. She said why, in LocAI's own line, and
 * said the choice is beside the message box: these pills. "Try again" (only when the private cloud is not at its limit:
 * LocAI sends it nothing until its wait has passed) and "Ask Qwen" (on this Mac). Pressing one sends his question again,
 * marked with his pick (brains/deepChoice.ts); the hybrid brain hands that one message to the deep seat. They go away
 * after ten minutes, or once he picks.
 * v6.8.8.8 session 10 (Track 2, P1; Ty 12-13): "Ask Cloud Pro" is no longer beside the composer, big or small. He asks for
 * Cloud Pro in his own words ("Ask Cloud Pro, …", said or typed: brains/deepChoice.ts askedBrainOf), and Cloud Pro stays a
 * choice in the Deep brain selector (TaiModelSettings.tsx). These pills show only while she has asked him who answers.
 */
import { seatedName } from '../utils/tai/localModels';   // v6.8.8.9 s5 (0.3)
import { useEffect, useState, useSyncExternalStore } from 'react';
import { currentDeepOffer, deepChoiceRevision, pickDeep, subscribeDeepChoice } from '../utils/tai/brains/deepChoice';

export function DeepChoicePills() {
  useSyncExternalStore(subscribeDeepChoice, deepChoiceRevision);
  // The offer ends on its own clock (ten minutes, or its limit's wait passing makes Try again real): look again each 30 s.
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 30_000); return () => clearInterval(t); }, []);
  const offer = currentDeepOffer();
  if (!offer) return null;
  return <>
    {offer.retry && <button type="button" className="btn btn-ghost taui-voice-pill" data-tai-deep-choice="retry" onClick={() => pickDeep('retry')}
      title="Ask Apple's private cloud your question again.">Try again</button>}
    <button type="button" className="btn btn-ghost taui-voice-pill" data-tai-deep-choice="qwen" onClick={() => pickDeep('qwen')}
      title={`${seatedName()} answers your question on this Mac (she loads first if she is not loaded).`}>Ask {seatedName()}</button>
    {/* v6.8.8.7 s3 (L1.3): the paid model you chose (or the one picked on its card), on your own key. */}
    {offer.paid && <button type="button" className="btn btn-ghost taui-voice-pill" data-tai-deep-choice="paid" onClick={() => pickDeep('paid')}
      title={`${offer.paid} answers your question, on your own key (it costs money).`}>Ask {offer.paid}</button>}
  </>;
}
