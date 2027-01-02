// ── scripts/tai-native/has-words.mjs (v6.9 session 6, B3) — does this text hold a word? ──
//
// The one answer for everyone who hears him: the page (src/utils/tai/appleSpeechAdapter.ts, router/router.ts, sessionController.ts) and the launcher, for what he says
// into his iPhone (scripts/remote/link-ears.mjs). A recognizer writes "." for a breath; that is never a turn of his (F13, v6.8.8 close). Pure; no imports.

/** A letter or a digit, in any script. */
export const hasWords = (text) => /[\p{L}\p{N}]/u.test(String(text ?? ''));
