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

Baseline `main` 25bb2ff1 against the branch on the same frozen data. The whole journey ran at feb2b7f6, at 390 px
with touch and at 1440 and 1920 px with a mouse, light and dark, two passes per side. Each later fix touched
only the phone, so every 390 px screen of the phone groups was captured again on the fixed branch, last at
c1b888c5. Screens whose image changed since the previous review were reviewed again, by exemplar, against `main`.

| Class | Pairs |
| --- | ---: |
| Identical | 270 |
| Within noise | 46 |
| Changed above noise, all looked at by exemplar | 3770 |
| Not comparable | 364 |
| Total | 4450 |

Every not-comparable pair, by reason:

| Pairs | Reason |
| ---: | --- |
| 306 | An open picker covers the field on both versions; the same field is compared on another screen of its group |
| 32 | An open picker covers the field on both versions; the same field is compared in another group |
| 12 | The graph Legend control is absent on both versions |
| 4 | The Audit entry expansion is absent on both versions |
| 4 | The select is disabled on both versions, so no picker opens |
| 4 | `graphs/local-neighborhood--select-2-status-{open,closed}-{light,dark}-390`: on the branch the open Controls panel covers the field after the column scrolls, as the panel covers the details on `main`; the same Status field is compared elsewhere |
| 2 | `server-tour-{light,dark}/server-admin-audit--select-1-decision-open-*-390`: the Audit Decision select is hidden on both versions; `main` recorded no entry |

The must-have pairs (Neighborhood at every stage, lineage overview cards, 3116 pairs) are 77 identical, 34 within
noise, 2645 changed and 360 not comparable; every one judged worse in review was fixed or is listed under Follow-ups. The 1440 px pairs that are
not pixel-identical (1666) are 45 within noise and 1621 changed: the select face and frame, the button
hierarchy and the list pattern, plus the header and sidebar changes accepted as intended.

The select face changes every plain select, on the desktop too. Select pairs at 390 px: 828 changed, 166 not
comparable. At 1440 px: 55 identical, 29 within noise, 788 changed, 182 not comparable.

Canvas room at 390 px, `main` against the branch per stage, is in [canvas-room-390.md](canvas-room-390.md): 108
rows, none reads no. In every full-screen lineage row the cards keep `main`'s size, nothing on them is cut, the
centre and its direct neighbours show at first view without scrolling inside the window, and the Exit full screen
control is on screen.

Regressions found in review and fixed on the branch: select size in small labels (feb2b7f6), stacked inspector
labels showing through (d1f4065a), the close button's focus ring (db9aa1c5, then c1b888c5), tabs left hidden in a
strip (2037a5e2, then e4cd7cba, with no tap target while hidden, 08ef286d), the save error pinned over a field
(e4ef7390, then c1b888c5), and the Neighborhood drawing left past the bottom of the screen after full screen
(c0d04a97).

Stacked details labels show through one another for a moment as each label hands over to the next. A scan of
every scroll offset of Order's details at 390 px counts offsets where two overlapping labels both show text:
`main` 1752 of 2195, the branch 90 of 2516. Relationships under Agent context, which the review saw, is among
them on both versions (about 31 offsets on `main`, 24 on the branch), so it is inherited.

Two lists stay in `main`'s layout: Proposals and Agent connections (from the person menu). `RecordList`'s
narrow-pane form boxed the proposal titles and cut Revoke at 1440 px, so both kept `main`'s rows; Revoke has the
destructive outline. Model relationships has no row actions and is out of scope. Integrator, 2 Dec.

### Follow-ups

Smaller than the gate's bar (nothing broken, hidden or cut for good), left for later, one pair each:

| Place | What a reader sees | Pair |
| --- | --- | --- |
| Details close button on touch | The "x" sits about 4 px below the line of its label's text | `graphs/local-full-graph-network--node-selected-390` |
| Proposals and Agent connections | Their own row markup rather than the shared list | Migrate them to `RecordList` once it keeps a table in narrow panes |
| Access check at 390 px | The admin section nav scrolled partly under the Admin header; both versions match at the top of the page | `server-tour-light/server-admin-access-check--select-1-action-closed-light-390` |
