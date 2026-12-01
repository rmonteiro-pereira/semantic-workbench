# Shared-server operation

Server mode serves one team's definitions behind OpenID Connect sign-in. The server enforces
permissions for every request. Browser capabilities explain available actions; they are not an
authorization boundary. Local mode remains a loopback-only, single-person workspace with an
implicit Admin.

![Identities and access: people and agent clients are recognised through sign-in or a bearer token, receive roles from grants at a scope, and every request is decided by Cedar policies, content guards and an audit record; access changes pass a dry run and a last-Admin guard.](../docs/diagrams/identities.svg)

Use [the configuration reference](configuration.md) for environment variables and defaults,
[the Azure setup guide](../deploy/README.md) for infrastructure and pipeline configuration, and
[the acceptance runbook](../deploy/trial-runbook.md) for checks against a real deployment.

## Start a server

Install with `bun install --frozen-lockfile`, then build with `bun run build`. Register the Web
redirect URI `<SW_PUBLIC_URL>/auth/callback`, post-logout URI `<SW_PUBLIC_URL>/auth/signed-out` and
front-channel logout URI `<SW_PUBLIC_URL>/auth/front-channel-logout` with the identity provider.

Supply secrets through the environment or a secret store. This shell example shows the required
shape, not production credentials:

```sh
export SW_MODE=server
export SW_HOST=0.0.0.0
export SW_PUBLIC_URL=https://workbench.example.org
export SW_OIDC_PROVIDER=entra
export SW_OIDC_ISSUER=https://login.microsoftonline.com/YOUR-TENANT-ID/v2.0
export SW_ENTRA_TENANT_ID=YOUR-TENANT-ID
export SW_OIDC_CLIENT_ID=YOUR-CLIENT-ID
export SW_OIDC_CLIENT_SECRET=YOUR-SECRET
export SW_SESSION_KEY="$(openssl rand -base64 32)"
export SW_BOOTSTRAP_ADMINS=admin@example.org
export DATA_DIR=/path/to/workbench
bun src/server/index.ts
```

Keep the same session key across restarts. Certificate credentials or managed-identity assertions
can replace the client secret; configure exactly one supported credential mechanism. Never commit
secrets or generate a fresh session key on every production startup.

Startup checks configuration, writable storage, the instance lease, provider discovery and policy
validity before workspace traffic is served. Server mode serves the built `dist/` frontend with
CSP and security headers. A non-loopback HTTP public URL is refused. Loopback HTTP is a development
exception, not a production transport.

## Sign-in admission and trusted edge

Restrict sign-ins at the provider when possible. If the provider cannot limit who signs in,
`SW_ALLOWED_PRINCIPALS` supplies a second lock before the Workbench creates a session:

```sh
export SW_ALLOWED_PRINCIPALS='alice@example.org,carol@example.org'
```

Use verified e-mail addresses (case-insensitive) or exact stable IDs: `<tenant>:<object-id>` for
Entra, `<issuer>|<subject>` for Keycloak/generic OIDC. Unverified e-mail claims do not match
address entries. An unlisted account receives a styled refusal page, no session and one sign-in
audit refusal. Unset keeps the existing sign-in behavior; empty or malformed lists stop startup.
Admission does not grant a role: configure Workbench grants separately.

To prevent direct access around the reverse proxy, set `SW_EDGE_HEADER` to a private header name
and `SW_EDGE_SECRET_FILE` to a file containing its exact value. Configure the proxy to overwrite
that header on every upstream request, stripping any client-supplied value. The file must be owned
by the server user, readable only by its owner, and contain one printable value without whitespace
or a trailing newline. Both variables are required together. Restart after rotating the file.

Missing or incorrect values receive an empty `403` before routing. Only `/healthz` is exempt;
readiness probes must send the header. Keep the app port private as well. Every server-mode
response carries `Strict-Transport-Security: max-age=31536000`, including errors, probes,
`/api/*`, `/oauth/*` and `/.well-known/*`. Local mode does not add HSTS.

## Agent endpoint

Server mode mounts `POST /api/mcp` for [person connections](agent-connections.md). It requires a workbench-issued connection token on every request and ignores cookies. Identity-provider tokens remain limited to `/api/agent/*`. Any Origin header is refused; invalid credentials receive an empty 401 with protected-resource discovery in `WWW-Authenticate`.

