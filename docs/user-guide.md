# Using Semantic Workbench

Semantic Workbench edits definitions as files and explains how metrics are calculated. It never
connects to a warehouse, executes an analytical query or calculates live metric values, and it does
not perform OWL reasoning. It does run SHACL shapes and their SPARQL constraints over one file of
the same project, in the browser, with no network. SQL shown in the application is a preview.

For installation, see [the README](../README.md#quick-start). Shared-server sign-in and permissions
are covered in [the server guide](server-mode.md).

## Workspace navigation

The app works on one project at a time, the **selected project**.
Opening a file selects the file's project, and choosing another project's row in the **Projects**
tree switches to it and opens its first file (a project with no files shows its empty state).
Everything else follows the selected project: the open files, metrics, Mappings, shared references,
the Neighborhood trail, Source control, the files in Trash and the project that Import starts on.
Nothing falls back to another project's documents, and Back and Forward return to the project you
left. Other projects stay in the tree so you can switch to them.

Unsupported file extensions are skipped at selection with a one-line notice, without opening the Source repair editor.

On first run, **Import files** and **Open example ontology** start the workspace; tabs and entity search appear after a definition opens.

The sidebar starts with **Add project**, whose menu holds **Import files**, **Clone a repository**
and **Load an example**. The examples open beside the menu; on a phone they replace it, under a
**Back** row. Below it are **Model explorer**, **Source editor**, **Source control**, **Mesh**,
**Glossary** and the **Projects** tree, and the footer holds **Trash**, **Settings** and where the project folders live.
**Settings** opens a panel beside the sidebar, level with its row (on a phone, above it), with
**Theme** (System, Light, Dark), **Clear workspace** and, for people allowed to administer,
**Admin**. The tree has its own scrollbar and takes the height left above the footer, so the footer
stays fully visible at any window height. All files remain reachable by scrolling and keyboard
focus. The selected file is brought into view when it would be hidden.

The project tree fades at an edge while there are more rows in that direction.
On desktop, drag the sidebar separator or use its arrow keys, Home and End to choose a width
between 220 and 520 pixels; the browser remembers it. Long project and file names wrap to two
lines and retain full-name tooltips. Below 1100 pixels the sidebar becomes a drawer. A drawer
opened while the workspace loads stays open when the initial document appears.

The header is one row at every width. Its title is the open file's name, with the model's long
name in the tooltip; with no file open it reads "Open a file from Projects" and has no Commit
button. Under the name, a muted line gives the project, the kind of file and the save state. A
save that needs action, such as "Not saved: 2 errors", turns red and underlined; selecting it
opens the findings. On the right are **Commit** (an icon below 1100 px), **More actions** and
the avatar. **Commit** shows how many files of the project differ from the last commit; while
there is nothing to commit it is faded, and hover or focus says why. **More actions** holds **New** and **Export**; on a phone the **New** items open
in place, under a **Back** row. On a phone (up to 650 px wide) the row shows the file name, a dot
for the save state, **Commit** as an icon, **More actions** and the avatar; a save that needs action keeps
its words beside the dot. Tabs that do not fit scroll sideways with edge cues; keyboard navigation
reveals the focused tab. Model views, Source and Source Control retain separate sidebar navigation
states.

**Settings → Admin** opens the administration page for people allowed to administer. Its **Git remotes**
section lists every project with its remote address, or "No remote", with **Set remote** and
**Remove remote** for each project. With no projects it says so and offers **Back to
workspace**, where **Add project** is. Addresses are shown without credentials. The avatar at the right of the header
shows the initials of who is working and opens **Admin** for those allowed. In server mode its
menu also contains **Connected accounts** and **Sign out**; in local mode there is no sign-in, and
the avatar reads "L" for the local workspace.

Access grants validate e-mail addresses beside the field. Choose **Review change** to inspect
who gains or loses access, then confirm the reviewed proposal. A refusal to deactivate the last
active Admin replaces the confirmation with an explanation. **Access check** shows its allowed
or denied answer immediately below the actions, including on a phone. Opening an Admin address
without the Admin role shows a notice with **Back to workspace**.

### Back and Forward

Back undoes the last action a click caused, and Forward redoes it. The browser's Back and Forward
buttons, the mouse's back and forward buttons and the Back and Forward arrows of the Neighborhood
and lineage trails all move through the same list of actions. Back covers opening a file, changing
the tab, selecting an entity, a relationship or a metric, centring or expanding the Neighborhood,
the lineage walk (centre, expand, full pierce, opening a count card or a column list, splitting a
bundled line), opening or collapsing graph areas, the graph, Neighborhood and lineage switches
(Labels, Value types, Metrics, Mini-map, Technical resources and the others), layout and grouping
choices, the Mappings concept and **Show more**, and the sidebar's folders. Typing is not an
action: the editor keeps its own undo, and text in a search box is not restored. Deleting a file is
not undone by Back; **Undo** in the toast and **Trash** restore it. Back and Forward only change
what is shown: a grouping choice is saved when you make it, and going back shows the earlier
grouping without saving it. After a reload the earlier actions are gone, and Back leaves the app as
the browser normally does. The Admin page keeps its own
address, so Back leaves a section as before.

### Glossary

**Glossary** in the sidebar searches every term in the projects and mesh providers you may read:
the names, labels, synonyms and definitions the files already hold. Type in the box to search;
accents and capitals are ignored, whole words match, and a term whose name is exactly what you
typed comes first with an **Exact name** chip. With the box empty the page lists every term from A
to Z; the letter bar jumps to a letter and **Show more terms** reads the next 50. **Project**,
**Kind** and **Status** narrow either list, and a project that publishes an interface other
projects import is marked as a mesh provider. Each term shows its kind, its governance status,
its definition, the other names it goes by and the file it lives in; **Open** opens that file in
the Catalog with the term selected. A search shows at most 100 terms; add a word to narrow it.

## Files, imports and project organization

Choose **Add project → Import files** and then **A new project** or **An existing project**. One selection for a new
project becomes one project, named from its definitions when possible. New-project imports are
preflighted as a batch. Errors open **Review import** so you can choose a file, repair its source
or filename, and import only when all errors are resolved. Cancel leaves the current document and
workspace untouched. Batch registration is journaled rather than leaving a partially imported
project. Repaired drafts remain available for retry. If a network reply is lost, refresh and
inspect the workspace first: the server may have completed the import even though the browser
did not receive its result.

### Creating a file

An empty project shows **New file** beside **Import files**, and every project row has **New file…**
in its actions menu. Choose a kind (Ossie ontology, Ossie semantic model, Ossie mapping or ODCS
contract) and a name. The app saves a minimal file that validates with no findings, named from
the name you typed: `<name>.ontology.yaml`, `.semantic.yaml`, `.mapping.yaml` or `.odcs.yaml`
(`Sales Orders` becomes `sales-orders.ontology.yaml`). It then opens the file, so **New** in the
header can add concepts, datasets and the other items at once. A name that is already used in the
project is refused with a message; names are compared without regard to case.

A mapping points at an ontology and a semantic model, which you choose from the project's files.
**Ossie mapping** stays disabled until the project holds both, and the dialog says which one is
missing. In server mode the action appears only for people who may import files into the project;
the file is saved through the same checked path as an import.

A project or file's actions menu provides rename, new file, import, move, export, history and delete actions
as applicable. Each row also has a direct trash button. Renaming a project preserves its folder
identifier. Importing a filename that already exists asks whether to replace it or keep both.
Supported files that are invalid on disk stay listed and open in Source for repair. Unsupported
file types are not model documents, but Source Control can still show their Git changes.

Files changed outside the application appear through live updates, normally within about two
seconds. A full scan also runs every 60 seconds. An open document follows disk changes unless it
has unsaved edits. Git-ignored files are omitted, except that an already tracked file remains
listed even when a new ignore rule matches it.

Imports and example loads make a commit containing exactly the imported files when Git, an
identity and repository state permit it. Other changes are left alone. If committing is not
possible, the files are still imported and the application explains why.

### Saving versus committing

Valid Source edits autosave one second after typing stops. Item editors, add/delete dialogs and
the metric wizard retain explicit **Save to file** or confirmation actions. Saving never implies
that a file has been committed or pushed. A commit on the default branch first moves authoring
to `work/local`; commits on a feature branch keep that branch. Agents see no new definitions until
you **Publish** the committed changes.

The save-state indicator distinguishes saving, saved-but-uncommitted changes, validation errors
and a changed disk version. Invalid text remains an unsaved draft that survives reload. Selecting
the indicator or **Validation details** opens the findings. SQL syntax findings are warnings and
do not block saving.

The **Export** entry of **More actions** downloads the current open source, including an invalid
unsaved draft, without saving or committing it. Use it to keep a separate copy before resolving a
conflict or abandoning a draft. **Export project…** is different: its ZIP reads stored project
files and excludes unsaved drafts.

Every save carries the SHA-256 of the source it started from. If that version is stale, the save
is refused and a side-by-side diff offers these choices:

- Keep editing, with automatic saving paused for that file.
- Load the current disk version.
- Explicitly replace it with your version.

Untouched bytes, comments, quoting, indentation and line endings remain unchanged. File replacement
is atomic. Multi-file imports, moves and other coordinated changes use a recovery journal that is
completed or rolled back at the next startup.

**Commit…** lists changed files with a diff, initial selections and a suggested message.
**Commit** commits only selected files; unrelated staged or unstaged changes are preserved.
**Commit & push** then performs an explicit push. **Revert to last commit** asks first, restores
the committed file and retains the replaced version in the trash.

### Delete, undo and restore

A delete confirmation lists the affected files, unsaved drafts and references that would stop
resolving. Files and projects move to the trash rather than being immediately destroyed. A project
keeps its Git repository and history. Git sees deleted files as normal uncommitted deletions;
history is not rewritten.

**Undo** is available for ten seconds and restores files, drafts and grouping corrections.
Afterward, **Trash** can restore entries or permanently purge them. It lists the selected
project's deleted files and lists other projects' deleted files under their project names, with a switch action. A separate
section lists deleted projects. Emptying the trash asks for
confirmation and removes the entries of every project. Restore never silently overwrites another file: it offers a free name when needed.
A file whose original project no longer exists can be restored into a newly created project.
Server mode also applies project-creation, ownership and restore permissions.

**Settings → Clear workspace** moves the projects to the trash. Shared-repository projects are handled as
repository groups so their history and unpublished work can be retained together.

### Project export

Choose **Files to export → Standard Ossie (compiled)** for a derived ZIP of the published snapshot.
Review the dropped values, accept that exact report, then download. **Validation details** on a
Tessera ontology offers an unpublished check of saved working files and a reviewed conversion of
one clean, committed ontology. See [check, compile and convert](compile.md) for acceptance,
conflicts and the distinction from byte-preserving export.

**Export project…** downloads a streaming, uncompressed ZIP containing the project's stored files,
relative folders and `.gitignore`. It excludes `.git/`, ignored files and unsaved drafts. The dialog
names known unsaved edits and can offer **Save and export** for the open file. When a snapshot
exists, **Files to export → Published** selects it instead of **Working copy (saved files)**.
Published disables Git history and does not save or include the open draft.

`GET /api/projects` includes each readable project's settled `published` identity (`branch` and full `commit`,
or null). This metadata and the Published export choice require no Git history permission.

