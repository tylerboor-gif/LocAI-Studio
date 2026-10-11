## v6.3.1 — 10 September 2026

v6.3.1 validation supersedes the old recovered-baseline results below: targeted contracts 17 groups (pure, mocked archive and labelled source assertions); Imagine 7/7; xAI Files TTL/reconciliation mocked cases; Veo Wire 3/3; typecheck/production build. Actual final execution output is V6_3_1_TEST_RESULTS.txt. No paid or browser smoke tests; broad lint is not a gate.

# LocAI v6.3 — Test Matrix

**Cloud build environment:** isolated checkpoint-derived tree, 10 September 2026.  
**Policy:** no paid provider requests were made. A green deterministic serializer test is not described as a successful provider generation.

| Gate | Status | Evidence / boundary |
|---|---|---|
| Checkpoint identity | PASS | `LocAI_v6_3_checkpoint_02.zip`; SHA-256 `c4a6e035eb2fd6ba3448210e9f72b3c86ef48f67e853a1489ca53a6d49fb286a`. |
| Isolated v6.3 tree | PASS | Fresh Git baseline `932da25`; source ZIP preserved; v6.2.1 not used as fallback. |
| Version consistency | PASS | `npm run check:version`: `6.3.0` matches package and app constant. |
| TypeScript | PASS | Dependency-backed `npm run typecheck`. |
| Imagine Wire Lab | PASS | 7/7 pure request-shape assertions; `$0`, no fetch/provider path. |
| xAI Files cache | PASS | Mocked fetch covers multipart TTL order, expiry normalization, reconciliation, local identity/bytes, and pagination. |
| Veo wire shape | PASS | 3/3 pure assertions cover `inlineData`, first/last frames, three asset refs, options, and over-limit rejection. |
| Continue serializer | PASS | Included in Imagine deterministic gate: whole-video extension body, trim/default behavior, duration/model. |
| v6.2.1 React regression harness | NOT RUN — DEPENDENCY BLOCK | Its deliberately external `fake-indexeddb`, `linkedom`, and `react-test-renderer` QA install is absent; the restricted cloud environment cannot fetch it. No green claim. |
| Core Node script suites | PASS 85/85 | Browser-smoke verdict, migration plan, preview lifecycle, and sign-out plan tests. |
| All template/scaffold Node tests | PARTIAL 186/195 | Nine failures depend on absent `.grok/skills/og`, app-env template, or Nitro scaffold files not supplied in checkpoint 02. The 186 independent tests pass. |
| Production build | PASS | `npm run build`: version check, TypeScript, and Vite; 271 modules transformed. Chunk-size/dynamic-import notices remain warnings. |
| Diff hygiene | PASS | `git diff --check`; final archive listing/checksum recorded with release artifacts. |
| ESLint | KNOWN BASELINE FAIL | Final tree: 221 findings (165 errors, 56 warnings), exactly the recovered checkpoint count. Primarily existing React 19/ESLint 10 compiler/hook rules. v6.3 adds no net lint findings and does not claim lint green. |
| Browser/UI smoke | NOT RUN | No interactive browser proof in this cloud pass. |
| Paid xAI/OpenAI/Gemini/Kimi calls | NOT RUN BY DESIGN | User-owned local/runtime verification only. |

## User-owned paid verification order

1. Image 2.0 single generation and normal Image → Image.
2. Multi-image edit with five small sources.
3. Video 1.5 start-only, then first+last Bridge.
4. Reference/voice/audio cases separately before one mixed Composer request.
5. Classic Continue with a short 720p clip.
6. Optional Files cache reuse only after the same local reference request works without Files.

This order isolates schema/capability failures and avoids using an expensive mixed request as a debugger.
