# v6.4.4.1 Root-Cause Report

| Defect | Exact cause | Shared repair |
| --- | --- | --- |
| React maximum-update-depth loop | `useGenerateRail(page, active, options)` depended on a fresh ReactNode each render. Its effect wrote an external store, notified App, rebuilt `options`, then published again. | Removed that store/caller and used the existing page-keyed controls portal. |
| New Generate navigation failure | Route selection was valid; mounting the selected Z.ai/Alibaba page immediately entered the loop above. | Registered all four routes with the stable portal path; route ownership itself is unchanged. |
| Topbar provider identity | One ambient `activeProvider` painted Generate, Interact and Accounts despite destination memory already being separate. Connections could write that ambient provider back into Accounts. | Resolve one provider per destination; record provider from page ownership; null/neutral pages do not mutate memory. |
| Rail covering center content | Fixed rail width, pinned width and grid reservation used competing 300/288/272px authorities. Connections could render the pinned rail while reserving no column. | One physical width variable drives all rail forms; reservation derives from it; no-rail routes hide the rail. |
| Short Account center surface | Global 168px floating-composer bottom allowance also applied to Account pages that have no composer. | Remove that allowance only on the three new-provider Account routes and keep their existing internal scroller. |
| Sidebar paddle | Vertical size was measured, but horizontal position came from the selected row, so indented children moved the marker. Collapsed active parents had no target. | Measure row center, anchor x to the shared sidebar gutter, and target the active collapsed parent. |
| Quick Ask centering | The topbar containing block/absolute centering existed, but `.quickask` retained an old 8px left margin from its prior in-flow placement. | Remove the stale child offset; the topbar remains the sole geometry authority. |

## Source-present versus missing

- Provider hierarchy styling was present in the final stylesheet and remains the
  last applicable cascade rule; the recovery slightly strengthens the shared
  parent rule and fixes marker targeting rather than redesigning navigation.
- Bounded results, compact errors and provider-accent loader wiring were present
  in v6.4.4. The mount loop prevented the owner from reaching a trustworthy
  visible state; these paths were preserved and contract-checked.
- Rail controls were present but structurally unsound because the duplicate
  external publication path formed the render feedback loop. They were redirected
  to the established portal rather than disabled.
- Account full-height behavior and independent destination painting were
  incomplete in production and required scoped shared-authority fixes.
