# LocAI Studio — Design Consistency Audit (v4.8.2)

**Compiled:** 17 Aug 2026  
**Against:** `LocAI-studio_v4.8.2`  
**Scope:** Composers, settings/rails, tools/MCP, message treatment, layout math, and provider-specific differences. Report only — no code changes.

**How to read this**  
Each item states the **inconsistency**, **where the docs already speak to it** (if at all), **recommendation (keep / change)**, and **architectural efficiency** if a change would consolidate code paths.

Provider differences that are *capability-driven* (e.g. Kimi has no image endpoint, GPT rejects custom temperature on some models) are called out as **legitimate**, not bugs.

---

## 0 · Landscape map (what “consistent” means here)

| Surface type | Canonical pattern (as of 4.8.2) | Who follows it |
|:--|:--|:--|
| **Single-provider chat / code** | Glass pill composer (`chat-composer-shell` + `chat-composer-pill` + `useAutoGrow`); **config in StudioRail** via `ChatConfigPanel` / `GeminiChatConfigPanel` (model, temp, tools, MCP, system prompts) | xAI Chat/Code, GPT Chat/Code, Kimi Chat, Gemini Chat, Projects (via portal) |
| **Cloud generate (image/video)** | `CloudStudio` → `GenerationShell` + `FloatingCommandBar`; option chips in bar; loading on result pane | xAI generate tabs, GPT Image/Video, Gemini Image/Video |
| **Local generate** | Denser machine UI (`ForgeSettings` / `ComfySettings` in rail); own page chrome | Forge, unComfy |
| **Roundtable** | Glass pill + measured `composerH`; **in-page right pane** (participants / files / notes); tools on speaker chips from registry | Compare → Roundtable only |
| **Compare side-by-side** | Glass pill + justified per-provider settings on the pill; chat adds **in-page** settings column (temp / tools / MCP); generate (t2i/i2i) results above pill | Compare Chat, T→I, I→I |
| **Compare video** | Own layout; still carries `calc(100vh - 52px - 56px)` | Compare T→V / I→V |

The product thesis still holds: *tabs are replaceable; the spine is not.* Consistency targets interaction chrome (composer, rail, tools), not identical capability sets.

---

## 1 · Composer shell family

### 1.1 Three implementations of “floating glass prompt”

| Implementation | Used by |
|:--|:--|
| `FloatingCommandBar` | xAI/GPT/Gemini generate via CloudStudio; several xAI video tabs |
| Inline `chat-composer-shell` + `chat-composer-pill` + `useAutoGrow` | Chat, Code, Gemini Chat, Projects, Roundtable, **Compare chat + t2i/i2i** |
| CompareVideo absolute bottom bar | Compare video only (partial glass language, different structure) |

**Docs:** Architecture and release notes repeatedly say Chat / FloatingCommandBar / Projects should share one language. CloudStudio was rewritten (v3.9.2) specifically so cloud generate would not maintain a second layout.

**Inconsistency**  
Generate cloud tabs use `FloatingCommandBar` (shared component). Conversation surfaces and Compare re-implement the same CSS classes inline. Behaviour is close (auto-grow, fixed inset from sidebar/rail) but props, chip rows, and attachment UX differ by copy-paste.

**Recommendation: Change (incremental)**  
- Short term: **Keep** both shells; they already share CSS classes and look aligned.  
- Medium term: extract a thin `GlassComposer` wrapper (shell + pill + autoGrow + optional chip row + primary action slot) so Compare and Chat stop diverging when one gets a fix the other misses.  
- CompareVideo should move onto that shell when its viewport math is fixed (see §4.1).

**Efficiency**  
One growth/reset bug (`height: auto` before `scrollHeight`) was fixed four times historically. A single hook is already shared (`useAutoGrow`); a single shell component would stop the next CSS tweak from landing on only half the surfaces.

---

### 1.2 Compare generate vs provider generate

**Inconsistency**  
Provider generate (e.g. xAI Text→Image, GPT Image) uses `CloudStudio` + `FloatingCommandBar` with option chips *inside* the bar and a canvas-first result layout.  
Compare t2i/i2i now uses the chat-style glass pill with **justified tinted selects** (xAI left / GPT center / Gemini right) and multi-colour run button.

Visually both are “glass + bottom composer,” but control density and chip language differ (`cloudPill` vs Compare’s `selectStyle` with per-tint borders).

