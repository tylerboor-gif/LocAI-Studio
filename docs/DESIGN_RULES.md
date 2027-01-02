# Design rules

One look across LocAI. Every screen is built from the shared blocks in `src/components/ui/`, styled only by `src/styles/78-ui-blocks.css`, in both light and dark themes. `npm run check:design` enforces the mechanical parts. It also runs before every `npm run build` and in the quick lane.

## The blocks

| Block | Use it for | Rule |
|---|---|---|
| `Surface` (card) | Any card or panel | Translucent glass with depth: backdrop blur, a faint top-edge highlight, a soft layered shadow, tinted by what's behind it. Level 1 sits on the page, level 2 sits on a level-1 surface. One style per level. No opaque white. |
| `Toggle` | Every on/off setting | A real switch with a visible On/Off word. No checkboxes for settings. |
| `Select` | Choosing one of a few options | A styled menu (a button that opens a listbox) instead of every native `<select>`. No bare carets. |
| `Disclosure` | Showing optional detail, off TIA's pages | A labelled button with a chevron instead of a bare "▶" `<details>` toggle. Not used on TIA's pages (see below). |
| `SettingRow` | One setting | Label, one line of help, and the control. No orphan text. On TIA's pages (`SettingLayout` 'beside', provided by the page frames) the control sits on the label's own line and the help is under them at full width. |
| `Field` / `TextArea` | Text and numbers | Sensible widths (`sm` 8 rem, `md` 18 rem, `lg` 28 rem). Never full-bleed unless the content needs it (`full`). |
| `Button` | Actions | `primary`, `secondary`, `quiet` (minor or repeated actions), `danger` (removes or turns off something important). The same four everywhere. There is no rule of one primary button per screen. |
| `Readout` | A measured value | The Live Readings look: a quiet label, a big value, an optional unit, one line of context. |
| `PageColumns` | Page layout | See below. |
| `Stat`, `StatStrip` | A key number | A quiet label, a big number coloured by its tone (red failed, amber needs Ty, green good, otherwise grey), one line of context, an optional action. A strip of them opens a page. |
| `StackedBars`, `MiniBar`, `HueLegend` | A small chart | Days as stacked bars (a day is a button); one folded line's mini bar; the colour key. Colour means something. |
| `ChipFilter` | Filtering a list | One row of chips with counts. The selected chip is the black pill. No dropdown filters, no second row. |
| `Badge` | An outcome or status | Coloured only where it carries news (failed, needs a look, verified); everything else is grey. Reads carry none. |
| `Popover` | A long collection, or detail on demand | A scrollable dialog over the page; Escape or the backdrop closes it. The page itself never grows. |
| `CardGrid`, `Card`, `CardSection` | Settings and items on TIA's pages | Compact cards in an auto-fill grid (about 280 px). A card has its title, its status chip and its control on one line, the description under it, then any sub-choices. |
| `SettingLayout` | Where a setting's control sits | `kind="beside"` puts a `SettingRow`'s control next to its label (TIA's pages); the default is the plain row. |

**Keyboard and screen readers come with the blocks.**
- `Toggle` is `role="switch"` with `aria-checked`.
- `Select` is a listbox: arrow keys, Home and End move; Enter or Space chooses; Escape closes; typing a letter jumps.
- `Disclosure` sets `aria-expanded`.
- `ChipFilter` and `Segmented` are radio groups; `Tabs` are tabs. They share the arrow, Home and End keys.

## One page-layout grid

Each page has **one column structure from top to bottom**; no layout switch halfway down.
- `PageColumns` gives a main column (instruments, lists, long content) and a side column (settings). On windows narrower than 1,100 px it becomes one column.
- A page either uses both columns all the way down or a single column all the way down.
- A block is as tall as its content. A short block doesn't stretch to match a tall neighbour, and it never sits alone in a wide pane.

**A page's own views stand in its header row, beside the title.** A page with views of its own (Squad, Global Ledger, Decision Lab, Check-up, About, Test Bench) publishes them with `LocalSurfaceHeader`; nothing floats over the page's body and no page draws a second bar.
- The chosen view is the accent-tinted pill, `.page-header-nav button.on`, the same on every one of these pages. It is defined once, in `78-ui-blocks.css`. The black pill is for a `ChipFilter` over a list, never for a page's views.
- Tabs that switch a part of a page stay in the body (`Tabs`): Abilities' four rooms, Memory's under its key numbers, the second row inside Check-up, and a Hub job's own.

Floating TAI (the Mini orb) never covers page controls. While it's docked, workspace pages reserve space at the bottom so every control can be scrolled clear of it.

## Copy is for Ty, not for builders

- Write what the setting does and what happens next, in plain words. Don't explain where a component came from ("Moved here from Decision Lab…"), and don't use internal names, ledger terms or version numbers.
- Name things the way Ty would: "Let remote requests view this Mac’s screen or camera", not "lookSenses".
- One line of help under a setting. No caret folds on TIA's pages: detail opens on demand, in a popover, an inspector or a tab.
- Honest states only: say what is true now ("Off · turned off from your phone"), never what was only requested.

## TIA's pages: Ty's rules

The reference for TIA's content areas is [`docs/reference/tia-design/README.md`](reference/tia-design/README.md) (Activity and Abilities mockups, locked 2026-11-28). Follow its practices, not its pixels.

- **A toggle sits beside its label.** Never a wide row with the label at the far left and the control at the far right. "I should not have to turn my head from reading a toggle's description to see the toggle."
- **Visual first.** Open a page with something the eye lands on (a small chart, a big number, a status card), then the words. Colour means something: red failed, amber needs Ty, green verified or on; normal states are grey.
- **No long scrolling lists or menus.** Filters are one row of chips with counts, groups are tabs, history folds into one summary line per day, and a long collection opens in a scrollable popover.
- **Toggles and pills, never checkboxes.**
- **Two selected styles, by what is chosen.** A list's filter (`ChipFilter`, `.ui-chip.is-selected`): the black pill. A page's views in its header row (below): the accent-tinted pill.
- **No caret folds.** Detail opens on demand (a popover, an inspector or a tab); an inspector appears only when something is picked.
- Actions are labelled pill buttons in one row, visible, not hidden behind hover or a caret.
- Descriptions wrap at their card's width (`text-wrap: pretty`); no narrow hard-coded widths.

## What the lint checks

`node scripts/check-design-rules.mjs` fails on any of these outside `src/components/ui/`:

1. A raw checkbox (`type="checkbox"`) in a `.tsx` file. Use `Toggle`.
2. A native `<select>` in a `.tsx` file. Use `Select`.
3. A new ad-hoc card style:
   - a CSS class whose name contains "card" that wasn't already defined before this rule;
   - or an inline style with both `boxShadow` and `borderRadius`.

   Use `Surface`.
4. **A caret fold on TIA's pages** (a `<Disclosure>` or `<details>` in a TIA file, as `TIA_FILES` in `scripts/check-design-rules.mjs` lists them). The count per file is `tiaFolds` in the allowlist and may only shrink. The one exception is raw diagnostics behind an explicit "Diagnostics" fold (a title or summary saying Diagnostics), which is not counted.

On TIA's pages the checkbox, `<select>` and opaque-card rules have no allowlist: the count must be zero.

**Grandfathered code.** Code from before v6.8.6.4 is listed per file and per count in `scripts/design-rules-allowlist.json`.
- The list only shrinks. A file may lose violations but never gain them, and a file not on the list may have none.
- After converting a screen, run `node scripts/check-design-rules.mjs --update` to shrink the list.
- The two reference pages (Test Lab → Native capabilities and TAI Voice) are not on it.

**The "leave it better" rule.** Any screen a build touches gets converted to the blocks in that build. The full sweep of the remaining screens is the next design build.

## Checking a page

Look at it in both light and dark themes (macOS Appearance). Before-and-after screenshots go in the pull request description, never into git (house rule 8).
