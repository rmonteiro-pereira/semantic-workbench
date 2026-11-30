# Azure target setup and delivery

Use this guide to prepare an Azure Container Apps target, its identity and storage, and the
Azure DevOps pipelines that deliver an approved image. These are operator-run instructions:
reading them, running the app or passing the local quality gate does not provision resources or
deploy anything. Start target acceptance with fixture data. Resources are provisioned explicitly with the Bicep templates below or the portal instructions.

## Before the first Azure deploy

> The Bicep ships with `enablePrivateEndpoints=true` (the default). With it on, the first deploy
> needs an Azure DevOps agent running inside the company network (a self-hosted pool) and the DNS
> forwarding described in [Private endpoints](#private-endpoints). A Microsoft-hosted agent cannot
> push the image to the registry or write Key Vault secrets. If IT does not have that agent yet,
> run the first test with `enablePrivateEndpoints=false`.

## Read first

Before starting, read [server operation](../docs/server-mode.md),
[runtime configuration](../docs/configuration.md) and the
[stack/architecture overview](../README.md#technology-stack). The
[acceptance runbook](trial-runbook.md) records real-target results. The
[delivery contract](../specs/003-authn-authz/contracts/delivery-pipeline.md) retains the detailed
pipeline/schema checklist.

**Version prerequisite:** the source tags identify Git releases, but the current checkout has no
package version. Real tag delivery requires a release commit with a matching `package.json`
version and an approved tag. Set that version in the target release workflow before tagging;
do not move or recreate an already published source tag to add it. Ordinary builds otherwise
report `dev`, and the version guard refuses real tag deployment.

## Azure resources, in order

In the Azure portal select the target subscription and create a resource group. Create a Log
Analytics workspace in it, then a Container Apps environment using a consumption workload
profile and that workspace for container stdout and audit logs. The corresponding Azure CLI
command families are `az group create --help`, `az monitor log-analytics workspace create --help`
and `az containerapp env create --help`. Use the target's approved region and network.

Create a storage account and file share in **Storage accounts → File shares**. Choose premium
NFS if the environment has its own virtual network; otherwise use SMB. Register the share in
**Container Apps environment → Azure Files**. Mount SMB with `uid=1000,gid=1000`; for NFS prepare
ownership for uid/gid 1000 before starting the app. CLI entry points are
`az storage account create --help`, `az storage share-rm create --help`, and
`az containerapp env storage set --help`. Keep storage access keys in the platform's storage
configuration, never the repository or pipeline variable group.

An SMB share ignores letter case: it opens `FINANCE/plan.yaml` as `finance/plan.yaml`. The
workbench therefore refuses a request that spells an existing name in another case, and a new
name that differs from a sibling only in case, so a rule for a restricted folder cannot be
bypassed. Names that two people on a case-sensitive system keep apart (`Notes.yaml` and
`notes.yaml`) cannot live in one project on this share. NFS is case-sensitive like the Git
checkouts the workbench keeps there; prefer NFS when the environment allows it.

Create an Azure Container Registry, disable its admin user, and use repository
`semantic-workbench`. In **Policies → Retention**, enable deletion of untagged manifests after
the target's retention period (use a registry tier supporting retention). Keep every version
tag; remove unused commit tags only under the target's policy. CLI equivalents are
`az acr create --help`, `az acr update --help`, and `az acr config retention update --help`.

Create an RBAC-mode Key Vault. Add `sw-session-key` (32 random bytes encoded as base64), and,
if used, provider and GitHub application secrets in **Secrets**. Never put these values in
commands saved with the release. Use `az keyvault create --help` for the CLI creation options.
Keep the session key stable across revisions and restarts; rotation ends sessions.

Before creating the container app, create the user-assigned identity `id-sw-app` in **Managed
Identities**. Grant it **AcrPull** on the registry and **Key Vault Secrets User** on the vault
through each resource's **Access control (IAM)**. CLI entry points are
`az identity create --help` and `az role assignment create --help`. Wait for role propagation
before the first pull. These roles belong to the app identity, not the pipeline identity.

Register the Entra App Registration as described in
[Entra App Registration](#entra-app-registration) below, then run every step of
[quickstart §5](../specs/003-authn-authz/quickstart.md#5-microsoft-entra-id-on-the-real-tenant-manual-checklist-run-by-the-owner-recorded-in-verificationmd).
Do not create workbench app roles for people: roles come from the Admin panel's grants. The
application's managed identity and the pipeline federation are separate trusts.

Create the app in **Container Apps** with the environment, identity and registry above. For its
initial revision use an existing target-approved image pinned by digest; the pipeline needs one
running revision to record and restore. Bootstrap that image with the local image scripts on
an owner machine after `az login`, using the variable group values below. Review each script's
help first. A release must declare its version in `package.json` before it is built and tagged.

```sh
bun run image:build -- --help
bun run image:scan -- --help
bun run image:push -- --help
```

Configure the app using **Revisions**, **Scale**, **Ingress**, **Volumes**, **Identity**,
**Secrets**, and **Containers → Environment variables / Health probes**:

| Setting | Required value |
| --- | --- |
| Revision mode | Single |
| Replicas | Minimum 1, maximum 1; never scale this shared Git workspace horizontally |
| Ingress | HTTPS only, target port 4310: `external` false with Bicep `internal=true`, otherwise true; `allowInsecure` false, no CORS policy (or only `SW_PUBLIC_URL` as the allowed origin), transport `auto`, `http` or `http2` |
| Probes | HTTP liveness `/healthz`, readiness `/readyz`, port 4310; allow startup recovery |
| Volume | AzureFile or NfsAzureFile mounted at `/data`, using the registered share |
| Identity | Attach `id-sw-app`; registry pull uses this same identity |
| Secrets | Key Vault references to the chosen vault, resolved by `id-sw-app` |
| Runtime | `SW_MODE=server`, `SW_HOST=0.0.0.0`, `SW_PORT=4310`, `DATA_DIR=/data` |
| Proxy | `SW_TRUSTED_PROXY_HOPS=1`: Container Apps ingress is one proxy, so rate limits use the client address it forwards instead of its own |
| Cache | `SW_CACHE_DIR=/tmp/sw-cache` on ephemeral disk |
| Brand (optional) | `SW_BRAND_DIR=/brand` with an AzureFile volume holding `logo.svg`, `logo-mark.svg`, `favicon.svg`, `brand.json` and `brand.css`, mounted read-only at `/brand`; see [brand bundles](../docs/theme.md#white-labelling). Without it the shipped brand is used |
| Logging | `SW_LOG_LEVEL` (optional; `debug`, `info`, `warn`, `error` or `silent`; default `info`). Server mode writes one JSON object per line to stdout |
| Telemetry (optional) | `APPLICATIONINSIGHTS_CONNECTION_STRING` as a Key Vault reference, see [Logging and telemetry](#logging-and-telemetry). Unset means no telemetry. Optional `SW_TRACE_SAMPLE_RATIO` (default `0.1`) and `SW_TELEMETRY_ACTOR_SALT` (Key Vault reference) |
| Public URL | `SW_PUBLIC_URL=https://<host>`, equal to the pipeline variable `SW_PUBLIC_URL` |
| Provider | `SW_OIDC_PROVIDER=entra`, `SW_ENTRA_TENANT_ID=<tenant>`, `SW_OIDC_CLIENT_ID=<client>` |
| Discovery | `SW_OIDC_ISSUER=https://login.microsoftonline.com/<tenant>/v2.0` |
| Credential | Certificate (preferred): `SW_OIDC_CLIENT_CERTIFICATE_KEY` secret reference and `SW_OIDC_CLIENT_CERTIFICATE_THUMBPRINT`; or `SW_OIDC_CLIENT_ASSERTION=managed-identity`; or `SW_OIDC_CLIENT_SECRET` secret reference |
| Agents | `SW_API_AUDIENCE=<client>` (the `aud` of version 2 access tokens) |
| Sessions | `SW_SESSION_KEY` references `sw-session-key` |
| Sign-in admission | `SW_ALLOWED_PRINCIPALS` is an optional comma-separated list of verified addresses or stable identity IDs; non-listed people are refused at sign-in |
| Bootstrap | `SW_BOOTSTRAP_ADMINS` contains at least one verified address or stable tenant/object ID |

Use **Container Apps → Edit and deploy** for these settings. CLI counterparts are
`az containerapp create --help`, `az containerapp update --help`,
`az containerapp revision set-mode --help`, `az containerapp identity assign --help`,
`az containerapp registry set --help`, and `az containerapp secret set --help`.
For optional agent audience, GitHub OAuth, committer and group configuration use the
[runtime configuration](../docs/configuration.md). Secrets are always
platform references. Deployment preflight names drift before promoting or updating an image,
including ingress that allows plain HTTP, a CORS policy for another origin, and an app
`SW_PUBLIC_URL` that differs from the variable group.

## Deploy no Azure (Bicep)

Use `bicep/main.bicep` to provision the resource group contents. It composes monitoring,
a subnet-attached Container Apps environment, SMB Azure Files, RBAC Key Vault, a registry,
a user-assigned identity with its two resource-scoped roles, and the container app. The resource
group, VNet subnet, Entra registrations, enterprise application assignments and secret contents
are prerequisites managed separately. No template accepts or stores a secret value.

Replace every placeholder in `bicep/parameters/dev.bicepparam` or `prod.bicepparam` before use.
Keep the `names` object consistent with the existing variable group's registry, app, environment,
identity and vault names. `image` must identify an approved image by `@sha256:` digest in that
registry. `secretNames` maps environment variable names to existing Key Vault secret names;
include `SW_SESSION_KEY` and `SW_OIDC_CLIENT_SECRET`. Optional telemetry secrets can use
`APPLICATIONINSIGHTS_CONNECTION_STRING` and `SW_TELEMETRY_ACTOR_SALT`. Names must be valid
Container Apps secret names, and each mapping must use a distinct secret name. The default
credential path uses an Entra client secret stored in the vault.

`bootstrapAdmins` contains the verified addresses or stable IDs described in the settings table.
`allowedPrincipals` maps verified e-mail addresses or stable identity IDs to the comma-separated
`SW_ALLOWED_PRINCIPALS` sign-in allow-list. An empty array disables that additional restriction.
Admission creates no Workbench grant; project and administrative permissions remain separate.
Entra enterprise application assignments are also separate; see
[Entry and internal permissions](#entry-and-internal-permissions).

The subnet must be dedicated and delegated to `Microsoft.App/environments`, with the address
space, DNS and outbound access required by Container Apps. `internal=true` creates an environment
with an internal load balancer and sets app ingress `external=false`; no public IP resource is provisioned. That
app is reachable only inside its Container Apps environment. A work machine needs an approved
HTTPS gateway in that environment and private network routing/DNS to reach it. Such a gateway
is separate infrastructure. With `internal=false`, ingress is external and still HTTPS only.
Switching an existing environment between internal and external requires a planned replacement.

The templates do not set `SW_EDGE_HEADER` or `SW_EDGE_SECRET_FILE`. Container Apps ingress is
already the only way into the app, and its secret volumes are root-owned, which the edge-file
check refuses by design.

### Private endpoints

`enablePrivateEndpoints=true` (the default) disables public network access to Storage, Key Vault
and the registry, with default-deny Storage and Key Vault ACLs. Supply `privateEndpointSubnetId`
for a dedicated existing subnet, separate from the delegated Container Apps infrastructure subnet.
The template creates one endpoint each for Azure Files (`file`), Key Vault (`vault`) and ACR
(`registry`). It creates the cloud-specific private DNS zones (in Azure public cloud:
`privatelink.file.core.windows.net`, `privatelink.vaultcore.azure.net`, `privatelink.azurecr.io`),
links each to the VNet derived from the endpoint subnet ID, and attaches endpoint DNS zone groups.

For centrally managed DNS, set `existingPrivateDnsZoneIds` to an object containing all three
keys: `file`, `vault`, and `registry`, each with the full existing zone resource ID. The template
then creates no zones or VNet links and attaches only zone groups to those IDs. The network team
must maintain the central zones' links to the VNet. Configure DNS forwarding from the company
network to the private zones through the approved Azure DNS resolver or DNS forwarding service.
The Container Apps VNet must also resolve the services to their private endpoint addresses.

With private endpoints enabled, the pipeline agent that pushes images and the operator who writes
Key Vault secrets must have network and DNS access to the private endpoints: use a self-hosted or
VNet-injected agent, or a jump host for secret administration. A Microsoft-hosted agent can no
longer push to the registry. Set up this access before bootstrap, including SMB connectivity from
the Container Apps subnet to the Azure Files endpoint. RBAC permissions remain required.

`enablePrivateEndpoints=false` retains public HTTPS endpoints, RBAC and the disabled registry
admin user; no private endpoint, private DNS zone, link or zone group is deployed. The endpoint
subnet parameter may be empty in this mode. This flag is independent of app ingress `internal`.

### First deployment

For a new target, first provision the supporting resources with the app disabled. Then populate
the Key Vault through the approved secret-management procedure, push the approved digest to
the new registry, and wait for managed-identity role propagation before enabling the app:

```sh
az deployment group create --resource-group <resource-group> --template-file deploy/bicep/main.bicep \
  --parameters deploy/bicep/parameters/dev.bicepparam provisionApp=false
az deployment group create --resource-group <resource-group> --template-file deploy/bicep/main.bicep \
  --parameters deploy/bicep/parameters/dev.bicepparam provisionApp=true
```

After bootstrap, preview or reconcile an existing target:

```sh
BICEP_PARAMETERS=deploy/bicep/parameters/dev.bicepparam ACA_RESOURCE_GROUP=<resource-group> \
  bun run infra:azure -- what-if
BICEP_PARAMETERS=deploy/bicep/parameters/dev.bicepparam ACA_RESOURCE_GROUP=<resource-group> \
  bun run infra:azure -- deploy
```

`infra:azure` compiles the chosen parameters and runs `az deployment group what-if` or `create`.
Deployment reads the running image digest and preserves it while reconciling infrastructure;
it refuses a missing app. Compiled parameters stay under ignored `out/bicep/` and are not committed.
The registry uses registry-level RBAC so the assigned AcrPull role applies.
Storage keys are resolved inside ARM into the platform mount configuration; app secrets remain
Key Vault references. The share uses SMB with `uid=1000,gid=1000`, and the rebuildable cache uses
the container's ephemeral disk. SMB filename restrictions described above still apply.

The pipeline parameter `bicepParameters` selects the environment file, defaulting to prod. The
Infrastructure stage runs what-if on pull requests and deploys on main and release tags before
the tag-only image promotion stage. It retains `semantic-workbench-target`, `sw-azure-deploy`
and the protected deployment environment. Azure Repos requires a branch build-validation policy
for PR execution; YAML PR triggers apply to supported repository providers. Authorize the service
connection for trusted PR validation and keep environment approvals in place. What-if does not
apply changes, but its identity needs Azure what-if permissions; the deployment identity also
needs scoped resource creation and role-assignment rights.

Image delivery reads the same file when `BICEP_PARAMETERS` is set, rejects drift against the
variable group and derives the expected ingress setting from `internal`. Existing manual delivery
without that variable retains external-ingress preflight. The offline Bicep tests compile every
file and inspect ARM security properties using the standalone `bicep` on PATH or the Azure CLI
installation under the user's `.azure/bin` directory; without the compiler,
they skip with a reason. They never install a compiler or contact an Azure deployment endpoint.

## MCP over HTTPS from a work machine

Connect from a machine that can resolve and reach the approved HTTPS Workbench URL. An Admin
first registers a person-connection program in Workbench with the exact loopback callback URI
and grants the person the required project access. Use that program ID and its registered port:

```sh
claude mcp add --transport http workbench https://<host>/api/mcp --client-id <program> --callback-port <port>
```

Register `http://localhost:<port>/callback` on the Workbench program, matching the client's actual
loopback callback exactly. This program registration is separate from the Entra Web registration
used for Workbench sign-in. Complete the browser sign-in and consent flow as the person. The
client receives a Workbench connection token; no Entra client secret or provider token belongs
in this command. For an endpoint on the company network, network routing, private DNS and the approved HTTPS
gateway must be available from the work machine before connecting.

### Entra App Registration

The workbench signs people in to Entra on the server with Microsoft's MSAL library and this one
App Registration. Agent clients request tokens for the API it exposes. Create it in the
Microsoft Entra admin center under **App registrations → New registration**:

1. **Name and audience.** Any name, for example `semantic-workbench`; supported account types
   **Accounts in this organizational directory only** (single tenant).
2. **Authentication.** Add the **Web** platform with two redirect URIs:
   `https://<host>/auth/callback` (sign-in) and `https://<host>/auth/signed-out` (Entra sends the
   browser there after sign-out; it accepts only a registered URI). Set **Front-channel logout
   URL** to `https://<host>/auth/front-channel-logout`: when the person signs out of another
   application, Entra loads it with the tenant's issuer and its session id (`sid`), and the
   workbench ends the sessions that sign-in started. It needs no cookie, so anyone who knows a
   `sid` can end that session; Entra keeps the `sid` private, and the route only ever ends
   sessions. Leave both implicit grant boxes (access tokens, ID tokens) cleared and **Allow
   public client flows** off.
3. **Credential.** Choose one, in this order of preference:
   - **Certificate.** In the Key Vault choose **Certificates → Generate/Import** with content type
     PEM, download the public `.cer`, and upload it under **Certificates & secrets →
     Certificates**. Reference the certificate's secret
     (`https://<vault>.vault.azure.net/secrets/<certificate-name>`) from the container app as
     `SW_OIDC_CLIENT_CERTIFICATE_KEY`; the PEM holds the private key and the certificate, and
     the server reads the key. Set `SW_OIDC_CLIENT_CERTIFICATE_THUMBPRINT` to the SHA-256
     thumbprint, `openssl x509 -in <certificate>.pem -noout -fingerprint -sha256 | cut -d= -f2`
     (colons are ignored; a 40-character SHA-1 thumbprint also works). Rotate by adding the new
     certificate beside the old one, switching both settings, then removing the old one.
   - **Federated credential.** Under **Certificates & secrets → Federated credentials** add the
     scenario **Managed identity** with `id-sw-app` and set
     `SW_OIDC_CLIENT_ASSERTION=managed-identity`. This removes the long-lived client secret or
     private key for that credential; the application's session key and any other integration
     secrets are still required.
   - **Client secret.** Create one under **Client secrets**, store it in Key Vault and reference
     it as `SW_OIDC_CLIENT_SECRET`. Note its expiry date.
4. **Token configuration.** Group claims are optional with delegated directory checks (the
   default). For token-only internal grants (`SW_GROUP_OVERAGE=off`), **Add groups claim →
   Security groups** with object IDs. **Groups assigned to the application** includes only
   directly assigned memberships, not nested groups or internal groups unassigned to the app.
   **Add optional claim → ID** with
   `email`, `upn`, `xms_edov`, `sid` (front-channel logout names it) and `login_hint` (sent
   back as `logout_hint`, so sign-out does not ask which account), and **Add optional claim →
   Access** with `idtyp` (agent tokens without it are refused). With
   `SW_GROUP_OVERAGE=directory`, the server checks only group IDs referenced by internal grants
   or restricted paths at sign-in and token refresh, even without group claims or overage.
   It exchanges the person's Workbench API access token through OBO for Graph delegated
   `User.Read` and calls `/me/checkMemberGroups` in batches of at most 20. No configured
   internal group IDs means no membership lookup. A failure grants no group-derived access.
5. **API permissions.** Microsoft Graph delegated `openid`, `profile`, `email`, `offline_access`
   and `User.Read`. No Microsoft Graph application permissions are needed for Entra group
   resolution. Group names in the Admin panel are optional local labels, not directory-verified
   names; access always matches object IDs. Azure
   DevOps delegated `user_impersonation` when people push to Azure Repos through the workbench.
   **Grant admin consent** for the tenant.
6. **Expose an API.** Set the Application ID URI to `api://<client-id>`. Add the scope
   `access_as_user` (who can consent: admins and users); the server asks for it at sign-in and
   uses that token for on-behalf-of exchanges. Agent clients request
   `api://<client-id>/.default` with their own registration or managed identity (see
   [agent runtime](../docs/agent-runtime.md#agent-clients-in-server-mode)). An app role for
   them, for example `Workbench.Agent` with allowed member type **Applications**, is optional:
   the workbench never reads roles, and an agent reaches only the projects and domains an Admin
   granted its client ID (**Admin → Projects**, stored in `admin/agents.json`).
7. **Access token version 2.** In **Manifest** set `requestedAccessTokenVersion` in the `api`
   section to `2` (`accessTokenAcceptedVersion` in the older manifest format). Agent tokens then
   carry the version 2 issuer that `SW_OIDC_ISSUER` names and the client ID as `aud`, which is
   what `SW_API_AUDIENCE` must hold.

Where each value of the registration goes:

| App Registration value | Container app setting | Pipeline variable |
   | --- | --- | --- |
| Directory (tenant) ID | `SW_ENTRA_TENANT_ID`; `SW_OIDC_ISSUER=https://login.microsoftonline.com/<tenant>/v2.0` (national clouds: `login.microsoftonline.us`, `login.chinacloudapi.cn` or `login.partner.microsoftonline.cn`; no port) | `ENTRA_TENANT_ID` (preflight compares both) |
| Application (client) ID | `SW_OIDC_CLIENT_ID`, `SW_API_AUDIENCE` | `ENTRA_CLIENT_ID` (preflight compares `SW_OIDC_CLIENT_ID`) |
| Redirect URI origin | `SW_PUBLIC_URL` | `SW_PUBLIC_URL` |
| Certificate private key (Key Vault certificate) | `SW_OIDC_CLIENT_CERTIFICATE_KEY=secretref:<name>` | none; preflight requires a Key Vault reference |
| Certificate SHA-256 thumbprint | `SW_OIDC_CLIENT_CERTIFICATE_THUMBPRINT` | none |
| Federated credential for `id-sw-app` | `SW_OIDC_CLIENT_ASSERTION=managed-identity` | `APP_IDENTITY_NAME` |
| Client secret (Key Vault secret) | `SW_OIDC_CLIENT_SECRET=secretref:<name>` | none; preflight requires a Key Vault reference |
| Application Insights connection string (Key Vault secret `sw-appinsights-connection-string`) | `APPLICATIONINSIGHTS_CONNECTION_STRING=secretref:<name>` | none; preflight requires a Key Vault reference when it is set |
| Actor pseudonym salt (Key Vault secret, optional) | `SW_TELEMETRY_ACTOR_SALT=secretref:<name>` | none; preflight requires a Key Vault reference when it is set |
| Groups claim | `SW_GROUP_CLAIM` (default `groups`) | none |
| Graph delegated `User.Read` | `SW_GROUP_OVERAGE=directory` (default); `off` uses token claims only | none |

Secrets never enter the variable group: the container app resolves each `secretref` from Key
Vault with `id-sw-app`.

### Entry and internal permissions

These are separate decisions:

1. **Entry:** in **Enterprise applications → the Workbench application → Properties**, set
   **Assignment required? → Yes**, then assign the entry group in **Users and groups**. Remove
   unintended direct user assignments. Group assignment requires Entra ID P1/P2 and does not
   include nested groups. Global Administrators have a documented assignment exception; this
   switch alone is not an absolute group-members-only rule. These are tenant administration
   steps, not settings the Workbench changes.
2. **Identity:** OIDC/MSAL validates the sign-in and establishes the person's session.
   `User.Read` is delegated Graph access, not an authentication method.
3. **Internal permissions:** the Workbench applies its existing grants. Entra groups are
   optional alongside verified e-mail grants and bootstrap administrators. Entry does not
   imply Viewer, Editor or Admin, and the entry group need not be an internal role group.
   A signed-in person without a matching internal grant sees **No access**.

Membership is a snapshot from sign-in or token refresh, plus directory propagation delay:
removing a member is not immediate session revocation. Failed lookups are audited and remove
group-derived grants; other independent grants remain. Recovery is observed on another sign-in
or token refresh. OBO consent/MFA/Conditional Access failures also fail closed; this flow does
not bypass interactive challenges or implement automatic claims-challenge recovery.

Entra group references must be GUID object IDs; startup and administration validation reject
malformed grant or restricted-path references before activation. Textual group IDs remain valid
for other providers. A membership resolution has one five-second budget for token acquisition
and all Graph batches, with cancellation of pending Graph requests.

Temporary provider errors, throttling and HTTP 5xx during refresh preserve the session and
return 503. Renewed credentials and the safe principal are persisted before degradation
auditing. If that audit fails, requests remain blocked and retry the pending audit, not the
token exchange; the pending state survives restart. Revoked sessions are never recreated.

References: [restrict an application to assigned users](https://learn.microsoft.com/en-us/entra/identity-platform/howto-restrict-your-app-to-a-set-of-users),
[group assignment](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/assign-user-or-group-access-portal),
[delegated membership checks](https://learn.microsoft.com/en-us/graph/api/directoryobject-checkmembergroups?view=graph-rest-1.0).

### Logging and telemetry

The container always writes JSON log lines to stdout, which Container Apps collects into the
environment's Log Analytics workspace without any setting. `SW_LOG_LEVEL` chooses how much; the
default `info` writes one line per request, with the route template, status, duration, a
pseudonymous actor and the request id that the response also carries in `X-Request-Id`.

Traces, metrics and logs reach Application Insights only when you opt in:

1. In **Application Insights** create a workspace-based resource that uses the environment's Log
   Analytics workspace (`az monitor app-insights component create --help`).
2. Copy its **Connection string** into a Key Vault secret named `sw-appinsights-connection-string`.
   It holds the instrumentation key, so it is a secret. Optionally add `sw-telemetry-actor-salt`
   (32 random bytes, base64): with it, the pseudonym that stands for each person in telemetry is
   stable across restarts; without it, each start uses a new one.
3. In the container app add a Key Vault secret reference for each (resolved by `id-sw-app`) and
   set `APPLICATIONINSIGHTS_CONNECTION_STRING=secretref:<name>` and, if used,
   `SW_TELEMETRY_ACTOR_SALT=secretref:<name>`. Deployment preflight refuses a plain value for
   either.
4. Create a revision. `GET /healthz` then reports `telemetry` as `{"enabled": true, ...}` and
   never says where it sends. To make the pipeline's smoke test require that, run
   `bun run deploy:smoke -- <url> <version> <commit> --expect-telemetry`; the check reads
   `/healthz` and contacts nothing else in Azure.

The workbench accepts only an `https://` ingestion address on an Application Insights host in the
connection string and refuses to start with anything else. Data goes only to that resource: the
exporter's own usage reporting to Microsoft is switched off. Traces are sampled
(`SW_TRACE_SAMPLE_RATIO`, default `0.1`); metrics and logs are not. Record contents and limits are
explained in [server observability](../docs/server-mode.md#logging-telemetry-and-outbound-traffic).
If data does not arrive, look for `telemetry.export-problem` lines on stdout, which carry the
exporter's warnings. Removing the secret reference
and creating a revision turns telemetry off again.

### CLI creation and inspection

These are owner-operated examples. Replace every placeholder before running them. Use portal
steps above for probe definitions and mounted volumes; inspect the resulting template with the
last command rather than storing a resource template in this repository.

```sh
az group create --name <resource-group> --location <region>
az monitor log-analytics workspace create --resource-group <resource-group> --workspace-name <logs>
az containerapp env create \
  --name <environment> \
  --resource-group <resource-group> \
  --location <region> \
  --logs-workspace-id <workspace-customer-id> \
  --logs-workspace-key "$(az monitor log-analytics workspace get-shared-keys \
    --resource-group <resource-group> \
    --workspace-name <logs> \
    --query primarySharedKey \
    --output tsv)"
az storage account create \
  --name <storage-account> \
  --resource-group <resource-group> \
  --location <region> \
  --sku Standard_LRS
az storage share-rm create \
  --resource-group <resource-group> \
  --storage-account <storage-account> \
  --name <share> \
  --quota 100
az acr create \
  --name <registry> \
  --resource-group <resource-group> \
  --sku Premium \
  --admin-enabled false
az acr config retention update \
  --registry <registry> \
  --status enabled \
  --days 30 \
  --type UntaggedManifests
az keyvault create \
  --name <vault> \
  --resource-group <resource-group> \
  --location <region> \
  --enable-rbac-authorization true
az identity create --name id-sw-app --resource-group <resource-group>
az role assignment create \
  --assignee-object-id <app-identity-principal-id> \
  --assignee-principal-type ServicePrincipal \
  --role AcrPull \
  --scope <registry-resource-id>
az role assignment create \
  --assignee-object-id <app-identity-principal-id> \
  --assignee-principal-type ServicePrincipal \
  --role "Key Vault Secrets User" \
  --scope <vault-resource-id>
az containerapp revision set-mode --name <app> --resource-group <resource-group> --mode single
az containerapp update \
  --name <app> \
  --resource-group <resource-group> \
  --min-replicas 1 \
  --max-replicas 1
az containerapp show --name <app> --resource-group <resource-group> --output json
```

For NFS choose a premium FileStorage account and NFS share instead of the SMB example. Read
the workspace key with the command substitution shown, never type it into a command, and enter
storage keys only through the target's secure provisioning session or portal; do not retain
substituted commands in reports. Allow role propagation before creating the app
with the portal settings table. Confirm the final inspected template matches every row.

## Azure DevOps

1. Create an Azure Repos mirror in the target project. Grant the release operator Contribute and
   Create tag. In **Repos → Repositories → Security**, set **Create tag** for the path
   `refs/tags/v*` to Allow for the release operator only and Deny for everyone else, including
   the project administrators and the build service. A tag on any commit starts a deployable
   run, so the tag permission is a release permission. The mirror must never fetch from this
   repository; use the hand-over below.
2. In **Project settings → Service connections**, create Azure Resource Manager connections
   `sw-azure-push`, `sw-azure-pull` and `sw-azure-deploy`, using workload identity federation.
   Automatic federation
   can manage its app registration. For manual federation copy the issuer and subject displayed
   on the connection page into the target's app registration or user-assigned identity; never
   construct those strings or store a client secret.
3. Grant the push connection **AcrPush** on the registry and the custom role in
   [`registry-tag-lock-role.json`](registry-tag-lock-role.json) (it locks `sha-<commit>` right
   after the push). Grant the pull connection **AcrPull**
   on the registry: the tag check only lists tags, so it holds no push right. Grant the deploy
   connection **AcrPush** on the registry, the custom role in
   [`container-app-deployer-role.json`](container-app-deployer-role.json) on the container app
   resource only, and the custom role in
   [`registry-tag-lock-role.json`](registry-tag-lock-role.json) on the registry (it lets
   `deploy:azure` make the promoted tags read-only). Both role files list the resource group as
   assignable scope; assign each at the container app or the registry. A registry in the
   ABAC repository-permissions mode needs the data actions
   `Microsoft.ContainerRegistry/registries/repositories/metadata/read` and `write` in
   `DataActions` instead of the two actions. Do not grant **Contributor** on the
   container app: it includes `listSecrets` and the exec token (`getAuthToken`), which would
   let a deployment run read the app's secrets or open a shell in it. The custom role allows
   `Microsoft.App/containerApps/read`, `write`, `revisions/*` and the
   `Microsoft.App/locations/containerappOperationStatuses/read` and
   `containerappOperationResults/read` actions only. If the trial proves it necessary, add a
   custom role with only the environment join action on the environment, and
   **Managed Identity Operator** on `id-sw-app` when assigning
   that identity. Record the final roles and scopes in the trial report; do not grant
   subscription-wide Contributor. Infrastructure reconciliation additionally needs scoped creation
   rights for the resources in the Bicep template and role-assignment write rights on the target
   group. The image-only custom role alone cannot provision infrastructure; restrict these added
   privileges to the target resource group and require the protected environment's approvals.
4. Create environment `production` under **Pipelines → Environments**. Configure named approvers,
   branch control permitting `refs/heads/main`, `refs/tags/v*` and approved `refs/pull/*` validation runs, and an exclusive lock. Delivery stages use
   `lockBehavior: runLatest`, so the latest waiting run proceeds. The same environment protects
   rollback. Approvers open the run, find the tag's commit (`Build.SourceVersion`) and check
   that it is the commit of the merged pull request on `main` before approving release delivery.
   Approve infrastructure previews only for trusted PR changes; approve main infrastructure changes separately.
   `deploy:check-version` already refuses a commit that is not an ancestor of `origin/main`;
   the approver's check covers what that script cannot know, that the commit is the release.
   **Branch control on the three service connections is mandatory.** Pull-request build
   validation runs the pull request's own YAML, so without it a changed pipeline could use a
   connection outside the environment checks. Under **Service connections → connection →
   Approvals and checks → Branch control**, allow only these refs:

   | Connection | Allowed branches | Verify branch protection |
   | ----------------- | --------------------------------------------------------- | ------------------------ |
   | `sw-azure-deploy` | `refs/heads/main`, `refs/tags/v*`, approved `refs/pull/*` | off |
   | `sw-azure-push` | `refs/heads/main`, `refs/tags/v*` | on |
   | `sw-azure-pull` | `refs/tags/v*` | off |

   Tags have no branch policies, so Verify branch protection would block a connection that
   serves tags. For deploy, named environment approvals must also protect main and trusted PR
   infrastructure runs. The pull connection remains tag-only. The push connection verifies
   main branch protection through the policy in step 8. The trial confirms these checks.

5. Create **Library → Variable groups → semantic-workbench-target**. Enter every value below,
   none marked secret. Restrict this group and all three service connections to the two imported
   pipelines; disable access for all pipelines.
6. Choose a Microsoft-hosted Linux image or a self-hosted Linux pool with Node 24.11+ (with private
   endpoints on, it must be the self-hosted pool; see [Before the first Azure deploy](#before-the-first-azure-deploy)),
   Docker/buildx, Azure CLI and target network access. Set compile-time `agentPool` or `vmImage`.
   The setup template installs Bun 1.4.3 and Chromium, not Node. Verify the selected image has the
   required Node
   version rather than assuming `ubuntu-latest` will keep the same preinstalled tools forever.
7. Import `azure-pipelines.yml` and `azure-pipelines-rollback.yml` from the mirror. Set parameters
   `variableGroup`, `acrServiceConnection`, `acrPullServiceConnection`,
   `deployServiceConnection`, `deployEnvironment`, `bicepParameters`, `agentPool`, `vmImage` to target names.
   Never replace them with runtime connection macros.
8. In **Repos → Branches → main → Branch policies**, require build validation with the main
   pipeline for pull requests. Validate, Image and the Infrastructure what-if must pass before completion.
9. Use the Azure DevOps Runs API with `previewRun: true` for each imported pipeline, selecting
   the tag ref for rollback. Inspect the returned expanded YAML: Validate, Image, Infrastructure, tag-only
   Deploy; manual Rollback; no external identity service. This portal/API action is owner-only.

| Variable | Target value |
| --- | --- |
| `AZURE_SUBSCRIPTION_ID` | Deployment subscription |
| `AZURE_TENANT_ID` | Deployment tenant |
| `ACR_NAME` | Registry name, without `.azurecr.io` |
| `ACA_RESOURCE_GROUP` | App resource group |
| `ACA_ENVIRONMENT` | Container Apps environment name |
| `ACA_NAME` | Container app name |
| `APP_IDENTITY_NAME` | `id-sw-app` |
| `KEY_VAULT_NAME` | Vault name |
| `ENTRA_TENANT_ID` | Sign-in tenant |
| `ENTRA_CLIENT_ID` | Sign-in application ID |
| `SW_PUBLIC_URL` | Public HTTPS origin |

The sample file contains placeholders, not credentials. For local commands export these same
non-secret values and sign in with `az login`. The tag check reads `SOURCE_REF` and
`SOURCE_VERSION` (the tagged commit, `HEAD` when unset) and needs the full history of the
mirror, because it requires that commit to be on `origin/main` (the pipeline checks out with
`fetchDepth: 0` for it); deployment also
reads `IMAGE_DIGEST` and `BUILD_COMMIT`. The manifest supplies the expected version.
`image:scan -- --ref-env IMAGE_REF` reads its digest reference from the environment, keeping
pipeline macros out of shell command text. `--ref <registry/repository@digest>` remains available.
Rollback reads `ROLLBACK_TARGET` (`tag` or `previous`), or explicit `--to`.

## Local preview and rollback

```sh
bun run pipeline:lint
bun run pipeline:dry-run -- --run pr
bun run pipeline:dry-run -- --run main
bun run pipeline:dry-run -- --run tag:v0.4.0-alpha.1 --execute
bun run pipeline:dry-run -- --pipeline rollback --run tag:v0.4.0-alpha.1
bun run deploy:azure -- --fake --help
bun run deploy:rollback -- --help
bun run deploy:smoke -- --help
```

Dry-run execution first exercises successful deployment, failed smoke with automatic restoration,
and both manual rollback paths against the fake client for a tag run, then executes local gate
steps. Azure steps are printed, never executed. It requires sockets, Chromium and containers
for the full local gate. Fake metadata is explicitly synthetic; it does not certify a release.
`deploy:azure -- --fake` supplies fixture metadata when the checkout has no package version;
`--fake --fail-smoke` deliberately exits nonzero after smoke-tested recovery. Real deployment
always requires the manifest version and explicit digest/commit inputs.

Queue manual rollback on `refs/tags/vX.Y.Z`, with `target=tag` to resolve that registry tag to a
digest, verify it equals `sha-<commit>` for its commit label, and rescan it before updating.
With `target=previous`, select the newest promoted version tag below the active version,
excluding the active digest and failed digests; refuse if none exists. Creation times after
automatic restore do not determine release order. Both paths record the active revision and
automatically restore it on update or smoke failure.
Smoke expects restored image labels, not the checked-out version. Non-tag refs are refused.
Automatic rollback copies the revision recorded before update, waits and smoke-tests it, and
still fails the deployment run. Retain revision history as well as version tags. The first
bootstrap deployment must have a running digest-pinned revision available for recovery.

A rollback run uses the selected Git tag's own pipeline YAML and scripts. Tags older than
this delivery (`v0.4.0`) cannot be rolled back through this pipeline. Retain eligible Git tags,
registry version tags and their `sha-<commit>` tags.

After smoke passes, `deploy:azure` promotes the version tag and then locks `sha-<commit>` and
the version tag, in that order, with `az acr repository update --image semantic-workbench:<tag>
--write-enabled false`. `AcrPush` can rewrite any unlocked tag, and manual rollback trusts both.
The deploy connection needs the registry role in
[`registry-tag-lock-role.json`](registry-tag-lock-role.json) for this. Failed updates or smoke
checks never promote or lock a tag.

`image:push` locks `sha-<commit>` right after its first push and checks that the tag still
points to the digest the push reported. It never overwrites an existing `sha-<commit>`: a later
run on the same commit keeps the tag only if it is locked and the image's revision and version
labels name that commit and the package version, and then scans and lists the bill of materials
of that digest by reference. An unlocked or mislabelled tag stops the run.

If a run stops between the two locks, run the pipeline again on the same tag. The promotion
step sees the version tag already on the deployed digest and skips it, and the locks are applied
again; a version tag that points to another digest stops the run.

## Release hand-over

Prepare an approved release commit with a declared package version. Validate that exact commit,
create an annotated matching tag, and transfer it through one of the routes below. Existing
unversioned source tags must not be moved to satisfy the target's version guard.

Set `RELEASE_TAG` to the approved tag and `TARGET_MIRROR_URL` to the target repository. The value
below is deliberately a placeholder, not a claim that such a release already exists:

```sh
RELEASE_TAG=vX.Y.Z
git remote add target "$TARGET_MIRROR_URL"
git push target "${RELEASE_TAG}^{commit}:refs/heads/release/${RELEASE_TAG}"
```

Open a pull request from that release branch into `main` and wait for branch validation. Use a
merge strategy that retains the tagged commit as an ancestor of `main`; squashing or rebasing it
would make the original tag fail the ancestor check. Then push the unchanged tag:

```sh
git push target "$RELEASE_TAG"
```

Without shared repository access, send a bundle and checksum:

```sh
BUNDLE="semantic-workbench-${RELEASE_TAG}.bundle"
git bundle create "$BUNDLE" "$RELEASE_TAG"
sha256sum "$BUNDLE" > "${BUNDLE}.sha256"
sha256sum -c "${BUNDLE}.sha256"
git bundle verify "$BUNDLE"
git fetch "./${BUNDLE}" 'refs/tags/*:refs/tags/*'
```

The receiver verifies the checksum and bundle, fetches into the target clone, and follows the
release-branch, pull-request and tag sequence. Commit/tag identities remain unchanged.

As a fallback, `git archive --format=tar.gz --output=release.tar.gz "$RELEASE_TAG"` transfers only
source. The receiver must create and validate a target commit, record the source-to-target commit
mapping and create the approved target tag on that commit. Image and health metadata then identify
the target commit, not the original source commit. Never configure scheduled mirror fetching or a
pipeline connection back to this source repository.

## Moving a data folder from local mode to server mode

Files deleted in local mode went to the trash without a commit, so the repository folders under
`data/projects/` report them as deleted, and a publish refuses to move files over a changed
checkout. At every start in server mode the workbench restores those files from the last commit,
leaves their trash entries in place, and writes one line to standard output:
`{"type":"published-checkout-restored","repo":"<folder>","paths":["<path>", ...]}`. Starting again
finds nothing to restore and writes nothing.

Any other change in a repository folder of `data/projects/` (an edited or untracked file, or a
deletion with no trash entry) stops the start with a message naming the paths. Commit or discard
them with Git in that folder, then start again.

## Alternatives and scaling

App Service for Containers is an alternative target, not supported by these Container Apps
scripts. Use one Linux instance, persistent Azure Files at `/data`, managed identity for registry
and Key Vault, HTTPS and the same environment/probes. Its owner must supply and validate a
separate deployment/rollback adapter before using it.

Scale vertically first. Multiple replicas cannot safely share the Git workspace. A horizontal
scale design needs repository ownership partitioning or coordinated storage/leases and shared
session handling; changing the replica count alone is unsafe. Keep SQLite cache on local disk.

Administration state also lives in the server process and is not shared between replicas:

- dry-run receipts, which an Admin's save or rollback must present to the replica that issued
  them;
- the administration save lock, which orders concurrent Admin changes;
- the short-lived cache of directory group names.

A second replica would refuse saves whose dry run ran on the other replica, and two Admins could
save at once without the lock. The deploy preflight (`bun run deploy:azure`) already refuses a
container app whose minimum or maximum replica count is not 1, so keep the
`--min-replicas 1 --max-replicas 1` setting above.
