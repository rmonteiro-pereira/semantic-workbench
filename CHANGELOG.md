# Changelog

Source release tags identify the versions below. Image build metadata and approved Azure delivery
also require a matching package version in the target release checkout; a source tag alone does
not configure a production deployment.

## Unreleased

- Server MCP person connections: registered programs, session-bound opaque tokens, scope filtering,
  replay revocation, personal connection controls and Admin registration/revocation sections.
  The stdio bridge uses a private rotating token file. Receipt retries follow the current
  authorization of the original caller.

### Added

- Private endpoints enabled by default for Azure Files, Key Vault and the registry, with public
  access disabled, dedicated subnet parameters and private DNS or existing central DNS zones.

- GitHub Actions and Azure DevOps PR/main test pipelines with parallel checks/build, sharded unit
  tests, auth/connections browser checks and mandatory offline Bicep compilation. Failure artifacts,
  Azure JUnit results and lcov coverage support diagnosis without deployment credentials.

- Azure Bicep deployment with subnet-attached Container Apps environments, persistent Azure Files,
  identity-based registry pulls and Key Vault references; PR what-if and main infrastructure
  reconciliation share environment parameters with image delivery.
- Instructions for person MCP connections over HTTPS from a work machine.
- Optional sign-in allow-list for verified addresses or stable IDs, with session-free audited refusals.
- Optional private edge header admission before routing, with a health probe exemption.
- HSTS on every server-mode response, including probes and listener errors.

- Ossie 0.3.0 draft base: Ossie 0.3.0 is not released, so the workbench adopts `0.3.0.dev0` as a
  draft base pinned at Apache Ossie commit `34e4d3752b8b`, labelled "Ossie 0.3.0 draft". The pinned
  files are checked by SHA-256. See `tests/tessera/pinned-schema-hashes.test.ts`.
- Files that declare `0.3.0.dev0` get the 0.3 schema and rules: `sql` expressions, dataset-scoped
  metrics, `AGG(dataset.metric)` and the reserved `METRIC`. Their validators load only for such a
  file. See `tests/validation-ossie-0.3.test.ts` and `tests/draft-validators-loading.test.ts`.
- Workbench metric attributes and bindings in a 0.3 file are read and written as
  `nonportable_extensions` object data; 0.2 files keep their JSON text byte for byte. See
  `tests/metric-extension-0.3.test.ts` and `tests/references-0.3.test.ts`.
- Dataset-scoped metrics are items with their own addresses in the graph, catalog and item editor,
  and pass the approved-metric guard. The Metrics view keeps model metrics only. See
  `tests/model-addresses-0.3.test.ts`, `tests/governance/guards-0.3.test.ts` and
  `tests/metrics-view-0.3.test.ts`.
- The planner reads a metric's portable `sql` first and inlines `AGG(dataset.metric)`. See
  `tests/agent-query-plan-0.3.test.ts`.
- A compile is reported against the base its documents declare; a project mixing 0.2 and 0.3 is
  refused. See `tests/tessera/compile-0.3.test.ts`.
- **Convert to Ossie 0.3.0 draft** rewrites one clean 0.2.0.dev0 file after a preview of every
  change; a legacy `draft` metric status becomes `proposed` and nothing becomes approved. See
  `tests/compile/base-conversion.test.ts` and `tests/compile/metric-conversion.test.ts`.
- Ossie 0.3.0 status: not released on 2026-11-26; 0.3.0.dev0 adopted as a draft base at
  `34e4d3752b8b`. The released 0.3.0 is not supported until upstream publishes it.
- Two agent tools, `check_standard` and `compile_standard`, check and compile a project to standard
  Ossie through the compile routes. The compile tool needs the caller's digest to accept a loss and
  reads output files in commit-bound parts. See `tests/mcp/standard-output.test.ts`.
- Compare saved definitions by item address with the published snapshot, a branch or a commit.
  The browser marks unpublished items and reviews the committed changes before publication.
  Agent operations continue to use published definitions.
- Tessera revision 3 combines a root and its declared parts and preserves concept addresses across
  part moves. See `tests/mesh/workbench-units.test.ts`.
- Projects can freeze published provider interfaces using explicit imports and dependency
  updates. Publication checks the lock against the candidate snapshot. See
  `tests/mesh/atomic-publication.test.ts` and `tests/mesh/freeze.test.ts`.
- Standard Ossie bundles qualify imported concept names and include an address map. See
  `tests/mesh/compile-mesh.test.ts`.
