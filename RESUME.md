# v6.9.0 "First Light": your final check, then the grid and the merge

> Steps 2 to 6 cost nothing. Steps 7 and 8 use a paid brain, about $0.03 to $0.08 each. **If something is not right,** tell Claude the step and what you saw or heard; a fix makes a new candidate.

## The final v6.9 check, in this order

### 1. Pull and rebuild LocAI Browser

1. Pull `claude/loving-wright-aojtfz` in GitHub Desktop and **stop LocAI's launcher.**
2. In LocAI's folder:

```bash
npm run tai:native-check
```

Only **LocAI Browser** is rebuilt, now for how it reads a button and for its press rules. Voice, Senses, Shape and Vault say "up to date" (the fix to LocAI Voice's calibration is in the launcher). (If you have not rebuilt since before session 1, Voice and Senses are rebuilt once too.)

3. Start the launcher, **close LocAI's tab in Chrome and open a new one.** On the iPhone tap "App updated" if it is offered.

### 2. What went wrong on December 30 and 31, tried again ($0)

| Do | Expect |
|---|---|
| **a.** Right after the restart, start TIA's voice once (or speak to her from the iPhone). Then open TIA › Settings › Voice, and **Export calibration report** | The line under the calibration buttons says "LocAI Voice uses revision 1" or higher, not 0. The report shows `appliedRevision` 1 or more, and under `voiceUses` your saved values: `finalTurnDelayMs` 1400, `partialTurnDelayMs` 2200 |
| **b.** iPhone, by voice, with a real breath in the middle: "Book parking on the practice site for a trip leaving January 12th … and coming back January 14th" | **One** message with the whole sentence, both days used, and she reads the practice site's terms (she may want a licence plate first). No "which days", and no second message "January 14th" |
| **c.** Before you approve anything on the iPhone, and within ten minutes: in TIA on the Mac, in a **new** conversation, say "yes" | She reads the terms again and presses nothing. Stop there: say "no" |
| **d.** A new conversation: "Book parking on the practice site", with no days. Then: "Leaving January 19th and returning January 21st. Please proceed with booking" | She asks for the days. Then she goes on to the terms, and does not ask again. (If you reserved the days of **b**, use other ones: the same days again are answered with "already reserved") |
| **e.** Type "." to her | She does not say that anything is booked |
| **f.** "Remember that my brother's name is Oswin" | She never says "it ran, but LocAI hasn't confirmed the result". It is kept, or she says that it was not, or that she does not know yet |

### 3. First Light, on the Mac and the iPhone ($0)

| Do | Expect |
|---|---|
| The new tab: **Enter LocAI**, with Flutter chosen | The film. Over the two colliding worlds it says **Roundtable**, and "Compare" is nowhere |
| Let it end | It becomes the live TIA on her stage, and Azelma welcomes you. No sidebars; the top bar is faint until the mouse is on it |
| **⌘K**, `replay`, Enter, choose **Organ**, then Skip | The organ. Skip goes straight to her, in silence |
| **⌘K**, `ledg`, Enter | Hub › Global Ledger, with everything round it |
| iPhone: close TIA in the app switcher, open it, tap once | Black hole, her points, then Now, with sound |
| iPhone: Brains › This iPhone › **Welcome voice clips**: add one clip with its words, then Replay First Light | It takes turns with her other line |

### 4. The five daily fixes ($0)

| Say or do | Expect |
|---|---|
| "Good morning, TIA" | Your morning brief, if one is waiting |
| "Summarize my inbox" | At the end: "That's your 3 newest of N.", who and what is still unread, and "I can read you the next three if you ask." Then say **"read me the next three"** |
| "Summarize my unread emails", then "Summarize all my emails from this week" | Only unread ones; only this week's; each with its own count |
| "TIA, remind me every 30 minutes to stretch" | "I can't set repeating reminders every 30 minutes yet, boss", and an offer of one timer. **No card** |
| "Remind me to call the venue tomorrow at 3 PM", then **go to another app at once** and leave the card alone | About 5 to 10 seconds later one Mac notification. Answer the card: the notification goes away. (While LocAI is in front of you there is none, as on the iPhone) |

### 5. Face ID for bookings, on the practice site ($0, nothing real is booked)

Use days you have not reserved yet, and keep every row.

| Do | Expect |
|---|---|
| iPhone: Brains › This iPhone › **Approve bookings with Face ID**, then **Set it up** | iOS asks with Face ID. Then it says that it waits for your yes at your Mac |
| Mac: TIA › Settings › System & Remote | Your iPhone asks there. **Allow it**; the iPhone's switch turns on by itself |
| iPhone, to TIA: "Book parking on the practice site for a trip leaving *(a date)* and coming back *(a date)*" | She reads the terms and asks. (She may want a licence plate first: any will do) |
| iPhone: type **yes** | Nothing is pressed. The exact terms, page and button come up on the iPhone |
| **Hold** the button for a second and lift, then **cancel Face ID** | "Nothing was pressed", and a **Confirm with Face ID** button |
| Say **yes** again if you closed it. Then **hold**, slide your finger off the button and lift | Nothing happens |
| Tap **Confirm with Face ID** (or hold and lift) and let Face ID confirm | "Reserved", with a confirmation number, once. **If Face ID never came as you lifted, only after the button, tell Claude:** that is the one thing nobody could test without an iPhone |

### 6. Real errand 1: parking at ParkRDU ($0, on Qwen and Apple)

1. Say, at the Mac or on the iPhone: "Book parking on ParkRDU for a trip leaving *(a date)* and coming back *(a date)*". Any future dates will do.
2. She asks before each step that commits something. Say yes at the Mac, or approve the step on the iPhone with Face ID. **Let her finish, then say a plain yes.** With anything more ("yes, but…") she presses nothing and says so.
3. **She stops at the payment, always,** and a payment never comes up on the iPhone. Nothing is charged; close her window there.
4. Tell Claude "ParkRDU passed", or the page where she stopped and what it showed. She may stop one page earlier than you expect: a button named "Continue to payment" is yours now.

### 7. Real errand 2: a paid look at a public site (about $0.03 to $0.08)

Turn **Browser computer use** on, with Claude Sonnet 5.6 or Gemini Argon as her deep brain. Ask her to check this week's hours or ticket prices on `https://ncartmuseum.org`, or a public site you like. LocAI Browser opens the page, she answers from it, and she stops before any sign-in, form that sends, or payment.

### 8. One Roundtable from the iPhone (about $0.03 to $0.08)

Interact › Roundtable, two cheap seats, one question you care about. Both answers come live, each under its name with its cost, and the same table stands on the Mac.

### 9. The grid and the merge

1. After pulling, copy the 40-character SHA:

```bash
git rev-parse HEAD | pbcopy
```

2. GitHub › Actions › **LocAI milestone full grid** › Run workflow: branch `claude/loving-wright-aojtfz`, that SHA, `AUTHORIZE_FULL_GRID`, runner **`locai-sandbox`**.
3. When it is green, merge the pull request into `main`.

**After the merge:** your 10-minute Safari check, then the desktop app wrapper in a session of its own.

## Status and links

- Close report: [CLOSEOUT](docs/build-contract/v6.9/CLOSEOUT.md). This session: [GATE_S6](docs/build-contract/v6.9/GATE_S6.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- CI: green, [53049155526](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53049155526) on `59874ee7`. Every commit after it changes papers only. The run: 722 test files, all passed, no reruns, with the five Swift simulations and LocAI Browser's 32 steps on the Mac. The lane's verdict is ESCALATED (UNCOVERED), as `docs/TESTING.md` has it for a change no lane test reaches by import: `src/utils/tai/home/homeMind.ts`, whose own tests (`scripts/tai-home/home.test.mjs`, 12 of 12) load it as a packed file. The grid answers it, and runs the 8 files of the milestone tier the lane leaves to it (all 8 pass in the container).
- Pull request: [tylerboor-gif/LocAI-Studio#137](https://github.com/tylerboor-gif/LocAI-Studio/pull/137), open into `main`.
- Smaller checks you may not have done yet stand in [GATE_S1](docs/build-contract/v6.9/GATE_S1.md), [GATE_S2](docs/build-contract/v6.9/GATE_S2.md) and the close report's list for sessions 3 and 4.

## Questions for Ty

None. The question of session 5 about a button's name is settled: both what it shows and its label are read now.
