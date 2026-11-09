# Audit findings for v6.8.6.5 (extract)

Extracted verbatim from Astra's LocAI/TAI Audit Register (2026-11-02, reconciled through 2026-11-06) for the findings v6.8.6.5 touches. The full register (all 86 entries, remediation matrix, validation handoff) is [LocAI_Audit_Register_2026-11-02.html](LocAI_Audit_Register_2026-11-02.html) in this folder (added at Checkpoint A, 2026-11-08); where this extract and the register differ, the register wins. Source-pinned to the SHAs named in each card (mostly v6.8.6.2/v6.8.6.3); **recheck applicability on the accepted v6.8.6.4 SHA before fixing.** "Validation/Reproduction not executed" means the auditor designed the test but did not run it. The newer v6.8.6.4 findings (R64-01 to R64-07) are in `LocAI_v6_8_6_5_Knowing_II_Integrity_Shelf_and_Roadmap.md` in this folder.


## Memory store

### M01 · Memory compaction approval is not bound to content version

*Priority: P1 · early risk reduction*

Source-supported on pinned v6.8.6.2 in preceding checkpoints; reproduction and newer-build recheck pending. No owner data loss or compromise demonstrated.
An intervening write can be overwritten by a previously prepared compaction proposal. The inspected stamp history stores writer/time/command, not previous text, despite a nearby backup claim.
Candidate:
 Check the approved content version atomically with replacement and preserve a recoverable prior body.
Validation not executed:
 Open a compaction card, insert a unique fact through another writer, then approve. Require conflict detection and preservation of the new fact; verify actual text rollback.
Evidence:
src/utils/toolBridge.ts:107
(From the remediation matrix:)
Source: d7af9b9da1c6

### M02 · Concurrent memory edits can lose updates

*Priority: P2 · reliability / efficiency*

Source-supported on pinned v6.8.6.2 in preceding checkpoints; reproduction and newer-build recheck pending. No owner data loss or compromise demonstrated.
str_replace and insert read a body and write replacements in separate operations. Two overlapping edits can both report success while one overwrites the other. The provenance queue serializes stamps, not content mutations.
Candidate:
 Use atomic read-modify-write with existing scope and match checks.
Validation not executed:
 Pause two nonconflicting fake edits after reading the same body. Release both; require both changes or an explicit conflict.
Evidence:
src/utils/memoryTool.ts:1605
(From the remediation matrix:)
Source: d7af9b9da1c6

### M03 · Memory persistence failures can report success

*Priority: P1 · early risk reduction*

Source-supported on pinned v6.8.6.2 in preceding checkpoints; reproduction and newer-build recheck pending. No owner data loss or compromise demonstrated.
Memory uses fail-soft idbPut, which resolves on several failures. Mutation handlers subsequently return successful edit results; a provenance stamp does not prove the body persisted.
Candidate:
 Use failure-reporting persistence for memory mutations and return explicit unsuccessful outcomes.
Validation not executed:
 Inject a failed body write after a successful read; require unchanged content and an error rather than successful edit status.
Evidence:
src/utils/idb.ts:107
(From the remediation matrix:)
Source: d7af9b9da1c6

### M04 · Model promotion can retain stale owner authority

*Priority: P1 · early risk reduction*

Source-supported on pinned v6.8.6.2 in preceding checkpoints; reproduction and newer-build recheck pending. No owner data loss or compromise demonstrated.
Permitted model promotion appends or overwrites a Core destination without invoking the normal authority reset. Existing accepted/decision metadata can survive changed content. Project callers separately require owner promotion; that gate is not bypassed here.
Candidate:
 Apply model-write authority policy to the actual destination and coordinate content/authority persistence.
Validation not executed:
 Mark a synthetic Core destination owner-accepted, then promote via a permitted model scope in append and overwrite modes. Require proposal status after change.
Evidence:
src/utils/memoryTool.ts:1473
(From the remediation matrix:)
Source: d7af9b9da1c6

### M05 · Direct memory retrieval omits freshness warnings

*Priority: P2 · reliability / efficiency*

Source-supported on pinned v6.8.6.2 in preceding checkpoints; reproduction and newer-build recheck pending. No owner data loss or compromise demonstrated.
Manifest checks mark stale entries, but view returns body plus writer history and search returns snippets without equivalent freshness/authority annotations. The model might have seen a manifest elsewhere; this response alone lacks the warning.
Candidate:
 Include existing freshness and authority assessments with views and search hits.
Validation not executed:
 Create a digest with source hash A and supply current hash B. Compare manifest, view and search; require consistent stale identification.
Evidence:
src/utils/memoryTool.ts:1496
(From the remediation matrix:)
Source: d7af9b9da1c6

### M06 · Partial freshness coverage can be labeled current

*Priority: P2 · reliability / efficiency*

Source-supported on pinned v6.8.6.2 in preceding checkpoints; reproduction and newer-build recheck pending. No owner data loss or compromise demonstrated.
The resolver returns current when at least one reference is checked and none checked are stale, even when other references cannot be checked. Unknown freshness is not labeled in the manifest. Missing identity is not proof of changed content.
Candidate:
 Expose full versus partial checking and unknown status without automatically calling unavailable sources stale.
Validation not executed:
 Supply one matching source and one unavailable source; require partial/unknown coverage. Remove both current hashes and require explicit unknown presentation.
Evidence:
src/utils/memorySourceRefs.ts:48
(From the remediation matrix:)
Source: d7af9b9da1c6

### M07 · Redirected memory writes lose turn evidence attachment

*Priority: P2 · reliability / efficiency*

Source-supported on pinned v6.8.6.2 in preceding checkpoints; reproduction and newer-build recheck pending. No owner data loss or compromise demonstrated.
The command redirects a new outside-scope create into Project memory, but the wrapper attaches source evidence using the original input path. The actual entry can retain content and writer attribution without its turn evidence.
Candidate:
 Return the actual written destination in structured outcome metadata and attach provenance there.
Validation not executed:
 In an empty synthetic Project scope register a repository reference, then create at a new outside-scope path. Require source refs and origin on the redirected destination.
Evidence:
src/utils/memoryTool.ts:1266
(From the remediation matrix:)
Source: d7af9b9da1c6

### M08 · Promotion drops legacy digest source identity

*Priority: P2 · reliability / efficiency*

Source-supported on pinned v6.8.6.2 in preceding checkpoints; reproduction and newer-build recheck pending. No owner data loss or compromise demonstrated.
Digest creation still writes sourceName/sourceHash; freshness supports those fields and sourceRefs. Promotion lineage merges only sourceRefs, so a digest with only the name/hash pair can lose its source link. Manual promotion removes the original after body checks.
Candidate:
 Normalize both representations into source references before promotion and verify lineage persistence before source removal.
Validation not executed:
 Promote a synthetic name/hash-only digest into empty Core, then change the current source hash. Require retained reference and stale verdict.
Evidence:
src/utils/memoryTool.ts:1727
Progress and dependency baseline
Approximately 60% of source review and draft report, a subjective coverage estimate rather than a measured fraction of files. Live validation remains separate and unstarted. TAI/AFM, desktop and Desk View feasibility, remaining execution paths, advisory assessment and final synthesis remain open.
Lockfile inspected at the pinned SHA: 343 package entries plus root; this is not a count of unique package names. Selected versions: Vite 8.2.2; React 19.2.8; PDF.js 5.4.296; KaTeX 0.16.47; adm-zip 0.5.18; Transformers 4.3.1; ONNX Node 1.30.0; ONNX Web 1.31.0-dev.20260914-8d85527a0; esbuild 0.28.2. Native ONNX and esbuild declare install scripts. No advisory or exploitability conclusion yet. Trace imports, install/runtime boundaries and launch configuration before classifying exposure.
Pinned lockfile
 ·
Package manifest
Unconfirmed lead: turn evidence is keyed by memory scope; a supported overlapping execution sequence causing misattribution has not been established. Do not count this as a confirmed finding.
Checkpoint 4 — v6.8.6.3 dependency runtime and Gallery search
November 4, 2026. Current review baseline: branch
claude/elegant-bell-w7ohxz
, commit
45e4168592b79b31de748a24f54a1759035a8e5e
, in-progress v6.8.6.3. This supersedes the baseline for new inspections only. Earlier findings retain their original SHA and require individual delta checks. Review scope and sequence unchanged.
Progress approximately 61% of source review and draft report, subjective. Live validation unstarted. This checkpoint inspected the locked runtime path, embeddings helper, Gallery caller/edit handler and IndexedDB helper. No application changes, provider calls, tests or advisory qualification.
(From the remediation matrix:)
Source: d7af9b9da1c6


## Search index

### E01 · Backend switching replaces reusable search vectors

*Priority: P2 · reliability / efficiency*

Source-confirmed cost/performance opportunity; medium priority, conditional on backend switching. Live reproduction and monetary impact unmeasured.
Gallery calls ensureEmbeddings before semanticRank. Indexing recognizes only vectors marked with the selected backend, but both backends write the same emb:recordId key. Searching with OpenAI, then local, then OpenAI again replaces the previous index each time and repeats cloud archive indexing on the last step. Reindexing prevents invalid cross-model cosine comparisons; retaining both caches would preserve that safeguard without discarding reusable work.
Candidate:
 Namespace vectors by backend/model identity while preserving legacy reads and updating stats, clear, archive deletion and backup/restore handling. Migrate existing vectors lazily; do not blanket-clear the archive or cause an automatic paid rebuild.
Reproduction not executed:
 In an isolated store with fake embedding responses and three unchanged records, index OpenAI → local → OpenAI. Count archive embedding inputs separately from query embedding inputs. Current code requests all three records twice from the cloud stub. Desired result: reuse the original three cloud vectors on return, with unchanged rankings.
