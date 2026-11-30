import { assertPrivateNetwork, centralZones, networkAlterations } from './bicep-network';
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { readDeploymentParameters, runInfrastructure, validateDeploymentParameters } from '../../scripts/deploy-bicep';
import { bicepTarget } from '../../scripts/deploy-azure';
import { preflight } from '../../scripts/deploy';
import { fakeApp, fakeTarget } from '../../scripts/deploy-fake';
import { buildPlan } from '../../scripts/pipeline-dry-run';
import { lintRules, readPipelineInput, readSampleVariables } from '../../scripts/pipeline-lint';

const compiler = Bun.which('bicep') ?? join(homedir(), '.azure', 'bin', 'bicep');
const version = spawnSync(compiler, ['--version'], { encoding: 'utf8' });
const compilerPresent = version.status === 0;
const unavailable = 'Bicep CLI unavailable: bicep --version failed; no compiler will be downloaded.';
if (!compilerPresent && (process.env.CI || process.env.TF_BUILD || process.env.GITHUB_ACTIONS)) throw Error(unavailable);
if (!compilerPresent) console.warn(unavailable);

function bicepFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? bicepFiles(path) : [path];
  });
}

function compile(path: string): any {
  const action = path.endsWith('.bicepparam') ? 'build-params' : 'build';
  const result = spawnSync(compiler, [action, path, '--stdout'], {
    encoding: 'utf8',
    env: { ...process.env, BICEP_CHECK_VERSION: 'false' },
  });
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr.trim()).toBe('');
  return JSON.parse(result.stdout);
}

for (const path of bicepFiles('deploy/bicep')) {
  test.skipIf(!compilerPresent)(`compiles ${path} offline${compilerPresent ? '' : ` (${unavailable})`}`, () => {
    expect(compile(path)).toBeObject();
  });
}

function resources(template: any): any[] {
  return Object.values(template.resources ?? {}).flatMap((resource: any) => {
    const nested = resource.properties?.template;
    return [resource, ...(nested ? resources(nested) : [])];
  });
}

function moduleTemplate(root: any, name: string): any {
  const modules = Object.values(root.resources) as any[];
  return modules.find(resource => resource.name === name)?.properties.template;
}

function booleanExpression(expression: string, internal: boolean): boolean {
  if (expression === "[parameters('internal')]") return internal;
  if (expression === "[not(parameters('internal'))]") return !internal;
  throw Error(`Unexpected internal ingress expression: ${expression}`);
}

test.skipIf(!compilerPresent)('compiled ARM preserves network, secret, role and replica boundaries', () => {
  const root = compile('deploy/bicep/main.bicep');
  const all = resources(root);
  const app = all.find(resource => resource.type === 'Microsoft.App/containerApps');
  const environment = all.find(resource => resource.type === 'Microsoft.App/managedEnvironments');
  const registry = all.find(resource => resource.type === 'Microsoft.ContainerRegistry/registries');
  expect(all.some(resource => resource.type.toLowerCase() === 'microsoft.network/publicipaddresses')).toBe(false);
  for (const internal of [true, false]) {
    expect(booleanExpression(environment.properties.vnetConfiguration.internal, internal)).toBe(internal);
    expect(booleanExpression(app.properties.configuration.ingress.external, internal)).toBe(!internal);
  }
  const modules = Object.values(root.resources) as any[];
  for (const name of ['environment', 'container-app']) {
    expect(modules.find(module => module.name === name).properties.parameters.internal.value).toBe("[parameters('internal')]");
  }
  expect(app.properties.configuration.ingress.allowInsecure).toBe(false);
  expect(app.properties.configuration.ingress.targetPort).toBe(4310);
  expect(registry.properties.adminUserEnabled).toBe(false);
  expect(registry.properties.roleAssignmentMode).toBe('LegacyRegistryPermissions');
  const appTemplate = moduleTemplate(root, 'container-app');
  expect(appTemplate.variables.settings.SW_ALLOWED_PRINCIPALS).toBe("[join(parameters('allowedPrincipals'), ',')]");
  expect(modules.find(module => module.name === 'container-app').properties.parameters.allowedPrincipals.value).toBe("[parameters('allowedPrincipals')]");
  expect(environment.properties.vnetConfiguration.infrastructureSubnetId).toBe("[parameters('subnetId')]");
  expect(app.identity.type).toBe('UserAssigned');
  const identityKeys = Object.keys(app.identity.userAssignedIdentities);
  expect(identityKeys).toHaveLength(1);
  expect(identityKeys[0]).toContain("parameters('identityId')");
  expect(app.properties.template.scale).toEqual({ minReplicas: 1, maxReplicas: 1 });
  expect(app.properties.configuration.activeRevisionsMode).toBe('Single');
  const secretLoop = app.properties.configuration.copy.find((loop: any) => loop.name === 'secrets');
  expect(secretLoop.count).toContain("items(parameters('secretNames'))");
  expect(Object.keys(secretLoop.input).sort()).toEqual(['identity', 'keyVaultUrl', 'name']);
  expect(secretLoop.input.keyVaultUrl).toContain('secrets/');
  expect(secretLoop.input.identity).toBe("[parameters('identityId')]");
  expect(app.properties.configuration.registries[0].identity).toBe("[parameters('identityId')]");
  const roles = all.filter(resource => resource.type === 'Microsoft.Authorization/roleAssignments');
  expect(roles).toHaveLength(2);
  expect(new Set(roles.map(role => role.properties.principalId)).size).toBe(1);
  expect(roles.some(role => role.scope.includes("parameters('registryName')"))).toBe(true);
  expect(roles.some(role => role.scope.includes("parameters('vaultName')"))).toBe(true);
  const identity = moduleTemplate(root, 'identity');
  const roleIds = roles.map(role => {
    expect(role.properties.principalId).toContain('principalId');
    expect(role.properties.principalType).toBe('ServicePrincipal');
    const variable = /variables\('([^']+)'\)/.exec(role.properties.roleDefinitionId)![1];
    return identity.variables[variable];
  });
  expect(roleIds.join(' ')).toContain('7f951dda-4ed3-4680-a7ca-43fe172d538d');
  expect(roleIds.join(' ')).toContain('4633458b-17de-408a-b874-0445c86b69e6');
});

