# gemini-4-neon recorded pages (recorded 2026-12-03)
- vertex-pricing.json: https://cloud.google.com/vertex-ai/generative-ai/pricing (redirected to /model-garden/pricing), read in Playwright Chromium
  with scripts/tai-native/Browser/page/extract.js run as the reader does (readyState complete, maxChars 60000). fetchedAt fixed. It does not name gemini-4-neon.
- The ai.google.dev pages 301 to https://aistudio.google.com/docs/<page>, a client-rendered page whose scripts come from www.gstatic.com and
  apis.google.com. The session proxy refuses those hosts (403), so Chromium here read an EMPTY body (0 chars) and no reader-text JSON could be recorded.
- raw-markdown/*.md: what aistudio.google.com/docs/<page> returns to curl (content-type text/markdown): pricing, models, models/gemini-4-neon,
  thinking, function-calling, structured-output, whats-new-gemini-4-neon. This is page SOURCE, not the reader's text (tables are markdown, not row sentences).