Evidence:
embeddings.ts:222–244
;
Gallery.tsx:627–636
.
(From the remediation matrix:)
Source: 45e4168592b7

### E02 · Saved prompt edits leave semantic vectors stale

*Priority: P2 · reliability / efficiency*

Source-confirmed correctness defect; medium priority. Runtime effect on rankings not measured.
The Gallery Save prompt handler updates meta:recordId but neither updates nor invalidates emb:recordId. idbPut notifies archive listeners but does not invalidate embeddings. Index eligibility checks record ID and backend only, so subsequent searches reuse the old vector for the edited record.
Candidate:
 Add an embedded-input fingerprint and compare it before reuse. A narrow immediate fix can invalidate the edited record's vector when the prompt changes, preferably atomically with metadata; do not invalidate for date-only edits. Account for an indexing batch completing after an edit so an old in-flight result cannot restore stale data.
Reproduction not executed:
 In an isolated fixture, index record A as “red bicycle,” edit the same ID to “blue ocean,” then run ensureEmbeddings again on the same backend. A fake embedding function should show that current code receives no updated archive input and the stored vector remains the old one. A fix must re-embed changed input once, leave unchanged/date-only edits cached, and reject stale in-flight writes.
Evidence:
Gallery.tsx:2131–2144
;
embeddings.ts:232–244
;
idb.ts:107–118
.
Strengths and boundary:
 Semantic search defaults to local, dynamically imports Transformers, selects quantized WASM inference, retries a failed model load on a later attempt, and has no automatic cloud fallback in this helper. Remote model downloads are allowed and browser caching enabled; a fresh offline install is not demonstrated. ONNX Node's presence in the lockfile does not establish its execution in this browser path. No dependency CVE or exploitability conclusion follows from this inspection. Evidence:
embeddings.ts:76–112
 and lines 167–174.
Register now contains 50 finding/opportunity entries. These are not 50 confirmed security vulnerabilities. Dependency advisory review and other execution-path coverage remain pending; TAI stays last.
Checkpoint 5 — Gallery search execution lifecycle
November 4, 2026 (America/New_York). Baseline remains v6.8.6.3 commit 45e4168592b79b31de748a24f54a1759035a8e5e. Approximately 62% subjective source-review/report coverage; live validation unstarted. Dependency advisory review remains open. This checkpoint traced the Gallery input, indexing and ranking helpers, and broker request handling.
(From the remediation matrix:)
Source: 45e4168592b7

### E03 · Superseded semantic searches continue work; repeated Enter can duplicate indexing

*Priority: P2 · reliability / efficiency*

Source-supported concurrency/cost defect, medium priority. No live reproduction or measured owner spend. Not a demonstrated security exploit.
Each Enter starts runSemanticSearch without a busy guard. A monotonic token prevents an older run from applying its final result, but is checked only for status updates and after ranking. exitSemantic increments the token without cancelling work. ensureEmbeddings accepts no cancellation signal, snapshots missing IDs independently, and loops through all batches. After indexing, even a superseded run proceeds to semanticRank, which embeds the obsolete query and reads/ranks candidates. Clearing the search or switching semantic mode therefore does not stop pending indexing or prevent the subsequent obsolete query request.
Two Enter presses before the first index batch is written can each see the same records as missing and both compute them. Cloud embedding calls create fresh action IDs and carry no search cancellation signal. The inspected broker checks abort signals when supplied and has budget-scoped ambiguous-retry protection, but those mechanisms do not provide shared Gallery indexing ownership for these separate actions.
Smallest candidate:
 Check run ownership immediately after indexing and before query embedding, preventing a superseded search from launching ranking. Add shared in-flight indexing per backend/model/input identity so a newer search can reuse already-running useful work. Check cancellation/ownership between batches; preserve completed cache writes. Forward AbortSignal for requests that can safely be cancelled, while recording that abort does not prove a dispatched provider request was unbilled. Avoid a blanket shared-broker change.
Deterministic reproduction A, not executed:
 With a fake delayed embedder and isolated empty cache, start search A; hold its first batch before persistence; press Enter again. Assert whether identical archive inputs reach the embedder twice. After a fix, shared archive inputs should be computed once, and only the latest query should publish results.
Deterministic reproduction B, not executed:
 Start indexing with a delayed fake response, clear the input, release the response, and record later embedding calls. Current control flow still reaches semanticRank for the cleared query. Require no new query embedding after invalidation; define separately whether already-dispatched archive indexing is allowed to finish. For more than one batch, verify that cancellation prevents new unwanted batches without deleting completed vectors.
Evidence:
Gallery.tsx:589–645 (Enter handler, token, late ownership check)
;
embeddings.ts:195–251 (independent cache scan and batches)
;
embeddings.ts:137–150 (new action, no signal)
;
inferenceBroker.ts:312–316 (signal checks and dispatch)
.
Preserve the existing stale-result token guard and provider accounting. Indexing already in flight can remain useful; the distinction is between deliberately shared background indexing and abandoned query work. No application modifications or tests were executed. The register now contains 51 finding/opportunity entries, not 51 confirmed vulnerabilities.
Checkpoint 6 — targeted dependency advisories and PDF lifecycle
November 4, 2026, America/New_York. Baseline remains v6.8.6.3 / 45e4168592b79b31de748a24f54a1759035a8e5e. Progress approximately 63%, subjective coverage estimate. Source review only; no installs, vulnerability payloads, test executions, provider calls or application changes.
Checked exact locked PDF.js and protobufjs versions against eight upstream advisories below. None matches these affected ranges. This is a bounded advisory exclusion, not a complete dependency scan, installed-runtime verification, or proof of absence of vulnerabilities. Remaining dependency families and bundled copies still require assessment. Do not upgrade solely to resolve one of these non-matching advisories.
Locked package
Upstream advisory
Affected / fixed versions
Disposition
PDF.js 5.4.296
GHSA-wgrm-67xf-hhpq
<=4.1.392; patched 4.2.67
Locked version outside affected range
PDF.js 5.4.296
GHSA-hq66-cqwq-w95j
>=5.6.83 and <6.2.108; patched 6.2.108
Locked version outside affected range
protobufjs 7.6.6
GHSA-xq3m-2v4x-88gg
<=7.5.4 or 8.0.0; patched 7.5.5 / 8.0.1
Locked version outside affected range
protobufjs 7.6.6
GHSA-685m-2w69-288q
<=7.5.5 or 8.0.0–8.0.1; patched 7.5.6 / 8.0.2
Locked version outside affected range
protobufjs 7.6.6
GHSA-wcpc-wj8m-hjx6
<=7.6.0 or 8.0.0–8.4.0; patched 7.6.1 / 8.4.1
Locked version outside affected range
protobufjs 7.6.6
GHSA-f38q-mgvj-vph7
<=7.6.2 or 8.0.0–8.5.0; patched 7.6.3 / 8.6.0
Locked version outside affected range
protobufjs 7.6.6
GHSA-j3f2-48v5-ccww
7.5.0–7.6.4 or 8.0.0–8.6.5; patched 7.6.5 / 8.6.6
Locked version outside affected range
protobufjs 7.6.6
GHSA-jfj6-75fj-8934
8.2.0–8.6.4 only; patched 8.6.5
Locked version outside affected range
Locked-version evidence
. The protobufjs-cli portion of the schema-name advisory is separate; the row above describes protobufjs itself. Upstream PDF.js 2026 advisory lists a lower bound and patched version; the
reviewed advisory
 explicitly supplies the upper bound.
(From the remediation matrix:)
Source: 45e4168592b7


## Documents

### DOC01 · PDF text extraction omits explicit task/document teardown

*Priority: P2 · reliability / efficiency*

Source-confirmed lifecycle omission; provisional medium priority. Persistent worker/memory impact is a hypothesis pending measurement, not a proven cause of Hub stutter or a dependency CVE.
parsePdf creates a PDF.js loading task and immediately awaits its promise without retaining the task. It cleans individual pages only after successful extraction, then returns text and structured blocks without destroying the document/task. An exception also exits without a finally cleanup. By contrast, PdfOriginalView retains and destroys its loading task on effect cleanup. The extraction helper does not return a live document to its caller, so the caller cannot directly release that created task.
Candidate:
 Retain the loading task, protect extraction with try/finally and await task destruction on success and failure. Preserve extracted text, page metadata, warnings and the original error if cleanup also fails. Keep cleanup scoped to the task this extraction owns; do not globally terminate other viewers' workers or change dependency versions for this fix.
Reproduction not executed:
 Stub getDocument with a task whose destroy method is counted. Cover successful extraction, loading rejection, getPage rejection and getTextContent rejection. Current helper never invokes destruction; require exactly one teardown after the fix and unchanged successful output/error behavior. In the later authorized browser session, repeat benign PDF imports and measure active workers and retained memory after completion; distinguish source blobs intentionally archived from abandoned parser resources.
Evidence:
documentSources.ts:133–158
;
PdfOriginalView.tsx:12–26
;
upstream loading-task API
 describes destroy as aborting requests and destroying its worker. API reference is current documentation, not a runtime measurement of the locked build.
Preserve:
 Both inspected PDF paths bundle their worker locally and set isEvalSupported:false. The viewer renders one page at a time and cancels obsolete rendering. The source helper returns extracted data rather than exposing a live parser object. These are useful boundaries to retain.