**Docs:** v4.8.2 handoff explicitly required justified settings on the pill and sacred multi-colour buttons for Compare. CloudStudio docs say *“the differences between spaces are carried by accent… not by moving the prompt box.”*

**Recommendation: Keep (with a small align)**  
Compare’s multi-engine layout *needs* per-provider control groups; CloudStudio’s single-engine chip row would not scale to three engines without becoming the same justified row.  
**Keep** the justified pattern on Compare.  
**Change (cosmetic):** adopt `cloudPill`-equivalent metrics (font-size, padding, radius) for Compare selects so the controls feel like the same family even when layout differs.

**Efficiency**  
Export a shared `optionPill(tint?)` style from one module (CloudStudio already exports `cloudPill`). Compare’s local `selectStyle` becomes a one-liner tint wrapper.

---

## 2 · Settings / rail architecture

### 2.1 Where configuration lives (the big divergence)

| Surface | Config home |
|:--|:--|
| xAI / GPT / Kimi / Gemini Chat & Code | **StudioRail** → `ChatConfigPanel` (or Gemini equivalent) |
| Projects | **StudioRail** host node; ProjectWorkspace portals tools into it |
| Roundtable | **In-page** right pane (participants, builder, files, notes) — tools only as speaker chips |
| Compare **chat** | **In-page** right column (~280px) inside `Compare.tsx` — temp, tools, MCP |
| Compare **generate** | Controls **on the pill only**; StudioRail still shows generic history/empty for compare space when rail is shown |
| Compare **chat** + Roundtable | `showRail` is **false** in App — StudioRail column collapsed |

**Docs (v4.8.2):**  
> “Compare chat treats the in-page settings panel as the config editor and the pill as prompt + act. Provider Interact tabs still keep more controls near the composer. Intentional for 4.8.2 — do not normalise away in a drive-by audit.”

App still has:

```ts
const showRail = ... && page !== 'compare-projects'
  && !(page === 'compare' && compareMode === 'chat');
```

So Compare chat intentionally **does not** use StudioRail; it builds a parallel panel.

**Recommendation: Keep for now; plan convergence**  
- **Keep** in-page panel for Compare chat in 4.8.x — multi-provider tools do not fit a single-provider `ChatConfigPanel` without a redesign.  
- **Change (later):** either  
  - (A) Teach StudioRail to host a `CompareChatConfig` when `page==='compare' && mode==='chat'` and set `showRail` true, **or**  
  - (B) Document the in-page panel as the Compare-space rail equivalent and stop calling the StudioRail exclusion a temporary hack.  
- Roundtable should stay in-page until a surgical settings plan exists (already earmarked; user asked not to touch it in 4.8.2).

**Efficiency**  
Today tools UI is instantiated from the same `ToolsSection` component (good). State still lives only inside `Compare.tsx`. Lifting Compare chat config into App (like `chatConfig`) would allow rail mounting and session persistence without a second panel implementation — but only after a deliberate multi-provider config shape is designed.

---

### 2.2 Temperature placement

| Surface | Temperature |
|:--|:--|
| Provider chat | In rail (`ChatConfigPanel`) |
| Compare chat | In **in-page** settings panel (removed from pill in 4.8.2) ✓ |
| Roundtable | Not exposed as a per-speaker control in the UI (models only + tools chips) |
| Generate | N/A |

**Legitimate difference:** GPT-5 / o-series reject custom temperature — Compare and ChatConfigPanel both document that only xAI uses it.

**Recommendation: Keep**  
Aligns with the agreed siderail/panel-as-editor model. Roundtable omission is a product gap to earmark, not a Compare inconsistency.

---

### 2.3 Tools + MCP surface area

| Surface | Hosted tools UI | MCP UI |
|:--|:--|:--|
| Provider chat/code | `ToolsSection` + `McpPanel` in `ChatConfigPanel` | Yes, per provider support matrix |
| Projects | `ToolsSection` in rail portal | Partial / project-scoped |
| Roundtable | Registry-driven **chips on speaker rows** (v4.8.1) | No |
| Compare chat | `ToolsSection` ×4 + global MCP gate + `McpPanel` in in-page panel (v4.8.2) | Yes |
| Compare generate | None (correct — image endpoints) | None |

**Docs:** Tool catalogue is single-sourced in `toolCapabilities.ts`. Roundtable was fixed in 4.8.1 to stop hard-coding. Compare chat now consumes the same `ToolsSection`.

