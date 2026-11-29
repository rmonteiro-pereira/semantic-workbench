# Batch gate: Loose Ends

Baseline: `main` at `4efb44e2`. Every heavy run goes through `sw-midgard-run` on midgard as dev.

## Run 1: full unit suite (2026-11-26)

Commit `46091782` (P0, P1, P2 and P3 merged). Command: `sw-midgard-run -- bun test ./tests`.

| Result | Value |
| --- | --- |
| Tests | 4415 across 642 files |
| Pass | 4414 |
| Fail | 1 |
| Wall time | 66 min |

The one failure is `tests/tessera/compile-scale.test.ts`, "a project of 200 documents and about 20 MB compiles
within thirty seconds", at 31.3 s. Capture jobs and another pane's full suite were running on midgard at the same
time. Rerun alone at `4f53093c`: 2 pass, 26.3 s. That is load, not a change in the compiler, but the margin to the
30 s limit is small, so later gate runs keep midgard free of other jobs while this file runs.

### Rule for later runs of `compile-scale.test.ts`

Every gate run also runs `tests/tessera/compile-scale.test.ts` alone, with no other job on midgard, and records its
time here, next to the main baseline. The 30 s limit stays as it is; if it ever changes, the merge line says so.

| Run | Commit | Alone on midgard | Time | Result |
| --- | --- | --- | --- | --- |
| 1 (in the full suite) | `46091782` | no | 31.3 s | fail |
| 1 (rerun) | `4f53093c` | yes | 26.3 s | pass |

## Bundle size after the Ossie 0.3.0 draft base

Measured by the Ossie pane with `bun --bun run build`, `main` `4efb44e2` against branch `021-ossie`:

| Chunk | main | candidate | Change |
| --- | --- | --- | --- |
| Main application chunk | 2,970,373 B | 2,993,434 B | +23,061 B (+0.8%) |
| 0.3 validators (loaded only for a 0.3.0.dev0 file) | none | 409,567 B | new, lazy |
| Lint worker | | | +13.5 KB |

The 0.3 validators stay out of the main chunk. The +23 KB is new code every user loads (the conversion entry point,
the dialogs and the shared readers that accept both forms). Accepted; the final gate run measures it again.

## Whole-journey comparison: round 1 (2026-11-27)

`main` `4efb44e2` against `990d6659`, light and dark, 390 and 1440 px, graph states also at 1920 px, two passes
per side. Evidence outside git: `~/scratch/sw-021/journey/` and `/srv/dev/sw/021-journey/` on midgard; tooling on
branch `021-journey`.

| Class | Pairs |
| --- | --- |
| Unchanged | 627 |
| Intended | 427 |
| Neutral | 453 |
| Regression | 9 (four issues) |
| Not compared | 336 |
| Pending review | 274 |
| Total | 2,126 |

Collapsed Network edge labels (DOM text count), equal on both sides in both themes and passes: UBL 11 at 1440 and
1920; Mall 0 at 1440 and 39 at 1920.

Regressions, sent to their owners: the attribute dialog's reading sentence differs from Name in face and height; Save
governance partly below the panel at 1440; a long restriction path in a confirmation heading at 390; Git remote
actions wrapping at 1440.

### What the verdict needs

- Every "not compared" group gets a stated reason: state unreachable on both sides, data-dependent, or capture
  failure. A capture-failure group is recaptured, not accepted.
- Every pair records the scale it was viewed at. The gate is called clean only together with the share of changed
  pairs that were looked at in full resolution.

## Run 2: mutation and browser suites (2026-11-27)

- First attempt at `990d6659`: 40 of 47 browser suites failed in seconds with `ERR_CONNECTION_REFUSED` on port 5173,
  because the driver ran each suite without a frontend. Not a result. Suites now run through
  `bun run ci:validate -- --step browser --suite <name>`, which starts a fresh frontend per suite.
- Mutation at `990d6659` stopped at the lineage-review baseline: the runner rewrites every quoted relative import in
  a case file to an absolute path, including the import text the case searches for. `main` `4efb44e2` fails the same
  way. Fixed in `09d6ac6f`.