The register now contains 52 finding/opportunity entries. The eight advisory exclusions are coverage evidence and are not counted as vulnerabilities. TAI remains last; comprehensive dependency coverage and live validation remain pending.
Checkpoint 7 — document and ZIP import boundaries
November 4, 2026, America/New_York. Baseline remains v6.8.6.3 commit 45e4168592b79b31de748a24f54a1759035a8e5e. Approximately 64% subjective source-review/report coverage. Read-only source inspection; no payloads, tests, application changes or live measurements.
(From the remediation matrix:)
Source: 45e4168592b7

### DOC02 · ZIP and DOCX extraction have no application-level expansion budget

*Priority: P2 · reliability / efficiency*

Source-supported resource-exhaustion risk and efficiency opportunity; provisional medium priority for owner-operated home use. Requires importing a file. No demonstrated crash, exploit, or measured resource threshold.
The active Projects handler passes selected files to extractFiles. ZIP input calls readZip before filtering entries; DOCX parsing also calls readZip before selecting the three text XML parts. readZip loads the complete archive, expands every DEFLATE entry through Response(stream).arrayBuffer(), and retains the resulting arrays. It has no configured per-entry or total expanded-byte limit, no explicit cancellation input, and no application entry-count budget beyond the format count field. Unsupported files and ignored folders are filtered only after their content has already been expanded for Projects. The inspected caller has no file-size admission check.
Therefore a highly compressible import can allocate much more memory than its input size suggests; image-heavy Word documents also expand media that text extraction does not need. Async decompression does not itself impose a memory budget. This is not evidence of filesystem traversal or code execution.
Candidate:
 Introduce caller-specific entry selection and explicit byte/count budgets before expansion, then enforce actual emitted bytes while reading the stream and cancel when exceeded. Do not trust ZIP size declarations alone. DOCX text extraction should select document.xml, footnotes.xml and endnotes.xml while preserving original bytes through the existing source-storage flow. Keep backup restoration policy separate: a blanket small cap could break legitimate owner archives. Surface a specific limit/error, never silently truncate a source and mark it complete.
Reproduction not executed:
 Use an isolated fixture with a deliberately small test budget, e.g. 64 KiB, and a benign repetitive entry expanding to 128 KiB. Verify bounded rejection without constructing a large bomb. Add an excluded binary entry and confirm it is not decompressed; test aggregate budgets across multiple entries and false declared sizes. Compare a small image-containing DOCX's extracted text before/after and verify original-file preservation. No fixture should run against owner data.
Evidence:
ProjectWorkspace.tsx:606–613
;
projectChat.ts:398–505
;
archiveExport.ts:559–612
;
documentSources.ts:116–130
.
(From the remediation matrix:)
Source: 45e4168592b7

### DOC03 · ZIP-wrapped documents bypass the direct-upload format handlers

*Priority: P2 · reliability / efficiency*

Source-confirmed import-parity defect; medium priority. User-visible/provider behavior has not been reproduced live.
The accepted-extension list includes PDF, DOCX and images. Direct uploads invoke parsePdf/parseDocx or encode an image data URI and retain original-source metadata. The ZIP branch accepts those same extensions, excludes only nested ZIPs, and applies TextDecoder to every accepted entry. It then creates a ProjectFile without rawKey, structuredKey or processingState. Thus the same document follows materially different parsing and provenance rules depending on whether it arrived in a ZIP. A PDF/DOCX may appear imported while its text field contains decoded container bytes instead of extracted prose. ZIP images likewise lack the direct-upload data-URI representation; exact downstream failure is unverified.
Candidate:
 Route accepted ZIP entries through the existing format-specific import logic while preserving the archive-relative name and provenance. Apply DOC02 budgets and do not enable unrestricted recursive ZIP expansion. If sharing the handler is deferred, explicitly reject unsupported binary entries inside ZIPs rather than presenting their decoded bytes as usable content.
Reproduction not executed:
 Import a small text-bearing PDF, a DOCX and a PNG individually, then import identical bytes inside one ZIP alongside a text file. Compare extracted text, image representation, original-byte availability, structured metadata and source status. After a fix, each should use equivalent content handling, with the archive path retained. No cloud request is needed.
Evidence:
projectChat.ts:337–353 (accepted formats)
;
408–470 (direct handlers)
;
475–505 (ZIP branch)
.
Existing strengths to preserve: per-file import errors are surfaced by the direct handlers, original PDF/DOCX bytes are retained on successful imports, archive-relative names preserve provenance, and nested ZIP entries are skipped. New findings concern expansion and parsing before model use, not a request to raise context caps. The register now contains 54 entries; findings are not all security vulnerabilities.
Checkpoint 8 — restore execution and reported outcomes
November 4, 2026, America/New_York. Source baseline unchanged: in-progress v6.8.6.3 / 45e4168592b79b31de748a24f54a1759035a8e5e. Approximately 65% subjective source-review/report coverage; live validation unstarted. No repository changes, backup imports, injected failures or tests executed.
(From the remediation matrix:)
Source: 45e4168592b7

### DOC04 · Revision selection does not govern all document preview modes

*Priority: P2 · reliability / efficiency*

Source-confirmed conditional display mismatch; medium reliability priority; live reproduction not run.
Finding:
 PreviewPane computes currentText from the revision selector and uses it for Text mode and extracted-text download. However, when a structured source exists, Rendered mode displays StructuredBody(source=structured), loaded by fileId and independent of revision. Original uses the preserved import blob, also independent of revision. The revision dropdown remains visible in those modes. For an imported document with revised text, selecting v-1 can leave the structured body or original import unchanged while the selected revision and downloaded extracted text differ. Ordinary unstructured Body rendering does respect revision. This is not evidence of source corruption, and the original import should remain immutable.
Evidence:
PreviewPane.tsx
: Body revision lookup; structured/original loading effect keyed by openedAt and target; currentText assignment; revision select; extracted-text download; final viewMode branches.
DocxOriginalView.tsx
 receives the original blob and title only.
Impact:
 An owner checking model edits can mistake an unchanged original or stored extraction for the selected historical revision. This undermines the preview's verification role. It does not establish that every document has revisions, or that model context uses the wrong version.
Smallest candidate:
 Explicitly label Original as the imported source and make its independence from text revisions visible. For historical revisions, display the selected revision's text instead of a structured source with no matching revision provenance, with an explanatory label. Preserve current structured viewing where provenance matches; do not reparse or regenerate originals on every selection. A later revision-aware structured cache is optional, not needed for the narrow fix.
Deterministic reproduction plan, not executed:
 In an isolated component fixture supply a file target with current text CURRENT, a prior revision PRIOR, structured blocks containing IMPORTED, and an original blob containing IMPORTED. Select v-1 and compare Text, Rendered, Original, and extracted-text download. Verify every mode either shows PRIOR or explicitly identifies why it shows the preserved import instead. Include an unstructured Markdown control and current-version view; preserve original download bytes. No cloud calls or production writes required.
Additional bounded inspection:
 DOCX rendering checks cancellation before renderAsync and suppresses late errors, but does not isolate a started asynchronous renderer from cleanup. Deferred-render mutation remains an investigation candidate, not an additional confirmed finding: upstream implementation retrieval failed, and the normal parent resets modes on target changes. No resource-leak or visible race claim added.
Register total: 61 findings/opportunities. Prior 60 entries preserved. No application changes or executable checks performed.
Checkpoint 13 — Deep Work locator and freshness consistency
November 4, 2026. In-progress v6.8.6.3 baseline 45e4168592b79b31de748a24f54a1759035a8e5e. Approximately 70% subjective source-review/report progress, not measured file coverage. No application tests, paid calls or live Mac checks.
(From the remediation matrix:)
Source: 45e4168592b7

### DOC05 · Prepared line locators lose original blank-line offsets

*Priority: P2 · reliability / efficiency*

Source-confirmed algorithm mismatch; medium retrieval reliability priority; reproduction pending.
Finding:
 buildDeepWorkIndex trims the source, splits paragraphs on two or more newlines and advances the line counter as if separators were always two newlines. Leading blank lines and longer separators therefore disappear from locator accounting. searchSourceIndexes publishes these stored ranges, while read_file slices the actual file text by newline. A valid hash does not correct the locator. Raw fallback search uses actual source lines and does not share this particular mismatch.
Evidence:
documentSources.ts:179–205
, prepared index construction; same file searchSourceIndexes and searchPreparedProjectSources publish locators.
projectChat.ts:664–669
, exact reads;
projectModel.ts:312–327
, raw search.
Impact:
 Following a prepared search hit can read blank lines or the wrong passage, leading to missed evidence or additional tool calls. Actual model behavior and cloud cost not measured. This is not deletion, authorization bypass or proof of incorrect final answers.
Smallest candidate:
 Derive locator offsets from the original source line map, preserving separator lengths and leading-line offsets even if chunk text is normalized for search. Preserve exact-read authority and current fallback. Version locator construction so old indexes are rebuilt locally or use raw fallback until replaced; a matching content hash alone cannot identify an old malformed locator.
Reproduction plan, not run:
 Supply a file whose first line is 6,000 A characters, followed by five newline characters and TARGET. Use general/default 6,000-character chunks and a supplied correct source hash to isolate locator behavior. Source tracing predicts TARGET on actual line 6 but the second chunk reports lines 3–4. Search TARGET, then read exactly that reported range; assert it contains TARGET after the candidate fix. Repeat with leading blank lines, ordinary two-newline paragraphs, CRLF and multiple chunks. Use isolated persistence, no production data.
(From the remediation matrix:)
Source: 45e4168592b7

### DOC06 · Fresh prepared index can fail its own whitespace-sensitive hash check

*Priority: P3 · scheduled opportunity*

