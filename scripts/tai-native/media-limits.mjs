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
/** The page's own deadline for a named play: the whole bound, its kill grace and a margin for the round trip. */
export const MEDIA_PLAY_PAGE_DEADLINE_MS = 20_000;
