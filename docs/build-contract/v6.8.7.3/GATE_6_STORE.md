# Gate 6 (D8), the store half: keeping an object

Built: the store, routes, page client, phrases and probe step. The Keep button, drawer and stage voice hooks come
after the Desk Lab (Gate 5) branch merges.

## Where it lives

- **On the Mac:** `.locai/tai/objects/<id>/` holds `front.png` (the cut-out), `back.png` (the other side, if TAI saw
  it) and `meta.json` (id, name, TAI's notes, date kept, date changed, each picture's size). `.locai/` is not in git,
  and nothing here is sent anywhere. Folders are 0700, files 0600.
- **Store:** `scripts/tai-store/objects.mjs` (`createObjectStore`). A keep is written into a temporary folder and
  renamed into place, so an object is either all there or not there. Only PNG bytes are taken (signature and header
  checked), at most 8 MB a picture, at most 500 objects. Ids are made by the store (`obj-` + 16 hex digits) and checked
  on every call, so no path can be named from outside. A delete removes the object's folder; "clear all" removes every
  folder, half-written ones too.
- **Finding:** `bestMatch` scores by name and notes, ignoring case, "my", "the", "I kept" and plurals. Every spoken word
  must be in the name or notes (one may be missing in a query of three words or more). An exact name wins; ties go to
  the newest. No match gives none, never a guess.

## Routes (the launcher, loopback only)

Registered in `scripts/locai-tai-services.mjs` next to `/tai/store/`, with the same guard (loopback host and origin,
the LocAI client header, POST for anything that changes). `LOCAI_TAI_OBJECTS_DIR` overrides the folder; the fixture
launcher uses a temp folder.

| Route | Body | Answer |
|---|---|---|
| `GET /tai/objects/status` | | `{ count, bytes, path }` |
| `GET /tai/objects/list` | | `{ objects: meta[] }`, newest first, no pictures |
| `POST /tai/objects/keep` | `{ name, notes?, front: base64 PNG, back?: base64 PNG }` | `{ object: meta }` |
| `POST /tai/objects/get` | `{ id }` | `{ object, front, back }` or 404 |
| `POST /tai/objects/update` | `{ id, name?, notes? }` | `{ object }` |
| `POST /tai/objects/find` | `{ query }` | `{ found, object?, by?: 'name' or 'notes' }` |
| `POST /tai/objects/delete` | `{ id }` | `{ removed, filesLeft }` |
| `POST /tai/objects/clear` | `{ all: true }` | `{ removed, filesLeft }` |

Refusals are 422 with a code: `not-png`, `too-large`, `no-image`, `no-name`, `bad-id`, `full`, `confirm`; a missing
object is 404 `not-found`.

## What the UI calls

`src/utils/tai/objects/keptObjects.ts`: `keepObject({ name, notes?, front: Blob, back?: Blob })`,
`listKeptObjects()`, `getKeptObject(id)` (null when gone; pictures come back as PNG blobs), `updateKeptObject(id,
{ name?, notes? })`, `findKeptObject(query)` (null when nothing matches), `deleteKeptObject(id)`, `clearKeptObjects()`.
Refusals throw `KeptObjectsError` (message, `code`, `status`); no launcher is `unreachable`. No browser cache.

`src/utils/tai/objects/objectIntents.ts`: `objectIntentOf(text, { replicaExpanded?, stageNames? })` returns
- `{ kind: 'keep', target: 'this' }` for "keep this object" / "save this object", and for bare "save", "keep",
  "keep it" only while a replica is expanded;
- `{ kind: 'keep', target: 'named', name }` for "keep ⟨name⟩" when the name matches a replica on the stage;
- `{ kind: 'recall', query, explicit }` for "show me my ⟨name⟩", "bring back my ⟨name⟩", "show me the ⟨name⟩ I kept".
  `explicit` is true when the words say it was kept or ask to bring it back. Otherwise the UI should run
  `findKeptObject(query)` and treat a hit as a recall, so "show me my calendar" stays with Show Me;
- `{ kind: 'forget', target: 'this' }` for "forget this object" / "delete this object";
- `null` for everything else, and always for anything starting with "remember", "don't forget" or "note".

`isObjectPhrase(text)` is the same rule without context, for the memory side.

## No clash with memory

The noticer (`scripts/tai-store/noticer.mjs`) now skips every keep/save phrase except idioms like "keep in mind" and
"keep going", plus the recall and forget phrases. Before this change it missed "keep ⟨name⟩" said in the first person.
Its rule mirrors `isObjectPhrase`, and a test checks the two agree on every phrase. The explicit learner
(`memory/learner.ts`) and the correction reader (`memory/usage.ts`) already ignored these phrases; the test now pins
that. Neither file changed.

## Tests

- `tests/storage-integrity/v6873-kept-objects.ts`: the page client through the real route handler to the store in a
  temp folder: keep, list, get byte for byte, rename, find by name or notes, delete and clear all remove the files.
  Non-PNG bytes, pictures over 8 MB and path-like ids are refused, as are requests failing the route guard.
- `tests/live-session/v6873-object-intents.ts`: keep/save versus remember, bare save, recall, forget, the memory side.
- `scripts/probe/pickup-objects.test.mjs`: the probe against the real store and handler.

Registered in `suites.ts`, `quick-lane-data.json` and `TEST_DISPOSITION.md` (section counts not bumped).

## Probe step (pickup-b)

`pickup-objects` is the last step of `pickup-b`. Through the running launcher it does the following:

1. Keeps a 1×1 PNG named `locai-probe-object-…`.
2. Checks that a non-PNG is refused.
3. Finds the object in the list, then by name.
4. Reads it back byte for byte.
5. Deletes it and checks that its folder is gone on disk.

The owner's objects are only counted. The receipt has counts, true/false and codes. Without LocAI: NOT RUN, never PASS.

## Left for the UI wiring

- The Keep button on the expanded replica: it calls `keepObject` with the lift's cut-out, the other side if flipped,
  TAI's name and notes.
- The "Kept objects" drawer: `listKeptObjects`, a delete on each, and "Clear all" behind a confirm built from the
  blocks.
- The voice hooks on the stage: `objectIntentOf` with `replicaExpanded` and the names on the stage. A recall puts
  `getKeptObject(...)` on the stage. "Forget this object" deletes the object on the stage, if it was kept.
- `pickup-objects` still needs a run on Ty's Mac.
