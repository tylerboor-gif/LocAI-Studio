# Design rules

One look across LocAI. Every screen is built from the shared blocks in `src/components/ui/`, styled only by `src/styles/78-ui-blocks.css`, in both light and dark themes. `npm run check:design` enforces the mechanical parts. It also runs before every `npm run build` and in the quick lane.

## The blocks

| Block | Use it for | Rule |
|---|---|---|
| `Surface` (card) | Any card or panel | Translucent glass with depth: backdrop blur, a faint top-edge highlight, a soft layered shadow, tinted by what's behind it. Level 1 sits on the page, level 2 sits on a level-1 surface. One style per level. No opaque white. |
| `Toggle` | Every on/off setting | A real switch with a visible On/Off word. No checkboxes for settings. |
| `Select` | Choosing one of a few options | A styled menu (a button that opens a listbox) instead of every native `<select>`. No bare carets. |
| `Disclosure` | Showing optional detail | A labelled button with a chevron instead of a bare "▶" `<details>` toggle. |
| `SettingRow` | One setting | Label, one line of help, and the control on one row. No orphan text. |
| `Field` / `TextArea` | Text and numbers | Sensible widths (`sm` 8 rem, `md` 18 rem, `lg` 28 rem). Never full-bleed unless the content needs it (`full`). |
| `Button` | Actions | `primary` (the one main action), `secondary`, `quiet` (minor or repeated actions), `danger` (removes or turns off something important). The same four everywhere. |
| `Readout` | A measured value | The Live Readings look: a quiet label, a big value, an optional unit, one line of context. |
| `PageColumns` | Page layout | See below. |

**Keyboard and screen readers come with the blocks.**
- `Toggle` is `role="switch"` with `aria-checked`.
- `Select` is a listbox: arrow keys, Home and End move; Enter or Space chooses; Escape closes; typing a letter jumps.
- `Disclosure` sets `aria-expanded`.

## One page-layout grid

Each page has **one column structure from top to bottom**; no layout switch halfway down.
- `PageColumns` gives a main column (instruments, lists, long content) and a side column (settings). On windows narrower than 1,100 px it becomes one column.
- A page either uses both columns all the way down or a single column all the way down.
- A block is as tall as its content. A short block doesn't stretch to match a tall neighbour, and it never sits alone in a wide pane.

Floating TAI (the Mini orb) never covers page controls. While it's docked, workspace pages reserve space at the bottom so every control can be scrolled clear of it.

## Copy is for Ty, not for builders

- Write what the setting does and what happens next, in plain words. Don't explain where a component came from ("Moved here from Decision Lab…"), and don't use internal names, ledger terms or version numbers.
- Name things the way Ty would: "Let your phone look at this Mac", not "lookSenses".
- One line of help under a setting. Longer explanations go in a `Disclosure`.
- Honest states only: say what is true now ("Off · turned off from your phone"), never what was only requested.

## What the lint checks

`node scripts/check-design-rules.mjs` fails on any of these outside `src/components/ui/`:

1. A raw checkbox (`type="checkbox"`) in a `.tsx` file. Use `Toggle`.
2. A native `<select>` in a `.tsx` file. Use `Select`.
3. A new ad-hoc card style:
   - a CSS class whose name contains "card" that wasn't already defined before this rule;
   - or an inline style with both `boxShadow` and `borderRadius`.

   Use `Surface`.

**Grandfathered code.** Code from before v6.8.6.4 is listed per file and per count in `scripts/design-rules-allowlist.json`.
- The list only shrinks. A file may lose violations but never gain them, and a file not on the list may have none.
- After converting a screen, run `node scripts/check-design-rules.mjs --update` to shrink the list.
- The two reference pages (Test Lab → Native capabilities and TAI Voice) are not on it.

**The "leave it better" rule.** Any screen a build touches gets converted to the blocks in that build. The full sweep of the remaining screens is the next design build.

## Checking a page

Look at it in both light and dark themes (macOS Appearance). Before-and-after screenshots go in the pull request description, never into git (house rule 8).
