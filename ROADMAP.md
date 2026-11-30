# Roadmap

What comes next for Semantic Workbench, in order. Each feature gets its own specification under `specs/`
when work starts; the order can change.

## In progress

**Proposal review, glossary search, quality panel and review inbox** (`specs/022-review-and-glossary`).
Reviewers comment on a shared proposal, item by item, and give an approve or request-changes verdict.
An approval from a steward or approver who is not the author becomes required before a proposal is
promoted. A business reader searches every term they may read across projects and mesh providers. A
data manager sees what is missing in a project, and everyone sees what waits for their review.

**Settings that work on any screen** (`specs/023-settings-tier-c`). Every control is at least 44 px on
touch screens and narrow windows, every choice uses the same select, lists and row actions follow one
pattern, and buttons follow one hierarchy.

## Next

**Proposals through the agent endpoint (MCP).** An agent connected through MCP can create a proposal
from its changes, read and add review comments and verdicts, and promote an approved proposal, within
the scopes of its connection and the roles of the person behind it. The same approval rule applies as
in the browser, and every call is audited as coming from that agent connection.

**Releases and tags of the vocabulary.** A steward marks a published state of a project as a named
release, such as `2026.1`, with notes on what changed since the last one. Readers, mesh imports and
agents can pin a release instead of following the latest published state, and compare two releases item
by item.

**Governance of datasets, fields and joins.** Datasets, their fields and the joins between them get the
same governance as ontology items: an owner and a steward, a status from draft to deprecated, a
classification level, and review through proposals. The quality panel and the glossary then cover the
physical model as well as the vocabulary.