`GET /api/projects/:slug/export?source=published` instead archives exact committed snapshot bytes
for the files the caller may read. `source=editing` is the default. Both file exports omit the
workbench’s address-history bookkeeping. Published exports never include
unpublished work and reject `history=1` with “history is not available for the published source”.

**Include Git history**, off by default, adds `git-history.bundle`. The bundle can be read by
`git clone`; it is not a copy of the internal `.git` directory. Project exports larger than
64,000,000 bytes are refused before response bytes are sent.

In server mode, exports include only readable files from the caller's view. The number omitted
appears in `X-Export-Omitted`; omitted names are not disclosed. History is allowed only for a
whole-repository project when the caller may read every path touched in Git and every address
history endpoint in the exported branch. The bundle includes the checked-out branch. Exports are audited.

### Grouping suggestions

The application suggests moving an isolated file into another project only from explicit
relationships: matching Ossie model/ontology references, a shared IRI, or matching ODCS physical
names and semantic dataset sources. Similar filenames alone do not count. The suggestion lists
its evidence. **Add to project** moves the file; **Dismiss** remembers the decision. Files are
never regrouped automatically. In server mode, suggestions and dismissals follow each person's
working copy and access.

## Source Control and Git repositories

Local mode uses the machine's Git configuration. **Set Git identity…** writes repository-local
`user.name` and `user.email`, optionally for other repositories that have no identity. It never
changes global Git configuration. Without Git or an identity, definitions can still be edited;
a banner explains which version-control operations are unavailable.

