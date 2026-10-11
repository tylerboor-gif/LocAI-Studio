# v6.4.7 — owner smoke card

Free and visual first. Only reach for the cloud canaries once section A passes —
each one is cheap, but nothing in section B is worth spending on if section A is
already telling you something is wrong.

---

## A. Free / visual — no provider calls

### A1. Generate scroll ownership (the release-blocking repair)

Do this on **xAI first**, because it is the oldest proven creative surface and
the one that proves the fix is in shared code rather than patched per page.

1. xAI Generate → run or open an existing result.
2. Scroll with the cursor **over the result image**.
   - **Expect:** the whole central canvas moves.
   - **Previously:** the image scrolled inside its own card, so you could reach
     its bottom edge and never see its top.
3. Check the canvas scrolls far enough to reveal the entire result, and that the
   composer stays reachable at the bottom.
4. Repeat on **Z.ai Generate** and **Qwen/Alibaba Generate**.
5. Try a portrait result, a landscape one, and a multi-result set. The stage
   should grow to fit each rather than trapping the overflow.
6. On an **empty** Generate page, confirm there is no tiny scrollbar — the
   near-1px scrollable area you found should be gone.

### A2. Interact rails

For **DeepSeek**, **Z.ai** and **Alibaba** Chat:

- rail order reads **Model → Parameters → System prompt → Tools**;
- the rail carries that provider's accent rather than the default;
- reasoning controls match the provider:
  - DeepSeek — `Off · Low · High · Max`, default **High**. With reasoning on,
    Temperature is visibly disabled with the note that it applies only with
    reasoning Off. Switch to Off and Temperature becomes usable again.
  - GLM-5.3 — `Low · High · Max`, default **Max**, and **no Off** at all.
    Temperature stays available.
  - Qwen3.8-Flash — `Off · Low · Medium · Max`, default **Max**.

Then open **Projects** and confirm its settings siderail is **unchanged** — it
was explicitly out of scope and should look exactly as it did in v6.4.6.

### A3. Preview

1. Open a **.docx** source → Preview → **Original**.
   - Expect the document rendered in-app, good enough to confirm LocAI parsed it
     correctly. It is not Word-perfect and is not meant to be.
2. Switch Original → Rendered → Text. All three should still work, and Deep Work
   and download are unaffected.
3. Open a **.pdf** → Original. Should be exactly as before.
4. Use **Jump to…** on a structured document.
   - Expect the Preview body to scroll to the heading or page.
   - Previously it scrolled the wrong thing, or nothing.
5. Drag the Preview narrow. The **×** sits at the left beside the title and stays
   reachable; other actions wrap rather than disappearing under a rail.
6. Look at a prepared source row (`profile · Deep Work · N chunks · local $0`).
   The filename should stay readable and the action controls aligned.

### A4. Spend precision

Anywhere a small figure appears — Ledger, Mission Control, Task Inspector, Squad.
A real charge of `$0.0004` should read `$0.0004`, not `$0.000`. A genuine zero
still reads zero; an unpriced call still reads `rate unknown`.

---

## B. Tiny cloud canaries

Cheapest suitable provider. Stop at the first failure.

### B1. Prepared retrieval (the one that matters most)

This is the gate that unblocks the v6.5 book benchmark, so it is worth doing
carefully.

1. Take a **Long-form-prepared DOCX** in a Project.
2. Ask for a fact buried well inside it.
3. **Check the result names its retrieval path.** You should see a `[retrieval: …]`
   line saying `prepared index: <file>`. That is the whole point of this release —
   before v6.4.7 the index was built, stored, and never consulted.
4. Confirm the locator (page / lines) is correct against the document.
5. Then **edit that source** and ask again. The index is now stale, and retrieval
   must say so and fall back to raw text rather than answering from an index that
   describes bytes that no longer exist.
6. Optional: a source with **no** prepared index should still answer, reported as
   a raw text search.

Repeat one query each through **Roundtable** and a **Hub** worker — all three now
share the same authority, and this confirms it at the real tool paths rather than
in a helper.

### B2. Roundtable editorial

Use a **small prepared document first**, not the 50k-word manuscript.

1. Apply **Editorial review + launch** with 2–4 inexpensive seats.
2. Before running, check the stance's stated requirements:
   - with no Builder chosen → "Choose one Builder to write EDITORIAL_SESSION_NOTES.md";
   - with no web-search-capable seat → "Launch Coach web research unavailable —
     seat a web-search-capable model".
   - **Nothing should be seated or toggled for you.** If the stance silently adds
     a provider or flips a tool, that is a defect — tell me.
3. Run it. Seats should **search and read ranges**, citing locators, rather than
   asking for the whole document.
4. Round 1 feedback should be genuinely distinct per lens, not four seats agreeing.
5. The Builder writes `EDITORIAL_SESSION_NOTES.md` **beside** the source. The
   original must be untouched.

### B3. Hub cheap smoke

Qwen or the current cheapest eligible worker. Confirm the lifecycle still holds
end to end — Draft → Team → Plan → Approve & Run → verification → Review →
Accept → Complete — and that spend displays with the new precision.

This is a regression check on v6.4.6's proven path, not new ground. If it behaves
exactly as it did before, that is the correct result.

---

## What this release does not claim

The multi-agent book proofreading benchmark is **v6.5**. v6.4.7 builds the
retrieval, document and Roundtable foundation it needs and does not demonstrate
it. Hub/Mission Control maturity, Squad and model-profile cleanup,
connection-scoped model availability and the navigation pass are **v6.4.8**, with
the exact scope recorded in `BUILD_STATE.md`.

No paid provider call was made by the builder. Everything above is deterministic
coverage until you run section B.