- Mesh shows the published connections visible to the reader. Provider publishers can see
  the published importers and their selected items. See `tests/mesh/mesh-graph.test.ts` and
  `tests/mesh/dependents-read.test.ts`.

- Tessera revision 2 adds attribute display order, item context for agents and ontology governance.
  Agent context and governance flags come from published snapshots. Standard ontology output drops
  the additions and loss report version 2 counts dropped governance entries by status.
- The Admin role editor offers **Approve ontology item** as a separate permission. Grant it through
  a custom role for the appropriate scope. Existing roles retain their metric permissions.
- Browser and authorized HTTP check, compile and ZIP download of standard Ossie. Compile reads only
  the published snapshot and requires export authority; working-copy checks are labelled unpublished
  and return no compiled bytes. Exact report acceptance releases output whose files equal the CLI bundle.
- Reviewed conversion of one clean, committed Tessera ontology through the ordinary guarded save,
  with before/after comparison, whole-unit input hashes and loss digest. Stale reviews and dirty files
  are refused; the success acknowledgement survives the workspace refresh after saving.

- An agent panel, closed by default and opened from the person menu, connects to a person-run ACP
  relay. It shows streamed conversation, tool activity, the agent's task list, guarded edit diffs,
  Undo and permission questions. The workbench launches no agent and calls no model. Relay calls
  and file operations use the operation boundary with origin `acp`; transcripts stay in memory.

- A local agent endpoint, `POST /api/mcp`, speaks the Model Context Protocol and offers 23 tools to read definitions, findings and Git history, check proposed text, save, create, delete and restore files, read the published mapping context and plans, and commit exactly the listed files. Each tool is the twin of an existing route, so access control, content guards, version checks and audit are unchanged. A per-installation capability in `data/state/mcp-capability` protects it, `bun run mcp:rotate` replaces it, and `scripts/mcp-stdio.ts` bridges clients that start a program. Server mode now requires a person connection at that endpoint. See `docs/mcp.md`.
- Findings reported by the agent tools carry their `code`, and the tool descriptions say Tessera ontologies are accepted. Only `check_standard` and `compile_standard` reach the Tessera compiler, and both are read only.
- `POST /api/projects/:slug/files/*/validate` checks proposed text with the save pipeline and writes nothing.
- The commit route accepts optional `files`, `expectedBranch` and `expectedHead`, checked in the same turn of the repository queue as the commit. Every commit now takes the project's write lock first, as a save does (and the lock of every sibling project whose files it names), so no save lands between the checks and the commit. Deleting a file accepts an optional `baseHash`. `GET /api/documents?project=` lists a project's files without their text.
- Audit records of agent calls carry the protocol method, a client label and a result code, and the Admin audit view shows the tool beside the action.
- The Tessera format: an authoring format that compiles to standard Ossie. An Ossie ontology with the
  marker `tessera: 1` and the property `tessera_notes` (on the ontology root, a concept or a relationship)
  opens, saves and validates like any ontology, with its own finding codes, and the validation panel
  names the format. Authorized MCP authoring tools read stored bytes, including unpublished changes
  and Tessera notes. Semantic agent context, plans and explanations use the published projection
  with the marker and notes removed.
- `bun run tessera compile` writes a bundle of standard Ossie from the committed snapshot of a project
  folder, with a manifest and a loss report that lists every dropped value by item, size and hash and
  carries a digest. A compile with loss is released only for that exact digest or a loss policy; exit
  statuses are 0, 1, 2 and 64. `bun run tessera check` shows the same result for a snapshot or a folder
  on disk and writes nothing.
- Canonical `sw1` item addresses identify structured definitions, nested ODCS properties and mapping items.
  Inspector results, canvas cards and agent context use them; unnamed items have volatile positional addresses.
- Item-address resolution and explicit reconciliation share scoped, audited HTTP and in-process operations,
  with visibility checks and idempotent reconciliation retries.
- Renames, moves and deletions record ordered address history atomically with definition changes. History follows
  the project’s Git working copy and project trash/restore. Each project holds up to 50,000 records.
  Reusing a deleted locator does not implicitly restore its earlier history.
- Stable grouping assignments are backed up and converted to addresses while retaining unconvertible keys and existing API behavior.
- Reviewed operation inventory and generated reference, trusted in-process operation dispatch,
  connection effect restrictions, audit attribution fields and origin/tool filters.