In local mode, commit on your authoring branch, then **Publish** when the definitions are ready
for agents. Starting a commit on the default branch moves authoring to `work/local` while preserving
staged and unstaged work. Existing feature branches stay selected.

When a repository's default branch is itself named `work/local`, select another authoring branch
before committing. The application refuses to commit directly on that default branch.

The Git status API includes a `published` block identifying the durable snapshot and the
authoring branch's ahead/behind counts. A pending outside move is reported separately. The local
upgrade notice remains visible until explicitly acknowledged;
`POST /api/projects/:slug/git/acknowledge-publication` stores that choice as a typed personal publication notice
and changes no Git ref, index or file.

Mappings labels its context and SQL as a **Preview of your working copy** and displays the
current published commit from Source Control. Preview includes saved, unpublished edits; exported
context from Mappings is a preview too. Agents use the published endpoints instead.

The **Source control** panel shows **Published: branch @ commit** separately from the authoring
branch and its ahead/behind counts. In local mode, **Publish** advances the snapshot without pushing.
A remote default branch also shows its commits ahead of published, using only the last fetched
tracking ref. Status never fetches in the background. An outside default-branch move instead offers **Adopt**; a diverged move remains disabled until
repaired. **Got it** dismisses the upgrade notice for the current person.

The **Source control** panel provides:

- Staged changes, unstaged changes and merge conflicts of the selected project, with side-by-side
  diffs. In a repository shared by several projects, changes of the other projects are counted in a
  note rather than listed; Stage all, Unstage all and Commit act on the whole repository. Switch
  project in the sidebar to see another project's changes.
- Per-file or bulk stage/unstage, commit messages and commit actions. A selected deletion stays
  selected when staged; its comparison shows the last committed content and **Deleted (staged)**.
  On phones, selecting a change opens its unified diff in place of the list; **Back to changes**
  returns to the list.
- People without commit permission see **You have read access.** in place of the commit message,
  commit action and new-branch control. Editors and Stewards retain their permitted actions.
- Local and remote branches, new branches and branch switching. A **Tracking origin/main** line
  under the picker names the remote branch Pull and Push use; a branch with no upstream shows
  **Not published** instead of counters, and its first push is **Publish branch**.
- The remote address, and **Fetch**, **Pull**, **Push** and **Sync** buttons under it. **Remote…**
  to set the address up appears for Admins only (always in local mode); everyone else sees the
  address without the button. On a server, **Sync** opens Pull, Publish and Push for the published
  branch.
- The same model tabs and **Find an entity** search as the model views, so a tab is one click away.
- Exact-path, extension and folder ignore rules, plus a Source editor for `.gitignore`.
- File history and comparison of two revisions or a revision with the working tree. Source
  reads through Show and Versions accept published history and your own branch ancestry;
  another person’s unpublished commit is missing even when its full id is known.

An invalid draft keeps its **Not saved** header state and one located message in Source. The
footer keeps **Validation details** without repeating the validation-failure banner. If a save
finds newer disk content, the comparison dialog offers **Keep editing** as the primary action;
overwriting the current file is an outlined danger action. On phones, its buttons stack beneath
a unified comparison.

Pull merges rather than rebases. Conflicts remain visible until repaired in Source and staged.
Pull, Sync and branch switching refuse unsaved or uncommitted work rather than stashing it. Git
itself refuses to overwrite conflicting untracked files. If a hook or filter rewrites saved bytes,
the panel reports the mismatch. Managed repositories use `core.autocrlf=false`.

