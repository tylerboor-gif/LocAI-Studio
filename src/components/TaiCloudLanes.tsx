/**
 * v6.8.6 Gate B — TAI's Shortcuts cloud lanes in the model settings (settings rail). Apple Cloud appears on the local
 * cards (an escalation target: on/off, automatic on/off); MacGPT's card carries its sharing setting. Each lane names its
 * reserved shortcut and shows its real status only after the owner checks it (checking lists the owner's TAI Shortcuts
 * folder through LocAI Senses; viewing settings never starts anything). Both lanes are $0 to LocAI with a daily limit.
 * v6.8.7.3 D1: Apple's own quota state is shown when this Mac can read it (otherwise LocAI's count of its own uses), and
 * one switch records the owner's standing permission for TIA to use Apple's private cloud by herself. Neither lane is
 * ever called "local" or "on-device". v6.8.8 U1: Apple Cloud's two switches are one three-way choice; MacGPT's switch is
 * the shared Toggle. v6.8.8 Gate C: that choice is a card like Ambient listening's beneath it, its three options on one line
 * (Off · When I ask · Automatic); the stored settings are unchanged.
 */
import { useState, useSyncExternalStore } from 'react';
import { Segmented, SettingRow, Toggle } from './ui';
import { CapabilityCard } from './CapabilityCard';
import { PccQuotaLine } from './PccQuotaLine';
import { loadCloudPrefs, saveCloudPrefs, subscribeCloudPrefs, cloudPrefsRevision } from '../utils/tai/cloudPrefs';
import { laneReadiness, LANE_COST_COPY, DESTINATION_COPY, LANE_DESTINATION } from '../utils/tai/brains/cloudLane';
import { LANE_SHORTCUTS } from '../utils/tai/senses/shortcuts';
import type { CloudLane } from '../utils/tai/brains/cloudIntents';
import { READINESS_COPY, type TaiReadiness } from '../utils/tai/sessionProtocol';

type Status = { readiness: TaiReadiness | 'unchecked'; reason?: string };

export function LaneStatus({ lane }: { lane: CloudLane }) {
  const [status, setStatus] = useState<Status>({ readiness: 'unchecked' });
  const check = async () => { setStatus({ readiness: 'checking' }); setStatus(await laneReadiness(lane, { readinessTtlMs: 0 })); };
  const label = status.readiness === 'unchecked' ? 'Not checked' : READINESS_COPY[status.readiness];
  return <div className="tai-lane-status" data-tai-lane-status={lane} data-state={status.readiness}>
    <span className="tai-chip" data-state={status.readiness}>{label}</span>
    <span className="tai-chip is-passive" title={`Name a shortcut exactly “${LANE_SHORTCUTS[lane]}” in your Shortcuts folder named TAI.`}>Shortcut · {LANE_SHORTCUTS[lane]}</span>
    <button type="button" className="locai-pill tai-pill-tertiary" disabled={status.readiness === 'checking'} onClick={() => void check()}>Check</button>
    {status.reason && <p className="tai-fine tai-lane-reason">{status.reason}</p>}
  </div>;
}

/* v6.8.8 U1 (item 4) — when TIA may use Apple Cloud, as one choice of three. It was two switches drawn in two styles (the
   older CapabilitySwitch "Apple Cloud" and a Toggle "Let TIA use Apple's private cloud when she needs to") over the same two
   stored settings. Those settings are unchanged underneath: Off is appleCloud off (autoEscalate is kept as Ty left it);
   "think harder" is appleCloud on and autoEscalate off; "When TIA decides" is both on. Nothing Ty has set is lost. */
export type AppleCloudUse = 'off' | 'think-harder' | 'tai-decides';
/* v6.8.8 Gate C — the labels are short enough for one line in the ~270 px rail; the help line under them carries what the
   long labels said. The cause of the failed look: the shared Segmented wraps (.ui-segmented is flex-wrap) and three long
   labels took two lines in the rail, in a style nothing around it used. It is now a card like Ambient listening's, with
   Segmented's `fill` form (one line, the LocAI Source look). The option ids are unchanged. */