Source-confirmed conditional mismatch; low-to-medium efficiency priority; runtime frequency unknown.
Finding:
 When sourceHash is absent, buildDeepWorkIndex hashes normalized text after trim(), whereas loadValidPreparedIndex hashes file.text without trimming. Leading/trailing whitespace therefore produces different hash inputs for an unchanged source. New model-created files omit sourceHash; edits explicitly clear it. The guarded raw-search fallback preserves search availability, but preparation may be immediately rejected as stale.
Evidence:
documentSources.ts buildDeepWorkIndex
, normalized text and sourceHash assignment; same file loadValidPreparedIndex liveHash comparison.
projectChat.ts:768–789
, new files and edited-file hash invalidation.
Smallest candidate:
 Use the same canonical source-hashing function on untrimmed live text at both construction and validation. Keep chunk normalization separate from source identity. Do not disable freshness checks. Previously mismatched indexes may fall back safely and rebuild locally on demand.
Reproduction plan, not run:
 With isolated IndexedDB, prepare a file with no sourceHash and text consisting of a leading newline, TARGET and a trailing newline. Immediately call loadValidPreparedIndex with the unchanged file. Source tracing predicts stale-index; corrected behavior must accept it. Then change TARGET and require rejection. Include supplied-hash and no-whitespace controls, CRLF and Unicode normalization. No network calls needed.
Impact limits:
 This is unnecessary local preparation/fallback and misleading freshness status, not evidence of stale content being accepted. Additional provider requests or dollar impact remain unmeasured.
Preserve these strengths:
 Model-file updates invalidate sourceHash; retrieval rejects mismatched hashes and discloses raw fallback; raw reads remain exact and scoped. These are sound foundations requiring narrow consistency repairs.
DOC04 clarification:
 The shared model-write path already marks previously structured documents stale and supplies a warning that the original is unchanged (projectChat.ts:787–789); PreviewPane displays processingWarning. This mitigates some confusion but does not make Rendered/Original follow the selected revision or give historical structured content matching provenance. Do not characterize all edited-document previews as warning-free.
Register total: 63 findings/opportunities, prior 61 preserved. Continued source-lifecycle review is not a complete dependency or TAI assessment. No repository changes.
Checkpoint 14 — TAI sub-review begins; baseline and action truth
November 4, 2026, America/New_York. Owner explicitly brings TAI forward because v6.8.6.3 is expected to remain frozen during the audit. TAI source now pinned to
6560822421b9def1573e3af207765870d0b007ca
 on claude/elegant-bell-w7ohxz, five commits ahead of 45e4168. Earlier findings retain their source identities; no blanket revalidation claimed. Build records say Stage 3 candidate, owner final smoke pending, Gate H not started. This is not qualification.
Approximately 71% subjective source-review/report progress. TAI is no longer deferred to last; remaining non-TAI coverage is retained. Full November 2 planning handoff read. The newly mentioned v6.8.6.4 proposal was not attached visibly and was not located by version/title searches; the older Knowing roadmap is provisional context, not a substitute for that proposal.
New revision update:
 Original path corrected in source; runtime validation pending.
Read the superseding disposition.
(From the remediation matrix:)
Source: 45e4168592b7


## TAI context and recall

### TAI06 · Hybrid summary claims coverage of conversation text never sent to Apple

*Priority: P1 · early risk reduction*

Source-confirmed context packing defect; conditional on long older history and a nonempty completed summary. High priority for reliable extended planning. No observed owner incident or model-quality measurement; not transcript deletion or a demonstrated security exploit.
Finding:
 The hybrid constructs an older-history transcript and records every older turn ID as covered when summarization succeeds. AppleBrain silently slices that transcript to its first 20,000 JavaScript string code units. On a later eligible reuse, the hybrid replaces every recorded older turn with that summary, preserving only uncovered turns and the six most recent turns. Content beyond the slice can therefore disappear from the history supplied to Qwen even though Apple never received it. A cutoff inside a turn also falsely credits coverage of the remainder. Loss occurs at context construction; whether a separate memory source repeats the missing fact or a model answer is affected is unverified. The saved transcript is not shown to be deleted.
Evidence map:
appleBrain.ts:100–105
 truncates the summarizer input and returns only summary/ms;
hybridBrain.ts:249–256
 assigns all older IDs to the returned summary;
hybridBrain.ts:228–247
 tests ID-prefix coverage and replaces covered history;
hybridBrain.ts:201
 supplies the assisted context to Qwen. The existing characters-saved estimate counts removed content, so it does not establish faithful coverage.
Smallest safe candidate:
 Initially refuse to cache a summary as fully covering an older transcript that exceeds the summarizer input limit; preserve the existing full-history fallback. This prevents this particular false-coverage defect but does not certify downstream context budgets. A fuller optimization should pack complete turns under an explicit budget, return exact covered IDs (and content revisions), and retain every uncovered turn. Do not merely raise the character limit or add more synchronous summaries. Preserve background execution and reuse; chunked/incremental summaries can follow only with resource and fidelity checks.
Reproduction plan, not run:
 Use an isolated hybrid with the real AppleBrain wrapper backed by a fake native invoke, a fake router choosing Qwen, and a Qwen spy capturing received history. Supply at least eight history turns: make the first older turn longer than 20,000 characters, put a unique decision sentinel in the second older turn, and append six recent turns. Capture the native summarization prompt and return a nonempty summary containing only supplied facts. Await the background promise, then respond again with the same eligible history. Current source predicts the sentinel is absent from both the summarizer prompt and reused Qwen history. Correct behavior must retain the sentinel's original turn or prove actual summary coverage. Repeat with a cutoff inside one turn, short history, empty/failed summary, and new uncovered turns. Assert that the first turn never waits for the background summary. No provider call or personal data is needed.
Acceptance:
 Never report a turn as summarized unless its entire relevant content was included. Expose truncated/uncovered coverage in receipts; distinguish context reduction from faithful retention. If later chunking is used, test cancellation and bounded background work separately.
Positive architecture evidence:
 Hybrid compaction is already background work rather than an awaited model call on the response path; cached summaries are reused and a small uncovered tail is retained. This is a real improvement over the earlier planning concern about blocking summary work, and should be preserved. Apple summarize also has an explicit 15-second native deadline. These facts do not establish end-to-end first-audio latency or complete timeout coverage.
Register total: 72 findings/opportunities; all prior 71 preserved. Next focus: local routing/senses and native response-path dependencies, then remaining AFM/Intents and Hands feasibility. No application edits, executable reproductions, paid calls or live Mac access.
Checkpoint 21 — Qwen context packing after hybrid compaction
November 5, 2026. Baseline remains 6560822421b9def1573e3af207765870d0b007ca, v6.8.6.3. Approximately 78% subjective source-review/report progress; not test coverage. Live validation pending.
(From the remediation matrix:)
Source: 6560822421b9

### TAI07 · Downstream history trimming can evict the hybrid summary first

*Priority: P2 · reliability / efficiency*

Confirmed source interaction / optimization gap. Medium priority for long-session continuity. Conditional budget overflow; no live answer degradation or wasted milliseconds measured. Separate from TAI06's false summary coverage.
Finding:
 The hybrid prepends its cached summary as a synthetic user turn (assist-summary), ahead of uncovered and recent turns, and records reused=true plus estimated savings. Qwen subsequently removes oldest history until its 12,000-character budget is met. The summary is therefore the first eviction candidate even when it faithfully represents older decisions. A summary can be prepared and reused upstream but absent from the actual request. This is an interaction between reasonable individual optimizations: cheap background compaction and a conservative prefill budget. It does not mean the budget is itself a defect, every summary is discarded, or no memory exists elsewhere.
Evidence:
hybridBrain.ts:241–247
 creates and prepends the summary and emits reuse metrics.
qwenResponder.ts:18–22
 defines the 12,000-character budget;
lines 163–185
 pack history, evict its first messages, and record the remaining IDs.
locai-qwen-worker.py:319–336
 performs a second, actual-token budget pass and can again evict oldest history.
lines 355–361
 report worker dropped-message counts.
Smallest candidate:
 Coordinate summary retention with the existing history packer: reserve a small bounded allowance for a valid summary, then fit complete recent conversation groups into the remaining budget. Keep the total budget and current-turn/system safeguards. Preserve conversation data at its existing authority level; do not move arbitrary summary text into privileged instructions merely to prevent eviction. Reconcile the worker's token-based trimming too, rather than fixing only the browser stage. If the summary cannot fit safely, mark it omitted and retain an explicit continuity limitation.
Receipt improvement:
 Distinguish summary prepared, selected by hybrid, sent by browser, and retained after worker packing. Existing clientDroppedMessages, historyBudgetDropped, history.turnIds and worker droppedMessages are valuable evidence. Browser history IDs describe the request sent, not necessarily the final worker prompt; no claim that current receipts falsify their declared meaning. Add final retained coverage or derive it from the defined eviction policy, bound to the same request and summary source IDs.
Reproduction plan, not run:
 Give the hybrid a valid cached summary containing a unique older-decision marker. Append six recent finalized turns totaling more than 12,000 characters, none containing that marker. Use fake local readiness and a fetch spy to capture Qwen's generate request; emit a valid fixture stream without loading a model. Current source predicts reused=true upstream but no assist-summary ID or marker in the submitted messages. Compare with a short-history control that retains the summary. Candidate must preserve a bounded summary while retaining complete recent groups and keeping the configured budget. Separately inject a deterministic tokenizer/template into the worker prompt packer and force token overflow with a large system/current turn: verify actual retained coverage, output-token reservation, and explicit refusal when mandatory content alone cannot fit. Test failure/empty-summary fallback and interruption annotations. No cloud or native Mac inference needed.