- Mutation at `09d6ac6f`: 1,526 lines of KILLED results, then the mesh baseline "diamond de-duplication" failed with
  a missing `src/server/projects/reader` in its copy. Cause: the journey comparison job ran `sw-midgard-run` from the
  same worktree name during the run, which reset and cleaned the shared midgard checkout. The mesh mutants alone pass
  locally (15 of 15 killed). Mutation is rerun with nothing else using that checkout.

### Browser suites: candidate against main

Run with `bun run ci:validate -- --step browser --suite <name>` through `sw-midgard-run`. At `09d6ac6f`, 34 of 46
suites passed. The 12 that failed were rerun on `main` `4efb44e2` and on the frozen candidate `5a8c6102`:

| Suite | main | candidate `5a8c6102` | Verdict |
| --- | --- | --- | --- |
| `test:graph` | fail: height at least 480 px | fail: same (458.6 px) | inherited |
| `test:editor` | fail: timing under 30 | fail: same | inherited |
| `test:item-diff` | fail: output list differs | fail: same | inherited |
| `test:lineage` | fail: timing within 2000 | fail: same | inherited |
| `test:usage-traffic` | fail: output list differs | fail: same | inherited |
| `test:responsive` | fail: graph transform | fail: same | inherited |
| `test:admin` | pass | pass | fixed by the settings fixes |
| `test:ui` | pass | fail: import review, second file's text | regression, sent to the Ossie pane |
| `test:validation` | pass | fail: Validation details does not open | regression, sent to the Ossie pane |
| `test:autosave` | pass | fail: `.validation-details` missing | regression, sent to the Ossie pane |
| `test:attributes` | pass | fail: two fields match the label Name | regression, sent to the captures pane |
| `test:acp` | pass | fail: expects the old "Reconnecting…" wording | test follows an intended wording change |

Mutation at `5a8c6102` ran every case up to the UI mutants, which need a frontend on port 5173; the mesh mutants
killed 15 of 15. Mutation is rerun through `bun run ci:validate -- --step mutation`.

### Accepted by main (2026-11-27): below the first phone screen

At 390 px, intended additions to the Admin screens (record labels, confirmations, help text, save state) push these
actions below the first phone screen. Each is fully visible once scrolled into view, and nothing overlaps it. Main
accepted them as a small layout choice with no feature removed:

- Access check with an error explanation: Check access and Who can access.
- Git remotes: the fourth remote card's actions.
- Projects access: Preview agent grants.
- Settings: Save settings.

Covered or overlapping elements stay regressions. Mesh "Used by" under the fixed validation status bar at 390 is open
with its fix.

## Whole-journey comparison: round 3 and its review shards (2026-11-27)

Round 3 compared `main` `4efb44e2` with the frozen candidate `5a8c6102` and left 892 changed pairs to review. Eight
Sol review shards looked at them, each pair's changed region cropped 1:1 from the native captures:

| Result | Pairs |
| --- | --- |
| Reviewed | 694 of 892 (198 not reached) |
| Seen at 1:1 | 677 of 694 |
| Intended | 86 |
| Improvement | 6 |
| Neutral | 126 |
| Regression | 4 (one issue) |
| Not compared: capture failure | 426 |
| Not compared: state unreachable on both sides | 42 |
| Not compared: data-dependent | 4 |

The regression: at 390 px the fixed Admin header covers the top of the Access check heading and the first row of the
Roles editor navigation, after the phone navigation was made to scroll with the section. Sent to the settings pane.

Most capture failures are graph states where the two sides caught a different layout, zoom or loading stage. The
final recapture therefore waits for a settled, deterministic graph state on both sides before each screenshot.

## Run 3: full gate on `c783616a` (2026-11-27)

All steps through `sw-midgard-run`, one after another, logs in `out/gate-021d/` on the midgard checkout.

| Step | Exit | Time |
| --- | --- | --- |
| `bun --bun run check` | 0 | 67 s |
| `bun --bun run build` | 0 | 6 s |
| `bun test ./tests` | 0 (4,524 pass, 0 fail, 668 files) | 4,164 s |
| `bun run ci:validate -- --step mutation` | 0 (958 of 958 targeted mutants killed, every baseline passed) | 3,494 s |
| Browser suites, `ci:validate --step browser --suite <name>` | 38 of 46 pass (corrected; first recorded as "46 of 54") | - |

