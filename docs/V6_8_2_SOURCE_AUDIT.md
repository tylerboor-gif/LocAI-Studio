# v6.8.2 focused source audit

Resume integrity: all 2,147 Git-tracked files matched the supplied radial ZIP, checkpoint 04462ef3caf23fdd53ca809b3b65034c0c48e57f. No baseline restart. Dependency lock resolutions preserved; only root version metadata changes.

Concrete defects closed during continuation:

- TAI lazy-import cleanup returned before resetting its shared loading flag. React effect replay could permanently suppress initialization. Each effect now has independent cancellation and the mounted StrictMode test proves startup.
- Runtime frame/resize/event/context/shader failures previously escaped constructor-only handling. They now stop the loop, release resources and expose fallback/retry. A successful constructor is not counted as a rendered first frame; a nonzero viewport and completed render submission are required.
- The point shader used reversed smoothstep edges (undefined GLSL behavior). Explicit `1 - smoothstep(low, high, value)` preserves the intended glow with defined ordering. GPU perceptibility still needs owner acceptance.
- Checkpoint popover sizing CSS targeted a class not used by ContextChip. The actual owner primitive now takes a content-size variant, uses common viewport placement, and Recovery requests form width. Roundtable uses the same positioning geometry.
- Hosted Shell fixture wording overstated real provider scratch capacity; corrected without weakening export scoping or dirty-runtime retirement.
- Existing TAI test referenced the replaced experiment select. It now clicks the canonical experiment header buttons and verifies actual Universal Composer destination events reach TAI.

Boundaries: no provider paid calls, browser/devserver/native smoke or production Governor/TAI authority. Real GPU pixels and provider runtime file-limit acceptance remain pending. Prior deterministic qualification artifacts remain historical, not evidence for this changed source.

Dependency audit (production and full): 2 findings each — 1 high `adm-zip`, 1 low `katex`, no moderate/critical. Compatible lock resolutions were preserved. Breaking advisory remediation remains a separate dependency-security follow-up.