- Independent dry-run samples retain write and denial evidence during non-HTTP read floods.
- Shared proposals: people with branch and edit rights can start a named proposal, work on it in their own
  copy, and contribute commits to it. Contributions are checked against the declared projects, per-path edit
  rights and content guards. Stewards and Admins check a proposal against the published state and promote it
  through the normal publication path, or close and restore it. A Proposals section in Source control
  (server mode only) lists, creates and shows proposals. Limits: 50 open proposals per repository, names up to
  80 characters, identifiers up to 40.
- Opt-in usage counters (`SW_USAGE_COUNTERS=on`, `SW_USAGE_RETENTION_DAYS`, default 30) count requests through
  the workbench per published item, day, operation and origin. They hold no identity, never read the audit log,
  exclude browser views, expire with the retention and follow a project through the trash. Counts stay at their
  original address unless the published transition proves the rename. The project operation `usage.read` serves them within each reader's file access.
  The agent endpoint's `get_mapping_context`, `plan_query` and `explain_metric` tools are counted with the origin `mcp`.
- A **Traffic** option on the graphs shades entities and relationships by request count with weight rather than
  colour alone, shows counts with their period in details, sorts the catalog and metrics lists by traffic, and
  Admin Settings shows whether counters are on. The option is off by default.

### Changed

- Push and Sync now refuse any `work/` or `proposal/` branch, in local and server mode. Work in progress stays in
  the workbench: publish it, then use Push default. A commit with push requested keeps the commit and reports
  that the push was refused.
- Admin permission dry runs reuse policy preparation and equivalent authorization work, reducing
  the measured dev-server median below one second for the current access matrix.
  Proposals containing custom Cedar rules can take longer to simulate.
- Project creation respects the server's default authorization hour. A Cedar time restriction can
  return 403 for `POST /api/projects`, `POST /api/import`, and `POST /api/examples/:name`, and
  can remove creation domains from `GET /api/me`.

- Published reads, local Publish, outside adoption and browser previews share the operation boundary
  and its reviewed inventory. MCP callers consume published definitions independently of browser sessions.

- Network authentication and shared operation decisions have separate modules; existing HTTP
  behavior and audit bytes are preserved.
- Operation names use domain terms, including `metrics.explain`, `policies.dryRun`, `trash.undo`,
  `trash.restore`, `workspace.clear`, `files.saveBatch`, `git.pullDefault` and `agent.plan`.
  The operation inventory is the complete reference for ids. Listing and invocation share one verdict.
- Operation listing reuses equivalent policy probes within each call, preserving exact project
  checks for administrator rules and clients.
- Agent catalogs, contexts and plans read one published Git snapshot per request in both modes,
  including calls made by the author. `X-Workbench-Snapshot` identifies that commit. Programmatic
  metric reads use the snapshot; browser metric reads keep their editing view.
- Local commits, including imports and folder moves, use `work/local` when starting on the default
  branch. **Publish** validates and advances the default ref while preserving working files and index.
  New local projects have no published snapshot: agents answer 409 until the first **Publish**.
  Publication audit records identify both previous and new commits.
- Source Control displays the published commit, authoring distance, pending outside moves and a
  dismissible upgrade notice. **Adopt** validates an outside fast-forward; diverged moves are refused.
- Mappings uses browser-only preview routes, labels its saved authoring context and displays the
  published commit separately. Local preview metadata is a guardrail rather than a security boundary.
- History source reads refuse other people’s unpublished commits. Project export adds **Published**
  alongside the saved working files; published ZIPs exclude drafts and cannot include Git history.

| Existing data or workflow | Migration |
|---|---|
| Existing default-branch history | Its tip becomes the first durable snapshot; commits and refs are preserved. |
| Staged, unstaged and untracked local files | Preserved on startup; a later commit carries them to authoring as Git permits. |
| Existing feature branch | Remains selected; publication is explicit. |
| Application agent grants | Unchanged; no preview access is added. |
| An older browser session | Reload to use the preview routes. |
| Outside default-ref changes | Remain pending until adopted; no non-fast-forward adoption. |
| Default project ZIP | Saved-file behavior is unchanged; published source is optional. |

Publication does not validate an entire definition set, maintain dependency manifests, or create
and protect release tags. Existing tags inside published history remain usable as historical inputs.

- Agent context: every document of a context names its `role` (`mapping`, `ontology`, `semantic` or `source`),
  and the answer lists `boundMetricIds`, the metrics bound directly to the selected concepts
  (including metrics bound straight to a concept).
