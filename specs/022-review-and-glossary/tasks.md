# Tasks: Proposal Review, Glossary Search, Quality Panel and Review Inbox

**Input**: [spec.md](./spec.md), [plan.md](./plan.md)

Format: `- [ ] ID [Story] Description. Proof: what shows it works.` Every code task ends with its own
targeted test green and the formatter applied. No task edits an existing test only to make it pass.

## Phase 1: Facts

- [x] T001 Confirm where the proposal record is stored and how concurrent writes are ordered; write it into
  `plan.md` and `ARCHITECTURE.md`. Proof: the file and function named.
  Done in `plan.md` (Git ref per proposal, compare-and-set moves under the repository queue); `ARCHITECTURE.md`
  gets the review store with T011.
- [x] T002 Confirm `bun:sqlite` on midgard creates and queries an FTS5 table. Proof: a one-off test result
  recorded in `plan.md`.
  Done: FTS5 with accent folding works on midgard, Bun 1.4.0.

## Phase 2: Large-file split (US5)

- [ ] T003 [US5] Split `src/server/projects/workspace.ts` along its responsibilities. Proof: its tests pass
  unchanged; every new file about 400 lines or less.
- [ ] T004 [US5] Split `src/server/projects/git.ts`. Proof: as T003.
- [ ] T005 [US5] Split `src/app/odcs/lineage.ts` and `src/app/odcs/LineageCanvas.tsx`. Proof: as T003 and
  `test:lineage` unchanged against `main`.
- [ ] T006 [US5] Split `src/app/metrics/MetricWizard.tsx`. Proof: as T003.

## Phase 3: Glossary search (US2)

- [ ] T007 [US2] Term extractors per format in `src/shared/`. Proof: unit tests per format.
- [ ] T008 [US2] Full-text table in the cache, filled by the indexer, new cache version. Proof: index and
  rebuild give the same results.
- [ ] T009 [US2] Search route with the reader filter, including mesh imports. Proof: tests with a reader
  who may not see a file, a project and a provider.
- [ ] T010 [US2] Search and glossary screen. Proof: browser test; captures.

## Phase 4: Proposal review (US1)

- [ ] T011 [US1] Thread store, verdict rule and audit entries. Proof: unit tests, refusal for a person who
  may not promote, promotion unchanged.
- [ ] T012 [US1] Routes and events. Proof: route tests; inventory and policy matrix updated.
- [ ] T013 [US1] Thread, anchors and verdict UI in the proposal view. Proof: browser test; anchor kept after
  rename.

## Phase 4b: Required approval and approver role (US1b)

- [ ] T013a [US1b] `approveProposal` action in actions, Cedar schema and baseline, built-in roles (`steward`,
  `admin`, new `approver`), custom-role editor and policy matrix. Proof: matrix cases for each role, the
  approver cannot edit, commit or promote.
- [ ] T013b [US1b] `promotionReadiness` pure function and its use inside the queued promote step; verdicts carry
  the proposal revision. Proof: unit tests for author-only approve, stale approve after a change, blocking
  request-changes, `approvalsRequired` 0; a race test where a change lands between check and move.
- [ ] T013c [US1b] Every promoting route refuses with the shared refusal shape naming what is missing; the
  `approvalsRequired` setting in Admin, audited. Proof: route tests through each promoting route; audit entry.
- [ ] T013d [US1b] Promote button disabled with the reason, and the reason list in the proposal view. Proof:
  browser test; captures in T017.

## Phase 5: Quality panel (US3) and inbox (US4)

- [ ] T014 [US3] Quality checks and route. Proof: counts equal lists; reader filter test.
- [ ] T015 [US3] Quality panel screen. Proof: browser test; captures.
- [ ] T016 [US4] Read cursor, inbox route and badge. Proof: tests for read state and filtered entries.

## Phase 6: Captures and docs

- [ ] T017 Capture every new screen and state, light and dark, 390 and 1440 px; review; fix. Proof:
  manifest and findings.
- [ ] T018 Docs: user guide, `ARCHITECTURE.md`, API and events docs, CHANGELOG. Proof: docs-sync check.

## Phase 7: Batch gate

- [ ] T019 Full unit suite, mutation, every browser suite, check and build on an idle midgard. Proof:
  `evidence/GATE.md`.
- [ ] T020 Whole-journey comparison against `main` `25bb2ff1`. Proof: classification counts; zero
  unaccepted regressions.
- [ ] T021 Architecture review, then Astra, at most three rounds. Proof: review files and fixes.
- [ ] T022 Merge to `main` without force and redeploy sw-dev. Proof: merge commit and `/healthz` commit.
