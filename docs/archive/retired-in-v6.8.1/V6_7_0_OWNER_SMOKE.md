# v6.7.0 Owner Smokes

The builder ran only deterministic, $0 checks (no provider, no network, no browser). These need you and a live key.

## 00. Do these first
1. **Interact · Gemini 3.8 Flash:** send a message. Diagnostics → the request row reads `Interactions · v1 · local state · store:false`. Text streams.
2. **Two-turn continuity:** send a follow-up. Edit the first assistant message, send again → the row notes “continuation withheld … fresh continuation chain”.
3. **Quick Ask (D):** ask “What is WASM” with grounding on. The popover looks exactly as before (label, source links, tier note) and now also shows Google’s search suggestions. Then run a **streamed Search turn in Interact** and tell me whether sources arrive; if you see “sources not returned”, send me the request row — that settles the streamed-citation wire shape and whether Search/Code/URL/File Search stream cleanly.
4. **Image (F):** plain generation on Nano Banana 2 (no Thinking control) and on Nano Banana 2 Lite (Thinking: default / Minimal / High). Only the three current exact GA image IDs appear; retired previews, Nano Banana nickname and 2.5 image are absent.
5. **Omni:** generate, then “Edit this result”. Only Omni 1.1 Flash is offered; cost settles from returned usage. With a hard ceiling set, Omni is blocked before any request.
6. **Sonnet 5.5:** thinking “Off” works (no error); change effort mid-conversation → an adaptive-thinking note in the reply; reload and change effort again → still handled.
7. **New Models:** the pill alerts only on models found since you last looked; the popover shows **Newly discovered** and **Awaiting qualification**, plus “What integrated means”.
8. **I (real browser):** the Chess canary in your browser — the Runtime-II proofs in this build use an *emulated* DOM (labelled as such), so they are not a browser proof. If verification fails, the job note and the repair brief now name the exact reason (self-test missing / skipped / threw, or which capability was denied); send me that text.
9b. **Owner-review lock:** a blocked job shows “Owner review locked until verification passes” with the failing checks; a long Worker report shows its size and **Open large**; `Build LocAI from Plan` lists **UI / UX Design**.
9c. **Sonnet 5.5 in a Hub worker:** run a task that truncates and continues; change the role's effort between the two requests — the job log (not the output) gets the adaptive-thinking note.

9. **Hub planning on Gemini 3.8 Flash:** it deliberately stays on the prompt-fallback planner until you prove native JSON planning with it (an unverified new pinned model is never promoted by a profile fact).

## Finalization visual/live checks (pending owner)
- Gemini rail: shared General/Advice/Research/Code/Writing/Concise presets, saved prompts, provider-default temperature where applicable, no editable Max Tokens.
- New Models expanded guidance wraps at narrow widths; free Model Sweep agrees with the qualification backlog and preserves failed-lookup messages.
- Hub Gemini worker: truncate/resume and confirm signed continuation with no repeated tail; independent planning stays one-shot.
- Generic supported video/PDF reaches Gemini; small inline media follows policy, larger/API-required files may temporarily egress through Google Files (48 hours).
- Composer exact estimate and settled usage agree for Gemini 3.8; dynamic aliases show Unknown until an exact served model is reported. Image/Veo/Omni pickers and Published Pricing show current lifecycle truth.

## Known limits
No selfbuild.gemini.* claim is earned by this build (it was not a Self-Build run); see the changelog.
