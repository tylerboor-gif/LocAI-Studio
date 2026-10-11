# LocAI Studio — Architecture Reference

**Doc version: 4.8.2** (base map is v4.3.2; read the AMENDMENT sections at the end for anything after that — the latest amendment wins on current behaviour).

**Version 4.3.2 · generated from source, not written by hand**

---

## HOW TO USE THIS FILE

This is a **map, not the territory**. It exists so a fresh chat can understand
the shape of the project without being handed 110 source files.

It contains every module's purpose and public surface, the standing rules, and
the traps that have already cost releases. It does **not** contain
implementation bodies.

**Therefore:**

- **Never write code against this file alone.** Ask for the specific file first.
  A signature tells you what a function is called, not what it does inside.
- If you are about to edit a file, say which one and ask for it. One file is a
  cheap upload; a wrong edit is not.
- If something here contradicts the actual source, **the source wins** — this
  file is generated at a point in time and the code moves.
- Treat the RULES and TRAPS sections as binding. Each one is written from a bug
  that shipped.

---

## WHAT THIS PROJECT IS

A local-first desktop-feel React app for driving generative AI across four
cloud providers, a cross-provider Compare/Roundtable space, and two local
backends.

**Stack:** React 18 + TypeScript + Vite. **No Tailwind. No PostCSS. No
component library.** Styling is `src/index.css` (~2000 lines of hand-written
CSS using custom properties) plus roughly 2,000 inline `style={{ }}` objects.

Do not propose Tailwind class syntax. It will not work. Translate any design
idea into CSS custom properties and the existing class vocabulary.

**Spaces (top-level provider areas):** xai, gpt, gemini, kimi, compare, forge,
comfy. The last two are local backends (Forge = Stable Diffusion WebUI,
unComfy = ComfyUI). Note the lowercase `u` in unComfy — it is spelled that way
everywhere in the UI. The internal SpaceId remains `comfy`.

---

## THE SHELL

One chrome, called Studio. There is no second chrome — Ty Mode was retired in
v4.2 and the pre-overhaul v4.0.3 UI is preserved as a complete, buildable tree
at `reference-v4.0.3/` in the package. Nothing imports it; tsconfig includes
only `src`.

```
topbar     StudioTopBar        wordmark (= home) · destinations · spend · version
sidebar    StudioSidebar       driven entirely by nav.ts, never per-space JSX
main       page tree           ALL PAGES STAY MOUNTED — see TRAPS
rail       StudioRail          hover-reveal overlay, or pinned as a column
composer   FloatingCommandBar  shared by nine pages; prompt drawer + controls
welcome    WelcomeLauncher     full takeover — no topbar, no sidebar, no rail
```

---

## REGISTRIES — ADD HERE FIRST

If you find yourself adding a per-space `if` branch to a component, a registry
is missing a field. That is the signal, every time.

| File | Owns |
|:--|:--|
| `src/spaces.ts` | Space identity: label, landing page, logo, tab title |
| `src/nav.ts` | Every route each space offers; Welcome intent routing |
| `src/utils/promptScope.ts` | Tab key for prompts; scope tests; `entryOnTab` |
| `src/utils/roundtable.ts` | Stance presets, speaker metadata, round/spend caps |
| `src/utils/videoCapabilities.ts` | Per-provider video: durations, aspects, $/sec, sunsets |
| `src/utils/imageCapabilities.ts` | Per-model image: blurb, typical wait, $/image |
| `src/utils/notes.ts` | Sticky and entry notes, one store keyed by scope |
| `src/utils/costs.ts` | Pricing — the only authority on money |

Lookups in `spaces.ts` and `nav.ts` **throw** on an unknown key. That is
deliberate: a miss must be visible, never a silent fall-through to whichever
branch happened to be last. That exact fall-through shipped the v3.8 Kimi bug.

---

## STANDING RULES

**1. Never build only for one setup.**
Every model list, folder and path comes from the backend or from remembered
user input. The app never probes the disk. This is the single most important
product rule.

**2. Never invent a model ID.**
See `RESEARCH_providers_2026-08-12.md` at the package root for dated,
confidence-rated provider research — read it instead of re-searching, but note
it is research, not a source of truth.

This has happened twice — `grok-imagine-image-speed` (guessed, later turned out
to exist) and `aurora` (which is the xAI *space codename*, not a model, and was
shipped into a dropdown). Model IDs come from the provider catalogs
(`api.ts`, `openai.ts`, `gemini.ts`, `kimi.ts`) or from the backend
(`comfy.ts`, `forge.ts`). Prices come from `costs.ts`. If the UI cannot name
where a model came from, it does not render it.

**3. No silent fallbacks.** See registries above.

**4. Root causes, not layers of healing.**
If a fix does not take, go read the code that already works before writing a
third variant. Two separate bugs in this project were caused by writing a new
implementation fifty lines away from a correct one.

**5. Blast-radius check** before touching anything on a shared code path or a
persistent server-side setting. The GPU lock and prompt storage both qualify;
each moves in a build of its own.

**6. Anchor edits tightly.** Never splice index ranges across unread regions.
Destructive edits have deleted unrelated code in this project before.

**7. Version discipline.** Milestones are earned. Do not reference a future
version number casually.

**8. Nothing the model asks for runs without approval.** Custom tools
(`utils/appTools.ts`) become proposal cards; the user presses Run. There is no
auto-execute path anywhere, deliberately. Tools are gated PER MODEL by an
allow-list — an unverified model gets a plain conversation, which is the safe
failure.

**9. CSS order is load-bearing.** Equal-specificity rules later in
`index.css` win. The welcome-takeover rules must stay last in the file. A
`display:none` written earlier was silently undone by a `display:flex` of equal
specificity added later, which broke the entire Welcome layout.

---

## PERFORMANCE BUDGET — NON-NEGOTIABLE

A prototype stuttered badly on real hardware. These rules are the fix, and the
machine may be holding 12 GB of model weights on the GPU at the same time.

- **`backdrop-filter` is a budget, not a texture.** It is spent on the two
  composers and nowhere else. Each layer snapshots and re-blurs everything
  behind it every frame, and they compound. Adding one is not a small change.
- **Never animate a large blur.** A 900×600 element under `blur(140px)` on a
  loop cannot be cached while moving. Use a radial gradient.
- **Reveal-on-hover is CSS**, never React state. Re-rendering a panel of live
  controls on mouse movement is what stuttered.
- **Scrims are flat `rgba`**, never blurred, and never full-page for a 288px
  drawer.
- No `background-attachment: fixed`.
- Moving overlays get `will-change: transform` and `contain: layout paint`.

---

## TRAPS — EACH ONE COST A RELEASE

**PAGES STAY MOUNTED.**
Generative pages are not unmounted on navigation; they hide with
`display:none`. Anything assuming "I am rendering, therefore I am visible" is
wrong. This shipped as seven stacked control panels in the rail — every page's
composer portalling at once. The visibility test is
`el.offsetParent !== null`, re-run when the pageKey changes. Never test
visibility during render.

**ARCHIVE MEDIA IS NOT ON THE ENTRY.**
A `HistoryEntry` carries an id; the pixels live in IndexedDB under
`prev:<id>` / `thumb:<id>` / `out:<id>`. Anything rendering an archive image
must walk that tier chain — use `useArchiveThumb()` in
`utils/archiveThumb.ts`. Rendering `entry.thumbnailUrl` directly works only for
media generated in the current session and produces a grid of blank cards for
everything else.

**HISTORY ENTRIES ARE NOT TAB-KEYED.**
An entry records a `GenerationMode` (`'text-to-image'`) and a provider
(`'openai'`) — never a tab key (`'gpt-image'`). Filtering history by the prompt
scope key returns **nothing** on every prefixed page: GPT, Gemini, Forge,
unComfy. Use `entryOnTab()` in `utils/promptScope.ts`, which matches space via
provider AND mode. The two key spaces look identical and are not.

**PRESENCE IS NOT CONTENT.**
Notes once inferred "this exists" from "this has text", while the writer
deleted empty notes — so creating one with a placeholder deleted it
immediately, and the rail widget did nothing on every tab, forever. `Note.open`
records existence separately. Keep the two questions apart in any new store.

**SCROLL: BOUNDING A CHILD IS NOT INDEPENDENCE.**
`max-height` on a child does nothing while its parent still scrolls. This
failed twice on the Gallery. The route sets
`.main-content{overflow:hidden}` via `app-shell[data-page]`, and each region
owns its overflow. Any new element in the Gallery's left column must be
`flex:none` or it steals height from the entry wall.

**PROMPT STORAGE HAS NEVER BEEN MIGRATED.**
`SavedPrompt.mode` holds the exact tab key and has since v3.3.2. It is *typed*
`GenerationMode` while *storing* tab keys, which forces `as never` at two call
sites. Widening that type touches persisted data — its own build. Do not
migrate casually.

**THE GPU LOCK.**
Only one local backend may hold VRAM at a time. The rule applies only while the
holder is *connected*, so an offline backend can never lock you out of a working
one. It touches persistent server-side state; if it changes, it changes alone.

---

## SHARED LEVERS — USE THESE INSTEAD OF EDITING NINE FILES

**`FloatingCommandBar`** is rendered by nine pages. Anything that must appear in
every composer goes there once and is delivered by **React context**, not
threaded as a prop through nine page components. This is how the prompt drawer
reached every page without touching a single page file.

**Dual controls** work by `createPortal`, not duplication: the same controlled
components are rendered twice against the same page state, so there is nothing
to synchronise and nothing can drift. If a chip is ever found holding its
*value* in internal `useState`, it would drift and must be lifted to props.

---

## WORKING STYLE

- Lead with the answer, then the mechanism, in prose.
- Own mistakes immediately and specifically, in one or two sentences, then move
  to the fix. No spiralling, no defeatism, no "this is impossible".
- Push back substantively when you disagree — it is wanted and acted on. But
  execute without debate when given a numbered list, a preference stated twice,
  or an explicit "not building yet".
- Flag confidence honestly. Unverified estimates get labelled as such.
- Prose for reasoning; tables and lists for reference data.
- Plain language for Terminal, filesystems and model formats — never talk down.
- Gate and save progress during long builds; usage limits are real and tracked.
- Deliverables carry the version suffix on both the `.zip` and the nested
  folder, plus a `Project handoff` text file detailed enough to resume cold.

---
## MODULE MAP

Purpose lines are the file's own banner comment. Exports are the public
surface only — bodies are omitted. LOC tells you what is expensive to read.

### src/

**App.tsx** · 3332 lines

**types.ts** · 295 lines
  exports: const APP_VERSION; const LOCAL_PROMPT_MODE; const IMAGE_MODELS; const VIDEO_MODELS; const ASPECT_RATIOS; const ULTRAWIDE_RATIOS; const CHAT_MODELS; const SYSTEM_PRESETS; type GenerationMode; type HistoryEntry; type SavedPrompt; type CostEstimate; type ModelInfo; type ChatModelInfo …+2 more

**nav.ts** · 234 lines
  Navigation registry (v4.1) Every route a space offers, in one place. Until this file existed the
  sidebar was 270 lines of hand-written JSX in App.tsx with one `activeSpace === 'x'` block per
  space, which is why v3.8's Kimi bug was possible: nine of ten places updated, the tenth silently
  wrong. spaces.ts fixed identity. This fixes navigation. Same rule applies — a lookup that misses
  throws rather t
  exports: fn navFor(space: SpaceId); fn spacesForIntent(intent: Intent, order: SpaceId[]); fn routeForIntent(intent: Intent, space: SpaceId); fn acceptsPrompt(page: string); const SPACE_NAV; const INTENTS; type CompareMode; type NavItem; type NavGroup; type Intent

**spaces.ts** · 153 lines
  Space registry (v3.8.1) A "space" is a top-level tab in the topbar — xAI, GPT, Gemini, Kimi,
  Compare, Forge, unComfy. Until this file existed, a space's identity was scattered across ~10
  places in App.tsx and index.css: the transition branch, the key gate, goHome, the logo JSX, the
  tab button, the sidebar section, the Page union, both label maps, the history-rail decision, and
  the accent block. v3
  exports: fn spaceConfig(id: SpaceId); fn spaceForPage(page: string); const SPACES; const SPACE_ORDER; type SpaceId; type SpaceLogo; type SpaceConfig

**main.tsx** · 15 lines
  Prevent browser from navigating to dropped files outside drop zones

**vite-env.d.ts** · 5 lines
  / <reference types="vite/client" /> Declares the ambient module types Vite provides at build
  time (CSS side-effect imports, ?url / ?raw suffixes, import.meta.env). Without this, `import
  './index.css'` in main.tsx is TS2307 — an error the build gate was skipping rather than fixing.

### src/utils/

**comfy.ts** · 1379 lines
  ComfyUI local backend client (v3.2) Talks to ComfyUI over its HTTP API, proxied to
  http://127.0.0.1:8188 so the browser sees a same-origin path and needs no CORS flags anywhere.
  WHY THIS EXISTS AT ALL. Forge cannot run Flux on Apple Silicon: its own bundled 4-bit unpacker
  (packages_3rdparty/gguf/quick_4bits_ops.py) casts through a uint16 lookup table that MPS has no
  kernel for, and Q8_0 needs ~32
  exports: fn emittedClassesWith(n: ComfyNodes); fn resolveNodes(classList: string[], info?: Record<string, ObjectInfoNode>); fn pingComfy(timeoutMs = 2500); fn fetchComfyCatalog(); fn explainComfyError(msg: string); fn uploadImage(dataUri: string, name: string); fn fetchOutputImage( filename: string, subfolder: string, type: string, ); fn buildFaceSwapJob( n: ComfyNodes, s: ComfyUIState, sourceImageName: string, faceImageName?: string, ); fn buildSaveFaceModel(n: ComfyNodes, imageName: string, modelName: string); fn buildT2I(p: BuildParams, n: ComfyNodes); fn buildI2I(p: BuildParams, n: ComfyNodes); fn buildInpaint(p: BuildParams, n: ComfyNodes); fn applyToCustomWorkflow(json: string, p: BuildParams); fn pruneGraph(g: ComfyGraph, inputNames: Record<string, string[]>) …+34 more