Baseline strengths confirmed:
 Qwen has a 16,384-token worker context budget, reserves requested output and image tokens, and refuses oversized mandatory content rather than silently slicing the current request. Browser history trimming is explicitly measured. These controls should remain. The 12,000-character history allowance is a latency policy distinct from the model's token capacity; four characters per token is only an estimate.
Recovery limitation:
 The inspected Qwen conductor offers bounded application-directed retrieval and explicitly keeps tools off inside the model. This inspected path does not provide an automatic transcript reread after packing drops history. Separate recalled memory may overlap with omitted facts; complete recovery across other layers remains unverified. Do not present a larger context window alone as the solution.
Owner workflow implication:
 For sustained spoken build planning, preserve a small versioned ledger of decisions, open questions and pending clarifications, plus a recent-turn window and scoped retrieval of supporting detail. This is a recommendation, not a claim of implemented functionality or parity with user-named companion products. Validate decision recall and correction handling alongside time-to-first-audio before expanding context budgets.
Register total: 73 findings/opportunities, all previous 72 preserved. No application changes, runtime reproductions, paid calls or live environment checks. Next: local routing/senses latency and native model session continuity.
Checkpoint 22 — Native Apple conversation compaction
November 5, 2026. Pinned v6.8.6.3 baseline 6560822421b9def1573e3af207765870d0b007ca. Approximately 79% subjective source-review/report progress; no live validation or qualification claim.
(From the remediation matrix:)
Source: 6560822421b9

### TAI08 · Repeated Apple compaction omits the previous conversation summary

*Priority: P1 · early risk reduction*

Source-confirmed continuity defect, conditional on repeated native context overflow. High priority for sustained planning. No live reproduction, measured overflow frequency or demonstrated owner incident.
Finding:
 Native Apple compaction builds its input only from conv.turns.suffix(20), taking the first 600 Swift characters of each message. It stores the resulting summary, opens a new session with the original instructions plus that summary, and clears conv.turns. On a later overflow, the next summarizer sees only messages collected since the reset: conv.summary is not included and conv.instructions remains the original instructions. The replacement session consequently loses the earlier summary unless later messages independently repeat its contents. This is distinct from hybrid-to-Qwen compaction (TAI06/07): Apple-only and Apple-routed native sessions have their own compaction path.
Additional coverage limit:
 Even the first summary sees only the last 20 message entries (normally ten owner/assistant exchanges) and only each entry's first 600 characters. Owner entries contain the assembled prompt, including date, host-read evidence and recalled memory before the actual owner text. Those prefixes can consume the 600-character allowance. This is a source-visible omission risk, not a claim that every prompt has a long prefix. The separately persisted application transcript is not shown to be deleted.
Evidence map:
AppleConversation state
 retains original instructions, turns and a separate summary;
respond overflow and history bookkeeping
 compacts/retries and records assembled prompts;
native compact implementation
 selects the suffix/prefix, creates a stateless summarizer, replaces the session and clears turns.
AppleBrain respond payload
 places contextual material before the owner's text.
Smallest candidate:
 Include the existing summary as explicitly labeled prior conversation data when producing its successor, with a bounded allocation for new material. Keep the old session/summary until successor generation and replacement succeed. Record source coverage and omitted ranges; do not claim a faithful complete summary from arbitrary per-message prefixes. Separate owner utterances from injected evidence in compaction bookkeeping so long date/memory/tool context cannot crowd out the actual request. Preserve existing tool permissions, guardrail mode and overflow retry bound. Previous model text must not gain authority merely because it is summarized.
Reproduction plan, not run:
 In an isolated native test harness with a deterministic summarizer/session factory, seed turns with an early decision marker, compact once and assert marker coverage in the summary. Append different recent turns without the marker, compact a second time, and inspect the next summarizer input and replacement-session context. Current source predicts the earlier summary is absent from both inputs to the second replacement, apart from accidental repetition in new turns. Candidate must carry its lineage forward. Separately place an owner decision after a 600-character injected prefix and verify explicit retention or omission reporting; add a marker outside the last 20 entries. Controls: one compaction, empty history, failed/cancelled summary, very large previous summary, tool declarations and guardrail settings unchanged. No actual Apple inference is required for deterministic dataflow checks; later owner-Mac checks should measure summary fidelity and latency.
Acceptance:
 Two consecutive compactions preserve still-applicable decisions and unresolved questions, with correction/supersession handled explicitly. Coverage receipts distinguish summarized content, excluded content and model-quality uncertainty. Measure continuity and response latency together; avoid repeatedly passing full transcripts through a small model.
Positive evidence:
 The native handler recognizes context overflow separately, records overflowEvents/compacted, attempts compaction and one retry, and reports failure if overflow persists. Tool declarations and guardrail selection are preserved across that reset. These controls are useful and should remain.
Next boundary to finish:
 AppleBrain reopens its native session when persona/tool hashes change, and the inspected respond payload does not directly serialize context.history. Cross-model routing and reopening continuity need a separate bounded trace; no additional finding or claimed runtime failure is recorded for them here.
Register total: 74 findings/opportunities; all earlier 73 preserved. No repository changes, executable reproductions, paid calls or live Mac probes. Remaining work includes routing/session continuity, AFM/Intents and Hands feasibility, dependencies, cost validation and final prioritization.
Checkpoint 23 — Expanded TAI continuity, latency and evidence review
November 5, 2026. Pinned v6.8.6.3 baseline 6560822421b9def1573e3af207765870d0b007ca. Incremental saves requested by owner; initial tranche approximately 81% subjective source-review/report progress. Live validation unstarted. No application changes.
(From the remediation matrix:)
Source: 6560822421b9

### TAI09 · Apple session context is not synchronized with the shared conversation

*Priority: P1 · early risk reduction*

Source-confirmed context handoff gap; high priority for natural mixed-model follow-ups. Actual model-answer degradation and setup latency unmeasured.
Finding:
 AppleBrain.respond accepts shared context but sends only the current owner text, date/scope, host-read evidence and compact recalled memory to its native session. It does not serialize context.history. The native session accumulates only requests routed to Apple. Turns answered by Qwen, cloud or host-only wrappers are therefore not automatically represented there. Separately, a persona/tool hash change closes Apple's session and opens a new one without a conversation handoff. Both paths can leave the visible shared conversation ahead of Apple's actual conversational context. Long-term memory may supply overlapping facts; this is not a claim that Apple always has no context.
Evidence:
host.ts
 constructs separate hybrid brains and shared memory wrappers;
hybridBrain.ts:187–205
 routes individual answers;
appleBrain.ts:155–169
 builds native respond payload, and
open
 replaces sessions on changed persona/tool identity;
native open
 creates a new AppleConversation and
successful respond
 appends only its own prompt/reply.
withMemory
 recalls stored memories; it does not synchronize all conversation turns.
Smallest candidate:
 Track which shared turn IDs each native session actually represents. Before handing a context-dependent follow-up to Apple, provide a bounded handoff containing missing relevant turns or keep the turn on the model that has the necessary context. On required session reopen, seed a bounded continuity record and record the reset reason. Do not retain revoked tools just to avoid reopening. Avoid replaying the entire transcript or injecting old model text as privileged instructions; retain current policy and distinguish heard from merely generated text.
Reproduction plan, not run:
 Use a fake router to send an arbitrary decision marker and response through Qwen, then route a follow-up to Apple with the full shared history but no recalled memory. Capture native open/respond payloads: current source omits the Qwen-only marker. Next give Apple a marker, change a persona or tool hash, and capture close/open/respond; current source does not restore the prior conversation. Controls: consecutive Apple turns without a reset, explicit memory overlap, cancelled Qwen output, host-only responses, revoked capability, and duplicate handoff suppression. Candidate must provide relevant missing context or choose an informed route, with bounded input and honest coverage receipts. These are dataflow assertions, not a guarantee of model recall accuracy.
Checked safeguard — tool limit:
 The TypeScript Apple callback checks completed receipt count, which alone would be a weak concurrency limit. However,
AppleToolBroker.call
 increments its per-session call reservation under NSLock before emitting a request and refuses calls after four. resolve removes the pending entry under the lock before resuming it, enforcing single completion. Under a normal single active turn, this blocks the suspected parallel-call overrun. No bypass finding added. Overlapping native respond calls and lifecycle races are not certified by this check.
Routing baseline:
router.ts
 has deterministic short-turn routing, an eight-second typed-decision deadline and cached rules. Its classifier receives the current text alone; a short follow-up is not automatically evidence that the required conversation context exists in the selected model. Preserve simple-turn speed while adding context-aware handoff checks.
Checkpoint 23, tranche B — Optional prerequisites on the reply path
(From the remediation matrix:)
Source: 6560822421b9

### TAI10 · Memory recall waits behind indexing and serial Activity enrichment

*Priority: P2 · reliability / efficiency*

Source-confirmed latency/cancellation coupling; high optimization priority for a responsive local assistant. No measured stall duration or owner incident attributed to this path.
Finding:
 Every non-simple local turn passing withMemory awaits governed recall before the responder. The memory store's search awaits its current indexing promise before embedding the query. scheduleIndex chains embedding work, so an interactive question can wait behind a bulk import or backlog. Recalled verified actions then cause up to four sequential Activity entry reads and at most one list read. The browser memory/activity fetch clients accept neither a turn abort signal nor an explicit request deadline. Catching errors gives a fallback only after the operation settles; it does not bound a stalled request. The dispatcher awaits the binding, so its cancellation check alone does not interrupt these underlying reads.
Evidence:
memory.mjs:156–186
 batches and chains indexing and waits for it in search;
