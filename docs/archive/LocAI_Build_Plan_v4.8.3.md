# LocAI Studio — Build Plan for v4.8.3

**Compiled:** 17 Aug 2026  
**Against:** LocAI-studio_v4.8.2  
**Type:** Patch — Welcome card hover + click paths, Compare settings into StudioRail, composer readout-only, prompts/reference, timestamps  
**Constraint reminder:** Gate and save as you go. Read the working rail + ChatConfigPanel + ReferencePicker implementations first. Do not invent model IDs. Multi-colour Compare run buttons stay sacred. Roundtable right-pane structure stays surgical (timestamps only unless noted). Forge/unComfy out of scope.

After ship: `LocAI_MASTER_HANDOFF_v4_8.3.md` + architecture amendment + versioned zip.

---

## Decisions locked from feedback + screenshots

| # | Decision |
|:--|:--|
| Welcome hover | Metadata / action card must stay interactive while moving from image → Redo (no runaway hover) |
| Welcome click vs Redo | **Click card / image → open that entry in Gallery** (focus by id). **Redo button → recipe restore** (already working via IDB meta load) |
| Compare settings home | **StudioRail (sliding siderail)** — not an in-page fixed column. Four-pane chat needs the canvas width |
| Compare generate rail | Rail is not empty: page-relevant settings live there too (or at least a real panel, not “controls sit in the bar”) |
| Composer controls | **No model/effort/aspect selects on the Compare composer.** Those live in the rail. Composer shows **compact justified readout chips** reflecting rail state; helper line only when nothing is set or as a quiet pointer |
| Saved prompts | Prompt drawer / save affordance on **all** Compare composers (chat + t2i + i2i; video if same shell) |
| Compare i2i source | Load source from **reference / collections** (ReferencePicker path), not only file drop |
| Timestamps | Date + time on Chat bubbles and Roundtable speaker responses |
| Provider pages | Stay as they are (rail-heavy ChatConfigPanel). Compare is the multi-engine variant — different layout problem, same *rail* surface |
| Local gens | Forge / unComfy — later project; do not touch |

Correction on 4.8.2: the in-page ~280px settings column was the wrong mount. Functionality (temp, tools, MCP) was right; **placement** must be StudioRail.

---

## Scope for v4.8.3

### 1. Welcome cards — hover persistence + click vs Redo (P0)

**Symptoms**  
- Hover chrome (metadata / Redo) disappears as soon as the pointer leaves the image toward the button — “runs away.”  
- Redo works when reachable.  
- Clicking the card does not open Gallery.

**Root causes (to verify in code, then fix)**  
1. Hover target is likely only the image / a tight wrapper; the action strip is a child that unmounts or loses `:hover` when the pointer crosses a gap, or the card uses `onMouseLeave` on a node that doesn’t include the action row.  
2. Card click and Redo share a path or click is swallowed; 4.8.2 only fixed Redo → recipe, not card → Gallery.

**Fix**  
1. **Hover:** Make the interactive surface the **whole card** (image + meta + actions). Prefer CSS `:hover` / `:focus-within` on the card root so React state isn’t required for show/hide. If a portal/absolute layer is used, keep it anchored to the card and include the action row in the hit area (no dead gap between image and button).  
2. **Click card (not on a button):** `navigate('gallery')` + `setGalleryFocusId(id)` (or existing Gallery focus helper). Load meta if needed so focus works beyond the history window — same IDB `meta:<id>` path Redo uses, but destination is Gallery, not handleRedo.  
3. **Redo button:** `stopPropagation` + existing 4.8.2 recipe restore (history or IDB → handleRedo / handleRedoGpt).  
4. Keyboard: card focusable; Enter opens Gallery; a clear control for Redo.

**Files**  
- `WelcomeLauncher.tsx` / card subcomponent (wherever the hover card is built)  
- `App.tsx` only if Gallery focus wiring is incomplete for Welcome

**Smoke**  
- Move pointer from image → Redo without the chrome vanishing; click Redo → correct tab + recipe.  
- Click image/card body → Gallery with that entry focused (including older archive ids).  
- No accidental Redo when opening Gallery.

---

### 2. Compare Chat — move settings into StudioRail (P0)

