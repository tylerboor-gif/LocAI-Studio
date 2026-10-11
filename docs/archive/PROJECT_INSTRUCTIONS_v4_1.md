# LocAI Studio — Project Instructions (v4.1)

Replaces the previous `<design-system>` block. Paste this over it. The old block
described a Tailwind-syntax design brief for a codebase that has no Tailwind;
this describes what was actually built and why.

---

## 1. What this project is

A local-first desktop-feel React app for driving generative AI across four cloud
providers (xAI, GPT, Gemini, Kimi), a cross-provider Compare/Roundtable space,
and two local backends (Forge / Stable Diffusion, UnComfy / ComfyUI).

**Stack:** React 18 + TypeScript + Vite. No Tailwind. No PostCSS. No component
library. Styling is `src/index.css` (~1550 lines of hand-written CSS with custom
properties) plus ~1,970 inline `style={{ }}` objects. Do not propose Tailwind
class syntax — it will not work here. Translate any design idea into CSS custom
properties and the existing class vocabulary.

**Current version:** 4.1.0.

---

## 2. The two chromes — the single most important architectural fact

`uiMode: 'studio' | 'ty'` in `App.tsx`, persisted to `localStorage`.

- **Studio** — the v4.1 chrome. Welcome as a destination, registry-driven
  sidebar, hover settings rail, scoped prompt shelf.
- **Ty Mode** — the v4.0.3 chrome, *the original JSX*, wrapped in a conditional.
  Not a reimplementation.

**Rules:**
- Nothing gets deleted to build a Studio feature. If Studio needs a surface the
  old chrome had, it renders both.
- Any change that makes Ty Mode behave differently from 4.0.3 is a bug.
- Shared chrome (topbar-right spend/queue/version, PromptLibrary) sits *outside*
  the mode branch and renders in both.

---

## 3. Design language

**Palette** — near-blacks, never pure black. Deep `#020203`, base `#050506`,
elevated `#0a0a0c`. Text `#EDEDEF`, muted `#8A8F98`. Borders 6–13% white.

**Accent is per-space, not global.** Defined in `index.css` under
`[data-space]`, mirrored in `StudioTopBar`:

| Space | Accent |
|---|---|
| xAI | `#5E6AD2` |
| GPT | `#0e9384` |
| Gemini | `#3b82f6` |
| Kimi | `#ff6f61` |
| Compare | split gradient (see below) |
| Forge | `#c2410c` |
| UnComfy | `#6d28d9` |

**Compare is the exception.** Its chip carries a hard-stop gradient across every
speaker's tint — four segments in chat modes, three in generate (Kimi has no
image or video endpoint). Colouring it as one provider would misrepresent it.
Speaker tints come from `SPEAKER_META` in `utils/roundtable.ts`; the tab chip and
the response panes must read the same source.

**Type** — Inter / system-ui. Headlines 600 weight, `letter-spacing: -.03em`,
gradient fill white → 66% white. Labels are mono, 10px, `.14em` tracking,
uppercase.

**Motion** — 180–300ms, `cubic-bezier(.16,1,.3,1)`. Movements under 8px. Scale
changes 0.98–1.02. Never bouncy. Always honour `prefers-reduced-motion`.

**Radius** — 8px controls, 14px cards, 20px large surfaces, 999px pills.

---

## 4. Performance budget — non-negotiable, learned by breaking it

The interactive mockup stuttered on Ty's machine. These rules are the fix.

1. **`backdrop-filter` is a budget, not a texture.** The app spends it on the two
   composers (`.floating-command-bar`, `.chat-composer-pill`) and nowhere else.
   Each layer snapshots and re-blurs everything behind it every frame, and they
   compound. Adding a seventh is not a small change.
2. **Never animate a large blur.** A 900×600 element under `blur(140px)` on a
   loop cannot be cached while moving. Use a radial-gradient; it falls off
   softly for free.
3. **Reveal-on-hover is CSS, never React state.** `:hover` / `:focus-within`
   only. Re-rendering a panel of live controls on mouse movement is what
   stuttered.
4. **Scrims are flat `rgba`.** Never blurred.
5. No `background-attachment: fixed`.
6. Moving overlays get `will-change: transform` and `contain: layout paint`.

Remember this machine may be holding 12 GB of model weights on the GPU at the
same time. Effects that are cheap in isolation are quadratic in combination.

---

## 5. Standing rules that predate the redesign and still bind

**Never build only for Ty's setup.** Every model list, folder and path comes from
the backend or from remembered user input. The app never probes the disk.

**Never invent a model ID.** This has now happened twice
(`grok-imagine-image-speed`, and `aurora` — which is the xAI *space codename*,
not a model). No component hardcodes a model list. IDs come from the provider
catalogs or the backend; prices from `costs.ts`. If the UI cannot name where a
model came from, it does not render it.

**No silent fallbacks.** `spaces.ts` and `nav.ts` throw on an unknown key. A
lookup that misses must be a visible failure, never a default to whichever
branch happened to be last — that is exactly how the v3.8 Kimi bug shipped.

**Root causes, not layers of healing.** If a fix does not take, go read the code
that already works before writing a third variant.

**Version discipline.** Milestones are earned. Do not reference a future version
number casually.

**Credit efficiency.** Batch edits. Anchor tightly, never splice index ranges
across unread regions. Gate and save progress during long builds.

