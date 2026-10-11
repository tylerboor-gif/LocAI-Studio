# LocAI v6.7 — RECORDED ERRATA 2 (corrective addendum to the frozen plan)

**Dated 2026-09-29 · owner-authorized · ordered after `V6_7_ERRATA_1.md`.** Nothing is deferred or removed. Three required claims are re-declared with the evidence kinds the owner
specified in the build thread; each remains `required: true` and must still be PROVEN by a real, passing test.

## E3 — Evidence kinds for Projects, Roundtable and the Self-Build crew
The plan rows asked for a `production-mount` of a full workspace. The owner's instruction (2026-09-29): *“A full browser/UI mount is not required if the real surface sender/context
path is exercised deterministically”* for `gemini.surface.projects` and `gemini.surface.roundtable`, and *“production preset/configuration + production behavior proving the existing
`UI / UX Design` role is present and assignable is sufficient”* for `hub.selfbuild.uiux_crew`. The requirement is not weakened: a shallow resolver assertion does not satisfy it. The
proofs drive the **actual** Projects sender with the production Project context builder and file authority, the **actual** Roundtable speaker with its production context and per-seat
file authority, and the production crew preset → role → assignment path.

```yaml
release: "6.7.0"
schema: "locai-build-claims-v1"

claims:
  - id: gemini.surface.projects
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.surface.roundtable
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.selfbuild.uiux_crew
    required: true
    evidence: [production-callsite, production-behavior]
```
