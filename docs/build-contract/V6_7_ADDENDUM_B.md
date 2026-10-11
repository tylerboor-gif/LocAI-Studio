# 24B. OWNER ADDENDUM B — ROUND-2 CORRECTIONS (2026-09-29) · wins over §§0–24 and Addendum A on conflict

**B.1 Interactions API version (amends §5.9 — reaffirms it).** Google's API-versions page (updated 2026-09-23) states
"The Interactions API and its core features are generally available in `v1`", and the Interactions reference offers both
`v1` and `v1beta`. The stable route is `POST /v1/interactions`. LocAI therefore sends core GA Interactions requests to
`v1` and uses `v1beta` only for a capability not verifiable as core-GA on `v1`. The policy is DATA
(`GEMINI_V1_CORE` in `utils/geminiTransport.ts`); the chosen version is part of the resolver decision, the request
receipt and the diagnostics label. Note: the version table's per-feature marks did not survive retrieval, so features
below the core (URL context, File Search, video input, image/Omni generation, Image Search) stay on `v1beta` until
OWNER_SMOKE A/E/F confirm otherwise. A request is never silently re-sent across versions (§4.6).
*An earlier draft of the build checkpoint proposed staying on `v1beta`; that was an error and is withdrawn.*

**B.2 Function-call association ids (amends §2.1, §5.5, §7.6, §17.5).** The plan's `call_id` requirement for the
legacy lane is corrected. Legacy `generateContent` `FunctionCall` / `FunctionResponse` associate by **`id`** (+ `name`).
Interactions `function_result` steps associate by **`call_id`** (+ `name`). Tests assert each lane with its own field name.

**B.3 Gemini thinking controls come from the shared authority (amends §7.2, §7.4).** Google publishes an official
per-model thinking-level matrix (thinking guide, updated 2026-09-25). `modelCapabilities.ts` is populated with it for every
currently supported Gemini model and every surface consumes it. Unknown models get NO inferred controls.
`gemini-flash-latest` / `gemini-flash-lite-latest` remain dynamic aliases (no exact contract, no sampling/thinking fields);
pinned `gemini-3.8-flash` is the normal default. `minimal` is valid only where the matrix lists it (never for 3.8/3.7).

**B.4 Omni pricing (amends §11.7, §14.1).** Actual cost is settled from the returned usage tokens ($1.50/M input,
$9.00/M text output, $17.50/M video output). The official conversion of 5,792 output tokens per second of 720p video is
used where it applies. Resolutions without an official preflight conversion (360p, 1080p, 4K) show an honest
unknown / low-confidence estimate — never an extrapolation from third-party prices — and the existing hard-ceiling
and unknown-cost safeguards are preserved.
