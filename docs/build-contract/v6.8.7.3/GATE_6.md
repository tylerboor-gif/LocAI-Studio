# Gate 6 (D8): keeping objects

The store, its routes, the page client and the phrases are described in [GATE_6_STORE.md](GATE_6_STORE.md). This page
covers what was wired onto the Desk Lab stage after Gate 5.

## What Ty can do

1. **Keep a copy.** Enlarge a copy you lifted. Under it, next to "What is this?" and "Read the label", there is a name
   field and **Keep**. The name is TAI's, or "Object kept 14 November" if he hasn't named it; change it before or after
   keeping (**Rename** appears once you've changed it). "Kept" shows only after the Mac's store answered. If it refuses,
   the line says "Not kept:" and the store's own words.
2. **Keep it by voice** while the Desk Lab is running and a conversation is on: "keep this object", "save this object",
   "keep ⟨the name TAI gave it⟩", or just "keep" / "save" while a copy is enlarged. TAI says "Kept ⟨name⟩." only after
   the store answered; if it kept a plain name, he says so and where to change it.
3. **See what's kept.** "Kept objects" sits under the gesture tests: name, date and a small picture for each. "Put on the
   stage" brings one back as a copy, with its name and TAI's notes. When the shelf is full it says so in one line.
4. **Bring one back by voice:** "show me my capo". This only counts when a kept object matches; "show me my calendar"
   goes on to TAI as before. A copy already on the shelf is brought forward instead of a second one.
5. **Delete.** Each row has **Delete**; the line says what the store found ("Deleted ⟨name⟩ and its pictures.", "was
   already gone", or how many files couldn't be removed). **Clear all** asks first, in a panel built from the blocks.
   By voice, "forget this object" / "delete this object" deletes the kept object the copy on the stage came from and
   lets the copy go; a copy that was never kept is only let go, and TAI says nothing was deleted.
6. **"Remember…" is never an object action.** It stays with memory. After Stop, object words go to TAI as normal turns.

A copy put back from the store isn't sent to TAI again; he shows the notes he made when it was kept (Gate 5's rule).

## Where the code is

- `src/components/desklab/KeptObjects.tsx`: `KeepControl` (the Keep field and button), `KeptObjectsDrawer`, and
  `KEPT_OBJECT_SLOTS`, which `TaiAppHost.tsx` passes to `<DeskLab>`.
- `src/components/DeskLab.tsx`: a second slot, `drawerSlot(stage, running)`, under the gesture tests (the Keep button
  uses Gate 5's `keepSlot`).
- `src/utils/tai/objects/objectDesk.ts`: one `KeptDesk` per stage, outside React. It keeps, renames, lists, loads small
  pictures (memory only, newest 40), puts back, deletes, clears, and answers spoken object turns. It also records which
  copy on the stage came from which kept object.
- `src/utils/tai/senses/replicaStage.ts`: one new method, `setName(id, name)`, so a copy shows the name it was kept
  under.
- **The hook for spoken turns:** `src/utils/tai/objects/objectTurns.ts`. `withObjects` is a responder wrapper like
  `withNavigation`. It sits in all five local conversation chains in `src/utils/tai/host.ts`, inside `withScribe` (taking
  minutes still holds every turn) and outside navigation, memory and the brains. It does nothing unless the Desk Lab
  registered a handler, which it does only while a run is on. The handler runs `objectIntentOf` with the stage's state
  (copy enlarged, names on the stage). When it returns nothing, the turn goes on unchanged. Grok and Gemini voice
  sessions don't use local responders, so object words there are not caught.

## Tests

- `tests/mounted-ui/v6873-kept-objects-desk.tsx` (new). The production Desk Lab with the host's slots, a stand-in
  LocAI Senses, and the production store in a temp folder behind its route handler. It covers the Keep button (TAI's
  name, the store's refusal, "Kept", the cut-out kept byte for byte), the drawer (list, small picture, put back, notes
  come back, full shelf, delete removes the folder, Clear all with Cancel and confirm), and spoken turns through
  `withObjects`: keep, plain default name and rename, keep by name, bare keep only while enlarged, recall with and
  without a match, recall from the shelf, forget kept and unkept, "remember…", and nothing caught before Start or after
  Stop.
- Still passing: `v6873-replicator.tsx`, `v687-desk-gestures.tsx`, `v6873-replica-stage.ts`, `v6873-object-intents.ts`,
  `v6873-kept-objects.ts`.

## What only the Mac proves

- That a real lift, kept and brought back in a new session, looks the same (the PNG with transparency through the
  store and back onto the stage).
- That a spoken "keep this object" during a live Qwen + Apple Intelligence conversation reaches the stage before the
  brain, and that TAI's spoken "Kept" matches the drawer.
- `pickup-objects` (the store through the running launcher) still needs its first run on Ty's Mac. There is no
  `pickup-b` step yet that keeps, recalls and deletes on the real stage; the hands-on list in `GATE_7.md` covers it by
  hand.
