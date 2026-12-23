/**
 * v6.8.8.7 session 2 (Gate D2) — Abilities › Automations & Retention › Advanced: who answers a deep question when Apple's private cloud cannot
 * (at its limit, not running, or an error before any word). Three pills: "Ask me", "Cloud Pro, then ask" (the default),
 * "Cloud Pro, then Qwen". Cloud Pro is the "TAI Cloud Pro" shortcut: when it is not on this Mac the card says how to add
 * it, and the chart skips it.
 */
import { seatedName } from '../utils/tai/localModels';   // v6.8.8.9 s5 (0.3)
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Card, Segmented } from './ui';
import { DEEP_FALLBACK_OPTIONS, deepChoiceRevision, loadDeepFallback, saveDeepFallback, subscribeDeepChoice, type DeepFallback } from '../utils/tai/brains/deepChoice';
import { cloudProReadiness, CLOUD_PRO_RECIPE, type CloudProReady } from '../utils/tai/brains/cloudPro';

const WHAT: Readonly<Record<DeepFallback, string>> = {
  ask: `She tells you the private cloud cannot answer and you choose: try again, or ${seatedName()} on this Mac.`,
  'cloud-pro-ask': `Cloud Pro answers. If it cannot either, she tells you and you choose: try again, or ${seatedName()} on this Mac.`,
  'cloud-pro-qwen': `Cloud Pro answers. If it cannot either, ${seatedName()} answers on this Mac (she loads first if she is not loaded).`,
};
/** Cloud Pro's state in words. Pure. */
export function cloudProWords(r: CloudProReady | null): string {
  if (!r) return 'Checking for the “TAI Cloud Pro” shortcut…';
  if (r.ready) return 'Cloud Pro is set up (the “TAI Cloud Pro” shortcut). It answers whole replies, text only.';
  if (r.why === 'limited') return `Cloud Pro is at its limit${r.until ? ` until about ${new Date(r.until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''}.`;
  if (r.why === 'not-set-up') return `Cloud Pro is not set up, so it is skipped. ${CLOUD_PRO_RECIPE}`;
  return r.reason;
}

export function DeepFallbackCard() {
  useSyncExternalStore(subscribeDeepChoice, deepChoiceRevision);
  const value = loadDeepFallback();
  const [pro, setPro] = useState<CloudProReady | null>(null);
  useEffect(() => { let live = true; void cloudProReadiness({ fresh: true }).then(r => { if (live) setPro(r); }, () => undefined); return () => { live = false; }; }, []);
  return <Card title="When the private cloud can't answer" data-tai-deep-fallback={value}
    status={<span className="tai-chip" data-state={pro?.ready ? 'ready' : 'unknown'}>{pro?.ready ? 'Cloud Pro ready' : pro ? 'Cloud Pro not ready' : 'Checking'}</span>}
    description={WHAT[value]} foot={cloudProWords(pro)}>
    <Segmented label="When the private cloud can't answer" fill columns={3} value={value} tabs={DEEP_FALLBACK_OPTIONS.map(o => ({ id: o.value, label: o.label }))} onChange={v => saveDeepFallback(v)} />
  </Card>;
}