**Symptom**  
Settings (temp, max tokens, Tools × providers, MCP) sit in a permanent right column and steal width from four response panes.

**Fix**  
1. **Remove** the in-page ~280px settings column from `Compare.tsx` chat layout.  
2. **Enable** StudioRail for `page === 'compare' && compareMode === 'chat'` (undo the `showRail` exclusion in App).  
3. Mount a **CompareChatSettings** (or equivalent) as StudioRail children when Compare chat is active — same content as today’s panel:  
   - xAI temperature + note about GPT  
   - max tokens  
   - `ToolsSection` per provider (xai / openai / gemini / kimi)  
   - MCP session gate + `McpPanel`  
4. State can stay in `Compare.tsx` **or** lift to App; if it stays local, use the same portal/slot pattern Projects already use (`projectSettingsRailEl`) so the rail renders Compare’s controls without App owning every toggle. Prefer the **existing** portal pattern over a third invention.  
5. Rail title e.g. `Compare · Chat` / `Side by side`.  
6. Helper on composer: keep a single quiet line pointing at the rail when useful; do not duplicate full controls.

**Files**  
- `src/pages/Compare.tsx`  
- `src/App.tsx` (`showRail`, StudioRailHost children / portal host)  
- Possibly a small `CompareChatSettings.tsx` if it keeps Compare.tsx readable

**Smoke**  
- Four panes use full content width; settings available by opening/pinning the rail.  
- Tool toggles still affect the next ask; MCP gate still works.

---

### 3. Compare generate (t2i / i2i) — settings in rail + readout on pill (P0)

**Symptom**  
Generate composers still expose model / aspect / quality / size selects on the glass pill. Rail is effectively empty (“controls sit in the bar”).

**Fix**  
1. Move **all** provider option selects into StudioRail when mode is t2i or i2i (and chat as above).  
2. On the glass pill, replace selects with **compact justified readout chips** (one group per provider), e.g.  
   - xAI: `Imagine 2.0 · 1:1`  
   - GPT: `GPT Image 2 · 1024 · auto`  
   - Gemini: `Nano Banana 2 · 1:1`  
   Chips are display (and optionally click-to-focus rail), not second editors.  
3. Justify chips left / center / right to match the three engines (Gemini group must sit in the right cluster — screenshot showed order/alignment issues).  
4. Prompt row + multi-colour run button + collection + **saved prompts** (see §5) remain on the pill.  
5. i2i: SourcePanel stays above results; add reference load (§6).

**Chat composer (same rule)**  
- No model/effort dropdowns on the pill.  
- Justified readout chips from rail state (`Grok 4.5 · med`, `GPT-5.6 Terra · med`, `Gemini 3.6 Flash`, `Kimi K3`).  
- System prompt field may stay on the pill (shared instruction) or move to rail — prefer **rail** if the pill feels crowded; if it stays, keep it one quiet line above the prompt.

**Files**  
- `Compare.tsx`, App rail wiring, shared chip styles if useful (`cloudPill` / option pill)

**Smoke**  
- Pill shows readouts only; changing model in rail updates chips and the next run.  
- Multi-colour button unchanged.  
- Gemini readout sits in the right-hand group.

---

### 4. Saved prompts on all Compare composers (P1)

**Symptom**  
Collection slot is on generate composers; saved-prompt drawer / save control is missing on Compare chat and may be incomplete on generate.

**Fix**  
1. Same prompt-shelf / save pattern other pages use (`onSavePrompt` already passed from App for Compare).  
2. Expose **Save prompt** + access to the **prompt drawer** (or the same ControlsSlot / shelf mechanism FloatingCommandBar uses) on:  
   - Compare chat  
   - Compare t2i  
   - Compare i2i  
   - Compare video if it shares the shell and already has a prompt  
3. Scope keys already look like `compare-${compareMode}` — keep that so saves don’t collide across modes.

**Smoke**  
- Save from each Compare mode; reopen drawer and inject into the same mode.

---

### 5. Compare i2i — source from reference / collections (P1)

**Symptom**  
Source is drop / paste / browse only; no ReferencePicker / collection path.

**Fix**  
1. Wire the same reference entry points other i2i surfaces use (ReferencePicker, collection pick, “use as source” from archive if that helper exists).  
2. Keep existing file drop / paste / browse.  
3. Setting `sourceUri` + `sourceName` is enough; do not invent a second source store.

