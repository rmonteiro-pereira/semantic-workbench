# Feature Specification: Settings Tier C (Touch Targets, One Select, One List Pattern, One Button Hierarchy)

**Feature Branch**: `023-settings-tier-c`

**Created**: 2026-11-29

**Status**: Draft

**Input**: Main's ruling of 26 Nov on the settings review (`SETTINGS-DECISIONS.md` in the orchestration
notes) put four app-wide fixes in tier C: 44 px touch targets everywhere, the design-system Select
everywhere, one list and row-action pattern, and one button hierarchy. Release 021 already did them inside
Settings and Admin. Main's ruling of 29 Nov makes the rest of the app its own feature with its own
whole-journey gate, merged independently of 022.

## Scope

| Item | What it delivers | Review findings |
| --- | --- | --- |
| Touch targets | Every button, link-button, checkbox, radio, select, tab, menu item and toolbar control has a hit area of at least 44 × 44 px at phone width and on touch screens. | 4 |
| One Select | The Select that Admin uses (`SelectField`: the native element, kept for keyboard and screen readers, in the app's face, colours and focus ring, writing out a chosen value that does not fit) moves to the shared components and replaces every native `<select>` outside Admin. | 11 |
| One list and row-action pattern | Lists of records with row actions use one component (`RecordList`: a table on wide screens, labelled cards on a phone) or, for dense data tables and the change list, the same actions cell: named buttons, the same order (open, edit, move, then destructive last), destructive in the danger style. | 8 |
| One button hierarchy | Three kinds of button and no others: primary (filled, at most one per area), secondary (the default outline), destructive (danger outline for a row action, filled danger only in the confirmation). Link-styled buttons only for navigation inside text. Disabled buttons say what enables them. | 7, 16, 17, 47, 54 |

The review findings are those of the 021 settings review (`SETTINGS-REVIEW.md`, measured in
`specs/021-loose-ends/settings-review/findings.md`); inside Admin they are already fixed.

## Reference

There is no approved mock for these screens. The reference is the released app, `main` at `25bb2ff1`, and
the Admin patterns main accepted in 021 (`SelectField`, `RecordList`, `primary`, `danger`, the
danger-outline row action). The feature keeps the visual identity: the app's own tokens and components,
no new look, no new dependency. A screen changes only in the four ways above; anything else that differs
in the journey comparison is a regression.

## Inventory (main `25bb2ff1`, outside `src/app/admin/`)

Counted with grep over `src/app/**/*.tsx`; the counts are the work list, re-checked by T002.

| What | Count | Where |
| --- | --- | --- |
| Native `<select>` to replace | 41 in 28 files | metrics 6 (`MetricFilterControls` 4, `MetricWizard`, `Explanation`), projects 7, odcs 6, graph 5, edit 5, scm 3, attributes 2, governance 2, validation 2, compile 1, mappings 1, workspace 1 |
| Buttons to place in the hierarchy | 407 in 124 files | scm 64, graph 52, projects 50, workspace 49, odcs 43, edit 27, mappings 17, proposals 15, metrics 14, compile 12, mesh 12, agent 11, attributes 11, validation 8, auth 7, item-diff 6, editor 4, agent-context 2, governance 2, usage 1 |
| Button styles in use | 56 static classes plus 27 computed ones | `primary` 54, `danger` 9, `link` 7, and 53 screen-specific classes such as `item-delete`, `row-delete`, `scm-remove-remote`, `odcs-link`, `kpi-edit` |
| Checkboxes and radios (touch targets) | 23 checkboxes, 7 radios | across the same areas |
| Lists and tables of records with row actions | 11 in 10 files | Agent connections from the person menu (`auth/AgentConnectionsDialog`), Trash (`projects/Trash`), proposals (`proposals/ProposalList`), mesh imports (`mesh/ImportsSection`), metrics (`metrics/MetricsTable`), contract properties (`odcs/PropertiesTab`), dataset tables (`odcs/DatasetPage`), contract overview (`odcs/ContractOverview`), model relationships (`graph/ModelOverview`), attributes (`attributes/AttributeList`), source-control changes (`scm/ChangeGroup`) |
| Screens in the journey that change | 24 | workspace shell (sidebar, header, person menu), graph (full, neighborhood, overview), ODCS (contract overview, dataset page, properties, lineage), metrics (table, wizard, explanation), mappings, attributes and governance sections, validation and SHACL, source control (changes, diff, commit, branches, remotes), proposals, project dialogs (new file, import, export, rename and delete), Trash, compile dialog, item editors (add item, RDF add, item editor), mesh imports, agent panel and context, Agent connections dialog |

Admin (already done in 021) has 55 buttons and 7 checkboxes; T003 only measures its touch targets, since
finding 4 counted Admin too.

## Decisions taken here, reversible, so no owner decision blocks the work

- **Where 44 px applies** (accepted by the integrator on 29 Nov as a reversible layout choice): at phone
  width (760 px and less, the app's phone breakpoint) and on any coarse pointer, the hit area of every
  control is at least 44 × 44 px. A desktop with a mouse keeps today's density, so the desktop screens do
  not change. Finding 4 was measured at 390 px. Making 44 px apply on desktop too is one token value.
- **Graph and lineage canvas cards are outside the 44 px rule** (integrator's layout choice, 1 Dec):
  cards drawn inside the zoomed layer of a graph or lineage canvas (React Flow's `.react-flow__node`)
  keep their drawn size, because they are painted at the canvas zoom and a touch user zooms the canvas
  itself; a floor there grows every card at every zoom level and broke the Neighborhood view. The rule
  is narrow: graph and lineage toolbars, full-screen and zoom buttons, the inspector and Back keep the
  44 px floor at touch, and `touchTargetProblems` still reports them.
- **A phone canvas keeps main's drawing room** (integrator's layout choice, 1 Dec): at 760 px and less,
  the 44 px toolbars above a graph or lineage canvas no longer take its height. Each canvas has a
  minimum height equal to main's measured room at 390 px (Graph 597 px, Neighborhood 517 px or 205 px
  above the open inspector; a lineage stage 512 px while the "Lineage around" line shows and 550 px without
  it, 350 px and 388 px for a table's lineage, 540 px and 571 px for a mapping, and 32 px less when the "Selected path" button shares the bar without that line), and the workspace column
  scrolls instead. Toolbars stay 44 px and cards
  keep main's fitted size. Every canvas stays shorter than an 844 px screen, so a strip of page outside
  it is always there to swipe, and a tapped card's details heading is on screen. A table's Lineage tab opens
  with its whole stage in view, so the centre card and its direct neighbours show without a scroll. Every
  lineage stage is kept wholly in view as its bars change. In full screen a lineage stage keeps main's
  full-screen height (618 px with the "Lineage around" line and 695 px without for a contract, 637 px and
  695 px for a table) and the view scrolls inside the window, so cards keep main's size.
- **Hit area, not always a bigger box**: a checkbox or radio gets its 44 px through its label row; an
  icon button through its padding. Text size does not change.
- **Toolbar selects** (graph and lineage toolbars) use the same Select in its compact form: same face,
  colours and focus; height 44 px only where the touch rule applies.
- **One shared home**: `SelectField` and `RecordList` move from `src/app/admin/` to `src/app/components/`,
  Admin imports them from there, and their tests move with them.

## Measured on `main` `25bb2ff1` (T001, T002)

- The grep counts above hold on the branch head: 41 native selects in 28 files (the guard test lists the
  same), 407 buttons in 124 files, 56 static button classes, 23 checkboxes and 7 radios.
- `test:controls` at 390 px over the 64 screens of the capture tour (63 reached; `mapping-graph` timed out
  on its first click, as in other tours): **2,226 controls under 44 px**, of which 970 buttons, 915
  checkboxes (890 in the query composer's field list), 121 links, 87 typed buttons, 39 text fields,
  32 status buttons, 22 tabs, 14 disclosures and 12 selects. Every screen has some; Admin's 11 sections
  have 13 to 26 each.
- No area shows two primary buttons at 390 px. The hierarchy work is therefore about screen-specific
  looks: 47 CSS rules in which a screen's own button class sets its colour, fill or border
  (`tests/button-kinds.test.ts`).

## Out of scope

New controls (a combobox for typed lists, finding 12), new colours or type, Admin screens beyond the
touch-target check, the screens 022 adds (they adopt the shared components at integration), and any
behaviour change.

## User stories

### US1 Touch every control on a phone (P1)

A person on a phone taps any button, checkbox, select, tab or menu item on any screen without hitting
its neighbour.

**Acceptance**:
1. At 390 px, light and dark, a browser scan of every journey screen finds no visible interactive element
   with a hit area under 44 × 44 px (the scan covers Admin too).
2. At 1440 px with a mouse, every screen measures the same as `main` (no layout change).
3. No text is clipped or ends in an ellipsis because a control grew.

### US2 Every dropdown looks and works the same (P1)

Every dropdown in the app is the shared Select: the app's face and colours, the visible focus ring, and
the whole chosen value readable.

**Acceptance**:
1. `grep '<select' src/app` finds only the shared Select component.
2. Each replaced select keeps its name, options, keyboard use and value handling; every existing test that
   drives it passes unchanged.
3. The clipping scan finds no select that cuts its chosen value at 390 and 1440 px.

### US3 Lists act the same everywhere (P2)

Every list of records offers its row actions the same way, in the same order, with the destructive one
last and in the danger style, so a person never has to learn a screen's own convention.

**Acceptance**:
1. All lists with row actions use `RecordList` or its actions cell, except Proposals and Agent connections,
   kept in `main`'s layout because `RecordList`'s narrow-pane form boxed titles and cut Revoke at 1440 px. Each
   row action is a named button (no "Actions" button that opens actions). Model relationships has no row
   actions and is out of scope.
2. At 390 px the lists read as labelled cards with no sideways scroll.
3. Destructive row actions open the shared confirmation, as in 021.

### US4 One button hierarchy (P2)

Each screen area has at most one primary action; other actions are secondary; destructive actions use
the danger style; a disabled button says what is needed to enable it.

**Acceptance**:
1. The button styles in the CSS reduce to primary, secondary, destructive and the link-in-text form; the
   screen-specific button classes keep only layout, not look.
2. A scan of every journey screen finds no area with two primary buttons.
3. Disabled buttons are visibly disabled in light and dark (finding 54) and have a hint (finding 47).

## Success criteria

- Every story's acceptance holds on the branch; full gate green except failures inherited from `main`.
- Whole-journey comparison against `main` `25bb2ff1`, light and dark, 390 and 1440 px, every state stage,
  with zero unaccepted regressions; every changed screen differs only in the four ways above.
- No new dependency; `docs/theme.md` and `ARCHITECTURE.md` name the shared Select, RecordList, the button
  kinds and the touch-target token.