**Recommendation: Keep** the registry-driven approach everywhere.  
**Change (later):** Roundtable should eventually expose the same tool semantics as Compare chat (not necessarily the same panel chrome).  
**Keep** MCP global session gate on Compare — one toggle for a head-to-head session is clearer than four independent MCP switches.

**Efficiency**  
Zero duplicate tool catalogues. Further efficiency is mostly **state ownership** (App-level compare tool state) and **one mount point** (rail vs in-page), not more components.

---

## 3 · Message / result treatment

### 3.1 Compare ChatPane vs Chat / Roundtable bubbles

**Inconsistency**  
`Chat.tsx`, Roundtable, and Projects render assistant text through `MessageContent` (markdown, code blocks, sandboxed HTML, media).  
Compare `ChatPane` renders **plain `pre-wrap` text** with a caret while busy. No markdown, no code highlighting, no shared media path.

**Docs:** Older handoffs listed “Compare side-by-side chat panes lack the Chat/Code message treatment” as residual; 4.8.2 focused on chrome, not bubble parity.

**Recommendation: Change**  
Route Compare pane body through `MessageContent`. Side-by-side comparison of model output is exactly where markdown/code quality is visible. Low blast radius if `MessageContent` is already defensive.

**Efficiency**  
Deletes a second text renderer; tool-produced code/images in Compare chat become visible without a special case.

---

### 3.2 Gemini chat is a separate page component

**Inconsistency**  
xAI / GPT / Kimi chat all use shared `ChatPage` with provider props. Gemini uses `GeminiChatPage` + `GeminiChatConfigPanel` with parallel config shape (`googleSearch` vs `webSearch` naming mapped in-page).

**Legitimate difference:** Gemini’s API surface (grounding, URL context, file search store) does not match the OpenAI-compatible options object. A thin adapter is justified.

**Recommendation: Keep** separate page **or** gradually fold Gemini into `ChatPage` behind a provider strategy — only if the adapter stays honest. Do not force Gemini into `sendChatMessage`’s Responses path.  
**Efficiency gain is modest** until Gemini’s Interactions API work (already earmarked) lands; folding too early would paper over API differences.

---

## 4 · Layout math and residual “legacy”

### 4.1 CompareVideo `calc(100vh - 52px - 56px)`

**Inconsistency**  
Roundtable and modern pages derive height from flex parents and measured composer height. CompareVideo still hard-codes viewport math called out in architecture residuals since ~4.3.8.

**Docs:** Explicit residual in architecture and 4.8.2 handoff.

**Recommendation: Change**  
Same fix Roundtable received: height from flex; bottom padding from measured composer. Highest-confidence “legacy” item in the audit.

**Efficiency**  
Removes a class of bugs that already shipped twice; aligns Compare video with Compare image/chat.

---

### 4.2 `dualControlPage` omits Compare

**Inconsistency**  
xAI/GPT/Gemini generate pages mirror option controls into the rail via `ControlsSlotProvider` when `dualControlPage` is true. Compare is never on that list (page id is always `compare`, mode varies).

**Recommendation: Keep**  
Compare’s controls are multi-provider and already live on the pill. Mirroring three engines into the rail would duplicate the justified row. dualControl is for single-engine generate tabs.

---

### 4.3 StudioRail empty / history on Compare generate

When `showRail` is true for Compare (generate modes), the rail does not get a Compare-specific config panel — user sees history/empty note. Chat mode hides the rail entirely and uses the in-page panel.

**Recommendation: Keep short-term**  
Optional later: hide rail on all Compare modes *or* put a thin “Compare tips / collection” panel in the rail for generate so the column is not dead weight. Not a functional bug.

---

## 5 · Nav and IA consistency

### 5.1 Compare groups (post-4.8.1)

Interact → Roundtable, Chat  
Generate → T→I, I→I, T→V, I→V  

Matches other spaces’ Interact / Generate / Archive shape.

**Recommendation: Keep**

### 5.2 Kimi has no Generate group

**Legitimate** — Moonshot has no image/video endpoints. Nav correctly omits empty sections (docs: empty Generate would imply capability that does not exist).

**Recommendation: Keep**

### 5.3 Topbar version position (4.8.1)

Version sits after Studio mark, before space tabs.

**Recommendation: Keep** (matches requested order)

---

## 6 · Provider-specific constraints (do not “fix”)

These look like inconsistencies in a blind UI diff; they are correct product behaviour:

| Constraint | Why it must stay |
|:--|:--|
| No temperature on GPT-5 / o-series | API rejects custom temperature |
| Kimi: tools = web search only | Capability registry |
| Kimi: no Compare image/video pane | No endpoint |
| Gemini: separate grounding / URL / file-search controls | Different API contract |
| Forge / unComfy denser settings | Local backends; machine UI is intentional |
| Compare multi-colour run button | Explicit sacred control; encodes “all engines” |
| One GPU lock between Forge and unComfy | Hardware constraint made visible in topbar |

**Recommendation: Keep all.** Any audit that proposes “make every settings panel identical” must stop at the registry and the API contracts.

---

## 7 · Smaller inconsistencies worth tracking

| Item | Notes | Rec |
|:--|:--|:--|
| **ExportButton** | On Chat, Projects, Roundtable — not on Compare chat panes | **Change** (optional): export concatenated side-by-side replies; low priority |
| **System prompt** | Compare chat: free textarea on pill; provider chat: presets + saved prompts in rail | **Keep** for Compare simplicity; optional later: saved-prompt shelf on Compare |
| **Hero shrink** | Compare chat + t2i/i2i have it; provider generate uses different empty/result language via CloudStudio | **Keep** — both are valid empty states |
| **Token estimate** | Roundtable shows ≈ o200k; Compare chat does not estimate | **Keep** unless users ask; multi-provider estimate is noisy |
| **SourcePanel** | Still used on Compare i2i and provider edit tabs; residual “size flash” earmarked | **Change** when touching SourcePanel next |
| **Gallery open-by-id** | Welcome Redo no longer depends on it; Gallery itself still window-limited | **Earmark** (mockups first) — not a chrome inconsistency |

---

## 8 · Priority matrix for future work

| Priority | Item | Keep / Change | Why |
|:--|:--|:--|:--|
| P0 (quality) | CompareVideo viewport `calc(...)` | **Change** | Known latent repeat of Roundtable bug |
| P0 (quality) | Compare ChatPane → `MessageContent` | **Change** | Same answers deserve same rendering |
| P1 (chrome) | Shared `GlassComposer` / `optionPill` | **Change** | Stops shell drift; small shared module |
| P1 (IA) | Compare chat config in StudioRail vs documented in-page panel | **Keep now** / decide A or B later | Avoid third rewrite without a design call |
| P1 (product) | Roundtable tools/settings depth | **Change later** | Earmarked; surgical plan required |
| P2 | Export on Compare chat | **Change optional** | Nice-to-have |
| P2 | dualControl for Compare | **Keep out** | Wrong model for multi-engine |
| — | Provider capability differences | **Keep** | Not inconsistencies |

---

## 9 · Architectural efficiencies (summary)

1. **`ToolsSection` + `toolCapabilities` already paid off** — Roundtable and Compare chat both consume them. Further tool UI should never hard-code provider lists again.  
2. **`useAutoGrow` is shared; the shell is not** — lifting a `GlassComposer` is the highest-leverage chrome consolidation left.  
3. **`cloudPill` / Compare `selectStyle`** — one exported pill style with optional tint removes parallel CSS objects.  
4. **Compare tool state is local** — fine for 4.8.2; if tools become session-sticky or rail-hosted, lift to App beside `mcpServers`.  
5. **`MessageContent` as the only transcript renderer** — reduces markdown/XSS edge cases to one module.  
6. **Do not merge Gemini into `ChatPage` until Interactions API work is scoped** — false efficiency.  
7. **Do not force Compare into `CloudStudio`** — multi-engine justified controls are a different layout problem; sharing the *shell* is enough.

---

## 10 · Explicit “do not touch in a drive-by”

From project docs and this audit:

- Multi-coloured Compare run button (colours, order, gradient construction)  
- Compare justified left/center/right settings grouping  
- Kimi nav without Generate  
- Forge/unComfy machine UI density  
- Roundtable right pane structure (until planned extraction)  
- Provider-specific tool availability from the registry  
- Archive spine / Gallery virtualisation without mockups  

---

## 11 · One-line verdict

**v4.8.2 is coherent within its own rules:** conversation surfaces use glass pills; generate uses CloudStudio or Compare’s multi-engine variant; tools are registry-driven; Compare chat’s in-page settings panel is a **documented** divergence, not an accident. The highest-value cleanup items are **CompareVideo height math**, **MessageContent on Compare panes**, and a **shared glass composer / option-pill module** — not forcing every page into one settings chrome.

---

*End of audit. No code was changed.*