export const APPLE_CLOUD_USE: ReadonlyArray<{ id: AppleCloudUse; label: string }> = [
  { id: 'off', label: 'Off' }, { id: 'think-harder', label: 'When I ask' }, { id: 'tai-decides', label: 'Automatic' }];
export const appleCloudUse = (p: { appleCloud: boolean; autoEscalate: boolean }): AppleCloudUse => !p.appleCloud ? 'off' : p.autoEscalate ? 'tai-decides' : 'think-harder';
export const appleCloudPrefsFor = (use: AppleCloudUse): { appleCloud: boolean; autoEscalate?: boolean } =>
  use === 'off' ? { appleCloud: false } : { appleCloud: true, autoEscalate: use === 'tai-decides' };
export const APPLE_CLOUD_HELP: Readonly<Record<AppleCloudUse, string>> = {
  off: 'TIA never uses Apple Cloud.',
  'think-harder': 'Only when you say “think harder”. Applies from your next turn.',
  'tai-decides': 'TIA may use it when a question is too deep for this Mac or Qwen’s answer falls short, and whenever you say “think harder”; the reply says so. Applies from your next turn.',
};

/** Apple Cloud, on a local card (Qwen + Apple, Apple Intelligence, Qwen). */
export function AppleCloudSettings() {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const p = loadCloudPrefs(), use = appleCloudUse(p);
  return <div className="taui-model-section tai-cloud-lane" data-tai-cloud-lane="apple-cloud">
    <p className="field-label">Apple Cloud</p>
    <LaneStatus lane="apple-cloud" />
    <CapabilityCard glyph="☁" label="Use Apple Cloud" data-tai-cloud-use={use} note={<span data-tai-cloud-use-help>{APPLE_CLOUD_HELP[use]}</span>}>
      <Segmented fill label="Use Apple Cloud" tabs={APPLE_CLOUD_USE} value={use} onChange={next => saveCloudPrefs(appleCloudPrefsFor(next))} />
    </CapabilityCard>
    <PccQuotaLine className="tai-fine taui-control-note" />
    <p className="tai-fine taui-control-note">Deeper thinking in {DESTINATION_COPY[LANE_DESTINATION['apple-cloud']]}, through your shortcut. Text only: mail and other private sources never go. Apple Cloud receives TIA’s persona, her memory recall, this conversation (including what she has described seeing) and your turn. No images ever leave this Mac. {LANE_COST_COPY}.</p>
  </div>;
}

/** MacGPT's own card: its status and the sharing setting (off by default: OpenAI is a third party). */
export function MacGptSettings() {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const p = loadCloudPrefs();
  return <div className="taui-model-section tai-cloud-lane" data-tai-cloud-lane="macgpt">
    <p className="field-label">MacGPT</p>
    <LaneStatus lane="macgpt" />
    {/* v6.8.8 U1 (item 5): the current Toggle in place of the older CapabilitySwitch; the same stored setting. */}
    <SettingRow data-tai-macgpt-share label="Share memory and what TIA has seen with MacGPT"
      help="Off: MacGPT gets TIA’s persona, the conversation and your turn, without memory or anything TIA saw. Applies from your next turn."
      control={<Toggle label="Share memory and what TIA has seen with MacGPT" checked={p.macgptShare} onChange={on => saveCloudPrefs({ macgptShare: on })} />} />
    <p className="tai-fine taui-control-note">Destination: {DESTINATION_COPY[LANE_DESTINATION.macgpt]}. Images never leave this Mac either way. Say “ask ChatGPT” in any local mode to use MacGPT for one turn. MacGPT is never chosen automatically. {LANE_COST_COPY}.</p>
  </div>;
}
