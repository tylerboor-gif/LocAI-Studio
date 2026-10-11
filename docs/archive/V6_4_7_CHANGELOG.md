# v6.4.7 — Prepared Retrieval, Document Foundation & Roundtable Editorial

Split release. Gates 1–5 of the v6.4.7 plan shipped here; Hub/Mission Control
maturity, Squad/model-profile cleanup, connection-scoped availability and the
navigation pass moved to **v6.4.8** with nothing dropped.

---

## Gate 1 — one vertical scroll owner for Generate (release-blocking)

`ResultPanel` still carried the v6.4.4 `bounded` contract as **inline** styles:
`overflow: 'hidden'` on the pane and `overflowY: 'auto'` on the body. v6.4.6
wrote the correct rules into `23-v646.css` and they never governed, because
inline styles beat stylesheets. The v6.4.6 regression test proved the CSS text
existed — not that the component had stopped creating an inner scrollport.

That is why a tall image scrolled *inside* the result card, why the canvas
sometimes had nothing left to scroll, and why the owner found a ~1px scrollable
area. It reached xAI, the oldest proven creative surface, because the defect was
in shared code.

**Retired rather than overridden.** `ResultPanel` now holds no inline overflow,
height or flex authority at all; `bounded` survives only as a `data-bounded`
marker for CSS and contracts. `ResultStage`'s media wrapper no longer clips
either. `24-v647.css` denies scroll ownership to every inner element explicitly,
so a future inline style is a visible contradiction rather than a silent winner.

## Gate 2 — Interact provider contracts

- Rail order is **Model → Parameters → System prompt → Tools**. The Projects
  siderail is untouched, as are Roundtable and Hub.
- The three new spaces set only `--space-accent`, so shared rail components fell
  through to the root default. `--accent`, `--accent-bg`, `--accent-text` and
  `--accent-contrast` now project from that existing tint authority — one
  projection, no colour literals in rail components.
- **DeepSeek**: Off/Low/High/Max, default High, temperature disabled while
  reasoning (it has no effect at the provider). `medium`/`xhigh` are
  compatibility mappings, not user-facing tiers, and are not offered.
- **GLM-5.3 family**: Low/High/Max, default Max, **no Off** — thinking cannot be
  disabled, and an Off control that cannot work is worse than none. Temperature
  stays. Not generalised to other Z.ai models.
- **Qwen3.8-Flash**: Off/Low/Medium/Max, default Max. LocAI's `max` maps to the
  provider's `xhigh` at the serializer, so UI vocabulary and wire value cannot
  drift. Effort and thinking budget are mutually exclusive, so only effort is
  ever sent.

## Gate 3 — prepared Deep Work indexes became the production retrieval path

v6.4.6 built and persisted indexes and shipped `searchSourceIndexes` — and
Projects, Roundtable and Hub all still called the raw line-scan. The owner's
smoke looked right because local search plus exact `read_file` genuinely avoids
ingesting a whole document, but **the chosen profile had no influence on what a
model could retrieve**. Preparation was real and inert.

`searchPreparedProjectSources` is now the one seam behind all three production
callsites. It is deliberately conservative:

- a prepared index is used **only** when it matches the current source hash.
  Staleness is decided against the live text, not the stored `stale` flag;
- missing or stale falls back to the **same** raw scan, injected as a parameter
  rather than reimplemented;
- **which path answered is reported**. A prepared locator and a raw-scan locator
  are not equally precise, and the model is told which it is holding.

Scope is unchanged: each caller passes its already-authorized file set, so
preparation cannot widen what a seat, chat or worker may see. `read_file` remains
the exact read authority; the index is the navigation layer.

## Gate 4 — document preview

- **DOCX Original** renders locally via `docx-preview@0.4.0` (Apache-2.0, pinned
  exactly, lazily imported, attribution in `THIRD_PARTY_NOTICES.md`). It replaces
  nothing — parsing, Rendered, Text, Deep Work, `read_file` and download are
  untouched. A render failure shows the original-download fallback rather than
  taking Preview down. Not a claim of Word fidelity.
- **Jump To** used `document.getElementById(...).scrollIntoView()`, which searched
  the whole page and scrolled whichever scrollport happened to contain the match —
  usually not the Preview body, which is its own scroll surface. It is now scoped
  and scrolls that body.
- **Close** moved to the left beside the title; the toolbar wraps rather than
  letting the close control slide under an adjacent rail.
- Prepared source rows give metadata its own line so the filename stays readable
  and the action column stays aligned.

## Gate 5 — Roundtable Editorial review + launch

The v4.7 preset was sized for a README and asked seats to read the whole draft,
which does not survive a long manuscript. The matured stance is **prepared-source
first**: search, then read exact ranges, and cite a locator for every claim.

Lenses — developmental/structural, line/copy, reader/market, launch — are
described as responsibilities, not bound to providers, and a smaller room may
combine them. The Builder writes `EDITORIAL_SESSION_NOTES.md` beside the source
and **never overwrites the manuscript**.

Optional `setup` metadata lets the stance describe what it needs. It may not
arrange it: `stanceRequirements` surfaces "Launch Coach web research unavailable —
seat a web-search-capable model" and "Choose one Builder…" as stated requirements.
Web-search capability is read from the capability registry for that exact
provider+model — never inferred, and no seat, model or provider is ever added on
the user's behalf.

## Adaptive spend display

`n < 0.01 ? toFixed(3) : toFixed(2)` rendered a real $0.0004 charge as `$0.000`.
Precision now grows until a digit survives, to six decimals, then reads
`<$0.000001` rather than a false zero. A true zero is still zero; `rate unknown`
is still unknown. **Display only** — no receipt, settlement, ceiling or pricing
maths changed.

---

## Not claimed

The multi-agent book proofreading benchmark is a **v6.5 target**. This release
builds the retrieval, document and Roundtable foundation it needs; it does not
demonstrate it. No paid provider call was made by the builder — every gate here
is deterministic, and the owner smoke is what turns it into evidence.
