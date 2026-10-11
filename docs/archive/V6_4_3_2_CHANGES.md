# v6.4.3.2 — what changed and why

Corrective release. Every item traces to a v6.4.3 defect found in source review
or owner smoke testing.

## P0 — Qwen Image: "success but no image URL"

**Cause: we sent one protocol's body to another protocol's endpoint.**

```
URL    /api/v1/services/aigc/image-generation/generation   (async image)
BODY   input.messages[].content[]                          (multimodal)
PARSE  output.results[].url                                (async image)
```

DashScope documents these as two access methods with different bodies *and*
different outputs. The job genuinely succeeded; the parser looked where that
body's reply never is. The generation was never the problem — nobody had looked
in the right place.

**Fix:** the multimodal body now goes to the multimodal endpoint, which is also
the one that accepts reference images. `extractQwenImage` reads both documented
shapes and **reports which one matched**, so a future mismatch is visible. When
neither matches it reports the fields the response actually carried, so one more
cheap call settles it rather than another guess.

## P0 — One result-asset authority, provider-neutral

v6.4.3 authorized downloads by **hostname**, from a static list naming Singapore
and Beijing (owner is Tokyo) and `aigc-files.bigmodel.cn` (Z.ai returns
`mlfile.z.ai`). Both providers produced real images; both failed at archival;
both looked like transport failures. A host list can only ever be fixed by
guessing the next hostname.

v6.4.3.1 gave Alibaba an exact-URL grant and left Z.ai on the host list — two
architectures for one problem, and the second broke immediately.

**Fix:** one authority. The server watches an authenticated response pass through
and authorizes the **exact URL** it saw; providers not routed through that proxy
register explicitly into the *same* table. Short TTL, one use, then the bytes are
local and the authorization is discarded.

- exact URL, never an origin — a sibling object on the same host is refused
- https only, no credentials, no odd ports
- nothing a browser or user can supply seeds it
- redirects off the observed URL are refused
- **no wildcard provider domains anywhere**

Static origins remain only for xAI product infrastructure, which is not
per-generation output and works.

## P0/P2 — Staged failure reporting

A creative call has five stages with different fixes: `request`,
`provider processing`, `response parse`, `asset retrieval`, `archive`. Naming the
stage turns "it broke" into "the picture exists, we could not read the address".
Where a generation already ran, the message says so — **including that it has been
charged**, so a retry is a known cost rather than a surprise.

## P1 — Pinned settings rail

Three releases tried to make a *sized* pinned rail match an *unsized* unpinned
one. The unpinned rail computes nothing:

```css
.srail-zone { position: fixed; top: var(--topbar-h); bottom: 0; }
```

The ghost field was the gap between that and whichever calculation the pinned
variant used. **The pinned rail now uses the same declaration.** Only horizontal
behaviour differs: it stays open, takes pointer events, and the shell reserves a
column. No height, no calc, no grid row to disagree with. The v6.4.1 and v6.4.3
rules are retired at source with markers, not overridden.

## P1 — Topbar follows the destination

Content state was decoupled in v6.4.3; the top bar still read the global
`activeCloudProvider`, so its accent described the last-visited provider rather
than the active destination's. Now derived from the destination's own remembered
provider — and deriving it never writes memory, so rendering cannot mutate a space.

## P1 — Provider hierarchy and paddle

The v6.4.3 parent row had a hairline while active children had accent
backgrounds: hierarchy inverted. Parents now carry the provider accent, heavier
weight and a filled row; children are indented and smaller. The indicator tracks
the parent, in the provider colour, inset rather than stuck to the edge.

## P1 — Search centring

v6.4.3 centred it absolutely but never established a containing block, so
`left: 50%` resolved against whichever ancestor happened to be positioned. One
line on `.topbar`. No per-provider margins.

## P2 — Artifact existence

Asking "does this exist?" by reading the file pulled whole binaries across the
bridge and reported a valid non-UTF-8 artifact as missing. Now a contained
`stat`, with the same containment authority and `lstat` so symlinks are not
followed.

## Not done, and why

- **No live provider call was made.** The Qwen fix is a protocol correction
  provable from source; the archival fix removes the hostname dependency
  entirely. Both still want the owner canaries.
- Creative pricing remains Unknown, recorded as Unknown, never $0.
- No Generate redesign, no new capability, no v6.5 work.
