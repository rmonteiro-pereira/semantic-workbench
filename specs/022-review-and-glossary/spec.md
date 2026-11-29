# Feature Specification: Proposal Review, Glossary Search, Quality Panel and Review Inbox

**Feature Branch**: `022-review-and-glossary`

**Created**: 2026-11-29

**Status**: Draft

**Input**: A product review of release 021 found that curators and reviewers still work outside the
workbench for the daily review loop. A reviewer cannot comment on or approve a shared proposal, a
business reader cannot search the whole vocabulary, a data manager cannot see what is missing across a
project, and nobody is told that something waits for review. The five largest source files are also well
over the house size rule. This feature closes those gaps with what the formats and stores already hold,
and changes no file format and no promotion rule.

## Scope

| Item | What it delivers |
| --- | --- |
| Proposal review | Comments on a proposal, optionally anchored to one changed item; an approve or request-changes verdict; reviewer assignment. Recorded and shown; never required to promote. |
| Glossary search | One search across every project and mesh provider the person may read: names, labels, synonyms and definitions the supported formats already carry, plus a glossary view. |
| Quality panel | Per project: items without a definition, without an owner or steward, with no relationship, not mapped, and drafts older than a chosen number of days, each linking to the item. |
| Review inbox | In the app: proposals assigned to me, verdicts and comments on my proposals, and status changes on them, live. |
| Large-file split | `src/server/projects/workspace.ts`, `src/app/odcs/LineageCanvas.tsx`, `src/server/projects/git.ts`, `src/app/metrics/MetricWizard.tsx` and `src/app/odcs/lineage.ts` split into modules under the size rule, with no behaviour change. |

## Decisions taken here, reversible, so no owner decision blocks the work

- **Who may give a verdict**: anyone the existing policy lets promote that proposal. A verdict by the
  proposal's author is shown as such. Making a verdict required before promotion, or naming a steward
  role, is the owner's decision and stays out; the code keeps the check in one function so that change
  is one line.
- **Search covers existing fields only**: names, `description`, labels and synonyms that each format
  already has (Ossie and Tessera descriptions and synonyms in agent context, ODCS descriptions, RDF
  `rdfs:label`, `skos:prefLabel`, `skos:altLabel`, `skos:definition`). No new property in Tessera.
- **Inbox in the app only**: no e-mail, since a mail channel needs a provider choice.

## Related lane

Settings tier C (44 px touch targets, the design-system Select everywhere, one list and row-action pattern,
one button hierarchy) runs as its own feature, `023-settings-tier-c`, with its own whole-journey gate, merged
independently of this one (main, 29 Nov). Shared files between the two are settled at integration by the
integrator.

## Out of scope (owner decisions or later releases)

Approval required to promote and an approver role; alternative labels as a Tessera property; the real
query-count file format; governance of datasets, fields and joins (E17); high availability; e-mail
notifications; MCP tools for proposals (F6, F7); releases and tags (F4).

## User stories

### US1 Review a proposal (P1)

A reviewer opens a shared proposal, reads its item diff, comments on the proposal or on one changed item,
and gives a verdict: approve or request changes. The author answers in the same thread. Everyone who may
read the proposal sees the thread and the verdicts; the audit log records each one with its author.

**Acceptance**:
1. A comment anchored to an item stays attached to that item's address after the item is renamed or moved.
2. A person who may not promote the proposal cannot give a verdict; the server refuses with the same
   refusal shape as other policy refusals, and the button is not offered.
3. Promotion works exactly as before, with or without verdicts.
4. A comment or verdict appears for every other open view of the proposal without reloading.

### US2 Find a term anywhere (P1)

A business reader types "receita líquida" and gets every matching item across the projects and mesh
providers they may read, with its definition, kind, project, file and status, and opens it in one click.
A glossary view lists terms alphabetically with their definitions.

**Acceptance**:
1. Results never include an item from a file, project or snapshot the person may not read, including
   through a mesh import.
2. Search is accent and case insensitive and ranks exact names first.
3. A search on the largest example answers within 300 ms on midgard after indexing.
4. The index is derived data: deleting it rebuilds it with the same results.

### US3 See what is missing (P2)

A data manager opens a project's quality panel and sees counts and lists: items without a definition,
without an owner or steward, with no relationship, not mapped, and drafts older than N days. Each entry
opens the item.

**Acceptance**: counts equal the lists; the reader filter applies; the panel reads the index and does not
re-parse files.

### US4 Know what waits for me (P2)

A reviewer sees a badge with the number of proposals assigned to them and of new verdicts and comments on
their own proposals; the inbox lists them, newest first, and marks them read.

**Acceptance**: entries come from the same events as the proposal thread; read state is per person;
nothing about a proposal the person may not read appears.

### US5 Smaller files, same behaviour (P3)

The five largest files are split along their existing responsibilities into modules of about 400 lines or
less, with functions of about 40 lines.

**Acceptance**: every existing test passes unchanged; the UI journey shows no difference on the lineage,
metric wizard and workspace screens; mutation on the moved modules kills at least what it killed before.

## Success criteria

- Every story's acceptance holds on the integrated branch; full gate green except failures inherited from
  `main`; whole-journey comparison against the release `main` with zero unaccepted regressions;
  architecture review and at most three Astra rounds.
- No format, schema or promotion-rule change; `docs/` and `ARCHITECTURE.md` describe the new stores,
  routes and events.