Compile-scale timing, inside the full suite (not alone): `tests/tessera/compile-scale.test.ts` 26.51 s and
`tests/compile/compile-scale.test.ts` 27.12 s, against the unchanged 30 s limit. The alone run for both `main` and the
candidate is part of the final run.

The eight failing suites:

| Suite | Verdict | Evidence |
| --- | --- | --- |
| `test:graph`, `test:editor`, `test:item-diff`, `test:lineage`, `test:responsive`, `test:usage-traffic` | inherited | same assertions fail on `main` `4efb44e2` (run 2 table) |
| `test:theme` | load, not a change | a graph edge path was still hidden in the accent check; rerun alone it passes on `e431dab1`, `09d6ac6f` and `main` |
| `test:sidebar` | inherited timing margin | see below |

`test:sidebar` waits 5 s for the project tree after each example click. It failed twice alone on `e431dab1`, while
bisecting the five merges after `09d6ac6f` gave pass and fail in no order (a5ed985c fail, cb3fab2d pass, 5a8c6102 fail,
e43fa7bc fail, c783616a pass). With the load time of each example logged, the first UBL load takes 4.6 to 5.3 s on the
candidate (three runs) and 4.8 to 5.1 s on `main` (two runs); later UBL loads take a median of about 3.35 s on both.
The check's margin on the first UBL load is the same on both sides, so this is inherited, not a regression. The 5 s
wait was not changed.

## Whole-journey comparison: round 4 and its review shards (2026-11-27)

Round 4 compared `main` `4efb44e2` with the frozen candidate `e431dab1`, with graph screenshots taken only once node
positions had settled. It classified 1,243 pairs directly and left 1,039 changed pairs for review. Ten Sol review
shards reviewed all 1,039, each pair's changed region cropped 1:1 from the native captures.

| Result | Pairs |
| --- | --- |
| Reviewed by the shards | 1,039 of 1,039 |
| Seen at 1:1 | 1,039 of 1,039 |
| Intended | 434 |
| Neutral | 444 |
| Regression | 2 (one issue) |
| Not compared: capture failure | 139 |
| Not compared: data-dependent | 12 |
| Not compared: state unreachable on both sides | 8 |

Round 4's own classes outside the queue: 355 intended, 23 improvement, 216 neutral, 314 unchanged, 0 regression.

Not compared in round 4 itself (204 pairs), by reason: graph screenshots in a loading phase (90), missing image or
failed action in a required passage (97), lineage centred on a different object across passages (16), hover target not
recorded (1). Together with the shards' 159, these 363 pairs go to a targeted recapture (round 5) on the candidate
with the harness causes fixed; none is accepted as it is.

The regression: `mesh/import-editor-populated-{light,dark}-390`. With the import editor open at 390 px, the fixed
validation status bar rests on the Used by button, where `main` shows the Used by label. Sent back to the captures
pane.

Collapsed Network labels, equal on both sides, both themes and both passes: UBL 11 at 1440 and 1920; Mall 0 at 1440
and 39 at 1920.

## Run 4: full gate on `d7dea042` (2026-11-27)

Same steps as run 3, with captures running in parallel on midgard. One real failure: the dry-run policy baseline
did not count the new `convert-base` route's matrix case (one case replayed for 9 principals, 1,386 to 1,395). Fixed
in `4212aaf8` with the reason in the commit message; `tests/auth` then passed in full (909 pass). `test:edges`,
`test:theme` and the UBL timing unit tests failed only under the parallel capture load and passed when run alone.
Compile-scale alone: 23.35 s (tessera) and 22.86 s (compile), both under the 30 s limit, which was not changed.

## Whole-journey comparison: round 5 and the harness repair (round 6) (2026-11-27 and 28)

Round 5 recaptured the 363 pairs round 4 left open on candidate `d7dea042`: 60 intended, 25 neutral, 90 unchanged,
0 regression, 188 still not compared (86 capture steps failing on both sides, 90 graph loading stages skipped by
the harness, 12 pairs differing only in commit hashes, timestamps or sessions). Every changed pair was reviewed at
1:1.