withMemory.ts:25–57
 serially enriches records, and lines 61–76 await recall;
memory/client.ts
 and
activity/client.ts
 show fetch options without cancellation/deadline. Simple deterministic turns bypass recall, an existing mitigation.
Smallest candidate:
 Give interactive recall an explicit bounded budget and propagate cancellation to its transports. While indexing is busy, return labeled keyword results or results from a valid ready index rather than waiting for all background work. Preserve freshness/deletion checks; do not silently use incompatible vectors. Batch Activity enrichment or fetch at bounded concurrency while preserving output order and provenance. If authoritative action verification is unavailable, say unavailable rather than presenting stale success as current verification. A timed-out optional recall may be omitted with a receipt, while a cancelled turn must stop rather than proceed to generation.
Reproduction plan, not run:
 Inject an embedder whose indexing batch waits on a barrier; schedule index and issue search. Current source search cannot reach query embedding until the barrier releases. At the browser wrapper, inject a never-settling search and abort the turn; assert whether responder completion and transport cancellation occur. Repeat with four delayed verified-action reads to measure ordering, without actual inference. Candidate must bound recall wait, abort obsolete reads, label fallback basis and avoid claiming missing verification. Controls: simple greeting bypass, empty results, keyword-only backend, deleted/updated memory during indexing, and indexing failure.
(From the remediation matrix:)
Source: 6560822421b9


## Plan, source policy and Shelf

### PLAN01 · Personal-data policy needs to survive derivation and reuse

High-priority design gap, not an observed leak.
Evidence:
 R1 §2 per-sense cloud switches and zero-egress; Gate C Mail cache; Gate E trip records and combined briefs; Gate F cloud escalation. Raw sense content is restricted, but the plan does not spell out equivalent policy for derived trip fields, summaries, conversation history, attachments and retrieved excerpts after the original read.
Candidate:
 Carry source identities and applicable cloud restrictions with derived content. Enforce them when assembling every outbound prompt, including history, cached summaries and Hub handoffs. Mixed-source output keeps all applicable restrictions; summarization does not remove them. Specify revocation behavior separately for future reads, caches/indexes, retained records and export eligibility. Preserve owner records unless an explicit retention choice requires deletion; prevent stale in-flight reads from repopulating a revoked cache. Clarify that local Mail access describes TAI's data path, not proof that Mail's own account synchronization is offline.
Acceptance/reproduction plan, not executed:
 Fake private Mail marker → trip → brief → later cloud turn and Hub handoff. With Mail-cloud off, inspect intercepted outbound payloads and require the marker and prohibited derived details absent. Repeat after consent revocation, restart and pending cache refresh; test explicitly approved sharing separately. No real inbox or provider call required.
(From the remediation matrix:)
G · gate new capability
Source: Proposal / documentation
Knowing R1 proposal
; planning evidence, not shipped functionality.

### PLAN02 · Shelf folder consent lacks a precise indexing and retrieval boundary

High-priority design gap before repository-folder indexing; no secret ingestion observed.
Evidence:
 OD-5 book and repository folders; Gate F per-folder consent, change detection, backend selection and whole-work passes. No explicit exclusions, symlink containment, byte limits, deleted-source behavior or index-version migration contract is stated.
Candidate:
 Preview the inclusion manifest before first indexing; exclude credentials, environment files, dependency/build caches and irrelevant historical evidence by default, with deliberate overrides. Validate canonical-path containment including symlinks; bound individual files, total corpus and expansion. Bind chunks and vectors to source hash, backend/model identity and index format version. Propagate deletion, moves and revocation into search immediately and clean retained derivatives under an explicit policy. Preserve DOC05/DOC06 locator/hash repairs when reusing existing machinery. A citation must resolve to the indexed revision and support the claim; citation presence alone is insufficient.
Acceptance plan, not executed:
 Isolated folder includes a normal manuscript, fake secret marker, symlink outside consent, changed file, deleted file and stale vector. Assert only authorized current content is retrieved; citations resolve to the actual indexed text; switching embedding backend cannot reuse incompatible vectors. Exercise oversized content with small fixture limits rather than resource-exhaustion payloads.
(From the remediation matrix:)
G · gate new capability
Source: Proposal / documentation
Knowing R1 proposal
; planning evidence, not shipped functionality.

### PLAN03 · Multi-pass Shelf jobs have no stated foreground responsiveness contract

Medium-to-high design/efficiency gap on the owner's 16 GB mini; contention impact unmeasured.
Evidence:
 Gate F local whole-work jobs inside Qwen context, progress and indexing-on-change; §8 existing TTS debt. R1 bounds context but does not specify scheduling against active speech, cancellation, restart/resume or duplicate refresh work.
Candidate:
 Give live turns priority over background extraction, embedding and synthesis jobs. Bound concurrency and queue depth, checkpoint multi-pass work and yield at safe boundaries. Cancel or coalesce superseded indexing work. Reuse existing worker cancellation/readiness infrastructure where supported; do not introduce a second worker pool by default. Record phase-level timings and memory pressure alongside actual chosen voice, using owner-measured budgets.
Acceptance plan, not executed:
 Compare warm/cold voice and first-response latency idle versus during indexing and a whole-book summary. Exercise Stop, rapid source edits, interruption and restart; check no duplicate completed work or hidden cloud fallback. Use measured p50/p95 and per-sentence voice receipts, not fabricated timing fixtures. Live Mac measurement is required for performance conclusions.
Contract amendments and sequence
Fix contradictions before kickoff:
 Gate B enumerates six concrete intents (Take and Stop are separate) but says all four; macOS 26 Siri is expected in OD-1 and smoke but Done when says on 27. Gate D requires never guessing AM/PM yet its acceptance phrase says Friday at 9: that must clarify, or the fixture must say 9 AM. Appendix B names a different plan filename. These are spec defects, not runtime findings.
Native conversation:
 Require a draft to persist through follow-ups: “remind me Friday at nine” → “morning or evening?” → “morning” → review, with cancel, correction and unrelated-turn handling. Define session/origin binding and expiry. For build-planning riffs, require pause tolerance and a persistent ledger without forcing Scribe mode; that workflow is not delivered by R1 as written.
App Intents spike:
 Keep it bounded and independently deferrable. Treat experimental hand-generated metadata as a separate optional investigation rather than automatic fallback work. A failure to publish intents should not prevent separately authorized readers and Shelf work. Toolchain and system registration claims require primary-source verification plus the planned owner probe.
Sequence:
 First resolve TAI01 and scope/egress contracts; then prove one complete reader-to-spoken-answer flow, plus the bounded intent spike. Add the remaining readers and supported creates, then trips and the foreground-safe Shelf. Parallel design is fine; do not make every useful capability wait for Apple metadata packaging.
Trips:
 Add source freshness, cancellation/reschedule, one-way and multi-leg journeys, missing arrival dates/zones, DST and owner corrections to validation. The leave-home time is not necessarily parking entry time: label it a conservative estimate, collect owner parking/transfer buffers and require exact window approval before any later purchase.
Scope honesty:
 R1 does not itself deliver parking booking, desktop computer use, natural Hub/Roundtable delegation, or full conversational build planning. Its utility is foundational. Keep these north-star scenarios in cross-build acceptance rather than imply App Intents alone solves them.
Register total: 67 findings/opportunities, including three proposed-design gaps; prior 64 retained. Progress does not imply percentage of tests passed. No application modifications or executable checks.
Checkpoint 16 — Trigger approval and pause lifecycle
November 5, 2026. Owner holds v6.8.6.4 until audit reconciliation. TAI baseline remains 6560822421b9def1573e3af207765870d0b007ca. Approximately 74% subjective source-review/report progress. Live validation unstarted.
New revision update:
 Original path corrected in source; runtime validation pending.
Read the superseding disposition.
(From the remediation matrix:)
G · gate new capability
Source: Proposal / documentation
Knowing R1 proposal
; planning evidence, not shipped functionality.


## Context packing (J)

### J05 · Cross-chat pagination cannot recover a long message's remainder

*Priority: P2 · reliability / efficiency*

Source-supported in preceding checkpoints on pinned v6.8.6.2; deterministic reproduction and newer-build recheck pending.
A message exceeding the approximately 60000-character response cap is truncated and the continuation advances to the next message. Parameters have no within-message offset. Repeating that message returns the same beginning. Stored text is not deleted.
Candidate:
 Add bounded within-message continuation and finish that message before advancing. Preserve existing message-range behavior.
Validation not yet executed:
 Put a unique instruction near the end of an 80000-character synthetic message. Follow all offered continuations; demonstrate current omission and require full recoverability after correction.
Evidence:
src/utils/projectModel.ts:332
;
src/utils/projectModel.ts:408
.
(From the remediation matrix:)
Source: d7af9b9da1c6

### J06 · Oversized single file line exceeds the reader's cap

*Priority: P2 · reliability / efficiency*

Source-supported in preceding checkpoints on pinned v6.8.6.2; deterministic reproduction and newer-build recheck pending.
The file reader stops at line boundaries but forces at least one line into the result. A first line exceeding 60000 characters is therefore returned whole. Provider-side rejection, truncation and extra billing remain unverified.
Candidate:
 Retain line pagination for ordinary text; add bounded within-line continuation for oversized lines without silently discarding their remainder.
Validation not yet executed:
 Read a synthetic 200000-character single-line file. Compare body length with the declared cap; after correction require bounded chunks that reconstruct the entire line.
Evidence:
src/utils/projectChat.ts:672
;
src/utils/projectChat.ts:697
.
(From the remediation matrix:)
Source: d7af9b9da1c6