Connection records survive restarts while the browser session remains valid. An Admin manages
registered programs and revocation; people can revoke only their own connections. The browser
consent and setup forms require the exact public origin and the session’s CSRF token.
See [connection limits and client status](agent-connections.md).

## Identity providers

### Microsoft Entra ID

Entra sign-in uses MSAL Node on the server. Configure a single-tenant App Registration and the
supported identity claims. Group claims are optional with the default delegated directory
checks. The token cache is per session and remains inside its
encrypted server record. Tenant and issuer restrictions are enforced independently of the UI.

For group-controlled entry, require assignment on the Enterprise Application and assign the
entry group in Entra. This is separate from authentication and internal role grants; the
workbench does not enable that tenant setting. See the
[OpenWiki identity model](openwiki/identity-and-access.md) for assignment caveats and trust boundaries.

People's roles come from workbench grants, not provider app-role claims. Group grants use Entra
object IDs. Verified-address grants accept a domain-verified e-mail claim or an eligible home-tenant
member identity; guest `#EXT#` identifiers and unverified addresses do not count.

With `SW_GROUP_OVERAGE=directory`, Microsoft Graph checks the signed-in person's membership in
group IDs named in grants or restricted paths at sign-in and token refresh, even without token
group claims or overage. OBO requests delegated `User.Read` and calls `/me/checkMemberGroups`
in batches of up to twenty, under one five-second resolution deadline. No configured candidates
means no membership request. Lookup failure supplies no group membership and is audited;
independent e-mail/bootstrap grants remain. Entra group display names are optional local labels,
not directory-verified names, and require no Graph application permissions.

