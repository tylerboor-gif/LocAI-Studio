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
import { SettingRow, Toggle } from './ui';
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
/** v6.8.8.2 B9 (Ty, 11-25): the three-way Apple Cloud choice is retired, and so is the "TAI Cloud" Shortcut on the turn
 *  path ("When I say think harder" already changed nothing: the deep seat read only appleCloud && !zeroEgress). Apple's
 *  private cloud is TIA's deep brain in Qwen + Apple Intelligence, chosen by one control there (Deep brain). This section
 *  says so on the other local cards, with Apple's quota line. Zero egress stays the hard off. */
export const APPLE_CLOUD_POINTER = 'Apple’s private cloud is TIA’s deep brain in Qwen + Apple Intelligence: choose it there (Deep brain: Private cloud · Qwen). Say “think harder” and that turn goes to the deep brain. The “TAI Cloud” shortcut no longer answers turns.';
export function AppleCloudSettings() {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  return <div className="taui-model-section tai-cloud-lane" data-tai-cloud-lane="apple-cloud">
    <p className="field-label">Apple’s private cloud</p>
    <p className="tai-fine taui-control-note" data-tai-cloud-pointer>{APPLE_CLOUD_POINTER}</p>
    <PccQuotaLine className="tai-fine taui-control-note" />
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
