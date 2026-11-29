import { parse } from 'yaml';
import type { PipelineNode } from './pipeline-lint';

const actionPins: Record<string, string> = {
  'actions/checkout': '3d3c42e5aac5ba805825da76410c181273ba90b1',
  'oven-sh/setup-bun': '0c5077e51419868618aeaa5fe8019c62421857d6',
  'actions/cache': '55cc8345863c7cc4c66a329aec7e433d2d1c52a9',
  'actions/upload-artifact': 'cf430e030ddbb5b0abf93d22962f4752f3646cd9',
};
const validationTemplate = 'deploy/azure-devops/templates/validate-jobs.yml';
const setupTemplate = 'deploy/azure-devops/templates/setup-steps.yml';
const unitCommand = 'bun test ./tests --shard=$(shard)/8 --reporter=junit --reporter-outfile=out/ci/unit.xml --coverage --coverage-reporter=lcov --coverage-dir=out/ci/coverage';
const bicepCommand = 'bun test ./tests/pipeline/bicep.test.ts --reporter=junit --reporter-outfile=out/ci/bicep.xml';
/** Exact direct test commands allowed alongside package scripts in the CI template. */
export const ciShellCommands = [unitCommand, bicepCommand];

function requireRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(`CI: ${message}`);
}

function same(actual: unknown, expected: unknown): boolean {
  return JSON.stringify(actual) === JSON.stringify(expected);
}

/** Selects the full gate branch without evaluating Azure template expressions. */
export function fullValidationJobs(document: PipelineNode): PipelineNode[] {
  return document?.jobs?.find((entry: PipelineNode) => entry["${{ if eq(parameters.profile, 'full') }}"])?.["${{ if eq(parameters.profile, 'full') }}"] ?? [];
}

function mappings(value: unknown, visit: (node: PipelineNode) => void): void {
  if (Array.isArray(value)) {
    value.forEach(entry => mappings(entry, visit));
    return;
  }
  if (!value || typeof value !== 'object') return;
  visit(value);
  Object.values(value).forEach(entry => mappings(entry, visit));
}

function checkGithubSetup(job: PipelineNode) {
  requireRule(job['runs-on'] === 'ubuntu-latest' && job['timeout-minutes'] === 15 && !job.needs && !job.if, 'jobs must run in parallel with a timeout');
  const steps: PipelineNode[] = job.steps;
  requireRule(
    steps.some(step => step.run === 'bun install --frozen-lockfile'),
    'frozen install is required',
  );
  requireRule(
    steps.some(step => step.uses?.startsWith('oven-sh/setup-bun@') && step.with?.['bun-version'] === '1.4.3'),
    'Bun must match the existing setup pin',
  );
  requireRule(
    steps.some(step => step.uses?.startsWith('actions/checkout@') && step.with?.['persist-credentials'] === false),
    'checkout must discard credentials',
  );
  requireRule(
    steps.some(step => step.uses?.startsWith('actions/cache@') && step.with?.path === '~/.bun/install/cache' && step.with?.key.includes("hashFiles('bun.lock')")),
    'Bun cache must use the lockfile',
  );
  requireRule(
    steps.some(step => step.uses?.startsWith('actions/upload-artifact@') && step.if === 'failure()' && step.with?.path.includes('out/ci/')),
    'failure reports must be uploaded',
  );
  for (const step of steps.filter(step => step.run)) {
    requireRule(!step.if && !step['continue-on-error'], 'test and install steps cannot be optional');
  }
}

function checkGithubBrowser(browser: PipelineNode) {
  requireRule(same(browser.strategy?.matrix?.suite, ['auth', 'connections']), 'only auth and connections belong in PR CI');
  requireRule(
    browser.steps.some((step: PipelineNode) => step.run === 'bun run ci:validate -- --step browser --suite test:${{ matrix.suite }}'),
    'browser suites must use the gate',
  );
  requireRule(
    browser.steps.some((step: PipelineNode) => step.run === 'bun x playwright install --with-deps chromium'),
    'install only Chromium and its dependencies',
  );
  const versionStep = browser.steps.find((step: PipelineNode) => step.id === 'playwright');
  requireRule(versionStep?.run.includes('@playwright/test/package.json'), 'resolve the installed Playwright version');
  requireRule(
    browser.steps.some((step: PipelineNode) => step.with?.path === '~/.cache/ms-playwright' && step.with?.key.includes('steps.playwright.outputs.version')),
    'browser cache must use the resolved version',
  );
}

