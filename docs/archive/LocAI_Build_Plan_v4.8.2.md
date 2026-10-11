# LocAI Studio — Build Plan for v4.8.2

**Compiled:** 17 Aug 2026  
**Against:** LocAI-studio_v4.8.1  
**Type:** Patch on 4.8.1 — functional redo path, Compare chat polish, deferred siderail work earmarked  
**Constraint reminder:** Gate and save as you go. Prefer one well-anchored edit pass per file. Read the working implementation first (Gallery redo, Chat siderail, existing Compare generate layout). Do not invent model IDs. Do not hard-code paths. Keep multi-coloured Compare buttons exactly as they are. Roundtable settings panel is **out of scope** this pass.

After this build ships: append §2 / §8.3 to `LocAI_MASTER_HANDOFF_v4_8.2.md` and the corresponding AMENDMENT to `LocAI_ARCHITECTURE_v4_8.2.md` inside the package (both files + folder carry the version).

---

## Decisions locked in this conversation

| # | Decision |
|:--|:--|
| Welcome Redo | Must actually redo (load recipe → applicable tab), not bounce to Gallery |
| Compare chat composer | Glass pill shell; provider settings **justified separately** (xAI left / GPT center / Gemini+Kimi right) on the pill, same logic the old card used |
| Siderail vs pill (Compare chat) | Siderail = editor for config; pill = prompt + multi-colour Ask + light tooltip pointing at the rail; compact readout chips optional if space allows without crowding |
| Roundtable settings / tools in panel | **Out of this pass.** Surgical extraction later; do not touch the dense Roundtable right panel now |
| Hero on Compare chat | Restore full hero that shrinks on first generation (same behaviour generate tabs still have) |
| Gallery virtualisation | **Earmarked only.** Mockups first; do not implement in 4.8.2. Heart of the archive — high caution |
| Provider Interact tabs (Chat/Code) | Siderail-as-editor pattern is a **difference** from those tabs for now; mark explicitly for the design audit so it is not “fixed” away by accident |

---

## Scope for v4.8.2

### 1. Welcome Redo — real recipe restore (P0)

**Symptom**  
Label says Redo; click still does `history.find` → miss → `navigate('gallery')`. Gallery cannot focus ids outside its loaded window.

**Root cause**  
`archiveRecents` already holds meta from IDB (up to ~400). The click handler ignores that and only searches the in-memory `history` working set (MAX_HISTORY ≈ 50).

**Fix**  
1. In `onOpenRecent(id)`:  
   - Prefer `history.find(h => h.id === id)`.  
   - If missing, load `meta:<id>` from IDB (full JSON), map to a `HistoryEntry` shape that `handleRedo` / `handleRedoGpt` already accept.  
   - Call the same redo path Gallery uses.  
   - **Never** navigate to Gallery from this button.  
2. If meta is corrupt or missing, fail soft (toast or no-op) — do not send the user to a broken Gallery focus.  
3. Confirm GPT entries still route through `handleRedoGpt` and local (Forge/unComfy) through the existing recipe restore.

**Files**  
- `src/App.tsx` (`onOpenRecent` closure; possibly a small `entryFromMeta(id)` helper next to the archive load)  
- Read-only: existing `handleRedo` / `handleRedoGpt` / `loadFull`

**Out of scope**  
Gallery virtualisation and open-by-id from Gallery itself. That stays on the Gallery redesign track.

**Smoke**  
- Recent Welcome card → lands on correct tab with prompt + settings restored.  
- Older card (beyond history window) → same, no Gallery navigation.  
- GPT / xAI / Gemini / Kimi / Forge / unComfy entries each hit the right restorer.

---

### 2. Compare side-by-side Chat — hero + justified settings on the glass pill

**Symptom**  
- Hero was collapsed to a permanent compact strip; user wants the large hero that shrinks on first generation.  
- Settings were flattened into one dense row on the pill; user wants the old left / center / right justification on the new glass shell.