Round 6 fixed the journey harness, not the application: real Fit and Re-arrange controls, the persistent Neighborhood
legend, a paged neighborhood for "more neighbors", lineage hops and stable framing, a 36-column fixture for the
column filter, loading stages held by withholding worker replies, the agent's pending stage held on both sides, the
server tours' fixtures, and fixed Git identities, dates and session rows. On candidate `4212aaf8`, 158 of the 188 are
now compared: 68 intended, 24 neutral, 66 unchanged, 0 regression. The 30 left are states that do not exist on
either side: 18 Neighborhood loading stages (the Neighborhood builds its nodes synchronously and has no loading
stage) and 12 model-graph Legend openings (model graphs have no Legend disclosure; their footer key is captured in
other states). A complete pass on `main` kept all 1,966 earlier states and added 68. The integrator checked sample
pairs (lineage loading, agent connecting, server team and roles) and agrees with the classes; the contract ID
shortened with an ellipsis at 390 px is identical on `main` and inherited.

## Code review: Astra rounds 1 to 3 and the closing check (2026-11-27 and 28)

- Round 1 (`4efb44e2...d7dea042`): not ready, 2 blocking and 5 should-fix, all in the Ossie draft area. Fixed in
  `305a4326..2d9950ee`, merged as `def8849b`.
- Round 2 (`d7dea042...def8849b`): 6 of 7 confirmed fixed, 1 partly; 3 new (1 blocking: the governance comparison
  parsed vendor JSON and lost large-integer changes). Fixed in `f9c2100d..fa248e3b`, merged as `e3a16a26`.
- Round 3 (`def8849b...e3a16a26`, the last): 3 of 4 confirmed; the cross-form comparison still accepted a conversion
  that drops a repeated member name, and wrongly flagged `1.0` and `1e0`. Fixed in `aa259209` (only
  `src/shared/governance/guards.ts` and its test). Per the stop rule there was no fourth Astra round: as main
  decided, one independent Sonnet code read of that diff confirmed it, and both new tests failed on midgard against
  the old `guards.ts` (21 pass, 2 fail) and pass with the fix. Merged as `98e990e4`, the frozen candidate.
- Inherited, not changed here: in 0.2 files, metric rename and delete still match a metric name anywhere inside the
  `custom_extensions` JSON text, labels included.

## `main` compile-scale, alone on an idle midgard (2026-11-28)

`4efb44e2`, two runs each, both passing: tessera 23.18 s and 23.43 s; compile 65.59 s and 66.46 s of whole-test
time, which includes building the 200-document project. The 30 s limit applies only to the compile-and-zip timer
that the test prints, and it was not changed.

## Final gate on the frozen candidate `98e990e4` (2026-11-28 and 29)

Run alone on an idle midgard: no captures or other test runs in parallel. Results in `out/gate-021-final/`
(not committed).

| Step | Exit | Time |
| --- | --- | --- |
| `bun --bun run check` | 0 | 61 s |
| `bun --bun run build` | 0 | 7 s |
| `tests/tessera/compile-scale.test.ts`, alone | 0 (compile 24.67 s, limit 30 s) | 28 s |
| `tests/compile/compile-scale.test.ts`, alone | 0 (compile and zip 21.99 s, limit 30 s) | 66 s |
| `bun test ./tests` | 0 (4,545 pass, 0 fail, 670 files) | 4,271 s |
| `bun run ci:validate -- --step mutation` | 0 (958 of 958 targeted mutants killed, 15 of 15 mesh, every baseline passed) | 3,474 s |
| Browser suites, `ci:validate --step browser --suite <name>` | 40 of 46 pass | - |

The six failing suites are `test:responsive`, `test:graph`, `test:editor`, `test:item-diff`, `test:lineage` and
`test:usage-traffic`. Each fails on the same assertion as in run 3, and the same assertions fail on `main`
`4efb44e2` (run 2 table): inherited, not regressions. `test:sidebar`, `test:theme` and `test:edges` pass on the idle
machine, which confirms their earlier failures were load. No timeout or limit was changed.

