/**
 * v6.8.8.7 session 2 (Gate D2) — his choice when the private cloud could not answer. She said why, in LocAI's own line, and
 * said the choice is beside the message box: these pills. "Try again" (only when the private cloud is not at its limit:
 * LocAI sends it nothing until its wait has passed) and "Ask Qwen" (on this Mac). Pressing one sends his question again,
 * marked with his pick (brains/deepChoice.ts); the hybrid brain hands that one message to the deep seat. They go away
 * after ten minutes, or once he picks.
 * v6.8.8.8 session 9 (Track 2, P1): beside them, at any time, "Ask Cloud Pro": pressing it marks his next message for Cloud Pro
 * (deepChoice.ts armCloudPro); the deep seat hands that one message to Cloud Pro and the one after goes back. When the
 * "TAI Cloud Pro" shortcut is not on this Mac it says how to add it (CLOUD_PRO_RECIPE) and marks nothing.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { armCloudPro, cloudProArmed, currentDeepOffer, deepChoiceRevision, pickDeep, subscribeDeepChoice } from '../utils/tai/brains/deepChoice';
import { cloudProReadiness, CLOUD_PRO_RECIPE } from '../utils/tai/brains/cloudPro';

/** P1: "Ask Cloud Pro" for his next message. Its readiness is read when he presses it (a fresh list of his shortcuts). */
export function AskCloudProPill() {
  useSyncExternalStore(subscribeDeepChoice, deepChoiceRevision);
  const [note, setNote] = useState<string | null>(null), [checking, setChecking] = useState(false);
  const on = cloudProArmed();
  const press = async () => {
    if (on) { armCloudPro(false); return; }
    setChecking(true);
    try {
      const r = await cloudProReadiness({ fresh: true }).catch(() => null);
      if (r && !r.ready && r.why === 'not-set-up') { setNote(`Cloud Pro isn't set up on this Mac. ${CLOUD_PRO_RECIPE}`); return; }
      setNote(null); armCloudPro(true);
    } finally { setChecking(false); }
  };
  return <>
    <button type="button" className="btn btn-ghost taui-voice-pill" aria-pressed={on} data-tai-ask-cloud-pro={on ? 'armed' : 'off'} disabled={checking} onClick={() => void press()}
      title={on ? 'Your next message goes to Cloud Pro: a whole reply after a wait, no tools. Press again to take it back.' : 'Send your next message to Cloud Pro: deeper thinking, a whole reply after a wait, no tools. The one after goes back.'}>
      {on ? 'Cloud Pro · your next message' : 'Ask Cloud Pro'}</button>
    {note && <span className="ui-note" role="status" data-tai-cloud-pro-recipe>{note}</span>}
  </>;
}

export function DeepChoicePills() {
  useSyncExternalStore(subscribeDeepChoice, deepChoiceRevision);
  // The offer ends on its own clock (ten minutes, or its limit's wait passing makes Try again real): look again each 30 s.
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 30_000); return () => clearInterval(t); }, []);
  const offer = currentDeepOffer();
  if (!offer) return <AskCloudProPill />;
  return <>
    <AskCloudProPill />
    {offer.retry && <button type="button" className="btn btn-ghost taui-voice-pill" data-tai-deep-choice="retry" onClick={() => pickDeep('retry')}
      title="Ask Apple's private cloud your question again.">Try again</button>}
    <button type="button" className="btn btn-ghost taui-voice-pill" data-tai-deep-choice="qwen" onClick={() => pickDeep('qwen')}
      title="Qwen answers your question on this Mac (he loads first if he is not loaded).">Ask Qwen</button>
    {/* v6.8.8.7 s3 (L1.3): the paid model you chose (or the one picked on its card), on your own key. */}
    {offer.paid && <button type="button" className="btn btn-ghost taui-voice-pill" data-tai-deep-choice="paid" onClick={() => pickDeep('paid')}
      title={`${offer.paid} answers your question, on your own key (it costs money).`}>Ask {offer.paid}</button>}
  </>;
}
