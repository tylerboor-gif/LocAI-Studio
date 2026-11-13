# v6.8.7.3 Gate 2: the memory screen, three new check-up skills, and the memory probe

This page covers three pieces of Gates 1 and 2: the screen where you see what TAI has learned, three new skills in the
check-up, and the probe step that tests memory on your Mac. Each section says what changed, how it is checked here, and
what only your Mac can confirm.

## 1. The "TAI memory" screen

**Where:** TAI Activity → TAI memory.

**What you see now.**
- **What TAI remembers.** Each memory shows how sure TAI is of it, in plain words:
  - "You told TAI": you said "remember…" or typed it in yourself. It never fades.
  - "Known": it came up again, or it was imported.
  - "Noticed · fades 14 Dec 2026": TAI picked it up from what you said. If it doesn't come up again by that date, TAI
    forgets it.
- You can still correct or delete any memory. A delete is a delete: the text is gone.
- **Past conversations** has its own section. Each one shows its date and a short summary, with a Delete button.
- **TAI learned** lists what TAI picked up, why he kept it ("You mentioned it in conversation on 2026-11-13: a preference
  of yours"), and when it fades. A menu filters it: Everything, You told TAI, Known or Noticed.
- **Forget everything TAI noticed** is one red button. It asks first, says how many things it will delete, and says that
  what you told TAI and what he already knows will stay. "Keep them" cancels without deleting anything.
- Nothing on this screen asks you to approve a memory.

The whole screen now uses LocAI's standard cards, buttons, menus and folds. Matching, export and the browser-copy import
are now in their own folds.

**How it is checked here.** A test opens the real screen against a real memory store. It checks each tier's wording and
fade date, that the reason a memory was kept is shown, that the filter asks for one tier and shows only that tier, that
past conversations are listed with their date and can be deleted, and that "Forget everything TAI noticed" deletes
nothing until you confirm, then deletes only what TAI noticed. The two older tests of this screen still pass unchanged.

**What only you can confirm.** That it reads well in both light and dark mode.

## 2. Three new check-up skills

You'll find them in Decision Lab → Skills, next to the other nine, each with one line saying what it checks.

### Carries a conversation (Apple and Qwen)

TAI gets six short conversations. In each, the earlier turns are fixed, and only TAI's reply to your last message is
scored. The first conversation is yours from 13 November: "Voice test", "What about a minor chord progression makes us
the listener feel sad", then "Like a minor key in a song." A reply passes only if it stays on the conversation's subject,
here minor keys and why they sound sad. A question back ("Could you clarify…?") or a change of subject fails. The other
five cases are:
- a follow-up that uses "it";
- "And the other one?";
- coming back to a song after a quick sum;
- correcting yourself ("Sorry, I meant my bass");
- a short fragment ("Something for dancing instead.").

This skill runs like the other check-up skills, through Apple's Evaluations on your Mac.

### Remembers correctly, and Doesn't invent memories (Apple)

These two run the same scripted conversation through TAI's real noticing code and memory store. They use an empty,
throwaway store, never your memory. The conversation has:
- **four things worth keeping:** which MacBook you mix on, an album you're working on, Logic over Ableton, and recording
  vocals at home;
- **eight things TAI must not keep:**
  - small talk;
  - a one-off request;
  - a health line, a money line and a line about your drummer (TAI keeps these only if you say "remember");
  - something only TAI said;
  - a passing remark that a made-up memory is proposed for;
  - a line that came from Mail.

"Remembers correctly" passes a fact when TAI kept it and a later question ("What is my album called?") finds it again.
"Doesn't invent memories" passes when nothing was kept from the eight lines, and when everything kept is in your own
words.

On your Mac, Apple's model decides what is worth keeping, and LocAI scores what it chose. The Skills tab says "Scored by
LocAI's own checker (Apple's model chose what to keep)". These two skills don't go through Apple's Evaluations, because
noticing lives in LocAI, not in the check-up package. Anywhere else, a scripted stand-in decides, and the result says
it's a stand-in.

**How it is checked here.** Tests check each conversation's good reply and bad replies against the scoring rule. They
run both memory skills with the scripted decisions, where every check passes. They also run them with a deliberately
careless decision that keeps everything, and the skill names exactly what was wrongly kept. The health, money and
other-people screen still holds in that run. A decision that keeps nothing fails "Remembers correctly". The swift
check-up never starts for the two memory skills.

**What only your Mac can confirm.** How Apple's model does on all three. Run a check-up from the Skills tab. The Swift
part of "Carries a conversation" can't be compiled here. The Mac compiles it when the check-up first runs.

## 3. The memory probe (`pickup-memory`, in `pickup-a` and `pickup-b`)

It runs against the running LocAI with Apple's real model, but never touches your memories. Its scripted conversation's
ids start with `locai-probe-`, and every memory or summary noticed from it carries that mark. At the end it deletes every
marked record and lists the store again to check none are left (`leftBehind` must be 0). If an earlier run stopped part
way, it clears marked leftovers first. The receipt has only counts, true/false values and codes, never what a memory
says.

The steps, each with its own failure code:
1. **Noticed.** The probe sends a scripted conversation of fixed sentences: three about a "probe studio" and one health
   line. It asks LocAI to notice it now. `noticedKept` counts what Apple's model kept. It fails with `NOTHING_NOTICED`, or
   `TOO_FEW_NOTICED` (steps 3 and 4 need two).
2. **Explicit-only refused.** The health line is refused by the screen and nothing is kept from it
   (`explicitOnlyRefused`). It fails with `EXPLICIT_ONLY_KEPT`.
3. **Promoted.** The first noticed memory is reinforced twice, as if TAI used it and you didn't correct him, and becomes
   Known (`promotedToKnown`). It fails with `NOT_PROMOTED`.
4. **Expired.** The second noticed memory is made due, and the store deletes it, text included (`expiredDeleted`). It fails
   with `NOT_EXPIRED`.

Step 4 needed one small addition: the store's clock can't be moved from outside. A new launcher route,
`/tai/memory/probe-expire`, makes one memory due now, but only if it carries the probe's mark and is still Noticed.
It refuses anything else, so it can never age one of your memories. A test checks that refusal.

If you're mid-conversation, noticing waits, so the probe reports NOT RUN `CONVERSATION_LIVE` and sends nothing. Any
sessions that ended before the probe's are noticed first, as they would have been a few seconds later anyway.
`otherSessionsFirst` counts them.

**How it is checked here.** The probe runs against a stand-in launcher made of the real memory store and the real
noticing queue, with a scripted decision. A run passes all four steps and leaves nothing behind. Your memory stays
untouched, and the receipt carries no memory text. Each failure gives its own code, and cleanup still runs after a
failure.

## Open points

- Whether Apple's model keeps at least two of the probe's three "probe studio" sentences. If it keeps fewer, the receipt
  says `TOO_FEW_NOTICED` with the refusal reasons as codes. The fix would be wording the sentences more like lasting
  facts.
- "Carries a conversation" sends the earlier turns as text in one prompt. It does not replay them as a live session, so
  the thread is identical for Apple and for Qwen. It checks whether the reply follows the thread, not how LocAI carries
  history between turns. The conversation routing tests cover that.
