/**
 * v6.8.6 Gate B — TAI's Shortcuts cloud lanes in the model settings (settings rail). Apple Cloud appears on the local
 * cards (an escalation target: on/off, automatic on/off); MacGPT's card carries its sharing setting. Each lane names its
 * reserved shortcut and shows its real status only after the owner checks it (checking lists the owner's TAI Shortcuts
 * folder through LocAI Senses; viewing settings never starts anything). Both lanes are $0 to LocAI with a daily limit.
 * v6.8.7.3 D1: Apple's own quota state is shown when this Mac can read it (otherwise LocAI's count of its own uses), and
 * one switch records the owner's standing permission for TAI to use Apple's private cloud by himself. Neither lane is
 * ever called "local" or "on-device".
 */
import { useState, useSyncExternalStore } from 'react';
import { CapabilitySwitch } from './CapabilitySwitch';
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

/** Apple Cloud, on a local card (Qwen + Apple, Apple Intelligence, Qwen). */
export function AppleCloudSettings() {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const p = loadCloudPrefs();
  return <div className="taui-model-section tai-cloud-lane" data-tai-cloud-lane="apple-cloud">
    <p className="field-label">Apple Cloud</p>
    <LaneStatus lane="apple-cloud" />
    <CapabilitySwitch glyph="☁" label="Apple Cloud" blurb={`Deeper thinking in ${DESTINATION_COPY[LANE_DESTINATION['apple-cloud']]}, through your shortcut. Text only.`}
      hint="Applies from your next turn. Say “think harder” to use it for one turn." on={p.appleCloud} onToggle={on => saveCloudPrefs({ appleCloud: on })} />
    <SettingRow data-tai-cloud-auto label="Let TAI use Apple’s private cloud when he needs to"
      help={p.appleCloud ? 'On: TAI reaches for it by himself when a question is too deep for this Mac or Qwen’s answer falls short, and the reply says so. Off: only when you say “think harder”. Mail and other private sources never go.' : 'Off while Apple Cloud is off.'}
      control={<Toggle label="Let TAI use Apple’s private cloud when he needs to" checked={p.appleCloud && p.autoEscalate} disabled={!p.appleCloud} onChange={on => saveCloudPrefs({ autoEscalate: on })} />} />
    <PccQuotaLine className="tai-fine taui-control-note" />
    <p className="tai-fine taui-control-note">Apple Cloud receives TAI’s persona, his memory recall, this conversation (including what he has described seeing) and your turn. No images ever leave this Mac. {LANE_COST_COPY}.</p>
  </div>;
}

/** MacGPT's own card: its status and the sharing setting (off by default: OpenAI is a third party). */
export function MacGptSettings() {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const p = loadCloudPrefs();
  return <div className="taui-model-section tai-cloud-lane" data-tai-cloud-lane="macgpt">
    <p className="field-label">MacGPT</p>
    <LaneStatus lane="macgpt" />
    <CapabilitySwitch glyph="⇄" label="Share memory and what TAI has seen with MacGPT" blurb={`Off: MacGPT gets TAI’s persona, the conversation and your turn, without memory or anything TAI saw. Destination: ${DESTINATION_COPY[LANE_DESTINATION.macgpt]}.`}
      hint="Applies from your next turn. Images never leave this Mac either way." on={p.macgptShare} onToggle={on => saveCloudPrefs({ macgptShare: on })} />
    <p className="tai-fine taui-control-note">Say “ask ChatGPT” in any local mode to use MacGPT for one turn. MacGPT is never chosen automatically. {LANE_COST_COPY}.</p>
  </div>;
}
