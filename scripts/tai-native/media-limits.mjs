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
/** The page's own deadline for a named play: the launch's bound and the play's whole bound, its kill grace and a margin for
 *  the round trip (s10Z, F4: the launch's bound added to it). */
export const MEDIA_PLAY_PAGE_DEADLINE_MS = 34_000;
/** v6.8.8.9 s6 (M1). Cause (tai-mxt56ag4-re0ofa, 12-18: Music closed, "Music found … but it didn't start playing", asked again it
 *  played): after Music was started for this play, its 3 s wait for "playing" ended before Music began. The wait for
 *  "playing" is `usualSeconds` when the app was already running, and runs to the end of the play's Apple Event bound
 *  (`afterLaunchSeconds`, one second inside appleEventTimeoutSeconds) when this play started it. Read 0.2 s apart. */
export const MEDIA_PLAYING_WAIT = Object.freeze({ usualSeconds: 3, afterLaunchSeconds: MEDIA_SCRIPT_LIMITS.appleEventTimeoutSeconds - 1, everySeconds: 0.2 });

