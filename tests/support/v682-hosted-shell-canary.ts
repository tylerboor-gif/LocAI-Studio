/* v6.8.2.1 — Hosted Shell canary evidence (owner live job, 2026-10-08, v6.8.2).
   SOURCE: owner-imported diagnostics + owner screenshot description in the v6.8.2.1 build plan §1.1.
   The canary exported exactly two files; index.html was VALID, UNSTYLED HTML (224 bytes as uploaded) whose body text was
   exactly "Hosted Shell Canary Passed."; probe.txt reported 1,250 files created and 1,250 observed in a later call.
   The builder does NOT have the owner's exact bytes. CANARY_INDEX_HTML below is a faithful reconstruction of the same
   structure and body text, padded to the reported 224 bytes with ordinary head metadata. Observed v6.8.2 outcome:
   ac-probe-txt-content PASS · ac-scratch-exclusion PASS · ac-canary-html-display FAIL ("observed state differs") ·
   ac-two-step-execution BLOCKED (verifier truncated: MAX_TOKENS) · Review never closed · later "Resume with…". */
export const CANARY_BODY_TEXT = 'Hosted Shell Canary Passed.';
const core = `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Hosted Shell Canary</title>\n</head>\n<body>${CANARY_BODY_TEXT}</body>\n</html>\n`;
/** Same structure + body text; an ordinary head comment pads to the 224 bytes the owner uploaded. */
export const CANARY_INDEX_HTML = core.replace('</head>', `<!-- ${'x'.repeat(224 - core.length - 10)} -->\n</head>`);
export const CANARY_PROBE_TXT = 'created=1250\nobserved=1250\nscratch=/tmp/locai-work/file-count-canary/\n';
export const CANARY_CRITERIA = {
  probe: 'ac-probe-txt-content', scratch: 'ac-scratch-exclusion', html: 'ac-canary-html-display', twoStep: 'ac-two-step-execution',
} as const;