- Examples: the Mapped commerce and Subscription billing ontologies describe their value types and
  the commerce entities, so the Mappings AI context and the graph show a definition for each.
- Mappings follows the open file without a mapping picker. It shows matching mappings or all
  mappings of the project when none covers the file, with connected layers, concept details,
  per-binding lineage and source navigation, governed metrics and agent context.
- The Group menu uses the shared accessible menu while retaining manual grouping corrections.

- Bundle DM Sans and Manrope under the SIL Open Font License so the workspace typography works offline; add sans-serif fallbacks to display headings and controls.

### Fixed

- Older item-address aliases resume after deletion when the current locator is explicitly reconciled.

- The administration audit retention setting reaches the single production audit log.
- Catalog cards show complete descriptions. Edit stays visible on touch and appears on hover or focus on mouse-driven desktops.
  The wider catalog search stays scoped to that view.
- Fade the project tree only at edges with more rows to scroll.
- Compact lineage cards pack to the available pane so fitted names wrap within their cards.
- One failed mapping context no longer hides healthy mappings, and Back restores each mapping's
  concept, dataset expansion and query-panel state after opening another file.
- Commit is unavailable while the open file's save needs action; an invalid edit keeps the
  file kind in the header. Repeating an unchanged Full pierce reports that everything is shown.

- A fresh development server no longer reloads the page while the Network graph loads for the first
  time. `cytoscape` and `cytoscape-fcose`, which only the layout worker imports, are now optimized
  at start-up. This was the cause of the `test:ui` "Fit model" timeout (the v0.6.1 known issue):
  the reload dropped a file open and Graph tab click made just before it.
- `test:back-history` walks to a side table that is in view. The first side table of the mall
  contract sits partly above the pane on opening, with its **Walk here** button under the page
  header.

- Keep the selected entity readable, including after expanding areas, and fold graph controls
  before the toolbar wraps.
- Keep neighborhood Walk targets in view and the center description readable; group cross-file links under Other files.
- Let phone Neighborhood controls wrap when the center name needs a wider search field.
- Offer Fit for a Full pierce result that cannot fit at readable scale.
- Preserve identifier word boundaries, humanize area labels and correct singular entity counts.
- Keep area titles clear of cards and relationship strokes, including wrapped titles on phone-sized counted Network graphs.
- Space metric badges, frame the mini-map and bound minimum zoom relative to Fit. Hidden mini-maps
  leave the entire phone canvas available for Fit.
- Keep the full-screen Exit visible on phones and limit the details pane height.
- Open Network as counted area cards when names at Fit would be too small, including when returning with browser Back.
  Pack named areas to the pane and try tighter rows or taller portrait cards when that keeps the full model readable.
  Frame the complete counted layout on phones.
- Open Layered on the first area at readable scale while preserving its routes. Explicitly collapsing
  all areas frames the counted cards together.
- Compact table headers on the Lineage tab and align embedded canvases with the table content width.
- Keep lineage hop controls on one row and group viewport actions beside the walk trail.
- Keep the inspected lineage card in view when zoom reveals its columns or its column list changes height.
- Reveal the column rows when a bundled lineage line splits so the individual connections can be read.
- Keep walk targets usable at reduced zoom, hiding them when their card cannot hold the target.
- Identify walked lineage centres with a wrapping caption, retain CENTER beside the card name and provide a collapsible phone legend.
- Explain empty graphs and disable unavailable hops or mapping steps. Keep unmapped concepts inspectable in populated mappings.
  Disable layout controls while positions are pending.
