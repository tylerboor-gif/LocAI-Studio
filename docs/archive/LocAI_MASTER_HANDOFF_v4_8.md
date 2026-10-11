# LocAI Studio — MASTER HANDOFF

**Doc revision:** v4.6 · **Covers app version:** 4.6 · **Compiled:** 16 Aug 2026
**Companion doc:** `LocAI_ARCHITECTURE_v4.6.md`

> **§2 below covers v4.5.** v4.6's changes are in the architecture doc's v4.6
> amendment and in `Project_handoff_v4.6.txt`. Per Ty's standing instruction
> (16 Aug), core docs are **appended to**, not rewritten, each build. (base map is v4.3.2 + additive amendments through v4.3.8; where the two disagree on *current* behavior, trust this file's §2)

**This document replaces and absorbs:**

| Source | Era covered | Status |
|:--|:--|:--|
| `LocAI_Project_Handoff.txt` (162 KB RTF) | v0.6 → v3.1.2 | Absorbed — §8.1, §11 |
| `Project_handoff.txt` | v4.0.3 | Absorbed — §8.2 |
| `Project_handoff_v4.0.3-restore.txt` | v4.0.3 tree restore | Absorbed — §8.2, §13.4 |
| `Project_handoff_v4.3.3.4.txt` | v4.1 → v4.3.3.4 | Absorbed — §3, §8.3 |
| `Project_handoff_v4.3.3.5.txt` | v4.3.3.5 | Absorbed — §8.3 |
| `Project_handoff_v4.3.3.6.txt` | v4.3.3.6 | Absorbed — §8.3 |
| `Project_handoff_v4.3.4.txt` | v4.3.4 | Absorbed — §2, §8.3 |
| `PROJECT_INSTRUCTIONS_v4_1.md` | standing rules + design language | Absorbed — §4, §5, §10 — **stale on Ty Mode, see §9** |
| `RESEARCH_providers_2026-08-12.md` | provider API research | Absorbed — §6 — **superseded on `b64_json`, see §9** |
| `AI_Verdicts.rtf` | external model reviews + Ty's 4.x wishlist | Absorbed — §7.4, §12 |

Keep the originals archived. Do not update them. This file is the one that moves.

---

## 0 · How to maintain this document

One doc, bumped per release. On every version bump:

1. **§2 Current state** — rewrite wholesale. This section is always *only* about the version in the header.
2. **§8.3 Release history** — prepend the version just shipped as a new entry. Append-only below that; never edit a past entry, even a wrong one. If a past entry turns out to be wrong, correct it in §9 and leave the original standing. (The project has been bitten by silently amended release notes — see §9.1.)
3. **§7 Open threads** — move anything closed into §8.3, add anything new. Keep Ty's B*n* / F*n* numbering where he supplied it.
4. **§4 / §5** — only touch when a rule genuinely changes. A rule added here is a rule that must be obeyed forever, so add sparingly and always with the incident that produced it.
5. **§9 Contradictions** — add any place where an older doc, a release note, or the in-app Releases page now says something false.
6. **Header block** — doc revision, covered version, compile date, and the architecture doc's own version.
7. **Filename and folder** carry the version: `LocAI_MASTER_HANDOFF_v4.3.4.md` inside `LocAI-studio_v4.3.4/`. Both. Non-negotiable (§4.6).

A new chat instance should be able to read §0–§5 and §9 and be safe to touch the codebase; §6–§8 and §11 are lookup.

---

## 1 · What this project is

A local-first, desktop-feel React app for driving generative AI across four cloud providers (xAI, GPT, Gemini, Kimi), a cross-provider Compare/Roundtable space, and two local backends (Forge / Stable Diffusion, UnComfy / ComfyUI). Runs at `localhost:5173`.

**The thesis, in Ty's framing:** *"One library, every model, cloud or local."*

The differentiator is the **provider-neutral archive spine**. Most tools are thin wrappers over one vendor; switch vendors and you lose your history. Here, thousands of generations carry provider-neutral metadata, are searchable by meaning (embeddings), grouped into projects and collections, versioned by prompt lineage, and export/import as JSON. A vendor's own tool has no structural incentive to make leaving easy; this one does.

> **The tabs are replaceable. The spine is not.**

**Who it's for.** Primarily its author, but built deliberately so a second user with completely different models, folders and keys could run it unchanged (§4.2). Explicit secondary audience: a layman who has never touched an API — hence the Tips panels, plain-language presets, starter prompts and the Sandbox tutorial.

**Explicitly not goals.** No server, no accounts, no telemetry, no cloud sync. Keys live in the browser; media lives in IndexedDB; the only network traffic is direct to the providers the user chose. This is why a public website was rejected (§8.1, v2.9.10→v3.0 design conversation) and why routing the cloud tabs through ComfyUI Partner Nodes would surrender the property that defines the product (§6.6).

---

## 2 · Current state — v4.5

**Shipped:** 16 Aug 2026 · `LocAI-studio_v4.5.zip`

**One line:** Every provider's tools wired from one registry; structured outputs with a builder that cannot emit an invalid schema; per-provider tips and a capability-routed `/` menu; Welcome legibility fixed and the honeycomb carried into the topbar.

### The organising idea

**One registry, four consumers.** `utils/toolCapabilities.ts` now answers "what can this provider do", and the tools rail, the tips, the `/` palette and the request builders all read it. Before v4.5 that question had four separate answers and they had already drifted — Kimi's tools panel was hidden despite Kimi having hosted web search, and Gemini was missing two tools entirely.

If you add a hosted tool, add a `ToolSpec`. The switch, the blurb, the tip and the slash command generate from it. **Do not add a fifth call site.**

### Three things caught in review rather than testing

1. **`:root[data-theme="dark"]` matches nothing in this app.** Theme is selected by `@media (prefers-color-scheme: dark)`. The first theme-aware pass would have silently kept dark values in light mode — the exact bug it was written to fix.
2. **A local custom-property declaration shadows `:root`.** Guarded now by the `Cursor light` diagnostic, because the failure mode is "the effect just doesn't work" with nothing in the console.
3. **A retired model id in the pricing table** keeps a dead model selectable from a saved config long after it leaves the picker. The retirement check guards both.

### Residual
- Roundtable builder role, `source: 'model'` writes, file versioning (v4.6)
- No local executor — the Roundtable can write files but cannot verify them. This is the ceiling, and it is the git conversation Ty earmarked
- Gemini still on `generateContent`, not the Interactions API. Built-in tools alone need neither `id` nor `signature` round-tripping; **custom functions would**
- Compare side-by-side chat panes lack the Chat/Code message treatment
- `CompareVideo.tsx:181` still carries `calc(100vh - 52px - 56px)`
- `SourcePanel` still uses the old full-canvas size flash
- Thumbnail sanity: thumbs holding video/oversized data. Not root-caused

### Run
```
cd LocAI-studio_v4.5 && npm ci --ignore-scripts && npm run dev
```

<!-- superseded -->
## Superseded — v4.4

**One line:** The Welcome screen finally works — aurora well over a honeycomb lattice, portalled clear of every clipping ancestor, with the four-year-old "Open workspace goes nowhere" boot glitch closed.

### What made this one land when three passes did not

Every previous attempt treated the Welcome screen as a styling problem. It was four separate mechanical faults, and each has a rule attached now (architecture doc, v4.4 amendment):

- **Clipping.** The bloom was a child of `.welcome-launcher` and `.app-shell` sets `overflow: hidden`. The grey rectangle was the clip. Portalled to `document.body`.
- **Text clip box.** `-webkit-background-clip: text` clips to the ELEMENT BOX, so a sub-1 `line-height` cuts descenders. Padded and pulled back.
- **Fractional-pixel hairlines.** A 1px stop in a 30° `repeating-linear-gradient` cannot land on integer pixels; whole repeats round away. SVG `<pattern>` instead.
- **A flag that set no page.** `onExit` cleared `studioWelcome` and never navigated, so you landed on `page`'s initial value — `image-to-video`. This is the P0 that has been open since the 4.3.5 era. Now `navigate(defaultPageFor(activeSpace))`, resolved from the space's nav registry and gated by the `welcome-exit` smoke check.

### Three rules to carry forward
1. **A local custom-property declaration beats an inherited one.** Never declare a var's default on the element that consumes a value written to `:root`.
2. **Tie a document-level class to a component's lifecycle, not to a second flag.** `body.locai-welcome` is added/removed by `WelcomeLauncher` itself. This is the v4.3.9 rail lesson applied before it could bite.
3. **A node removed while hovered never fires `mouseleave`.** Unmount cleanup must release anything hover acquired.

### Residual
- `surface` field so chat can tell an in-conversation image from a Text→Image render (archive meta is a whitelist on write — migration)
- Compare side-by-side chat panes still lack the Chat/Code message treatment
- `CompareVideo.tsx:181` still carries `calc(100vh - 52px - 56px)`
- `SourcePanel` still uses the old full-canvas size flash
- Thumbnail sanity: 70+ thumbs holding video or oversized data. Self-heal on scroll; not root-caused. Related to the black-bar strip
- Auto-summarize project history (earmark)

### Run
```
cd LocAI-studio_v4.4 && npm ci --ignore-scripts && npm run dev
```

<!-- superseded -->
## Superseded — v4.3.9

**One line:** Pinned rail stops eating the page; Welcome reads the real archive and got a proper visual pass with portalled exploded metadata; sandboxed live preview in chat; archive maintenance you can act on.

### The three findings worth remembering

- **Two flags, one geometry.** `.srail-zone.pinned` makes the rail a grid item; `data-rail` provisions the column. They were computed independently, so on any home page there were four children in a two-column grid and the topbar got squeezed into 224px. Scoping the pinned rules to `data-rail="on"` is the whole fix.
- **`history` is a working set, not the archive.** `MAX_HISTORY = 50`. The Welcome strip read it while its own comment claimed it drew from the whole archive, then stripped every video mode — eight stills in the last fifty meant eight cards forever. The permanent spine is `meta:`/`thumb:` in IDB.
- **An ancestor's `overflow` always beats a descendant's inset.** Three passes tried to explode the archive-card metadata out of its grid cell with negative margins. It now measures the card and portals onto `document.body`.

### Standing packaging rules (Ty, this session)
1. **Every** doc ships inside the versioned zip, not alongside it.
2. `dev-local.mjs` lives in `scripts/`. Resolve non-imported files from `package.json` script paths, not just the TypeScript import graph.
3. Diff the packaged tree against the previous release before zipping — a file that moved folders should be as loud as one that vanished.
4. **`vite build` is the packaging gate, not `tsc`.** `tsc -b` passed a JSX comment inside a `createPortal()` argument that vite rejected.

### Safety constraints Ty set for archive work
- Safari, not Chrome. Feature-detect; report a denial as a denial.
- **Nothing may risk clearing storage or forcing a fresh session.** Deletion is previewed, opt-in, two-step, and re-verified against a fresh `meta:` read at the moment of removal. `meta:` is never a deletion target.

### Residual
- `surface` field so chat can tell an in-conversation image from a Text→Image render (archive meta is a whitelist on write — migration)
- Compare side-by-side chat panes still lack the Chat/Code message treatment
- `CompareVideo.tsx:181` still carries `calc(100vh - 52px - 56px)` — latent repeat of the Roundtable bug
- `SourcePanel` still uses the old full-canvas size flash
- Welcome isometric explode is built; wants Ty's eye on whether it lands
- Auto-summarize project history (earmark)

### Run
```
cd LocAI-studio_v4.3.9 && npm ci --ignore-scripts && npm run dev
```

<!-- superseded -->
## Superseded — v4.3.8

**One line:** Roundtable composer reachable; inpaint paint visible; size preview is a real preview; Chat/Code stop re-sending the world; tool activity becomes structured, expandable data.

### What actually changed, and why it was still broken after v4.3.7

Three of the five v4.3.7 fixes were real improvements to components that were not the cause. That is the §4.4 pattern again, and it is worth naming rather than smoothing over.

- **Roundtable composer.** v4.3.7 corrected the CSS selector from `data-page="roundtable"` to `compare-projects` — a genuine miss, correctly found. But that rule sets `overflow: hidden`, and the actual fault was `RoundtableWorkspace`'s `height: calc(100vh - 52px - 56px)`, which never counted `StudioPageHeader`, `.main-content`'s padding, or its 20px flex gap. Overshoot ≈ 99px. The v4.3.7 change converted *"scroll down to reach the composer"* into *"the composer is unreachable."* Height now comes from the flex parent; there is no number left to be wrong.
- **Inpaint paint.** v4.3.7 made the paint layer the sole hit target, which was right. The strokes were landing the whole time. The preview was composited with `source-in` against an **opaque** black background — and `source-in` keys off alpha, not luminance — so the accent fill covered the entire surface before the user touched it. Strokes on a transparent layer now; B/W export composited on demand.
- **Tool busy labels.** v4.3.7 added `searchingTool` and per-tool labels, which work. But `api.ts` called `onSearching(true)` with *no tool* the instant a Responses request was sent, and the fallthrough glyph was a globe — so every turn still opened wearing the web-search icon.

### The token finding

Projects (v4.3.5) and Roundtable (v4.3.5.1) both got windowing. **Chat and Code got neither** — the two tabs that run longest sent the entire transcript every turn, including code-interpreter output the UI itself had injected into the message text, with every attached image's base64 replayed from the first turn onward. `utils/chatWire.ts` is now the single source of truth for that payload, and the composer's estimate reads the same function so the two cannot drift.

### Residual
- Welcome isometric explode still needs a design pass to match the dark mockups
- GPT `image_generation` hosted tool parity with OpenAI's exact schema — routing gate verified; live image tool on GPT should be smoke-tested with a real key
- Auto-summarize project history (earmark)
- Compare side-by-side chat panes do not yet have the Chat/Code message treatment — **Ty's call: land it on Chat/Code first, extrapolate after**
- `CompareVideo.tsx:181` carries the same `calc(100vh - 52px - 56px)` magic number the Roundtable just lost. Latent repeat, earmarked

### Run
```
cd LocAI-studio_v4.3.8 && npm ci --ignore-scripts && npm run dev
```

---

## 3 · Architecture

`LocAI_ARCHITECTURE_v4.3.2.md` is the deep reference. This section is what a cold session needs before touching anything.

### 3.1 Stack

| Layer | Choice | Notes |
|:--|:--|:--|
| Framework | React 18 + TypeScript | (legacy doc says React 19 — see §9.4) |
| Bundler / dev server | Vite | `localhost:5173` |
| Persistence | IndexedDB + localStorage | no server, no backend DB |
| Styling | hand-written CSS + custom properties | **no Tailwind, no PostCSS, no component library** |
| Tokenizer | `gpt-tokenizer` (o200k) | the only non-core runtime dep ever added |
| Linting | deliberately removed in v2.6 | type-check gate is the quality gate |

Source root `src/` — `pages/`, `components/`, `hooks/`, `utils/`. Dev container path during development: `/home/claude/grok-frontend/`.

**Styling reality check.** `src/index.css` is ~1,550 lines of hand-written CSS with custom properties (`--bg`, `--text`, `--accent`, `--sidebar-w`, `--rail-w`, `--radius`, `--transition`…), plus roughly **1,970 inline `style={{ }}` objects** across the `.tsx` files. That is where most of the visual layer actually lives. Any design idea expressed in Tailwind class syntax **cannot be applied literally** — translate it into custom properties and the existing class vocabulary, or agree a Tailwind adoption with Ty explicitly first. Dependencies are effectively frozen.

**CSS order is load-bearing.** The welcome-takeover rules must stay **last** in `index.css`. Equal-specificity rules earlier in the file lose. This has bitten once.

### 3.2 Spaces

Seven top-level spaces. `data-space` on `.app-shell` drives a CSS accent retheme; a space-veil fade (~430 ms) masks the change so it never flashes. `runSpaceTransition(target, landing?)` handles it.

| Space | Accent | Rationale |
|:--|:--|:--|
| xAI | `#5E6AD2` | house identity (was near-black `#0a0a0a` pre-4.x) |
| GPT | `#0e9384` | OpenAI-adjacent without using their marks |
| Gemini | `#3b82f6` | |
| Kimi | `#ff6f61` | |
| Compare | split gradient | belongs to all of them — see below |
| Forge | `#c2410c` | ember; heat, local silicon doing the work |
| UnComfy | `#6d28d9` | |

**Compare is the exception and must stay one.** Its chip is a hard-stop gradient across every speaker's tint — four segments in chat modes, three in generate (Kimi has no image or video endpoint). Colouring it as a single provider would misrepresent it. Speaker tints come from `SPEAKER_META` in `utils/roundtable.ts`; the tab chip and the response panes **must read the same source**.

Key gating: GPT and Compare are gated behind an OpenAI key (modal shown once). Forge and UnComfy need no key — they are processes on the user's machine, not accounts.

### 3.3 Storage tiers (IndexedDB)

The most-debugged subsystem in the project. Understand it before touching anything media-related.

| Key | Contents | Lifetime |
|:--|:--|:--|
| `out:<id>` | full-resolution image or video Blob | images evicted past the 50-entry cap; **video blobs exempt since v3.0** |
| `prev:<id>` | 640 px preview | permanent |
| `prev-in:<id>:<i>` | 640 px preview of source *i* | permanent |
| `thumb:<id>` | 480 px thumbnail | permanent |
| `meta:<id>` | JSON metadata incl. `provider` | permanent |
| `in:<id>` / `in:<id>:<i>` | source image(s) | evicted with `out:` |
| `emb:<id>` | semantic-search embedding | permanent |
| `coll:` | collections | permanent |

**The critical asymmetry (found in v3.0):** an image evicted from `out:` survives via its permanent 640 px `prev:` copy. A video had **no permanent tier** — the blob was the only copy and its source CDN URL had long expired. Every video older than 50 generations was being silently destroyed. Video blobs are now exempt from eviction; `VIDEO_MODES_GLOBAL` is exported from `useStorage` for this.

`loadFull(entry, kind, opts?)` walks `out:` → `prev:` → `thumb:`. Passing `{ mediaOnly: true }` returns `''` for video entries rather than a still frame — added because the lightbox was serving frozen JPEGs that looked like broken video.

**Archive media is not on the entry.** A `HistoryEntry` carries an `id`; the pixels live under `prev:` / `thumb:` / `out:`. Anything rendering an archive image **must** walk that tier chain — use `useArchiveThumb()` in `utils/archiveThumb.ts`. Rendering `entry.thumbnailUrl` directly works only for media generated in the current session and produces a grid of blank cards for everything else. This shipped as a bug in v4.2.1; it was the **second** time this exact class of bug cost a release, and both times the correct implementation already existed fifty lines away.

**History entries are not tab-keyed.** An entry records a `GenerationMode` (`'text-to-image'`) and a `provider` (`'openai'`); it never records a tab key (`'gpt-image'`). Filtering history by the prompt scope key therefore returns **nothing** on every prefixed page — GPT, Gemini, Forge, UnComfy. Use `entryOnTab()` in `utils/promptScope.ts`, which matches space (via provider) **and** mode. The two key spaces look identical and are not.

### 3.4 Proxy architecture (`vite.config.ts`)

All provider traffic goes through the Vite dev proxy so the browser sees same-origin paths and no CORS config is needed anywhere.

| Route | Target |
|:--|:--|
| `/v1` | `https://api.x.ai` |
| `/mgmt` | `https://management-api.x.ai` |
| `/openai` | `https://api.openai.com` |
| `/xai-cdn` | `https://vidgen.x.ai` |
| `/imgen` | xAI temporary image host (used to inline 2.0 URL results) |
| `/forge` | `http://127.0.0.1:7860` |
| ComfyUI route | local ComfyUI backend |

**Every proxy target uses a non-pooling `https.Agent({ keepAlive: false })` plus a `Connection: close` header.** This was the fix for the "phantom 500" bug and must never be removed (§8.1, v2.9.6). Long-render routes carry `timeout: 600000` and `proxyTimeout: 600000`.

**Adding a proxy route requires a dev-server restart** — Vite reads its config only at startup. Say this out loud whenever a route is added; it has cost a debugging session already.

### 3.5 The render model — the single most important fact about this codebase

**Pages stay mounted.** Generative pages are not unmounted on navigation; they hide with `display: none`, so an in-flight job survives a tab switch.

Anything that assumes *"I am rendering, therefore I am visible"* is wrong. In v4.2.0 every page's composer portalled into the rail at once, producing seven stacked CONTROLS blocks. The visibility test is `el.offsetParent !== null`, re-run when the `pageKey` in `ControlsSlotProvider` changes. **Never test visibility during render.**

Related trap: **presence vs content.** v4.3.0 inferred "this note exists" from "this note has text", while `putNote` deleted empty notes — so creating a note with a whitespace placeholder deleted it immediately and the rail widget did nothing on every tab. `Note.open` now records existence separately. If you add another store, keep those two questions apart.

### 3.6 Registries — add here first

| File | Owns |
|:--|:--|
| `src/spaces.ts` | space identity (label, landing, home, logo) |
| `src/nav.ts` | every route each space offers; Welcome intent routing |
| `src/utils/promptScope.ts` | the tab key a prompt saves under; scope tests; `entryOnTab()` |
| `src/utils/roundtable.ts` | stance presets, speaker metadata, round/spend caps |
| `src/utils/videoCapabilities.ts` | per-model video capability, durations, aspects, $/sec, sunsets, `isSunset()` |
| `src/utils/imageCapabilities.ts` | per-model blurb, typical wait, $/image |
| `src/utils/appTools.ts` | per-model tool allow/block lists |
| `src/utils/costs.ts` | pricing |

**A new page or space is a registry entry first, JSX second.** If you find yourself adding a per-space `if` branch to a component, the registry is missing a field.

`spaces.ts` and `nav.ts` **throw on an unknown key**. A lookup that misses must be a visible failure, never a default to whichever branch happened to be last — that is exactly how the v3.8 Kimi bug shipped.

### 3.7 Component patterns and shared levers

- **`GenerationShell`** — wraps every generate page. Owns the result pane and renders the progress overlay *on* it (fixed in v2.9.6; it used to render as a sibling below, so one change fixed every generate tab).
- **`FloatingCommandBar`** — used by nine pages. Anything that must appear in every composer goes here **once, delivered by context** — not threaded as a prop through nine page components. This is how the prompt drawer reached every page without touching a single page file.
- **Dual controls (v4.2)** — `FloatingCommandBar` renders its `chips` node twice: once in the composer, once via `createPortal` into a mount node the rail exposes. Both are the **same** controlled components reading the same page state and calling the same setters, so there is nothing to synchronise and nothing can drift. It is delivered by portal rather than by lifting state because the chips node is rebuilt on every page render — pushing it up through a `setState` would re-render the owner and rebuild it, forever. Gated by `dualControlPage` in `App.tsx` to image/video pages. **If a chip is ever found holding its value in internal `useState`, it will drift between the two copies and must be lifted to props.**
- **`pages/Chat.tsx` is mounted five times** (xAI chat/code, GPT chat/code, Kimi chat). Anything added there reaches all five; anything conditional must key off **props**, not the page id, which it never sees. Tool props are attached to the four xAI/GPT mounts only.
- **`MessageContent`** (`src/components/MessageContent.tsx`) — the shared lightweight markdown renderer. Chat, ProjectWorkspace and RoundtableWorkspace all use it, streaming bubbles included. It escapes HTML.
- **`captureVideoFrame`** (`src/utils/videoFrame.ts`) — the single shared video frame grabber. DOM-attached element, blob-buffered, tries both seek and a brief `play()`, draws on timeout. See §8.1 v2.9.10 for why every one of those clauses is load-bearing.
- **`ApiConsole`** — accepts any absolute path, sends an auth header only when a key is present, so it works against xAI, OpenAI and local backends alike.
- **`RailHost` / `StudioRailHost`** — shares one panel chain across the shell so the rail can never resolve to null (the v4.1.0 empty-rail bug, §8.3).

### 3.8 Tool-call loop shape

`api.ts` emits `function_call` from `response.output_item.done` — documented as arriving **whole in one event, never as deltas**. A UI that assumes incremental streaming deltas needs a branch here.

`Chat.tsx` holds the call as a *proposal*; `App.runAppTool` executes only after approval; the continuation posts `function_call_output` with `previous_response_id` rather than resending the transcript (which would duplicate and re-bill it).

`generate_image` deliberately **routes to the generative page with the prompt loaded** instead of generating from chat — the image pages own model, aspect, filing and cost.

**Tool capability is per model, not per provider.** `utils/appTools.ts` holds an ALLOW-list (Grok 4 family, GPT-5 family, codex) and a BLOCK-list (non-reasoning, mini, image/video ids). Anything unrecognised gets no tools. This matters because Roundtable lets each seat pick its own model and the chat pages keep older models on purpose so past results reproduce — handing one a tools array either errors or is silently ignored, and silent is worse. **Widening the allow-list is a deliberate act after a real test with a key.**

### 3.9 Notes store

One store, `utils/notes.ts`, keyed by scope:

```
tab sticky  -> promptScopeKey(page, compareMode)   e.g. 'comfy-txt2img'
entry note  -> entryScope(generationId)            e.g. 'entry:abc123'
```

Different objects, same shape, same store — which is what makes the Gallery's read-only summary a single grouped read instead of a second system. Sticky geometry is stored as **percentages of the viewport**; pixels put a note off-screen on a narrower window with no way to drag it back. `z-index`: sticky 65, above the canvas, below the prompt popover (90) and rail (70).

### 3.10 Prompt storage

`SavedPrompt.mode` holds the **exact tab key** (`gemini-video`, `comfy-txt2img`, `compare-t2i`). Unchanged since v3.3.2 and **not migrated**.

v4.1 added a *reader*, not a new format: `promptScopeKey()` computes the current key (it was a 12-branch ternary duplicated twice), and `promptInScope()` supports three breadths — this page / this tab / everywhere. Prompts carry their negative prompt and full parameter set, so restoring one restores a *setup*, not just words.

**Known debt (F2):** `mode` is *typed* `GenerationMode` while *storing* tab keys, forcing `as never` at two call sites. Widening it touches persisted data — its own build, nothing else in it.

### 3.11 Gallery scroll

A child bounded with `max-height` is **not** independent while its parent scrolls — this failed twice before landing. The Gallery route sets `.main-content { overflow: hidden }` via `app-shell[data-page]`, and the left column is a flex stack: filters and maintenance hold their size, `.gallery-scroll` takes the remainder. **Any new element added to the Gallery's left column must be `flex: none`** or it will steal height from the entry wall.

---

## 4 · Standing rules

These are not preferences. Each one exists because breaking it cost a build, a release, or Ty's money. Treat them as laws.

### 4.1 Never invent a model ID

This has happened **three times**: `grok-imagine-image-speed` (invented from memory), `aurora` (which is the xAI *space codename* — the wordmark suffix in `spaces.ts` and the hero glow — never a model), and a guessed `grok-4-6` hyphen form that would have failed at runtime because the real id is `grok-4.6` **with a dot**.

- **No component hardcodes a model list.** IDs come from the provider catalogs (`api.ts` / `openai.ts` / `gemini.ts` / `kimi.ts`) or from the backend (`comfy.ts` / `forge.ts`). Prices come from `costs.ts`.
- **If the UI cannot name where a model came from, it does not render it.**
- This is why `WelcomeLauncher` picks intent + provider only and routes to the page whose own selector is the authority. Do not "improve" it with a model dropdown backed by a literal array.
- Research notes (§6) are **not** a source of truth. They record what to look for and where the doubt is. The live catalog is the truth.

**Watch for whitelists.** `XAI_PROJECT_MODEL_IDS` in `App.tsx` is a hard-coded allow-list and it silently hid Grok 4.6 for a full version. The Chat and Code tabs filter by *exclude* list and were fine. Any new whitelist is a future silent miss — prefer exclusion.

### 4.2 Configurable, not architectural — *"don't build only for me"*

Ty's single most important standing correction.

- Nothing about a specific user's models, folders or paths may be hardcoded.
- Populate every picker from what the backend reports.
- Where a path is genuinely needed, **ask the user and remember it** (e.g. a stored forge-root key), never probe the filesystem.
- **The app never reads the disk.** It assembles commands for the user to run.
- Every catalog call fails soft — a missing endpoint costs one picker, not the page, and the Backend tab names which endpoints the user's build didn't answer.

### 4.3 No silent fallbacks

- `spaces.ts` / `nav.ts` throw on unknown keys.
- Never show an empty field that pretends to be data (why the Prepaid chip was retired — xAI's Management API cannot expose promotional credit, so it was a permanently empty field masquerading as a reading).
- Never let a placeholder masquerade as content: **a video entry must never use its source image as card art.** If frame capture fails, archive blank and heal from the sidebar. An empty placeholder beats confidently showing the wrong image.
- Record `$0` rather than invent a number where pricing is unverified. State uncertainty in-app where it affects the user (the Sora deprecation notice in red).

### 4.4 Root causes, not layers of healing

If a fix does not take, **go read the code that already works** before writing a third variant. The Ref→Video thumbnail bug was "fixed" six times across the project's life; the working implementation sat fifty lines away in another file the whole time. The archive-thumbnail bug then repeated the identical pattern two years of versions later.

### 4.5 Blast-radius check before touching shared paths

Anything touching a **persistent server-side setting** or a **shared code path** gets an explicit blast-radius check before shipping. The GPU lock and prompt storage both qualify; each moves in a build of its own with nothing else in it. The `forge_additional_modules` cascade broke every checkpoint **twice** (§8.1, v3.1.x) precisely because this check wasn't run.

### 4.6 Version and packaging discipline

- Milestones are earned. **Do not reference a future version number casually.**
- Both the `.zip` filename **and** the nested folder carry the version. Both. Every time.
- A handoff document ships in every package, detailed enough for a cold instance to resume.
- Never re-issue a different build under a version already shipped without saying so loudly in the release note.

### 4.7 Credit efficiency

Ty tracks usage actively and has asked for "conservative energy" by name.

- Batch edits. Don't re-read files unnecessarily.
- Search once, precisely, when it prevents a wrong 12 GB download.
- Prefer one large well-anchored edit script over five small ones.
- **Gate and save work as you go** — long builds have hit usage limits mid-flight.
- Anything that spends the user's API credits must be explicit and labelled, never automatic. (The Imagine 2.0 probe button states that it costs one or two generations.)

### 4.8 Editing style — learned the hard way

- Use `python3` heredocs with **count-checked** replaces that **PRINT misses rather than asserting**.
- **Never hard-assert mid-script.** A crash loses every in-memory edit made before it. This has bitten repeatedly.
- **Never splice by index ranges across unread regions.** This deleted the Compare and GPT Code page renders entirely in v2.9.7. Anchor tightly.
- Re-read a file before editing if earlier edits may have shifted anchors.

### 4.9 Structured state, serialized late

The LoRA stack lives as `[{ name, weight }]` in state and only becomes `<lora:name:weight>` at send time — so Gallery cards show real chips, redo restores slider positions, and pasted prompts parse tags back into the stack. Same principle for Forge settings (JSON snapshot on saved prompts, A1111 infotext on gallery entries).

### 4.10 Presets and defaults follow the checkpoint

Optimal settings are a property of the **model**, not of Stable Diffusion. 30 steps at CFG 7 suits SDXL and is flatly wrong for a Lightning/LCM model wanting 6 steps at CFG 1.5. Per-checkpoint saved baselines, re-baseline-able from whatever is on screen. `inferArch()` + `ARCH_DEFAULTS` handle resolution: SD 1.5 trained at 512 and asked for 1024 sees room for two subjects and grows a second body — a real generated artefact that produced this rule.

Full parameter ranges with **visual guidance rather than clamps** — the LoRA slider runs −5…5 with a shaded 0–1.5 typical band and double-click to reset, because slider/LECO LoRAs are designed around extremes (Ty's correction to a proposed ±2).

### 4.11 Target a contract, not a project

Building against the `/sdapi/v1` contract rather than against Forge specifically meant A1111 worked as a drop-in when Forge's dependency chain failed. Repeatedly vindicated. Apply the same instinct to provider APIs.

---

## 5 · Design language and performance budget

### 5.1 Visual language

**Palette** — near-blacks, never pure black. Deep `#020203`, base `#050506`, elevated `#0a0a0c`. Text `#EDEDEF`, muted `#8A8F98`. Borders 6–13% white. Accent is **per-space, not global** (§3.2), defined in `index.css` under `[data-space]` and mirrored in `StudioTopBar`.

**Type** — Inter / system-ui. Headlines 600 weight, `letter-spacing: -.03em`, gradient fill white → 66% white. Display sizes `clamp(30–54px)`. Labels are mono, 10px, `.14em` tracking, uppercase. Mono eyebrow at `.2em` in `#9aa3e8` with a lit dot.

**Surfaces** — `.card` / `.canvas-pane` on `--bg2` with layered shadows. Composer border `color-mix(accent 22%)`.

**Motion** — 180–300 ms, `cubic-bezier(.16, 1, .3, 1)`. Movements under 8 px. Scale changes 0.98–1.02. Never bouncy. Always honour `prefers-reduced-motion`.

**Radius** — 8 px controls, 14 px cards, 20 px large surfaces, 999 px pills.

**Composer** — a single translucent floating pill (`.chat-composer-pill`), `position: fixed`, inset from `--sidebar-w` and `--rail-w` so it uses the same math as the generate-tab command bar. One surface, not a nested double-bordered box. Transparent textarea inside. Hover/focus lifts border and shadow toward the space accent. `FloatingCommandBar`'s inner surface uses the same class — chat and generate must read as one language.

### 5.2 Performance budget — non-negotiable, learned by breaking it

An interactive mockup stuttered on Ty's machine. These rules are the fix, in order of cost discovered:

1. **`backdrop-filter` is a budget, not a texture.** The app spends it on the two composers (`.floating-command-bar`, `.chat-composer-pill`) and **nowhere else**. Each layer snapshots and re-blurs everything behind it every frame, and they compound — which is why opening the rail made it worse. Six stacked layers was the original sin. Adding a seventh is not a small change.
2. **Never animate a large blur.** A 900×600 element under `blur(140px)` on an infinite loop cannot be cached while moving. A radial-gradient falls off softly for free and buys the same look.
3. **Reveal-on-hover is CSS, never React state.** `:hover` / `:focus-within` only. Re-rendering a panel of live controls on mouse movement is what stuttered.
4. **Scrims are flat `rgba`.** Never blurred.
5. **No `background-attachment: fixed`** — full repaint per scroll tick.
6. Moving overlays get `will-change: transform` and `contain: layout paint`.
7. `prefers-reduced-motion` **force-pins the rail.** It is not decorative — hiding settings behind a gesture the user opted out of would cost them the settings.

If it stutters again, next to go: the `.grid-overlay`, then the last `backdrop-filter`.

**Remember the machine may be holding 12 GB of model weights on the GPU at the same time.** Effects that are cheap in isolation are quadratic in combination.

### 5.3 Layout / scroll rules

- The centre column scrolls; sidebars and the config rail stay put.
- Keep-alive wrappers toggle `display: block/none` **only** — no `height: 0`, no `overflow` traps. The v4.0.2 regression (`.main-content:has(.chat-main) { overflow: hidden }` plus `height:100%` / `minHeight:0` wrappers) broke the scroll chain entirely: nothing scrolled, or the shell fought the sidebars.
- Sidebar navigation for modes, **not in-page tab strips**. Ty requested this explicitly for consistency across spaces, and called the in-page version a "lazy inconsistency."
- Welcome screens show blank history and prompt sidebars. Legacy trap: `onWelcome` is the pre-Studio xAI welcome flag and it gates real behaviour (it blanks the prompt shelf). Audit any use of `showWelcome` / `onWelcome` before trusting it.

---

## 6 · Provider reference

> Compiled 12–13 Aug 2026 and dated deliberately. **Research is not a source of truth** (§4.1). This records what to look for and where the doubt is.

### 6.1 xAI — Grok 4.6 (confirmed live 12 Aug 2026)

| Field | Value |
|:--|:--|
| Model ID | `grok-4.6` — **note the dot** |
| Input | $2.00 / 1M tokens |
| Cached input | **$0.50 / 1M tokens** |
| Output | $6.00 / 1M tokens |
| Higher-context pricing | different rates above a 200K window |
| Regions | us-east-1, us-west-2 |
| Rate limits | 150 req/sec · 50,000,000 tokens/min |

Same price as Grok 4.5, meaningful gains on coding, terminal, knowledge-work and agent benchmarks. Positioned for long-running agents.

**Cost-tracking gap:** `costs.ts` has no concept of *cached* input tokens. A cached token is a quarter the price of a fresh one, so on a long conversation the app's spend figure reads **high**. Worth modelling before trusting the number on heavy chat use.

Other chat IDs in use: `grok-4.5`, `grok-4.3`, `grok-4.20`. GPT default `gpt-5.6-terra`.

### 6.2 xAI has moved to the Responses API — the largest open integration question

Every current xAI example calls **`https://api.x.ai/v1/responses`**. Chat completions is now listed in the docs sidebar as **"Completions (Legacy)"**, with a dedicated *Migrating to Responses API* guide.

Before doing anything else with the xAI space, check which endpoint `utils/api.ts` calls. `/v1/chat/completions` still works — legacy, not removed — but new capabilities land on Responses first, and the shapes differ:

- Responses takes `input`, not `messages`.
- It returns an `output` array of typed items (`message`, `function_call`), not `choices[].message`.
- Multi-turn tool loops use `previous_response_id` rather than resending the whole history — a real saving on long agentic exchanges, and a structural change to how a conversation is tracked. (The app's tool loop already uses `previous_response_id`, §3.8.)

Also on the docs sidebar and previously unmodelled: a **Voice API** (TTS, STT, speech-to-speech, custom voices), **Files & Collections with RAG search**, a **Batch API**, deferred completions, context compaction, priority processing, WebSocket mode, and Multi-Agent. There is a *Model Retirement on May 15* migration page — read it before assuming any older ID still resolves.

**Migration is the largest, most disruptive item on the board. It gets its own build with a proper blast-radius check.**

### 6.3 xAI tools

xAI splits tools in two, and the distinction decides who runs what:

- **Built-in (server-side)** — execute on xAI's machines inside one request: `web_search`, `x_search`, `code_execution`, `image_generation`, `collections_search` (RAG), remote MCP tools.
- **Custom (client-side)** — function calling. The model pauses, returns a `tool_call`, you execute locally and hand back the result.

The Chat config panel's Web search / X search / Code interpreter / Image generation toggles map **one-to-one onto the built-in tools**. Verify what `api.ts` actually sends before building more on top.

Rules worth knowing before writing schemas:

- `tool_choice`: `"auto"` (default), `"required"`, `"none"`, or force one by name.
- Parallel tool calls are **on by default**; one response may contain several. Disable with `parallel_tool_calls: false`.
- Max **200 tools** per request.
- A tool's `parameters` root **must** be an object, or an `anyOf`/`oneOf` where every branch is an object. Anything else is rejected with a `400` naming the tool.
- **Streaming caveat:** a function call arrives whole in a single chunk, never across deltas (§3.8).

### 6.4 Structured outputs — the highest-value unbuilt integration

Set `response_format.type` to `"json_schema"` with a schema and the response is **guaranteed** to match it. Tool arguments are always schema-strict (`strict` is implicitly true).

**Why this matters most here: the Roundtable jury verdict.** The Jury of Peers stance instructs each speaker to end with a `VERDICT: … | CONFIDENCE: …` line which the app finds by string matching. That is a prompt-level convention held together by hope — a model that phrases it differently, translates it, or wraps it in markdown breaks the parse *silently*. A schema turns it into a contract the API enforces:

```
{ verdict: string, confidence: number, reasoning: string }
```

The verdict strip could then render structured fields instead of regex results, and confidence becomes a real number to sort by. **Strongest reason to adopt structured outputs, and worth doing before adding more Roundtable UI.**

Second use: the archive recipe — extracting settings from A1111 infotext or normalising a recipe across providers is exactly the document-parsing case the feature exists for.

Schema constraints, enforced:

- **Supported:** string, number, integer, boolean, null, enum, const, array, object, `anyOf`, `oneOf`, `allOf` (single subschema), `$ref`/`$defs` (non-circular).
- `additionalProperties` **defaults to `false`** and must be set `true` explicitly. Easy to trip over.
- Nullable is a type array — `{"type": ["string","null"]}` — or an `anyOf` with null. Fields absent from `required` are optional.
- **Enforced string formats:** date, time, date-time, email, uuid, ipv4, ipv6, uri. Others accepted but not enforced.
- **Guaranteed ceilings:** minLength/maxLength 2,048; minItems/maxItems 256; minProperties/maxProperties 64. Beyond these, conformance falls back to model behaviour.
- **Best-effort only** (validate yourself): `not`, `if`/`then`/`else`, multi-subschema `allOf`, unlisted formats.
- **Rejected with 400:** empty `enum`/`anyOf`, a property schema of `true`/`false`, `maxContains`/`minContains`, `items` as an array (use `prefixItems`).
- **Regex `pattern`** is an ECMA-262 subset: no backreferences, no Unicode property escapes, no word boundaries, no lookahead/lookbehind, no inline modifiers. `^`/`$` are implicit (always matches the whole string), `.` matches newlines, capturing groups have no semantic effect.

Structured outputs **combined with tools** is Grok 4 family only, and works with both server-side and client-side tools — so "search the web, then give me a typed object" is one call.

### 6.5 Grok Imagine Image 2.0

**Endpoint:** `POST https://api.x.ai/v1/images/generations` — the same one the app already calls.

| Parameter | Values | Notes |
|:--|:--|:--|
| `model` | `grok-imagine-image-2.0`, `grok-imagine-image-quality`, `grok-imagine-image` | there is **no** `-speed` alias |
| `prompt` | string | |
| `n` | integer | batch from one prompt in one request |
| `aspect_ratio` | `1:1` `16:9` `9:16` `4:3` `3:4` `3:2` `2:3` `2:1` `1:2` `19.5:9` `9:19.5` `20:9` `9:20` `auto` | |
| `resolution` | `1k`, `2k` | |
| `quality` | `low`, `medium` (default `medium`) | **only supported on 2.0** |
| `response_format` | `url` (default), `b64_json` | **never send `b64_json` on 2.0 — see below** |

**Pricing (2.0):** text input free; image input $0.01/image. Output — 1K low $0.04 / medium $0.06; 2K low $0.06 / medium $0.08. **Limits:** 300 RPM, 5 RPS. **Regions:** us-east-1, us-west-2.

**Modalities are `Text, Image -> Image`** — it accepts image input, so it serves image-to-image and editing, not just generation.

**The `b64_json` finding — this overrides the research note.** The 12 Aug research said returned URLs are temporary so the app should keep requesting `b64_json`. Live testing then established that **`response_format: b64_json` severs the connection on 2.0**, producing a socket hang-up that Vite surfaces as an empty 500. The app now takes the URL response and **inlines the bytes through the `/imgen` proxy as a data URI**, which solves the expiry problem without the fatal parameter. Never re-add `b64_json` to a 2.0 call.

**What the probe established (14 Aug 2026, Account → Diagnostics):**

| Body | Result |
|:--|:--|
| Minimal `{ model, prompt }` | 200 · ~51 s through the Vite proxy |
| Full `{ model, prompt, quality, resolution }` (first probe run) | socket hang-up / empty 500 |
| Minimal retry immediately after a hung full | also hangs — the failure poisons the next call |
| Full body, re-tested with a **short** prompt (v4.3.4) | 200 with quality and resolution present |

Conclusion carried into v4.3.4: the controls are safe; **long or moderated prompts** are what produce the residual empty 500s. That is an upstream behaviour, not a missing field. When isolating anything on 2.0, use a short prompt.

**Response metadata worth surfacing** (xAI SDK): `respect_moderation` tells you whether the image passed moderation, and `model` resolves aliases to what actually ran. A moderated result currently just looks like a failure.

**Open defect flagged in research, verification unknown:** the in-chat `generate_image` executor passed `{ n, size }` with an `as never` cast, bypassing the type check — the documented shape uses `aspect_ratio` and `resolution`, not `size`. Verify against `TextToImageOptions` before building anything on it. Flagged as a real defect, not polish.

**Precise Edit** — the consumer app segments an image into named objects ("bedside table", "table lamp") and lets you act on one. The API exposes image editing; it does **not** expose that segmentation list. Recreating it means running segmentation locally or prompting for a described region and accepting a looser result. Prototype "describe the region" before attempting real masks — the app already has a mask canvas for the local backends, which is the closest existing surface.

### 6.6 Sunsets and deprecations

| Model / API | Ends | Confidence |
|:--|:--|:--|
| OpenAI Sora 2 models + Videos API | 24 Sep 2026 | High — announced, shown in-app in red |
| Reve public API | **14 Aug 2026** | High — imminent as of this doc |
| Runway `gen3a_turbo` | 30 Jul 2026 (passed) | High |
| xAI "Model Retirement on May 15" | see xAI migration page | **Unread — check** |

`videoCapabilities.ts` already has a `sunset` field and `isSunset()`. Sora should **expire itself** rather than being removed by hand.

### 6.7 ComfyUI Partner Nodes — the "why not just use Comfy" answer

Formerly "API nodes", now **Partner Nodes**: 60+ nodes across 11+ model families (Kling, Veo, OpenAI, Runway, Pika and others).

**The catch:** built-in Partner Nodes do not call vendors directly. They route through `api.comfy.org`, a proxy that replaces vendor pricing with Comfy credits. Bring-your-own-key covers Runway and Google Gemini, others on request for Enterprise, enabled per workspace. A third-party extension (`comfy-api-liberation`) rewrites the proxy URLs to hit vendors directly.

**Conclusion:** LocAI's direct-to-vendor calls with the user's own keys are a genuine differentiator, not a redundancy. Routing the cloud tabs through Partner Nodes would surrender the property that defines the product.

### 6.8 Corporate note

SpaceX acquired xAI in **February 2026**. The AI operation markets itself as **SpaceXAI** and its docs are titled that way; Arena lists its models under that name. The consumer Grok brand is unchanged, and the app's "xAI" space naming is fine as is.

---

## 7 · Open threads

Ty's own B*n* / F*n* numbering is preserved where he supplied it. Nothing here is scoped or agreed unless it says so.

### 7.1 Active defects

| # | Item | Notes |
|:--|:--|:--|
| — | Imagine 2.0 empty-500s on long/moderated prompts | Upstream, not a missing field. Surface `respect_moderation` so a moderated result stops looking like a failure |
| — | Edit paths on 2.0 | Verify `is20` branching reaches Image-to-Image and Multi-Image Edit end to end; these historically forced `b64_json` |
| — | In-chat `generate_image` sends `{ n, size }` with `as never` | Documented shape uses `aspect_ratio` / `resolution`. Real defect (§6.5) |
| — | Roundtable sends `webSearch: false` on its own path | Tool flags did not reach that sender in v4.3.4 |
| — | `CompareVideo.tsx:181` `calc(100vh - 52px - 56px)` | Same magic number the Roundtable lost in v4.3.8. Latent clipping repeat |
| — | `SourcePanel` still uses the `inset: 0` size flash | `MaskCanvas` moved to a real proportional rect in v4.3.8; SourcePanel left alone deliberately |
| — | Project context ≈151k tokens re-sent every turn | Genuine credit burn. Needs a summary/window design pass |
| — | Leaked tool/citation markup **stored** in project history | Renderer escapes it; stopping the store is a separate fix |
| — | `costs.ts` has no cached-token concept | Spend reads high on long chats (§6.1) |
| — | `uiMode` survives as a const `'studio'` | ~10 dead reads still branch on it. Safe cleanup, not urgent |
| — | Five dead-code files from the v4.0.3 restore | `CardMarquee`, `ImageOptions`, `ModelSelector`, `pages/Projects`, `pages/RepairImage`. Typecheck clean, imported by nothing, safe to delete |

### 7.2 Named features, not built

| # | Item | Notes |
|:--|:--|:--|
| F1 | Forge / UnComfy page interiors | Tabs, nav, lock and rail are wired; page bodies are 4.0.3 as-is. Open questions **for Ty**: is inpaint a mode of the image page or its own destination? Should the checkpoint → text-encoder → VAE inference chain show inferred values read-only with an Override, or stay fully manual? Handover UX — navigate to the holder's Backend page (current) vs an in-place takeover card (Ty called this a legitimate either/or; not built). **The lock touches persistent server-side state: it moves in a build of its own** |
| F2 | `SavedPrompt.mode` type widening | Typed `GenerationMode`, stores tab keys, forces `as never` twice. Touches persisted data — own build |
| F3 | Roundtable interior | Stance picker, speaker toggles, round limit, spend ceiling exist but live in the workspace, not the settings rail. Per-pane spend chips discussed, not built |
| F4 | Studio Welcome recents | Currently sends clicks to the Gallery. Opening the exact entry in its originating tab needs the per-entry route mapping `handleGalleryUsePrompt` already half has |
| — | Per-page generation controls in the settings rail | Aspect, count, model, quality still live in each page's bottom bar. A ~20-component page-level refactor; the `FloatingCommandBar` context lever (§3.7) is how it would be delivered |
| — | Prompt experience | Currently the relocated v4.0.3 shelf with scope switching, **not** the composer-mounted drawer with per-row Move/star/version from Ty's mockup |
| — | Mockup elements not built | Bento grid with hero card, marquee strip, pane-bar action row on results, sidebar shelf |
| — | Model lists on Welcome | Ty asked for models visible there. Catalogs are **fetched at runtime**; there is no static list and hardcoding one is forbidden (§4.1). Surfacing real models means firing a catalog fetch per provider on load — **Ty's decision to make, not something to do silently.** Today the launcher shows real routes per provider |
| — | One-field isolation probe for 2.0 | Minimal + `quality` alone, then + `resolution` alone, to learn exactly which control is safe if the residual 500s recur |

### 7.3 Ty's 4.x wishlist (from `AI_Verdicts`)

1. **Complete UI overhaul for 4.x** — more pleasant, modern, interactive. Page heroes down to the final generation being more expressive, interactive and alive.
2. **Artifacts in Chat and Code** — the ability to deliver or store artifacts sent from compatible models, growing Projects from *"review this code"* to *"fix and ship this code back to me."* Plus inline interactive rendering (JSON/HTML previews) handled correctly, the way modern Claude/GPT clients do it.
3. **Hunt inconsistencies** — not every prompt pane/composer has the lifted shadow on its page; the Gemini chat page's UI is more mature (text-message feel) than the others.
4. **Provider docs referenced per space** so tools like web search are wired into their corresponding spaces.
5. **"Delete all" for attachments** on the current chat prompt.

### 7.4 Structural recommendations from external reviews

Consolidated from §12. These are the ones multiple reviewers raised independently:

1. **Decompose `App.tsx`.** It carries 45+ routes with `Page`, `PANEL_TITLES`, `PAGE_MODE` hand-synced. A `PAGES` registry (id, space, component, mode, rail behaviour, title) so sidebar, titles, modes and rail decisions all derive from **one list**. This is §3.6's rule applied to routing. Blast-radius check, no feature work in the same build.
2. **Kill the archive meta whitelist structurally.** It has silently eaten fields three times. A runtime smoke test catches it *after* the fact; `ArchiveRecord` as a mapped/pick type over `HistoryEntry` with one serializer makes adding a field a **compile error** until it's archived.
3. **One generation adapter interface** (capabilities / estimate / run / cancel / poll) consumed by tabs, SeedLab and Compare. The capability registry trial should graduate or be deleted — don't leave it half-adopted.
4. **Consolidate duplicated logic.** One video-frame capture, one poll-with-retry, one injection mechanism (a small context or event bus instead of ~10 repeated `injectedPrompt`/`consumedRef` prop chains with subtle variations). Sora's create-and-poll is inlined in two places; `fetchWithRetry` is duplicated.
5. **A UI token layer.** CSS vars exist; consolidate sizing, radius, spacing, text scales and control heights into shared primitives so panel anatomy (title → hint → controls → secondary actions) stops drifting.
6. **IndexedDB scale.** `ReferencePicker` / `CollectionPicker` do prefix scans (`idbKeys('meta:')`) then fetch and `JSON.parse` every record in parallel. Fine at hundreds, a main-thread lockup at thousands. Needs an index or a meta cache.
7. **Base64 in React state.** `MaskCanvas`, `SourcePanel` and `ReferencePicker` pass image payloads as raw data URIs. `Blob` + `URL.createObjectURL()` avoids the V8 GC overhead and re-render stutter.
8. **Progressive disclosure.** Basic / Advanced / Lab view modes per tab; default newcomers to Basic. The consistent verdict across all four reviewers is that feature accretion is outpacing information architecture.

Longer-horizon ideas worth keeping visible: a **local LLM provider** (Ollama/llama.cpp) to complete the "cloud or local" thesis — currently local means images only, and a local model joining the Roundtable is a genuinely good endpoint for that work; **continuous backup** via the File System Access API (pick a folder once, archive syncs, the stale-backup nag disappears); **ledger reconciliation** against xAI's Management API usage; prompt-version diff view; blind A/B rating in Compare to accumulate a preference dataset; export a standalone HTML gallery.

### 7.5 Deferred by decision

- **Auto-summarize project history** beyond `HISTORY_MESSAGE_WINDOW` (earmarked at v4.3.5 planning; hard window only for now).
- **LocAI Server / local memory sidecar** — not the xAI Files API tab.

| Thread | Note |
|:--|:--|
| Sora replacement | API shuts down 24 Sep 2026 |
| GPT mask compositing client-side | GPT "masks" are prompt guidance, not pixel-exact — this is Forge/Comfy's structural advantage |
| Tauri desktop app | Tabled with a clear rationale, not rejected. Absorbs the Vite proxy, keys to OS keychain, localhost stays localhost |
| Open-source repo | Tabled — implies supporting strangers, a different commitment |
| App rename | Ty owns this. All suggestions to date rejected |
| Seed lab X/Y grid | Shipped in the 3.x line (see §12 — reviewers rate it the hallmark feature) |

### 7.6 Won't fix

- **xAI promotional credit display** — no xAI endpoint exposes it. Console-only. This is why the Prepaid chip was retired rather than left showing zero.

---

## 8 · Release history and reasoning

The in-app Releases page is the factual timeline. This adds the reasoning — what prompted each build, what was rejected, what was learned. **Append-only. Never edit a past entry** (§0.2); corrections go in §9.

### 8.1 The 3.x line and before (v0.6 → v3.1.2)

Detailed conversational context exists from v2.6 onward; earlier builds are summarised from release notes only.

**v0.6 → v2.5 — pre-history.** Single-provider (xAI) image and video. Progressive additions: chat, code, gallery, projects, prompt library with versioning, semantic search over the archive, A1111 metadata parsing for ingesting externally-generated files, collections, spend tracking. **The v2.5 A1111 parameters parser matters later** — written to read other tools' files, it became the *writer* when Forge shipped in v3.0.

**v2.6 — housekeeping.** ESLint chain removed to speed the build/package loop. Deliberate: the type-check gate was considered sufficient and lint was slowing iteration.

**v2.8 — the OpenAI pivot.** Added the GPT space. Introduced `gpt-tokenizer` (o200k) — the only runtime dependency added in the project's history, and only after verifying it on npm. Established per-provider pricing and the **"honest zero"** convention.

**v2.9.5 — five bugs, two features.** The GPT space worked but its wiring leaked into xAI. `handleSelectHistoryEntry` routed purely on `entry.mode`, so a GPT record with mode `text-to-image` navigated to the *xAI* text-to-image tab — provider was never consulted. An audit of the same panel found **every** send-to button hardwired to xAI tabs. Sora video shipped on OpenAI's documented job-and-poll flow, with its deprecation stated in red beneath the controls. Compare shipped: one prompt, two providers, fired simultaneously and **deliberately not awaited together**, so a slow render never holds the fast one hostage.

**v2.9.6 — the socket discovery.** Nine items, of which two matter permanently. First, Compare was sending `grok-imagine-image-speed`, a model ID hallucinated from memory — fixed by building Compare's menu from `IMAGE_MODELS` so it can never drift, and producing the rule in §4.1. Second, Ty photographed a terminal line mid-session:

```
[vite] http proxy error: /v1/videos/video_6a...
Error: socket hang up
```

That was the real cause of the "phantom 500s." Node pools TLS sockets for keep-alive; upstreams close idle connections on their own schedule; a request sent over an already-dead pooled socket fails **before any response exists**, and Vite reports that to the browser as a bare 500. It retro-explained the 1-in-5 image failures too: the first request opens a fresh socket, later requests in a burst reuse pooled ones, and whichever draws a stale socket dies. Fix: keep-alive pooling disabled across every proxy target. Client-side retries were also extended to catch *thrown* network errors, because a dropped socket rejects the fetch outright — there was never a status code to inspect, so the v2.9.5 status-only retry had **never once fired** for this bug.

> Lesson recorded at the time: Ty's habit of reading console output and asking *"does this matter?"* was worth more than several rounds of the assistant's own hypotheses.

**v2.9.7 — instrumentation, and a self-inflicted regression.** Sora calls now log under `[sora]` with the full status object per poll; the progress bar reports elapsed seconds and poll count when no percentage arrives **rather than animating a lie**. GPT tabs switched to persistent `display: none` mounts, matching what the xAI side already did — conditional rendering had been destroying in-flight Sora renders on navigation. In the same build, the persistent-mount refactor **spliced from the gpt-image block to the gpt-account block and rewrote everything between, deleting the Compare and GPT Code renders entirely.** That produced the rule in §4.8.

**v2.9.8 → v2.9.10 — the Ref→Video thumbnail root cause.** Four more attempts, then the answer. The sidebar's `VideoThumb` had captured frames correctly all along — because it captures from a video element **mounted in the DOM that has actually played**. Every page-side attempt used a *detached* element with `preload='metadata'`, waiting on `loadeddata` — an event Safari never fires for detached video. So capture sat there until a 9-second timeout and returned nothing, every single time. Fix: one shared `captureVideoFrame` built on what already worked — buffer the clip as a blob first (same-origin, cannot taint the canvas), attach the element to the document, try both a seek and a brief `play()` to force a decode, draw on timeout rather than giving up. Separately, a redo effect listed only `[injectedImageUri]` in its dependency array while redo sets the *array* and leaves the singular empty, so React never re-ran it — no error, no clue. Also found in passing: Image→Video was archiving its *source image* as card art, and Text→Video / Video Edit archived nothing at all.

> The lesson both parties named: four attempts at the wrong layer; the working implementation was fifty lines away in a different file.

**The design conversation (v2.9.10 → v3.0).** Forge chosen over A1111 and ComfyUI: A1111's development had stalled and it cannot run Flux; ComfyUI's node graph was judged too daunting for the target user. Critically, **Forge preserves A1111's `/sdapi/v1` surface**, so building against the contract rather than the project meant A1111 would work as a fallback — a decision that saved the project weeks later (§4.11). Ty pushed back on global presets, correctly, producing §4.10. Ty declined to run a probe script against his own install — *"then we're just building specifically for me and my setup"* — producing §4.2. A public website was assessed and rejected in favour of an eventual Tauri desktop app. The name was ruled to need changing; all assistant suggestions were rejected (*"those are not good name lol"*).

**v3.0 — Forge, and the deepest storage bug.** The Forge space shipped with live denoising preview, a **real** Interrupt that stops the GPU (unlike cloud cancels, which only stop the app listening while the provider bills anyway), true pixel-exact inpainting, the structured LoRA stack, per-checkpoint presets, and nothing hardcoded. The storage asymmetry in §3.3 was found in the same build — and the v2.9.10 frame-capture improvement had made the loss *visible* by populating the image tiers, so the lightbox served a still where a clip should have been. `VideoRepair` was added to the Gallery: drop `.mp4` files, matched back by id-in-filename then timestamp, every pair reviewable before a byte is written. v3.0 was then corrected **in place** at Ty's request — *"I don't want to up-version this yet, I want to get 3.0 right"* — adding architecture-aware resolution defaults after a generated dog came out with duplicated hindquarters.

**The Forge install saga — six failures.** The most expensive stretch of the project in Ty's time and credits. `webui.sh` sources `webui-macos-env.sh` (Metal flags) and *then* `webui-user.sh`, which overrides it — so a setup script writing a fresh `COMMANDLINE_ARGS=` there wiped every Mac default. `pkg_resources` was removed in setuptools 70+ and CLIP's `setup.py` imports it; pinning setuptools in the venv **failed** because pip builds in an isolated environment that fetches its own — the correct fix is `--no-build-isolation`. `--api` had to go on the command line for the same clobbering reason. A `{"detail":"Not Found"}` from `/sdapi/v1/options` was informative: FastAPI was answering, so the routes simply weren't registered. The tab still read "not connected" because the `/forge` proxy route was new and **Vite only reads its config at startup**. And `--ckpt-dir` wants the folder *containing* the files, while `--vae-dir`/`--lora-dir` **replace** the search path rather than extending it.

> Retrospective recorded at the time: *"I sent you into an install I couldn't test… The deeper mistake was sequencing — I should have had you switch A1111's API on first, confirm the whole tab works end to end, and treat Forge as an optional upgrade afterward."*

**v3.1 → v3.1.2 — the modules disaster.** A three-build cascade in which working functionality was broken **twice**. `forge_additional_modules` is a **persistent server-side setting**, not a per-request one; silently auto-attaching Flux's paths meant Forge then tried to bolt a T5 and Flux VAE onto every checkpoint including SDXL, and Ty's working models stopped working. Recovery needed a manual `curl` posting an empty array. v3.1.1 then moved modules into `override_settings` and broke everything **again** — putting that key in a generation payload, even as `[]`, makes Forge reload weights mid-request and the connection dies in under a second. v3.0 had worked precisely *because* it never sent that key on a render. v3.1.2 reverted and replaced it with `applyModulesVerified()`: POST the setting, tolerate the broken pipe, then poll the read-back to see whether the write actually landed — an insight that came from **Ty's own console screenshots** showing the broken pipe was often cosmetic.

> Ty's process feedback here is the origin of §4.7: *"you are killing me… fix it without hitting my usage limit please"*, then after the cheap fix landed, *"whatever you did there to issue the 3.1.2 fix by only using 5% usage, I need you to keep that conservative energy."*

**The Flux quantization saga.** Four wrong recommendations, then the real answer. Q4_K_S failed with `Unsupported type byte size: UInt16`. Q4_0 was recommended on the strength of **one GitHub thread** and was wrong — `quick_unpack_4bits_u` handles all 4-bit formats. Q8_0 parsed correctly and then hit `Killed: 9` — macOS OOM, with the console reading *"Current free memory is 2918.16 MB"* while loading ~23 GB of weights. **The reframing that mattered:** the traceback pointed at Forge's *own bundled* `quick_4bits_ops.py`. The 4-bit bug is Forge's, not Metal's — other tools use city96's implementation, which runs 4-bit Flux on MPS fine. So Forge on 16 GB is a dead end at both ends: broken at 4-bit, needs ~32 GB at 8-bit. **Decision: keep Forge for SDXL, add ComfyUI as a separate space for Flux**, shipping one fixed workflow JSON with prompt/steps/seed/resolution substituted in, so the user never sees a node.

### 8.2 v4.0.3 — composer and scroll restoration

**The regression being fixed (4.0.2):** `.main-content:has(.chat-main) { overflow: hidden }` plus `height:100%` / `minHeight:0` keep-alive wrappers broke the scroll chain — nothing scrolled, or the shell fought the sidebars. Chat composers used a nested double-border box that read as a cheap framed strip rather than a floating glass pill, and absolute positioning inside a broken-height parent never cast a proper elevated shadow.

**The fix** unified chat with the generate-tab language: `position: fixed` composer inset from `--sidebar-w` / `--rail-w`, a single translucent `.chat-composer-pill`, transparent textarea, keep-alive wrappers reduced to `display` toggling only, and the 4.0.2 `:has()` rules removed. Applies to xAI Chat/Code, GPT Chat/Code, Kimi Chat, Gemini Chat.

**The restore.** Separately, the v4.0.3 source tree was reconstructed from a flattened 112-file dump with dots replaced by underscores. Folder placement was **not guessed** — every module's location was resolved from the import graph. 112/112 placed, 0 unresolved imports. One file was fabricated: `public/vite.svg`, a placeholder favicon, cosmetic only. Five files are dead code (§7.1). Verified, not asserted: `npm ci --ignore-scripts` clean, `npx tsc -b` zero errors, `npx vite build` 163 modules.

### 8.3 The 4.x line

**v4.8 (16 Aug 2026)** — Three of the reports turned out to be one bug each with a much larger blast radius than they looked: an empty assistant turn broke every later turn for every speaker, not just the one that produced it; the truncated-files complaint was not a budget to raise but a shape to change; and Kimi web search was hidden by a flag that predated the registry saying otherwise. Plus autogrow finally applied everywhere as a shared hook, roundtable rename/delete, conversation export, and responses saveable to the Gallery as text.

**v4.7 (16 Aug 2026)** — The review build. An external review by Kimi found a silent data-loss bug in the prompt library — editing an older version overwrote the newest — plus twelve smaller faults, every one of which validated at line level. Alongside: the top bar regression (a broad selector outranking a component's own, and a v4.6.1 ix\ written beside the old rule instead of replacing it), attachments made visible and countable, Projects finally receiving the v4.5 tool registry, the Roundtable builder role completed with a bounded tool loop, remote MCP, and a design-sprint stance.

**v4.6.1 (16 Aug 2026)** — Fourth attempt at the honeycomb, and the first with the real cause: it had been rendering all along at roughly #f0f1f2 on #ffffff. "Does it render" and "can it be seen" are different questions, and I had been answering the wrong one for three builds. Also: Compare's rail overlay (one flag answering two questions), the composer drawer fed the wrong prompt list, autogrow on Interact composers, and the Roundtable builder role with gated file writing where every write keeps the revision it replaced.

**v4.6 (16 Aug 2026)** — The regression build, and an honest one: two of the five reported bugs were mine from v4.5. Replacing a CSS shorthand discarded the cursor-pool layer along with it; a topbar mask chain was valid and never painted. The third — attachments vanishing whenever a hosted tool was on — had been silently dropping images since the Responses path was written, behind a comment that was true when web search was the only tool and quietly false ever since. Plus transcript modes on Chat/Code, finally, having been described in two prior plans and built in neither.

**v4.5 (16 Aug 2026)** — The registry build. Four separate answers to "what can this provider do" became one, and the drift between them turned out to be visible in the product: a whole tools panel hidden from Kimi, two tools missing from Gemini. Structured outputs arrived with a builder that cannot emit a rejected schema, which mattered more than the feature — the rules are all documented 400s and all invisible until you hit one. Plus the Welcome legibility regression from v4.4, whose root cause was a mask concentrating the honeycomb exactly where the headline sits.

**v4.4 (15 Aug 2026)** — The Welcome build. Ty's brief was "make that chrome POP", and the honest reading of three failed passes was that nobody had asked *why* it kept coming out wrong. Four mechanisms, none of them taste: an ancestor's `overflow` clipping a blurred child, a text clip box that excludes descenders, 1px hairlines that cannot land on integer pixels at 30°, and an exit handler that cleared a flag without setting a page. The screen itself is an aurora well over a honeycomb that reveals in a pool of light around the cursor, retinting to whichever provider — or whichever *generation* — you point at. Interactive mockup kept in `docs/` so the next pass argues with a browser rather than with a component.

**v4.3.9 (15 Aug 2026)** — The layout-truth build. Two independent flags describing one geometry (`.pinned` and `data-rail`) turned the shell into a four-child two-column grid; a "whole archive" strip that was actually reading a 50-entry working set; and a metadata explode that three passes had tried to free from a clipping ancestor with insets instead of a portal. Plus the two diagnostics warnings that could previously only be reported at you — eviction protection and unreachable media — became things you can act on, under a safety contract that makes deletion previewed, two-step and re-verified. Sandboxed live preview landed in chat, which needs no provider support at all: the code interpreter is a Python sandbox and rendering a page was always a client job.

**v4.3.8 (15 Aug 2026)** — The build that went looking for root causes under three v4.3.7 "fixes" that had not taken. Roundtable's viewport arithmetic replaced with flex-fit; `MaskCanvas` re-composited on alpha rather than luminance; the size overlay finally reads the `{w,h}` it had been handed since v4.3.1. Separately, `utils/chatWire.ts` gave Chat and Code the windowing Projects and Roundtable already had (24 messages, tool chrome stripped from assistant text, images replayed for the last 5 attachments — Ty's number), and hosted-tool output moved off `content` onto `ChatMessage.toolEvents`, which made the expandable disclosure UI **cheaper** than the markdown dump it replaced. Chat and Code adopted the Roundtable's message treatment, reading `SPEAKER_META` so the tints cannot drift from the Compare chip.

> Lesson recorded: the v4.3.7 entries were not wrong about what they changed — they were wrong about what was causing the symptom. Each one improved a component adjacent to the fault. When a fix does not take, the thing to re-read is the *mechanism*, not the component (§4.4).

**v4.3.7 (14 Aug 2026)** — Selective files; RT transcript modes + per-speaker tools + glass composer; smoke checks.

**v4.3.5 (14 Aug 2026)** — Projects context cost. File index after first full inject; history window 24; strip tool markup on wire; expandable tool details in UI; Answering… indicator; token estimate + spend metering. Earmark remains: auto-summarize beyond the window. Files API is not a LocAI Server.

**v4.3.4.2** — Delete chat; Settings portal into app rail; glass pill composer.

**v4.3.4.1** — Project `onImage` / `generatedImages` (no multi-MB data URIs in transcript).


**v4.1.0 — the Studio chrome.** Registry-driven sidebar (`nav.ts`, verified to carry all 39 routes from 4.0.3 with zero lost), `promptScope.ts` replacing a 12-branch ternary duplicated twice, `StudioTopBar`, `StudioSidebar`, `SettingsRail`/`RailHost`, `WelcomeLauncher`. Introduced `uiMode: 'studio' | 'ty'` — the original 4.0.3 chrome preserved as *the same JSX* wrapped in a conditional, so rollback was a click rather than a git revert.

**v4.1.1 — what 4.1.0 got wrong.** It shipped the chrome and none of the pages, and broke two things doing it. The version stamp and wordmark vanished in Studio because they live *inside* the same container as the space tabs, which the Studio branch replaced wholesale. And there was **no right rail at all** on generation pages: `RailHost` wrapped the *existing* conditional chain, which on a generate page terminated in `HistoryPanel` — and `HistoryPanel` was nulled in Studio, so the chain resolved to null and the rail returned nothing. Chat pages would have lost `ChatConfigPanel` the same way.

> **Lesson: wrapping an existing conditional chain is not the same as owning the surface.** `StudioRailHost` now shares one chain between chromes and renders its own content beneath it, so it can never be empty.

**v4.2 — dual controls, and Ty Mode removed.** `FloatingCommandBar` gained the portal-based dual-control mechanism (§3.7). The v4.2.0 build shipped a bug where every mounted page portalled its composer into the rail at once, producing seven stacked CONTROLS blocks — the origin of §3.5. Ty Mode was retired; the v4.0.3 chrome now ships as a complete, buildable tree at `reference-v4.0.3/` with its own README, isolated by `tsconfig` `include: ["src"]` so it does not build, lint or ship. Nothing imports it.

**v4.2.1 — the archive-thumbnail repeat.** Rendering `entry.thumbnailUrl` directly produced a grid of blank cards for everything outside the current session. Second occurrence of the "the working implementation is fifty lines away" pattern. Fixed by extracting `useArchiveThumb()` (§3.3).

**v4.3 → v4.3.2 — notes, gallery, capability registries.** One notes store keyed by scope (§3.9) after v4.3.0 conflated presence with content. Gallery scroll rebuilt as a flex stack (§3.11). `imageCapabilities.ts` joined `videoCapabilities.ts`.

**v4.3.3.4 — tool capability per model.** `utils/appTools.ts` allow/block lists (§3.8). Caught before shipping: history entries are not tab-keyed (§3.3), which would have made prompt-scope filtering return nothing on every prefixed page. Reissued under the same version number with the Gallery scroll change included — **noted here because same-number reissues are otherwise exactly the kind of thing §9 exists to catch.**

**v4.3.3.5 — the Imagine 2.0 probe.** Rather than guess again at why 2.0 hung, this build added `Account → Diagnostics → "Probe Imagine 2.0"`: runs minimal then full through `/v1/images/generations`, each row showing ok/hang-up, status, ms, and expandable payload plus body snippet. Explicitly labelled as costing one or two generations; does not auto-run. What the session had already proved: Quality and Speed succeed through the identical proxy, key and session, and raw `curl` with the exact minimal body succeeds — therefore the hang-up was proxy-path-only and model-specific. Also: `grok-4.6` added to `XAI_PROJECT_MODEL_IDS`, which had been a hard-coded whitelist silently hiding it (§4.1).

**v4.3.3.6 — minimal-only 2.0, and shared rich text.** Probe results drove the change: minimal succeeded in ~51 s, full hung, and a minimal retry immediately after a hung full **also** hung. So `generateTextToImage` sent only `{ model, prompt }` for 2.0 with no full-body attempt and therefore no poisoned retry, logging the intentional omission so a future session wouldn't re-add controls without re-running isolation. Separately, `MessageContent` was extracted from Chat into a shared component so ProjectWorkspace stopped printing raw `pre-wrap` strings.

**v4.3.4 — current.** See §2.

---

## 9 · Contradictions and doc-vs-reality warnings

Read this before trusting any older document, the in-app Releases page, or a confident-sounding note.

### 9.1 Where the in-app release notes are wrong

- **v2.9.5 on the "500 errors."** The notes describe an OpenAI server-side failure and an added retry. The real cause was Node's TLS socket pooling in the Vite proxy producing `socket hang up`, which Vite surfaced as a bare 500. v2.9.6's notes correct it; **the v2.9.5 entry was never amended.**
- **v3.1.1's module entry is superseded and misleading.** It presents `override_settings` module delivery as the fix. v3.1.2 reverts it entirely — that approach broke generation for every checkpoint. Read the two entries together or the 3.1.1 text will mislead.
- **Six release notes claim the Ref→Video thumbnail is fixed** (v2.4, v2.7, v2.9.6, v2.9.8, v2.9.9, v2.9.10). Only v2.9.10 actually resolved it. Each earlier entry describes a genuine improvement to a component that wasn't the cause.
- **v3.0's notes present the Forge integration as complete.** It is complete *for SDXL*. Flux has never generated successfully on this hardware through any version. The notes don't claim otherwise, but their tone implies a working Flux path that does not exist.
- **v3.1's "auto-attach" and the v3.1 hotfix describe opposite behaviour** because the hotfix landed under the same version number. Auto-attach was added and then removed within v3.1.
- **`dev:local` appears in v3.1's notes as a working feature.** It had never successfully run on Ty's machine, and its piped-stdio spawn was the suspected cause of the orphaned-process `BrokenPipeError` failures that consumed much of the v3.1.x debugging.
- **v4.3.3.4 was reissued under the same version number** with the Gallery scroll change included. If an earlier v4.3.3.4 zip exists anywhere, the later one supersedes it.

### 9.1b v4.3.7's release notes, corrected

Added per §0.5 — the originals stand, uncorrected, in `Releases.tsx`.

| v4.3.7 claimed | Reality |
|:--|:--|
| "Roundtable: page id is compare-projects — CSS overflow lock now matches so the composer cannot scroll away" | The selector fix was correct and is retained, but it was not the cause and the added `overflow: hidden` made the symptom **worse**. Real cause was the workspace's viewport arithmetic (§2) |
| "MaskCanvas rewritten: paint + brush ring work again" | The brush ring and hit target were fixed. **Paint was still invisible** — the preview composited `source-in` against an opaque destination |
| "Tool busy labels name the real tool … no more always-Searching-the-web" | The labels are correct *once a tool is named*. The request opened with an unnamed `onSearching(true)` and a globe fallthrough, so a code run still read as a web search |
| "size overlay on inpaint surface" | Present, but it ignored the `{w,h}` payload and flashed the full canvas — it was a confirmation, never a preview |

**The pattern is not carelessness; it is fixing the component nearest the symptom.** Three separate entries, three adjacent components, one unexamined mechanism each.

### 9.2 Where the source documents contradict each other

| Claim | Source | Reality |
|:--|:--|:--|
| "Ty Mode is live; `uiMode: 'studio' \| 'ty'` is the most important architectural fact" | `PROJECT_INSTRUCTIONS_v4_1.md` §2 | **Removed in v4.2.** `uiMode` survives only as a const `'studio'`. The 4.0.3 chrome lives at `reference-v4.0.3/`, isolated and unimported. The instructions file is stale on its own headline fact |
| "Current version: 4.1.0" | `PROJECT_INSTRUCTIONS_v4_1.md` §1 | Current is **4.3.4** |
| "The app already requests `b64_json`, which sidesteps temporary URLs — **keep it that way**" | `RESEARCH_providers_2026-08-12.md` §Imagine 2.0 | **Actively harmful on 2.0.** `b64_json` severs the socket. The app now inlines URL bytes via the `/imgen` proxy instead. This one is phrased as an instruction, so a cold session would follow it straight into the bug |
| "Minimal body only; do not send quality or resolution on 2.0" | `Project_handoff_v4.3.3.6.txt` | **Superseded by v4.3.4.** Controls are back on the wire after full-body + short-prompt both returned 200. The residual failures are long/moderated prompts |
| Four spaces: xAI, GPT, Compare, Forge | `LocAI_Project_Handoff.txt` §2.2 | **Seven spaces** as of 4.x: + Gemini, Kimi, UnComfy |
| xAI accent is near-black `#0a0a0a` | `LocAI_Project_Handoff.txt` §2.2 | **`#5E6AD2`** as of the 4.x design language |
| App is "Grok Studio"; packages named `grok-studio_vX.Y.zip` | `LocAI_Project_Handoff.txt` throughout | Renamed to **LocAI Studio**; packages are `LocAI-studio_vX.Y.Z.zip`. Ty owned the rename and made it |
| React 19 | `LocAI_Project_Handoff.txt` §2.1 | `PROJECT_INSTRUCTIONS_v4_1.md` says **React 18**. Unresolved — check `package.json` before relying on any version-gated API |

### 9.3 Stale identifiers to verify before use

The legacy handoff's quick-reference lists `localStorage` keys prefixed **`grok-studio-`** (openai-key, xai-spend, gpt-spend, forge-presets, forge-root, gptcode-starters-v1) and an IndexedDB database named **`grok-studio`**. The 4.x docs show `locai-`-prefixed keys (`locai-ui-mode`, `locai-rail-pinned`). **It is not recorded whether the older keys were migrated, renamed, or left alone** — and renaming a persisted key silently orphans a user's data. Verify against the code before touching any of them, and treat any migration as its own build (§4.5).

### 9.4 The documentation gap

**Nothing in these sources covers v3.2 → v4.0.2 in narrative detail.** The legacy handoff ends at v3.1.2; the 4.x handoffs begin at v4.0.3. Everything in between is known only from passing references:

- SeedLab (X/Y parameter sweeps, sequential execution, per-cell failure tolerance)
- SandboxTutorial (the "Bullshit Sandbox" — 3-tier gamified drag-and-drop pipeline trainer)
- ReferencePicker, CollectionPicker, starring, collections auto-filing
- The Gemini, Kimi and UnComfy spaces arriving
- Roundtable, stance presets, the jury verdict contract
- The v3.8 Kimi silent-fallback bug (referenced as the origin of §4.3, details unrecorded)
- The v3.9.6.4 fix — image base64 replayed as tokens every turn, burning credits
- `offloadEntry`'s meta whitelist silently eating fields three times

If a future session needs any of that history, it must come from the in-app Releases page or the architecture doc, not from here. **Recorded as a gap rather than papered over.**

### 9.5 Date note

Builds v4.3.3.5, v4.3.3.6 and v4.3.4 are all stamped **14 Aug 2026** in their handoffs, while this compilation is dated 13 Aug 2026. The most likely explanation is a JST/UTC offset rather than an error, but it is recorded here so nobody later reads it as a fabricated timestamp.

---

## 10 · Working with Ty

> This section is written to be pasted directly into the Project's Custom Instructions field.

### 10.1 Who he is

TyBoor is a product manager by profession — and it shows in the best way. He reports **reproducible symptoms, not proposed solutions**. He runs control tests unprompted (when a Kool-Aid Man prompt was moderated, he re-ran it with the trademark stripped to isolate whether the trigger was IP or content — and disproved the assistant's theory). He notices stray console lines and asks *"does this matter?"* — which twice broke open bugs that had been misdiagnosed for multiple builds. **Treat his observations as high-quality evidence.**

He is not a developer and doesn't claim to be. He needs plain-language walkthroughs of anything involving Terminal, filesystems or model formats — but **never talk down**; he learns fast and reasons well about architecture.

### 10.2 Communication

- **Lead with the answer, then the mechanism.** What broke and why, in that order, in prose.
- **Own mistakes immediately and specifically.** *"That's my bug, and here's the mechanism"* lands well. Vague hedging does not.
- **Do not spiral.** He has corrected this twice: *"Don't beat yourself up, we've still got work to do"* and *"No more defeatist mentality, please."* Own it in one or two sentences, then move to the fix.
- **Never suggest giving up on a hard problem.** When abandoning Flux was proposed he pushed back: *"SDXL is ancient, Flux is even approaching 3 years old; if the internet can figure this out, we can too."* Offer the honest constraint **and a path**, not resignation.
- Technical depth is welcome — tracebacks, dtype issues, API contracts — but **always translate to consequence**.
- **Explain the "why" behind design choices.** He engages with rationale and improves on it (the ±5 LoRA range correction, the per-checkpoint preset scepticism, the "don't build only for me" catch).
- **Prose for reasoning; tables and lists for reference data.** Not bullet-spam.
- He enjoys personality and dry humour once work is landing. He does not enjoy it in place of substance while something is broken.
- **Flag confidence honestly.** Unverified estimates get labelled as such.

### 10.3 Shorthand

| Term | Meaning |
|:--|:--|
| *"If all this seems feasible, without breaking the UI, build vX"* | The launch phrase: assess, then build the whole list, then package |
| *"Not building yet"* / *"conservative mode"* | Discuss only. Do not write code. **Respect this literally** |
| B1, B2… / F1, F2… | His numbering — Bugs and Features. Answer in the same numbering |
| *"Ear mark that"* | Add to the next build's scope; don't build now |
| *"Root cause"* | He means it |
| *"Spaces"* | The top-level provider areas |
| *"The spine"* | The provider-neutral archive |
| Tab / page / mode | Sidebar nav item, route, and generation type respectively |

### 10.4 Recurring corrections — and what he actually wanted

1. **"That's still not fixed"** (Ref→Video thumbnails, six times). He wanted **root-cause analysis, not another layer of healing**. Each symptom fix brought him back. When a fix doesn't take, go read the code that already works instead of writing a third variant.
2. **"Then we're just building specifically for me and my setup."** He wanted **configurability, not hardcoding**. Every model list, folder and path comes from the backend or from remembered user input. The app never probes the disk. **Arguably his single most important standing rule.**
3. **"You keep talking about 3.1 but we haven't shipped 3.0 yet."** **Version discipline.** Milestones are earned, not borrowed.
4. **"Why not have these new tabs in the sidebar for design consistency?"** **Architectural consistency over local convenience.** If every other space navigates via the sidebar, a new one does too.
5. **"Please add the version suffix to the .zip files"** — then later, **"rename the nested folder too."** Artifacts must be **self-identifying**. Both filename and folder.
6. **"You broke the page and charged me money for it."** He wanted **acknowledgment plus an immediate recovery path**: name the mechanism, give a one-command unbreak, *then* fix the code. Not apology first.
7. **"Fix it without hitting my usage limit, please"** / **"I need you to keep that conservative energy."** He is credit-conscious and tracks it actively. Batch edits, don't re-read files unnecessarily, one large well-anchored edit script over five small ones.
8. **"Those are not good name lol"** (on naming suggestions). Some decisions are his. **Offer once, don't push.**

### 10.5 How much to push back

**Push back substantively when you disagree** — he values it and acts on it. Examples that improved the product: rejecting a website in favour of a desktop app; counter-proposing "Unload models" instead of "Kill Process" (a browser can't kill a process); insisting presets be per-checkpoint. He has never objected to being disagreed with. **He has objected to being told something is impossible.**

**Execute without debate when:** he's given a clear numbered list, he's stated a preference twice, or he's explicitly in "not building yet" mode.

### 10.6 Assistant blind spots he has had to compensate for

- **Stating inferences with more confidence than the evidence supports.** The Q4_0 recommendation came from one GitHub thread and was wrong. The `grok-imagine-image-speed` model ID was invented from memory. Flag confidence honestly, and verify before recommending anything expensive in time, bandwidth or credits.
- **Fixing symptoms while pattern-matching instead of reading.** Six r2v attempts. Read the working implementation first.
- **Breaking working things while fixing broken things.** The modules cascade broke every checkpoint twice. Anything on a shared code path or a persistent server-side setting needs an explicit blast-radius check.
- **Destructive edits destroying unrelated code.** Index-range splicing deleted two whole page renders. Anchor tightly; never span unread regions.
- **Sending him into multi-gigabyte installs that couldn't be tested.** Sequence work so the known-good path is proven first and the upgrade is optional.

### 10.7 Priorities, in observed order

1. **Root causes over workarounds** — will reject a patch three times to get one
2. **Honesty over polish** — prefers *"this is an unverified estimate"* to a confident wrong number; asked for the deprecation notice to stay visible
3. **Local-first and private** — the non-negotiable product principle
4. **Layman accessibility** — tips, starter prompts, plain-language guidance so a non-technical user isn't lost
5. **Design consistency across spaces**
6. **Credit efficiency**
7. **Feature breadth** — last, and he'll defer it happily to fix a bug

### 10.8 Deliverables per build

- Version suffix on both the `.zip` **and** the nested folder
- This master handoff, bumped per §0
- The architecture doc updated with the version number and enough detail for a cold instance to resume
- Gate and save work as you go — long builds have hit usage limits mid-flight

---

## 11 · Quick reference

### 11.1 Storage keys

```
out:<id>  ·  prev:<id>  ·  prev-in:<id>:<i>  ·  thumb:<id>
meta:<id> ·  in:<id>[:<i>]  ·  emb:<id>  ·  coll:
```

### 11.2 localStorage keys

`locai-ui-mode` (UI chrome, now vestigial) · `locai-rail-pinned` · plus provider keys and spend ledgers — **prefix unverified, see §9.3.**

### 11.3 Page keys

```
xAI      text-to-image · image-to-image · multi-image-edit · text-to-video ·
         image-to-video · video-edit · reference-to-video · capture-extend ·
         chat · code · projects · gallery · files · account · releases
GPT      gpt-home · gpt-chat · gpt-code · gpt-image · gpt-edit · gpt-video · gpt-account
Gemini   gemini-* (incl. gemini-video)
Kimi     kimi-chat, …
Compare  compare (modes: t2i · i2i · chat, driven from the sidebar) + Roundtable
Forge    forge-txt2img · forge-img2img · forge-inpaint · forge-backend
UnComfy  comfy-txt2img · comfy-img2img · comfy-inpaint · …
```

`nav.ts` is authoritative. This list is a reading aid, not a source.

### 11.4 Forge / A1111 API facts learned the hard way

- `--api` must be passed **on the command line** on macOS; `webui-user.sh` gets clobbered by `webui-macos-env.sh`
- `--vae-dir` / `--lora-dir` **replace** the search path; they do not extend it
- `--ckpt-dir` wants the folder **containing** the model files, not its parent
- `forge_additional_modules` is a **persistent server-side setting** taking absolute paths; it must **never** be sent inside a generation's `override_settings`
- `POST /sdapi/v1/options` frequently answers `BrokenPipeError` while reloading weights — **the write usually lands anyway; verify by reading back**
- `/sdapi/v1/sd-vae` does not exist on all builds (a 404 is not an error; the module dropdown reading "none found" is expected)
- Useful endpoints: `/sdapi/v1/{txt2img,img2img,progress,interrupt,sd-models,loras,embeddings,samplers,schedulers,upscalers,options,refresh-checkpoints,unload-checkpoint,reload-checkpoint}`

### 11.5 Apple Silicon model-format constraints

| Format | Works on MPS? |
|:--|:--|
| fp16 `.safetensors` | ✅ |
| fp8 (Float8_e4m3fn) | ❌ no MPS dtype |
| NF4 (bitsandbytes) | ❌ CUDA-only |
| GGUF 4-bit **in Forge** | ❌ Forge's `quick_4bits_ops.py` uses uint16 |
| GGUF 4-bit **in ComfyUI-GGUF** | ✅ city96's implementation |
| GGUF Q8_0 in Forge | ✅ format-wise, but needs ~32 GB for Flux |

RAM guidance, consistent across sources: 8 GB → SD 1.5 · 16 GB → SDXL and quantized FLUX · 32 GB → FLUX.1 Q8 · 64 GB → full-precision FLUX.1 and 20B-class.

### 11.6 Flux file requirements (four pieces, all mandatory)

```
transformer    flux1-*.gguf / .safetensors
text encoder   clip_l.safetensors        (~250 MB)
text encoder   t5xxl_fp16.safetensors    (~9.8 GB — fp8 fails on MPS)
VAE            ae.safetensors            (~320 MB, Flux 1 — NOT flux2-vae)
```

Black Forest Labs repos are licence-gated (bare `curl` → 401). Ungated mirrors: `ffxvs/vae-flux`, `camenduru/FLUX.1-dev-ungated`. Text encoders: `comfyanonymous/flux_text_encoders`. GGUF models: `city96/FLUX.1-{dev,schnell}-gguf`. Smaller T5: `city96/t5-v1_1-xxl-encoder-gguf`.

### 11.7 Alternative Apple Silicon engines (researched, not adopted)

**MFLUX** — line-by-line MLX port of Flux with 4/8-bit quantization and `--low-ram`; FLUX.1 schnell at 1024×1024 in under 15 s on an M2 Ultra, ~30 s on an M3 Pro at 4-bit. Tracks FLUX.2 klein, Z-Image, Qwen-Image. **Draw Things** — custom native Metal engine, one-click downloads, SD 1.5 through FLUX.2 and Qwen-Image, on-device LoRA training. **ComfyUI Desktop** — native Apple Silicon app, runs GGUF-quantized FLUX via ComfyUI-GGUF, benchmarked ~20% slower than Draw Things on an M4 Pro Mac mini. **DiffusionKit** (Argmax) — Swift/MLX with `low_memory_mode`.

Model landscape: FLUX.2 klein 4B (Jan 2026, Apache 2.0, ~13 GB) and Z-Image Turbo (6B, Nov 2025) are the low-VRAM speed picks; SANA runs natively on Apple Silicon; a ternary-weight MLX build compresses FLUX.2 Klein's transformer from 7.75 GB to 1.21 GB with a 3.88 GB total payload.

---

## 12 · External reviews

Four models reviewed the codebase (Kimi K3, ChatGPT Codex 5.3, Grok, Gemini 3 Pro). Actionable items are consolidated in §7.4; this is the substance.

### 12.1 What they independently praised

- **Honesty as an engineering practice.** *"Recorded as $0 rather than a guess"*, `HYPOTHESIS NOT DIAGNOSIS`, unverified Veo field names flagged in the code itself. Kimi's note: almost no projects do this, and it's why the PM instincts and the codebase agree with each other.
- **Failure-driven architecture.** `spaces.ts` throwing instead of silently falling back; the capability registry scoped as a trial; smoke tests aimed at the exact class of bug that "looks fine." *"You keep converting scars into structure."*
- **SeedLab.** Rated by two reviewers as the hallmark feature — the one thing no cloud provider can structurally offer (stable seeds), built as an orchestration layer over working primitives rather than new plumbing, with axes derived from the resolved graph instead of hardcoded. Executes **strictly sequentially** to avoid VRAM thrashing, and a single failed cell doesn't ruin a multi-minute sweep.
- **The UnComfy abstraction + Sandbox tutorial.** Gemini's pick for the hallmark: `ComfySettings` converts node-graph wiring into intuitive control groups and infers architecture automatically (FLUX.1 vs FLUX.2 vs SDXL, adjusting steps, CFG and compatible text encoders), while the Sandbox teaches *why* the pipeline is ordered Model → CLIP → VAE → Latent → Sampler → Decode. It bridges the ease-of-use vs modular-control tradeoff better than most UIs on the market.
- **Portal hygiene and layout primitives.** `ReferencePicker` portals to `document.body` with manual bounds-clamping rather than clipping inside `overflow: hidden`; `GenerationShell` unifies the canvas across modes while managing sticky command bars via `--sidebar-w` / `--rail-w`.
- **"Expert controls without abandoning learning UX."** Codex's pick: rich generation control + in-context tips + a sandboxed trainer + robust source/reference/result orchestration. *"Most tools choose either 'simple and shallow' or 'powerful and hostile.' You're aiming for the middle: powerful but coached."*
- The **v3.9.6.4 catch** (image base64 replayed as tokens every turn, burning credits) was called a legitimately excellent find — a subtle, expensive failure mode most apps never notice.

### 12.2 The consistent criticism

Every reviewer landed on the same thing in different words: **velocity has outrun structure, and the failure mode is divergence.**

- **`App.tsx` is ~2,600 lines with 45+ routes**, and `Page` / `PANEL_TITLES` / `PAGE_MODE` are hand-synced. The project's own "derive counts from one list" lesson, applied to routing, would kill this.
- **Logic exists in multiple copies.** Sora's create-and-poll is inlined in `App.tsx` *and* `GptVideo`; video frame capture exists in at least three places; `fetchWithRetry` is duplicated. The handoffs already admit fixes don't propagate — the MP4-as-thumbnail bug sat fifty lines from the correct implementation for four versions.
- **The `offloadEntry` meta whitelist has silently eaten fields three times.** Documented, with a runtime check added — but the structural fix (a mapped type making it a *compile* error) still isn't in. Runtime smoke tests catch it after the fact; a type would prevent it.
- **Inline styles and prop-drilled injection refs.** `injectedPrompt`/`consumedRef` repeated ~10 times with subtle variations. It works; it won't scale. Theming, responsive behaviour, visual consistency and a11y states all get harder.
- **Component bloat.** `PromptLibrary`, `ComfySettings`, `SandboxTutorial`, `SeedLab` and likely `HistoryPanel` exceed a healthy complexity budget.
- **IndexedDB scale and Base64 in state** — see §7.4 items 6 and 7.
- **Cognitive load is the top product risk.** Collections, starred references, prompt versions, grids, face models, multiple backends with different settings, inpainting masks, reference-to-video. Expert users benefit; newcomers may freeze. *"The UI is very 'tall' — lots of specialized panels and modes rather than a smaller set of powerful, composable primitives."*
- Accessibility is likely under-leveraged: many custom clickable icons need stronger keyboard semantics, focus handling, ARIA labels and consistent hit targets.

### 12.3 The bottom line they converged on

> *"The ideas are ahead of the plumbing. Spend one build purely on the App.tsx decomposition, the typed archive serializer, and the single generation adapter before adding any surface area — everything on your 4.x list gets cheaper and safer after that."*

Worth weighing against Ty's own priority order (§10.7), where feature breadth already sits last. The reviewers are arguing for a **consolidation build**, and the project's own history — six r2v attempts, two archive-thumbnail repeats, three whitelist losses — is the evidence for it.

---

## 13 · Build, package, recovery

### 13.1 Version gate

Empty output means clean:

```bash
npm run build 2>&1 | grep "error TS" \
  | grep -vE "TS2875|TS7026|TS2307|TS7006|TS2882|TS7053|TS2322|TS6133|TS7031"
```

Those codes are pre-existing/benign noise in this project. **Gate packaging on a count of zero.**

### 13.2 Packaging

`rsync` is unavailable in the container; use a tar-copy:

```bash
cd /home/claude && rm -rf LocAI-studio_vX.Y.Z LocAI-studio_vX.Y.Z.zip \
  && mkdir LocAI-studio_vX.Y.Z && cd grok-frontend \
  && tar cf - --exclude=node_modules --exclude=dist --exclude=.git --exclude=server.mjs . \
     | (cd ../LocAI-studio_vX.Y.Z && tar xf -) \
  && cd /home/claude && zip -rq LocAI-studio_vX.Y.Z.zip LocAI-studio_vX.Y.Z \
  && cp LocAI-studio_vX.Y.Z.zip /mnt/user-data/outputs/
```

**Both the zip filename and the nested folder carry the version.** Non-negotiable.

### 13.3 Dependencies

Effectively frozen. `gpt-tokenizer` was the only addition and only after npm verification. ESLint was deliberately removed in v2.6. Prefer Node built-ins — `dev-local.mjs` uses only `child_process`, `fs`, `http`. Adding Tailwind would conflict with this and needs an explicit decision from Ty (§3.1).

### 13.4 Container reset recovery

```bash
cd /home/claude
[ -d grok-frontend ] || (unzip -q /mnt/user-data/outputs/LocAI-studio_v4.3.4.zip \
  && mv LocAI-studio_v4.3.4 grok-frontend)
```

### 13.5 Every build ships

1. The versioned `.zip` with a matching nested folder name
2. This master handoff, bumped per §0
3. `LocAI_ARCHITECTURE.md` updated with the version number and resumable detail
4. A `Releases.tsx` entry — note the `type` field is a **closed union of six glyphs**; invented ones are rejected by `tsc`. Reuse existing glyphs.

---

*End of master handoff. Next bump: rewrite §2, prepend to §8.3, reconcile §7, extend §9 as needed, update the header.*