**api.ts** · 1000 lines
  exports: fn referenceToVideo( apiKey: string, prompt: string, referenceFiles: File[], duration: number, resolution: VideoResolution, onStatusUpdate?: (msg: string, progress?: number); fn generateTextToImage( apiKey: string, prompt: string, opts: TextToImageOptions = {} ); fn generateImage( apiKey: string, prompt: string, imageFile: File, opts: ImageEditOptions = {} ); fn generateMultiImageEdit( apiKey: string, prompt: string, imageFiles: File[], opts: ImageEditOptions = {} ); fn extendVideo( apiKey: string, prompt: string, videoUrl: string, extensionDuration: number = 6, onStatusUpdate?: (msg: string, progress?: number); fn editVideo( apiKey: string, prompt: string, videoUrl: string, onStatusUpdate?: (msg: string, progress?: number); fn calculateChatCost( model: string, inputTokens: number, outputTokens: number ); fn sendChatMessage( apiKey: string, messages: Array<{ role: string; content: string | Array<{type: string; text?: string; image_url?: {url: string}}> }>, opts: ChatOptions, onChunk: (delta: string); type TextToImageOptions; type ImageEditOptions; type VideoResolution; type VideoOptions; type ChatOptions

**forge.ts** · 700 lines
  Forge / A1111 local backend client (v3.0) Talks to Stable Diffusion WebUI Forge over its
  /sdapi/v1 surface, proxied to http://127.0.0.1:7860 so the browser sees a same-origin path. Two
  principles run through this file: 1. NOTHING about the user's models is hardcoded. Every
  dropdown is filled from what the backend reports, so an install with four hundred LoRAs and one
  with none both work without a
  exports: fn pingForge(timeoutMs = 2500); fn fetchCatalog(); fn fetchModules(); fn getActiveModules(); fn applyModulesVerified( paths: string[], onStep?: (s: string); fn setAdditionalModules(paths: string[]); fn buildFluxModulePaths(forgeRoot: string); fn explainForgeError(msg: string); fn forgeStateFromInfotext(text: string); fn describeSettings(s: ForgeUIState, seed: number, modelName: string); fn refreshCatalog(); fn composeLoras(prompt: string, stack: LoraRef[]); fn parseLoras(prompt: string); fn txt2img(p: ForgeParams, signal?: AbortSignal) …+26 more

**archiveExport.ts** · 580 lines
  Archive backup (v3.6) Until this file existed, "Export backup.json" serialized the IN-MEMORY
  history only — the sidebar working set, capped at MAX_HISTORY (50). The archive itself
  (meta:/thumb:/prev:/out:/coll:/emb: in IndexedDB, thousands of records) was never read, so the
  backup restored an index of a library whose contents were gone. The spine is the product; it now
  has a real export. Design co
  exports: fn readStorage(); fn formatBytes(n: number); fn planExport( sinceTs = 0, onProgress?: (done: number, total: number); fn buildPart( plan: ArchivePlan, partIndex: number, stateBundle: unknown, onProgress?: (done: number, total: number); fn readZip(blob: Blob); fn importArchivePart( blob: Blob, onProgress?: (done: number, total: number); const MAX_PART_BYTES; type EntryPlan; type PartPlan; type ArchivePlan; type StorageReadout; type BuiltPart; type ImportResult

**gemini.ts** · 431 lines
  exports: fn getGeminiKey(); fn setGeminiKey(key: string); fn clearGeminiKey(); fn fetchGeminiCatalog(key: string); fn geminiImage(opts: { key: string; model: string; prompt: string; sources?: Blob[]; aspectRatio?: string; signal?: AbortSignal; }); fn translateGeminiError(e: unknown); const GEMINI_KEY_STORAGE; const GEMINI_SPEND_KEY; const FALLBACK_CHAT; const FALLBACK_IMAGE; const FALLBACK_VIDEO; type GeminiModel; type GeminiContent; type CatalogResult …+2 more

**smokeTest.ts** · 339 lines
  Smoke tests (v3.9.5) Every significant defect in this project's recent history was found by the
  user looking at a screenshot, not by tooling: the Kimi tab rendering the GPT welcome, the
  archive whitelist silently eating gridId, the cloud video tabs missed in a migration, an entire
  MP4 stored as a thumbnail. The type checker is structurally incapable of seeing any of them.
  These checks are aimed at
  exports: fn runSmokeTests(onProgress?: (label: string); fn buildIssueReport(report: SmokeReport); type Severity; type CheckResult; type SmokeReport

**projectChat.ts** · 298 lines
  Project chats (v3.7) A "project" here is a per-provider workspace: a shared system instruction,
  a set of extracted files, a freeform notepad, and up to three independent chats that all inherit
  the instruction and the files. Deliberate limits, set by the user for this first pass:
  MAX_PROJECTS_PER_PROVIDER = 2 MAX_CHATS_PER_PROJECT     = 3 These are not arbitrary politeness —
  every chat in a project
  exports: fn extOf(name: string); fn isAccepted(name: string); fn extractFiles(input: File[]); fn identityLine(provider: ProviderId); fn buildSystemPrompt(project: ChatProject, provider?: ProviderId); fn projectContextChars(project: ChatProject); fn loadProjects(provider: ProviderId); fn saveProjects(provider: ProviderId, projects: ChatProject[]); fn newProject(name: string); fn newChat(title: string); fn formatBytesShort(n: number); const MAX_PROJECTS_PER_PROVIDER; const MAX_CHATS_PER_PROJECT; const PER_FILE_CHAR_BUDGET …+10 more

**seedLab.ts** · 280 lines
  Seed lab (v3.9) Lock the seed, sweep one or two parameters, and read the result as a grid. This
  is the one feature in the app that no cloud provider can offer: none of them gives you a stable
  seed across runs, so "change one thing and hold everything else still" is only possible on your
  own machine. IMPORTANT — the seed primitive already existed before this file. Both backends
  resolve, apply, repo
  exports: fn planGrid( xAxis: Axis | null, xValues: Array<string | number>, yAxis: Axis | null, yValues: Array<string | number>, seed: number, ); fn stateForCell( base: Record<string, unknown>, plan: GridPlan, cell: GridCell, ); fn describeCell(plan: GridPlan, cell: GridCell); fn estimateMinutes(cells: number, secondsPerCell: number); fn numericSweep(min: number, max: number, count: number, decimals = 1); fn forgeAxes(opts: { samplers: string[]; schedulers: string[]; checkpoints: string[]; loraNames: string[]; }); const MAX_CELLS; type AxisOption; type Axis; type GridCell; type GridPlan

**management.ts** · 240 lines
  exports: fn centsToUsd(input: unknown); fn validateMgmtKey(key: string); fn listApiKeys(key: string, teamId: string); fn updateApiKeyAcls( key: string, apiKeyId: string, aclStrings: string[] ); fn listModels(key: string, teamId: string); fn listEndpoints(key: string, teamId: string); fn getCreditBalance(key: string, teamId: string); fn getSpendingLimits(key: string, teamId: string); fn setSpendingLimit(key: string, teamId: string, limitCents: number); fn getMonthUsage(key: string, teamId: string); fn getInvoicePreview(key: string, teamId: string); fn testInferenceConnection(apiKey: string); type MgmtApiKey; type MgmtModel …+6 more

**roundtable.ts** · 231 lines
  Roundtable (v3.10) Four providers in ONE conversation, each hearing the others and answering in
  turn, until a round limit is hit and the user has to say something. THE MEMORY PROBLEM DOES NOT
  EXIST. All four APIs are stateless — none of them remembers a conversation server-side, and
  every turn already replays the full transcript. So there is no cross-provider session id to
  synchronise: the transcr
  exports: fn roundsFor(cfg: Pick<RoundtableConfig, 'rounds'>); fn viewFor( speaker: Speaker, transcript: RoundtableMessage[], ); fn systemFor( speaker: Speaker, cfg: RoundtableConfig, projectContext: string, ); fn nextSpeaker( cfg: RoundtableConfig, transcript: RoundtableMessage[], sinceIndex: number, ); fn roundsUsed( cfg: RoundtableConfig, transcript: RoundtableMessage[], sinceIndex: number, ); fn lastHumanIndex(transcript: RoundtableMessage[]); fn readVerdict(text: string); const SPEAKER_META; const MAX_ROUNDS; const DEFAULT_SPEND_CEILING; const STANCE_PRESETS; type Speaker; type RoundtableConfig; type StancePreset …+1 more

**embeddings.ts** · 220 lines
  Semantic search over the archive Each record's PROMPT is embedded once and cached forever at
  emb:<id>; searches embed only the query and rank by cosine entirely in the browser. v3.9.5 — TWO
  BACKENDS. 'local'  — all-MiniLM-L6-v2 running in this browser via transformers.js. 384 dims. No
  key, no per-query cost, nothing leaves the machine after the one-time model download. 'openai' —
  text-embedding-3-
  exports: fn getEmbedBackend(); fn setEmbedBackend(b: EmbedBackend); fn ensureEmbeddings( records: Array<{ id: string; prompt?: string }>, apiKey: string, onProgress?: (done: number, total: number); fn semanticRank( query: string, apiKey: string, candidateIds: string[], onStatus?: (msg: string); fn embeddingStats(); fn clearEmbeddings(which?: EmbedBackend); const LOCAL_MODEL_ID; type EmbedBackend

**metadata.ts** · 214 lines
  Generation metadata embed/extract C1 (v2.5): every image LocAI Studio downloads carries its full
  generation record inside the file itself — prompt, model, settings, provider, timestamp — so a
  file can round-trip back into the Gallery years later with everything intact. PNG gets an iTXt
  chunk (keyword "grokstudio", UTF-8 JSON); JPEG gets a COM segment ("GROKSTUDIO:" + JSON) right
  after SOI. Both ar
  exports: fn embedMetadata(bytes: Uint8Array, meta: EmbeddedMeta); fn extractMetadata(bytes: Uint8Array); type EmbeddedMeta; type ExtractResult

**appTools.ts** · 195 lines
  App tools (v4.3.2) Custom function calling: tools the MODEL may ask the APP to run. This is the
  opposite direction from the hosted tools already wired in api.ts (web_search, x_search,
  code_interpreter, image_generation) — those execute on the provider's machines and return text.
  These execute here, on the user's machine, and can spend money or write to the archive. Because
  of that, three rules are
  exports: fn appTool(name: string); fn supportsTools(model: string | undefined); fn providerSupportsTools(apiBase: string | undefined); fn toolSchema(t: AppTool); fn toolsForRequest(model: string | undefined, apiBase: string | undefined); fn parseToolArgs(raw: string); const APP_TOOLS; type AppToolArgSpec; type AppTool; type ToolProposal

**promptScope.ts** · 186 lines
  Prompt scoping (v4.1) A saved prompt's `mode` field has, since v3.3.2, been the EXACT tab it was
  saved on — 'comfy-txt2img', 'gemini-video', 'compare-t2i'. That is the right data model. What
  was wrong was the way it got computed: a twelve-branch ternary in App.tsx, repeated verbatim in
  three places, every branch cast `as never` to get past the fact that GenerationMode does not
  contain any of those
  exports: fn promptScopeKey(page: string, compareMode?: CompareMode); fn spaceForScope(key: PromptScopeKey); fn promptInScope( promptMode: string, currentKey: PromptScopeKey, breadth: ScopeBreadth, ); fn scopeLabel(key: PromptScopeKey); fn entryOnTab( entry: { mode?: string; provider?: string }, pageKey: PromptScopeKey, ); type PromptScopeKey; type ScopeBreadth

**kimi.ts** · 185 lines
  Kimi / Moonshot (v3.8) OpenAI-compatible at https://api.moonshot.ai/v1, proxied through /kimi in
  dev. Because the request/response shape matches, sendChatMessage drives this provider unchanged
  — the same way it already drives GPT via an apiBase. What is DIFFERENT about Kimi, and why this
  file exists rather than a two-line config object: • /v1/users/me/balance returns a REAL account
  balance. Every
  exports: fn getKimiKey(); fn setKimiKey(key: string); fn clearKimiKey(); fn kimiCostFor(model: string); fn fetchKimiCatalog(key: string, signal?: AbortSignal); fn fetchKimiBalance(key: string, signal?: AbortSignal); const KIMI_SPEND_KEY; const KIMI_API_BASE; const KIMI_PRICING; const FALLBACK_KIMI_CHAT; type KimiModel; type KimiCatalogResult; type KimiBalance

**imageCapabilities.ts** · 172 lines
  Image capability registry (v4.2) The companion to videoCapabilities.ts. Same decision, same
  shape: one curated registry describing what each model actually does, rather than a bare list of
  IDs in a <select> that tells you nothing about which to pick. PROVENANCE — this matters more
  than the contents. Every id below was read out of this codebase (the model option lists in the
  provider pages and the
  exports: fn imageProvider(id: ImageProviderId); fn imageModel(modelId: string); fn estimateImageRun(modelId: string, count: number); const IMAGE_PROVIDERS; type ImageProviderId; type ImageModel; type ImageCapability

**openai.ts** · 141 lines
  OpenAI provider utilities (v2.8) Live-first model handling: we fetch /openai/v1/models and
  CURATE the response rather than hardcoding a lineup that drifts. Fallback constants exist only
  for the offline/error case and mirror what the user's own key listed on Jul 25, 2026. Pricing
  figures are estimates from public trackers — the tokenizer tool labels them as such; actual
  spend comes from response.us
  exports: fn chatCostUSD(model: string, inTok: number, outTok: number); fn curateModels(ids: string[]); fn fetchOpenAIModels(apiKey: string); fn validateImageSize(size: string); const OPENAI_CHAT_PRICING; const OPENAI_CHAT_FALLBACK; const OPENAI_IMAGE_FALLBACK; const OPENAI_CODE_FALLBACK; const OPENAI_SYSTEM_PRESETS; const OPENAI_CODE_PRESETS; type OpenAIModelInfo

**files.ts** · 139 lines
  xAI Files API client (via the /v1 Vite proxy → api.x.ai). Covers: list, delete, upload,
  download-as-blob, and public-URL create/revoke. All destructive actions (delete file, revoke
  URL) are surfaced in the UI behind an explicit confirm — this module just performs the request.
  Docs: https://docs.x.ai/developers/files  ·  .../files/public-urls
  exports: fn listFiles( apiKey: string, opts: { limit?: number; order?: 'asc' | 'desc'; sortBy?: 'created_at' | 'filename' | 'size'; filter?: string } = {} ); fn deleteFile(apiKey: string, fileId: string); fn uploadFile( apiKey: string, file: File, opts: { purpose?: string; expiresAfter?: number } = {} ); fn fetchFileObjectUrl(apiKey: string, fileId: string); fn createPublicUrl( apiKey: string, fileId: string, expiresAfter: number = DEFAULT_PUBLIC_URL_EXPIRY_SECONDS ); fn revokePublicUrl(apiKey: string, fileId: string); fn fileBytes(f: XaiFile); fn fileType(f: XaiFile); fn isPublicEligible(f: XaiFile); const DEFAULT_PUBLIC_URL_EXPIRY_SECONDS; const MIN_PUBLIC_URL_EXPIRY_SECONDS; const MAX_PUBLIC_URL_EXPIRY_SECONDS; const PUBLIC_ELIGIBLE_TYPES; const MAX_PUBLIC_FILE_BYTES …+1 more

**idb.ts** · 139 lines
  Tiny IndexedDB key-value store for full-resolution image data URIs. Rationale: keeping every
  history entry's full base64 image in the JS heap (React state) is the main cause of tab crashes
  after many generations. We move full images to IndexedDB and keep only small thumbnails in
  memory; full images load on demand (lightbox, download, send-to-another-tab, redo). All
  functions fail soft: on any erro
  exports: fn idbPut(key: string, value: IdbValue); fn idbGet(key: string); fn idbDelete(keys: string | string[]); fn idbKeys(prefix: string); fn idbClear(); fn makeThumbnail(dataUri: string, maxDim = 240, quality = 0.7); const idbKeyOut; const idbKeyIn; type IdbValue

**videoCapabilities.ts** · 113 lines
  Capability registry (v3.11) Scoped DELIBERATELY to Compare's video modes as a trial. If it holds
  up here, the same shape can replace the hardcoded provider lists elsewhere; if it does not, it
  is one file to delete rather than a refactor to unpick. The immediate reason it exists: OpenAI
  shuts down the Sora 2 models and the Videos API on 24 September 2026. A third of this tab has a
  known expiry date
  exports: fn videoProvidersFor( mode: 't2v' | 'i2v', hasKey: Record<VideoProviderId, boolean>, ); fn isSunset(p: VideoCapability, now = new Date(); fn estimateRun( providers: VideoCapability[], seconds: Record<string, number>, ); const VIDEO_PROVIDERS; type VideoProviderId; type VideoCapability

**notes.ts** · 106 lines
  Notes (v4.3) Two surfaces, ONE store. Tab sticky   — a standing observation about a page.
  "Doesn't handle perspective well." Scoped to the tab key, so it follows the page rather than the
  provider or the session. Entry note   — about one generation. "Waste of credits." Scoped to the
  generation id. They are different objects, as agreed, but they are the same SHAPE in the same
  store, differing only b
  exports: fn loadNotes(); fn saveNotes(map: NoteMap); fn putNote(map: NoteMap, scope: NoteScope, patch: Partial<Note>); fn tabNotes(map: NoteMap); fn excerpt(text: string, max = 90); const entryScope; const isEntryScope; type NoteScope; type Note; type NoteMap

**download.ts** · 100 lines
  Detect the real image format from magic bytes so the saved file's extension and MIME type match
  its actual contents. This matters for macOS Finder / QuickLook, which fails to generate
  thumbnails when a file's extension lies about its bytes (e.g. JPEG data saved as ".png"). xAI's
  Imagine API can return JPEG, PNG, or WebP depending on model/resolution, so we sniff rather than
  assume.
  exports: fn downloadDataUrisAsZip(dataUris: string[], baseName: string, meta?: EmbeddedMeta); fn downloadDataUri(dataUri: string, filename: string, meta?: EmbeddedMeta)

**costs.ts** · 96 lines
  Pricing from official docs.x.ai: - Image generation: $0.05 per image (flat regardless of
  resolution) - Image editing: $0.05 per image (input + output both billed = ~$0.10 effective) -
  Video: $0.08 per second regardless of resolution
  exports: fn estimateCost( mode: GenerationMode, duration?: number, resolution?: string, count: number = 1, model?: string, imageRes?: string ); fn formatCost(amount: number); fn getEstimatedWait( mode: GenerationMode, duration?: number, resolution?: string )

**videoFrame.ts** · 96 lines
  Reliable video frame capture (v3.0) Modeled on the sidebar's VideoThumb, which has always
  worked, because it captures from a video element that is MOUNTED IN THE DOM and has actually
  decoded frames. The previous page-side implementation used a DETACHED element with
  preload='metadata' and waited for 'loadeddata' — an event Safari never fires for detached
  elements, so every capture silently timed ou
  exports: fn captureVideoFrame( url: string, maxWidth = 480, quality = 0.8, )

**zip.ts** · 96 lines
  Minimal, dependency-free ZIP writer using the "store" method (no compression). PNG/JPEG are
  already compressed, so storing is fine and keeps this tiny + correct. Produces a standard .zip
  that macOS/Windows/Linux all open natively.
  exports: fn crc32(buf: Uint8Array); fn createZip(entries: ZipEntry[])

**archiveThumb.ts** · 92 lines
  Archive thumbnail hydration (v4.3) Media is NOT stored on a history entry. The entry carries an
  id; the pixels live in IndexedDB under prev:/thumb:/out: keys. Anything that renders an archive
  image has to walk that tier chain. The Welcome strip shipped in v4.2.1 doing `<img
  src={entry.thumbnailUrl}>`, which is empty for anything loaded from the archive rather than
  generated in this session — hence
  exports: fn useArchiveThumb( id: string, mode: string | undefined, seed?: string, )

**chatArchive.ts** · 82 lines
  Filing chat-born images (v3.9.6.4) An image from a hosted tool arrives as a complete data URI
  already in memory, so there is nothing to download and no CORS to negotiate — filing it is the
  same call every generate tab makes. What was missing was only the wire. These land in a
  dedicated "Chat" collection. Chat images are often throwaway and grids already made archive
  growth a live concern, so auto-
  exports: fn ensureCollectionNamed(name: string); fn buildChatImageEntry( dataUri: string, ctx: ChatImageContext, collectionId: string | null, ); const COMPARE_IMAGE_COLLECTION; const COMPARE_VIDEO_COLLECTION; const ensureChatCollection; type ChatImageContext

### src/hooks/

**useStorage.ts** · 697 lines
  exports: fn getApiKey(); fn setApiKey(key: string); fn clearApiKey(); fn useHistory(); fn useSavedPrompts(); fn useSavedSystemPrompts(); fn exportAllData(inMemoryHistory?: unknown[]); fn parseImportData(json: string); fn getMgmtKey(); fn saveMgmtKey(key: string); fn getTeamId(); fn saveTeamId(id: string); fn clearMgmtCredentials(); fn getLastExportAt() …+9 more

**useChatSession.ts** · 52 lines
  exports: fn useChatSession(defaults: ChatConfig); type ChatSession

### src/components/

**RoundtableWorkspace.tsx** · 670 lines
  exports: fn RoundtableWorkspace({ available, models, runSpeaker }: Props); type SpeakerRunArgs

**ComfySettings.tsx** · 608 lines
  exports: fn ComfySettings({ state, onChange, catalog, connected, mode, onRefresh, refreshing, onDiagnose, onSaveFaceModel, }: Props)

**SandboxTutorial.tsx** · 522 lines
  The interactive "Bullshit Sandbox" tutorial (v3.3.3 → v3.3.4) TyBoor wanted training wheels for
  ComfyUI: an interactive tutorial where you build a workflow by hand and learn WHY each piece
  goes where. v3.3.4 grows it into two flows (Text→Image and Image→Image) and three difficulty
  levels: L1  Order the nodes         — drag shuffled nodes into execution order. L2  Order +
  configure       — same, pl
  exports: fn SandboxTutorial()

**ProjectWorkspace.tsx** · 486 lines
  exports: fn ProjectWorkspace({ provider, accent, models, onSend, notReady }: Props); type SendArgs

**SeedLab.tsx** · 465 lines
  exports: type RunCellArgs; type RunCellResult

**HistoryPanel.tsx** · 458 lines

**ForgeSettings.tsx** · 444 lines
  Forge settings rail (v3.0) Everything here is populated from what the BACKEND reports — no model
  name, path or count is hardcoded, so an install with four hundred LoRAs and one with none both
  work unchanged.
  exports: fn ForgeSettings({ state, onChange, catalog, connected, mode, onInsertEmbedding, onRefresh, refreshing, modules = [], onDiagnose }: Props)

**ChatConfigPanel.tsx** · 438 lines
  exports: type ChatConfig

**PromptLibrary.tsx** · 399 lines
  exports: fn PromptLibrary({ prompts, onSelect, onDelete, onUpdate, onReorder, onSaveVersion, onRestore, onSendToTab, sendTargets, activeMode, scopeFilter, scopeControls, scopeLabelFor, onExport, onImport }: Props)

**ReferencePicker.tsx** · 336 lines
  Reference picker (v3.3.6 E2 → v3.4 B1/B2) Pick an image from a Gallery collection and drop it
  into a source pane. Selecting a member also pre-designates that collection for the next
  generation (so themed iteration files itself). v3.4: the popover is portaled to document.body
  with fixed positioning so neighbouring SourcePanels (overflow:hidden) can no longer clip it.
  Click- outside closes it.
  exports: fn ReferencePicker({ onPick, label = 'From collection', compact = false }: Props)

**WelcomeLauncher.tsx** · 322 lines
  Welcome launcher (v4.1) The flat entry point. Every other surface in this app asks you to choose
  a provider before it will show you anything; this one asks what you want to make and works out
  where that lives. WHAT IT DELIBERATELY DOES NOT DO: pick a model. Model lists belong to the
  pages and backends that own them — xAI's live in api.ts, the local ones come off the ComfyUI and
  Forge catalogs at r
  exports: fn WelcomeLauncher({ onLaunch, unavailable, gpuHolder, onExit, onOpenGallery, recents, onOpenRecent }: Props)

**ArchiveBackup.tsx** · 316 lines
  exports: fn ArchiveBackup({ history, onImported, onRestoreState }: Props)

**FloatingCommandBar.tsx** · 285 lines

**TipsPanel.tsx** · 261 lines
  exports: fn TipsPanel({ mode }: Props)

**DiagnosticsPanel.tsx** · 240 lines
  exports: fn DiagnosticsPanel(); fn EmbeddingSettings({ hasOpenAiKey }: { hasOpenAiKey?: boolean })

**SourcePanel.tsx** · 219 lines

**CardMarquee.tsx** · 195 lines
  exports: fn CardMarquee({ children, speed = 0.4, gap = 10, resumeAfterMs = 2500 }: Props)

**PromptDrawer.tsx** · 193 lines
  Prompt drawer (v4.1.5) The mockup mounts prompts on the COMPOSER, not in a sidebar or a rail: a
  "Prompts" chip beside the model, opening upward into a searchable popover. That is right — a
  saved prompt is something you reach for while writing one, so it belongs where you are typing.
  The delivery mechanism is context rather than props. FloatingCommandBar is shared by nine pages,
  each rendering it t
  exports: fn ControlsSlotProvider( { slot, pageKey, children }: { slot: HTMLElement | null; pageKey: string; children: ReactNode }, ); fn useControlsSlot(hostRef: React.RefObject<HTMLElement | null>); fn PromptDrawerProvider({ value, children }: { value: DrawerValue; children: ReactNode }); fn PromptDrawerChip(); fn useSlashPalette( value: string, commands: SlashCommand[], ); const BASE_SLASH_COMMANDS; type SlashCommand

**Chip.tsx** · 154 lines
  exports: fn Chip({ children, onClick, active, hasDropdown, icon, small, title }: ChipProps); fn DropdownChip({ label, options, value, onChange, icon, title }: DropdownChipProps); fn aspectGraphic(value: string)

**StickyNote.tsx** · 148 lines
  Sticky note (v4.3) One note per tab, floating over the canvas, always editable. Geometry is
  stored as PERCENTAGES of the viewport rather than pixels. A note dragged to the right edge of a
  wide window and stored at x:1400 would sit outside a narrower one, and there is no way to drag
  back something you cannot see. Percentages also mean it lands somewhere sensible on a different
  screen. Pointer event
  exports: fn StickyNote({ label, note, onChange, onCollapse, onDismiss }: Props); fn StickyWidget( { text, onExpand }: { text: string; onExpand: ()

**StudioRail.tsx** · 146 lines
  Studio settings rail (v4.1.1) v4.1.0's rail wrapped the OLD rail chain, which on a generate page
  terminated in HistoryPanel. Retiring HistoryPanel from Studio therefore left the entire right
  side of the app empty — the rail did not become a settings rail, it stopped existing. This owns
  its own content instead, so it can never resolve to nothing. Order is deliberate: the page's own
  controls first,
  exports: fn StudioRail({ pageLabel, pinned, onTogglePin, children, spend, queueCount, emptyNote, onControlsSlot, noteWidget, history, }: Props); fn StudioPageHeader({ space, page, hint, }: { space: string; page: string; hint?: string }); type SpendChip

**CloudStudio.tsx** · 143 lines
  exports: const cloudPill

**ChatMedia.tsx** · 133 lines
  Chat media (v3.9.6) Grok 4.5 with "Imagine in chat" enabled does NOT return an image part or a
  tool-call block — it returns ordinary markdown in the text stream: ![A dog](https://imagine-
  public.x.ai/images/a-friendly-golden-retriever.jpg) So nothing needed wiring on the request side
  at all. What was missing was purely rendering: the chat bubble printed the markdown source
  because the inline render
  exports: fn splitMedia(text: string); fn hasMedia(text: string); fn MediaBlock({ seg }: { seg: MediaSegment }); fn imageFromClipboard(e: React.ClipboardEvent); type MediaSegment

**MaskCanvas.tsx** · 132 lines
  Mask canvas (v3.0) Paint the region to repaint. Forge expects a black-and-white mask the same
  size as the source: white = change this, black = leave alone. Unlike GPT's prompt-guided
  "masks", this is honoured pixel-for-pixel by the sampler.
  exports: fn MaskCanvas({ src, brush, onMaskChange, erasing = false, clearSignal = 0 }: Props)

**ToolProposalCard.tsx** · 124 lines
  Tool proposal card (v4.3.2) A model asked the app to do something. This is where the user
  decides. The card is the ONLY route from a tool call to an execution. There is no auto-run path
  anywhere in the codebase, deliberately: a model that can spend credits or write to the archive
  without a click is a different product than the one this is meant to be. Edit drops the
  arguments into the fields direc
  exports: fn ToolProposalCard({ proposal, providerLabel, costHint, onRun, onCancel }: Props)

**StudioTopBar.tsx** · 115 lines
  Studio top bar (v4.1) The Studio chrome's destination row: Welcome, then every space in
  SPACE_ORDER. Ty Mode keeps the original topbar untouched in App.tsx — this renders instead of
  it, never alongside. Two things it owns that the old bar did not: 1. Welcome as a first-class
  destination rather than an overlay that only the xAI space could show. 2. The one-local-backend-
  at-a-time lock, made visible
  exports: fn compareSplit(responders: Array<keyof typeof SPEAKER_TINTS>); fn StudioTopBar({ mark, version, onOpenReleases, activeSpace, onWelcome, onGoWelcome, onSwitchSpace, gpuHolder, compareResponders, }: Props); const SPEAKER_TINTS

**ResultPanel.tsx** · 110 lines

**SettingsRail.tsx** · 101 lines
  Settings rail (v4.1) The right rail stops being a history shelf and becomes the settings surface
  for whatever page is open. History moved to the Gallery, where it was always duplicated anyway.
  PERFORMANCE, because this cost us once already. The reveal is driven entirely by CSS :hover /
  :focus-within on the wrapper — NOT by React state. Hovering the edge must not re-render a panel
  full of live cont
  exports: fn SettingsRail({ title, pinned, onTogglePin, children }: Props); fn RailHost({ studio, title, pinned, onTogglePin, children, }: { studio: boolean; title: string; pinned: boolean; onTogglePin: (n: boolean)

**GenerationShell.tsx** · 96 lines
  exports: fn GenerationShell({ header, sources, result, commandBar, tips, loading }: Props)

**CollectionPicker.tsx** · 92 lines
  Pre-designate a Gallery collection (v3.2.6) Collection membership has always lived on the
  archive record, filed after the fact by dragging a card. This picks the destination BEFORE the
  generation, so a themed run — twenty attempts at one idea — files itself as it goes instead of
  leaving twenty cards to sort later. Definitions live at coll:<id> exactly as the Gallery writes
  them, so a collection cr
  exports: fn CollectionPicker({ value, onChange, refreshKey = 0 }: Props)

**ApiConsole.tsx** · 85 lines
  Direct GET console against the xAI API — lets the user verify live models, pricing, files, and
  key metadata straight from the source. Read-only by design: only GET requests, so nothing here
  can spend credits or mutate state.
  exports: fn ApiConsole({ apiKey, proxyPrefix = '', hostLabel = 'api.x.ai' }: { apiKey: string; proxyPrefix?: string; hostLabel?: string })

**ImageOptions.tsx** · 85 lines
  exports: fn ImageOptions({ aspectRatio, onAspectRatioChange, imageResolution, onImageResolutionChange, count, onCountChange, isQualityModel, showCount = true, }: ImageOptionsProps)

**ModelSelector.tsx** · 67 lines
  exports: fn ModelSelector({ models, selected, onChange }: ModelSelectorProps)

**MediaLightbox.tsx** · 60 lines
  Shared fullscreen lightbox for result panes. Click anywhere closes it (video controls are exempt
  so play/pause/scrub still work).
  exports: fn MediaLightbox({ src, isVideo, caption, onClose }: Props)

**StudioSidebar.tsx** · 55 lines
  Studio sidebar (v4.1) Renders whatever nav.ts says the space has. No per-space branches, so a
  route cannot exist in one chrome and be missing from the other. Per-page prompt counts sit on
  the right of each row: it is the only way to see where your saved prompts actually live without
  opening every tab.
  exports: fn StudioSidebar({ space, page, compareMode, onNavigate, offline, }: Props)

**CollectionSlot.tsx** · 53 lines
  Where a generation gets filed (v3.3.5.1 E1: supports multiple)
  exports: fn CollectionProvider({ values, onChange, refreshKey, children }: Ctx & { children: React.ReactNode }); fn useCollectionFiling(); fn CollectionSlot({ compact = false }: { compact?: boolean })

**LoadingOverlay.tsx** · 53 lines
  exports: fn LoadingOverlay({ message, progress, estimatedWait, mode, onCancel }: LoadingOverlayProps)

**GptTips.tsx** · 44 lines
  Collapsible tips card for the GPT space (v2.9.9) The Grok tabs have TipsPanel; the GPT space had
  nothing. Same spirit, teal accent, written for someone who has never touched an API in their
  life.
  exports: fn GptTips({ title, items, defaultOpen = false }: Props)

### src/pages/

**Releases.tsx** · 1643 lines
  Full release history — sourced from the actual dev log Tags: 🐛 bug fix · ✨ enhancement · 🎨
  UI/design · 🔌 API/integration 💡 context or lesson · ⚠️ known caveat 💡 and ⚠️ have been in use
  since the v2.x entries but were missing from this union, which is where several of the project's
  standing TS2322 warnings came from. Listing them is purely additive.
  exports: fn ReleasesPage()

**Gallery.tsx** · 1437 lines
  Gallery Browses the PERMANENT archive: every generation's prompt + settings + a small thumbnail,
  kept in IndexedDB forever (a few KB each — hundreds are cheap). Resource discipline: • This page
  is mounted ONLY while open (unmounts on tab change → memory freed) • Records render in pages of
  60 with a "Load more" button • Thumbnails are small (~240px JPEG) and cards use content-
  visibility • Full-reso
  exports: fn GalleryPage(props: Props)

**Chat.tsx** · 771 lines
  exports: fn ChatPage({ apiKey, config, messages, setMessages, onSpend, onSavePrompt, input, setInput, apiBase, costPer1M, modelCatalog, introTips, onGenerated, onRunAppTool, providerLabel }: Props)

**Compare.tsx** · 735 lines
  Compare (v2.9.5, plan item F2) One prompt, two providers, fired simultaneously. xAI controls sit
  on the left in the house black, OpenAI's on the right in GPT teal, and the split generate button
  belongs to all three. Results land in their own pane and are archived with their provider stamp
  so the Gallery keeps the comparison. Spend tracking is deliberately out of scope for this pass.
  exports: fn ComparePage({ apiKey, openaiKey, geminiKey = '', onGenerated, onSavePrompt, injectedPrompt, onPromptConsumed, mode: modeProp, onModeChange, gptChatModels = [], kimiKey = '', kimiModels = [], onSpend }: Props)

**Account.tsx** · 623 lines
  exports: fn AccountPage({ totalSpend, history, apiKey, onLogout, onImportHistory, onImportPrompts, onCreditBalanceChange, }: Props)

**ComfyImage.tsx** · 610 lines

**GeminiChat.tsx** · 499 lines
  exports: fn GeminiChatPage({ apiKey, models, config, onSpend, resetKey }: Props); fn GeminiChatConfigPanel({ models, config, onChange, onNewConversation, }: { models: GeminiModel[]; config: GeminiChatConfig; onChange: (patch: Partial<GeminiChatConfig>); type GeminiChatConfig

**ComfySandbox.tsx** · 491 lines
  exports: fn ComfySandboxPage({ state, catalog, connected }: Props)

**ForgeImage.tsx** · 469 lines

**ImageToVideo.tsx** · 422 lines

**GptVideo.tsx** · 390 lines
  Sora video (v2.9.5, plan item F1) Verified shape from OpenAI's video-generation guide (Jul
  2026): POST /v1/videos                  → job { id, status } GET  /v1/videos/{id}             →
  status: queued | in_progress | completed | failed GET  /v1/videos/{id}/content     → the
  finished MP4 bytes Drop a source image and it becomes image-to-video via the input_reference
  file part (multipart), otherwis
  exports: fn GptVideoPage({ apiKey, onGenerated, onSpend, enqueueGeneration, queueCounts, injectedPrompt, onPromptConsumed, injectedImageUri, onImageConsumed, onSavePrompt, }: Props)

**MultiImageEdit.tsx** · 386 lines

**CompareVideo.tsx** · 362 lines
  exports: fn CompareVideoPage({ mode, hasKey, runVideo, onGenerated, onSavePrompt, onSpend }: Props); type VideoRunArgs; type VideoRunResult

**ImageToImage.tsx** · 347 lines

**TextToVideo.tsx** · 341 lines
  exports: fn TextToVideoPage({ apiKey, onGenerated, onSavePrompt, injectedPrompt, onPromptConsumed, onSpend, enqueueGeneration, queueCounts, onThumbnailCaptured, onSendToCapture, }: Props)

**GeminiVideo.tsx** · 319 lines

**ReferenceToVideo.tsx** · 317 lines

**GptImage.tsx** · 309 lines
  GPT Image Studio (plan item C) Generation via /openai/v1/images/generations; drop a source image
  and the same prompt drives /openai/v1/images/edits instead. Honest copy note: GPT Image edits
  are GUIDED REGIONAL EDITING — the model treats the source as strong guidance and regenerates, it
  does not do pixel-exact inpainting. Results terminate in the shared Gallery with provider
  'openai'.
  exports: fn GptImagePage({ variant, apiKey, models, onGenerated, onSpend, enqueueGeneration, queueCounts, injectedPrompt, onPromptConsumed, injectedImageUri, onImageConsumed, onSavePrompt, }: Props)

**MatchThumbnail.tsx** · 306 lines
  Match Thumbnail + Add Entry Pane 1 (Match): bulk-drop downloaded generation images; each is
  attached to its blank Gallery card by timestamp (filename Date.now() 13-digit → else file date;
  ±5 min, nearest thumbnail-less record wins). Pane 2 (Add Entry): bulk-drop EXTERNAL generations
  (grok.com / Grok app) to catalog them as new Gallery records — images become image-to-image
  entries, MP4s become ima
  exports: fn GalleryMaintenance({ metas, onChanged }: { metas?: MetaRecord[]; onChanged?: ()

**TextToImage.tsx** · 304 lines
  Module-level Set to dedup auto-downloads across StrictMode double-mounts
  exports: fn TextToImagePage({ apiKey, onGenerated, onSavePrompt, injectedPrompt, onPromptConsumed, onSendToI2I, onSendToI2V, onSendToMulti, onSendToR2V, onSpend, enqueueGeneration, queueCounts, }: Props)

**GeminiImage.tsx** · 299 lines
  exports: fn GeminiImagePage({ variant, apiKey, models, onGenerated, onSpend, injectedPrompt, onPromptConsumed, injectedImageUri, onImageConsumed, onSavePrompt, }: Props)

**Home.tsx** · 275 lines
  Mirrors the subset of App's Page union that the welcome tiles link to. 'code' was missing, so
  the Code tile was a type error the gate was skipping.
  exports: fn HomePage({ history, onNavigate, onImportHistory, onExport }: Props)

**Files.tsx** · 271 lines
  exports: fn FilesPage({ apiKey }: Props)

**Projects.tsx** · 258 lines
  Projects (v2.6 first pass) A project is a workspace with intent: a goal, pinned prompts, pinned
  generations, and a freeform notepad. Everything REFERENCES the existing library/archive —
  nothing is duplicated, deleting a project never deletes prompts or generations. Provider-neutral
  by construction (ids only).
  exports: fn ProjectsPage({ projects, createProject, updateProject, deleteProject, prompts, onUsePrompt, activeProjectId, setActiveProjectId, }: Props); type Project

**VideoToFrame.tsx** · 233 lines
  exports: fn VideoToFramePage({ onSendToI2V, onSendToI2I, onSendToMulti, onSendToR2V, onGenerated, injectedFrame, onFrameConsumed, injectedVideoUrl, onVideoConsumed, }: Props)

**ForgeBackend.tsx** · 228 lines
  Backend (v3.0) The honest "what does this thing actually see?" page. Nothing here probes your
  filesystem — you tell us where your folders are, and we assemble the launch line for you to
  copy. Which is also why this works for someone whose models live nowhere near yours.
  exports: fn ForgeBackendPage({ connected, checking, catalog, onCheck, onRefresh, refreshing, checkpoint, modules }: Props)

**KimiHome.tsx** · 226 lines
  exports: fn KimiHome({ onNavigate, apiKey }: Props)

**VideoRepair.tsx** · 224 lines
  Repair videos (v3.0) Video clips used to be deleted once an entry aged past the 50-entry history
  cap — images survived via their permanent 640px preview, but a video had no permanent tier, so
  the blob WAS the only copy. That's fixed going forward; this tool re-attaches the clips you
  still have on disk to the entries that lost them. Matching is by id in the filename, then by
  timestamp proximity, an
  exports: fn VideoRepair({ records, onChanged }: { records: RepairRecord[]; onChanged?: ()

**RepairImage.tsx** · 195 lines
  Re-encodes images through a canvas at native resolution to produce clean, well-formed PNGs that
  macOS Finder/QuickLook can thumbnail. Supports bulk drop; a single file downloads directly,
  multiple files download together as a .zip.
  exports: fn RepairImagePage()

**VideoEdit.tsx** · 186 lines
  exports: fn VideoEditPage({ apiKey, onGenerated, onSavePrompt, injectedPrompt, onPromptConsumed, injectedVideoUrl, onVideoConsumed, onSpend, enqueueGeneration, queueCounts, }: Props)

**ComfyBackend.tsx** · 185 lines
  unComfy Backend page (v3.2) What is running, what it can see, and the two buttons that matter:
  reconnect, and give the memory back.
  exports: fn ComfyBackendPage({ connected, checking, catalog, state, onCheck, onRefresh, refreshing, forgeConnected, onUnloadForge, }: Props)

**GeminiAccount.tsx** · 183 lines
  exports: fn GeminiAccount({ apiKey, onKeyChange, onCatalog, spendTotal = 0, onResetSpend, sessionSpend = 0 }: Props)

**KimiAccount.tsx** · 183 lines
  exports: fn KimiAccountPage({ onCatalog, onKeyChange, spendTotal = 0, sessionSpend = 0, onResetSpend }: Props)

**GeminiHome.tsx** · 182 lines
  exports: fn GeminiHome({ onNavigate, onImportHistory, onExport }: Props)

**GptHome.tsx** · 179 lines
  GPT Studio welcome (v2.9.7) The GPT space's own front door. Same shape as the Grok welcome —
  collage backdrop, rotating line, quick tiles — but its own identity: teal accents, no aurora,
  and a collage drawn ONLY from GPT-stamped archive entries.
  exports: fn GptHomePage({ onNavigate, onImportHistory, onExport }: Props)

**GptAccount.tsx** · 160 lines
  GPT Account (key · tokenizer · console) The tokenizer runs OpenAI's o200k encoding entirely in
  the browser — exact input counts, zero network, zero cost. Output length is inherently unknown
  before a reply exists, so that side is an honest adjustable estimate; real spend comes from each
  response's usage object, shown under chat replies.
  exports: fn GptAccountPage({ apiKey, onChangeKey, onClearKey, totalSpend, lifetimeSpend, onResetLifetime, xaiSessionSpend, xaiLifetimeSpend }: Props)

**ForgeSeedLab.tsx** · 135 lines
  exports: fn ForgeSeedLabPage({ state, catalog, connected, prompt, setPrompt, negative, setNegative, onStateChange, onGenerated, lastSeed, onOpenBackend, }: Props)

**ComfySeedLab.tsx** · 123 lines
  exports: fn ComfySeedLabPage({ state, catalog, connected, prompt, setPrompt, negative, setNegative, onStateChange, onGenerated, lastSeed, onOpenBackend, }: Props)

**Login.tsx** · 58 lines
  exports: fn LoginPage({ onLogin }: Props)

---

## AMENDMENT — v4.3.3.5 (14 Aug 2026)

This file remains the 4.3.2 map. The following are additive notes for anything
that changed between 4.3.2 and 4.3.3.5. Source still wins over this document.

### Imagine 2.0 (xAI image)

- Model id: `grok-imagine-image-2.0` (in `IMAGE_MODELS` / types.ts and now in
  `imageCapabilities.ts`).
- Endpoint unchanged: `POST /v1/images/generations`.
- Must NOT send `response_format: "b64_json"` — severs the connection.
- Returns temporary URL on `imgen.x.ai`; app fetches via `/imgen` proxy and
  inlines as data URI before filing.
- **Known open defect:** the same minimal body that succeeds via raw curl hangs
  up when sent through the Vite `/v1` proxy. Quality and Speed succeed on that
  proxy. Diagnosis surface: Account → Diagnostics → Imagine 2.0 probe
  (`probeImagine20` in `utils/api.ts`).

### probeImagine20 (utils/api.ts)

- Runs minimal `{ model, prompt }` then full `{ model, prompt, quality, resolution }`
  through the app proxy.
- Returns `{ minimal, full }` each with ok, status, ms, hangUp, bodySnippet, payload.
- Wired only from DiagnosticsPanel (xAI Account passes apiKey).

### xAI Projects models

- Whitelist in App.tsx: `XAI_PROJECT_MODEL_IDS = ['grok-4.6', 'grok-4.5', 'grok-4.3', 'grok-4.20']`.
- 4.6 was already in CHAT_MODELS; the whitelist was the only gate that hid it.

### DiagnosticsPanel

- Now accepts optional `apiKey?: string`.
- Second card: Imagine 2.0 probe (only useful when apiKey is present).

---

## AMENDMENT — v4.3.4 (14 Aug 2026)

Additive notes on top of the 4.3.2 map and the 4.3.3.5 amendment. Source wins.

### Imagine 2.0 controls restored

- `generateTextToImage`, `generateImage`, `generateMultiImageEdit` all send
  quality / resolution / aspect / n for `grok-imagine-image-2.0` when set.
- Still never send `response_format: "b64_json"` on 2.0. URL responses are
  inlined via `/imgen` (FileReader data URI) so the archive holds bytes.
- Text-to-Image, Image-to-Image, Multi-Image Edit expose the Quality chip when
  2.0 is selected. Compare passes `quality: 'medium'` when the xAI model is 2.0.
- Empty 500s on some long/complex prompts remain an upstream failure mode;
  short prompts and the Diagnostics probe (minimal + full) both succeed.

### Project Settings rail

- ProjectWorkspace right pane tabs: `files | instruction | notes | settings`.
- Settings: model select + provider-native tools (persisted on `ChatProject.tools`).
  - xAI: webSearch, xSearch, codeInterpreter, imageGeneration
  - GPT: webSearch, codeInterpreter
  - Gemini: googleSearch, codeExecution
  - Kimi: none yet
- `SendArgs` carries the same flags; `makeOpenAiCompatSender` and
  `geminiProjectSender` in App.tsx pass them through (no longer hard-coded false).

### Shared MessageContent

- `src/components/MessageContent.tsx` — lightweight markdown (bold, headings,
  lists, fenced code, media). Used by Chat, ProjectWorkspace, RoundtableWorkspace.

### File map deltas

- `src/components/MessageContent.tsx` (new in 4.3.3.6, shared)
- `src/components/ProjectWorkspace.tsx` — settings pane + tools on send
- `src/utils/projectChat.ts` — `ChatProject.tools?`
- `src/utils/api.ts` — 2.0 controls on t2i / edit / multi

---

## AMENDMENT — v4.3.4.1 (14 Aug 2026)

### Project image-tool contract (matches Chat)

- Chat: `sendChatMessage(..., onImage)` → `ChatMessage.generatedImages`; content stays prose.
- Projects (≤4.3.4): no `onImage` → emitImage fell back to `onChunk('![generated image](data:...)')` → multi-MB base64 in the bubble and in IDB.
- Projects (4.3.4.1): `SendArgs.onImage` → `ProjectMessage.generatedImages`; `MediaBlock` for display; live `streamingImages` during the turn.
- `makeOpenAiCompatSender` passes `a.onImage` through to `sendChatMessage`.
- Roundtable: tools remain off by design (runner comment: argument, not searches).

### ProjectMessage

```
generatedImages?: string[]
```

---

## AMENDMENT — v4.3.4.2 (14 Aug 2026)

### Projects chrome parity with Chat

- **Composer:** `chat-composer-shell` + `chat-composer-pill` (fixed glass bar). Message list uses `paddingBottom: 120` so the last bubble clears the pill.
- **Settings rail:** `ProjectWorkspace` accepts `settingsRailEl`. Model + tools `createPortal` into a host div rendered by App inside `StudioRailHost` when `page` is any of `projects | gpt-projects | gemini-projects | kimi-projects`. Internal pane is Files / Instruction / Notes only.
- **Delete chat:** left rail ✕ per chat; confirm if the chat has messages; never leave zero chats (spawns Chat 1).

### App.tsx

- `projectSettingsRailEl` state + host in the config-panel chain.
- All four `ProjectWorkspace` mounts pass `settingsRailEl={projectSettingsRailEl}`.


---

## AMENDMENT — v4.3.5 (14 Aug 2026)

**App version:** 4.3.5 · **This architecture file revision label remains 4.3.2 as the base map; amendments are additive.**

### Projects context cost

- `buildSystemPrompt(project, provider, { filesMode: 'index' | 'full' })`
- `projectFilesFingerprint` + `ProjectChat.filesFingerprint` — full bodies when fingerprint missing/mismatch; index thereafter
- `HISTORY_MESSAGE_WINDOW = 24` via `windowMessages`
- `stripToolMarkupForWire` / `hasToolArtifacts` — wire vs UI
- Settings rail: **Re-read project files next turn** clears fingerprint for the active chat
- Header: this-turn mode, system chars, history window, ~token estimate, session spend, last usage

### Spend

- `SendArgs.onUsage` → `makeOpenAiCompatSender` uses real `costPer1M` and forwards provider usage
- Project lifetime spend still on `ChatProject.spend`

### Explicit non-goals (earmarked)

- Auto-summarize turns beyond the history window
- xAI Files API as LocAI Server / cross-provider server memory


---

## AMENDMENT — v4.3.5.1 (14 Aug 2026)

**App version:** 4.3.5.1

### Selective files
- `ChatProject.contextFileIds`: `undefined` = all (legacy), `[]` = none, ids = subset
- `resolveContextFiles` / `buildSystemPrompt` only pack the selection
- `projectFilesFingerprint` includes selection so pin changes force a full inject of the new set
- UI: `FileContextPanel` (search + All/None/Select visible)

### Roundtable
- `transcriptMode`: continuation | recent | full (`sliceTranscriptForWire` + `viewFor` opts)
- Per-speaker `tools` on config → `SpeakerRunArgs.tools` → sendChatMessage / geminiGenerate
- Files index/full via same fingerprint as Projects
- Glass `chat-composer-pill` with mode chips + token estimate

### Smoke
- `checkProjectContextSelection`, `checkRoundtableTranscriptModes` in Account diagnostics


---

## AMENDMENT — v4.3.6 (15 Aug 2026)

**App version:** 4.3.6

### Welcome
- Workspace tile grid + bloom (`--wl-bloom`) from resolved space; tile hover can shift space selection
- Recents: lift + isometric bracket metadata + Make it again (existing redo path)

### Rail
- `data-welcome="on"` on all home pages; `data-rail` never reserves grid column there; pinned rail remains fixed overlay

### Stars
- `utils/stars.ts` — `toggleFavorite`, Favorites collection, shared by Gallery + ReferencePicker
- ReferencePicker members = starred only (cap 120)

### Local gen
- Size: range sliders in Forge/Comfy settings; `locai-size-preview` event drives SourcePanel overlay
- MaskCanvas: primary-button paint only; accent preview canvas; dims fingerprint avoids scroll wipe

### Roundtable
- `overflow: hidden` on page + workspace root; transcript-only scroll


---

## AMENDMENT — v4.3.7 (15 Aug 2026)

- Roundtable route id: `compare-projects` (CSS must target this)
- MaskCanvas: visible preview canvas is sole pointer target; hidden B/W for export; `locai-source-dims` + `locai-size-preview` events
- ChatMessage.searchingTool for tool-specific busy labels
- Settings `sourceNatural` for Match source on Forge/unComfy
- Smoke: stars helper, tool-routing gate, app version

---

## AMENDMENT — v4.3.8 (15 Aug 2026)

**Doc version: 4.3.8.** Additive to the base map above. Where this amendment and
an earlier section disagree on *current* behaviour, this one wins.

### The build in one line
Roundtable composer reachable; inpaint paint visible; size preview is a real
preview; Chat/Code stop re-sending the world; tool activity becomes structured,
expandable data instead of markdown glued into the message text.

### NEW — `src/utils/chatWire.ts`

The single source of truth for what the Chat and Code tabs put on the wire.

```
CHAT_HISTORY_WINDOW = 24      // matches Projects
IMAGE_REPLAY_TURNS  = 5       // set by Ty
buildChatWire(history, systemPrompt, extraForLast) -> WireBuild
```

`WireBuild` carries `messages`, `text` (everything the tokenizer counts),
`droppedMessages`, `droppedImages`, `imagesOnWire`.

**Why it is one function and not two.** `Chat.tsx` used to build the payload
inline and estimate tokens separately, from different inputs. A number on screen
that is computed differently from the bytes on the wire is a lie with a
confident font. The sender and the estimator now call the same function; if you
change one, you have changed both.

**User text is sent verbatim.** `stripToolMarkupForWire` also removes `<span>`
tags, so it runs on assistant messages only — the Code tab exists so people can
paste markup at a model. `api.ts`'s `stripInlineMedia` remains the defensive
layer for base64 that leaks into user prose. Gated by the `chat-wire` smoke
check, which asserts both the caps and the verbatim-user rule.

### CHANGED — tool output never touches `content`

`types.ts` gains `ChatToolEvent` and `ChatMessage.toolEvents`. `api.ts` emits
via `opts.onToolEvent` instead of `onChunk`:

| Was | Now |
|:--|:--|
| code-interpreter result concatenated as ` ```python ` markdown | `ChatToolEvent { tool: 'code_interpreter', code, output }` |
| `**Sources:**` list appended to the text | `ChatToolEvent { tool: 'web_search' \| 'x_search', links }` |

This is the same reasoning as `generatedImages` in v3.9.6.4 — a chat replays its
transcript every turn, so anything parked in `content` is billed forever.
`components/ToolDisclosure.tsx` renders it collapsed-by-default. **The richer UI
is cheaper than the dump it replaced.** If you add a hosted tool, add a
`ChatToolEvent`; do not stream it into the text.

### CHANGED — `RoundtableWorkspace` height

Was `height: calc(100vh - 52px - 56px)`. That counted the topbar and nothing
else — not `StudioPageHeader` (rendered as a sibling in `.main-content` whenever
`PANEL_TITLES[page]` is truthy), not `.main-content`'s 28px top padding, not its
20px flex `gap`. Overshoot ≈ 99px; v4.3.6's page-scoped `overflow: hidden` then
clipped precisely the band holding the `position: absolute; bottom: 0` composer.

Now: the App.tsx mount is a flex item (`display: flex | none`, `flex: 1`,
`minHeight: 0`) and the workspace takes the remainder. **No viewport arithmetic
anywhere in the chain.** `CompareVideo.tsx:181` still carries the identical
magic number and is a latent repeat — earmarked, deliberately not touched.

### CHANGED — `MaskCanvas` compositing (the root cause of "cannot paint")

The strokes canvas was filled with **opaque** black, and the preview was built
with `globalCompositeOperation = 'source-in'`. `source-in` keys off **alpha**,
not luminance. With an opaque destination the accent fill was retained across
the entire surface, so the visible layer was a uniform wash *before the user
touched it* — strokes landed correctly and changed nothing on screen.

- `maskRef` now holds strokes on a **transparent** background; erase is
  `destination-out`, not black paint.
- The pure B/W export is composited on demand in `exportMask()`.
- `mixBlendMode: multiply` removed — it was compensating for the broken preview.

**Rule this produces:** when a canvas overlay is keyed by `source-in`,
`destination-in` or `-out`, the destination's *alpha* is the mask. A visually
black background is not an empty one.

### CHANGED — size preview

`locai-size-preview` carries `{ w, h }` from `ComfySettings` / `ForgeSettings`.
`MaskCanvas` ignored the payload entirely and flashed `.use-size-overlay`
(`inset: 0`) for 720ms. It now reads `e.detail`, renders `.use-size-rect`
contained at the target aspect with a numeric label, tracks continuously while
events arrive, and fades 1100ms after the last one. `SourcePanel` still uses the
old flash — intentionally unchanged this build.

### CHANGED — Chat/Code presentation

- Speaker badge + name above the bubble, tint on a left rule, model named while
  answering. Lifted from `RoundtableWorkspace`, not re-invented.
- Tints come from `SPEAKER_META` (`utils/roundtable.ts`) — the same registry the
  Compare chip reads. **Nothing here hardcodes a colour.** The old
  `avatarLetter` gave Grok GPT's initial; `SPEAKER_META.short` is correct per
  provider.
- `Chat.tsx` is mounted five times, so this reached all five at once.
- Estimator: the `isGpt` gate is gone. Counts system + windowed history + draft,
  reports input-side cost, and names dropped messages/images rather than
  trimming silently (rule 4.3).

### CHANGED — the busy indicator

`api.ts` called `onSearching(true)` with no tool the moment a Responses request
was sent, and Chat's fallthrough glyph was a globe — so **every** turn on that
transport opened wearing the web-search icon, which is why a code run read as a
web search. Now `onSearching(true, 'thinking')`, and an unnamed tool renders
`✳ <model> is thinking…`. The globe is reserved for `web_search`.

### Verified, not asserted
`npm ci --ignore-scripts` clean · filtered `tsc` errors **0** · `TS2307` (module
not found) **0** · `vite build` succeeds.

### Not in this build (deliberate)
Compare side-by-side chat panes (Ty: land Chat/Code first) · `CompareVideo`
viewport math · `SourcePanel` size flash · Responses API migration · Welcome
isometric design pass.

---

## AMENDMENT — v4.3.9 (15 Aug 2026)

**Doc version: 4.3.9.** Additive. Latest amendment wins on current behaviour.

### CHANGED — the pinned rail has ONE source of truth

`.srail-zone.pinned` sets `position: static`, which turns the rail into a real
grid item. It only has a column to land in when the shell carries
`data-rail="on"` — and `data-rail` is computed independently in `App.tsx`, where
an `onHome` guard forces `'off'` on every provider home page and whenever the
Welcome flag is set. `.pinned` comes from `localStorage` and knew none of that.

When the two disagreed there were **four children in a two-column grid**:
auto-placement gave the rail its own implicit row and pushed the topbar into a
224px column. That is the "pinned sidebar overtakes the UI" glitch.

The pinned layout rules are now scoped to `.app-shell[data-rail="on"]`. Pinned
*without* a reserved column stays the fixed overlay it already knows how to be,
held open rather than hover-triggered.

> **Rule this produces:** a CSS class that changes an element's participation in
> a layout (`position: static`, `display`, `grid-area`) must be scoped to the
> attribute that provisions that layout. Two independent flags describing one
> geometry will eventually disagree.

### CHANGED — Welcome reads the archive, not the working set

`WelcomeLauncher` claimed in its own comment to draw "from the WHOLE archive".
It read `history`, which `useStorage.ts` caps at `MAX_HISTORY = 50`, then
filtered out every video mode. Eight stills in the last fifty generations meant
eight cards, permanently, regardless of `SHOWN`.

`App.tsx` now builds `archiveRecents` from `meta:` in IndexedDB — chunked at 250
exactly as `Gallery.loadArchive` does, because one `Promise.all` over thousands
of records spikes memory (Gallery B2, v2.5). Loaded lazily, only while the
launcher is mounted; thumbnails still hydrate per-card via `useArchiveThumb`.
`.wl-recent-grid` is five fixed columns; `auto-fill` made the column count a
function of container width.

**`history` is a working set, not the archive.** The permanent spine is
`meta:`/`thumb:`. Any surface that means "everything I have made" must read IDB.

### NEW — `src/utils/archiveMaintenance.ts`

Read the safety contract in the file header before touching it. Summary:

| Function | Deletes? |
|:--|:--|
| `readPersistence()` / `requestPersistence()` | **No.** `storage.persist()` is a permission request per spec. No branch removes data |
| `previewOrphans()` | **No.** Read-only scan; measures true sizes |
| `reclaimOrphans(preview)` | Yes — and only a set the user has already seen, after re-reading `meta:` at that moment. Ids that gained a record are skipped |

`meta:` is not in `MEDIA_TIERS` and must never be added. An unrecognised key
prefix is skipped rather than parsed optimistically. Surfaced as
`<ArchiveMaintenance/>` in `DiagnosticsPanel`. Safari grants persistence on its
own heuristics and may report `false` regardless; a denial is reported plainly.

### NEW — sandboxed preview in `MessageContent`

`html` / `svg` / `xml` blocks get a Preview toggle rendering into
`<iframe srcDoc sandbox="allow-scripts">`.

**`allow-same-origin` is deliberately absent and must stay absent.** Granting
both is equivalent to no sandbox — the frame could read the archive, the API-key
cookie and `localStorage`. Do not substitute a `blob:` URL either; blob URLs
inherit the creating origin. This is a CLIENT feature: the code interpreter is a
Python sandbox on the provider's machine and cannot render anything.

### CHANGED — exploded metadata renders in a portal

`ArchiveCard` measures its own rect on hover and draws the callout panel via
`createPortal` onto `document.body`, flipping side when there is no room and
clamping vertically. Three earlier passes tried to escape the grid cell with
negative insets and were clipped every time.

> **Rule:** an ancestor's `overflow` always beats a descendant's inset. Anything
> that must escape its container gets measured and portalled, not nudged.

Tint cannot inherit across a portal, so `--wl-bloom` is set inline on the layer
from `PROVIDER_SPACE[rec.provider]` (now exported from `promptScope.ts`).

### CHANGED — smaller items
- `PAGE_MODES`: `code` and `gpt-code` are `[]`. `chat` keeps `text-to-image`.
  **Known limit:** in-conversation images and Text→Image renders are archived
  identically, so chat still shows both. A `surface` field would fix it, but
  archive meta is a whitelist on write — that is a migration.
- `HistoryPanel` compact: the small duplicate redo is now `onUsePrompt`
  (prompt text only). Full-width Redo still restores the whole recipe.
- `checkProjectContextSelection` fixture enlarged to 4 KB. Its selected file held
  27 characters, so index mode was legitimately not smaller and the check warned
  on every run. The product was never at fault.

### Welcome visual pass
Two counter-drifting radial fields tinted by the selected provider, gradient-cut
hero, focus-lit composer edge, sheen on the primary action. **Only `transform`
and `opacity` animate** — no `blur()` or `box-shadow` keyframes. That constraint
is why the old bloom stuttered. Full `prefers-reduced-motion` block.

### Verified, not asserted
Filtered `tsc` **0** · `TS2307` **0** · `vite build` succeeds.

> **Process note:** `tsc -b` passed a JSX comment placed inside a
> `createPortal()` argument that `vite build` rejected. **`vite build` is the
> real gate.** Run it before packaging, every time.

### Not in this build (deliberate)
`surface` field migration for chat-vs-tab images · `CompareVideo.tsx:181`
viewport math · `SourcePanel` size flash · Compare side-by-side message
treatment · Responses API migration.

---

## AMENDMENT — v4.4 (15 Aug 2026)

**Doc version: 4.4.** Additive. Latest amendment wins on current behaviour.

### The Welcome screen, rebuilt

Aurora well (mockup A) over a honeycomb lattice (the backdrop idea from mockup
B, drawn as a real hexagon this time). The interactive mockup ships in
`docs/welcome_merged_v4.4.html` — open it before changing any of this; it is
faster to iterate on than the component.

**Four defects, four mechanisms:**

| Symptom | Mechanism |
|:--|:--|
| Bloom rendered as a hard grey rectangle | It was a child of `.welcome-launcher`; `.app-shell` sets `overflow: hidden`, so a 90px-blurred element was clipped to its box. **Now portalled to `document.body`.** |
| Headline descenders cut off | `-webkit-background-clip: text` clips to the ELEMENT BOX; `line-height: .94` puts `g`/`y` tails outside it. **`padding-block-end: .14em` + matching negative margin.** |
| Lattice hairlines dropping out in patches | A 1px stop in a 30° `repeating-linear-gradient` lands on fractional pixels; whole repeats round away. **SVG `<pattern>`, integer tile bounds.** |
| "Open workspace" landed on a random tab | `onExit` called only `setStudioWelcome(false)` and set no page. `page` initialises to `image-to-video`. **`navigate(defaultPageFor(activeSpace))`, resolved from the space's own nav registry.** Gated by the `welcome-exit` smoke check. |

### Rules this produced

> **A local custom-property declaration beats an inherited one.** `.wl-sky` must
> NOT declare `--wl-mx` / `--wl-my` defaults — that would permanently shadow the
> values the pointer handler writes to `:root`. Defaults belong in the `var()`
> fallback.

> **Tie a document-level class to a component's own lifecycle, not to a second
> flag.** `body.locai-welcome` is added on mount and removed on unmount by
> `WelcomeLauncher`. `data-welcome` is separate state and could disagree —
> which is precisely the split v4.3.9 was spent removing from the rail.

> **A node removed while hovered never fires `mouseleave`.** `ArchiveCard`'s
> unmount cleanup releases the page tint and the rotation pause, because the
> 15-second reshuffle can delete a card the cursor is sitting on.

### Bloom precedence — one resolution point

```
hoverTint (transient, from an archive card)
  ?? SPACE_TINT[resolved]   (already accounts for auto/eligibility/availability)
  ?? var(--accent)          (nothing eligible; `resolved` is null)
```

`hoverTint` never replaces the selection, so releasing a card returns the page
to the resolved destination. Every configuration path lands on this expression.

### Rotation
Cards and the eyebrow line share one 15s interval. The old guard tied BOTH to
`recents.length > SHOWN`, so a new user with three generations got a dead page;
the line now rotates regardless. Paused while a card is open, skipped entirely
under `prefers-reduced-motion`.

### CHANGED — usage capture (`api.ts`)
Usage was read only on `response.completed`. `response.incomplete` is an equally
real terminal state, so a turn could render its answer and report
`0 in · 0 out · $0.00000` — and that under-report reached the session spend
figure. Usage is now captured from **any** event carrying `response.usage`, and
both terminal events emit images.

### CHANGED — `DEFAULT_SYSTEM` (`Chat.tsx`)
Models were apologising for a limitation this client does not have ("I can't
render an interactive preview in this chat") and downgrading to a JSON
description of a page. The prompt now states that `html`/`svg`/`xml` blocks
render live. **Telling the model what its output surface can do is cheaper than
working around its assumption every turn.**

### Verified, not asserted
Filtered `tsc` **0** · `TS2307` **0** · `vite build` succeeds.

### Not in this build (deliberate)
`surface` field migration · Compare side-by-side message treatment ·
`CompareVideo.tsx:181` viewport math · `SourcePanel` size flash · thumbnail
sanity (thumbs holding video/oversized data) · Responses API migration.

---

## AMENDMENT — v4.5 (16 Aug 2026)

**Doc version: 4.5.** Additive. Latest amendment wins on current behaviour.

### NEW — `src/utils/toolCapabilities.ts` · THE tool registry

Before this, "does provider X have tool Y" was answered in four places: a
hand-written toggle block in `ChatConfigPanel`, a request builder in `api.ts`, a
different one in `gemini.ts`, and nowhere at all in the tips. **They had already
drifted** — Kimi's tools section was hidden entirely despite Kimi having hosted
web search, and Gemini was missing `url_context` and `file_search`.

```
TOOL_CAPABILITIES: Record<ProviderKey, ToolSpec[]>
toolsFor(provider)                    -> ToolSpec[]
supportsTool(provider, id)            -> boolean
wireToolsFor(provider, enabled, cfg)  -> ToolSpec[]   // what to actually send
unsupportedEnabled(provider, enabled) -> ToolId[]     // what to warn about
```

`ToolId` is a stable internal name; `ToolSpec.wire` is the provider's own string.
Gemini calls web search `google_search` and code `code_execution` — mapping
between the two is the registry's whole job.

**Two rules encoded once instead of at four call sites:**
1. A toggle for a tool this provider lacks is **dropped**, never sent. A stale
   saved flag would otherwise 400 the entire request.
2. A tool needing configuration it does not have is dropped too, so switching on
   File Search without a store cannot break an ordinary chat.

`unsupportedEnabled` exists so a switched-on-but-unsendable tool is *reported*,
not silently ignored — rule 4.3 applied to capabilities rather than to history.

> **If you add a hosted tool, add a `ToolSpec`.** The switch, the blurb, the tip
> and the slash command all generate from it. Do not add a fifth call site.

### NEW — `src/utils/structuredOutput.ts` + `components/SchemaBuilder.tsx`

The builder **cannot emit an invalid schema**. Every guard corresponds to a
documented 400 (research addendum, 15 Aug 2026): object root, explicit
`additionalProperties`, nullable as a type array, `items` as a schema never an
array, no empty `enum`, keys sanitised, ceilings warned at 64 properties / 256
enum values.

`STRUCTURED_SUPPORT` marks Kimi **false**. It has JSON mode, not schema
enforcement — and "it usually works" presented as a guarantee is precisely the
confident-wrong-number failure. The builder still composes a prose instruction
there and says plainly that it is a request rather than a contract.

`readVerdict` in `roundtable.ts` now parses JSON first (fenced or bare) and
falls back to the old `VERDICT: … | CONFIDENCE: …` regex. **The fallback is not
legacy cruft** — on a four-way table Kimi cannot be held to a schema, so one
speaker is always answering in prose.

### CHANGED — the tools rail and the tips are generated

`ChatConfigPanel`'s four hand-written switch blocks (~140 lines of copy-paste)
are one registry-driven `ToolsSection`. `GeminiChatConfigPanel` got the same
treatment; its config field names are mapped via `GEMINI_TOOL_KEY` rather than
renamed, because those values are already in users' storage and a rename without
a migration would silently reset everyone's toggles.

`components/ChatTips.tsx` generates per-provider copy from the registry, so a
tip cannot describe a tool the tab does not have. **Copy rule:** never a word
from the API docs where an English word exists, and always state the limit in
the same breath as the capability.

`toolSlashCommands(provider)` builds the `/` palette from the registry.
**A slash command never flips a toggle** — enabling a billed capability because
someone typed a slash is a surprise this app does not do.

### CHANGED — Welcome legibility (the v4.4 regression)

| Symptom | Mechanism |
|:--|:--|
| Headline unreadable | The comb's vignette `radial-gradient(86% 70% at 50% 34%)` **concentrated** the lattice at 50%/34% — where the headline sits. Inverted from intent, and the cursor pool added more mid-screen |
| Grey mush in light mode | The whole v4.4 pass was tuned against dark only |

Fixed by inverting the vignette, punching an explicit hero keep-out through both
comb and cursor pool, adding `.wl-hero::before` as a page-coloured plate, and
making every strength theme-aware.

> **TRAP, caught in review:** the first theme-aware attempt used
> `:root[data-theme="dark"]`. **This app has no such attribute** — it selects
> theme with `@media (prefers-color-scheme: dark)` (index.css line 35). That
> selector would never match and light mode would have silently kept the dark
> values, which is the exact bug being fixed.

### NEW — topbar honeycomb

`.topbar::after` masks the same hex tile over a flat `var(--space-tint)` fill.
Drawn as a **mask over a fill**, not a coloured background image, because a
data-URI SVG cannot read a CSS variable — baking the colour in would mean seven
encoded copies of one tile.

The topbar's box starts at viewport (0,0), so `--wl-mx`/`--wl-my` (client
coordinates) map onto it with no offset maths.

**One pointer listener for the whole app**, now in `App.tsx`. Both the Welcome
aurora and the topbar comb read the same two properties; two writers for one
value is the duplicate-registry mistake in a new costume.

### FIXED OUT OF SCOPE
`SPACE_TINT` existed verbatim in `WelcomeLauncher.tsx` **and**
`StudioTopBar.tsx`, with a near-copy as `SPEAKER_META.tint` in `roundtable.ts`.
Consolidated into `spaces.ts`. Found because the topbar comb needed a fourth
reader, and that was the moment to stop.

### NEW DIAGNOSTICS (Account → Diagnostics)
- **Tool registry** — unsupported tools must never reach the wire; `requiresConfig`
  tools must be gated both ways; every spec must have plain-language copy.
- **Answer shape builder** — asserts each documented rejection case.
- **Retired models** — guards the catalog **and** the pricing table. A retired id
  in pricing is how a dead model stays selectable from a saved config.
- **Cursor light** — catches `--wl-mx` being declared on a consuming element,
  which shadows `:root` and stops the comb tracking with nothing in the console.

### Verified, not asserted
Filtered `tsc` **0** · `TS2307` **0** · `vite build` succeeds.

### Not in this build (deliberate)
Roundtable builder role and `source: 'model'` file writes · local executor /
verification loop · Gemini Interactions API migration (still on
`generateContent`; built-in tools alone need neither `id` nor `signature`
round-tripping, custom functions would) · `CompareVideo.tsx:181` viewport math ·
`SourcePanel` size flash.

---

## AMENDMENT — v4.6 (16 Aug 2026)

**Doc version: 4.6.** Additive.

### FIXED — attachments were silently discarded on any tool call

`api.ts` flattened Responses input to plain strings, keeping text parts and
dropping everything else. Because `wantsHostedTools` routes **any** enabled tool
through that path, switching on image generation *or* code interpreter *or* web
search removed every attachment before the request was built. Silent: no error,
no console line.

`toResponsesParts()` is now **exported** and converts rather than discards —
`image_url` → `input_image`, `text` → `input_text`. It is exported specifically
so `checkResponsesVision` asserts the shipped function; a test against a
re-implementation is how the original bug survived.

> **Rule:** a converter that can drop input must never do so silently. Convert,
> or surface what could not be handled.

### FIXED — two v4.5 regressions, both self-inflicted

| | Cause |
|:--|:--|
| Welcome cursor pool gone | The legibility fix **replaced** `.wl-comb`'s `mask` shorthand. Replacing a shorthand discards every layer it held. The keep-out is now a third layer: `(ambient ADD pool) INTERSECT keep-out` |
| Topbar comb never rendered | Built as a 3-layer mask on `.topbar::after`; the chain did not paint. Rebuilt as a real `<svg><pattern>` in `StudioTopBar`, reusing the Welcome implementation that demonstrably works |

> **Rule, third occurrence:** valid CSS on a selector nothing renders produces
> no error and no effect. Gated by the new `decor-selectors` check.

### NEW — transcript modes on Chat/Code (`chatWire.ts`)
`ChatTranscriptMode = 'turn' | 'recent' | 'full'`, passed to `buildChatWire` by
**both** the sender and the estimator. Vocabulary deliberately matches the
Roundtable's so one mental model covers both. Control lives in the composer
footer beside the token count it changes.

### NEW — composer prompt shelf + `SavedSystemPrompt.schemaDraft`
`ComposerPromptShelf` is read-only by design: the rail owns naming, saving and
deleting; the shelf only loads. `schemaDraft` is **optional**, so every existing
saved prompt keeps working — additive, not a migration.

### NEW — smaller items
- `CollectionSlot` drags to reorder. `values` is already an ordered `string[]`
  read by `ReferencePicker` from the same context, so order propagates to the
  References dropdown with nothing to persist or sync. Arrow buttons alongside,
  because drag events are mouse-only.
- Gallery `onAttachToChat` → `chatInjectImage: { page, uri }` in App, **keyed by
  destination page** so a mount other than the intended one cannot consume it.
  Consume-once, cleared by the parent.
- `onClearChat` empties the transcript only; `onNewConversation` still resets
  configuration. Confirms first.
- Chat defaults to `grok-4.6`, Code to `grok-build-0.1`. Both **verified against
  `CHAT_MODELS`** (types.ts:195, :235) rather than typed from the request.

### NEW DIAGNOSTICS
`responses-vision` · `transcript-modes` · `decor-selectors`

### Verified, not asserted
Filtered `tsc` **0** · `TS2307` **0** · `vite build` succeeds.

---

## AMENDMENT — v4.6.1 (16 Aug 2026)

### THE HONEYCOMB — root cause, after three failed attempts

**It was never a wiring bug.** The CSS shipped (verified in `dist`) and the
pointer listener ran (App.tsx:1124, before the login early-return at 1729).

The arithmetic: xAI's tint is `#9ca3af`, Compare's `#8b8f98` — both grey — and
light `--bg` is `#ffffff`. At `--comb-strength: .26`, masked to ~34% ambient
alpha, the stroke resolved to roughly `#f0f1f2` on white.

> **Rule: "does it render" is not the same question as "can it be seen."** I
> reached for opacity to answer an illegibility report when the keep-out mask
> already solved it. `--comb-ink` now derives a stroke with real contrast —
> darkened toward ink in light mode, lifted toward white in dark — and the
> strengths went back up. Guarded by `comb-visibility`, which reports computed
> opacity **and** stroke-to-background luma distance.

`components/HoneycombLayer.tsx` is now the single implementation, mounted three
times (`sky` / `topbar` / `sidebar`). Each `<pattern>` id is `useId`-derived:
three mount simultaneously and a duplicate id makes later ones reference the
first. Dead selectors `.wl-comb`, `.topbar-comb`, `.topbar::after` are retired
explicitly — dead CSS is how a selector bug hides.

### `showsHistoryRail` split into `hasRail` + `showsHistoryRail`
One boolean was answering two questions. Compare had it `false`, so no grid
column was reserved, so v4.3.9's "pinned without a column stays an overlay" rule
fired — correct rule, wrong input. Compare **has** a rail (Panel/Files/Notes);
it is not a *history* rail.

### Composer
`utils/starterPrompts.ts` — starter prompts as `SavedSystemPrompt` records with
`schemaDraft`, ids prefixed `chat:` so chat and system prompts share a store
without a second collection. The shelf moved to the transcript-options row and
is fed **chat** prompts; system prompts stay in the rail. Autogrow is the same
three lines as `FloatingCommandBar:111`, deliberately identical.

### NEW — Roundtable builder role
`RoundtableConfig.builder?: Speaker | null` and `allowPatchProposals`. Both
optional: absent = nobody writes, which is what every earlier roundtable ran
under. No migration.

`BUILDER_TOOLS` = `list_files` / `read_file` / `write_file`.
`fileToolsFor(cfg, speaker)` gates `write_file` to the builder alone.

> **No delete tool, deliberately.** A model that can remove a file can remove
> the wrong one, and the recovery story is an export the user may not have
> taken.

`applyFileWrite()` in `projectChat.ts` pushes previous text onto
`ProjectFile.revisions` (cap `MAX_FILE_REVISIONS = 8`) before replacing `text`.
**No code path here discards content without keeping a copy first** — an
unbounded history would fill the quota, and quota pressure is what evicts an
archive. Asserted by `builder-role`.

### Earmarked, NOT built
MCP (all of it). See `RESEARCH_providers_2026-08-15.md` addendum 2 — including
the unresolved tension between remote MCP and local-first.

### Verified
Filtered `tsc` **0** · `TS2307` **0** · `vite build` succeeds.

---

## AMENDMENT — v4.7 (16 Aug 2026)

**Doc version: 4.7.** Additive.

### Silent data faults (external review by Kimi K2.6, validated at line level)

| | Mechanism |
|:--|:--|
| `PromptLibrary` | `shown` resolved from `selVerId`, edit gated on `shown.id`, **saved to `p.id`** (= `fam.rows[0]`, newest). Editing v1 overwrote v3. Star toggle had the same split |
| `SourcePanel` | Outer wrapper AND inner body both bound `onDrop` with no `stopPropagation` — one drop, two file reads |
| `MessageContent` | Code spans converted **in place**, so their contents stayed in the string for later passes. Now extracted to `\u0000` placeholders first, restored last. **Order, not escaping** |
| `MaskCanvas` | Header claimed "Export is pure B/W"; antialiased strokes make that false. Contract now stated once: black = leave, white = change, grey band = deliberate feather, threshold at 127 for a hard mask |

### CSS: superseding a selector means DELETING it

`.topbar > *` scores (0,1,1); `.comb` scores (0,1,0). The broad rule outranked
the component's own `position: absolute` and forced the honeycomb into the flex
flow, where `width: 100%` under `justify-content: space-between` claimed the
left half. v4.6.1 added a `:not(.comb)` variant **beside** the old rule, which
changes nothing. Both removed.

> **Third occurrence of this family.** `data-page="roundtable"`,
> `:root[data-theme="dark"]`, and now this. Valid CSS, no error, no effect.

### Attachments and estimates share one packer
`packAttachments()` in `Chat.tsx` is called by the sender **and** the estimator.
The estimator previously omitted the file block entirely, so attaching a 40k
document changed the quoted cost by nothing — which is why a double-send was
undetectable. `ChatMessage.attachments` records name/chars/state and renders as
chips. Caps (20k/file, 120k/request) are **ours** and now visible.

`buildSystemPrompt` gained a completeness header. Per-file markers already
existed and were correct; the gap was that they sit at the END of a body.

### Projects adopted the shared registry
`ToolsSection` is exported and takes an `enabled` map + `onToggle` rather than a
`ChatConfig`, so Projects shares the component instead of the copy that had
already drifted — Gemini admitted by the outer condition then excluded by four
of five toggles, Kimi excluded entirely. `SchemaBuilder` reached Projects too.

### Roundtable builder role — complete
- `systemFor()` names the builder to **everyone**, including the builder.
- `SpeakerRunArgs.fileTools` / `.onFileTool`. Permission is decided by the
  **speaker the loop is running** (`runFileTool` is curried), never inferred
  from tool arguments. A model cannot talk its way into `write_file`.
- `BUILDER_TOOLS` emit the `appTools` wire shape, so they ride the existing
  custom-function channel. One path, not two.
- Loop bounded at `MAX_TOOL_ROUNDS = 4`, and the cap is **announced** on the
  last round so the model wraps up rather than being truncated. Hosted tools are
  off on continuations — no double billing for the same question.
- Gemini excluded from file tools: built-in + custom is Gemini-3-only Preview
  and needs an encrypted `signature` round-trip we do not implement.
- **No per-call confirmation** (Ty, explicit). Per-turn approval plus a write
  log; every write keeps its predecessor via `applyFileWrite`.

### NEW — `utils/mcp.ts` + `components/McpPanel.tsx`

**Remote only.** The provider connects to the server from *their* network;
nothing runs locally and nothing on disk is read. Local stdio is deliberately
absent — a browser cannot speak it, and the local-agent shape is the one Ty
does not want.

- `MCP_SUPPORT`: xai / openai / gemini. Kimi's integration is in their CLI.
- `validateServer`: **https is an error, not a warning** — the connection is
  made from the provider's infrastructure, so plaintext would expose the token
  and every argument on a network the user cannot observe. localhost warns.
- `mcpForRequest` drops disabled servers and unsupported providers before the
  wire, same rule as the tool registry.
- `overlapWarnings` **warns and does not disable**. Native tools are cheaper;
  MCP is for reaching what the provider cannot.

### NEW — `design-sprint` stance
Gemini takes engineering (only provider that reads URLs and runs code), GPT
takes UX (can draw a mockup), Kimi takes V&V **because** it has no tools and no
stake in defending an implementation. The stance does not hardcode the builder —
`systemFor()` names whoever holds the role.

### NEW DIAGNOSTICS
`file-completeness` · `mcp`

### Verified
Filtered `tsc` **0** · `TS2307` **0** · `vite build` succeeds.

---

## AMENDMENT — v4.8 (16 Aug 2026)

**Doc version: 4.8.** Additive.

### FIXED — one empty turn broke a whole roundtable

Moonshot rejects the **entire request** when any assistant message is blank
(`the message at position N with role 'assistant' must not be empty`), and
Gemini's consecutive-role merge produces a malformed part from one. So a single
empty turn poisoned every *later* turn by *every* speaker — which is why Kimi
failed twice and Gemini 500'd once from what was really one message.

Cause: v4.7's file tools mean a model may emit only a tool call and no prose,
leaving `acc` empty at commit.

- **Write side** — an empty turn is committed as
  `_[X used tools without adding anything]_`. It is a real event; recording it
  visibly beats dropping it.
- **Read side** — `viewFor` filters blanks. This repairs transcripts saved
  before v4.8, which cannot be rewritten. Gated by `empty-turns`.

### CHANGED — project files scale by indexing, not by a bigger budget

`AUTO_INDEX_THRESHOLD = 20`. Above it, `buildSystemPrompt` defaults to `index`
rather than `full`. An explicit `filesMode` still wins.

> A 139-file project against `TOTAL_FILE_CHAR_BUDGET` sent ten files. Raising
> the number does not fix it — no window holds a codebase. Index + `read_file`
> is the shape that scales.

`fileToolsFor` now grants **read to everyone**, write to the builder alone. With
an index, `read_file` is the only route to a file body; withholding it from
reviewers would leave them reasoning from filenames. Projects chats get
`list_files` / `read_file` **and deliberately not `write_file`** — no builder
role, no write log there.

Both surfaces run a bounded 4-round read loop with the cap announced on the last
round. The index copy was also rewritten: it used to claim full text "was
provided earlier in this chat", true in a long chat and false in a fresh one.

### NEW — `hooks/useAutoGrow.ts`
Fourth implementation avoided. `FloatingCommandBar` (original), `Chat` (v4.6.1),
`RoundtableWorkspace`, `ProjectWorkspace` all use it. **Reset height to `auto`
before reading `scrollHeight`** or the box grows and never shrinks. CSS
`maxHeight` aligned to the hook's ceiling so the two agree.

> `RoundtableWorkspace` already had `composerRef` (the wrapper div whose
> measured height positions the transcript). The textarea ref is
> `composerTextRef`.

### CHANGED — roundtables rename and delete; `MAX_PROJECTS_PER_PROVIDER` 2 → 3
Rename was double-click-only and undiscoverable; delete did not exist. The row
is a flex container with hover/`focus-within` controls — **not** a button inside
a button, which is invalid markup and breaks focus order.

### CHANGED — Kimi `$web_search` wired
`hideWebSearch` on the Kimi mount was set before the v4.5 registry and never
revisited, so registry and panel disagreed. Removed — **and the echo loop
built**, because a toggle that does nothing is worse than none.

The arguments are echoed **verbatim** as a `role: 'tool'` message: Moonshot
treats the echoed payload as the search request, so re-serialising it changes
what gets searched. Reasoning is suppressed while it is on (K2 requirement), and
the continuation runs with `webSearch: false`.

> **Vendor bug:** the documented echo 400s on `kimi-k3`, works on `kimi-k2.6`.

### NEW — export and saved responses
`utils/conversationExport.ts` (markdown / text / json) + `ExportButton` on Chat,
Code, Projects, Roundtable. **Images excluded by design** — already in the
Gallery, and inlining them makes an unopenable file. Attachments listed by name.

`GenerationMode` gains `'note'`. `buildResponseNoteEntry` stores a saved
response as **text**, not a rendered image: a response is kept for what it says,
and a picture of words is unsearchable. `Gallery` renders `note` before the
`src` check — waiting on a thumbnail that cannot exist would leave the card
blank forever. Text capped at 2,000 chars like an image prompt, because the
archive index is held in memory.

### NEW DIAGNOSTICS
`empty-turns` · `index-mode`

### Verified
Filtered `tsc` **0** · `TS2307` **0** · `vite build` succeeds.

---

## AMENDMENT — v4.8.1 (17 Aug 2026)

**Doc version: 4.8.1.** Additive. Patch branch on 4.8.

### Purpose
Bug-fix + design-consistency patch. Full list in `Project_handoff_v4.8.1.txt`.
This amendment records the architectural consequences only.

### Nav registry (`nav.ts`)
Compare space groups are now:

```
Interact → Roundtable, Chat (side-by-side)
Generate → T→I, I→I, T→V, I→V
Archive  → Gallery, Release Notes
```

Every other space already used "Interact". Compare was the outlier; it is not
anymore. Page ids and compareMode values are unchanged — only grouping and
labels moved.

### Tool registry consumption
`RoundtableWorkspace` no longer hard-codes which speakers have which tools.
It calls `toolsFor(providerKey)` from `utils/toolCapabilities.ts`. The map
`gpt → openai` is local to the speaker chip (Speaker uses 'gpt'; the registry
uses 'openai'). Adding a hosted tool to the catalogue now surfaces it in
Roundtable without a second edit. Kimi web search was the proof case.

### Roundtable layout contract
Transcript bottom padding is driven by measured `composerH` plus a
conditional banner allowance:

```
paddingBottom = composerH + (floorIsYours ? 64 : 16)
```

The Continue banner remains **inside** the scroll container. Do not float it
again. Permanent reservation of banner height when the banner is absent was
the cutoff bug.

### Compare chat mode layout contract (new)
When `mode === 'chat'`:

- Results (ChatPane row) occupy the upper flex area.
- Composer is the shared `.chat-composer-shell.floating-command-bar` +
  `.chat-composer-pill` pattern already used by Chat, Code, Roundtable, and
  FloatingCommandBar.
- Growth via `useAutoGrow(chatPromptRef, prompt, 160)`.
- Multi-coloured run button is constructed from the same `engines` gradient
  and is **not** restyled.
- Generate modes (t2i / i2i) deliberately keep the previous card layout so
  this patch stays gateable. Video modes unchanged.

### Topbar order
Studio mark → version/releases link → space tabs. Version is no longer
trailing.

### Version single source
`APP_VERSION` in `src/types.ts` is `'4.8.1'`. Bump there and nowhere else.

### Deliberately not in this amendment
- Gallery windowing / open-by-id past the loaded window.
- Full Compare generate-mode face-lift.
- Side-by-side tools + MCP toggle UI (registry is ready; UI deferred).
- Pre-existing filtered `tsc` noise.

### Verified
`npx vite build` succeeds. Filtered `tsc` noise is pre-existing and
unchanged by this patch.

---

## AMENDMENT — v4.8.2 (17 Aug 2026)

**Doc version: 4.8.2.** Additive. Patch on 4.8.1.

### Welcome Redo path
`onOpenRecent` no longer navigates to Gallery on a history miss. It loads
`meta:<id>` from IDB, maps to a `HistoryEntry`, and calls `handleRedo` /
`handleRedoGpt`. Soft-fail if meta is absent. Gallery virtualisation remains
a separate redesign.

### Compare page layout contract
**Chat and generate modes (t2i / i2i)** share:

- Floating `.chat-composer-shell` + `.chat-composer-pill` + `useAutoGrow`
- Provider settings **justified** left (xAI) / center (GPT) / right (Gemini [+ Kimi on chat])
- Results / panes **above** the composer
- Multi-coloured run button constructed from the `engines` gradient — not restyled
- Hero full until `started`, then compact

**Chat-only additions:**

- Right-hand settings panel (~280px): xAI temperature, max tokens,
  `ToolsSection` per provider (from `toolCapabilities`), global MCP session
  gate, `McpPanel`
- Helper line under the prompt points at that panel
- `runChat` passes tool flags and `mcpForRequest` blocks into
  `sendChatMessage` / `geminiGenerate`

**Not in this amendment:** Roundtable settings surgery; Compare video modes;
Gallery virtualisation.

### Audit marker
Compare chat uses **settings panel for config, pill for prompt + act**.
Provider Interact tabs still keep more controls near the composer. Known
divergence — intentional for 4.8.2.

### Verified
`npx vite build` succeeds.

## AMENDMENT — v4.8.3
- Welcome ArchiveCard: portal panel participates in hover (grace close).
- Card click → Gallery focusId; Redo → handleRedo via IDB meta.
- Compare chat settings portal into StudioRail (`compareSettingsRailEl`).
  showRail true for compare chat. Do not restore in-page settings column.
- costs.ts: model/quality/resolution/input-aware Imagine pricing (docs July 2026).
- CompareVideo: flex height, no viewport calc.
