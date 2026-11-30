# Azure DevOps pipeline files

The templates in `templates/` are used by `azure-pipelines.yml` and `azure-pipelines-rollback.yml` at
the repository root. `sample-variables.yml` lists the variable group values, and `schema/` holds the
pinned Azure Pipelines schema the linter checks against. The full setup is in
[deploy/README.md](../README.md#azure-devops).

## Before the first Azure deploy

> The Bicep ships with `enablePrivateEndpoints=true` (the default). With it on, the first deploy
> needs an Azure DevOps agent running inside the company network (a self-hosted pool, set with the
> `agentPool` parameter) and the DNS forwarding described in
> [Private endpoints](../README.md#private-endpoints). A Microsoft-hosted agent cannot push the image
> to the registry or write Key Vault secrets. If IT does not have that agent yet, run the first test
> with `enablePrivateEndpoints=false` in the `.bicepparam` file.