- Reject edge-label positions crossed by routes or clipped by the pane.
- Correct the documented foreign-key range to one through three; distinguish mapping steps one through five.
- Share compensated name-only cards between lineage and mappings. Keep dense reaches pannable when complete names cannot all fit in the pane.
- Place relationship labels in clear space in compact mapping views. Crowded labels remain available on hover.
- Offer Walk from a selected fitted card and retain 24 px targets after zooming in.
- Dark source comparisons use themed gutters and collapsed-line surfaces.
- Staged deletions keep their selection and show committed content with a Deleted (staged) label.
- Phone Source control opens a unified diff with Back to changes; stale-save dialogs keep their actions inside the viewport and distinguish overwriting from safe actions.
- Invalid Source drafts keep one located message beyond the header state. Read access replaces unavailable commit and branch-creation controls.
- Diff headers show the filename once, dark YAML keys differ from values, and Source control, clone and validation wording is clearer.
- Access grants validate e-mail addresses beside the field and use **Review change** before confirmation.
- Refusing deactivation of the last active Admin removes the confirmation action and explains why.
- Access checks display allowed or denied results beside their actions, with details folded away.
- Direct Admin addresses explain when the Admin role is required and provide a workspace link.
- Admin forms and tables have consistent width limits, readable audit labels and dates without seconds. Review dialogs place the primary action on the right.
- Script-free authentication pages use primary actions, plain explanations and the configured support address, with administrator guidance when none is configured.
- Catalog searches explain empty results and offer Clear search with a result count.
- Metric authoring keeps its title and actions stable, provides a searchable data inventory, and places validation feedback beside fields.
- Trash lists deleted files from other projects and marks Empty trash as destructive.
- Phone mappings open concept details with Back to concepts; resolved bindings open by default.
- First run offers import and an example without inactive tabs, and menus put available actions first.
- Disabled actions have solid muted borders; native controls share the theme focus ring and selects use a single chevron.
- Group colors avoid red hues, metric change previews wrap long lines, and deletion previews describe the future action.

## v0.6.1 — 2026-11-03

### Changed

- Entra: group grants are checked through the signed-in person's own delegated Microsoft Graph
  access (`User.Read`, `/me/checkMemberGroups`) instead of an application token. A failed lookup
  keeps the session and drops only the grants that came from groups. Session refresh survives a
  short identity-provider outage.
- Entra: a grant or restricted path that names a group by anything other than its GUID object ID
  now stops startup with an error beginning `grants:` that names the ID. Replace such references
  with object IDs before upgrading.
- Group names in the Admin panel are the labels stored with each grant for every provider except
  Keycloak, which shows the group identifier. The application-only Graph group lookup and its
  token were removed.
- The Network graph uses fCoSE again (in a worker), then packs the areas with ELK. Links between
  areas stay drawn.
- Grouping uses the generic modes only. The curated UBL areas are gone; a saved choice of them
  falls back to Automatic and keeps manual corrections and group names.
- The button that follows every connection is named **Full pierce**.
- Lineage cards show whole names and their badges under the name, so cards are taller.
- **Zoom to group** in the Graph toolbar is at most 100 px wide so the toolbar stays on one row on
  a laptop; a longer group name ends in an ellipsis and shows in full on hover.
- The dataset **Lineage** tab opens on the whole dataset when its column names stay legible, and
  otherwise on the nearest tables with the center table whole. **Fit** still shows every table.
- Opt-in React UI profiling for local investigation (a `profile` build mode).

### Fixed

- **Fit** on a lineage canvas shows every card of a large expanded group; before, cards past the
  zoom limit were left undrawn.
- The grant form no longer has two fields that a screen reader announces as "Group object ID".
- After **Re-layout** the lines are routed again in the routing worker (the v0.6.0 known issue).

### Known issues

- At 1280×720 the mall example's Graph canvas is 407 px tall where the responsive check expects at
  least 421 px. `test:responsive` reports it at "mall Graph toolbars keep the canvas height".
- On a dataset's Lineage tab, the **Walk here** button of a neighbouring table does not become
  clickable in `test:back-history`.
- Opening the Graph tab right after reopening a file occasionally shows no Graph toolbar within
  30 seconds; `test:ui` reports it at the "Fit model" step about one run in three.

## v0.6.0 — 2026-10-30

### Added

- The header follows its design: **Commit** shows how many files of the project differ from the
  last commit and is drawn faded while there is nothing to commit, and an avatar with the person's
  initials sits at the right in local and server mode. Its menu opens **Admin** for those allowed;
  in server mode it also holds **Connected accounts** and **Sign out**.
- Several people can be Admin at once. Removing, narrowing or deactivating the last one is refused
  with `last-admin`; tests cover both rules through the API.
- **New file** creates the first (or next) definition of a project from the app. An empty project
  offers it beside **Import files**, and a project's actions menu has **New file…**. Choose an Ossie
  ontology, semantic model, mapping or an ODCS contract and a name; the app saves a minimal file
  that validates with no findings as `<name>.ontology.yaml`, `.semantic.yaml`, `.mapping.yaml` or
  `.odcs.yaml`, refuses a name already used, and opens it. A mapping points at an ontology and a
  semantic model of the project and is disabled until both exist. It needs the same permission as
  importing files.