Compile-scale alone, candidate against `main`: tessera 24.67 s against 23.18 s and 23.43 s; the compile test's
whole-test time 66 s against 65.6 s and 66.5 s. Both well inside the 30 s limit on both sides.

## Targeted gate on `c633fbc0`, after the settings fixes from the final journey (2026-11-29)

`c633fbc0` adds `f30b5024` to `98e990e4`: four source files in Admin and Agent connections (one load-failure sentence
and one retry action; one face for every Admin text field). Results in `out/gate-021-fix/` (not committed).

| Step | Exit |
| --- | --- |
| `bun --bun run check` | 0 |
| `bun --bun run build` | 0 |
| Admin, auth and connections unit tests (`tests/admin-*`, `tests/agent-connections-dialog.test.tsx`, `tests/connections`, `tests/auth`) | 0 (1,055 pass, 0 fail) |
| `test:auth`, `test:ui` | 0 |
| `test:responsive` | 1, inherited: the same graph-transform assertion fails on `main` |
| `test:admin` | 1 once: the dry-run result did not appear within the suite's 6 s while midgard ran at load 3.8 from other lanes. Run alone twice right after: exit 0 both times (107 s, 108 s). The wait was not changed. |

## Whole-journey comparison on the final candidate `c633fbc0` (2026-11-29)

Main `4efb44e2` against `c633fbc0`, every screen family and state stage, light and dark, 390, 1440 and 1920 px,
two passes per side, one frozen dataset loaded the same way on both sides. The harness is the round 6 one plus three
fixes made during this run, all in capture scripts only: the Access check field is found by role and name (its
label text includes the people list once it loads, on both sides); Admin stage evidence ignores the workspace graph
kept hidden behind Admin; the audit-timestamp proxy no longer fails after the server stops and no longer answers the
request the Audit error state fails on purpose. Frozen-source integrity: 910 files on `main` and 935 on the
candidate, no file different from its commit. Timing failures (10 Access check pairs, 14 dark 1920 px graph pairs)
were recaptured on both sides and are compared.

| Class | Pairs |
| --- | ---: |
| Unchanged | 1,058 |
| Neutral (measured within repeat noise: 152; by review: 52) | 204 |
| Intended | 863 |
| Regression | 0 |
| Not compared | 32 |
| Total | 2,157 |

How the 915 changed pairs were judged: 608 are byte-identical on both sides to pairs already reviewed on `98e990e4`
and keep that decision; 127 changed only in the light success-green token by measurement (20 of them were also
looked at and confirm it); the other 180 were looked at one by one at 1:1 (viewScale 1:1 for every detail crop) by Sonnet
reviewers in batches of at most 28, and every pair a reviewer flagged was checked by the integrator. The
`98e990e4` run's regressions (the Agent connections failure said its message twice with two retry buttons; Admin
wrapping fields used a smaller face than the inputs) were fixed in `f30b5024` and show fixed here.

Not compared, 32, each with its reason: 18 Neighborhood loading stages that do not exist on either side (the
Neighborhood builds its nodes synchronously, `src/app/graph/NeighborhoodGraph.tsx:124-140`); 12 model-graph Legend
openings that do not exist on either side (no Legend disclosure in `src/app/graph/FullGraph.tsx`; the footer key is
captured in other states); 2 Agent programs phone states that exist only on the candidate.

Collapsed Network labels, equal on both sides, both themes and both passes: UBL 11 at 1440 and 1920; Mall 0 at 1440
and 39 at 1920.

Checked against `main` and recorded as inherited, not changed by this release: the editor header's file name cut
with an ellipsis at 390 px; the Catalog at 1440 px (dark pairs pixel-identical to `main`); the Person ID value cut at
the field edge (the candidate now writes the person's name and address whole under it); the Role editor's
Description cut at its last line at 390 px; the Audit person filter and Users search values cut at the field edge;
"Restricted" wrapping mid-word in the Audit table at 1440 px; "Arranging 45 graph nodes…" and "Laying out the
lineage…" still end in an ellipsis.

The settings states the settings gate could not compare are all compared here: filled Agent connections and its
revoke, Access check allowed and denied, the green outside Admin (governance badges, workspace header) and the
policy editor's unsaved note. In the attribute dialog the reading sentence uses the Name input's face, size and
height.