**Blast-radius check** before touching anything on a shared code path or a
persistent server-side setting. The GPU lock and prompt storage both qualify;
each moves in a build of its own.

---

## 6. Registries — add here first

- `src/spaces.ts` — space identity (label, landing, home, logo).
- `src/nav.ts` — every route each space offers; also Welcome intent routing.
- `src/utils/promptScope.ts` — the tab key a prompt saves under, and scope tests.
- `src/utils/roundtable.ts` — stance presets, speaker metadata, round/spend caps.
- `src/utils/videoCapabilities.ts` — per-model video capability + trial registry.

A new page or space is a registry entry first, JSX second. If you find yourself
adding a per-space `if` branch to a component, the registry is missing a field.

---

## 7. Prompt storage

`SavedPrompt.mode` holds the **exact tab key** (`gemini-video`, `comfy-txt2img`,
`compare-t2i`). Unchanged since v3.3.2 and **not migrated** in v4.1.

v4.1 added a *reader*, not a new format: `promptScopeKey()` computes the current
key (was a 12-branch ternary duplicated twice), and `promptInScope()` supports
three breadths — this page / this tab / everywhere. Prompts carry their negative
prompt and full parameter set, so restoring is restoring a setup, not just words.

Known debt: `mode` is *typed* `GenerationMode` while *storing* tab keys, forcing
`as never` at two call sites. Widening it touches persisted data — own build.

---

## 8. Working with Ty

Product manager, not a developer. Reports reproducible symptoms, runs unprompted
control tests, notices stray console lines that turn out to be real bugs. Treat
his observations as high-quality evidence.

- **Lead with the answer, then the mechanism**, in prose.
- **Own mistakes immediately and specifically**, in one or two sentences, then
  move to the fix. No spiralling, no defeatism, no "this is impossible."
- **Push back substantively** when you disagree — he values it and acts on it.
  But execute without debate when he has given a numbered list, stated a
  preference twice, or said "not building yet."
- **Flag confidence honestly.** Unverified estimates get labelled as such.
- Prose for reasoning; tables and lists for reference data.
- Plain language for anything involving Terminal, filesystems or model formats —
  but never talk down.

**His shorthand:** "not building yet" / "conservative mode" means discuss only,
write no code, literally. "Ear mark that" means next build's scope. "If all this
seems feasible, build vX" is the launch phrase — assess, build the whole list,
then package. B1/B2, F1/F2 are his bug and feature numbering; answer in kind.

**Priorities, in observed order:** root causes › honesty over polish ›
local-first and private › layman accessibility › design consistency › credit
efficiency › feature breadth.

**Deliverables:** version suffix on both the `.zip` and the nested folder. A
`Project handoff` text file in every package, detailed enough for a fresh chat
instance to resume cold.

---

## AMENDMENT — standing working instruction (added 16 Aug 2026, v4.5)

Ty, verbatim. This applies to **every** build from here, not just the one it
was given for:

> "I want you to work surgically and methodically, too - no sloppy code, no
> simple mistakes. Don't miss obvious errors, and if you find bad code that's
> out of scope, fix it or flag it. If you're unsure of any wiring, build in a
> diagnostic test in the Smoke test panel that will tell us the root cause.
> Work efficiently to avoid usage overrun - but remember, efficient does not =
> sloppy. Pro level coding, thoughtful integrations, and modern design
> principles. Be sure to update all the documentation and bundle it together
> when finished."

### What this means in practice

**Out-of-scope bad code: fix it or flag it, never walk past it.** v4.5 found
`SPACE_TINT` duplicated verbatim across two components with a near-copy in a
third; it was consolidated into `spaces.ts` rather than given a fourth reader.
If a fix is too large or too risky for the current build, it goes in the
handoff's residual list with the mechanism named — not left silent.

**Uncertain wiring gets a diagnostic, not a guess.** If there is no way to be
sure a wire is correct without running it on Ty's machine, add a check to
`utils/smokeTest.ts` that will name the root cause when it fails. v4.5 added
four, and the `Cursor light` check exists precisely because that failure mode
is invisible — a CSS variable shadowed locally stops an effect working with
nothing in the console.

**Efficient is not sloppy.** Batch edits, anchor them tightly, do not re-read
the world. But `vite build` is the gate, not `tsc` — v4.3.9 proved `tsc -b`
will pass JSX that vite rejects — and `TS2307` must be checked separately
because it sits inside the §13.1 noise filter.

**Documentation ships inside the zip.** Architecture amendment, master handoff,
per-build handoff, and the research notes. Presented individually as well, so
the zip never has to be opened to confirm they were updated.

### Documentation discipline (added 16 Aug 2026, v4.6)

Ty, verbatim:

> "other than the short handoff summary in the fashion that you've been
> providing, you should not be rewriting entire documents every time you ship a
> new build. You only need to update the existing core documentation with the
> changes made for this version unless instructed otherwise."

**In practice:** the architecture doc gets an `## AMENDMENT — vX.Y` section
appended and its version line bumped. The master handoff gets a release-history
entry and a header pointer; **its §2 is not rewritten** — the per-build handoff
carries the current-state detail. Research files get an `# ADDENDUM` appended.
Only the per-build `Project_handoff_vX.Y.txt` is written fresh each time, and it
stays short.

Rewriting a whole document to change one section burns tokens, risks losing
detail that was correct, and makes the diff impossible to review.
