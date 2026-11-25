# v6.8.8.2 Gate B: the private cloud in the deep seat

**Status.** Built on Linux, as designed below. Unblocked by Ty's `pcc-1` on `c2f7a714` (8 of 8; GATE_A.md). Nothing is proven on Ty's Mac: his next voice conversation in Qwen + Apple Intelligence is the first deep turn on the private cloud. NOT RELEASED · NOT QUALIFIED.

Sandbox CI: read after the push.

## Design (from code; the map of today's deep path)

**Keep the hybrid; change who sits in its deep seat.** `createHybridBrain` (`brains/hybridBrain.ts`) takes one `qwen: TaiResponder` and hands every non-Apple answer to it: the typed decision's `qwen`, the follow-up thread (`followsQwen`, `staysWithThread`), web answers (`answerFromDocs` re-enters with `hostRead`, routed by the research rule), calendar host reads, the head start. So the deep seat is that one slot. It is built only in `host.ts` `hybridBrain()`.

1. **A deep-seat responder** (`brains/deepSeat.ts`, new) goes in that slot. Per turn it picks PCC or Qwen and says why on the route (`deepBrain: 'pcc' | 'qwen'`, `deepWhy`). The hybrid's own logic is unchanged; its `'qwen'` reads "deep".
2. **PCC gets what Qwen gets.** The PCC responder is `createQwenResponder` with a transport option: base path `/launcher/tai/pcc/` instead of `/launcher/tai/local/`, and a PCC identity (runtime `fm-serve`). The same persona, capability list, handover note, memory recall, history (`qwenHistory`), turn note (date line), web passages (`hostData`), host reads. No launch, stop or prime: `fm serve` is the launcher's. No image (images stay with Qwen).
3. **A launcher route** `POST /tai/pcc/generate` (`locai-pcc-service.mjs`) takes Qwen's request body (`requestId`, `messages`, `maxTokens`, `temperature`, `topP`) and streams Qwen's packet format (`started`, `text`, `metrics`, `completed`, `error`, `cancelled`) from the existing `chat()` client (purpose `turn`), so receipts and the usage log count every deep call.
4. **Prompt budget from Gate A**, not 24,000: 32,000 characters (every size to 64K was accepted; first text 2.9 s at 32K). The route trims the oldest history messages to fit.
5. **Private sources (B1).** `SOURCE_CLOUD_PERMISSIONS` becomes per lane: the Apple Cloud lane may read every source (Ty's ruling quoted in the code); MacGPT none. The deep seat's PCC gets the same history as Qwen.
6. **Fallbacks to Qwen (B2)**, each named on the route: the setting is Qwen; an image turn (a look); Ty's "Qwen first" or asking for Qwen by name; Apple's quota "approaching" or "limit reached" (with one plain line the first time in a day); `fm serve` not ready or the private cloud not available; a PCC error, timeout or abort before any text.
7. **No speculative PCC (B3).** A head start carries `context.hold`; the deep seat starts nothing on PCC until that hold resolves (the decision named it). The cloud lane's automatic "think harder" uses the same client (B5).
8. **Qwen on demand (B4).** With PCC in the seat, session start prepares PCC only; Qwen is prepared on its first use (image, fallback, choice) and stopped after 10 minutes unused. Keep Ready does not hold Qwen resident then. Probe line: Qwen's cold load time.
9. **Setting:** inside the `qwen-apple` card, "Deep brain: Private cloud (default) · Qwen" (`locai:tai:deep-brain:v1`). No new session mode.
10. **Labs (B6):** Turns, Health and Routing read `deepBrain`; the Turns filter gains "Private cloud".

## What was built

- **`brains/deepSeat.ts`** (new): `chooseDeep` (pure) and `createDeepSeat`, wired in `host.ts` `hybridBrain()` in the deep seat's place. Every deep turn's route says `deepBrain` (`pcc` or `qwen`) and `deepWhy`: `private-cloud`, `setting`, `cloud-off`, `image`, `qwen-first`, `asked-qwen`, `quota-approaching`, `quota-reached`, `serve-down`, `pcc-error` (with `deepError`).
- **The PCC transport** (`qwenResponder.ts` `transport: 'pcc'`, passed through `qwenConductor.ts`): Qwen's own responder against `/launcher/tai/pcc/status` and `/launcher/tai/pcc/generate`. The identity checked is fm serve's (`PCC_IDENTITY`). There is no launch, stop or warm-up, and no image. The persona's brain line names the private cloud (`PCC_DEEP_MANIFEST`).
- **`POST /tai/pcc/generate`** (`locai-pcc-service.mjs`): Qwen's request in, Qwen's packets out (`started` with fm serve's identity, `text`, `metrics`, `completed`, or `error` / `cancelled`). It trims the oldest turns to `PCC_PROMPT_BUDGET_CHARS` = 32,000 (`fitMessages`). It refuses with 503 when fm serve is not ready or the private cloud is unavailable. Each call is a `turn` in the receipts and usage log.
- **House rule 1:** with Apple Cloud off in TIA's cloud settings, or zero egress on, nothing goes to the private cloud (`cloud-off`). Qwen answers.
- **B1 private sources:** `SOURCE_CLOUD_PERMISSIONS` is per lane. The Apple Cloud lane has every source, with Ty's ruling quoted in `cloudLane.ts`; MacGPT has none. The deep seat's PCC gets the same history as Qwen.
- **B2:** the quota line is said once a day ("Apple's private cloud is getting low, so I'm answering from this Mac for now.") and marked as LocAI's own text (C2). A PCC failure before any text goes to Qwen. After text, it ends as any failed reply does; it is never answered twice.
- **B3:** a head start's `hold` is awaited before anything is sent to the private cloud. A dropped head start never reaches it.
- **B4:** at session start only the private cloud is made ready. Qwen is prepared on its first use and stopped after 10 minutes unused. TIA's readiness check no longer launches Qwen in Qwen + Apple while the private cloud holds the seat ("Loaded only when needed"). If fm serve cannot be reached at the start, Qwen is prepared so the session still answers. New probe step `pcc1-qwen-cold` times Qwen's cold load (pass `COLD_LOAD_UNDER_8S` or `COLD_LOAD_OVER_8S`; the second asks question 2 below).
- **B5:** while the private cloud holds the deep seat, the hybrid's *automatic* escalation through the "TAI Cloud" Shortcut stands aside: the deep seat already is the private cloud, streamed. Ty's explicit "think harder" still runs the Shortcut lane (question 3).
- **Setting:** Qwen + Apple card › "Deep brain": Private cloud (default) · Qwen, with a plain help line (`locai:tai:deep-brain:v1`). No new session mode.
- **B6 labs:** Turns says "Private cloud" (or "Apple then private cloud") and its filter has "Private cloud". Routing has a "Private cloud (deep seat)" row once there are such turns (`telemetry.mjs` `routing.deepPcc`). Health already shows "Private cloud today".

## Protected tests rewritten on Ty's ruling

Recorded in `docs/TEST_DISPOSITION.md` (v6.8.8.2 Gate B): `v6864-mail-containment.ts`, `v6865-privacy-follows-data.ts` and `v6873-conversation.ts` now guard MacGPT and allow the Apple Cloud lane. `v6865-keep-ready.ts` keeps its Qwen case and adds the on-demand case. Nothing was deleted.

## Tests

- `tests/live-session/v6882-gate-b.ts` (7 proofs): each fallback reason; the deep seat answering and falling back; never answered twice; fm serve down at the start; the quota line once a day; nothing sent before the decision, and a dropped head start never sent; Qwen stopped after idle; the PCC transport carrying web passages, a Mail turn and memory to the launcher's route; MacGPT given none.
- `scripts/locai-pcc-service.test.mjs` (26): `fitMessages`; `generate` speaking Qwen's stream, and refusing when fm serve is not ready.
- `scripts/probe/pcc-1.test.mjs` (11): the cold-load verdict; the stage's seven steps.

## Ty's check for Gate B (about 10 minutes)

1. Pull. `npm install` is not needed. Quit LocAI and start it with `npm run dev` in Terminal (the private cloud runs in its "LocAI private cloud" window).
2. In Qwen + Apple Intelligence, ask something that needs thought, a current-events question, and one about his calendar. Turns should say "Private cloud" for each, and its first words should come sooner than Qwen's did (about 11 s median before).
3. Ask about a picture (a look): Turns says Qwen, reason image.
4. Run `pcc-1` again for Qwen's cold load (`pcc1-qwen-cold`). It spends about 10 private-cloud calls, as before.

## Questions for Ty, with the builder's default

1. Deep prompts are trimmed to 32,000 characters (first text under 3 s on Gate A's numbers). Default: keep.
2. If Qwen's cold load is over 8 s, keep Qwen loaded while a conversation is live? Default: wait for `pcc1-qwen-cold`.
3. Ty's explicit "think harder" still uses the "TAI Cloud" Shortcut (not streamed). Moving it to fm serve too is a small change. Default: keep the Shortcut for now.

---

## After Gate B: Ty's 11-25 results and rulings (B6–B10, F1–F6)

Ty's results on `f7101dbb`: `pcc-1` passed on the Terminal window route (real-size first text median 1,185 ms, worst 1,442 ms; 64K accepted; tools honoured; quota unchanged after 62 calls; `pcc1-qwen-cold` COLD_LOAD_OVER_8S, 12,006 ms). "Check-up · Private cloud" (on `c0f8cb48`) 35/41. Four live sessions (`tai-mwwhxzon-sfv0w7`, `tai-mwwi9i49-i8zmd0`, `tai-mwwidp2i-yyrqc2`): every deep turn read `deepBrain: pcc`, the Steelers answer was right, the calendar read worked on the second ask, the reminder was marked as host text. Built on Linux; nothing is proven on Ty's Mac. NOT RELEASED · NOT QUALIFIED.

### B6. Pictures go to Apple, not Qwen
- "Raw pixels never leave the Mac" was a planner suggestion, never Ty's rule.
- `pcc-1` gains **`pcc1-image`** (1 private-cloud call): one synthetic picture (the probe kit's blue square, never Ty's) through fm serve's `pcc` model. IMAGE_TAKEN, IMAGE_IGNORED or IMAGE_REFUSED (a 503 is NOT RUN). The word is kept on this Mac (`.locai/tai/pcc/capabilities.json`, via `POST /tai/pcc/capability`) and read in `/tai/pcc/status` as `image`.
- A picture turn goes to the deep seat's private-cloud responder (`deepSeat.ts chooseDeep` → `pcc`, why `image`). It shows the picture to the private cloud only when `pcc1-image` said taken, the private cloud is ready, and nothing blocks the cloud (zero egress, unreadable settings). The launcher takes the picture from the same single-use, hash-confirmed slot Qwen used (`locai-qwen-service.mjs takeImage`, wired into `locai-pcc-service.mjs generate`) and sends it as an `image_url` part beside the last user message.
- Otherwise Apple's on-device model looks (`qwenResponder.ts answerPictureOnDevice` → `bench/applePicture.ts askApplePictureAnySize` → LocAI Senses `respondImage`, as `senses/deskLook.ts` does). The picture is the preview Ty confirmed; the launcher's slot is discarded.
- To Qwen only when Ty chose Qwen (setting, "Qwen first", asked by name).
- The look capture no longer waits on Qwen's vision check when the private cloud holds the seat.
- The route says who looked: `deepBrain` (`pcc` or `apple`), `deepWhy: image`, `pictureBy` (`pcc` or `apple-on-device`).

### B7. Qwen stays unloaded unless Ty picks him
- Fallback for a deep turn: private cloud → **Apple on device** (`createAppleBrain`, session prefix `deep`; resident, no cold load). On: quota approaching or reached, fm serve down or the private cloud unavailable, the cloud blocked, a private-cloud error before any text. Route: `deepBrain: apple` and why.
- Qwen loads only for: Deep brain = Qwen; "Qwen first"; Ty asking for Qwen by name as the typed decision reads it (`request: qwen`, below; the router's "ask Qwen" rule stays for the obvious case).
- When Qwen loads for a turn she says "Loading Qwen." once (host-marked; route `qwenLoaded`). The 10-minute idle unload stays.
- The once-a-day quota line now says "Apple's private cloud is getting low, so Apple's on-device model is answering for now."
- Session start prepares only the private cloud; if it cannot be reached, Apple on device, never Qwen.
- Turns says "Apple on device (deep seat)"; Routing counts `deepApple`.

### B8. Prompt budget
`PCC_PROMPT_BUDGET_CHARS` = 64,000 (`locai-pcc-service.mjs`).

### B9. "Think harder" without the Shortcut; one control
- **Cause (from code):** the deep seat read only `appleCloud && !zeroEgress` (`host.ts`), so the three-way switch's middle option changed nothing.
- The "TAI Cloud" Shortcut no longer answers turns, explicit or automatic (`cloudLane.ts withCloudLanes` `retireAppleCloud`, passed by every conversation mode in `host.ts`). The lane stays for Ty's own shortcuts and minutes polish. MacGPT's lane is unchanged.
- One control, **Deep brain: Private cloud · Qwen** (Qwen + Apple card). Saving it sets the Apple Cloud consent to match. The other local cards show a short pointer and the quota line (`TaiCloudLanes.tsx AppleCloudSettings`). "What TIA may do without asking" shows where it is and what it is set to; it no longer switches anything (`TaiAllowed.tsx`).
- Migration (`deepSeat.ts loadDeepBrain`): nothing saved yet → Apple Cloud off reads Qwen, on reads Private cloud; unreadable cloud settings → Qwen and nothing saved; any other stored value → Qwen (fail closed). Zero egress stays the hard off.
- **"Think harder" is read by the typed decision.** Router **v5** adds one field, `request` (none · hold · deeper · qwen · waiting; `router/intents.ts REQUEST_FIELD`): `deeper` and `qwen` send the turn to the deep seat even when Apple's quick model would answer (`router.ts`). Both routing datasets carry v5. No phrase list.

### B10. Who she is and how she runs
- **Cause:** "What are you running on?" answered "…through your TAI Cloud shortcut": the deep seat's persona used the Shortcut lane's brain fact. Now the fact comes from the brain that answers (`persona.ts brainFacts`, manifest version `fm-serve`): Apple's Private Cloud Compute through fm serve; quick answers from Apple on device; Qwen when Ty chooses him. Qwen, Apple on device and the Shortcut lane keep their own facts. The capability list no longer describes the Shortcut.
- Persona identity: "You are TIA, his assistant across his Mac, accounts and day. You talk with Ty, …" (it fits Qwen's 3,400-character fixed-prompt bound).
- **Check-up · Private cloud now sends what the deep seat sends** (`qwenResponder.ts deepSeatCheckupTurn`): the deep seat's system text (persona with its fm serve fact, capability list, behaviour, handover note) and its turn note in front of each prompt, through `/tai/pcc/generate` (`evals.mjs` `pccTurn`, `LOCAI_EVALS_PCC_PREFIX_FILE`; Swift `QwenSubject.prefix`). The identity cases of "Carries a conversation" use that system text too (they used the dataset's stand-in). Results say `instructions: deep-seat`.
- Failed samples keep their answer text on the Mac: a row's `actual` is kept to 2,000 characters (was 600) in the check-up record.

### F1. She heard herself (two of her tails answered as Ty's turns)
- **`tai-mwwhxzon` u6** "response also keeps the sound natural and clear.": eight words, all hers in her order (similarity 1.0), a clipped tail of a 33-word reply, its audio overlapping her playback. The long rule also wants half her reply or twelve words; the short rule is for under six words. **Cause: the reference rule**, not the timing (its first words reached the page 3.03 s after her end, just past `ECHO_TAIL_MS` on the page clock; the sound clock had it overlapping). New rule `sound-tail` (`judgeHerTurn`): six or more words, all hers in order, sound overlapping her playback by over 500 ms → dropped.
- **`tai-mwwi9i49` u3** "Den Friday November 27 3000 p.  Vide": a torn echo of "…3:00 PM ET… Prime Video". **Cause:** the one-letter "p" (her "PM") had no three-letter piece, so it counted as a word of Ty's and kept the turn his; and the letter window was sized without the numbers. Now a one- or two-letter word that begins a word of hers is a tear, and the window counts the numbers' characters (`memory/echo.ts letterEchoMeasure`).
- Both are matched against her own last reply's words, never a phrase list. Pocket's tail was not the cause.
- **Voice-processing reference:** the calibration report shows voice processing bound to `BuiltInSpeakerDevice` with the Blue USB mic requested. If her voice plays elsewhere (headphones, an interface, a display), echo cancellation is referencing the wrong output. Question 1.

### F2. Words lost at the start of his turns
- **u1** (a late result became a new turn and was answered again): a late result whose words are all in the answered turn, in order, is absorbed (`lateRevision: absorbed`; `finishRule.ts containedInAnswered`).
- **u4, u9** (final shorter than its partial, beginning dropped): the partial's words before where the final begins are put back (`finishRule.ts keepLostBeginning`; `voiceTiming.keptBeginning`).
- **A hold gets no answer:** the typed decision's `request: hold` (router v5). Only Apple's own typed decision holds a turn; nothing is said and nothing begun alongside is kept.

### F3. "What's on my calendar this week?" got "What are you asking about?"
- **Cause:** `floor/finishRule.ts shortPointingQuestion` matched "this" in "this week"; with nothing said yet the pointing ask (`senses/pointingAsk.ts`) asked by rule alone.
- Now the rule only names a candidate. With nothing said yet, the turn's routing decision must agree: an intent from Apple's typed decision (calendar here) means it is answered as that; only `unknown` (or no decision) keeps the clarifying question. The decision is shared for the turn (`router.ts sharedTurnRouter`), so the hybrid reuses it rather than asking Apple twice. No word list.

### F4. Web lookups
- **The rule that sent an opinion question to the web:** v6.8.8 U4's typed hand-up. The deep seat was offered the hand-up line on every turn LocAI could look up; the private cloud used it on "What do you think about the SM7B…" (route `handUp: {by: qwen, why: current-facts}`), and LocAI looked it up although Apple's decision said `needs_fresh_information: false`.
- Now the typed decision decides for the deep seat: on a turn Apple's decision called not fresh, the deep seat is not offered the hand-up; a hand-up that still comes (a head start begun before the decision) runs no lookup, is never shown, and the deep seat is asked again without the line. Fresh turns, and turns with no typed fresh call, are as before. Apple's own hand-up (the small model saying it lacks the facts) is unchanged: it is how "go ahead" after her offer reaches the web (v6.8.8 P1a and close F2), which the sandbox CI showed the wider rule would break. Default; question 6.
- The web instruction: answer Ty's question as he asked it, from the pages; if they don't cover it, say so; never answer a different question from them.

### F5. Silence during lookups
- **The pages were already read in parallel** (LocAI Browser `fetchPages`, three hidden readers). The two consent rows 4.4 s apart were the search, then that one read (about 3.3 s), then the answer.
- **Why the acknowledgement didn't cover it (`floor/acknowledgment.ts`):** one line from a fixed table at 1.2 s, only when that line's audio is already prepared in her voice (Pocket prepares them in the background at session start); a reply's own first sound (the reminder said first) cancels it; once said, nothing covers the 10+ s after. The C1 comment in `hybridBrain.ts` relies on the same line. Which of these held on each turn is in the turn records' ack state.
- **Now:** once a lookup has run 2 s with no words of hers, Apple's on-device model writes one short line saying what she is checking (`floor/lookupBridge.ts`; not an answer and not canned). It is said before the answer, host-marked so no model is given it back, on spoken turns only, and dropped if not written within 2.5 s.

### F6
- The held reminder's text loses its own quote marks before LocAI quotes it (`triggers.mjs keepSayForNext`).
- A holiday on two calendars is one line: all-day, same day, different calendars, one title's words inside the other's; the longer title is kept (`senses/calendar.ts mergeSameOccasion`).

### Tests (after Gate B)
New: `tests/live-session/v6882-after-b.ts`. Updated: `v6882-gate-b.ts`, `scripts/probe/pcc-1.test.mjs`, `scripts/locai-pcc-service.test.mjs`, `scripts/tai-native/evals.test.mjs`, and the rewrites listed in `docs/TEST_DISPOSITION.md` ("v6.8.8.2 after Gate B"). Each touched file was run alone on Linux.

### Questions for Ty (after Gate B), with the builder's default
1. **Where does her voice play?** The voice-processing reference is the built-in speakers. If it plays through headphones, an interface or a display, say which. Default: no change until you answer.
2. The `request` field adds about 400 characters to the routing decision (about-Ty's 275 cost about 164 ms in `c1-decide`). Default: keep; `c1-decide` can measure it.
3. Until `pcc1-image` says IMAGE_TAKEN, pictures go to Apple on device. Default: keep.
4. The lookup bridge waits 2 s after the lookup starts. Default: keep.
6. F4 covers the deep seat's hand-up only; Apple's own hand-up still runs a lookup when the decision said not fresh (it carries "go ahead" after her offer). Default: keep.
5. "Think harder" in Apple Intelligence or Qwen alone no longer reaches the private cloud (the Shortcut is off the turn path; the deep brain is Qwen + Apple's). Default: accepted.

---

## After the 31d8c065 check: R1–R7 (Ty, 11-25, late)

Ty's results on `31d8c065` and his answers to the questions above are in PLAN.md ("Changes after the 31d8c065 check"). Built on Linux; nothing is proven on Ty's Mac. NOT RELEASED · NOT QUALIFIED.

### R1. Looks with Qwen stopped (a regression from B7)
- **Cause (from code):** the launcher's `/tai/native/look` (and `/tai/native/lift-look`) asked `lookSink.ready()`, Qwen's `visionReady`, before any capture: "Start Qwen first; nothing was captured." B6 had skipped Qwen's check on the page only. Since B7 Qwen is usually not loaded, so every camera and screen look failed (tai-mwwo7amn r2, Mini TIA's screen look).
- **Now:** the page names the brain that will receive the picture (`for`: `pcc`, `apple` or `qwen`, `qwenResponder.ts lookBrain`), fixed at capture, and that brain receives it. The launcher gates on it alone (`services.mjs lookReadyFor`): the private cloud needs fm serve ready and `pcc1-image` taken; Apple on device needs only LocAI Senses; Qwen's vision check only when Qwen looks. Consent, the preview hash and "nothing was captured" are unchanged. The slot stays the Qwen service's; it needs no worker to hold, confirm or hand over a picture. The look response says `for`.

### R2. "Ask TIA" about a picture he gives her
- A dropped or "+"-chosen picture (stage and Mini TIA, `TaiImageDrop`) now offers a question field and **Ask TIA**. The picture takes the look's bound path: his click mints a per-use grant (new consent capability `given-image`), the launcher holds it in the same single-use slot (`POST /tai/native/give-image`, JPEG or PNG; WebP and over-size pictures are re-drawn as JPEG on the page), the page shows the exact preview and binds the slot to its SHA-256 (`confirmLook`), and it is armed for the turn: his typed question, or his next turn (typed or spoken). Retention follows his "save look images" choice. Nothing is captured.
- The brain is chosen when the turn takes it, as for any look (private cloud when it takes pictures and may be used, else Apple on device; Qwen when chosen). Receipts say `source: given`, `consent: owner-image`.

### R3. Echo by when the words were spoken
- **Cause (from the records):** each echo's audio lay inside her playback of one reply, but its final reached LocAI after her *next* reply had started. The adapter judged a turn only against the reply playing now (`heardReply`), which had been replaced. tai-mwwohvkt u4 "Steel" (audio 18,120–23,198 ms) overlapped r1's "…The Steelers" (about 14.4–19.4 s on the same clock) but was compared with r2; answered, it cut r2 off (r3 started). u5 is the same with r2.
- **Now:** her last two replies are kept with their sound (`pastHeard`), and every turn, partial hold and early close is judged against every recent reply whose playback its audio overlaps, plus its tail (`judgeHer`). An echo so judged is dropped before it is shown, routed or answered, so it never interrupts her. Still matched against her own replies' words; no word list.
- **The echo canceller's reference:** the calibration report's `playbackRouteListening: 3` is the *current capture's* count (the capture fields reset at each capture start, `VoiceModule.swift:570`), not the window's; in that capture all 3 sentences played on the listening engine (separate 0). Pocket and Apple voices both play there while voice processing is on (v6.8.8 F12, v6.8.8.1 B11). To prove it per reply, each turn record now has `playback: {listening, separate, refused?}` from LocAI Voice's `ttsStarted`. No compute or power cost was added.

### R4. No narrated look; the camera reader
- **Claims:** the CLAIM check's method (`actionTruth.ts`) now covers looks: a sentence claiming a camera switch or a look's result (`claimsLook`: her switching to, looking through or seeing through a camera or screen) with no look on the turn's record (`noteLookOnTurn`, set by every look, choice and clarification) is replaced by the record's fact, and the route says `lookClaim: replaced`. Her words stand when a look ran.
- **The reader:** while "Which camera?" is pending his reply goes to the look reader (`lookChoiceOwnsTurn`): the rules first (ordinals, label words), then Apple's on-device model as a typed choice (`appleLookChoiceReader`, 3 s bound) when noise or a longer sentence surrounds the answer; "other" ends the choice and the turn is answered as usual. The route says `lookChoiceRead: model`. The look then runs or truthfully fails.
- **Same breath:** a device named in the request itself ("What am I holding? You can use the tyPhone camera") is used (`namedInRequest`: label words only, never ordinals). "the tyPhone camera" picks the iPhone camera over Desk View (the one option all of whose name words were said).
- **Said naturally:** "Which camera: the Emeet webcam, your iPhone, or Desk View?"; no "first: …; second: …" and no model numbers (`spokenDeviceName`). Ordinals and labels still answer it.

### R5. "Sure, why not?" read as a hold
- **Cause:** the typed decision was given her last line only after a turn Qwen answered (`followsQwen`); after her own offer it read "Sure, why not?" alone and said `hold`.
- **Now:** a turn after any reply of hers that ended asking something (its last sentence a question, `endsAsking`) is decided with that exchange. And a guard: a hold read on such a turn is answered, with `requestGuard: answers-her-question` on the route. No schema change, so router v5 stands.

### R6. Split turns
- **Cause:** a late result for the same audio, arriving after her reply to the first half had begun, became its own turn (`lateRevision: new-turn`) and both were answered.
- **Now:** inside LocAI Voice's own late-final window (`LATE_JOIN_MS` 4,000 ms from the turn's close) it joins the turn (`lateRevision: joined`): the reply to the half stops and the whole is answered once. Not when a picture was already captured for it or the reply acted on something; F2's "contained in" rule still runs first.

### R7. The bridge line
- **Cause:** the prompt said "LocAI is reading web pages", so Apple wrote about LocAI in the third person ("Typing—LocAI is finding…").
- **Now:** the bridge is asked for in the first person, in her voice, saying what she is checking ("Checking …"); no app names or stage directions. Apple still writes it; nothing is rewritten after.

### Tests
New: `tests/live-session/v6882-verify-fixes.ts` (R1, R2, R4–R7) and the R3 call-site proof in `tests/live-session/v688-gate-a-turn-taking.ts`. Rewritten (wording only, R4): `v6853-look-choice-recovery.ts`, `v6853-direct-look.ts`, `v686-iphone-senses.ts` (`docs/TEST_DISPOSITION.md`).

### Questions for Ty (R1–R7), with the builder's default
1. R6 joins a late continuation only inside LocAI Voice's 4 s late-final window and only when no picture was captured for the first half. If the first half already ran a look, the continuation stays its own turn. Default: keep.
2. R4's model reader runs only while a camera question is pending and the rules cannot settle the answer (one on-device call, 3 s bound). Default: keep.
3. R3 keeps her last two replies for the echo judge. Default: two.