function checkGithubJobs(jobs: Record<string, PipelineNode>) {
  requireRule(same(Object.keys(jobs), ['check', 'unit', 'browser', 'bicep']), 'four parallel GitHub job kinds are required');
  Object.values(jobs).forEach(checkGithubSetup);
  requireRule(
    jobs.check.steps.some((step: PipelineNode) => step.run === 'bun run check'),
    'check command is required',
  );
  requireRule(
    jobs.check.steps.some((step: PipelineNode) => step.run === 'bun run build'),
    'build command is required',
  );
  requireRule(same(jobs.unit.strategy?.matrix?.shard, [1, 2, 3, 4, 5, 6, 7, 8]), 'unit tests require eight shards');
  requireRule(
    jobs.unit.steps.some((step: PipelineNode) => step.run === unitCommand.replace('$(shard)', '${{ matrix.shard }}')),
    'unit command must publish JUnit and lcov',
  );
  checkGithubBrowser(jobs.browser);
  requireRule(
    jobs.unit.steps.some((step: PipelineNode) => step.run === 'bun x playwright install --with-deps chromium'),
    'unit browser tests need Chromium',
  );
  for (const job of [jobs.unit, jobs.bicep]) {
    requireRule(
      job.steps.some((step: PipelineNode) => step.run === 'az bicep install --version v0.49.2'),
      'Bicep must be installed wherever its tests run',
    );
  }
  requireRule(
    jobs.bicep.steps.some((step: PipelineNode) => step.run === bicepCommand),
    'compiled Bicep tests must run',
  );
}

