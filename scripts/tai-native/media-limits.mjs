// ── scripts/tai-native/media-limits.mjs (v6.8.8.8 session 8, Gate X1, rule 22) — the bound on a Music script, written once ──
// Cause (Ty's first spoken run, 12-12, export tai-mxkzt9t4-lno0rp): two named plays whose library match was an album not on
// this Mac each held LocAI Senses' one media queue for Music's 120-second Apple Event timeout (an in-process NSAppleScript
// cannot be cancelled once it waits), so the page said "it timed out" at 20 s and the third play, queued behind both, played
// minutes later during another turn. Now every media script runs as its own `/usr/bin/osascript` child (the script on stdin,
// never on a command line), each Apple Event inside it bounded by `with timeout of appleEventTimeoutSeconds`, and the whole
// child by a wall-clock deadline (`deadlineMs`) after which LocAI Senses ends it (SIGTERM, then SIGKILL after `killGraceMs`).
// A newer media command ends a play still running, so nothing he asked for earlier starts late, and nothing waits behind it.
// MediaModule.swift, the stand-in (fixture-senses.mjs) and the page (mac/commands.ts, whose own deadline is longer than the
// whole bound) read these; a test holds the Swift constants equal to them.

export const MEDIA_SCRIPT_LIMITS = Object.freeze({ appleEventTimeoutSeconds: 8, deadlineMs: 10_000, killGraceMs: 1_000 });
/** v6.8.8.8 s10Z (F4): the bound on starting a media app that was not running when he asked. Cause (Ty's 12-13 run: Music
 *  not running, "Play Dance Gavin Dance." answered "found … but it didn't start playing" after 10.6 s; said again, it played
 *  in 3.8 s): the play script's own `tell` started Music, so its 8 s Apple Event bound and its 3 s wait for "playing" ran
 *  while Music was still coming up; Music found the track and had not started when the wait ended. Now an app that was not
 *  running is started and answered first (its library read, for Music), within this bound of its own, and the play's own
 *  clock starts only then. One play, no second press. */
export const MEDIA_LAUNCH_LIMITS = Object.freeze({ appleEventTimeoutSeconds: 12, deadlineMs: 14_000 });
/* v6.8.8.13 s1 (A3). Cause: the first time LocAI Senses sends Music, TV or Spotify an Apple Event, and again after a rebuild, macOS asks
   Ty whether it may. The 8 s event and the 10 s script ended before he pressed Allow, so a play "timed out" while the question
   was still on his screen. An app that has not answered this build yet gets this budget for its first script, whichever it is
   (starting the app included); once it has answered, the ordinary ones, as the Desktop Bridge does (desktop-bridge.mjs
   desktopReadBudget; which apps have answered is kept by Senses/AutomationGrants.swift, in media-automation.json). */
export const MEDIA_FIRST_GRANT_LIMITS = Object.freeze({ appleEventTimeoutSeconds: 30, deadlineMs: 32_000 });
/** Each app's bundle id, by the name a caller gives. */
export const MEDIA_APP_BUNDLES = Object.freeze({ music: 'com.apple.Music', tv: 'com.apple.TV', spotify: 'com.spotify.client' });
/** The budget of one script to `app` (a key of MEDIA_APP_BUNDLES): `first` until that app has answered this build. `launch`: the
 *  script that starts the app. Pure. */
export function mediaBudget(app, confirmed, launch = false) {
  const first = ![...confirmed].includes(MEDIA_APP_BUNDLES[app]);
  const l = first ? MEDIA_FIRST_GRANT_LIMITS : launch ? MEDIA_LAUNCH_LIMITS : MEDIA_SCRIPT_LIMITS;
  return { first, eventSeconds: l.appleEventTimeoutSeconds, deadlineMs: l.deadlineMs };
}
/** What he is told when macOS's question was not answered in time. Pure. */
export const mediaPendingLine = (name) => `macOS may be asking whether LocAI Senses may control ${name}. Choose Allow there, or allow it in System Settings › Privacy & Security › Automation › LocAI Senses, then ask again.`;
/** The page's own deadline for a named play: at worst the app is started with macOS's question on the screen, then the play runs
 *  on its own bound, each with its kill grace, and a margin for the round trip. LocAI Senses ends an ordinary play far sooner. */
export const MEDIA_PLAY_PAGE_DEADLINE_MS = 48_000;
/** The page's own deadline for a press (play, pause, next, previous) and for reading the player: the same worst case. */
export const MEDIA_CONTROL_PAGE_DEADLINE_MS = MEDIA_PLAY_PAGE_DEADLINE_MS;
export const MEDIA_STATE_PAGE_DEADLINE_MS = 36_000;
/** v6.8.8.9 s6 (M1). Cause (tai-mxt56ag4-re0ofa, 12-18: Music closed, "Music found … but it didn't start playing", asked again it
 *  played): after Music was started for this play, its 3 s wait for "playing" ended before Music began. The wait for
 *  "playing" is `usualSeconds` when the app was already running, and runs to the end of the play's Apple Event bound
 *  (`afterLaunchSeconds`, one second inside appleEventTimeoutSeconds) when this play started it. Read 0.2 s apart. */
export const MEDIA_PLAYING_WAIT = Object.freeze({ usualSeconds: 3, afterLaunchSeconds: MEDIA_SCRIPT_LIMITS.appleEventTimeoutSeconds - 1, everySeconds: 0.2 });