### J07 · Older current-chat history has no recovery through the conversation reader

*Priority: P2 · reliability / efficiency*

Source-supported in preceding checkpoints on pinned v6.8.6.2; deterministic reproduction and newer-build recheck pending.
Projects defaults to Recent: the last 24 messages including the new user message. Older constraints may be absent. read_project_chat refuses the current chat, so that tool cannot recover them. The UI discloses the limit and offers Everything; the cap itself is not hidden. Other supplied context may independently retain a constraint.
Candidate:
 Allow bounded retrieval of older current-chat messages consistent with history-access settings and disclose the supplied range to the model. Do not automatically replay full history.
Validation not yet executed:
 Create more than 24 messages with a unique constraint first. Inspect the Recent request and request message one via the current chat ID. Require correct scoped retrieval after correction.
Evidence:
src/components/ProjectWorkspace.tsx:1073
;
src/utils/projectModel.ts:392
.
(From the remediation matrix:)
Source: d7af9b9da1c6

### J08 · Pinned source manifest contradicts packing completeness

*Priority: P2 · reliability / efficiency*

Source-supported in preceding checkpoints on pinned v6.8.6.2; deterministic reproduction and newer-build recheck pending.
Pinned bodies are capped at 20000 characters per file and a combined 120000-character packing budget. The packer states truncation/omission, but the later manifest labels every pinned file as having its full body included above. No model misunderstanding has been reproduced.
Candidate:
 Smallest fix: qualify the pinned label by the packing limits and refer to completeness notices. Later derive full/partial/omitted status from the packer itself.
Validation not yet executed:
 Inspect a prompt with one pinned 80000-character file, then one with enough pins to exhaust the combined budget. Require no full-body claim for truncated or omitted sources.
Evidence:
src/utils/projectChat.ts:943
;
src/utils/projectModel.ts:238
.
Approval and memory additions — checkpoint 3
(From the remediation matrix:)
Source: d7af9b9da1c6


## Telemetry clear/drain

### D03 · TAI telemetry retention and clear-all omit raw-text routing decisions

*Priority: P1 · early risk reduction*

Source-confirmed local data-lifecycle gap. High priority before adding sensitive personal context. No external disclosure or unauthorized read demonstrated.
Finding:
 The router records inputs.text in its decision record. The telemetry store persists decisions in a separate SQLite table. prune deletes aged turns and probe benchmarks only; clear('all') deletes bench, turns and fingerprints only. Decisions and rule_changes survive both routines. Therefore deleting turn telemetry does not remove the separate routing copy of the same owner text, and the configured retention period does not cover that table. This is distinct from the shared request-trace retention finding D02. The owner explicitly chose local prompt retention; that choice does not establish that indefinite retention of an omitted table was intended.
Evidence:
router.ts finish record
 includes raw input text;
telemetry schema
 creates decisions/rule_changes;
prune
,
putDecisions
, and
clear
 establish the mismatch. No assertion about the exact UI label was independently verified.
Smallest candidate:
 Define and implement explicit retention/clear scope for decision transcripts, while preserving owner routing pins as settings. Separate raw diagnostic inputs from durable configuration/audit evidence where their lifetimes differ. Before any production deletion, preview affected counts, keep any owner-designated qualification evidence under its explicit policy, and reconcile pending browser queues so a clear cannot immediately repopulate old records. Do not delete the owner's evidence during this audit.
Reproduction plan, not run:
 Create a temporary telemetry store with a fake clock. Write a turn and matching routing decision containing a unique marker, age both beyond retention and invoke retention pruning; query both tables. Repeat with clear('all'). Current source removes the turn but retains the decision marker. Candidate follows the documented deletion scope, preserves selected routing settings, and handles queued resubmission. This tests logical record removal, not secure physical erasure of SQLite/WAL/backups.
(From the remediation matrix:)
Source: 6560822421b9

### D04 · Decision telemetry does not drain remaining batches after success

*Priority: P2 · reliability / efficiency*

Source-confirmed queue-delivery gap; medium evidence-integrity priority. Backlog-dependent, no measured missing production records.
Finding:
 queueDecisionRecord schedules a flush and caps pending records at 500. flushDecisions removes up to 100 and posts them. Failure restores the batch and schedules a retry, but success schedules no further drain when records remain. A burst or outage backlog over 100 can therefore remain in memory until another enqueue or explicit flush; a reload can lose it. The separate turn-record flusher does schedule remaining batches and is not subject to this exact defect. The decision queue also has no module-local pagehide flush; external callers were not exhaustively enumerated, so this finding is specifically the queue's missing autonomous drain guarantee.
Evidence:
telemetry/client.ts:101–115
 shows the decision queue and one-batch flush;
lines 27–45
 show the stronger turn-flush behavior. Server decision inserts upsert by ID, which can support idempotent resend.
Smallest candidate:
 Serialize decision flushing and schedule the next bounded batch whenever pending records remain after success. Preserve retry/backoff, make eviction counts visible, and give exports/checkpoint capture an explicit flush-completion or pending-count receipt. Do not promise unload durability from keepalive alone. Persistent outbox design is a separate decision if zero-loss evidence is required.
Reproduction plan, not run:
 With fake timers and a successful fake transport, queue 250 distinct decision records before the first timer fires. Run timers to quiescence. Current module sends 100 and leaves 150 pending. Candidate sends 100/100/50, with no duplicate IDs. Controls: a failed middle batch, new records during an in-flight request, concurrent explicit flushes, 500-record cap/eviction, and simulated page teardown. No native runtime or provider calls required.
Measurement interpretation:
 telemetry.summary's shareAssisted counts any nonempty assists array, including the hybrid's reused:false/zero-savings compaction records. Treat it as assist activity, not proven successful assistance or retained summary coverage, until its predicate/label is reconciled with TAI07. The estimatedQwenTimeSaved metric is explicitly labeled an estimate and compares unmatched control/Apple turn medians; that honest caveat should remain. It does not establish causal time saved. firstWordMs also prefers first audio but falls back to first model token, so benchmark comparisons must separate endpoints and voice modes. Sources: telemetry.mjs:44,89–114; hybridBrain.ts:237–246. These observations are recorded without inflating the finding count.
Checkpoint 23 synthesis and next validation packet
Assessment:
 TAI's architecture already has useful separation between model requests and governed execution, deterministic fast routes, local-only model transport, bounded native tool calls, shared memory and detailed receipts. The limiting pattern is coordination: model-specific conversation state, optional retrieval, background jobs and telemetry each obey local rules that do not yet compose into one consistent conversational contract. Preserve the dispatcher and native broker; improve these interfaces before broadening autonomous actions.
Smallest remediation sequence:
 (1) make summary coverage/retention and model handoffs truthful (TAI06–09); (2) bound optional recall/rules waits and stop indexing from delaying interactive recall (TAI10–11); (3) close decision-retention and queue-drain gaps (D03–04); (4) verify pending approval/revocation/action-truth issues already recorded before Hands or email access. Scope each correction separately with its deterministic checks; no full-grid rerun or large rewrite proposed here.
Owner validation packet after source review:
 One source-stamped session with model/config/OS identity; a short simple-turn control; a context-dependent Apple→Qwen→Apple follow-up; a persona/tool-change follow-up; two native compactions; and a non-simple turn while memory indexing is busy. Collect memory recall/enrichment time, routing/rules time, model prefill/first-token time, first-audio time, summary coverage and final retained turn IDs. Record failures/cancellations and pending telemetry counts. Use invented facts and harmless read-only tasks. Existing receipts are the starting point; any missing fields must be identified before claiming the measurement was captured. No request to run this packet now.
Completion standing:
 Approximately 85% subjective source-review/report progress, not percentage of files inspected, test coverage or live validation. This expanded checkpoint was saved in three tranches. Register total: 79 findings/opportunities; all prior entries preserved. Remaining work is substantial and targeted: AFM/App Intents feasibility against primary documentation, Hands/desktop/Desk View design, remaining provider/dependency checks and privacy surfaces, final cross-surface prioritization, and a clear live-validation backlog. No competitive parity, quantified savings or qualification claim is made.
Checkpoint 24 — Apple framework feasibility and a bounded Hands roadmap
November 5, 2026. v6.8.6.3 baseline remains 6560822421b9def1573e3af207765870d0b007ca. Knowing R1 was reread as a proposal, not execution authority. Findings below distinguish design requirements from current implementation vulnerabilities. First incremental save: approximately 87% subjective source-review/report progress.
(From the remediation matrix:)
Source: 6560822421b9


## Backup and restore (before any migration)

### B01 · Duplicate-backup check runs after restore writes

*Priority: P1 · early risk reduction*

Source-confirmed ordering and identity defect. High priority before relying on restore for a migration or cleanup; no owner data loss demonstrated.
ArchiveBackup.handleImport awaits importArchivePart before constructing the part tag and checking seen.has(tag). importArchivePart has already written media, records, app state and settings by that point. A part reported as Skipped has therefore been applied to storage. The continue suppresses accounting and onRestoreState for that part, not its writes. The tag includes only mode, part number and total parts; different backup snapshots sharing these fields collide within the import session. A batch containing two distinct full 1/1 backups can thus apply both sets of storage writes while reporting the second skipped and applying only the first sidebar state callback.
Candidate:
 Separate read-only archive inspection from mutation. Decide duplicate handling before the first write using exact part-content identity, rather than mode/part counts alone. A content digest can distinguish legacy snapshots without a format-breaking requirement; future exports may also use a consistent backup-set ID. Preserve intentional retry of partial failures: an attempted part is not necessarily a completed part. Keep existing partial recovery semantics explicit.
