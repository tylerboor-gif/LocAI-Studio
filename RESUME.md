No Swift changed: no rebuild, no macOS permission prompts. Stopped before Gate Z: no version bump, no CLOSEOUT, no Releases entry, no pull request.

# v6.8.8.10 session 5 is built (Gates 0, A, B and C): the final .10 walkthrough, about 45 minutes

0 private-cloud (PCC) calls in every step. Dollars: steps 5 and 6 only, about $0.06 together; everything else $0. Each step names the card, the switches, the minutes, the calls and the dollars.

## Step 1: pull and restart (3 minutes; 0 PCC; $0)

GitHub Desktop: **Fetch origin**, then **Pull**. In Terminal, in the LocAI folder: `npm install`. Quit LocAI and start it again. Wait until the composer's "Getting ready" line is gone.

## Step 2: Gate 0's fixes (6 minutes; 0 PCC; $0)

1. TIA › Abilities › Controls, with **Qwen + Apple** (Qwen 3.5 4B) as her card. Under **Spending money**, turn **Paid brain** on: the side rail still shows Qwen + Apple chosen (nothing switches). Click the **Apple + Paid Cloud** card: it is chosen. Turn **Paid brain** off: she leaves the paid card, and the paid card now says "Paid brain is off. Turn it on in Abilities › Controls › Spending money…". Turn it back on for step 5.
2. Abilities › **This Mac**: the **Find files** and **Your documents** cards have a clean title line (title, status, switch); "Paid brain: on/off" sits on its own line under the title; **Change folders** is a button inside the card. The tab strip (Controls, Decides, …) shows every pill whole.
3. Choose **Gemini Live · Paid** (Model **Live 1**) and quit and restart LocAI on it. Then click **Qwen + Apple** (or **Gemma + Apple** with Gemma 4 E4B seated): the composer says **"Loading Qwen 3.5 4B"** (or Gemma 4 E4B) until she is ready.
4. Click **Gemini Live · Paid** (Live 1), then **Grok Realtime**, without starting a session: the composer's voice pill shows a voice at once (your last one, else Despina for Gemini Live and Eve for Grok), never "Voice · Loading…". The top bar shows that card's total for today ("Gemini Live ≈ $0.00 today", "Grok Realtime ≈ $0.00 today").
5. TIA › Check-up › **Health**: the run card's finish line (after step 7's run) reads "Qwen 3.5 4B: finished · N / M passed" with **Export CSV** beside it.

## Step 3: the stage drawer and the visual-state preview (5 minutes; 0 PCC; $0)

1. TIA › Companion: no left pane; TIA and the composer sit in the middle of the stage.
2. Hover the readout at the upper right (QUALITY · FRAME RATE · ENERGY · FOCUS · BLOOM): a **Visuals ▾** handle shows. Click it: the drawer slides out under the readout, **Pinned**, and the orb does not move. There is no Minimize or Close. **Motion** is one card (Auto, High, Balanced, Low, with Calm motion); **Volatility**, **Horizon intensity** and **Black point** are on one card. Press **Pinned** (it reads **Unpinned**) and move the mouse away: the drawer closes. Escape closes it too.
3. In the drawer, **Visual state preview**: choose **Document work** and press **Play**. Her web forms a word (DRAFT, EDIT, FORMAT…) in warm light with a scan left to right, then springs back into her sphere with bright waves running through it, and loops. Leave the Companion page: Mini TIA does the same. Come back, preview two or three other states (Speaking, Camera look, Hands typing), then press **Stop**.

## Step 4: Gallery Timeline, Randomize and the hover card (4 minutes; 0 PCC; $0)

1. Open **Gallery**: the action pills (Sort Compare runs, Favorite selected, Backup, Import, Wipe archive) are crisp and lift on hover; **Randomize** and its switch sit beside them.
2. Rest the mouse on an entry: after a moment a thin wire runs to a frosted card with Prompt, Model, Mode, Space and Created, and **Open** and **Redo**. Scroll: it goes.
3. Press **Randomize**: the date spine folds away and the cards fly to new places. Press it again: a new shuffle. Go to another page and back: the same view and order. Turn the switch to **Timeline**: the spine and the day headers come back.

## Step 5: everyday local, live document work, vision evidence (7 minutes; 0 PCC; about $0.01)

1. **Qwen + Apple** (Qwen 3.5 4B). Attach a `.docx` with **+** and ask her to change a date or a line in its header: while she works, her web shows **Document work**; she returns a new versioned copy. Then ask "What file do I have selected?", "What page do I have open?" and "Summarize what I just copied" (Desktop Bridge switches on under Abilities › Controls › Camera and screen). ($0)
2. **Apple + Paid Cloud**, Claude Sonnet 5.5, with **What they may see › pictures and looks** on. Hold something up and ask "What am I holding?". Open **View vision evidence**: it says "Sent to Claude Sonnet 5.5 on your paid key; local capture slot discarded." and gives the real size in pixels and bytes, never "On this Mac only". (about $0.01)

## Step 6: session 4's web errands, browser computer use and Grok (10 minutes; 0 PCC; about $0.05)

1. **Qwen + Apple**: "Book parking on ParkRDU for a trip leaving January 15th and coming back January 18th." At the sign-in card turn **Keep me signed in** on (her window reopens on the same page), sign in yourself, press **I've signed in**, and stop at payment (pay nothing). Quit LocAI, start it, start the errand again: you are still signed in. ($0)
2. **Apple + Paid Cloud** (Claude Sonnet 5.5 or Gemini 4 Hydrogen) with **Browser computer use** on (Controls › Spending money): "Use LocAI Browser to check the opening hours on https://www.ncmuseumofart.org." She reads the hours; ask her to press a Sign in or Book button: she stops and brings her window forward. (a few cents)
3. **Grok Realtime** with **Cloud voice sessions** and **Tools in cloud voice sessions** on: start, ask "What's on my calendar tomorrow?" and one more question that needs a tool. Leave the Companion page: Mini TIA's spend matches the top bar's. Stop. The top bar keeps "Grok Realtime ≈ $X today". Optional: the same on **Gemini Live · Paid** (Live 1). (a few cents)

## Step 7: VM-off check-ups and replays (about 10 minutes of yours, longer unattended; 0 PCC; $0)

1. **Quit the macOS CI VM completely.**
2. TIA › Check-up › **Health**: **Full check-up** on **Qwen 3.5 4B**, then on **Gemma 4 E4B**. Each finish line shows the score and **Export CSV** right there: download both.
3. **Conversation replay** on Qwen 3.5 4B and on Gemma 4 E4B; Export CSV beside each.
4. Start the CI VM again and send the session the CSVs and anything that did not work: that starts Gate Z (the 6.8.8.10 version, CLOSEOUT, Releases notes, the docs, the pull request for your approval).

## Status and links

- Branch `claude/focused-faraday-4ijoxk`, continued from session 4's green tip `f12f8ad9`. Not released; no pull request. Run 50878456321 on `957dc0d2` was red on three files (each fixed at its cause, GATE_S5's follow-up). The fix's CI run: 50889664451 (sandbox CI) on `9ea3d0e8`, running when this was written; pull only once GitHub Actions shows it green.
- Plan [PLAN](docs/build-contract/v6.8.8.10/PLAN.md); kickoff [SESSION_5](docs/build-contract/v6.8.8.10/SESSION_5.md); report [GATE_S5](docs/build-contract/v6.8.8.10/GATE_S5.md); earlier [GATE_S4](docs/build-contract/v6.8.8.10/GATE_S4.md).
- Questions for Ty: none open (`mh5` closed 12-21).
