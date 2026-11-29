# Implementation Plan: Settings Tier C

**Branch**: `023-settings-tier-c` from `main` at `25bb2ff1`. Pane sw-settings. Merged to `main` after its own
gate, independently of 022.

## Design notes

- **Tokens first.** One token, `--touch-target: 44px`, set in `src/app/style.css` under
  `@media (max-width: 760px), (pointer: coarse)` and `0` otherwise. Buttons, selects, tabs and menu items
  get `min-block-size: var(--touch-target)` (and `min-inline-size` for icon buttons); checkbox and radio
  rows get it on their label. The 760 px breakpoint is the one `src/app/admin/section-scroll.ts` and
  `admin.css` already share; the new rule names them.
- **Select.** `src/app/admin/SelectField.tsx` moves to `src/app/components/SelectField.tsx` with its CSS
  and its cut-value logic. It gains a compact form for toolbars (label as `aria-label`, no visible label
  row). Each native `<select>` becomes `SelectField` with the same `name`, `value`, `onChange`, options
  and accessible name, so the browser scripts that find fields by label keep working.
- **List.** `src/app/admin/RecordList.tsx` moves to `src/app/components/RecordList.tsx`; its actions cell
  becomes a small exported `RowActions` so dense tables (contract properties, dataset tables, metrics) and
  the source-control change list use the same cell without becoming card lists at desktop width. Action
  order: open, edit, move, destructive last.
- **Buttons.** `style.css` keeps `button` (secondary), `button.primary`, `button.danger` (filled, for
  confirmations) and adds `button.destructive` (danger outline, the 021 `admin-remove` look). The 53
  screen-specific button classes are reviewed one by one: each keeps layout only, and its colours, borders
  and fills come from one of the four kinds. `admin-remove` becomes `destructive`.
- **Checks.** A browser helper `touchTargetProblems(page, within)` next to `clippedTextProblems` in
  `scripts/helpers/`, and a primary-count check, both used by the journey and by a new test file. No
  existing test is weakened; label-bound scripts keep their labels.

## Files shared with 022 (settled by the integrator at integration)

| File | 023 change | 022 change |
| --- | --- | --- |
| `src/app/metrics/MetricWizard.tsx` | 1 select to `SelectField`, 4 buttons into the hierarchy | split into modules (T006) |
| `src/app/odcs/LineageCanvas.tsx` | 3 buttons into the hierarchy | split with `lineage.ts` (T005) |
| `src/app/odcs/lineage.ts` | none expected (logic only) | split (T005) |
| `src/app/proposals/ProposalList.tsx`, `ProposalDetail.tsx`, `ProposalChanges.tsx`, `ProposalsSection.tsx`, `CreateProposalDialog.tsx`, `proposals.css` | list pattern and button hierarchy (15 buttons) | review thread, verdicts, assignment |
| `src/app/projects/Sidebar.tsx`, `src/app/workspace/WorkspaceHeader.tsx` and their CSS | touch targets, button hierarchy | inbox badge, search entry |
| `src/app/style.css` | touch token, button kinds | styles for the new screens |
| `ARCHITECTURE.md`, `docs/theme.md`, `CHANGELOG.md` | shared components and button kinds | new stores, routes and screens |
| `src/server/projects/workspace.ts`, `src/server/projects/git.ts` | none | split |

The new 022 screens (search and glossary, quality panel, inbox) adopt `SelectField`, `RecordList` and the
button kinds at integration; 023 leaves a short note for that in `ARCHITECTURE.md`.

## Order and calendar

No Codex before the weekly reset on Tue 1 Dec 22:46Z. At most one Sol slot at a time (022 holds the other
two). Visual review runs on Sol or a Claude Sonnet subagent, never Astra.

| When | Step | Who | Codex estimate |
| --- | --- | --- | --- |
| Sun 29 to Tue 1 | Spec, plan, tasks; inventory re-count; touch-target and primary-count helpers and their failing tests; move `SelectField` and `RecordList` to the shared components (T001 to T006) | Claude, sw-settings | 0% |
| Wed 2 | Select everywhere: 41 selects in 28 files (T007 to T009) | Sol, one slot, about 400 calls | 2.0% |
| Thu 3 | Touch-target token and button hierarchy across 124 files (T010 to T013) | Sol, one slot, about 600 calls | 2.5% |
| Fri 4 | One list and row-action pattern, 11 lists in 10 files (T014 to T016) | Sol, one slot, about 500 calls | 2.0% |
| Sat 5 | Journey captures of `main` `25bb2ff1` and the branch, 390 and 1440 px, light and dark, every state stage (T017) | Sol, one slot, about 300 calls | 1.5% |
| Sat 5 | Visual review of changed pairs only: about 4 batches of 26 images, plus one recapture batch after fixes (T018) | Sol | 1.5% |
| Sun 6 | Architecture review, Astra code review (at most 3 rounds: full, fix check, narrow check), full gate on an idle midgard, merge after the gate (T019 to T022) | Claude, Astra, integrator | 0.35% |

**Codex total: about 9.9% of the weekly meter**, within the Semantic Workbench lane's 2% a day over the
five days (Wed 2 to Sun 6). If the meter passes 50% before Sat 5, the visual review moves to Claude Sonnet
subagents and the total drops to about 8.4%.

## Constraints

Feature tests only during work; one full gate at the end. Every browser suite and capture runs on midgard
through `sw-midgard-run`; none on the desktop. Codex briefs carry the fixed rules and the Code style,
Design, Docs, UI stack and text-never-clips blocks, name files by path, and stop with a hand-over note at
300 model calls. Ports 4310, 5173 and 5499 stay untouched; no owner data. No owner-decision item enters
without his word.
