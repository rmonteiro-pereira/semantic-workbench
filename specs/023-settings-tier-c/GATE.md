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

## Guards

| Guard | On `main` 25bb2ff1 | On the branch |
| --- | --- | --- |
| `tests/select-field-only.test.ts` | 41 native selects in 28 files | 0 |
| `tests/button-kinds.test.ts` | 47 rules where a screen class paints its own button look | 0 (row, tree, canvas, link-in-row and settings-row classes listed with reasons) |
| `test:controls` | 2,226 controls under 44 px at 390 px | every control on 64 screens at least 44 px, one primary per area |

## Failures inherited from `main`

| Suite | Assertion | Proof on `main` 25bb2ff1 |
| --- | --- | --- |
| `test:responsive` | `responsive-ui-tests.ts:547`, the zoom after leaving Graph full screen is not restored | Same assertion on 25bb2ff1 (expected `matrix(1.00515, …)`, received `matrix(0.598185, …)`), after both 390 × 844 Neighborhood checks pass |
| `test:graph` | Neighborhood pane 458.6 px against a 480 px minimum | Same value in the 021 gate on `main` |
| `test:lineage` | UBL first view over 2 s | Same assertion in the 021 gate on `main` |

## Whole-journey comparison

Baseline `main` 25bb2ff1 against the branch frozen at 61b44c00, at 390 px with touch and 1440 px with a
mouse, light and dark, two passes per side. The pair ledger, the coverage exceptions and the must-have
pairs (Neighborhood at every stage, lineage overview cards) are in the journey hand-over; the visual
review of the changed pairs follows in this file once it is done.
