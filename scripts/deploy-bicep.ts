import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { runCommand } from './helpers/processes';

/** Non-secret ARM deployment parameters compiled from the environment's Bicep parameters. */
export type DeploymentParameters = Record<string, { value: any }>;

/** Compiles local parameter files without resolving secrets or contacting Azure. */
export async function readDeploymentParameters(path: string, command = runCommand): Promise<DeploymentParameters> {
  const output = JSON.parse(await command(['az', 'bicep', 'build-params', '--file', path, '--stdout'], true));
  const compiled = output.parametersJson ? JSON.parse(output.parametersJson) : output;
  if (!compiled.parameters || typeof compiled.parameters !== 'object') {
    throw Error('Expected compiled Bicep parameters');
  }
  return compiled.parameters;
}

/** Rejects placeholder targets and mutable images before an infrastructure operation. */
export function validateDeploymentParameters(parameters: DeploymentParameters): void {
  if (/REPLACE_|example\.invalid/.test(JSON.stringify(parameters))) {
    throw Error('Replace all Bicep parameter placeholders before deployment');
  }
  if (parameters.enablePrivateEndpoints?.value !== false && !parameters.privateEndpointSubnetId?.value?.trim()) {
    throw Error('Private endpoints require a private endpoint subnet');
  }
  const image = parameters.image?.value;
  const registry = parameters.names?.value?.registry;
  if (typeof image !== 'string' || !image.startsWith(`${registry}.azurecr.io/semantic-workbench@`) || !/@sha256:[a-f0-9]{64}$/.test(image)) {
    throw Error('Bicep image must be a digest in the target registry');
  }
  const secrets = parameters.secretNames?.value;
  if (!secrets?.SW_SESSION_KEY || !secrets?.SW_OIDC_CLIENT_SECRET) {
    throw Error('Bicep requires session and OIDC Key Vault secret names');
  }
  if (!parameters.bootstrapAdmins?.value?.length) {
    throw Error('Bicep requires at least one bootstrap administrator');
  }
}

/** Reconciles infrastructure without moving the image outside the release recovery workflow. */
export async function runInfrastructure(operation: 'what-if' | 'deploy', path: string, group: string, command = runCommand): Promise<void> {
  const parameters = await readDeploymentParameters(path, command);
  validateDeploymentParameters(parameters);
  // Main reconciles infrastructure around the running digest so release smoke can still restore it.
  if (operation === 'deploy') {
    const app = parameters.names.value.app;
    parameters.image = { value: await runningImage(group, app, command) };
    validateDeploymentParameters(parameters);
  }
  await mkdir('out/bicep', { recursive: true });
  const compiledPath = 'out/bicep/parameters.json';
  await writeFile(compiledPath, JSON.stringify({ parameters }));
  const action = operation === 'deploy' ? 'create' : 'what-if';
  await command(['az', 'deployment', 'group', action, '--resource-group', group, '--template-file', 'deploy/bicep/main.bicep', '--parameters', `@${compiledPath}`], false);
}

// Reconciliation keeps the running image, so it needs an app that already exists. A new target is
// provisioned first through the bootstrap steps, and a missing app says so instead of a raw az error.
async function runningImage(group: string, app: string, command: typeof runCommand): Promise<string> {
  try {
    const image = await command(['az', 'containerapp', 'show', '--resource-group', group, '--name', app, '--query', 'properties.template.containers[0].image', '-o', 'tsv'], true);
    return image.trim();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/ResourceNotFound|was not found|could not be found/i.test(message)) throw error;
    throw Error(`Container app ${app} is not provisioned in ${group}; follow "First deployment" in deploy/README.md for a new target.`);
  }
}

async function main() {
  const { positionals } = parseArgs({ allowPositionals: true });
  const operation = positionals[0];
  if (operation !== 'what-if' && operation !== 'deploy') {
    throw Error('Usage: infra:azure what-if|deploy; set BICEP_PARAMETERS and ACA_RESOURCE_GROUP');
  }
  const path = process.env.BICEP_PARAMETERS;
  const group = process.env.ACA_RESOURCE_GROUP;
  if (!path || !group) throw Error('BICEP_PARAMETERS and ACA_RESOURCE_GROUP are required');
  await runInfrastructure(operation, path, group);
}

if (import.meta.main) {
  await main().catch(error => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}