**Files**  
- `Compare.tsx` (i2i SourcePanel area)  
- Reuse `ReferencePicker` / collection components — read working i2i page first

**Smoke**  
- Pick a gallery/collection image → appears as Compare i2i source → edit run works.

---

### 6. Timestamps on Chat + Roundtable responses (P1)

**Symptom**  
No visible time/date on bubbles.

**Fix**  
1. **Chat / Code / provider chat:** show a quiet timestamp on each message (local time; consistent format, e.g. `17 Aug · 14:32` or relative + full on hover). Use existing message `createdAt` / `timestamp` if present; if missing, set on append.  
2. **Roundtable:** same on each speaker bubble / turn.  
3. **Compare chat panes:** optional but desirable for parity (single-shot replies still benefit from “when this was asked”).  
4. Do not clutter: secondary colour, small type; no layout jump.

**Files**  
- `Chat.tsx` / message list, `RoundtableWorkspace.tsx`, optionally Compare `ChatPane`  
- Message type only if timestamp field is missing

**Smoke**  
- New messages show a stamp; older sessions show stamps if data exists.

---

### 7. Explicitly out of scope for 4.8.3

| Item | Why |
|:--|:--|
| Roundtable settings/tools panel redesign | Still surgical / earmarked; timestamps only |
| Gallery virtualisation | Mockups first; high blast radius |
| Forge / unComfy chrome | Separate project |
| MessageContent on Compare panes | Audit P0 — can ride along if cheap, else next |
| CompareVideo `calc(100vh…)` | Audit residual — include **if** touch video composer for prompts; else next |
| Full GlassComposer extraction | Efficiency earmark, not required to land this patch |

Optional same-pass if low risk: CompareVideo prompt shelf + rail note only; no full video redesign.

---

## Suggested build sequence

1. **Welcome hover + click/Redo split (1)** — pure UX; validates IDB paths both ways.  
2. **App showRail + portal host for Compare (2–3 foundation)** — so settings have a place to land.  
3. **Move Compare chat settings into rail; strip in-page column (2)**  
4. **Move Compare generate options into rail; readout chips on pill (3)**  
5. **Saved prompts on Compare composers (4)**  
6. **i2i reference source (5)**  
7. **Timestamps (6)**  
8. Package, smoke, docs, zip `LocAI-studio_v4.8.3`.

---

## Smoke checklist

- Welcome: hover stable through image → Redo; Redo restores recipe; card click opens Gallery focused on that id (including older meta).  
- Compare chat: full width panes; settings only in sliding rail; tools/MCP/temp work; pill shows justified readout chips, not selects.  
- Compare t2i/i2i: options in rail; pill readouts justified (Gemini in right group); multi-colour run intact; collections + saved prompts present.  
- Compare i2i: source from reference/collection as well as file.  
- Chat + Roundtable: timestamps on responses.  
- Provider Chat (xAI) unchanged — still rail-first ChatConfigPanel.  
- `npx vite build` clean on touched files.

---

## Earmarks (carry forward)

- Gallery virtualisation + open-by-id robustness (mockups).  
- Roundtable speaker settings extraction.  
- CompareVideo viewport math.  
- MessageContent on Compare panes.  
- Shared `GlassComposer` / `optionPill` module (audit P1 efficiency).  
- Export on Compare chat (audit P2).

---

## Open questions (non-blocking)

1. System prompt on Compare chat: **rail** vs one line on pill? Default in this plan: prefer rail if pill is readout-only; keep on pill only if you want it always visible without opening the rail.  
2. Readout chips: display-only vs click focuses/pins rail? Default: **click focuses rail** (and pin if that matches other dual-control behaviour).

---

## Packaging

- `APP_VERSION = '4.8.3'`  
- Zip: `LocAI-studio_v4.8.3.zip` with matching nested folder  
- Handoff + architecture amendment must state: **Compare settings live in StudioRail; composer is readout + prompt + act** — superseding the 4.8.2 “in-page panel is intentional” note.

---

*End of plan.*  
*Next chat can start at sequence step 1 without re-deriving the siderail correction.*
