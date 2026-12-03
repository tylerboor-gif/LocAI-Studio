// ── HubLimits.tsx (v6.8.8.5 Gate L, L2) — a job's limits, shown before Go, the owner's ones his to change ──────────────
//
// One description (hubJobLimits.limitRows) read in two places: Mission Control's job Settings ("Limits") and the Build
// sheet. Every limit a repository job can hit is listed with its value and what happens when it is reached; the ones
// that can stop a job are the owner's, changed here through updateJobLimit. Nothing here decides a limit.

import { limitRows, type OwnerLimitKey } from '../utils/hubJobLimits';
import { updateJobLimit, type HubJob } from '../utils/hub';
import { Segmented, SettingRow } from './ui';

const choiceLabel = (key: OwnerLimitKey, n: number) => key === 'jobCeilingUsd' ? `$${n}` : key === 'ciWaitMinutes' ? `${n} min` : String(n);

export function HubLimits({ job, locked = false, omit = [], onChanged, seatFollows }: {
  job: HubJob;
  /** v6.8.8.5 session 2 (Gate R, R3): before Go on the Build sheet, every seat's wallet follows the sheet's spend limit (set
   *  when you approve). The row says that amount instead of the lowest wallet seated now (on Ty's Mac, 12-02, it showed
   *  1.5 selected with the spend limit at $5, against its own sentence). */
  seatFollows?: number;
  /** A settled job: shown, not changed. */
  locked?: boolean;
  /** Limits the surrounding sheet already offers (the Build sheet has its own spend limit). */
  omit?: ReadonlyArray<OwnerLimitKey>;
  onChanged?: () => void;
}) {
  const rows = limitRows(job).filter(r => !omit.includes(r.key as OwnerLimitKey))
    .map(r => r.key === 'seatUsd' && seatFollows != null ? { ...r, ownerSets: false, value: `$${seatFollows} (follows the spend limit)`, whenHit: `Every seat's wallet is set to the spend limit, $${seatFollows}, when you approve. A seat that would pass it stops for you before the request, with its work kept.` } : r);
  return (
    <div className="hub-limits" data-job-limits={job.id}>
      {rows.filter(r => r.ownerSets).map(r => {
        const key = r.key as OwnerLimitKey;
        const tabs = [...new Set([...(r.choices ?? []), r.current ?? 0])].sort((a, b) => a - b).map(n => ({ id: String(n), label: choiceLabel(key, n) }));
        return (
          <SettingRow key={r.key} label={r.label} help={r.whenHit} data-limit={r.key} data-limit-value={r.current}
            control={<Segmented label={r.label} disabled={locked} tabs={tabs} value={String(r.current)}
              onChange={v => { const res = updateJobLimit(job.id, key, Number(v)); if (!res.ok) window.alert(res.error); else onChanged?.(); }} />} />
        );
      })}
      <ul className="hub-limits-fixed" aria-label="Limits LocAI manages">
        {rows.filter(r => !r.ownerSets).map(r => (
          <li key={r.key} data-limit={r.key}><strong>{r.label}: {r.value}.</strong> {r.whenHit}</li>
        ))}
      </ul>
    </div>
  );
}
