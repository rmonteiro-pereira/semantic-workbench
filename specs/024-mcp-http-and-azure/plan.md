# Implementation Plan: Remote MCP over HTTPS and the Azure Bicep

**Branch**: `024-mcp-http-and-azure` from `main` at `25bb2ff1`.

## Steps

| Step | What | Who | When |
| --- | --- | --- | --- |
| 1 | HTTP sign-in proof: temporary server-mode instance on midgard with the test provider; the protocol library's own OAuth client (the one Claude Code builds on) with a pre-registered `claude-code` program, browser login and consent driven by Playwright, then tools by role, write, commit, audit, revoke. Same run with the provider configured as Entra-shaped (mock issuer, stated). | Sol, slot 3 | now |
| 2 | HSTS on every server-mode response (US2) and the optional edge header check (US3), each with a test that fails without it | Sol, after step 1 | Mon |
| 3 | Bicep, parameters, pipeline what-if/deploy, deploy script, offline tests, docs (US4) | Sol, slot 1 | now |
| 4 | Live: sw-mcp on midgard (Keycloak, owner only), `claude-code` registered, the owner connects his Claude Code over HTTPS | integrator, mb-golive, owner | Mon |
| 5 | Feature gate: unit and auth/mcp tests, `test:auth`, `test:connections`, check, build; architecture review; merge | integrator | Mon to Tue |

## Validation without Azure

Bicep tests run `az bicep build` when the Bicep CLI is present (Azure DevOps agents have it) and skip with a
stated reason otherwise; a second test reads the compiled ARM JSON and asserts the security properties (internal
ingress has no public IP, HTTPS only, no admin user on the registry, secrets only as Key Vault references, identity
roles AcrPull and Key Vault Secrets User). `what-if` runs only in the pipeline, against the real subscription.

## Budget

Codex: proof ~1%, Bicep ~2.5%, HSTS and edge check ~1%. Within the Workbench week; 022 and 023 unchanged.
