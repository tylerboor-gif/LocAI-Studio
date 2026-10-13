Let's get Cloud-Sol 6.1 cooking. 🤘
I've verified the integrated v6.8.3.4 baseline against GitHub, inspected Claude's V4 package, and checked the actual TAI and Radial Send-To integration points.
One important instruction: Claude's V4 patch was prepared against slightly earlier TAI source. Cloud-Sol should integrate its changes into the current source, not blindly overwrite TaiCompanion.tsx.
Here's the kickoff. It authorizes implementation through the source-freeze checkpoint, but not final qualification or release promotion.
Cloud-Sol 6.1 — v6.8.3.5 Build Instructions
Copy everything below.
Mission: LocAI v6.8.3.5 — TAI Event Horizon + Image-Drop Radial
You are the primary heavyweight implementation engineer for LocAI v6.8.3.5.
Implement the two approved feature workstreams against the existing integrated v6.8.3.4 development baseline. Preserve all accepted behavior.
The planning, design exploration, initial integration investigation, and architectural decisions have already been completed. Your responsibility is implementation, integration, targeted regression coverage, and stable checkpoints.
Do not restart design research or commission new investigations.
Gate A — Establish the correct baseline
Repository: tylerboor-gif/LocAI-Studio
Verified integrated development baseline:
- Branch: v6.8.3.2 (historical branch name).
- Integrated HEAD: 39f0adaca1cbe46b449f664ac75bf8a37579a07e
- Qualified v6.8.3.4 source: ed82ddbb90a212ddf349037ec09c942440652879
- Qualification: 223/223 PASS, 17 suites
- Status: OWNER ACCEPTED / QUALIFIED / INTEGRATED DEVELOPMENT BASELINE — NOT OFFICIALLY RELEASED
Create an isolated v6.8.3.5 feature branch from the exact integrated baseline. Do not reset to an earlier corrective branch or rebuild previously qualified functionality.
If the available repository differs from this baseline, stop and report the exact difference before proceeding.
Preserve full Git history, release evidence, saved-data compatibility, financial authority, and accepted owner behavior.
Do not rerun v6.8.3.4 qualification.
Gate B — TAI image-drop radial (#33)
Implement image drag-and-drop directly onto the existing full-size TAI stage.
Required interaction:
1. User drags a local image onto TAI.
2. A clear, attractive drop-target state appears.
3. LocAI validates the actual image file.
4. The existing shared RadialSendTo opens with a condensed image preview at its center.
5. Position the radial immediately above the existing TAI composer by default.
6. Provide responsive placement when available space is constrained.
7. Selecting an eligible destination creates a genuine unsent draft with the actual image attached.
The Gallery radial already works in production and is owner-accepted. Preserve it unchanged.
Reuse existing production systems:
- src/components/RadialSendTo.tsx
- src/components/tai/TaiCompanion.tsx
- Existing radial destination/capability resolution
- Existing Gallery destination-draft handlers
- Existing source-slot semantics
- Existing model eligibility and provider readiness authority
The shared radial already exposes host integration and an onOpenDraft callback. Use the canonical host/draft boundary rather than inventing another radial or routing system.
Important integration detail: radial selection receipts do not universally contain the image bytes. Ensure the actual dropped source remains bound to the destination handoff. A successful-looking receipt without an attached image is a failure.
Preserve Gallery's neutral radial center. Only TAI's image-drop presentation uses the image-centered radial.
Acceptance includes valid PNG/JPEG/WebP, invalid files, oversized/unreadable sources, second drop, cancellation, Escape, keyboard/file-picker alternative, unavailable destinations, narrow layouts, and real attachment persistence into the unsent draft.
No file drop or destination selection may automatically trigger a provider request, upload, generation, execution, or spend.
Checkpoint Gate B: Commit and push the working implementation with targeted tests and a brief result summary.
Gate C — Event Horizon integration (#43)
Use the supplied TAI_EventHorizon_V4_Integration.zip as the primary integration source.
Claude has already completed substantial design and engineering work. Preserve reusable implementation rather than recreating it.
Relevant package contents:
- Five modules under src/components/tai/horizon/
- src/styles/60-v6835-horizon.css
- TaiCompanion.tsx integration diff
- index.css import
- Separate prototype verification harness
V4 uses a dedicated WebGL2 horizon canvas, leaving LocAI's existing Living Surface implementation unchanged.
This is the selected starting architecture.
The existing app already maintains separate Living Surface and neural TAI rendering contexts. V4 introduces a third context while the Test Lab experiment is active.
Retain this isolated approach unless a demonstrated production incompatibility prevents safe integration. Do not rewrite the application-wide Living Surface shader as an optimization experiment.
Preserve:
- Existing neural TAI renderer and node behavior.
- Existing full/mini presentation and FLIP transition.
- Original Living Surface outside the effect region.
- Original pointer-following bloom and backdrop behavior outside the local masked region.
- Existing voice/session state authority.
- Existing renderer recovery and quality safeguards.
- Test Lab containment.
Do not replace the current TaiCompanion.tsx wholesale with Claude's patched copy. Adapt the targeted changes against the integrated v6.8.3.4 source.
V4's included testing harness is reference material, not production UI.
Graphics-context creation, loss, restore, hidden-tab behavior, and disposal must be bounded and nonfatal.
If the horizon renderer fails, the existing TAI and Living Surface must remain usable.
Never leave a masked hole in LocAI's backdrop when no replacement horizon is rendering.
Gate D — Restore V2 visual character
This is a release requirement, not optional polish.
Claude's V4 implementation is the engineering starting point. Its current visual appearance is not the accepted final target.
The original V2 prototype remains the primary visual reference.
Restore:
- Deep, near-black gravitational depth.
- Strong, distinctive photon-ring illumination.
- Convincing hex-lattice gravitational distortion.
- A smooth transition between the horizon and surrounding backdrop.
- Full prominence of the existing neural TAI visualization.
- Expressive minimize/restore gravitational movement.
- A small, restrained luminous ring around mini TAI.
V4 currently uses a relatively shallow default depth and lighter violet/blue interior treatment. Improve the existing shader/color/compositing parameters rather than redesigning the graphics engine.
The dark center must not be achieved by restoring an opaque rectangular canvas background.
Preserve the existing accepted soft falloff around the neural visualization.
The current V4 mask also hides LocAI's original pointer-following light and hex effects inside the horizon's local region. This is a known composition tradeoff. Make the handoff between the original background and replacement horizon visually coherent, without abruptly cutting off the cursor bloom at the effect boundary.
Do not distort text, controls, popovers, panels, or interactive hit targets.
Event behavior:
- Rest: Subtle photon-ring luminosity breathing; minimal continuous external hex movement.
- Listening: Gentle, genuine state-driven visual response.
- Transcribing: Preserve existing state semantics; no fabricated audio levels.
- Processing: Restrained energy concentration.
- Speaking: Neural core and photon ring are primary. External hex displacement remains minimal or absent by default.
- Minimize/restore: Preserve real FLIP-driven gravitational warp, departure, and arrival effects.
- Mini: Compact ring and neural identity, without an enclosing opaque disk or visible square compositing boundary.
- Expanded: No competing background effect where the overlay does not support it.
- Reduced motion/Calm: Respect production accessibility and motion semantics.
Use real Apple/Grok session evidence only. Do not create synthetic microphone amplitude or claim provider playback data that does not exist.
The V4 prototype includes prominent experimental controls. Do not ship its testing panel as part of the final TAI presentation.
Keep essential visualization settings nested within existing controls. Advanced tuning and diagnostics belong behind progressive disclosure.
No new large panel, sidebar, or permanent experimental dashboard.
Checkpoint Gate D: Commit and push the integrated visual implementation. Include focused evidence showing the relevant presentation states. Final aesthetic acceptance belongs to the owner.
Gate E — Stabilize and freeze
Run only the targeted development checks necessary to establish a credible implementation checkpoint:
- TypeScript/typecheck.
- Production build.
- Targeted TAI integration regressions.
- Targeted radial/draft/capability tests.
- Horizon lifecycle, cleanup, fallback, and transition checks.
- Preservation of accepted Gallery behavior.
- No unintended provider calls or financial authority changes.
- Version consistency for v6.8.3.5.
Do not run the full qualification grid.
Do not repeatedly execute broad test suites to chase unrelated historical failures.
Preserve previously passing evidence. Add focused tests for new behavior rather than rewriting old tests to manufacture green results.
Record measured versus unmeasured graphics performance honestly. Cloud/headless rendering cannot certify actual Mac GPU perceptibility.
Version-bump the candidate consistently, update only necessary implementation documentation, and prepare the frozen source for qualification.
STOP BEFORE FULL QUALIFICATION.
Deliver:
1. Final committed/pushed v6.8.3.5 candidate branch and exact HEAD SHA.
2. Gate B and Gate D checkpoint SHAs.
3. Focused test/build results.
4. Short implementation/change summary.
5. Explicit remaining owner-visual and Mac GPU smoke requirements.
6. Any genuine blockers, with the observed symptom and available evidence.
Do not merge, tag RELEASE, or declare final qualification complete.
Mandatory engineering/budget rules
You are the heavyweight implementer, not the final qualification engineer.
Your budget belongs to production code, integration, and essential targeted regressions.
Do not spend substantial time generating lengthy reports, rewriting project masters, or running the final uncached qualification grid.
After Gate E, Cloud-Luna will perform the single full qualification run against frozen source and handle formal qualification documentation.
Do not make paid provider calls.
Do not independently expand into unrelated fixes or redesigns.
If an unforeseen architectural conflict blocks implementation, preserve the last good commit and report the concrete conflict. Planning/RCA decisions return to the planning session.
Do not silently substitute a simplified visual design for the approved one.
Hard exclusions
Out of scope:
- Universal Composer 2.0 / issue #37.
- Global TAI companion rollout or v6.9 promotion.
- Governor replacement or production routing authority.
- New financial or permission systems.
- Broad Living Surface redesign.
- Production Gallery radial redesign.
- Unrelated Hub corrective work.
- General voice architecture replacement.
- New experimental UI panels.
Definition of success: A committed v6.8.3.5 candidate containing a genuine image-drop-to-unsent-draft workflow and a production-integrated Event Horizon that substantially preserves V2's cinematic character, while retaining LocAI's established rendering, authority, and user-data boundaries.
Begin at Gate A and proceed through Gate E with the specified checkpoints. Stop before full qualification.