Remote commands run only after an explicit user action, can be cancelled and have a ten-minute
limit. Local credential helpers may open their own authentication window; the application shows
that it is waiting for Git. The **Credential setup guide** explains helper and SSH setup without
collecting a password or token; it also gives a command to sign in once from a terminal, because
the application cannot answer terminal prompts. After signing in, retry the action. A push that
Git rejects because the remote has newer commits shows a plain summary and **Pull remote changes**;
Git's own output is under **Show details**. Server-mode credentials work differently; see
[remote Git on a shared server](server-mode.md#remote-git).

### Shared proposals

In server mode, **Source control** has a **Proposals** section. **New proposal** asks for a name and the
projects it touches. **Work on it** moves your copy onto your own branch for that proposal, **Synchronize**
brings in what others contributed, and **Contribute** sends your commits to the shared proposal.
If another tab changes your branch or its last commit while you choose Work or Synchronize, reload
the copy and try again. Stewards
and Admins use **Check**, **Promote**, **Close proposal** and **Restore**. A repository holds up to 50
open proposals, and a name has up to 80 characters. Local mode has no proposals.

The **Review** section holds comments and verdicts. Anyone who may read the proposal may comment;
**Comment on** chooses the whole proposal or a changed item. If item choices cannot load,
only anchoring is disabled; the thread, whole-proposal comments and verdicts remain available. Item comments keep their original
address and follow recorded renames and moves in the proposal. Everyone reading the same proposal
sees new comments and verdicts without reopening it. Earlier verdicts remain visible with a warning
when the proposal changes.

Stewards, Admins and people with the **Approver** role may **Approve proposal** or **Request changes**.
Approver also has read access, without permission to edit, commit or publish. Approval normally needs
a person other than the proposal’s author and must apply to the current revision. A request
for changes persists across revisions and blocks promotion until that reviewer approves. An Admin can change the required count
in **Projects → Required independent approvals**; 0 permits promotion without review. Changes to the
count are audited. Local mode has no approval requirement.

The author-only explanation appears when no independent approval counts. The proposal shows the number of independent approvals and each missing review requirement before
you check promotion. **Promote proposal** stays disabled while review is missing or changes were
requested. After reviewers resolve those requirements, use **Check promotion** before publishing.
A new proposal event invalidates an earlier passing check, even when the head commit is unchanged.

Push, Sync and Push default send only commits in the published default branch’s history. The
destination must be outside `work/`, `proposal/` and `refs/workbench/`. To send new changes, publish
first, then use **Push default**. Sync checks before pulling and checks the resulting commit again
before sending it. If the pull adds unpublished history, Sync keeps the pull and reports that the
push was refused.

If you can read at least one declared project, you can see the proposal name, creator, contributors
and tip. The list of declared projects shows only the projects you can read.

### Clone a repository

Choose **Add project → Clone a repository** (the Import dialog also links to it). Supply a URL or local path, an optional name and,
if needed, **Folder in repository**. A clone is staged before registration. Failure, cancellation
or interrupted startup recovery leaves no partially registered clone. Invalid definitions are
listed for repair, not rewritten. A failed clone keeps what you entered: **Edit details** returns to
the form and **Retry** runs it again. A repository with no commits or no definitions is cloned and
reported as such; **Open project** then shows an empty project with **New file** and **Import files**.

Submodules are not fetched. Symlinks are checked out as plain files, line-ending conversion is
kept off, and external Git helper transports such as `ext::` are refused.

### Several projects in one repository

A repository-root `.semantic-workbench.json` can declare project folders:

```json
{
  "schema": "semantic-workbench/repository/v1",
  "projects": [{ "path": "domains/sales", "name": "Sales" }, { "path": "domains/finance" }]
}
```

Declared folders become projects after clone. Without a manifest, **Choose projects…** proposes
folders containing definitions, down to four levels, and can save a manifest. **Projects in this
repository…** changes the selection later.

The tree groups projects under their repository. They share a branch, history and Source Control
panel; repository-wide operations rescan every project. **Remove from workspace** unregisters a
subproject without deleting its files. **Delete folder** moves that folder to the trash. Removing
the final project through deletion moves the entire repository with its history.

Paths must remain inside the repository. Absolute paths, `.`/`..` segments, `.git`, duplicates,
unknown keys and nested project folders are refused. An invalid manifest leaves the repository
available as one project and reports why it could not be applied.

### One folder of a larger repository

**Folder in repository** accepts a clean repository-relative path such as `semantic/ubl`.
Absolute paths, `..`, backslashes and wildcard characters are refused. A trailing slash is removed.

A folder clone uses partial clone and cone-mode sparse checkout. Only that folder, repository-root
files and files directly in its parent folders are checked out. Git may fetch required blobs
later. A missing folder can be created with the first commit and push when the dialog offers it.

For an existing local project, the Remote dialog previews moving its files under the requested
folder. **Move files and save** records one move commit without rewriting history. It requires a
Git identity and no unsaved or uncommitted work. A retry finishes a move interrupted before its
commit. Changing an existing folder also requires no untracked files in the old folder.

Staging and commits are confined to the project folder. A branch without that folder is refused.
The panel header names the remote, branch and folder. Joining unrelated team history is supported
only through the local folder workflow; server mode instead instructs the caller to clone the
folder. Server working copies each retain their own sparse configuration.

## Model views and graph navigation

**Overview** retains business areas and a relationship matrix. Area cards pack into columns that
read top to bottom, each card keeping its own height, and list at most eight entities;
**Show all N** opens that area in **Catalog**, filtered to it. The filter ends when you leave
**Catalog** or change file. A line above the cards says how the model is grouped, as in Graph.
**Catalog** exposes definitions; search shows the matching count and offers **Clear search** when no entity matches.
a long entity name wraps between its words on the card instead of being cut. **Graph** shows the
complete interactive model; ODCS and mapping documents use their specialized canvases.
**Neighborhood** centers exploration on one entity.

Graph connections may bundle parallel relationships, but the inspector retains every original
definition. Selecting an entity lists its relationships; selecting a relationship shows endpoints,
roles, multiplicity, verbalization, join keys or RDF predicates. Shared references follow exact
IRIs or physical-source names, including QName expansion from declared prefixes; they are not
inferred equivalence.

### Full graph

The default **Network** layout places related entities close together inside each area, with whole names.
Links inside an area are drawn; each area says "links to N areas", and those links are drawn only
for the entity you select. Switch to **Layered (ELK)**, which preserves orthogonal routes while
they match current handles, with the **Layered / Network** control in the graph toolbar. The
toolbar also holds **Re-layout**, the crosshair select that zooms to an area (**Zoom to group**; a long area name ends in an ellipsis and hovering the select shows the full name),
**Collapse areas**, **Expand all**, and the **Show** menu with switches for **Labels**, **Value types**, **Metrics**,
**Mini-map** and **Traffic**. A badge on the **Show** button counts the switches that are on, and in the menu a check mark shows which
are on. When space is limited these controls fold behind **Controls**. Escape closes the
open menu and returns focus to its button; a second Escape closes **Controls** and focuses its button. The canvas supports grouped areas,
dragging, area zoom and selection. Resizing the window or the sidebar does not rearrange the
graph or undo your drags; **Re-layout** plans it again for the current window. Network detail routing uses a shared background worker;
whole-model views use less expensive paths.

Network first lays out the model and measures its smallest rendered entity name at the actual
Fit zoom. If any name is smaller than 9 screen pixels, it opens with one counted card per area
instead; models above 250 visible entities use counted cards immediately as a layout safety cap.
Expand an area or choose **Expand all** to show its entities and internal relationships. Your
explicit area choices are preserved. Counted-card text compensates for zoom. In Network, enabled
relationship labels between counted areas occupy separate positions clear of area cards and names.

Layered opens on the first area in the existing area order, at readable name scale. Pan to reach
the other areas, or choose **Fit model** to see the complete layout. Fit may make individual
names small; select an entity to center it at readable zoom. At fit zoom, **Labels** shows names only
for selected or hovered relationships; zooming in reveals all enabled labels.

### Traffic

When an operator has turned usage counters on, **Traffic** in the **Show** menu of the graph toolbar (Graph and
Neighborhood; on a phone, behind **Controls**) shades entities and relationships by how many requests
through this workbench asked about them in the last 30 days: a heavier outline, a longer bar and a
relationship line that grows. The legend below the graph names what is counted. Selecting an item shows
its count with the period and the split by operation, for example "1,200 requests through this workbench
in the last 30 days", and on **Catalog** and **Metrics** a **Sort by traffic** switch lists the busiest
first. Browser views are not counted, so opening an item here never raises its count. Traffic is off by
default and remembered for each model in this browser. If counters are off it says "Not collected" (an
Admin is told how to turn them on); it also says when nothing was counted yet, when counts are loading,
failed (with **Retry**) or unavailable for some days. See [usage counters](usage-counters.md).

### Neighborhood and expansion

Incoming neighbors appear left of the center; outgoing neighbors appear right, and a legend under the canvas names the line colors.
On phones, compact toolbar spacing leaves room for both direction and Traffic legends below the canvas.
The initial view centers the current card at readable zoom and
shows up to twelve neighbors, on a phone too, with a shown/hidden count and **N more neighbors**.
Cards keep their type (in words, such as "Entity type"), their whole description, wrapped to as many
lines as it needs, and metric count at every zoom. Cards never overlap, links stop at the card border
and never cross a card, and links that arrive at one card are spread along its side. **Labels** shows
every relationship name when it is on.
The picker ranks exact name matches first. Walking to a neighbor records a trail; Back, Forward
and breadcrumbs restore earlier centers (see [Back and Forward](#back-and-forward)). **Other files → Continue in <file>** follows an explicitly shared
identity into another project file and retains return navigation.

**+** expands a node in place without moving already placed nodes. **−**, **Undo expansion** and
walk history remove or restore only that expansion's contribution. **Full pierce** follows
Outgoing, Incoming or Both directions from the selection or center. It stops at 150 entities;
frontier markers explain hidden reachable nodes. **Expand further** permits up to 500, and **Stop**
cancels the worker operation. Each run is one trail step, "All connected to <name>"; repeating the
same run goes back to that step, and a run that adds nothing new adds no step. The Neighborhood, lineage and mapping views share the
same bounded traversal and the same step wording. A result that cannot fit at readable zoom offers
**N entities, Fit** to show the complete result.

The toolbar filters neighbors by **Relationship** and switches **Links between neighbors** and
**Technical resources** on or off; its **Show** menu switches **Labels**, **Value types**, **Metrics**
and **Traffic**. **Re-arrange** puts
dragged nodes back in their columns. OWL opens with classes only unless technical resources are
requested. Graph names and labels compensate for zoom; names retain full-name tooltips, and long
identifiers wrap at natural separators without changing their spelling. On phones, a long center name can move the
other toolbar actions to the next row.

### Full screen and grouping

Graph and Neighborhood support the toolbar's full-screen button or **F**. Escape or **Exit full
screen** restores the prior layout, zoom and selection. If browser full screen is refused, the
view fills the browser window instead. On phones, secondary controls sit behind **Controls** and
cross-file links behind **Other files**.

The **Group** menu exists only in the Graph toolbar (not in Overview). It offers declared domains,
IRI namespaces, suggested communities, or definition types, listing only the
ways that work for the open file, each with a one-line explanation. Automatic selects the first
applicable mode and the menu footer names the choice. When a file has fewer than two usable ways
to group, the menu is hidden. Communities are deterministic structural
suggestions, not new semantic facts: closely linked entities are joined, and those groups are
joined again while that keeps links inside areas. Entities with no relationships are grouped by
type. **Adjust grouping…** changes view state, not source files.
Grouping corrections are personal in server mode.

## Data contracts and column-level lineage

The **Contract** tab shows the ODCS identity, status, team and roles, further declared sections
as count buttons that open a dialog, and searchable tables.
Open a table for Properties, Lineage, Relationships, History and Data Quality. Sections that the
contract does not declare are omitted rather than presented as empty required inputs.

Properties include logical/physical types, keys, classification, descriptions and tags. Nested
names use `parent.child`. The logical type and the Required, Unique and Primary key flags change in
the table row and save at once; **Edit** opens a dialog for the rest. Filtering, sorting and
property editing preserve the original YAML or
JSON. Server-mode classification restrictions remain enforced by the API. History compares
committed property changes. Data Quality displays declared rules and thresholds; none is run.

The lineage canvas connects tables, semantic datasets, metrics and external references by their
columns. It reads declared foreign keys, transforms and expression references. Exact physical
names connect semantic sources with ODCS tables; this interpretation is workbench behavior rather
than an additional claim made by either standard. A semantic dataset with its table's name whose
fields are that table's columns, unchanged, is a copy: the table card stands for both and carries
a **Semantic dataset** badge beside its type, and metrics connect to the table's columns. A dataset that renames,
computes or adds a field keeps its own card.

The Lineage tab fits the complete reach when its card names stay readable. Larger reaches use
compact name-only cards with compensated names; otherwise the table and its nearest chosen cards
open whole. Pan or zoom to reveal the remaining cards. Zoom in to restore columns and card actions.
At far zoom, select a card and choose **Walk here** in Selected path.

Click a line to see what it stands for. A single line selects its relationship, highlighting
both columns and listing them under **Selected path**. A bundled line, labelled with the number
of lines it stands for, reveals the individual lines and their column rows. A line to a counted card, such as **17 more
tables**, opens that card; the view keeps the table at the other end of the line in place, so the
opened cards stay on screen.

Select a column to highlight its upstream/downstream path. **Selected path** appears beside the
canvas or in a phone dialog. **Find assets**, Walk here, Back/Forward and expansion retain context.
The Lineage caption names the current and original table, wrapping when space is limited.
The first view fits the complete reach when the wrapped names fit inside their cards. A denser
reach opens around a smaller set of whole cards. **Fit** uses the name-only representation in
lineage and mappings. If the reach is too dense to fit without overlapping names, Fit centers on
the current card and leaves the other cards available by panning.

A wide table shows relevant columns and **+ N more columns**, which opens one scrolling list,
not pagination. Lists above thirty columns offer filtering. Edges for offscreen connected rows
remain anchored at the list edge with a marker. When the list opens, the view pans so the whole
card shows, or its top when the card is taller than the canvas. **Show fewer** closes the list. A foreign-key
sentence reads child to parent, such as `orders.customer_id → customers.id`, even though dependency
lines run from referenced columns toward their consumers.

The **Hops** control follows one to three foreign keys in either direction and lists the reached
tables and keys by hop. Mapping graphs instead use **Steps** (1–5) in **View options**,
counting mapping lines. Toolbar switches show or hide **Metrics** and **Other contracts**
(references to tables in other contracts). Badges and the legend distinguish PK, FK, Required, Unique and line kinds.
When the canvas has no linked assets to draw, it explains why and disables unavailable steps. In a populated mapping,
select an unmapped concept to inspect its card and badge.
On a phone, open **Legend** to see keys and line kinds. Labels without room remain available on hover, including relationship names on compact mapping cards.
**Open in lineage** centers on the selected table.

## Editing and validation

Select an entity, relationship or metric and choose **Edit**, or press **E**. Catalog cards show
**Edit** on hover or keyboard focus on a mouse-driven desktop, and keep it visible on touch layouts.
Catalog and metric details also expose editing. Existing items open in a right-hand drawer; new items use a
centered dialog. Fields and Source edit the selected definition, with pinned Save/Cancel actions.
The whole draft is validated before saving.

**New**, **Add relationship** and **Add property** preview inserted text in the file's style.
Renames list references and rewrite only the selected ones. Relationship renames include mapping
referents and link-child targets, resolved through the owning concept and its inheritance. Deletion lists dependent definitions
and mappings; references that cannot be safely rewritten are left for Source repair. Multi-file
changes are journaled, not silently applied in separate partial operations. Stable item renames and
named document-scope changes record address history with those writes; unnamed scopes remain
volatile. Explicit item and file deletion retain a tombstone, so recreating the same
name does not attach the deleted item's history. File moves record a document-prefix change; a move between projects records it in both histories.
Project trash and restore carry the history with the definitions. Editing files outside the
workbench, pulling Git changes or switching branches does not infer renames. Such changes appear as removal and addition
until explicitly reconciled; reconciliation is reserved for the future item-diff interface. A still-resolving address is
left unchanged. History is bounded rather than silently compacted or expired.

RDF item editing uses predicate/object rows or a resource-local Source fragment. Every proposed
edit must produce exactly the original graph minus intended removals plus intended additions.
Changing unrelated resources is refused. Statements with adjacent comments require confirmation
before removal. A refusal is shown once and retains its jump to Source.

| Serialization | Preserved-edit scope           | Source-only cases                                       |
| ------------- | ------------------------------ | ------------------------------------------------------- |
| N-Triples     | Changed whole lines            | Unsupported document syntax                             |
| Turtle        | Changed predicate/object pairs | Statements the editor cannot split safely               |
| N3            | Turtle-style statement edits   | Resources involved in formulae or rules                 |
| RDF/XML       | Changed property elements      | Collections, reification, `rdf:li`, nested descriptions |

The source editor supports YAML, JSON, Turtle, N3, N-Triples and RDF/XML highlighting, folding,
search/replace, Go to line, undo/redo and inline findings. Extension JSON inside YAML is colored as
JSON; supported embedded expressions are colored as SQL. Plain text and `.gitignore` stay plain.
Validation runs in a worker after a 300 ms pause and reports exact lines where available.
Document-level findings remain listed when a reliable location cannot be produced.

YAML documents above 500,000 characters open in large-file mode with viewport-based embedded
language coloring and indentation folding. **Full parsing** overrides that budget until another
document opens. Editing or an external replacement of the same document retains the chosen mode.

### Validation coverage and limits

Each definition is limited to 2,000,000 UTF-8 bytes. Validation includes syntax, duplicate keys,
unsupported YAML tags and unsafe alias expansion, duplicate identifiers, dangling references,
inheritance cycles, declared keys/joins and supported schema checks. Ordinary relationship cycles,
self-links and disconnected components remain legal.

ODCS 3.1.0 and Ossie 0.2.0.dev0 definitions use pinned companion schemas, and so do files that
declare the [Ossie 0.3.0 draft](compile.md#ossie-030-draft) (`version: 0.3.0.dev0`), which also get
its rules for dataset metrics, `AGG` and the reserved `METRIC`. An Ossie file that names another
version, or none, still gets its syntax, structure, reference and cycle checks, but its schema is not
applied: Validation details and the editor say "Not validated" once, and **Validate as Ossie
0.2.0.dev0** checks it against the shipped schema for that file. Mapping files are the exception:
they must declare 0.2.0.dev0 or 0.3.0.dev0, because the agent runtime reads only those versions.
What the 0.3 draft does not cover yet is listed under
[Ossie 0.3.0 draft: limits](compile.md#ossie-030-draft-limits). RDF/XML is checked
for XML errors and rejects DTD/entity declarations. RDF imports never fetch remote ontologies or
`owl:imports`.

OWL restriction and SHACL definition checks are selected structural checks, not full logical or
standards conformance.

To run SHACL shapes against data, open a shapes file, choose **Validation details**, pick a data
file from the project under **Check these shapes against data** and select **Run shapes**.
SPARQL-based constraints run too. Each finding shows the focus node, the shape and the rule.
Results describe the text as it is now and clear when either file changes. Data and shapes must be
Turtle, N-Triples or N3; convert RDF/XML first. JSON-LD, TriG, N-Quads, OWL/XML, Functional Syntax and Manchester syntax are
not supported inputs. See [schema provenance](../schemas/README.md).

### Tessera documents

A Tessera document is an Ossie ontology that carries a `tessera` revision marker and, if you want, the
property `tessera_notes`. It is an authoring format that compiles to standard Ossie: you edit it in the
workbench like any ontology, and a release job compiles it into plain Ossie files.

- **The marker.** Put `tessera: 1` at the top level of an ontology file (YAML or JSON). The number is
  the revision of the Tessera rules. The workbench supports revisions 1 and 2. The file must also name its Ossie
  base in `version`, which today is `0.2.0.dev0`. The marker is allowed on ontologies only, not on
  semantic models, mappings, data contracts or RDF files.
- **Notes.** `tessera_notes` is free text for the people who edit the ontology: a non-empty string of
  at most 10,000 characters, allowed on the ontology root, on a concept and on a relationship of a
  concept. Notes appear nowhere else: not in the graph, the inspector, agent context or the compiled
  output.
- **The format label.** **Validation details** names the format, for example "Tessera 1 on Ossie
  0.2.0.dev0 · 0 errors · 0 warnings". A Tessera document is never shown as "Not validated".
- **Removing the last note** keeps the marker. Only compiling, or you, removes it.

Revision 2 adds three sections to the item details:

- **Attributes** lets you add, edit, reorder and remove single-role relationships to a value type
  or a built-in. `tessera_attributes` stores display order on the concept. Unlisted rows follow
  in file order. Inherited rows link to their declaring concept, and a value type lists its uses.
- **Agent context** uses `tessera_ai_context` for a concept or relationship. Enter instructions,
  synonyms and examples and preview the working copy. Agents see the published context only.
- **Governance** uses `tessera_governance` for a concept or relationship. Choose proposed, approved
  or deprecated, or leave status unset. Replacement and reason belong to deprecated items. A
  replacement must name an existing item of the same kind. Classification records a declaration.
  In server mode approval requires permission and a different person from the owner. See
  [governed content](server-mode.md#governed-content).

When a change needs revision 2, the editor asks you to confirm the upgrade before saving.

The Source view lists the visible files of a split ontology. Use the unit file buttons to open
another part. Definition details show the current file’s role in the unit.

For a revision 3 root, open **Imports** in Definition details. Choose a published provider,
enter a local alias, and select the concepts the ontology can use. The version choice follows
the latest publication or names a published commit or release tag.
nImported concepts show the provider and version on graph cards. Definition details show the
full commit and link the concept’s identity to the provider ontology.
If a provider moves its exporting file, edit the import and choose the newly published file.
Renaming the provider project keeps its stable identity.

Each mistake gives one finding with a code and a place. `tessera-marker`: the marker is not a whole
number of at least 1; write `tessera: 1`. `tessera-revision`: the document is newer than this
workbench, or uses a property that needs a higher revision; use a supported revision. `tessera-base`:
`version` is missing or not a supported Ossie base; set it to `0.2.0.dev0`. `tessera-kind`: the marker
is on a file that is not an ontology; remove it. `tessera-property`: a `tessera_` property that does
not exist, often a misspelling such as `tessera_note`; fix the spelling or remove it.
`tessera-location`: a known
property in a place that does not take it, such as a dataset; move it to the ontology root, a concept
or a relationship. An empty or too long note is a `schema` finding on the note.

An invalid order entry gives `tessera-attribute-order`. Invalid governance fields give
`tessera-governance-value` and invalid deprecation details give `tessera-governance-deprecation`.

Compiling drops the marker and the Tessera additions and preserves the attribute relationships.
The standard ontology carries no governance status. Loss report version 2 includes status counts
when governance was dropped. Accepting loss has no effect on content approval. The compile lists each dropped value in a loss
report (by item and size, never the text) and writes a bundle only when you accept that report by its
digest or by a loss policy. Comments and layout in a compiled file may not survive; values and key
order do. The command line is described in the [README](../README.md#tessera-an-authoring-format-that-compiles-to-standard-ossie)
and in [development](development.md#the-tessera-command).

### SQL expressions

Ossie semantic fields, metrics and mapping expressions, ODCS SQL quality rules and transform logic
share SQL highlighting and syntax warnings in the editor and API. ANSI and `OSSIE_SQL_2026` use the
PostgreSQL grammar; Snowflake and BigQuery have their grammars, and Databricks uses Hive coverage.
`${name}` placeholders are allowed. DAX, MDX, MAQL and other non-SQL dialects remain plain with a
not-checked note. Warnings retain their original locations through YAML scalar styles and JSON
escapes, never modify bytes, and never block saving. Nothing is executed.

## Metrics and governed definitions

The **Metrics** tab lists every model metric in the open file's project. A dataset-scoped metric
of an Ossie 0.3.0 draft model is opened from the graph, the catalog or the item editor instead; see
[Ossie 0.3.0 draft: limits](compile.md#ossie-030-draft-limits). Search and the Group by, Type, Status
and Owner selects beside it support owner, type, status, concept and file views; **Governed only** keeps metrics with workbench
attributes. A metric without attributes can use **Add attributes** without changing its name or
formula. Metric badges connect concepts and graph nodes to the relevant definitions.

Each detail explains:

- **What it is:** description, type, additivity, unit, status, ownership and measured concept.
- **How it is calculated:** formula in words, dependent metrics and fields, time/grain/breakdown
  rules, additivity, missing values, division-by-zero behavior and a SQL preview, all shown
  without opening anything.
- **Where inputs come from:** semantic fields and sources, ODCS tables/properties and declared
  quality/service-level information.

Changing grains, breakdowns or rollup choices updates the preview, or refuses an invalid
combination such as summing ratios or rolling up incompatible stock grains. These are definition
checks, not measured results.

**New metric** is an eight-step wizard: concept, model, type and inputs, time/breakdowns, targets,
ownership/status, explanation/preview and exact file changes. The Data step shows dataset and metric counts with a searchable list. The title and footer stay in place while the body scrolls. It stores one governed expression,
not a second copy of a formula. Save writes the semantic definition and its concept binding as one
journaled operation. Projects without a mapping document receive a minimal standalone mapping.

Attributes use `custom_extensions` with `vendor_name: SEMANTIC_WORKBENCH` in the Ossie model.
Bindings live in the mapping root, or the embedded model of a consolidated Ossie file, under the
preserved storage key `kpi_bindings`. These are application extensions, not standard Ossie
semantics. Their schemas are versioned under `schemas/`.

At window widths of 1920 px and above, an open metric shares the common content width with its list.
All six list columns remain visible beside the detail.

Metric statuses are draft, proposed, approved and deprecated. The metric field editor reopens an
approved metric as proposed when its definition changes beyond governance fields. That is not a
universal rule for raw Source saves: server guards apply according to the caller's permission and
the write path. Authorized approvers can retain approval where the guard permits the change;
incoming-content operations can refuse rather than demote it. Deprecation needs a replacement or
reason. See [the server governance rules](server-mode.md#governed-content).

## Connecting an agent in local mode

An agent client that speaks the Model Context Protocol can read, check, change and commit definitions in a local workbench. Semantic Workbench does not call a language model. When you connect an external agent, that agent can receive definitions you authorize and may send them to its model provider; its configuration and policies govern that onward use. Its saves appear in the open editor like any outside edit and never discard what you typed but have not saved, and its changes are only committed and never published: publish from the browser. [The agent endpoint guide](mcp.md) explains how to connect a client and what each tool does.

## Ontology mappings and agent context

The **Mappings** view resolves ontology → mapping → semantic model → physical source. Object,
referent and link mappings retain source evidence and report missing or ambiguous references.
Bindings are grouped by dataset and resolved bindings open by default. On phones, selecting a concept replaces the list with its detail; **Back to concepts** returns to the list. The tab scrolls as one page. The concept list starts with 12
concepts and the binding list with 3 dataset groups, then **Show N more datasets** reveals the
rest; each group shows its first five bindings and **Show N more** reveals ten at a time, **Show
fewer** folds them again, and **Show N more concepts** works the same way. The tab lists only the
mappings of the open file's project, offers **Import** and **Load example** when that project has none, and asks you to open a
project when no file is open. Search includes unbound concepts; empty views offer Source navigation
for the selected mapping document. **Show query** selects mapped fields/metrics and previews a
newly composed governed query without running it. Metrics with a status other than approved show
**Not approved** and their status; metrics without one show **Status not set**. These labels do not
prevent selection or change the stored formula. **AI context** shows the same context
`/api/agent/context?concept=` returns for the selected concept (or the whole mapping when none is
selected), including any `ai_context` the documents declare. **Export agent context** downloads metadata.

For mapping files, **Graph** shows concepts and relationship rows, datasets/fields, metrics and
resolved mapping lines. Select a row to highlight its bindings and relevant joins. **Unmapped
only** exposes unbound concepts and fields. Findings retain their own message and **Edit item**
action. Consolidated files can switch between mapping and ontology graphs.

Both split Ossie files and deprecated consolidated `ontology_mappings` layouts are supported.
Other mixed single-file layouts are rejected with a description of the supported alternatives.
Agent endpoints expose catalog, context and plans; the workbench does not call a hosted language
model. See [agent runtime and protocol](agent-runtime.md).

## Agent connections on a shared server

The person menu's **Agent connections** lists connections acting as you, their origin, scopes and
current status. **Revoke** asks for confirmation and ends that connection's current work.
**Create a setup credential** opens the script-free setup page for registered programs.
See [agent connections](agent-connections.md) for the consent flow and client status.

Admins register programs through **Admin → Agent programs**, review the dry run and confirm the
change. Removing a program, redirect or scope ends affected connections; the review shows the
count. **Admin → Agent connections** lists owners and allows revocation without showing tokens.

## Talk to your own agent

Choose **Agent panel** in the person menu, read the content statement and select **Start session**.
Run the shown relay command on your own machine with the ACP agent you choose. The workbench
never starts the agent or calls its model. Definitions the agent reads, including draft text it
opens, may reach its model provider under that agent's configuration.

Messages and file-path links go from the prompt box to your agent. The panel shows its replies,
tool activity and task list, permission questions and diffs of saved changes. **Undo** uses an
ordinary version-checked save; it reports a conflict if another edit intervened. **Cancel turn**
cancels pending questions too. **End session** or closing the panel ends the conversation. A new
session starts a new conversation. See [the panel guide](agent-panel.md) for scopes and limits.

## Glossary

- **Tessera**: an authoring format that compiles to standard Ossie. A Tessera document is an Ossie
  ontology with the marker `tessera: 1` and, optionally, `tessera_notes`.

## Review unpublished work

Switch on **Unpublished work** in the **Show** menu of the full graph or Neighborhood, and open
**Comparison** next to it for the list of changes. On a phone, use **Controls**.
The comparison follows your branch against the published snapshot. It starts on when Source
Control reports unpublished work. A project with no published commit shows its saved items as
added when you turn the overlay on.

Grey surfaces, dashed outlines and text identify added, changed and removed items. Open
**Comparison** for the branch, published commit, a grouped list of changed fields and any files
the workbench could not compare. Turning the overlay off restores the ordinary graph display.
The overlay is a display aid. Workbench access rules apply in either setting.

In the details for a concept, relationship or attribute, choose **Start a branch for this item**
to open the branch picker with a suggested name. The picker switches your saved working copy
without pushing. In server mode, the publication confirmation shows what the branch's committed
tip would change. You can continue publishing if the comparison fails.

### Ontology units and imports

Open a revision 3 ontology's root to see its concepts together. The root lists every part
under `tessera_includes`. Each part has `tessera: 3`, `tessera_part: true` and an ontology list.
When adding a concept, choose the root or a declared part.

**Imports** lets you select a provider project in the workbench, give it an alias and choose
the exported concepts you need. Refer to a chosen concept as `alias.Concept`. Use **Update
dependencies** to review changes and explicitly write the dependency manifest before
committing and publishing. A reported interface change leaves compatibility for the author
to evaluate. **Mesh**, in the sidebar under Source control, shows the published connections. People with permission to publish a
provider can select it and open **Used by**.

A provider can re-export an imported concept by listing its alias-qualified name in
`tessera_exports`, provided the original concept is public and on the provider's allow-list.
Mesh and **Used by** show the original owner and version. Compile writes that owner's
qualified concept once, even if several import paths reach it. Publication refuses a
re-export cycle.

See [Ontology unit validation](ontology-units.md) for the checks applied to a file, its
complete unit and the committed dependency lock.
