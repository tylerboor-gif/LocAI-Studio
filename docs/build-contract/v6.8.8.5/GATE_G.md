# Gate G (session 4): image and video models go through the same intake as chat models

Code: `cf0f26f4`. Tests and two fixes: `152f4386` (the Generate list is named by its repository path; an embedding method decides before predict). CI: run 47385812642 on `152f4386`, green. Nothing here was tried on Ty's Mac. Kickoff: [SESSION_4](SESSION_4.md). Previous gate report: [GATE_T](GATE_T.md).

## What was asked

An image or video model should go through the same intake as a chat model, and one record should be the one place it is written. Name the cause. Say what is built and what is left.

## The cause

A model's kind was read from its name only. `modelLifecycleRegistry` had name rules (`CLASS_RULES`, `modelClassOf`). A new id that did not look like an image or video name was taken for chat. Three more things were missing:

- `reconcileRawId` ignored what the provider says about the model. Google says what a model can do. LocAI did not read it.
- The intake's essentials, "Mark ready", the brief and the integration report were written for chat models. An image or video model was asked for a context window, thinking and tools, and never for the size, length or aspect ratio its request carries.
- A generative price gap pointed the builder at a chat record file.

## What was built

**Kind from facts.** `modelClassFrom(provider, id, facts)`. The order is:

1. A record for the id: the record's kind wins.
2. Gemini's `supportedGenerationMethods`:
   - `generateContent` means the name decides.
   - `predictLongRunning` means video.
   - An embedding method means embedding. It is checked before predict (fix in `152f4386`).
   - `predict` or `generateImages` means image.
   - `bidiGenerateContent` alone means realtime.
3. Anthropic: always chat.
4. Every other provider: the name. OpenAI, xAI, Kimi, DeepSeek, Z.ai and Alibaba report no modality, so there is nothing else to read.

**One generative record file.** `src/data/generativeModelContracts.ts`, one `GenerativeModelContract` per image or video model: price per unit, the fields its request sends, its limits and its request-shape test. Imagine Video 1.5 Lite moved in, and `xaiVideoContracts.ts` now reads it. Other image and video models are not moved. They stay in their older places: the price tables in `costs.ts`, `openai.ts`, `geminiPricing.ts`, `zai.ts` and `alibaba.ts`, and the rosters in `types.ts`, `gemini.ts`, `openai.ts` and `providerProfiles.ts`.

**Intake by kind.** The essentials for an image or video model are its id, its price and its kind. The fields its request sends come from `wireFields.ts`, one list per builder:

- OpenAI Images (`openaiImageRequest`): size, quality, count, background, output format.
- xAI image (`buildImagineTextToImageBody`): resolution, aspect ratio, quality, count.
- xAI video (`generateTextToVideo`): duration, resolution, aspect ratio, reference audio.
- Gemini image, Interactions API (`geminiImage`): aspect ratio, size, thinking.
- Veo (`buildVeoRequestBody`): aspect ratio, resolution, duration, negative prompt.
- Qwen and Wan image (`buildQwenImageSubmit`): count, size, negative prompt, seed, prompt extend, thinking, watermark.
- Wan video (`buildWanSubmit`): resolution, ratio, duration, audio, negative prompt, seed, prompt extend, watermark.
- Z.ai image (`glmImage`): quality, size.
- Z.ai video (`submitZaiVideo`): quality, audio, resolution, fps, duration.

"Mark ready" works for these models. A field the request sends and the record leaves out blocks it.

**The brief and the gaps** name `src/data/generativeModelContracts.ts` and the provider's Generate list, by repository path. They never name a chat record.

**The integration report** has four checks for a generative model: a record exists, a price resolves, Generate offers it, a request-shape test is registered. The names are `no-generative-record`, `price-unresolved`, `not-selectable:generate` and `no-request-shape-test`. The chat checks say "not applicable".

**Tests read it too.** `REQUEST_SHAPE_TESTS` and the CI probe (`ci-model-integration.mjs`) read the generative records. A new generative model's test runs in CI.

**Compare video.** The 1-second tick moved into its own component, `ElapsedClock`. Before, the tick re-rendered the whole page, finished videos included.

## What is left

- Other image and video models are not moved into the record file. Listed above.
- The Generate lists are still written by hand. So a new generative model needs a second edit: the record, and the provider's Generate list. The brief says so.
- TIA's intake and its fact gathering are still chat-only.
- Compare's history keeps images as base64. This is a suspect for the lag, to measure later.
- Compare's lag was not measured. Only the CompareVideo cause was fixed. Do not read this gate as "Compare is fast now".

## Rehearsal

`tests/hub-execution/v6885-s4-gate-g-rehearsal.ts`. One job integrates one chat model and one video model, through `integrationJob` (the path "Integrate N with the Hub" calls). No network. Each brief section names its own record file: the Gemini record for the chat model, the generative record for the video model. `requiredChecksFor` has the checks of both models.

Ty's checkpoint 3 (one generative model through intake): not run. The steps come later.

## Tests

- `tests/exact-models/v6885-s4-gate-g.ts` (new). G1: kind from facts, each provider. G2: Lite's values are the same as before the move. G3: a made-up video record added once is on every surface. G4: Lite has zero gaps, and a Veo-style id lists what it misses. G5: the briefs name the right record.
- `tests/hub-execution/v6885-s4-gate-g-rehearsal.ts` (new). Above.
- `tests/mounted-ui/v6885-s4-compare-video-clock.tsx` (new). The running pane's clock ticks while a finished video is not re-rendered.
- Rule-19 rewrites, no proof weakened: `tests/exact-models/v6884-integration-gaps.ts` (two proofs) and `tests/mounted-ui/v6872-new-models.tsx` (two proofs). Details in `docs/TEST_DISPOSITION.md`, "Gate G (rule 19)".
- 34 files that name the changed symbols, 33 more files that touch the price and roster tables, and the probe tests (8 of 8) ran and passed unchanged.

## Cost for Ty

Paid $0. Private-cloud calls 0.

## CI result

Run 47385812642 on `152f4386`: green. Nothing verified on Ty's Mac.