Agent clients and Azure DevOps remote access need additional App Registration settings. Follow
[the complete Entra setup](../deploy/README.md#entra-app-registration) rather than treating a basic
browser sign-in as proof of those integrations.

### Keycloak and generic OIDC

Keycloak and generic OIDC use `openid-client`, not MSAL. Keycloak grants match group names or
paths, and e-mail grants require `email_verified=true`. The supplied Keycloak realm and Compose
profile are compatibility/development fixtures. Their passwords and loopback cookie exception
must not be reused for production.

Entra application tokens are the supported server-mode agent credential. Keycloak/generic client
tokens are not accepted as workbench agent clients. See [the agent guide](agent-runtime.md).

## Loopback Keycloak profile

This profile is for development compatibility, not a production identity setup. It needs a
container engine with host networking, free ports 4310/8080 and a data folder writable by UID 1000.
Do not run another local API on 4310 at the same time.

In a POSIX shell, prepare the sample profile and fixture access configuration:

```sh
cp .env.server.example .env.server
mkdir -p .server-workspace/admin
cp tests/fixtures/auth-workspace/admin/*.json .server-workspace/admin/
cp tests/fixtures/auth-workspace/admin-keycloak/grants.json .server-workspace/admin/grants.json
```

Generate a session key using
[the configuration instructions](configuration.md#required-server-identity-settings),
and put that value in `.env.server` before starting. The shell environment alone does not replace
an explicitly blank value in this service's environment file. Prepare `.server-workspace` ownership
for UID 1000, then start the profile:

```sh
docker compose --profile keycloak up --build -d
```

`podman compose` can be used with the corresponding rootless ownership preparation. Keycloak
listens on `http://127.0.0.1:8080`; the workbench is on `http://127.0.0.1:4310`. Startup retries
while realm import finishes. Fixture passwords are `test-<username>`, for example `test-alice`;
use the fixture identities rather than inventing provider roles. See
`tests/fixtures/auth-workspace/README.md` for the identities/grants.

```sh
docker compose --profile keycloak down
```

The profile uses `.server-workspace`, not the automated checks' disposable roots. Keep it separate
from real definitions and never reuse its credentials outside loopback.

## Sign-in, sessions and sign-out

An unauthenticated page request redirects directly to the provider and returns to the requested
path. There is no application-owned login form. An anonymous API request receives 401.
A signed-in person with no grant, or a deactivated identity, receives the identity-only
**No access** page; workspace API requests receive 403, including `/api/me`.
The script-free page offers **Sign out** and “Ask an administrator for access”. The latter links
to the brand's `supportUrl` when configured; otherwise it is plain text. Sign-in failures use
plain explanations and a primary **Try again** action, with the same support line.

**Signed out** stays signed out until **Sign in again** is selected. Sign-in failures display a
safe reason with a retry action. Invalid attempts/tokens or tenant mismatches receive 400;
provider unavailability receives 503. Health probes, minimal authentication pages and the
sanitized known brand files are public. Workspace pages, assets and API data remain gated.

Sessions use opaque 256-bit identifiers in an HttpOnly, SameSite=Lax cookie. HTTPS uses
`__Host-sw-session` with Secure and Path=/. Tokens remain encrypted with AES-256-GCM in
`state/sessions/`; separate keys are derived for encryption, sign-in attempts and provider indexes.
A loopback HTTP development session drops Secure and the `__Host-` prefix.

Default lifetimes are eight hours idle and twenty-four hours absolute. Admin settings can change
them. Last-seen persistence is limited to once per minute, so a restart can shorten the idle
window by up to sixty seconds. Refresh rechecks identity, groups and grants. A refused refresh
ends the session; a provider outage returns 503 without destroying an otherwise valid session.
This includes temporary OAuth server errors, throttling and HTTP 5xx. Refreshed credentials and
the safe principal are persisted before degradation auditing. If that audit fails, session-backed
requests fail closed; the pending audit survives restart and is retried without another token
exchange while those credentials remain valid. See
[OpenWiki operations](openwiki/identity-operations.md) for recovery and acceptance checks.

Changing `SW_SESSION_KEY` ends old sessions and in-flight attempts. Unreadable session records
are discarded with a `session-unreadable` log entry instead of preventing startup.

Sign-in attempts have ten-minute signed cookies and a persistent replay ledger. Sign-out, expiry,
Admin session termination and provider-initiated logout close affected live-update streams.
Front-channel logout uses the provider session ID and rejects a mismatching issuer. It is not a
password or browser-token collection endpoint.

Cookie-authenticated writes require `X-SW-Request: 1` and an Origin matching `SW_PUBLIC_URL`.
Script-free sign-out forms use a per-session CSRF token instead.

## Roles, grants and readable views

A grant assigns a built-in or custom role to a group or verified e-mail address at workspace,
domain or project scope. E-mail matching is case-insensitive. `SW_BOOTSTRAP_ADMINS` supplies the
first Admin and break-glass identities; keep it configured using verified addresses or stable
identity IDs. Provider app roles do not bypass grant matching.

A normal workspace-scoped grant covers projects assigned to domains, not unassigned projects.
An unassigned project needs an explicit project grant; built-in Admin access is the exception.
Domain grants cover only their named domains. This keeps an unassigned project from silently
becoming readable through a broad workspace grant.

| Role | Actions within its permitted scope |
| --- | --- |
| Viewer | Read definitions/history, own view settings and project export |
| Editor | Viewer actions plus file edits, imports, drafts and project Git |
| Approver | Viewer plus proposal verdicts; cannot edit, commit or publish |
| Steward | Editor plus proposal and metric approvals, protected edits, publishing and project creation/rename |
| Admin | Administration, all projects, purge/clear, remotes, clone and registration |

Custom roles select actions and conditions; they cannot contain the `admin` action. Scope and
attribute policies can further restrict the role. The server checks crafted API requests even
when a control is disabled in the browser.

Hidden targets receive the same 404 shape as missing resources. A readable target without write
permission receives 403. Moves require access at both ends. Project listings, search, metrics,
lineage, exports, agent context and events are filtered before exposing hidden content. A
restricted-path count can say how many files cannot be opened without naming them. References
into hidden files remain unresolved.

Git history filters unreadable paths, but a visible commit message can still mention sensitive
information; keep secrets out of commit messages. Case variants of paths are refused so a
case-insensitive storage volume cannot bypass path rules.

Drafts, grouping state and suggestion dismissals are personal. Drafts have size/count limits;
trash listings and restores check original paths and matching restore permissions. Administration
changes reload affected browser sessions through access events. Non-Admins receive only limited
mode/readiness/Git information from `/api/status`.


Proposal threads use the detail view’s visibility decision, including hiding damaged proposals from readers without promotion authority. They return immutable entries containing their author, timestamp, reviewed head, comment text,
optional canonical item anchor and optional verdict. Comments accept `{expectedTip, body, anchor?}`;
verdicts accept `{expectedTip, body, verdict}` with `approve` or `request-changes`. The current head is
required, and stale writes return `stale-tip` without changing the thread. Any reader of a declared
project may comment; verdicts need `approveProposal` on all declared projects. Anchored entries are
filtered by file visibility. These routes exist only in server mode and have in-process twins.

A successful review write emits one `proposal` event with kind `reviewed`, the repository and proposal
identifiers, and a `review` object naming the entry, author and optional verdict. Events contain no
comment text or item addresses and reach only readers of a declared project. Open proposal views
refetch the thread after an event. The audit record carries the entry identifier, verdict and the previous verdict when replaced. Each review write stores its audit intent atomically with the entry. A failed audit append leaves that intent pending; the next admitted proposal operation replays it, including after restart, and recognizes an already durable record before clearing the intent. Comment text is excluded from the intent. Promotion refusals return `approval-required` with `reasons`, `required` and `approvals`, using the same response for HTTP and internal operations. Approval requirement changes use the existing reviewed Admin save flow; each `adminChange` audit record includes the project and effective previous and new count in `approvalSettings`, including changes made through rollback.

## Glossary API

| Request | Result |
| --- | --- |
| `GET /api/glossary/search?q=receita+liquida&project=sales&kind=metric&status=approved&limit=50` | `{ terms }` with case- and accent-insensitive matches, exact names first. |
| `GET /api/glossary/terms?project=sales&kind=metric&status=approved&from=r&cursor=…` | `{ terms, cursor, total, letters, kinds, statuses }` in alphabetical order, up to 50 terms per page. |

Each term has `name`, `kind`, `definition`, `status` (null when the item has none), `labels`,
`synonyms`, `project`, `file` and `address`. `kind` and `status` narrow both requests to one stored
value. On the alphabetical list, `from` (one character) starts the page at that letter and
cannot be combined with `cursor`; `total` counts the terms under the filter and `letters` lists their
first characters, lower case and without accents; `kinds` and `statuses` list every value the
caller's glossary holds in the chosen project (or in all projects), whatever `kind` and `status`
are, so a filter menu keeps its choices while a filter is on.

Omit `project` to read across all projects visible to the caller. Search requires 1–256
characters after trimming whitespace. Its `limit` defaults to 50 and accepts integers from 1 to
100. Search folds case and diacritics before matching whole words in a name, label, synonym or
definition. For alphabetical lists,
pass the returned cursor to continue with the same project filter. A null cursor ends the list.
A malformed cursor or a cursor whose source version is no longer readable returns 400.

Each result includes `name`, `kind`, `definition`, `project`, `file`, `status` and `address`.
A missing definition is an empty string. A missing declared status is null. Structured items
use `sw1` locators, relative to the returned file if the absolute locator exceeds the grammar
limit. Named RDF resources use IRIs.

Both routes use the saved file view, including the caller’s personal copy where applicable.
A term belongs to its source file and provider project. Imported aliases do not create new
terms in consumers. An absent or unreadable project returns an empty result.

## Personal working copies and publishing

The authoritative published state is the commit recorded in `state/published.json`, read from Git
objects independently of checkouts. `DATA_DIR/projects/<repo>/` is the detached editing base kept
at that settled commit. Viewers and editors without a copy use this base in editing views;
agent reads always use the immutable snapshot. The first permitted write creates a personal Git worktree under `worktrees/<userKey>/<repo>/` on `work/<handle>`.
Read-only requests never create a copy. An unborn repository needs Git 2.42 or newer for orphan
worktrees.

Branches, staging, uncommitted changes, drafts and view state are isolated per person. Another
person's personal branch cannot be selected even when not currently held by a worktree. Other
branches show their holder and cannot be checked out by two copies. Repository Git operations
are serialized across its worktrees.

| Action | Effect |
| --- | --- |
| Commit | Commits in your copy with your identity as author |
| Pull from default | Locally merges published changes into your branch |
| Publish to default | Steward/Admin fast-forward of the shared default branch |
| Fetch/Pull/Sync/Push | Explicit remote action from your copy with your credential |
| Push default | Sends already published state to the remote; does not publish first |

The push turn verifies the configured remote still has the addresses used for credential selection
and exactly one push destination. Sync verifies the addresses before pulling.

Publishing checks the exact proposed commits, requires a fast-forward and uses compare-and-swap.
An outside default-branch move remains pending until someone with the same publication right
uses **Adopt** (`POST /api/projects/:slug/git/adopt`). Adoption validates the entire candidate
and records both commits before announcing the new snapshot. A diverged move must be repaired
in Git to contain the previous published commit; an unchanged ref has nothing to adopt.
Local adoption keeps working files and the index untouched.

The candidate tree is read completely within the snapshot limits before content guards run.
A durable intent surrounds the ref move; startup completes or drops an interrupted intent before
refreshing the published checkout.
If another publish won the race, pull from the default branch first. A fetch can follow a remote
default branch only when the caller may publish and the content guards accept it. Otherwise the
fetch succeeds without moving the published state. Diverged histories are not silently joined.

Publication audit records include a `publication` object with `previous` (null for the first
publication) and `commit`, in local and server mode. Publication emits the existing `published`
event only after the durable pointer moves. Refused adoptions record a bounded reason such as
`nothing-pending`, `diverged`, `changed` or `unreadable`; content-guard refusals retain their
existing authorization reasons.

Publishing never pushes by itself. Pulling from the local default branch never contacts a remote.
Protected branches require publish permission. An interrupted publication is repaired at startup.
When an outside move arrives during the stop, the old settled pointer remains served and the
move remains pending; the base checkout is restored to the settled commit, leaving the outside
ref intact for review and adoption.
Startup refuses unexplained staged or unstaged changes before repairing the published checkout,
including when a previously local data folder is opened in server mode.
Copies idle for thirty minutes stop being watched but retain their files, index and drafts.

Deleting a project can archive each person's unpublished work and drafts in the trash entry.
Copy-local file deletions restore to the same owner's copy. Admin repository manifests are also
written into the Admin's copy and need publication to reach readers.

## Shared proposals

A proposal lets several people build one change before it is published. Promotion requires one independent approval by default. Ordinary Publish, remote following and adoption use the same gate for every open proposal tip newly included in the published history, including tips contained in a descendant commit. Refusal leaves the published ref unchanged. An approval counts only on the head it reviewed, and the author’s own approval never counts. New proposals retain the author’s verified e-mail address; another reviewer identity with the same verified address, compared without case, is also excluded. Older proposals without that address use the principal id only. Eligible accounts sharing a verified address count as one person, using their latest verdict. Accounts without a verified address count by principal id. Two accounts with different addresses count as two people; Admins decide who holds approval authority. Reviewer authority is recalculated from current grants. When a user record has a membership refresh time, group evidence counts only while that membership is no older than the configured absolute session lifetime. Expiry removes stale group evidence before authority is recalculated; sufficient direct grants still count. Authentication records that time when it obtains provider or directory groups. Registry writes retain newer stored membership and its refresh time together when incoming membership is older or has no refresh time. Older records without a membership refresh time have no freshness guarantee until the next authentication refresh; sign-in activity is not used to invent one. The latest verdict from each eligible reviewer applies; a request-changes persists across heads and blocks publication until that reviewer approves. In Admin → Projects, an Admin may configure **Required independent approvals** (`approvalsRequired` per project in `projects.json`); 0 disables the review gate for that project. A proposal covering several projects uses the highest requirement and reviewers need approval authority over all declared projects. Local mode is exempt. Review comments and verdicts are stored outside Git content, tied to the head the reviewer saw. Comments may carry canonical item addresses. Review writes share the repository queue with contributions and return identifiers for the audit record; comment text is excluded from audit facts. It is an open Git ref at
`refs/workbench/proposals/<id>`; closed ones move to `refs/workbench/closed-proposals/<id>`. The
record at `state/proposals/<repo>.json` stores the name, declared projects and base but never the tip,
so the status (open, closed, promoted, or damaged and unregistered when the ref and record disagree)
is derived from Git. A tip already inside published history counts as promoted.

| Action | Needs | Effect |
| --- | --- | --- |
| Create | `branch` and `edit` on every declared project | Registers the proposal at the published commit |
| Work on it | `branch` and `pull` | Selects your branch `work/<handle>.<id>` |
| Synchronize | `pull` | Merges the proposal tip into your branch |
| Contribute | `commit` on `proposal/<id>` | Moves the tip to your branch if it descends from the tip |
| Comment | `read` on a declared project | Adds a comment to the current proposal head |
| Give verdict | `approveProposal` on every declared project | Records an approve or request-changes verdict on the current head |
| Check | `publish` on every project in the repository | Dry run of publication |
| Promote | `publish` on every project in the repository, with sufficient current independent approvals and no unresolved request-changes | Fast-forwards the default branch through the publication path |
| Close, restore | `publish` on every project in the repository | Moves the ref between the open and closed namespaces |

Contributing is a compare-and-swap: a stale tip or a branch that does not descend from it is refused.
Changed paths must belong to the declared projects, the person needs `edit` on each path, and content
guards run with the operation `contribute`. Contribution branches are shown only to their owner. Limits are
50 open proposals per repository, names of 80 characters and identifiers of 40. Hidden proposals
answer 404 like missing ones. Local mode answers 404 for every proposal route. Audit records carry a
`proposal` object with the identifier, projects and commits, and a `proposal` event refreshes Source
control. The guarantee is the application's: it does not stop someone with shell access to the data
root. Push and Sync refuse `work/` and `proposal/` branches in both modes.

## Governed content

Content guards apply to direct saves, item edits, imports, multi-file operations, pull/revert,
branch changes, moves and trash restore/undo. A write target is authorized before mutation; guards
compare the before/after content under the appropriate repository lock.

- Approval and deprecation require the matching permission. A person cannot approve or deprecate
  their own metric.
- Editing an approved metric beyond its description without approval permission demotes its
  stored status to proposed. The response identifies demoted content.
- Changing ODCS classification, critical-data markers, team/roles or a protected property requires
  `editGuarded` permission. Built-in Steward/Admin roles include it; appropriately scoped custom
  roles can grant it too. The default protected threshold is confidential, ordered as
  public < internal < confidential < restricted; configured aliases apply.
- Pull, revert, restore and similar incoming-content operations are judged as the caller's writes.
  They refuse unauthorized guarded changes instead of silently demoting imported content.
- A refusal rejects the whole operation before workspace bytes change. The response identifies
  guarded pointers only in readable files.

Ontology concepts and relationships, including attributes, use the dedicated
`approveOntologyItem` action for approval, deprecation, changing an approved item's owner or
steward, and changing or removing its approved definition. The same owner check applies. An author
without approval permission can save an eligible definition change as a proposal. Classification is
a declaration and uses `editGuarded` for changes and protected content. If an ontology approval
grant limits classification, the guard uses the higher of the previous and proposed levels.

To grant ontology approval, an Admin opens **Admin → Roles**, creates or edits a custom role, and
selects **Approve ontology item** in the Steward group. Under **Grants**, assign the role to the
appropriate person or group at the project or domain scope, review the dry run and confirm. The
person also needs permission to perform the underlying write. Existing roles, including Steward
and Admin, need an explicit grant for ontology approval. Metric approval continues to use
`approveMetric`.

The metric detail explains disabled Approve/Deprecate actions. Deprecation uses a multiline reason
with actions that remain together on phone screens. An owner who cannot be matched to a known
eligible identity is shown as unverified. Owner choices are filtered to people who may read the
project. Property editors retain read-only classification explanations where needed.

## Remote Git

Server mode uses HTTPS and the configured allowed-host list. Only Admins set or remove remotes (in
Admin → Git remotes), clone or register repository projects; Fetch, Pull and Push keep their own
permissions. A push URL must remain on the same allowed host. Canonical host and
path checks run before commands; helper transports and ambiguous host syntax are refused.

- **Azure DevOps:** Entra on-behalf-of exchange supplies a personal token when the App Registration
  has the delegated permission and both environment/admin policy enable it. A missing exchange
  returns 428 and offers sign-in again.
- **GitHub:** **Connected accounts → Connect GitHub** establishes session-scoped consent. A remote
  command can prompt for that connection and resume afterward. Register the GitHub callback URI.
- **Other allowed hosts:** public remotes are reached without an application-supplied credential.

Tokens stay in the encrypted session. Git receives a credential for one command through askpass
and child-process environment, never a saved password, global helper or `.git/config` entry.
Fetch uses the credential; local merge/filter steps do not receive it. Partial-clone blob fetches
use the same command-scoped credential. Tokens and secret-bearing output are redacted.

This differs from local mode, which uses the machine's own Git helper/SSH configuration.

## Administration and audit

**Settings → Admin**, in the sidebar, opens a full page while retaining the workspace state. Browser Back/reload follows
`#/admin/<section>`. Sections cover projects/access, grants, roles, users/groups, policies, audit,
settings and access checks. Editors replace their list in place; dialogs are used for review and
confirmation rather than nesting whole administration screens.

Access changes require **Review change** followed by **Confirm**. The review is bound to the proposal
and current version. Editing the proposal invalidates it; a stale version must be reopened and
reviewed again. The server replays configured matrix cases, recent audit snapshots and known
identities without changing live policies during preview. Custom policy text takes longer to simulate.

Each accepted change makes one Admin-authored commit in `DATA_DIR/admin/`. History compares
versions. Rollback is a new reviewed commit, not a history rewrite. Any number of people can be
Admin, through several grants, groups or bootstrap identities, and one of them can be removed or
deactivated while another remains. A change that would leave no Admin is refused with
`last-admin`: removing, narrowing or deactivating the last one, or a rule that forbids the Admin
action. Only people who signed in within one session lifetime count, and a configured bootstrap
identity always counts. Bootstrap identities cannot be deactivated. User deactivation/reactivation ends their existing sessions.

Raw Cedar rules must validate, including disabled rules. Forbid rules cannot cover the Admin
action. Time-window policies use UTC; network policies use the direct socket peer, not forwarded
client headers. Behind ingress, that peer is ingress rather than the end user.

Allowed writes and refused requests are recorded in monthly hash-chained audit files under
`state/audit/`, without credentials or document content. Allowed agent reads are audited too.
Publications, including remote advances accepted after fetch, record the previous and new commit.
Refused adoptions record settled and candidate commits with the refusal reason.
Retention comes from `audit.retentionDays` in administration settings and defaults to 400 days.
It is applied at startup; changing it requires a restart. Anonymous denial records are throttled
and carry suppressed counts.
Audit export is filtered to the caller's readable scope.

```sh
bun run audit:verify /path/to/data/state/audit
```

For external anchors, truncation detection, failure behavior and limits, see
[audit tamper evidence](audit-tamper-evidence.md).

## Logging, telemetry and outbound traffic

For the App Service enable/disable procedure, profiling builds, viewing signals and ingestion
costs, see [observability operations](openwiki/observability-operations.md).

Operational logging is separate from the security audit. Server mode writes JSON lines to stdout;
local mode writes readable lines. `SW_LOG_LEVEL` selects the level. Request IDs link API responses,
operational records and audit entries. Successful agent reads add the pinned `snapshotCommit`
to the request log; this field carries only the full Git id. Actors are pseudonyms, not names or
e-mail addresses.
Free-text stdout redaction is best effort; the telemetry export field allow-list is stricter.

Telemetry is off by default and never exports in local mode. In server mode, a valid
`APPLICATIONINSIGHTS_CONNECTION_STRING` enables Azure Monitor exporters through OpenTelemetry.
The SDK/exporter pipeline is loaded only when enabled. Trace sampling defaults to 0.1; metrics and
logs are not sampled. Exporter usage reporting is disabled. Export is asynchronous, and shutdown
allows at most five seconds for a final flush.

Spans cover HTTP, Git subcommands, scans, validation, access reload and authentication. Exported
fields exclude raw paths, document text, credentials, addresses and Git output. Browser errors,
unhandled rejections, page load timing and slow operations go only to the workbench API, never
directly to a third-party browser collector. Reports are bounded, schema-checked and rate-limited;
clicks, keystrokes and document content are not collected. `/healthz` reports whether telemetry is
enabled without disclosing the ingestion destination.

Quoted-text scrubbing cannot reliably recognize unquoted sensitive text inside arbitrary error
messages. The Azure exporter is a beta package; automated checks use in-memory exporters, not a
real Azure service. No alerting, general usage analytics or automatic instrumentation is claimed.

Outbound traffic is limited to configured identity/directory integrations, managed-identity token
assertions, explicit Git/GitHub/Azure DevOps operations, and enabled telemetry export. Identity
refresh and telemetry are background-capable; remote repository synchronization is not automatic.
No database source is contacted and no previewed SQL is executed.

Usage counters are a separate, opt-in store: `SW_USAGE_COUNTERS=on` counts requests through the
workbench per published item and UTC day under `state/usage/`, and `SW_USAGE_RETENTION_DAYS` (default
30) sets how long counts are kept. They hold no identity and are never derived from the audit log or
telemetry. Counts are written every 30 seconds and at a clean stop, so a crash loses at most 30 seconds.
Browser views are not counted, and a small team may infer who asked from a low count, so they are not
anonymous. People read counts only for files they may read; Admin Settings shows whether counters are
on. See [usage counters](usage-counters.md).

## Operating limits and recovery

Run exactly one active application replica per data root. Git ownership, administration locks,
dry-run receipts and policy caches are not a horizontally coordinated service. A same-revision
second instance remains not ready. A different revision can report handover readiness while
workspace traffic receives 503 and Retry-After until the old lease is released or expires.
Recovery and scanning occur only after ownership is acquired. Clocks on shared storage must be
synchronized.

Use `/healthz` for liveness/build identity and `/readyz` for ownership, recovery and scan readiness.
A handover state is not proof that workspace requests are already being served. Follow the target
runbook for readiness, smoke tests and rollback.

Behind a trusted reverse proxy, set `SW_TRUSTED_PROXY_HOPS` to the actual trusted hop count.
This affects rate-limit source identity, not network-policy peer matching. Excess requests receive
429 and Retry-After. Unexpected server errors return a generic 500 with a request ID; redacted
causes remain in server logs. Hidden resources retain 404 rather than leaking their existence.

Back up the complete data root while the app is stopped. Project Git remotes do not include
personal drafts, Admin/session state, grouping state or trash. Stop the application before
removing a disposable SQLite cache, and expect it to rescan on startup. Keep the cache on local
disk when the durable data root is on a share. Scale vertically first; horizontal scale requires
repository partitioning or coordinated leases/storage and shared session handling.


For stdio clients, select a registered agent program on the setup page. Configure the
bridge with `SW_SERVER_URL`, `SW_CLIENT_ID` and an owner-only file containing the setup credential. The
bridge keeps rotating client tokens under the person's configuration directory in
`semantic-workbench/connections` (0700 directory, 0600 file, or a private Windows ACL).
Sign out or revoke the connection in the workbench, then stop the bridge and use
`--sign-out` with the same `SW_SERVER_URL` to erase the local file immediately.
See the [MCP bridge guide](mcp.md#server-stdio-bridge).
## Agent panel connections

The panel's server-mode adapter expects the connection service to create a single-use setup
credential for the current browser session, with origin `acp` and named scopes `read` and `edit`.
In **Admin → Agent programs**, register client id `acp-relay`, name `ACP relay`, scopes `read`
and `edit`, and redirect `http://127.0.0.1:8765/callback`; review the dry run and confirm.
The setup grant uses no callback listener. The program is not built in. The relay exchanges the
credential at `/oauth/token`. The handler supplies the real connection service to the panel.

The connection service's end notification closes the bound panel session on sign-out, expiry,
deactivation and revocation before later agent traffic can run. The relay never renews browser
idle activity. File requests remain ordinary authorized and guarded operations, and permission
answers grant no extra scope. See [the panel guide](agent-panel.md), including its draft-content
warning and threat model.
### Ontology units and provider access

A reader missing any required part sees the findings for the visible file and a set-not-checked
notice. Saved changes and publication requiring that set are refused. A private draft remains
available. Each reader's set findings are calculated on their own access.

An importing project can use the published concepts it selected from a readable provider
without accessing the provider's restricted files. A person who can publish the provider can
see a published importing project's name and domain, its imported public items and the
resolved version. The publish confirmation explains this disclosure.