Reproduction not executed:
 In isolated storage, select two synthetic backups with the same mode/part/parts but different values for one shared key. Record writes, counters, sidebar callback and final report. Current code applies the second value despite reporting skipped. Also select two byte-identical copies under different filenames; after correction the second must cause zero writes. Stub the scheduled reload. Verify distinct snapshots receive explicit handling and a failed part remains retryable.
Evidence:
ArchiveBackup.tsx:165–189
;
archiveExport.ts:709–805
;
export manifest:467–480
.
(From the remediation matrix:)
Source: 45e4168592b7

### B02 · Restore counters can report unsuccessful IndexedDB writes as restored

*Priority: P1 · early risk reduction*

Source-confirmed error-propagation defect. High priority for restore trust; failure requires unavailable storage or a write error. No runtime failure reproduced.
Restore uses idbPut and increments media, record, source and other counters after awaiting it. idbPut returns normally when the database is unavailable and resolves after caught write failures or transaction error events. The restore bucket catches therefore cannot observe these failures, and failed may remain empty while counts rise. ArchiveBackup presents those counts as Restored and schedules a reload. Settings writes use localStorage directly and can throw; this finding does not assert every storage path hides errors.
Candidate:
 Use the existing strict write helper at restore boundaries, or an equivalent explicit committed-write result, and increment success counts only after committed writes. Do not globally change fail-soft idbPut behavior for unrelated app paths. Retain per-file/bucket recovery, report failed and unattempted work honestly, and avoid unconditional claims that everything else landed. This shares the M03 failure-propagation pattern but has a separate restore caller and recovery consequence.
Reproduction not executed:
 Restore a tiny synthetic backup through the real storage wrapper with an isolated IndexedDB fault injected for one key; also cover unavailable database and transaction abort. Assert successful counts reflect committed keys, the failed key/bucket is reported, and permitted independent work remains recoverable. Verify a clean restore produces unchanged content. Do not fill the owner's disk or modify the real archive to reproduce quota errors.
Evidence:
idb.ts:107–118 (fail-soft behavior)
;
126–154 (existing strict alternative)
;
archiveExport.ts:723–749 (writes and counters)
;
ArchiveBackup.tsx:184–210 (summary and reload)
.
Remaining lead:
 ZIP inflation failures are caught by readZip before importArchivePart constructs its failed list. Full end-to-end coverage of missing-entry and multipart completeness reporting remains pending; this lead is not yet counted as another completed finding.
Preserve bucket isolation and media-first recovery, which allow useful recovery when one part is damaged. The recommendation is to align mutation, identity and receipts, not replace the backup subsystem wholesale. Register total: 56 findings/opportunities; not 56 security vulnerabilities.
Checkpoint 9 — archive failure propagation and multipart completeness
November 4, 2026, America/New_York. Same pinned v6.8.6.3 commit 45e4168592b79b31de748a24f54a1759035a8e5e. Approximately 66% subjective source-review/report coverage. No live restore, malformed-file execution, tests or application changes. This closes the previously recorded ZIP failure-reporting lead at source level; it does not qualify the entire archive subsystem.
(From the remediation matrix:)
Source: 45e4168592b7

### B03 · ZIP entry failures disappear before restore reporting

*Priority: P1 · early risk reduction*

Source-confirmed error-propagation defect; high priority for recovery diagnostics. No owner backup corruption or loss demonstrated.
readZip catches individual DEFLATE failures, logs them and returns only successful entries. Unsupported compression methods are also logged and skipped. importArchivePart receives no error list, then initializes its own failed list after reading the ZIP. A damaged compressed media entry can therefore be omitted without being named in the restore failure summary, provided the manifest remains readable. Missing top-level settings/appstate buckets may instead be labeled absent, conflating unreadable with never included. The Project source-original manifest has an explicit missing-entry check, so not every omitted entry is silent. A missing archive manifest aborts restore rather than succeeding.
LocAI's own exporter uses STORE entries, so the DEFLATE-specific case mainly concerns compressed/repacked imports rather than unchanged native exports. Independently, the reader breaks on a bad central-directory signature and returns the entries accumulated so far; the caller has no structured partial-read indicator. Do not claim every corrupt ZIP yields silent success: some malformed offsets throw and abort.
Candidate:
 Return structured entry successes/failures from archive inspection and propagate them to restore and Project import receipts. Preserve salvage of independent good entries while labeling the operation partial. Differentiate unsupported, corrupt, missing and restored. Do not suggest a state-only export as a universal repair for lost media. Coordinate with DOC02 limits and B02 committed-write accounting.
Reproduction not executed:
 Use a tiny isolated fixture with a valid stored manifest, one valid entry and one deliberately invalid DEFLATE entry. Verify the readable entry remains recoverable and the failed filename is reported. Test unsupported compression separately. For partial central-directory handling, retain valid earlier entries and corrupt a later signature without invalid offsets. Require an explicit partial-read result. No owner archive or large payload is needed.
Evidence:
archiveExport.ts:583–612 (skip/break paths)
;
676–705 (report starts after ZIP reading)
;
762–773 (source-original missing-entry exception)
;
ArchiveBackup.tsx:194–198 (failure message)
.
(From the remediation matrix:)
Source: 45e4168592b7

### B04 · Multipart restore confuses per-part omissions with missing backup content

*Priority: P2 · reliability / efficiency*

Source-confirmed completeness-reporting defect; medium priority. No observed owner restore result attributed to this defect.
The exporter writes settings, app state, collections and chat projects only into part 1. Each imported part independently lists those absent buckets; the UI unions every part's absent list and never removes a bucket successfully restored elsewhere. A valid complete two-part import can thus report settings or memory not in the backup and incorrectly blame an older build. Conversely, the handler does not reconcile received part numbers against the expected set before entering done. Importing part 1 alone from a multi-part set can finish without an explicit missing-parts warning. The interface does display a part tag; this finding is about absent aggregate completeness checks, not the claim that part counts are entirely hidden.
Candidate:
 Track expected versus received parts and restored/failed buckets across a verified backup set. Distinguish not applicable to this part, missing part, unreadable bucket and failed write. Report intentionally partial restores as partial while preserving recovery. Do not infer an older build solely from absence. Combine with B01's backup identity fix; mode/part counts alone cannot identify a set. Avoid removing the existing cache-refresh behavior without replacing it: retain a durable or exportable receipt if reload would erase missing-part status.
Reproduction not executed:
 Generate a tiny two-part synthetic set with all state buckets only in part 1. Restore both and assert no false missing-state warning. Restore only part 1 and require missing part 2 to be named. Restore only part 2 and distinguish missing part 1 from an old export. Include a failed bucket and verify it cannot be promoted to restored merely because its filename was present. Stub reload and isolate all storage.
Evidence:
archiveExport.ts:483–505 (part-1-only buckets)
;
815–835 (per-part absence)
;
ArchiveBackup.tsx:160–198 (union and completion)
.
Review judgment:
 Repair restore truthfulness before relying on it to validate migration or deletion. Keep media-first salvage and independent bucket recovery; the needed changes concern accurate identity, bounded reading, committed writes and reconciled receipts. Next checkpoint should leave archive internals and resume remaining shared execution/dependency coverage. TAI remains the final dedicated sub-review. Register total: 58 findings/opportunities, not 58 security vulnerabilities.
Checkpoint 10 — preview isolation and shared message rendering
November 4, 2026, America/New_York. Baseline 45e4168592b79b31de748a24f54a1759035a8e5e / v6.8.6.3 unchanged. Approximately 67% subjective source-review/report coverage. No payload rendered in the owner app, no browser execution tests, no application changes.
(From the remediation matrix:)
Source: 45e4168592b7


## Probe and action receipts

### W01 · Smoke records to GitHub

*Priority: P3 · scheduled opportunity*

Feasibility proposal; v6.8.6.3 panels not verified
Structured acceptance reports and owner-confirmed issue mutations exist. Current publisher excludes docs/qualification and is tied to remote verified jobs.
Candidate:
 Local evidence outbox then existing issue-comment flow; dedicated scoped evidence publisher only if Git commits are needed.
Validation not yet executed:
 Offline completion, interruption/retry, duplicate prevention, private-content exclusion and owner-pending status.
Evidence locator:
scripts/github/mutations.mjs:9
(From the remediation matrix:)
Source: d7af9b9da1c6

### W03 · Acceptance schema lacks explicit tested repository SHA

*Priority: P3 · scheduled opportunity*

Source-confirmed inspected schema; newer panels pending
Report includes version and native/environment fingerprint, but not explicit tested source commit.
Candidate:
 Capture tested SHA and dirty-tree/source fingerprint at run time, separately from publication SHA.
Validation not yet executed:
 Change source/head between test and upload; retain correct provenance and do not silently rebind.
Evidence locator:
src/utils/tai/acceptance.ts:473
Roundtable and Projects additions — November 3 consolidation
Ten findings from preceding checkpoints are consolidated below. No new source inspection or reproduction was performed during this document update. These are separate from the original 29 entries.
(From the remediation matrix:)
Source: d7af9b9da1c6

### A03 · Action receipt persistence can fail after execution

*Priority: P1 · early risk reduction*

Partially mitigated in 6560822 by pending journal and recovery. Persistence-failure validation remains open; see checkpoint 25.
Phase-two recording is best effort after action completion; execution and durable history can diverge.
Candidate:
 Persist recoverable pending/completed state without replaying the action.
Validation not yet executed:
 Inject ledger-write failure after successful fake action; recover receipt without a second action.
Evidence locator:
src/utils/tai/capabilities/dispatch.ts:197
(From the remediation matrix:)
Source: d7af9b9da1c6
