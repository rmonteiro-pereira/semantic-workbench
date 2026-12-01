# Tasks: Settings Tier C

**Input**: [spec.md](./spec.md), [plan.md](./plan.md)

Format: `- [ ] ID [Story] Description. Proof: what shows it works.` Every code task ends with its own
targeted test green and the formatter applied. No task edits an existing test only to make it pass.

## Phase 1: Facts and checks (Claude)

- [x] T001 Re-count the inventory in `spec.md` on the branch head (selects, buttons, button classes,
  checkboxes and radios, record lists, journey screens). Proof: the counts in `spec.md` match a recorded
  grep.
  Done: counts unchanged on the branch head; see "Measured on main" in `spec.md`.
- [x] T002 Measure today's touch targets: run the new scan on `main` `25bb2ff1` at 390 px over every journey
  screen, Admin included. Proof: a count of controls under 44 px per screen, recorded here.
  Done: 2,226 controls under 44 px on 63 reached screens (`bun scripts/controls-check.ts REPORT_DIR`
  on midgard); per kind in `spec.md`.
- [x] T003 [US1] Add `touchTargetProblems(page, within)` to `scripts/helpers/` and a browser test that fails
  on `main`. Proof: the test fails on `main` and names the controls.
  Done: the gate suite `test:controls` (`scripts/controls-check.ts`), in `gate-suites.ts`, the pipeline
  matrix and `docs/development.md`; it fails on `main` with 2,226 problems.
- [x] T004 [US4] Add a primary-count check (at most one `button.primary` visible per area) and a failing
  guard for the hierarchy. Proof: as T003.
  Done: `primaryButtonProblems` runs in `test:controls`; `main` has no area with two primaries at 390 px,
  so it guards against regressions. The failing guard is `tests/button-kinds.test.ts`: 47 CSS rules on
  `main` where a screen's own button class sets its colour, fill or border. T012 maps each class to a
  kind, or lists it in the test's `NOT_ACTION_LOOKS` with the reason (sidebar rows, tree items, toggles).
- [x] T005 [US2] Move `SelectField` to `src/app/components/` with its CSS and tests; Admin imports it from
  there; add the compact toolbar form. Proof: Admin tests and `test:admin` pass unchanged.
  Done for the move (the compact form goes with T008, where toolbars need it): Admin imports
  `src/app/components/SelectField.tsx`; class names in `admin.css` renamed with the same specificity and
  order. Admin captures (`scripts/ui-review/admin-states.ts`, 64 images) before and after are identical
  apart from run timestamps and one loading stage caught at a different moment; Admin tests, `test:admin`
  and `bun run check` pass on midgard.
- [x] T006 [US3] Move `RecordList` to `src/app/components/` and export `RowActions`. Proof: as T005.
  Done with T005; `RecordList` takes a frame `className` (Admin passes `admin-table`).

## Phase 2: One Select (US2, Sol, Wed 2)

- [ ] T007 [US2] Replace the selects in metrics, projects and odcs (19). Proof: their browser scripts and
  unit tests pass unchanged; clipping scan clean at 390 and 1440 px.
- [ ] T008 [US2] Replace the selects in graph, edit, scm, attributes, governance, validation, compile,
  mappings and workspace (22). Proof: as T007, plus `test:ui` and the toolbar captures.
- [x] T009 [US2] Guard: a test that fails when a native `<select>` appears outside the shared component.
  Proof: the test fails on `main`.
  Done early: `tests/select-field-only.test.ts` lists the 41 selects in 28 files.

## Phase 3: Touch targets and button hierarchy (US1, US4, Sol, Thu 3)

- [x] T010 [US1] The `--touch-target` token and the rules for buttons, selects, tabs, menu items, checkbox
  and radio rows. Proof: T003's test passes at 390 px; 1440 px with a mouse measures as `main`.
- [x] T011 [US4] Add `button.destructive`; replace `admin-remove`, `item-delete`, `row-delete`,
  `scm-remove-remote` and every other destructive look. Proof: a list of the classes replaced.
  The shared outline replaces `admin-remove`, `item-delete`, `row-delete`, `scm-remove-remote`,
  `agent-connection-revoke`, `settings-action-destructive` and `stale-overwrite`.
- [x] T012 [US4] Reduce the 53 screen-specific button classes to layout only, each mapped to primary,
  secondary, destructive or link-in-text; at most one primary per area. Proof: T004's test passes; a table
  of class to kind in this file.

  | Class | Kind or role |
  | --- | --- |
  | `agent-connection-revoke`, `item-delete`, `row-action` / `row-delete`, `stale-overwrite` | Destructive. The row and editor classes keep placement. |
  | `area-show-all`, `inspector-close`, `workspace-close` | Secondary |
  | `git-banner-action` and the banner dismiss button | Secondary |
  | `suggestions-count`, `kpi-edit`, `metrics-add-attributes`, `catalog-edit` | Secondary |
  | `lineage-hops-list`, `lineage-path-toggle`, `lineage-path-action` | Secondary |
  | `odcs-link`, including `fk`, and `odcs-lineage-link` | Secondary |
  | `attribute-inherited`, `link-button` | Link in text |
  | `nav`, `sidebar-row`, `workspace-scrim` | Sidebar navigation and drawer surface |
  | `document`, including invalid files, and `project-toggle` | Project tree rows |
  | `grouping-trigger`, `grouping-item` | Graph choice picker and option rows |
  | `proposal-row`, `scm-file`, `scm-commit-row`, `commit-file` | Selectable list rows |
  | `kpi-badge`, `walk-button`, `expand-button` | Neighborhood node affordances |
  | `lineage-card-title`, `lineage-row`, `lineage-more-button`, `lineage-finding`, `lineage-walk-target` | Lineage node selection, disclosure and status controls |

- [x] T013 [US4] Disabled buttons: visible in light and dark, each with a hint of what enables it. Proof:
  captures of the four screens named by findings 47 and 54.

## Phase 4: One list pattern (US3, Sol, Fri 4)

- [ ] T014 [US3] `RecordList` for Agent connections (person menu), Trash, proposals, mesh imports and
  attributes. Proof: their tests pass; 390 px reads as cards with no sideways scroll.
- [ ] T015 [US3] `RowActions` in the metrics table, contract properties, dataset tables, contract overview
  and model relationships. Proof: as T014; desktop tables keep their columns.
- [ ] T016 [US3] Source-control change list: same action order and kinds in its compact rows. Proof:
  `test:scm` unchanged.

## Phase 5: Gate

- [ ] T017 Journey captures of `main` `25bb2ff1` and the branch on one frozen dataset, 390 and 1440 px,
  light and dark, every state stage. Proof: manifest with hashes and counts per version.
- [ ] T018 Visual review of changed pairs only, by Claude Sonnet subagents; fix or revert every regression; recapture the affected
  screens. Proof: zero unaccepted regressions, with the review page path.
- [ ] T019 `docs/theme.md`, `ARCHITECTURE.md` and `CHANGELOG.md` name the shared Select, RecordList and
  RowActions, the button kinds, the touch token and the note for 022's new screens. Proof: docs-sync check.
- [ ] T020 Architecture review and Astra code review, at most three rounds. Proof: review files and
  verdicts.
- [ ] T021 Full gate on an idle midgard. Proof: gate log, failures only those inherited from `main`.
- [ ] T022 Hand to the integrator for merge to `main` without force. Proof: READY with the SHA.
