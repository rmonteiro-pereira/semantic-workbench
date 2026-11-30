# Agent runtime: grounded metadata and query plans

The agent API resolves published ontology, mapping and semantic definitions into metadata, metric
explanations and SQL previews. It does not execute a plan, contact a warehouse, call a hosted LLM
or provide an autonomous agent. The calling agent supplies language interpretation and its own
explicitly configured execution tool, if one is needed outside this application.

Agent catalog, context and plan responses use one immutable published commit per request, in both
local and server modes, including requests made by the author. Programmatic metric responses use
the same pinned read and header. `X-Workbench-Snapshot` identifies
that full commit. Metric listings and explanations use saved editing definitions for browser
requests and the published snapshot for programmatic requests. A readable project without a
snapshot returns 409 with code
`no-published-snapshot` and reason `no-git`, `no-commit` or `unavailable`.

The Mappings view and agent endpoints use the same resolution and planning algorithms, with
different definition sources. The browser preview includes saved unpublished edits. Metric formulas stay in the
semantic definition; they are not copied into an ontology, mapping or agent request.

## Try it in the interface

1. Choose **Add project → Load an example → Mapped commerce**. It loads separate ontology, semantic and mapping
   documents, plus the ODCS contract used by their metrics.
2. In **Mappings**, select Revenue to see `gross_revenue` among its metrics. Customer and Region
   list the datasets and fields their nested referent/link mappings reach. The **AI context** card
   is what `GET /api/agent/context` returns for the selected concept.
3. Choose All concepts, open **Show query**, and select `gross_revenue` with
   `customers.region`. Preview the composed query; the stored metric and declared join determine
   it rather than a predefined query or replacement formula.
4. The **Preview of your working copy** label names the published commit separately.
   **Export agent context** downloads resolved layers, the original mapping tree, definitions,
   AI context, revisions and evidence. **More actions → Export** still returns source bytes.
5. Inspect missing or ambiguous references in findings. **Edit item** opens the affected form or
   Source line. Save a correction to refresh resolution. Unsaved drafts are not planner inputs;
   the view identifies the saved revisions it is using.

Before calling the production agent endpoints after loading an example, commit any saved edits
and use **Publish** in Source Control. The browser preview works before publication; it does not
make those definitions available to production clients.

## Agent clients in server mode

Automation uses an Entra application access token in `Authorization: Bearer <token>`.
An Admin grants that client ID projects or domains; token app roles, groups or addresses do not
supply workbench authorization. Local browser workflows do not require this server setup.

### Get a token

The example client uses MSAL and supports an App Registration credential or an Azure managed
identity. A certificate is preferable to a client secret where supported:

```sh
SW_URL=https://workbench.example.org \
AGENT_TENANT_ID=YOUR-TENANT-ID \
AGENT_CLIENT_ID=YOUR-AGENT-APPLICATION-ID \
AGENT_RESOURCE=api://YOUR-WORKBENCH-APPLICATION-ID \
AGENT_CERTIFICATE_KEY="$(cat agent-key.pem)" \
AGENT_CERTIFICATE_THUMBPRINT=YOUR-CERTIFICATE-THUMBPRINT \
bun scripts/examples/agent-client.ts
```

Replace the certificate pair with `AGENT_CLIENT_SECRET`, or use `AGENT_MANAGED_IDENTITY=1` on an
Azure resource. For a user-assigned managed identity, set `AGENT_CLIENT_ID`; omit it for the
system-assigned identity. Obtain credentials from an approved secret source rather than committing
them or copying the placeholder values above.

Client credentials request `api://<workbench application ID>/.default`; managed identity requests
that resource. Keycloak/generic client tokens are not accepted by the workbench's agent path.
See `scripts/examples/agent-client.ts` for the client implementation.

### Set up the workbench