function parameters() {
  return {
    names: { value: { registry: fakeTarget.ACR_NAME, environment: fakeTarget.ACA_ENVIRONMENT, app: fakeTarget.ACA_NAME, identity: fakeTarget.APP_IDENTITY_NAME, vault: fakeTarget.KEY_VAULT_NAME } },
    image: { value: `${fakeTarget.ACR_NAME}.azurecr.io/semantic-workbench@sha256:${'a'.repeat(64)}` },
    internal: { value: true },
    privateEndpointSubnetId: { value: '/subscriptions/test/resourceGroups/network/providers/Microsoft.Network/virtualNetworks/workbench/subnets/endpoints' },
    entraTenantId: { value: fakeTarget.ENTRA_TENANT_ID },
    entraClientId: { value: fakeTarget.ENTRA_CLIENT_ID },
    publicUrl: { value: fakeTarget.SW_PUBLIC_URL.replace('example.invalid', 'example.com') },
    bootstrapAdmins: { value: ['admin@example.com'] },
    secretNames: { value: { SW_SESSION_KEY: 'session', SW_OIDC_CLIENT_SECRET: 'oidc' } },
  };
}

test('compilation responses and target names are shared with image delivery', async () => {
  const input = parameters();
  const target = { ...fakeTarget, SW_PUBLIC_URL: input.publicUrl.value };
  const command = async (args: string[]) => {
    expect(args).toEqual(['az', 'bicep', 'build-params', '--file', 'target.bicepparam', '--stdout']);
    return JSON.stringify({ parametersJson: JSON.stringify({ parameters: input }) });
  };
  expect(await readDeploymentParameters('target.bicepparam', command)).toEqual(input);
  expect(await bicepTarget(target, 'target.bicepparam', command)).toEqual({ ...target, ACA_INTERNAL: 'true' });
  await expect(bicepTarget({ ...target, ACA_NAME: 'drift' }, 'target.bicepparam', command)).rejects.toThrow('ACA_NAME');
  const direct = async () => JSON.stringify({ parameters: input });
  expect(await readDeploymentParameters('target.bicepparam', direct)).toEqual(input);
});

test('infrastructure rejects placeholders, mutable images and missing secret references', () => {
  expect(() => validateDeploymentParameters(parameters())).not.toThrow();
  const placeholder = parameters();
  placeholder.names.value.app = 'REPLACE_APP';
  expect(() => validateDeploymentParameters(placeholder)).toThrow('placeholders');
  const mutable = parameters();
  mutable.image.value = 'registry.azurecr.io/semantic-workbench:latest';
  expect(() => validateDeploymentParameters(mutable)).toThrow('digest');
  const noSecrets = parameters();
  noSecrets.secretNames.value.SW_SESSION_KEY = '';
  expect(() => validateDeploymentParameters(noSecrets)).toThrow('secret names');
  const noAdmin = parameters();
  noAdmin.bootstrapAdmins.value = [];
  expect(() => validateDeploymentParameters(noAdmin)).toThrow('administrator');
});

