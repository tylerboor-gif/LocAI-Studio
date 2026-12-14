// v6.8.8.8 session 9A, Track 2 Gate E (tests/ side):
// E1  the settings at a conversation's start reach the session evidence (turn/sessionSettings.ts settingsAtStart; sessionEvidence.ts
//     observe at `session.requested`, local, collect, projectEvidence, evidenceMarkdown) and the transcript's JSON export; codes,
//     booleans and counts only (no app or library name).
// E4  shortcutFilterCounts (senses/shortcuts.ts) counts each filter of shortcutsForTools, and vocabularyNow sends it as `leftOut`.
// Real modules. Stubbed: nothing but the settings reader in one proof (the other uses the real settingsAtStart). Made-up names, no
// clock of today. No Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createSessionEvidence, evidenceMarkdown, projectEvidence } from '../../src/utils/tai/sessionEvidence';
import { settingsAtStart, type SettingsAtStart } from '../../src/utils/tai/turn/sessionSettings';
import { taiTranscriptJson } from '../../src/utils/tai/transcriptExport';
import { taiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { newTaiSession, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { ALL_READ_KINDS, resetCommandKindsForTests, setCommandKind } from '../../src/utils/tai/router/commandRead';
import { resetMusicLibraryForTests, setMusicLibraryOn } from '../../src/utils/tai/mac/musicLibrary';
import { taiPrefSet } from '../../src/utils/tai/prefsStore';
import { reloadShortcutPrefsForTests, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { shortcutFilterCounts } from '../../src/utils/tai/senses/shortcuts';
import { vocabularyNow } from '../../src/utils/tai/appleSpeechAdapter';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const AT_START = ['deepBrain', 'macCommands', 'musicLibrary', 'neverTouch', 'paidChosen', 'paidMaySee', 'localTools', 'pausedSeeds', 'pressing', 'typing']; // v6.8.8.9 s2 (0.1): the trial switch beside deepBrain
const requested = (mode = 'qwen-apple'): TaiSessionEvent => ({ type: 'session.requested', epoch: 1, mode, at: 1, egress: 'none' } as never);
/** Every leaf is a boolean, a number or a short code (no spaces, no long text). */
const codesOnly = (v: unknown, path = 'atStart'): void => {
  if (typeof v === 'boolean' || typeof v === 'number') return;
  if (typeof v === 'string') { assert.match(v, /^[a-z0-9-]{1,24}$/, `${path} is a short code`); return; }
  assert.ok(v && typeof v === 'object' && !Array.isArray(v), `${path} is an object of codes`);
  for (const [k, x] of Object.entries(v as object)) codesOnly(x, `${path}.${k}`);
};
const MADE_UP = { macCommands: Object.fromEntries(ALL_READ_KINDS.map(k => [k, 'this-mac'])), typing: 'ask', pressing: 'free', musicLibrary: true, neverTouch: 3, pausedSeeds: 1, deepBrain: 'pcc', localTools: false, paidChosen: false, paidMaySee: { desk: true, hands: false } } as Partial<SettingsAtStart>;

/* ── E1 ── */
await provesAsync({ ...C, id: 'v6888.s9a.e1.the_settings_at_the_conversations_start_are_in_its_evidence_snapshot_and_collect_and_kept_by_the_projection', sourceRef: 'sessionEvidence.ts observe (session.requested) → local → settings.atStart; collect; projectEvidence' }, async () => {
  const s = newTaiSession({ sessionId: 'sess-e1', mode: 'qwen-apple', at: 1 });
  const reads: number[] = []; let live: Partial<SettingsAtStart> = MADE_UP;
  const ev = createSessionEvidence({ readSettings: () => { reads.push(1); return live; }, readEnvironment: async () => ({ locaiCommit: 'abc' }), now: () => 10 });
  assert.equal(ev.snapshot(s).settings, undefined, 'nothing read before the conversation is requested');
  ev.observe(requested(), s);
  const snap = ev.snapshot(s).settings!;
  assert.equal(snap.status, 'OBSERVED'); assert.equal(snap.scope, 'session'); assert.deepEqual(snap.atStart, MADE_UP);
  assert.deepEqual(Object.keys(snap.atStart).sort(), AT_START);
  live = { ...MADE_UP, typing: 'free' }; ev.observe(requested(), s);
  assert.equal(reads.length, 1, 'read once, at the first request'); assert.equal(ev.snapshot(s).settings!.atStart.typing, 'ask', 'a later change is not the start');
  const done = await ev.collect(s); assert.deepEqual(done.settings!.atStart, MADE_UP, 'collect keeps it');
  assert.deepEqual(ev.snapshot(s).settings!.atStart, MADE_UP, 'a checkpoint after collect keeps it');
  assert.deepEqual(projectEvidence(done).settings!.atStart, MADE_UP, 'the projection keeps it');
  const other = newTaiSession({ sessionId: 'sess-e1-other', mode: 'qwen-apple', at: 2 });
  assert.equal(ev.snapshot(other).settings, undefined, 'another session that was not requested here has none');
  const md = evidenceMarkdown(projectEvidence(done)).join('\n'); assert.match(md, /Settings at the start/); assert.ok(md.includes(JSON.stringify(MADE_UP)));
  const old = createSessionEvidence({ now: () => 10 }).snapshot(s); assert.equal('settings' in old, false, 'a session never requested has no settings key');
  assert.equal('settings' in projectEvidence(old), false);
  const broken = createSessionEvidence({ readSettings: () => { throw new Error('x'); } }); broken.observe(requested(), s);
  assert.equal(broken.snapshot(s).settings, undefined, 'a settings read that throws leaves it out');
});
await provesAsync({ ...C, id: 'v6888.s9a.e1.the_real_settingsAtStart_follows_a_pill_and_the_music_pill_and_holds_codes_and_counts_only', sourceRef: 'turn/sessionSettings.ts settingsAtStart ← commandRead setCommandKind, mac/musicLibrary setMusicLibraryOn' }, async () => {
  resetCommandKindsForTests(); resetMusicLibraryForTests(null);
  try {
    setCommandKind('media', true); setCommandKind('timer', false); setMusicLibraryOn(true);
    const s = newTaiSession({ sessionId: 'sess-e1b', mode: 'qwen-apple', at: 1 });
    const ev = createSessionEvidence({ now: () => 10 }); ev.observe(requested(), s);
    const at = ev.snapshot(s).settings!.atStart;
    assert.deepEqual(Object.keys(at).sort(), AT_START, 'every part is read');
    assert.deepEqual(Object.keys(at.macCommands!), [...ALL_READ_KINDS], 'each kind, in its order');
    assert.equal(at.macCommands!.media, 'this-mac'); assert.equal(at.macCommands!.timer, 'deep-brain'); assert.equal(at.musicLibrary, true);
    assert.ok(Object.values(at.macCommands!).every(v => v === 'this-mac' || v === 'deep-brain'));
    assert.equal(typeof at.neverTouch, 'number'); assert.equal(typeof at.pausedSeeds, 'number'); assert.equal(typeof at.paidChosen, 'boolean');
    assert.ok(Object.values(at.paidMaySee!).every(v => typeof v === 'boolean'), 'the paid switches are booleans');
    codesOnly(at);
    assert.deepEqual(at, settingsAtStart(), 'the evidence holds what settingsAtStart reads');
    setMusicLibraryOn(false); const s2 = newTaiSession({ sessionId: 'sess-e1c', mode: 'qwen-apple', at: 1 }); ev.observe(requested(), s2);
    assert.equal(ev.snapshot(s2).settings!.atStart.musicLibrary, false, 'a conversation started after a change sees the change');
  } finally { resetCommandKindsForTests(); resetMusicLibraryForTests(null); }
});
await provesAsync({ ...C, id: 'v6888.s9a.e1.the_transcript_json_export_holds_the_settings_and_no_name_of_an_app_or_a_library', sourceRef: 'transcriptStore.ts taiTranscriptRecord (projectEvidence), transcriptExport.ts taiTranscriptJson' }, async () => {
  const s = newTaiSession({ sessionId: 'sess-e1d', mode: 'qwen-apple', at: 1 });
  const ev = createSessionEvidence({ readSettings: () => MADE_UP, now: () => 10 }); ev.observe(requested(), s);
  const rec = taiTranscriptRecord(s, 20, ev.snapshot(s));
  const json = JSON.parse(taiTranscriptJson(rec));
  assert.deepEqual(json.record.evidence.settings.atStart, MADE_UP, 'the export holds the settings');
  assert.equal(json.record.evidence.settings.status, 'OBSERVED');
  codesOnly(json.record.evidence.settings.atStart);
  const text = JSON.stringify(json.record.evidence.settings.atStart).replace('"musicLibrary"', '""');   // the one key that holds a word of an app's name is a key, not a name
  for (const word of ['Notes', 'Music', 'Safari', 'Spotify', 'Calendar', 'Reminders']) assert.ok(!text.includes(word), `no app name: ${word}`);
  const bare = JSON.parse(taiTranscriptJson(taiTranscriptRecord(newTaiSession({ sessionId: 'sess-e1e', mode: 'qwen-apple', at: 1 }), 20, createSessionEvidence({ now: () => 10 }).snapshot(s))));
  assert.equal('settings' in bare.record.evidence, false, 'a session with no request has no settings in its export');
});

/* ── E4 ── */
const SHORTCUTS_KEY = 'locai:tai:shortcuts:v1';
const card = (input: 'none' | 'file') => ({ input, output: 'text', effect: 'read', at: 1 });
const row = (name: string, o: Record<string, unknown> = {}) => ({ name, approval: 'ask', firstSeenAt: 1, lastSeenAt: 2, missing: false, ...o });
const setShortcuts = (rows: unknown[]) => { taiPrefSet(SHORTCUTS_KEY, JSON.stringify({ version: 1, shortcuts: rows, listedAt: 2, folderMissing: false })); reloadShortcutPrefsForTests(); };
proves({ ...C, id: 'v6888.s9a.e4.shortcutFilterCounts_counts_each_filter_once_in_shortcutsForTools_own_order', sourceRef: 'senses/shortcuts.ts shortcutFilterCounts, shortcutsForTools' }, () => {
  resetShortcutPrefsForTests();
  try {
    assert.deepEqual(shortcutFilterCounts(), { listed: 0, noApproval: 0, missing: 0, off: 0, reserved: 0, takesFile: 0, offered: 0 }, 'none listed');
    setShortcuts([row('Made-up plain one'), row('Made-up unapproved', { approval: null }), row('Made-up gone', { missing: true }), row('Made-up switched off', { enabled: false }), row('TAI Cloud'),
      row('Made-up file taker', { card: card('file') }), row('Made-up offered two', { card: card('none') })]);
    assert.deepEqual(shortcutFilterCounts(), { listed: 7, noApproval: 1, missing: 1, off: 1, reserved: 1, takesFile: 1, offered: 2 }, 'one of each, and two offered');
    const c = shortcutFilterCounts(); assert.equal(c.listed, c.noApproval + c.missing + c.off + c.reserved + c.takesFile + c.offered, 'every shortcut falls in exactly one');
    // the first filter that applies is the one counted: an unapproved shortcut that is also gone and off counts once, as no approval
    setShortcuts([row('Made-up several faults', { approval: null, missing: true, enabled: false })]);
    assert.deepEqual(shortcutFilterCounts(), { listed: 1, noApproval: 1, missing: 0, off: 0, reserved: 0, takesFile: 0, offered: 0 });
  } finally { resetShortcutPrefsForTests(); }
});
proves({ ...C, id: 'v6888.s9a.e4.vocabularyNow_sends_leftOut_with_the_same_counts_and_leaves_it_out_when_they_cannot_be_read', sourceRef: 'appleSpeechAdapter.ts vocabularyNow (filters)' }, () => {
  resetShortcutPrefsForTests();
  try {
    setShortcuts([row('Made-up plain one', { card: card('none') }), row('Made-up unapproved', { approval: null }), row('Made-up gone', { missing: true }), row('Made-up switched off', { enabled: false }), row('TAI Cloud'), row('Made-up file taker', { card: card('file') })]);
    const v = vocabularyNow();
    assert.deepEqual(v.leftOut, { listed: 6, noApproval: 1, missing: 1, off: 1, reserved: 1, takesFile: 1, offered: 1 }, 'the counts the filter gives');
    assert.deepEqual(v.leftOut, shortcutFilterCounts());
    assert.deepEqual(v.shortcuts, ['Made-up plain one'], 'the names are the offered ones');
    assert.ok(Object.values(v.leftOut!).every(n => Number.isInteger(n)), 'whole numbers only');
    assert.ok(!JSON.stringify(v.leftOut).includes('Made-up'), 'no name in the counts');
    const stub = vocabularyNow(() => [], () => ({ playlists: [], artists: [], albums: [] }), () => true, () => ({ listed: 2, offered: 1 }));
    assert.deepEqual(stub.leftOut, { listed: 2, offered: 1 }, 'the filters passed in are the ones sent');
    const none = vocabularyNow(() => [], () => ({ playlists: [], artists: [], albums: [] }), () => true, () => { throw new Error('x'); });
    assert.equal('leftOut' in none, false, 'a filter that throws leaves leftOut out');
  } finally { resetShortcutPrefsForTests(); }
});

finishEvidenceSuite('v6.8.8.8 s9A Track 2 Gate E: the settings at a conversation\'s start in its export, the shortcuts each filter left out');
