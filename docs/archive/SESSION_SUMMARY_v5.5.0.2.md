# LocAI Studio — session summary through v5.5.0.2
Written for whoever picks this up next. Read `LocAI_START_HERE.md` §0 first,
then this.

---

## Where the project is

**v5.5.0.2 ships.** The v5.4 series closed clean; v5.5.0 added `apply_patch` and
three patch builds were spent making it reachable. The Hub is next and Phase 1 is
planned in `docs/Plan_v5.5.1.md`.

**Do not start the `App.tsx` seam until these three are true:**
1. A ~5,300-entry archive exports from Safari and imports into Chrome intact,
   confirmed against `inventory.json`.
2. Astra edits a project file end to end — toggle, card, diff, Run, changed file,
   old version in history. **This has never once been observed working.**
3. The settings grid is written down as N of N: every control, every provider,
   every surface.

The seam is the one refactor where a pre-existing bug and a refactor bug are
indistinguishable, so it needs a base that has been seen to work.

---

## The lesson that cost the most

**A hand-enumerated subset of a registry is a bug waiting for the next entry.**

It appeared four times in three builds, in four different files:

| Where | What it cost |
|:--|:--|
| `ChatConfigPanel` `enabled={{…}}` — eight tool names | Astra's four switches drew as off; `apply_patch` untestable for a whole release |
| `ProjectWorkspace` send options — seven tool flags | The same switches reached the wire as nothing; three "GPT says it has no tool" reports |
| `appTools.TOOL_CAPABLE` — `/^gpt-5/` | Astra had **no app tools at all** |
| `modelCapabilities` — `/^gpt-5/` | A live temperature slider that was never sent |

Each was fixed in isolation and the *shape* survived. The v4.7 comment sitting on
one of them literally says *"a toggle the send path does not read is a switch that
does nothing"* — written when someone added two flags by hand.

**What actually stops it:** spread the registry rather than listing its keys, and
match model **families** (`/^gpt-[5-9]/`) rather than versions. Where a list is
unavoidable, derive its type from the registry so a missing entry is a build
error.

## Four more, briefly

- **A capability withheld because something else provides it must verify that
  something else ran.** Claude had no memory tool for three builds because the app
  skipped its own on the assumption Anthropic's native one was being sent. It
  wasn't, on the path Projects uses.
- **Move the writer, move the reader.** A sticky note written to a session key and
  read from a page key is worse than the bug it replaced.
- **Fix the container, not the child.** `overflow-y: auto` inside a flex row with
  no height does nothing. Shipped twice.
- **A variable declared and never set survives builds.** `liveTurn` was
  `useState('')` with no setter for four releases, which is why tool rows never
  appeared inside a streaming reply.

---

## What is genuinely solid now

Tiered memory with per-file provenance and serialised stamps. The approval card /
work log / spend ceiling path, which every new capability inherits for free. The
registry pattern itself — when it is used rather than copied. Live catalogs.
`apply_patch` end to end in code, with a strict context-anchored applier that
refuses rather than guesses.

## What is fragile

`App.tsx` at ~4,800 lines. Three builds running have added to it. The export /
import round trip has never been proven on a real archive. Astra is new on this
key and half its surface is unexercised.

---

## Hub Phase 1 — pick up here

Full plan: `docs/Plan_v5.5.1.md`. Order:

1. **The `App.tsx` seam.** `utils/senders.ts` and `utils/runAppTool.ts`. Each
   sender becomes a factory taking a typed `SenderDeps` — **a dependency it does
   not name it cannot read**, so the compiler catches what a moved closure hides.
   One sender at a time, typecheck between each. Ships alone if it has to.
2. **The exclusion list** — ten lines, before any repo access exists.
   `toolApproval.ts`, `server/` config and any future `hub/` are readable, never
   writable, enforced where the write happens.
3. **The Projects builder switch** — writes off by default.
4. **Directory access** via `showDirectoryPicker()` (Chrome/Edge). `repo_search`
   → `repo_read` with a line range → `repo_list`. Search before read is
   economics, not style. Handle persists in IndexedDB; Safari degrades to project
   files and says so.
5. **Quick Ask** — grounded on the paid Gemini key by default (5,000 searches
   included), free Flash-Lite as fallback. It must say whether an answer came
   from the web or from training, and it must say once that free-tier traffic may
   be used for training.
6. **Memory `compact`, a read budget, per-file export** (the last one shipped in
   this build).

Then Phase 2 is parallel seats in the Roundtable, Phase 3 is the Hub's three
screens (mocked already), Phase 4 is diagnose and sweep.

**Earmarked, in the master handoff:** a preview pane (a prerequisite for
`apply_patch` being pleasant, sharing the rail's slot as a toggle); a results tray
replacing zip downloads in the generative tabs; face search via embeddings plus
vector search over collections; Ollama as a space that appears only when
localhost answers; OPFS for the archive.

---

## Working with Ty

- **His reports are evidence.** When he says a model claimed it had no tool, the
  model was right every single time this session — three separate occasions.
  Check the wire before doubting the transcript.
- **He runs real tests and pays for them.** A failed smoke test costs him money.
  Do not ship a fix you have not traced to a mechanism.
- **Root cause, not symptom.** He will reject a patch repeatedly to get one, and
  he is right to.
- **Say what did not land.** He catches quiet omissions and they cost more trust
  than the bug did.
- **Do not stop mid-build to report.** Save state to `BUILD_STATE.md` so a
  `resume` costs nothing, and produce prose only when the package exists.
- **Usage is a hard constraint.** Batch edits, do not re-read files, and do not
  spend a turn confirming something already in the tree.