- The app works on one **selected project** at a time. Opening a file selects
  its project, and choosing another project's row in the sidebar switches to it. Every view shows
  that project only: its files, metrics, Mappings, shared references, Neighborhood trail, Source
  control, Trash files and import target. Nothing falls back to another project's documents, and
  Back and Forward bring the previous project back.
- **Trash** lists the selected project's deleted files in one section and deleted projects in
  another, and says how many deleted files of other projects are not listed.
- `GET /api/agent/projects` lists the projects an agent client may read, as
  `{projects: [{slug, name}]}`, so a client can find the slugs the other agent requests need.
- Admin has a **Git remotes** section that lists every project with its remote address, or "No
  remote", and offers **Set remote…** and **Remove remote** for each. In Source control, **Remote…**
  now appears only for Admins; everyone else still sees the address and Fetch, Pull and Push.
  Setting or removing a remote already required Admin on the server, and a test now covers it.
- Back and Forward now undo and redo every action a click caused, not only a change of file or
  walk. The browser buttons, the mouse buttons and the Neighborhood and lineage arrows share one
  list of actions: files, tabs, selections, centres and expansions, graph switches, opened areas,
  groups and bundled lines, layout and grouping choices, Mappings concepts and **Show more**, and
  metric selection. Typing and deletions are not undone by Back.

### Changed

- Breaking: `GET /api/agent/catalog`, `GET /api/agent/context` and `POST /api/agent/plan` now
  require a `project`; requests without `project` now return 400. References resolve inside that
  project only. A project that is unknown or that the client cannot read gets the same 400
  `Project not found.`, and a `mappingId` that belongs to another project gets 400. Discover the
  slugs with `GET /api/agent/projects`.
- Source control follows the selected project: its separate project list is gone. In a repository
  shared by several projects it lists the selected project's changes and counts the others, since
  Stage all, Unstage all and Commit still act on the whole repository.
- After a file is deleted or a project is removed, the app opens the first file of the selected
  project, or shows its empty state, instead of a file of another project. Start-up opens the
  recorded project or the first one. **Import files** into an existing project starts on the
  selected project, and the repository row in the sidebar acts for it.
- The delete warning counts a reference as still resolvable only when another file of the same
  project defines it.
- The sidebar starts with one **Add project** button whose menu holds **Import files**, **Clone a
  repository** and **Load an example**. Its footer is now **Trash** and **Settings**, a row like the
  navigation above it. **Settings** opens a panel with **Theme**, **Clear workspace** and **Admin**,
  so the Theme control, the Examples and Import buttons and the header's **Admin** button are gone.
  The examples drop their "Load" prefix, as they now sit under **Load an example**.
- Show the header as one row at every width. The title is the open file's name (the model's long
  name is its tooltip), with a muted line under it that reads project, kind and save state; the
  kind badge and the save-state pill are gone, and a save that needs action turns red and
  underlined. **Commit…** is the primary button, followed by **More actions**, whose menu holds
  **New** and **Export**; the separate **New** and **Export** buttons are gone. **Admin** is under
  **Settings**. With no file open the title reads "Open a file from Projects" and Commit is left
  out. On a phone (up to 650 px wide) the row shows the file name, a dot for the save state,
  **Commit…** as an icon and **More actions**; a save that needs action keeps its words beside
  the dot. Below 1100 px **Commit…** is an icon on every
  window. Keyboard focus now shows a ring in the theme's focus colour, including on the brand
  buttons.
- Show the metric filters (Group by, Type, Status, Owner, Governed only) beside the search box
  again instead of behind a Filters dialog, and show a metric's Rules and SQL preview open in its
  detail instead of closed behind Show.
- Show the remote address and **Remote…** in Source control again, so the remote form is one click
  away, and keep the model tabs and **Find an entity** above Source control. **Fetch**, **Pull**,
  **Push** and **Sync** are buttons under the remote line again; **Sync…** remains only on a server,
  for Pull, Publish and Push of the published branch.
- Show graph options in the graph toolbar instead of a View options dialog. Layout is a
  Layered / Network switch, and Labels, Value types, Metrics, Mini-map and the other switches keep
  a fixed name with a check mark when on. The Neighborhood **Re-center** button, which puts nodes
  back in their columns, is now **Re-arrange**.
- Open the sidebar Examples menu as a flyout against the right side of its button, level with it,
  with the button's arrow pointing at it, on windows wider than a phone; it keeps opening upward
  on a phone.
