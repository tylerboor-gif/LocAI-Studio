# LocAI Studio — MASTER HANDOFF

**Doc revision:** v4.8.1 · **Covers app version:** 4.8.1 · **Compiled:** 17 Aug 2026  
**Companion doc:** `LocAI_ARCHITECTURE_v4_8.1.md`

> Core docs are appended to, not silently rewritten. For this patch the volume
> of fixes justified a clean §2 rewrite and a full architecture amendment.
> Historical entries below §2 remain append-only.

---

## 0 · How to maintain this document

One doc, bumped per release. On every version bump:

1. **§2 Current state** — rewrite wholesale for the version in the header.
2. **§8.3 Release history** — prepend the version just shipped.
3. **§7 Open threads** — move closed items, add new ones; keep Ty’s B/F numbering.
4. Filename and folder carry the version. Non-negotiable.

A new chat instance should be able to read §0–§2 and the architecture
amendment and be safe to touch the codebase.

---

## 1 · What this project is

A local-first, desktop-feel React app for driving generative AI across four
cloud providers (xAI, GPT, Gemini, Kimi), a cross-provider Compare/Roundtable
space, and two local backends (Forge / Stable Diffusion, unComfy / ComfyUI).
Runs at `localhost:5173`.

**Thesis:** *"One library, every model, cloud or local."*  
The differentiator is the **provider-neutral archive spine**. Tabs are
replaceable; the spine is not.

---

## 2 · Current state — v4.8.1

**Shipped:** 17 Aug 2026 · `LocAI-studio_v4.8.1.zip`

**One line:** Patch on 4.8 — Welcome Redo label, Roundtable Kimi tools +
continue padding + clearer token estimate, Compare nav → Interact, topbar
version position, and side-by-side Chat on the modern floating glass-pill
composer. Generate modes of Compare left on the previous card so the chat
lift can be gated first.

### What landed

| Area | Change |
|:--|:--|
| Welcome | “Make it again” → “Redo”; hint updated. Path still uses handleRedo for in-window entries; older cards still open Gallery (Gallery redesign is next). |
| Roundtable tools | Speaker chips driven by `toolsFor()` registry. Kimi shows Web. No more hard-coded list. |
| Roundtable layout | Bottom padding only reserves Continue banner height when `floorIsYours`. Dead band gone. |
| Roundtable tokens | Label uses ≈ and a tooltip that names the o200k approximation. |
| Nav | Compare: Interact (Roundtable + Chat), Generate (four image/video modes), Archive. |
| Topbar | Version sits right of Studio badge, left of xAI. |
| Compare chat | Results above; floating glass pill + useAutoGrow below; multi-colour Ask button untouched. |
| Version | `APP_VERSION = '4.8.1'`. |

### What was deliberately deferred

- Full Compare generate-mode (t2i / i2i / video) face-lift — chat first, then the rest.
- Side-by-side tools + global MCP toggle UI (registry ready).
- Gallery virtualisation + open-by-id past the window.
- CompareVideo residual viewport math.

### Run

```
cd LocAI-studio_v4.8.1 && npm ci --ignore-scripts && npm run dev
```

**Gate:** `npx vite build` must succeed. Filtered `tsc` still reports a small
set of pre-existing noise (Recent type, unused vars); none introduced here.

### Residual / next

1. Live smoke of the five items above with real keys.
2. Compare generate modes onto the same pill language once chat is confirmed.
3. Tools + MCP toggle in the side-by-side chat config area.
4. Gallery redesign (virtualised + open-by-id).
5. Item-8 design audit across the rest of the app after (2).

---

## 3 · Architecture (pointer)

Deep map: `docs/LocAI_ARCHITECTURE_v4_8.1.md`.  
Read the **v4.8.1 AMENDMENT** at the end for everything that changed in this
patch. The base map is still the v4.3.2 generation plus subsequent amendments;
the latest amendment wins on current behaviour.

Key registries (add here first):

| File | Owns |
|:--|:--|
| `src/spaces.ts` | Space identity |
| `src/nav.ts` | Routes per space (Compare groups changed in 4.8.1) |
| `src/utils/toolCapabilities.ts` | Hosted tools per provider (Roundtable now consumes this) |
| `src/utils/roundtable.ts` | Speakers, stances, windowing |
| `src/hooks/useAutoGrow.ts` | Single auto-grow implementation |

Standing rules that still bind:

1. Never build only for one setup.
2. Never invent a model ID.
3. The spine is provider-neutral; tabs are replaceable.
4. Read the working implementation before writing a third variant of the same UI pattern.

---

## 8.3 · Release history (prepend)

### v4.8.1 — 17 Aug 2026

Patch. Welcome Redo; Roundtable Kimi tools from registry + continue padding
fix + token ≈ label; Compare nav Interact; topbar version position;
side-by-side Chat on floating glass pill. Generate modes of Compare left
alone so the chat lift can be verified first. Package:
`artifacts/LocAI-studio_v4.8.1.zip`.

### v4.8 — 16 Aug 2026

Empty-turn repair for Roundtable; autogrow shared hook; Kimi `$web_search`
echo loop; export surfaces; save-to-gallery notes; index mode for large
file sets. See `Project_handoff_v4.8.txt`.

*(Earlier entries remain in the v4.8 master handoff file and are not
duplicated here.)*

---

## 7 · Open threads (v4.8.1)

- **P0** Live smoke of v4.8.1 changes with real keys.
- **P1** Compare generate modes → same glass-pill language.
- **P1** Side-by-side chat tools + global MCP toggle (registry ready).
- **P1** Gallery virtualisation + open-by-id (Welcome older cards depend on it).
- **P2** CompareVideo viewport math; SourcePanel size flash; thumbnail sanity.
- **P2** MCP local-first vs remote tension (RESEARCH addendum 2).

---

*End of master handoff v4.8.1.*
