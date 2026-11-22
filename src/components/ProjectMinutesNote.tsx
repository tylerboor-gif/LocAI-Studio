/* v6.8.6.1 Gate B — the read-only note on a project overview that holds TIA's minutes. Kept separate from TaiMinutes so
 * the Projects workspace imports only the minutes preferences, not TAI's session modules. */
import { useSyncExternalStore } from 'react';
import { loadMinutesPrefs, subscribeMinutesPrefs } from '../utils/tai/scribe/scribePrefs';

/** Read-only note on a project overview that contains minutes (not a project rule). */
export function ProjectMinutesNote({ files }: { files: Array<{ name: string }> }) {
  const p = useSyncExternalStore(subscribeMinutesPrefs, loadMinutesPrefs, loadMinutesPrefs);
  if (!files.some(f => /^Minutes – .+\.md$/.test(f.name))) return null;
  return <p className="tai-chip is-passive taui-project-minutes-note" data-project-minutes-note title="Set in TAI settings › Listening & minutes">Raw meeting transcripts {p.transcriptRetentionDays > 0 ? `expire after ${p.transcriptRetentionDays} days` : 'are kept until you delete them'} · Change in TAI settings</p>;
}