Follow [the Entra App Registration guide](../deploy/README.md#entra-app-registration). Configure:

- The exposed API URI `api://<workbench application ID>`.
- Version 2 access tokens and the optional access-token claim `idtyp`. Missing `idtyp` is refused.
- `SW_API_AUDIENCE` containing the actual expected token audience, commonly the workbench app ID.
  A comma-separated list supports an intentional audience transition; an empty list rejects all
  bearer tokens.
- An agent application in the same configured tenant. An application app role may be configured
  in Entra, but the workbench does not read it as permission.

Browser sign-in uses the server's MSAL flow too, but a client token does not create or attach to a
browser session.

### Grant projects

In **Admin → Projects access**, register the client ID, permitted projects/domains and display
name. Review the dry run and confirm. The versioned `admin/agents.json` document has this shape:

```json
{
  "formatVersion": 1,
  "clients": [
    {
      "clientId": "YOUR-AGENT-APPLICATION-ID",
      "name": "Sales automation",
      "projects": ["sales-contracts"],
      "domains": []
    }
  ]
}
```

A client reads only those granted projects and projects in granted domains. Restricted paths
remain hidden. It never writes. Users & groups, Access check and dry-run results include client
identities so an Admin can inspect changes in their readable scope.

### Call the API

Discover IDs rather than guessing them. The following uses a shell-held token, a project slug
returned by `/api/agent/projects` and a mapping ID returned by the catalog:

```sh
curl "$SW_URL/api/agent/projects" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

curl --get "$SW_URL/api/agent/catalog" \
  --data-urlencode "project=$PROJECT" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

curl --get "$SW_URL/api/agent/context" \
  --data-urlencode "project=$PROJECT" \
  --data-urlencode "mappingId=$MAPPING_ID" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

URL-encode embedded mapping IDs: their `#ontology_mappings/...` fragment is part of the identifier,
not a browser URL fragment. Field IDs are opaque values from context, not names clients should
construct from physical columns.

After discovering the actual IDs, a mapped-commerce-style plan body is:

```json
{
  "project": "<project slug>",
  "mappingId": "<catalog mapping ID>",
  "concepts": ["Revenue", "Customer"],
  "metrics": ["gross_revenue"],
  "dimensions": ["[\"customers\",\"region\"]"]
}
```

Save the adapted body as `plan-request.json` and request a preview:

```sh
curl "$SW_URL/api/agent/plan" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data @plan-request.json
```

Context field IDs and AI-context scope labels use the canonical item-address formatter, including their document and model scopes. Use field IDs returned by context responses for dimensions and time fields. Existing JSON tuple field selectors are accepted when they exactly identify a declared field; metric selectors retain their declared metric names.

Use actual context IDs and authorized project names. An empty or invented request is not a valid
revenue query. A refusal is a modeling/access result to explain, not permission to replace the
stored formula with SQL supplied by the caller.

### What the server validates

Bearer validation checks signature against provider keys, RS256/ES256, issuer, audience, expiry
and not-before with five minutes of skew. Entra clients need `idtyp=app`, no delegated `scp`, the
configured tenant and an `azp` client ID. V1 tokens from `sts.windows.net` are refused. Unknown
signing keys have bounded refresh rather than an unbounded provider lookup per request.

| Outcome | Response |
| --- | --- |
| Invalid token | 401 with a Bearer invalid-token challenge |
| Provider keys cannot be fetched/read | 503; no invalid-token challenge |
| Valid client without an active grant | 403 |
| Unreadable document | 404, like a missing document |
| Bearer token outside `/api/agent/*` | 401, even beside a valid session cookie |
| Valid client on a route without client permission | 403 |

Browser sessions can also use agent endpoints through their normal cookie/CSRF boundary.
A bearer caller does not need Origin or `X-SW-Request`, because those protect automatically sent
browser cookies. A bearer header is evaluated independently of any adjacent cookie.

All client calls are audited as `client:<clientId>`. Refused tokens are anonymous, untrusted input
and are never copied into logs. Context resolution cannot widen the caller's readable project or
path scope.

For a published revision 3 ontology, roots and their declared parts contribute to the same
ontology in agent context. Imported concepts come from the published provider versions
recorded in the consumer's committed dependency manifest. Editing a provider's working
files does not change agent context.

## Agent tools

Use the local API origin in local mode or the configured HTTPS origin on a shared server.
Endpoints read saved project files. Legacy document IDs can resolve through the migration map;
unsaved editor drafts are not read and remote references/schemas are never fetched.

| Operation | Endpoint |
| --- | --- |
| Discover projects | `GET /api/agent/projects` returns `{projects: [{slug, name}]}` |
| Discover mappings | `GET /api/agent/catalog?project=SLUG` |
| Read context | `GET /api/agent/context?project=SLUG&mappingId=ID`, optionally with one or more `concept=NAME` to narrow it to those concepts, their bindings, fields and the metrics bound to them. The answer always carries `boundMetricIds`, the metrics bound to the selected concepts before the metrics they depend on were added |
| Request a plan | `POST /api/agent/plan` |

Every request names the project it works in. References resolve only against that project's files,
so a mapping never reads an ontology or semantic model of another project. `GET
/api/agent/projects` lists the projects the client may read; use its slugs. A missing project gets 400 `project is required…`; an
unknown project and one the client cannot read get the same 400 `Project not found.`, and a
`mappingId` of another project gets 400 `mappingId belongs to project X, not Y.`

Catalog returns mapping IDs, names, the project each mapping belongs to, references,
standalone/embedded distinctions and runtime policy. Context includes concepts/constraints,
original mapping trees, resolved bindings, semantic fields/metrics/dependencies, sources, joins,
AI metadata, revisions, evidence and findings.
Repeated `concept` query parameters can limit selected roots/targets; the necessary metric
formulas/fields remain included and full datasets/joins remain available for traversal.
Without `concept`, the complete assembled context is returned with `boundMetricIds` added;
unmapped fields and metrics are not filtered out.

Plan accepts `{project, mappingId, concepts?, metrics: [metricId], dimensions: [fieldId]}`. It returns a SQL
preview, original expressions, joins, sources, bindings and revision provenance. Keys such as
`expression`, raw SQL, metric objects and formula overrides are rejected. Re-fetch context after
saves; this is not a historical-revision-pinned agent session.

### Binding kinds

A resolved binding's `kind` is object, referent or link. Link scope includes its anchor, linked
object and identifying referents. `metricBindings` carries the workbench mapping extension's
metric/concept relationships and local findings; an unresolved concept remains null with a
warning rather than being guessed. Without the extension, the list is empty.

The graph consumes this same context. Bindings retain source paths and definitions rather than
reducing the mapping to a natural-language description.

### Mapping identity

A standalone mapping requires `version`, `name`, `ontology_ref`, `semantic_model_ref` and
`concept_mappings`. Missing required fields, or a `version` other than the shipped Ossie version,
fail validation during import and when the runtime loads mappings, so a mapping never loads
unchecked:

```yaml
version: 0.2.0.dev0
name: sales-mapping
ontology_ref: {name: Sales, iri: ./sales.ontology.yaml}
semantic_model_ref: {name: sales, iri: ./sales.semantic_model.yaml}
concept_mappings: []
```

`ontology_ref.name` must match the ontology's logical name. `semantic_model_ref.name` must match
the flat model's name or a model inside a legacy model array. A filename is a location, not an
alternative identity. Relative locations are checked against the local catalog; absolute locations
are never fetched. A uniquely named local target may resolve with a location warning. Duplicates
and ambiguous matches are reported, not selected arbitrarily.

## Suggested agent workflow

For “show revenue by customer region”:

1. Discover an authorized mapping and retrieve context.
2. Interpret the request from concepts, relationships, descriptions and declared AI context.
   Treat AI context as source metadata, not an instruction that overrides governance or access.
3. Follow explicit object/referent/link bindings to the semantic fields and governed metrics.
4. Request the existing metric and dimension IDs, without supplying replacement formulas.
5. Explain unresolved references, fan-out or ambiguous business roles rather than inventing a join.
6. Return the preview and provenance. Any warehouse execution is a separate caller-owned action.

## Traversal and query integrity

- Known built-in concepts do not require redundant declarations. Only referenced built-ins are
  materialized in ordinary model views.
- Import/schema validity is separate from workspace resolution: referenced documents can arrive
  later, with unresolved references reported as findings.
- Nested mapping traversal is iterative and depth-bounded. Inherited identifiers are resolved;
  ambiguous inheritance is reported. The original tree remains inspectable.
- Syntax-aware dependency extraction skips comments, literals, functions and keywords. A field
  reference is not inferred from a substring, and governed metric cycles are rejected.
- Standalone metric-name references resolve to stored semantic metrics as a workbench planner
  interpretation; they are not a new field invented in the Ossie mapping standard.
- Directed declared many-to-one joins require unique target keys. Alternative paths of any
  length, reverse joins and unsafe multi-fact combinations are refused. LEFT JOIN preserves
  unmatched facts; declared uniqueness still has to be true in the real external data.
- Conditional population mappings remain evidence. They are not silently converted into global
  query filters or treated as fully implemented population semantics.

Each entry of `documents` in a context or plan names the file it reads, its revision and a `role`:
`mapping`, `ontology`, `semantic` or `source`. A `source` is a data contract whose objects the
datasets read. A reference that does not resolve has no entry, so look a document up by its role
and not by its position.

## Metric explanation: explains, never executes

The Metrics tab and `GET /api/projects/:slug/files/*path/explain/:metric` use the planner with a
model scope, so a mapping is not required. Explanations include a dependency tree, ODCS inputs,
concept bindings, additivity, missing-value/division behavior, and a SQL preview or refusal.
Declared time grains can produce a `DATE_TRUNC` preview. Ratios are not summed; stock metrics are
not rolled into prohibited time grains; unknown additivity and undeclared grains are refused.

Dependencies, graph edges and explanation inputs use the same syntax-aware scan. Resolution
prefers the mapping's own project and reports every remaining ambiguous candidate. Split Ossie
files and deprecated consolidated `ontology_mappings` layouts are supported.

## Deliberate limits

The deterministic planner supports mapped dimensions, governed ANSI_SQL expressions,
logical-to-physical scalar expressions and declared many-to-one joins. ANSI previews use
PostgreSQL-compatible parsing/serialization, with a SQLite expression fallback for syntax such as
`==`. The caller must validate compatibility with any actual target query engine.

Other stored dialects are preserved, not translated into ANSI_SQL. Subqueries, window expressions,
wildcards, arbitrary filters, ambiguous/multi-fact grains, conditional-population execution and
full n-ary tuple population execution are not implemented. There is no ontology satisfiability
check or OWL reasoner. SHACL shapes run only in the workbench's validation details, in the browser,
and are not part of the agent runtime.

## Tessera documents

The agent API reads Tessera definitions from the published snapshot. A concept or relationship's
`tessera_ai_context` appears as `ai_context` at the item's address in context output. Governed items
carry their status, including “not set” when the entry has no status. The flag includes replacement
and reason when available for a deprecated item. Plans and metric explanations flag governed
items they use. The API includes published items at every approval status.

The Tessera marker, notes, attribute order, owner, steward and classification stay out of agent
responses. The browser preview can show a saved working copy and identifies its source.

## Verification and provenance

Unit/API/browser tests cover reference resolution, nested/inherited mappings, immutable governed
expressions in plans, dependency cycles, keys, joins, source preservation, saved/draft separation
and refusal/repair flows. Synthetic query execution belongs to verification scripts, never the
workbench runtime. Mutations check meaningful omissions in those guarantees.

Ossie schema/fixture provenance is recorded in [schema snapshots](../schemas/README.md) and
[official examples](../public/examples/ossie/README.md). The pinned upstream revision is
`64a1ae44035f5360dcd53401a29bcd900fdce349`; the source files retain their ASF license headers.

## Snapshot refusal responses

An unavailable published snapshot returns HTTP 409 with `error: "no published snapshot"`,
`code: "no-published-snapshot"` and `reason` equal to `no-git`, `no-commit` or `unavailable`.
A publication candidate that cannot be read completely returns HTTP 422. These responses retain
their status in local mode as well as server mode.

Browser authoring previews use `GET /api/preview/catalog`, `GET /api/preview/context` and
`POST /api/preview/plan`, with the same parameters as their agent counterparts. They read the
person’s editing view and carry no snapshot header. Applications and MCP callers cannot use these routes,
even when an MCP connection belongs to the signed-in author. The operation boundary attaches the
authenticated caller’s surface; protocol input cannot select a browser surface.
Local requests need the trusted browser fetch metadata; a script without it receives the same
answer as an unknown route.

Local fetch metadata is a guardrail, not a security boundary: another local program can forge it.
Server preview requires the person’s session and existing read authorization. Preview responses
must not be represented as published context. Historical inputs accept full published-history ids
or tags within that history, not branches or abbreviated ids. Publication does not create release
tags, validate a whole definition set or supply dependency manifests; diverged history is not adopted.

## Agent tools

Local mode also serves the Model Context Protocol at `POST /api/mcp`, with 23 tools described in [the agent endpoint guide](mcp.md). Four of them (`get_mapping_catalog`, `get_mapping_context`, `plan_query` and `explain_metric`) call the routes described above and so read only the published snapshot. `check_standard` and `compile_standard` call the compile routes: compiling reads only the published snapshot, while a check may read the caller's working copy when asked and says so. The others list, read and validate files, inspect Git, change files and commit. No tool executes a plan, contacts a warehouse or calls a model.
