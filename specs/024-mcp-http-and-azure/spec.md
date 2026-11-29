# Feature Specification: Remote MCP over HTTPS with Entra or Keycloak, and the Azure Bicep

**Feature Branch**: `024-mcp-http-and-azure`

**Created**: 2026-11-29

**Status**: Draft

**Input**: The owner will use the Workbench MCP from his own Claude Code and deploy the Workbench at work, in
the company network on Azure. In his words: the MCP must sign in with Entra and Keycloak and have an endpoint;
the endpoint is HTTPS only; and the Azure deployment is written as Bicep.

## What already exists (checked on `main` 25bb2ff1)

- Server mode mounts `POST /api/mcp` (MCP Streamable HTTP). The Workbench is the MCP authorization server
  (`/oauth/*`, `/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource/api/mcp`): PKCE
  S256, exact registered redirects, resource indicator, consent in the browser, short access tokens with rotating
  refresh, scopes intersected with the person's roles, revocation, audit. The person signs in through the
  configured provider: Entra (`SW_OIDC_PROVIDER=entra`) or Keycloak/generic OIDC (`keycloak`).
- Programs are pre-registered by an Admin; there is no dynamic client registration.
- Proven end to end on 29 Nov through the stdio bridge with a setup credential (temporary instance, test
  provider): tools by role, write and commit, audit per person and connection, revocation, browser Origin refused.
- Not yet proven: a client that does the browser authorization itself (`claude mcp add --transport http`).

## Decision: the Workbench stays the authorization server

The provider (Entra or Keycloak) signs the person in; the Workbench issues the MCP tokens, bound to the resource
`<SW_PUBLIC_URL>/api/mcp`. This follows the MCP authorization specification (protected-resource metadata pointing
to an authorization server, PKCE, audience-bound tokens) and keeps per-connection revocation, scopes narrowed by
Workbench roles and one audit trail. Using provider tokens directly would need one provider registration per
client, would lose per-connection revocation and would let provider roles bypass Workbench grants. The same code
serves Keycloak on midgard and Entra on Azure; only the provider settings differ.

## User stories

### US1 Connect Claude Code over HTTPS with a browser sign-in (P1)

`claude mcp add --transport http workbench <SW_PUBLIC_URL>/api/mcp --client-id claude-code --callback-port <port>`;
on first use Claude Code opens the browser, the person signs in with the provider, consents, and Claude Code lists
the tools their roles allow.

**Acceptance**: a reader sees no write tool; an editor can write and commit on their working branch; every call is
in the audit log with the person and the connection; revocation in **Agent connections** ends the next call; the
stdio bridge still works as the local fallback.

### US2 HTTPS only (P1)

The endpoint, the metadata, `/oauth/authorize` and `/oauth/token` are served only over HTTPS in server mode, with
`Strict-Transport-Security` on every response (not only static files). Plain-HTTP public addresses are refused at
start (already). Registered client redirects are HTTPS, or loopback HTTP for a program on the person's own machine,
as the native-app OAuth standard (RFC 8252) requires: a command-line client cannot receive an HTTPS callback.

### US3 Only the edge may reach the app, and only listed people may sign in (P1)

An optional setting names a header and a secret file; when set, the server refuses any request without the header
value (constant-time comparison), so a port reachable from the host network cannot bypass the edge.

An optional allow-list `SW_ALLOWED_PRINCIPALS` (verified e-mail addresses or stable identity ids, comma
separated): when set, a person who signs in but is not on it is refused at the sign-in callback, no session is
created and the refusal is audited. A provider may not be able to restrict who signs in (a Keycloak realm that
brokers Google sign-ins for several apps), so the Workbench must be able to.

### US4 Deploy on Azure in the company network (P1)

Bicep for: Log Analytics; a Container Apps environment integrated with a given VNet subnet, with internal ingress
as an option (no public IP when internal); the Workbench app in server mode, one replica, ports and probes as
`deploy/README.md`; Azure Files for the data root; Key Vault for secrets read by a user-assigned managed identity;
ACR pull by the same identity; Entra sign-in settings; a parameters file per environment. `azure-pipelines.yml`
runs a what-if on pull requests and deploys on `main`; `scripts/deploy-azure.ts` reads the same parameters.
Tests compile the Bicep (`az bicep build`) and check the compiled template's security properties offline; no
Azure call in tests. Docs: "Deploy no Azure" and "MCP over HTTPS from a work machine".

## Out of scope

Dynamic client registration; provider tokens accepted directly at `/api/mcp`; a second MCP path alias.
