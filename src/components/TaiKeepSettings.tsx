// ── TaiKeepSettings (v6.8.8.3 Gate C) — "What TIA keeps": how long conversations and activity stay ──
// The retention controls were inside the Conversations list (two native selects in a fold) and in the Activity filters
// ("Keep"). They are settings, so they live here, once, at the foot of TIA › Activity. The stores and their limits are
// unchanged (transcriptStore.ts, activity/client.ts).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button, ButtonRow, Disclosure, Segmented, SettingRow, Toggle } from './ui';
import { taiHistoryIndex, subscribeTaiHistory, transcriptStoreVersion, setTaiHistoryPreferences, deleteTaiTranscripts, type TaiHistoryIndex } from '../utils/tai/transcriptStore';
import { lookMediaUsage, deleteLookImages, subscribeLookMedia, lookMediaVersion, LOOK_MEDIA_LIMITS } from '../utils/tai/lookMedia';
import { activitySetRetention, activityStatus, type ActivityRetention } from '../utils/tai/activity/client';

const SESSIONS = [{ id: '10', label: '10' }, { id: '20', label: '20' }, { id: '50', label: '50' }] as const;
const DAYS = [{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: '90', label: '90 days' }, { id: '0', label: 'No expiry' }] as const;
const ACTIVITY: ReadonlyArray<{ id: ActivityRetention; label: string }> = [{ id: '90-days', label: '90 days' }, { id: '1-year', label: '1 year' }, { id: 'forever', label: 'Forever' }];

export function TaiKeepSettings({ currentSessionId, saveStatus }: { currentSessionId?: string; saveStatus?: string }) {
  const v = useSyncExternalStore(subscribeTaiHistory, transcriptStoreVersion, transcriptStoreVersion);
  const mv = useSyncExternalStore(subscribeLookMedia, lookMediaVersion, lookMediaVersion);
  const [index, setIndex] = useState<TaiHistoryIndex | null>(null), [media, setMedia] = useState<{ images: number; bytes: number } | null>(null);
  const [retention, setRetention] = useState<ActivityRetention | null>(null), [error, setError] = useState(''), [confirm, setConfirm] = useState<'history' | 'images' | null>(null);
  useEffect(() => { let live = true; void taiHistoryIndex().then(i => { if (live) setIndex(i); }).catch(e => { if (live) setError(String(e)); }); return () => { live = false; }; }, [v]);
  useEffect(() => { let live = true; void lookMediaUsage().then(u => { if (live) setMedia(u); }).catch(() => { if (live) setMedia(null); }); return () => { live = false; }; }, [mv, v]);
  useEffect(() => { let live = true; void activityStatus().then(s => { if (live) setRetention(s.retention); }).catch(() => undefined); return () => { live = false; }; }, []);
  const act = async (f: () => Promise<unknown>) => { try { await f(); setError(''); } catch (e) { setError(String((e as Error)?.message ?? e)); } };
  const prefs = index?.preferences;
  return <Disclosure title="What TIA keeps" hint="How long conversations and activity stay on this Mac" lazy data-tai-keep>
    {error && <p className="ui-alert" role="alert">{error}</p>}
    {prefs && <>
      <SettingRow label="Keep conversations" help="Text and session events, in this browser. No raw audio, no cloud sync." control={<Toggle label="Keep conversations" checked={prefs.enabled} onChange={enabled => void act(() => setTaiHistoryPreferences({ enabled }))} data-tai-keep-conversations />} />
      <SettingRow label="How many conversations" control={<Segmented label="Conversations kept" tabs={SESSIONS} value={String(prefs.maxSessions) as '10' | '20' | '50'} onChange={n => void act(() => setTaiHistoryPreferences({ maxSessions: Number(n) as 10 | 20 | 50 }))} />} />
      <SettingRow label="For how long" control={<Segmented label="Conversation age limit" tabs={DAYS} value={String(prefs.maxAgeDays) as '0' | '7' | '30' | '90'} onChange={n => void act(() => setTaiHistoryPreferences({ maxAgeDays: Number(n) as 0 | 7 | 30 | 90 }))} />} />
    </>}
    <SettingRow label="Keep activity" help="What TIA created, sent or deleted, and its receipts."
      control={retention ? <Segmented label="Activity kept for" tabs={ACTIVITY} value={retention} onChange={r => void act(async () => { await activitySetRetention(r); setRetention(r); })} data-tai-activity-retention /> : <span className="tai-chip is-passive">Not reachable</span>} />
    <SettingRow label="Saved look images" help={`Only those you chose to save: ${media ? `${media.images} of ${LOOK_MEDIA_LIMITS.maxImages}, ${(media.bytes / 1048576).toFixed(1)} of 128 MiB` : 'unknown'}. They leave with their conversation.`} data-tai-media-usage
      control={confirm === 'images'
        ? <ButtonRow><Button variant="danger" size="sm" onClick={() => void act(async () => { await deleteLookImages('all'); setConfirm(null); })}>Delete all</Button><Button variant="quiet" size="sm" onClick={() => setConfirm(null)}>Keep</Button></ButtonRow>
        : <Button variant="quiet" size="sm" disabled={!media?.images} onClick={() => setConfirm('images')} data-tai-media-clear>Delete saved images…</Button>} />
    <SettingRow label="Clear conversations" help="Deleting here cannot erase what was already sent to a provider. Financial records are not affected."
      control={confirm === 'history'
        ? <ButtonRow><Button variant="danger" size="sm" onClick={() => void act(async () => { await deleteTaiTranscripts(index?.entries.map(e => e.id) ?? [], currentSessionId); setConfirm(null); })}>Clear all</Button><Button variant="quiet" size="sm" onClick={() => setConfirm(null)}>Keep</Button></ButtonRow>
        : <Button variant="quiet" size="sm" disabled={!index?.entries.length} onClick={() => setConfirm('history')} data-tai-history-clear>Clear conversations…</Button>} />
    <p className="ui-note" role="status">{saveStatus || 'No conversation checkpoint saved since LocAI opened.'}</p>
  </Disclosure>;
}