**Fix**  
1. **Hero:** Restore the previous Compare hero block for chat mode:  
   - Full size until `started === true`.  
   - Same max-height / opacity transition the generate modes still use.  
   - Compact strip only after first successful ask.  
2. **Settings row on the pill:**  
   - Keep `.chat-composer-shell` + `.chat-composer-pill` + `useAutoGrow`.  
   - Inside the pill, restore three (or four) justified groups:  
     - xAI (model, effort, and any non-temp controls that stay visible) — left  
     - GPT (model, effort) — center  
     - Gemini (+ Kimi when key present) — right  
   - Match the visual language of selects used on Chat / generate Compare (pill-style, tint-aware), not legacy form chrome.  
3. **Temperature:** move off the pill into the siderail (see §3). Pill must not keep a temp slider.  
4. Multi-coloured Ask button unchanged (colours, order, gradient construction, handler).  
5. Optional: one line of muted helper text under the prompt field (see §3).

**Files**  
- `src/pages/Compare.tsx` (chat branch only)  
- Possibly shared select styles already used in the generate branch of the same file

**Smoke**  
- Fresh chat mode shows full hero; after first ask it shrinks.  
- Settings sit left / center / right on the glass pill; no temp on the pill.  
- Ask still fires all engines; no double-scroll; pill still grows.

---

### 3. Compare chat — siderail for configuration + light composer hint

**Agreed model**  
- **Siderail = editor** for durable config (temperature for Grok, and later tools / MCP).  
- **Composer = prompt + Ask + light guidance.**  
- Single source of state; rail writes the same values the request path already reads.  
- Roundtable’s right panel is **not** touched this pass.

**This pass only**  
1. Move **Grok temperature** from the chat pill into the Compare chat siderail / settings area (the existing rail mount used by other pages, or the right-hand config region Compare already has — read the working Chat siderail first).  
2. Under the prompt textarea on the glass pill, add a single line of muted helper text, e.g.  
   `Model, effort, temperature and tools — set in the settings rail →`  
   Keep it short; no second control row.  
3. Do **not** build the full tool / MCP toggle set yet. Leave a clear stub or comment so the next pass can drop them into the same rail section without another layout fight.  
4. **Audit marker:** document in the handoff that Compare chat now treats the siderail as the settings editor while provider Interact tabs (Chat / Code) still keep many controls on or near the composer. This is intentional for 4.8.2 and must not be “normalised away” in a drive-by audit.

**Files**  
- `src/pages/Compare.tsx`  
- Settings rail / ChatConfigPanel patterns (read first; mirror, do not fork a third design)  
- `src/index.css` only if a helper-text class is missing

**Roundtable**  
No settings extraction this pass. Earmark only (see §Earmarks).

**Smoke**  
- Temp control is not on the pill; changing it in the rail affects the next xAI request.  
- Helper text is visible and does not steal focus or height from the prompt.

---

### 4. Explicitly out of scope for 4.8.2

| Item | Why |
|:--|:--|
| Roundtable speaker tools / temp in the right panel | Dense already; surgical plan needed; user asked to leave out |
| Full tool + MCP toggles on Compare chat rail | Stub the section; implement after layout is lived with |
| Compare generate modes (t2i / i2i / video) glass-pill lift | Chat polish first; then lift generate with the same justified-on-pill rule |
| Gallery virtualisation / open-by-id | Heart of the archive; mockups first; earmarked with Gallery overhaul |
| Provider Chat/Code siderail redesign | Mark the difference for audit; do not change those tabs in this patch |

---

## Suggested build sequence

1. **Welcome Redo (1)** — pure path fix; highest user pain; no layout risk.  
2. **Compare chat hero restore (2a)** — small, visible, same file as the rest of Compare work.  
3. **Compare chat justified settings on pill + temp off pill (2b + 3)** — one focused pass on `Compare.tsx` chat branch; read generate-branch justification and Chat siderail before editing.  
4. **Helper text + audit note in handoff (3)** — final polish.  
5. Package, smoke, write `LocAI_MASTER_HANDOFF_v4_8.2.md` + architecture amendment, zip as `LocAI-studio_v4.8.2`.

