# Azure Pipelines schema

Unmodified upstream `service-schema.json` (JSON Schema draft-07).

- Source: https://github.com/microsoft/azure-pipelines-vscode/blob/e8090fd525cd6ba47d7685c698f3f51983e298c6/service-schema.json
- Commit: `e8090fd525cd6ba47d7685c698f3f51983e298c6`
- Retrieved: 2026-10-22
- Licence: MIT
- SHA-256: `f00a9630f6550204148634d9a13f634b5750a225559886effe09a751482f0459`

To update, replace this file with a new upstream copy; never edit it. Update this record and
its checksum test together. Linting uses only this local copy and never downloads a schema.

The pipeline linter adds a local `PublishCodeCoverageResults@2` task definition at validation
time because this snapshot contains only v1. The extension accepts a summary-file location,
optional source paths and the empty-coverage failure switch. Both branches of the shared
validation-job template are checked independently against the schema; the GitHub workflow has
separate repository policy checks.