test('internal targets require internal ingress while existing targets remain external', () => {
  const app = fakeApp();
  app.ingress.external = false;
  expect(() => preflight(app, { ...fakeTarget, ACA_INTERNAL: 'true' })).not.toThrow();
  expect(() => preflight(app, fakeTarget)).toThrow('ingress external');
});

for (const run of ['pr', 'main', 'tag:v0.4.0']) {
  test(`infrastructure performs only the intended Azure operation for ${run}`, () => {
    const plan = buildPlan(lintRules(readPipelineInput()), readSampleVariables(), run);
    const enabled = plan.filter(step => step.stage === 'Infrastructure' && step.kind === 'azure' && step.enabled);
    expect(enabled.map(step => step.command)).toEqual([`bun run infra:azure -- ${run === 'pr' ? 'what-if' : 'deploy'}`]);
    expect(enabled[0].serviceConnection).toBe('sw-azure-deploy');
    expect(enabled[0].env?.BICEP_PARAMETERS).toBe('deploy/bicep/parameters/prod.bicepparam');
  });
}

test('infrastructure lint refuses widened write gates and changed credentials', () => {
  for (const change of ['condition', 'connection', 'command']) {
    const input = readPipelineInput();
    const before = input.files['azure-pipelines.yml'];
    if (change === 'condition') input.files['azure-pipelines.yml'] = before.replace("condition: and(succeeded(), eq(variables['Build.Reason'], 'PullRequest'))", 'condition: always()');
    if (change === 'connection')
      input.files['azure-pipelines.yml'] = before.replace('azureSubscription: ${{ parameters.deployServiceConnection }}', 'azureSubscription: ${{ parameters.acrServiceConnection }}');
    if (change === 'command') input.files['azure-pipelines.yml'] = before.replace('bun run infra:azure -- what-if', 'bun run infra:azure -- deploy');
    expect(() => lintRules(input)).toThrow();
  }
});

for (const operation of ['what-if', 'deploy'] as const) {
  test(`infrastructure ${operation} uses compiled parameters and preserves the running digest`, async () => {
    const input = parameters();
    const runningImage = `${fakeTarget.ACR_NAME}.azurecr.io/semantic-workbench@sha256:${'b'.repeat(64)}`;
    const calls: string[][] = [];
    let submitted: any;
    const command = async (args: string[]) => {
      calls.push(args);
      if (args.includes('build-params')) return JSON.stringify({ parameters: input });
      if (args.includes('containerapp')) return runningImage;
      submitted = JSON.parse(readFileSync(args.at(-1)!.slice(1), 'utf8'));
      return '{}';
    };
    await runInfrastructure(operation, 'target.bicepparam', 'target-group', command);
    expect(calls.some(args => args.includes('containerapp'))).toBe(operation === 'deploy');
    expect(calls.at(-1)).toEqual([
      'az',
      'deployment',
      'group',
      operation === 'deploy' ? 'create' : 'what-if',
      '--resource-group',
      'target-group',
      '--template-file',
      'deploy/bicep/main.bicep',
      '--parameters',
      '@out/bicep/parameters.json',
    ]);
    expect(submitted.parameters.image.value).toBe(operation === 'deploy' ? runningImage : input.image.value);
  });
}

for (const [label, enabled, existing] of [
  ['private DNS', true, {}],
  ['central DNS', true, centralZones],
  ['public', false, {}],
] as const) {
  test.skipIf(!compilerPresent)(`compiled network supports ${label}`, () => {
    assertPrivateNetwork(compile('deploy/bicep/main.bicep'), enabled, existing);
  });
}

test('private deployments require a subnet even when the flag uses its default', () => {
  const input: Record<string, any> = parameters();
  delete input.privateEndpointSubnetId;
  expect(() => validateDeploymentParameters(input)).toThrow('private endpoint subnet');
  input.enablePrivateEndpoints = { value: true };
  expect(() => validateDeploymentParameters(input)).toThrow('private endpoint subnet');
  input.privateEndpointSubnetId = { value: '   ' };
  expect(() => validateDeploymentParameters(input)).toThrow('private endpoint subnet');
  input.enablePrivateEndpoints = { value: false };
  expect(() => validateDeploymentParameters(input)).not.toThrow();
});

test.skipIf(!compilerPresent)('network assertions reject broken compiled templates', () => {
  const original = compile('deploy/bicep/main.bicep');
  const alterations = networkAlterations(original);
  for (const alteration of alterations) {
    const broken = structuredClone(original);
    alteration.change(broken);
    expect(() => {
      assertPrivateNetwork(broken, true);
      assertPrivateNetwork(broken, true, centralZones);
      assertPrivateNetwork(broken, false);
    }, alteration.name).toThrow();
  }
});
