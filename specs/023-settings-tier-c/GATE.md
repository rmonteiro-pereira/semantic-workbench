# Gate record: Settings Tier C

## Decisions that shape the gate

- **Where 44 px applies.** At 760 px and less and on any coarse pointer, every control's hit area is at
  least 44 × 44 px; a desktop with a mouse keeps main's density. Integrator, 29 Nov.
- **Graph and lineage canvas cards are outside the 44 px rule.** Cards drawn inside the zoomed layer of a
  graph or lineage canvas (React Flow's `.react-flow__node`) keep their drawn size, because they are painted
  at the canvas zoom and a touch user zooms the canvas itself. The first attempt sized card actions by
  44 px divided by the zoom and collapsed the Neighborhood cards at 390 px, so the canvas code is main's.
  Toolbars, full-screen and zoom buttons, the inspector and Back keep the floor; `touchTargetProblems`
  skips only elements inside a canvas card, and `tests/touch-targets.test.ts` shows a small toolbar
  button still failing. Integrator, 1 Dec.

- **How a 390 px graph or lineage stage passes.** The 44 px toolbars above a canvas are part of the spec, so
  at 390 px with touch a canvas stage is judged on its cards and readability, not on pixels. It passes when the
  cards and edges are drawn at main's size and nothing on them is cut; at first view the focused or centre card and
  its direct neighbours show without a page scroll; every card can be reached by pan, zoom or page scroll; and after
  full screen and Back the stage returns to the same state as main. If the stage sits so low that the centre card
  needs a page scroll, the stage is shortened to fit an 844 px screen. At 1440 px the stage stays identical to main
  or each difference is explained. Integrator, 1 Dec.

- **A phone canvas keeps main's drawing room.** At 760 px and less each graph and lineage canvas has a minimum
  height equal to main's measured room at 390 px, and the workspace column scrolls instead of squeezing it:
  Graph 597 px, Neighborhood 517 px (205 px above the open inspector); a lineage stage 512 px while the "Lineage
  around" line shows and 550 px without it, 350 px and 388 px for a table's lineage, 540 px and 571 px for a mapping, and 32 px less when the "Selected path" button shares the bar without that line.
  Toolbars stay 44 px and cards keep main's fitted size. A strip of page outside the canvas is always on screen to swipe, and a tapped card brings the details
  heading into view; `test:responsive` checks both at 390 × 844 with touch. A table's Lineage tab opens with its
  whole stage in view, so its centre and direct neighbours show without a scroll; `test:lineage` checks it at 390 × 844.
  Every lineage stage is kept wholly in view as its bars change. Full screen is shorter than main's because its
  bars are 44 px, which is accepted; it passes on cards at main's size, nothing on them cut and the centre and its
  direct neighbours at first view, so in full screen a lineage stage keeps main's full-screen height (contract 618 px
  with the "Lineage around" line and 695 px without, table 637 and 695 px) and the view scrolls inside the window.
  Integrator, 2 Dec. Full screen and Back are compared
  stage by stage with main in the journey. This replaces the earlier rule that shortened a stage to fit the
  screen. Integrator, 1 Dec.

- **Sidebar names on touch take up to three lines.** The 44 px row buttons leave a file or project name less
  width, so on a coarse pointer the name may wrap to three lines before it is cut, with the full name in the
  tooltip. A mouse keeps main's two lines. `test:trash` asserts three lines on touch and two otherwise.
  Integrator, 1 Dec.

- **Covered while a layer is open.** At 390 px the header file name may wrap to a second line that the open New
  metric dialog covers, and the open Settings popover covers sidebar rows. A modal covers an inert page and a popover
  covers what is under it while open, as the accepted Controls panel does; the name and rows are whole once they close.
  Integrator, 2 Dec.

## Guards

| Guard | On `main` 25bb2ff1 | On the branch |
| --- | --- | --- |
| `tests/select-field-only.test.ts` | 41 native selects in 28 files | 0 |
| `tests/button-kinds.test.ts` | 47 rules where a screen class paints its own button look | 0 (row, tree, canvas, link-in-row and settings-row classes listed with reasons) |
| `test:controls` | 2,226 controls under 44 px at 390 px | every control on 64 screens at least 44 px, one primary per area |

## Failures inherited from `main`

| Suite | Assertion | Proof on `main` 25bb2ff1 |
| --- | --- | --- |
| `test:responsive` | `responsive-ui-tests.ts:628` (`:547` before the 390 touch check was added), the zoom after leaving Graph full screen is not restored | Same assertion on 25bb2ff1 (expected `matrix(1.00515, …)`, received `matrix(0.598185, …)`), after both 390 × 844 Neighborhood checks pass |
| `test:graph` | Neighborhood pane 458.6 px against a 480 px minimum | Same value in the 021 gate on `main` |
| `test:lineage` | UBL first view over 2 s | Same assertion in the 021 gate on `main` |

## Flaky suites inherited from `main`

Each suite ran five times on each version, one worker, on the same machine after the journey.

| Suite | Assertion that flakes | `main` 25bb2ff1 | Branch 9bae9113 |
| --- | --- | --- | --- |
| `test:admin` | The rollback "Dry-run result" region is not found in time | 4 of 5 failed | 1 of 5 failed |
| `test:theme` | The first `.react-flow__edge-path` is still hidden | 1 of 5 failed | 1 of 5 failed |

## Clipping inherited from `main`

| Place | What is clipped | Note |
| --- | --- | --- |
| Neighborhood walk trail at 390 px | The breadcrumb scrolls sideways and its start is hidden at the left edge | Clipped on `main` too; the touch-size Back and Forward buttons hide a few more characters. Wrapping the trail breaks `responsive-ui-tests.ts:459`. Left for a later fix, not 023 work. |
| Neighborhood walk-trail chip at 390 px | The current concept's chip in the trail is cut at the right edge | Same cut on `main`; it scrolls with the trail above. Integrator, 1 Dec. |

## Whole-journey comparison

Baseline `main` 25bb2ff1 against the branch frozen at 61b44c00, at 390 px with touch and 1440 px with a
mouse, light and dark, two passes per side. The pair ledger, the coverage exceptions and the must-have
pairs (Neighborhood at every stage, lineage overview cards) are in the journey hand-over; the visual
review of the changed pairs follows in this file once it is done.