---

## Smoke checklist (add to existing)

- Welcome: recent card redos into the correct tab with recipe restored.  
- Welcome: older card (not in `history`) redos the same way — **no Gallery navigation**.  
- Compare chat: full hero on empty state; shrinks after first ask.  
- Compare chat: provider settings left / center / right on the glass pill.  
- Compare chat: no temperature slider on the pill; temp lives in the rail and affects the next xAI call.  
- Compare chat: muted helper line under the prompt points at the settings rail.  
- Multi-colour Ask button unchanged.  
- Roundtable right panel behaviour unchanged (no settings surgery).  
- `npx vite build` clean; no new errors in touched files.

---

## Earmarks for the *next* pass (with Gallery overhaul / mockups)

Capture these in the 4.8.2 handoff §7 so they are not lost.

### E1 · Gallery redesign (mockups first)

- Virtualised grid: only visible cards in the DOM; full id index in memory or IDB.  
- `openEntry(id)` seeks the index and scrolls the virtual window — fixes Welcome older cards *and* deep links.  
- Thumbnail sanity (video / oversized data in thumbs).  
- Keep the isometric explode / portal treatment already working on Welcome; do not re-invent hover cards.  
- **Process:** several rounds of mockups before implementation. User is correctly nervous about the archive spine; treat it as high-blast-radius.

### E2 · Compare chat — full tools + MCP in siderail

- Per-provider tool toggles driven by `toolsFor()` (same registry Roundtable already uses).  
- Prefer **one global MCP toggle** for the compare session.  
- Rail section structure should match the expansive single-provider Chat siderail (see Ty’s screenshot) without cloning every control blindly — progressive disclosure where the list gets long.  
- Composer keeps only the helper line + optional compact readout chips (model · effort), not a second full control row.

### E3 · Roundtable — surgical settings extraction

- Do **not** bolt temp/tools into the current participant list without a plan.  
- Goal: a clear “Speaker settings” subsection that does not fight builder role, files, or notes.  
- Same siderail-as-editor principle as Compare chat, adapted to multi-speaker.  
- Requires a short design pass before code.

### E4 · Compare generate modes → glass pill

- Same contract as chat: floating glass pill, settings justified per provider on the pill, multi-colour Generate button untouched.  
- Source-image / aspect / duration controls stay mode-specific and must survive the lift.  
- Fix residual `CompareVideo.tsx` viewport math in the same pass.

### E5 · Design audit note (do not “fix” away)

- Compare chat (and later Compare generate) uses **siderail for config, pill for prompt + act**.  
- Provider Interact tabs (Chat / Code / Projects) still keep more controls near the composer.  
- That difference is intentional until a deliberate consistency pass decides otherwise.  
- Audit checklist should flag it as “known divergence,” not a bug.

### E6 · Compact readout chips on the pill (optional follow-on)

- If the helper line alone feels too passive, add small tinted chips (`Grok 4.5 · med`) that open/focus the rail.  
- Only after the rail actually owns temp + tools so the chips have somewhere to point.

---

## Open questions for Ty (only if needed before coding)

None blocking. Decisions above are enough to execute 4.8.2.  
Optional preference: exact wording of the helper line under the prompt (default proposed in §3).

---

## Packaging reminder

- Version: `APP_VERSION = '4.8.2'` in `types.ts`; `package.json` version aligned.  
- Zip: `LocAI-studio_v4.8.2.zip` with nested folder of the same name.  
- Docs inside the package: handoff + architecture amendment + this plan’s outcomes reflected in §2 / §7 / §8.3.

---

*End of plan.*  
*Next chat can pick this file up cold and start at sequence step 1.*