function checkGithub(document: PipelineNode, source: string) {
  requireRule(same(document.on, { pull_request: null, push: { branches: ['main'] }, workflow_dispatch: null }), 'GitHub must validate PRs and main pushes and allow manual reruns');
  requireRule(same(document.permissions, { contents: 'read' }), 'GitHub permissions must be read-only');
  requireRule(same(document.concurrency, { group: 'ci-${{ github.workflow }}-${{ github.ref }}', 'cancel-in-progress': true }), 'GitHub concurrency must cancel superseded refs');
  requireRule(document.env?.CI === 'true' && document.env?.BICEP_CHECK_VERSION === 'false', 'CI must require Bicep without compiler update checks');
  requireRule(!/secrets\s*[.[]|AzureCLI|az (?:login|deployment)|mutation|polish:capture/i.test(source), 'CI must be credential-free and exclude heavy gates');
  mappings(document, node => {
    if (node.uses) {
      requireRule(/^[\w/-]+@[a-f0-9]{40}$/.test(node.uses), 'every action must use a full SHA');
      const [action, revision] = node.uses.split('@');
      requireRule(actionPins[action] === revision, 'actions must use the approved pins');
    }
    requireRule(!node['continue-on-error'], 'jobs cannot ignore failures');
  });
}

function checkAzureJob(job: PipelineNode) {
  requireRule(!job.condition && !job.dependsOn && !job.continueOnError && job.timeoutInMinutes === '15', 'Azure CI jobs must run in parallel');
  requireRule(
    job.steps.some((step: PipelineNode) => step.template === 'setup-steps.yml'),
    'reuse setup steps',
  );
  requireRule(
    job.steps.every((step: PipelineNode) => !step.bash || (!step.condition && !step.continueOnError)),
    'Azure test steps cannot be optional',
  );
}

function checkAzureUnit(unit: PipelineNode) {
  requireRule(
    same(
      Object.values(unit.strategy?.matrix ?? {}).map((leg: any) => leg.shard),
      [1, 2, 3, 4, 5, 6, 7, 8],
    ),
    'Azure unit tests require eight shards',
  );
  requireRule(
    unit.steps.some((step: PipelineNode) => step.parameters?.browsers === true),
    'Azure unit browser tests need Chromium',
  );
  requireRule(
    unit.steps.some((step: PipelineNode) => step.bash === unitCommand),
    'Azure unit tests need JUnit and lcov',
  );
  requireRule(
    unit.steps.some((step: PipelineNode) => step.task === 'PublishCodeCoverageResults@2' && step.condition === 'always()' && step.inputs?.summaryFileLocation === 'out/ci/coverage/lcov.info'),
    'publish lcov coverage',
  );
}

function checkAzureCommands(jobs: PipelineNode[], setup: PipelineNode) {
  jobs.forEach(checkAzureJob);
  const check = jobs.find(job => job.job === 'check')!;
  for (const command of ['bun run check', 'bun run pipeline:lint', 'bun run build']) {
    requireRule(
      check.steps.some((step: PipelineNode) => step.bash === command),
      'Azure check and build commands are required',
    );
  }
  const browser = jobs.find(job => job.job === 'browser')!;
  requireRule(same(browser.strategy?.matrix, { auth: { suite: 'test:auth' }, connections: { suite: 'test:connections' } }), 'Azure PR browsers must be auth and connections');
  requireRule(
    browser.steps.some((step: PipelineNode) => step.bash === 'bun run ci:validate -- --step browser --suite $(suite)'),
    'Azure browser suites must use the gate',
  );
  requireRule(
    browser.steps.some((step: PipelineNode) => step.task === 'PublishPipelineArtifact@1' && step.condition === 'failed()' && step.inputs?.targetPath === 'out/ci'),
    'Azure browser failure traces must be published',
  );
  const unit = jobs.find(job => job.job === 'unit')!;
  checkAzureUnit(unit);
  for (const name of ['unit', 'browser', 'bicep']) {
    const job = jobs.find(job => job.job === name)!;
    requireRule(
      job.steps.some(
        (step: PipelineNode) => step.task === 'PublishTestResults@2' && step.condition === 'always()' && step.inputs?.testResultsFormat === 'JUnit' && step.inputs?.failTaskOnFailedTests === true,
      ),
      'publish JUnit results',
    );
  }
  const bicep = jobs.find(job => job.job === 'bicep')!;
  requireRule(
    bicep.steps.some((step: PipelineNode) => step.bash === bicepCommand),
    'Azure must run compiled Bicep tests',
  );
  for (const job of [unit, bicep])
    requireRule(
      job.steps.some((step: PipelineNode) => step.parameters?.bicep === true),
      'Azure must install Bicep before its tests',
    );
  requireRule(
    setup.steps.some((step: PipelineNode) => step.bash === 'az bicep install --version v0.49.2'),
    'setup must pin Bicep',
  );
}

function checkAzure(document: PipelineNode, template: PipelineNode, setup: PipelineNode) {
  requireRule(same(document.trigger, { branches: { include: ['main'] } }) && same(document.pr, { branches: { include: ['main'] } }), 'Azure CI must validate PRs and main');
  requireRule(document.pool?.["${{ if ne(parameters.agentPool, '') }}"]?.name === '${{ parameters.agentPool }}', 'reuse the configured agent pool');
  requireRule(same(document.variables, { CI: 'true', BICEP_CHECK_VERSION: 'false' }), 'Azure CI must require the compiler without update checks');
  requireRule(same(document.jobs, [{ template: validationTemplate, parameters: { profile: 'ci' } }]), 'Azure CI must reuse validation jobs');
  requireRule(same(template.parameters, [{ name: 'profile', type: 'string', default: 'full', values: ['full', 'ci'] }]), 'validation profiles must be explicit');
  requireRule(
    same(
      template.jobs.map((branch: PipelineNode) => Object.keys(branch)),
      [["${{ if eq(parameters.profile, 'full') }}"], ["${{ if eq(parameters.profile, 'ci') }}"]],
    ),
    'validation profiles must be exclusive',
  );
  const jobs: PipelineNode[] = template.jobs.find((entry: PipelineNode) => entry["${{ if eq(parameters.profile, 'ci') }}"])?.["${{ if eq(parameters.profile, 'ci') }}"] ?? [];
  requireRule(
    same(
      jobs.map(job => job.job),
      ['check', 'unit', 'browser', 'bicep'],
    ),
    'Azure CI needs four job kinds',
  );
  checkAzureCommands(jobs, setup);
}

/** Validates the short CI definitions offline before the delivery-specific rules run. */
export function checkContinuousIntegration(files: Record<string, string>): void {
  const source = files['.github/workflows/ci.yml'];
  requireRule(source, 'GitHub workflow is required');
  const github = parse(source);
  // Root permissions are checked separately so nested overrides cannot widen them.
  const nested = { ...github };
  delete nested.permissions;
  checkGithub(github, source);
  mappings(nested, node => requireRule(!node.permissions, 'nested permissions are forbidden'));
  checkGithubJobs(github.jobs);
  const azure = parse(files['azure-pipelines-ci.yml']);
  checkAzure(azure, parse(files[validationTemplate]), parse(files[setupTemplate]));
  requireRule(!/\$\(.*(?:SECRET|TOKEN|PASSWORD).*\)|azureSubscription|group:/i.test(files['azure-pipelines-ci.yml']), 'Azure CI cannot use credentials');
}

/** Adds only the coverage task missing from the pinned Azure schema snapshot. */
export function coverageSchema(schema: object): object {
  const extended = structuredClone(schema) as PipelineNode;
  extended.definitions.task.anyOf.push({
    type: 'object',
    properties: {
      task: { const: 'PublishCodeCoverageResults@2' },
      condition: { type: 'string' },
      inputs: {
        type: 'object',
        properties: {
          summaryFileLocation: { type: 'string' },
          pathToSources: { type: 'string' },
          failIfCoverageEmpty: { type: 'boolean' },
        },
        required: ['summaryFileLocation'],
        additionalProperties: false,
      },
    },
    required: ['task', 'inputs'],
    additionalProperties: false,
  });
  return extended;
}