- Suggested graph areas join small communities into larger ones, level by level, as the Louvain
  method does, and entities with no relationships are grouped by type instead of getting an area
  each. The mall semantic model now opens with 11 areas instead of 48.
- Show a semantic dataset that copies an ODCS table column for column as that table's card, with
  a Semantic dataset badge beside its type, instead of a second card joined to it line by line.

### Fixed

- The Neighborhood walk trail records **Show all connected** once: repeating the same run focuses its
  step and a run that opens nothing new adds none. The step reads "All connected to <name>" in the
  Neighborhood, lineage and mapping views.
- Neighborhood cards show their whole description and the type in words ("Entity type"), never
  overlap, and links stay outside card bodies and spread along the card side they arrive at.
- Mappings: **AI context** shows the same context `/api/agent/context?concept=` returns for the
  selected concept (or all concepts) instead of an empty list when the documents declare no
  `ai_context`. The tab scrolls as one page; the concept list starts at 12 and the binding list with
  3 dataset groups, with **Show N more datasets** for the rest.
  The query button is named **Show query**, and the heading buttons keep their whole label.
- Admin grants: the **Applies to** select is as wide as its longest option.
- Header: **Commit** is off while the project has nothing to commit. It looks like the other
  disabled buttons, and hover or focus says "Nothing to commit. Edit a file first."
- Entity details: the relationship list flows in the panel's own scroll, with no nested scroll box
  and no sideways scrollbar. Rows wrap so no name is cut.
- `test:clipping` and `tests/admin-clipping.test.tsx` fail when a button, label or chosen select
  value is cut.
- The grouped Graph (Network view) shows each area as a tile sized to its entities, packed without
  overlap. Entity names and area titles are always whole, never cut with an ellipsis. Links inside
  an area are drawn; links between areas are summarised on the tile ("links to N areas") and drawn
  only for the selected entity. The graph toolbar wraps to more rows instead of cutting a control,
  and the Labels, Mini-map, Value types and Metrics switches keep their label centred when off. Layered area headers are a little
  taller to hold the same title.
- The UBL example opens without a "Basic checks only" warning: its ontology declares its Ossie
  version and gets the full schema checks. Its mapping now maps all 45 components to their datasets
  and all 277 roles to their keys or bridge tables, instead of mapping no concept. The commerce
  workspace's sales mapping maps Customer, Order, OrderLine and Product to the sales tables.
- **Mappings** lists only the open project's mapping documents, and says when the project has
  none, instead of offering every project's mappings.
- **Load an example** opens the examples beside the **Add project** menu again, by pointer or with
  the right arrow key; on a phone they replace the menu under **Back**. **Settings** shows the
  theme as one control without a focus ring after a click, stays inside the phone drawer, and lines
  Trash and Settings up with the navigation above.
- Git remote flows explain themselves. A failed clone keeps its URL, name and folder and offers
  **Edit details** and **Retry** beside **Close**, with a plain line above Git's output. A clone
  with no commits or definitions says so instead of "Every definition file is valid", and **Open
  project** then lands in that project with an empty-project page and **Import files** rather than
  leaving the previous model on screen. Source control on a repository with no commits no longer
  says it matches the last commit. A branch with no upstream shows **Not published** with a
  **Publish branch** action, and a **Tracking origin/…** line under the branch picker names the
  remote branch Pull and Push use. A rejected push leads with "Push rejected: the remote has
  commits you have not integrated." and **Pull remote changes**, with Git's output under **Show
  details**. Feedback such as "Fetch finished" disappears when the remote changes. The credential
  guide tells you to sign in once from a terminal with a copyable command for the current remote,
  then retry. **Remote…** starts on the address field, **New branch** returns focus to its button
  when cancelled, and Admin → Git remotes with no projects points to **Add project**.
- The ODCS graph no longer hides cards behind a "N of M cards shown · Show all" control. Every
  card is laid out, the first view frames the nearest cards at a readable size, and expanding an
  "N more tables" card lays out all of its members.
- ODCS property rows edit the logical type and the Required, Unique and Primary key flags in the
  table again, with physical type and tags in columns of their own; **Edit** keeps the rest.
- The ODCS Contract page shows team and roles on the page again instead of behind a count button.
- The graph no longer loses its position and background when Admin opens while the graph is
  refitting to a new size.
