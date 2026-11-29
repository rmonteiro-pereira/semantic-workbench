# Implementation Plan: Proposal Review, Glossary Search, Quality Panel and Review Inbox

**Branch**: `022-review-and-glossary` from `main` at `25bb2ff1`.

## Design notes

- **Review thread store.** A proposal is a Git ref, `refs/workbench/proposals/<id>` (`src/server/projects/proposal-refs.ts`);
  every move names the value it expects and runs under the repository's queue (`publication.serialized` in
  `src/server/projects/workspace/proposals.ts`). Comments, verdicts and assignments are workbench data, not
  ontology content, so they do not go into the repository: they live in a workbench store keyed by proposal
  id, written under the same repository queue so they order with the proposal's own moves. An item
  anchor is the item address from feature 009, so renames and moves keep the anchor. Every write goes
  through the audit log and emits one event on the existing events stream (`src/server/routes/events.ts`).
- **Verdict rule.** One pure function `mayGiveVerdict(principal, proposal)` built on the existing promote
  action in `src/shared/auth/actions.ts` and the policy; routes and UI both call it.
- **Search index.** A full-text table in the existing SQLite cache (`src/server/projects/cache.ts`), filled
  by the same indexer that fills `entities`, with a new `CACHE_VERSION` so old caches rebuild. One row per
  item and text field (name, label, synonym, definition) with its file blob, so the reader filter reuses the
  per-file visibility already stored in `files`. Confirmed on midgard (Bun 1.4.0, 2026-11-29): FTS5 with
  `tokenize='unicode61 remove_diacritics 2'` matches "receita liquida" to "Receita líquida".
- **Glossary extractors.** One extractor per format in `src/shared/`, each a pure function from parsed
  document to terms, so tests need no server.
- **Quality panel.** Pure checks over indexed items, relationships, mappings, governance fields and Git
  dates; one route returning counts and lists; one screen in the workspace.
- **Inbox.** A per-person read cursor over the review events; the badge counts unread ones the person may
  read. No new channel.
- **Large-file split.** Move code along existing seams, keep exported names and import paths stable
  through the original module re-exporting, and change no logic. Done first, so later work lands in the
  smaller files.

## Order and calendar

Settings tier C runs in parallel as `023-settings-tier-c` (pane sw-settings, its own gate). Of the three
Sol slots, 022 uses at most two at a time so 023 always has one. Codex is at 63% of the week until the reset on Tue 1 Dec 22:46Z, so the Codex-heavy steps start after it.

| When | Step | Who |
| --- | --- | --- |
| Sun 29 to Mon 30 | Spec, plan, tasks; confirm the proposal store and FTS5 (T001, T002) | Claude |
| Tue 1, after 22:46Z | Large-file split (US5) | Sol job, slot 1 |
| Tue 1, after 22:46Z | Search index and glossary (US2) | Sol job, slot 2, pane sw-ossie |
| Wed 2 | Review thread (US1), on the split `workspace.ts` | Sol job, integrator |
| Thu 3 | Quality panel (US3) on the index; inbox (US4) on the review events | Sol jobs, pane sw-ossie and integrator |
| Fri 4 | Captures of every new state, light and dark, 390 and 1440 px; docs | sw-captures, sw-docs |
| Sat 5 to Sun 6 | Full gate on an idle midgard, architecture review, Astra (at most 3 rounds), whole-journey comparison against `main` `25bb2ff1` | integrator |
| Mon 7 | Merge to `main` without force, redeploy sw-dev | integrator |

Estimate: about 15% of the Codex week (split 2%, search 3%, review 3.5%, quality 2%, inbox 1.5%,
captures and journey 3%, Astra 0.3%).

## Constraints

Feature tests only during work; one full gate at the end. Codex briefs carry the fixed rules, the Code
style, Design, Docs and UI stack blocks. No owner-decision item enters without his word.