- Catalog cards show an entity's whole name again, wrapping long names such as
  CommodityClassification between their words instead of cutting them with an ellipsis.
- Open the whole-model graph on every entity by name in the Network layout, as before, instead of
  one counted card per area; only models above 250 entities start folded. Idle lines are faint
  again.
- Keep neighborhood cards whole when zoomed out: type, description, metric count and the full name
  stay, and **Labels** on shows every relationship name at any zoom. A phone opens with twelve
  neighbors again.
- Keep the Graph toolbar on one row at 1280 px, with **Re-layout** as an icon, so the graph keeps
  its height. On a phone the Controls panel closes when the details sheet opens.
- A neighborhood expansion no longer leaves cards unmeasured, which could keep the view from
  fitting.
- Lineage lines can be clicked: a single line selects its relationship, a bundled line splits
  into its lines, and a line to a counted card opens it.
- A lineage card that shows more columns stays in view where it was, instead of leaving the
  view, and the view pans so the whole card shows, or its top when it is taller than the canvas.
- Clicking a bundled line to a counted card keeps the card at its other end on screen, so the
  canvas is never left empty.
- Keep the Graph toolbar of the ontology and of an ODCS contract on one row at 1280 px with the
  mall example: the area zoom is a narrower select marked by an icon, and the ODCS toolbar spaces
  its controls more tightly.
- Keep the Mappings tab at a normal height: the concept list and the bindings scroll on their own,
  each dataset group shows its first five bindings with Show more and Show fewer, and a long
  concept list does the same. The tab opens on a mapping of the open file's project.
- Keep the whole sidebar footer, including the Theme control, visible at short window heights; the
  project list shrinks and scrolls instead.
- Stop the project list from shrinking to a single row after loading several examples, and keep it
  stable after deleting a file or a project.

### Known issues

- After **Re-layout** on a graph that keeps the same arrangement, the lines are not routed again in
  the routing worker; the earlier routing, done on the main thread, stays in place. The graph draws
  correctly, but a very large model can respond more slowly. `test:ui` reports it at the "routes
  the lines a second time" check.

### Documentation

- Three diagrams in the README, ARCHITECTURE.md and the server-mode guide: identities and access,
  how a request and an edit travel, and what the workbench talks to and never does.
- Explain the architecture, full technology stack and definition-to-preview flow in the README.
- Provide task-oriented user, server, configuration and development guides.
- Consolidate repeated setup/behavior explanations and separate release evidence from current use.

## v0.5.1 — 2026-10-25

### Fixed

- Keep sidebar lists on complete rows when opening, resizing and scrolling, including at the end.
- Wrap long neighborhood identifiers at natural boundaries instead of leaving short suffixes.
- Keep the deprecation reason readable and its actions together on phone-sized screens.
- Use operation-neutral recovery guidance and correct singular/plural validation labels.
- Show an RDF refusal once while preserving its Source action and distinct errors.
- Preserve compatible graph measurements when regrouping and invalidate changed lineage ports.
- Keep internal graph metadata out of SVG elements.
- Apply a reproducible, pinned React Flow ESM patch to schedule observer-driven node and pane
  measurements outside resize delivery, with cleanup of queued work on unmount.
- Make unsaved-draft and example-load verification wait for the intended application state.

### Verified

The frozen complete gate passed 1,893 tests, 664 mutation targets and all six stages, including
browser/container checks and image scanning. Its complete log contains no resize-loop,
unrecognized SVG-prop or missing-handle warnings. These counts describe that release, not later
revisions. See [the recorded results](specs/004-ui-polish/remaining-polish-results.json).

## v0.5.0 — 2026-10-24

### Added and improved

- Broader responsive/light/dark UI coverage and shared readable dialogs, menus and wizard steps.
- Improved graph, neighborhood, contract and column-level lineage presentation and navigation.
- Full-page access administration with section navigation and reviewed confirmations.
- Governed metrics, bindings and contract lineage across every metric-bearing example.
- Project ZIP export with an optional permitted Git-history bundle.
- Repository-folder clone and sparse-checkout workflows, with reviewed local folder moves.
- Startup-loaded brand bundles for product name, logos, favicon and theme-token overrides.
- Structured operational logging and opt-in server-only OpenTelemetry/Azure Monitor reporting.

The application remains a definition editor and planner: no metric preview or warehouse query is
executed. Earlier specification and audit records remain under `specs/`; the v0.5.1 follow-up
closes the minor findings retained in the original v0.5.0 release.
