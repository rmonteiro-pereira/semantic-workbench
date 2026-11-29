import { expect, test } from 'bun:test';
import { parse, stringify } from 'yaml';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkContinuousIntegration } from '../../scripts/pipeline-ci';
import { readPipelineInput, lintPipeline } from '../../scripts/pipeline-lint';
import { buildPlan } from '../../scripts/pipeline-dry-run';
import { readSampleVariables } from '../../scripts/pipeline-lint';

const workflow = '.github/workflows/ci.yml';
const azure = 'azure-pipelines-ci.yml';
const template = 'deploy/azure-devops/templates/validate-jobs.yml';
const setup = 'deploy/azure-devops/templates/setup-steps.yml';
const ciBranch = "${{ if eq(parameters.profile, 'ci') }}";

test('both CI definitions pass offline schema and policy checks', () => {
  const input = readPipelineInput();
  const schema = JSON.parse(readFileSync('deploy/azure-devops/schema/service-schema.json', 'utf8'));
  expect(() => lintPipeline(input, schema)).not.toThrow();
});

type BrokenCopy = { name: string; file: string; breakDocument: (document: any) => void };
const brokenCopies: BrokenCopy[] = [
  { name: 'approved action revision', file: workflow, breakDocument: document => (document.jobs.check.steps[0].uses = 'actions/checkout@' + 'a'.repeat(40)) },
  { name: 'Azure compiler requirement', file: azure, breakDocument: document => (document.variables.CI = 'false') },
  { name: 'Azure check command', file: template, breakDocument: document => (document.jobs[1][ciBranch][0].steps[1].bash = 'bun run lint') },
  { name: 'Azure browser suite scope', file: template, breakDocument: document => delete document.jobs[1][ciBranch][2].strategy.matrix.connections },
  { name: 'Azure browser gate', file: template, breakDocument: document => (document.jobs[1][ciBranch][2].steps[1].bash = 'bun run test:auth') },
  { name: 'Azure failure traces', file: template, breakDocument: document => (document.jobs[1][ciBranch][2].steps[3].condition = 'succeeded()') },
  { name: 'Azure unit Chromium', file: template, breakDocument: document => (document.jobs[1][ciBranch][1].steps[0].parameters.browsers = false) },
  { name: 'Azure exclusive profiles', file: template, breakDocument: document => document.jobs.push({ job: 'duplicate' }) },
  { name: 'Azure profile default', file: template, breakDocument: document => (document.parameters[0].default = 'ci') },

  { name: 'PR trigger', file: workflow, breakDocument: document => delete document.on.pull_request },
  { name: 'main push trigger', file: workflow, breakDocument: document => (document.on.push.branches = ['other']) },
  { name: 'manual rerun', file: workflow, breakDocument: document => delete document.on.workflow_dispatch },
  { name: 'read-only permissions', file: workflow, breakDocument: document => (document.permissions.contents = 'write') },
  { name: 'nested permissions', file: workflow, breakDocument: document => (document.jobs.unit.permissions = { contents: 'write' }) },
  { name: 'ref concurrency', file: workflow, breakDocument: document => (document.concurrency.group = 'shared') },
  { name: 'cancel superseded', file: workflow, breakDocument: document => (document.concurrency['cancel-in-progress'] = false) },
  { name: 'SHA pin', file: workflow, breakDocument: document => (document.jobs.check.steps[0].uses = 'actions/checkout@v7') },
  { name: 'frozen lockfile', file: workflow, breakDocument: document => (document.jobs.check.steps[3].run = 'bun install') },
  { name: 'Bun version', file: workflow, breakDocument: document => (document.jobs.check.steps[1].with['bun-version'] = 'latest') },
  { name: 'discard checkout credentials', file: workflow, breakDocument: document => (document.jobs.check.steps[0].with['persist-credentials'] = true) },
  { name: 'Bun cache key', file: workflow, breakDocument: document => (document.jobs.check.steps[2].with.key = 'bun') },
  { name: 'failure reports', file: workflow, breakDocument: document => (document.jobs.check.steps.at(-1).if = 'success()') },
  { name: 'check command', file: workflow, breakDocument: document => (document.jobs.check.steps = document.jobs.check.steps.filter((step: any) => step.run !== 'bun run check')) },
  { name: 'build command', file: workflow, breakDocument: document => (document.jobs.check.steps = document.jobs.check.steps.filter((step: any) => step.run !== 'bun run build')) },
  { name: 'parallel jobs', file: workflow, breakDocument: document => (document.jobs.unit.needs = 'check') },
  { name: 'unit shards', file: workflow, breakDocument: document => document.jobs.unit.strategy.matrix.shard.pop() },
  { name: 'unit JUnit and coverage', file: workflow, breakDocument: document => (document.jobs.unit.steps.at(-2).run = 'bun test ./tests') },
  { name: 'browser suite scope', file: workflow, breakDocument: document => document.jobs.browser.strategy.matrix.suite.push('ui') },
  { name: 'browser gate', file: workflow, breakDocument: document => (document.jobs.browser.steps.at(-2).run = 'bun run test:auth') },
  { name: 'Chromium dependencies', file: workflow, breakDocument: document => (document.jobs.browser.steps.at(-3).run = 'bun x playwright install') },
  { name: 'resolved browser version', file: workflow, breakDocument: document => (document.jobs.browser.steps[5].run = 'echo version=latest') },
  { name: 'browser cache key', file: workflow, breakDocument: document => (document.jobs.browser.steps[6].with.key = 'playwright') },
  { name: 'Bicep install pin', file: workflow, breakDocument: document => (document.jobs.bicep.steps[5].run = 'az bicep install') },
  { name: 'Bicep test command', file: workflow, breakDocument: document => (document.jobs.bicep.steps[6].run = 'echo skipped') },
  { name: 'Bicep CI requirement', file: workflow, breakDocument: document => (document.env.CI = 'false') },
  { name: 'Bicep optional step', file: workflow, breakDocument: document => (document.jobs.bicep.steps[6].if = 'false') },
  { name: 'ignored Bicep failure', file: workflow, breakDocument: document => (document.jobs.bicep.steps[6]['continue-on-error'] = true) },
  { name: 'secret reference', file: workflow, breakDocument: document => (document.env.KEY = '${{ secrets.KEY }}') },
  { name: 'heavy suite', file: workflow, breakDocument: document => (document.jobs.check.steps[5].run = 'bun run test:mutation') },
  { name: 'Azure PR trigger', file: azure, breakDocument: document => (document.pr = 'none') },
  { name: 'Azure main trigger', file: azure, breakDocument: document => (document.trigger = 'none') },
  { name: 'Azure pool', file: azure, breakDocument: document => (document.pool = { vmImage: 'windows-latest' }) },
  { name: 'Azure template reuse', file: azure, breakDocument: document => (document.jobs[0].template = 'copy.yml') },
  { name: 'Azure CI profile', file: azure, breakDocument: document => (document.jobs[0].parameters.profile = 'full') },
  { name: 'Azure credentials', file: azure, breakDocument: document => (document.variables = [{ group: 'credentials' }]) },
  { name: 'Azure four jobs', file: template, breakDocument: document => document.jobs[1][ciBranch].pop() },
  { name: 'Azure setup reuse', file: template, breakDocument: document => (document.jobs[1][ciBranch][0].steps[0].template = 'copy.yml') },
  { name: 'Azure optional tests', file: template, breakDocument: document => (document.jobs[1][ciBranch][1].steps[1].condition = 'false') },
  { name: 'Azure unit shards', file: template, breakDocument: document => delete document.jobs[1][ciBranch][1].strategy.matrix.shard8 },
  { name: 'Azure JUnit command', file: template, breakDocument: document => (document.jobs[1][ciBranch][1].steps[1].bash = 'bun test ./tests') },
  { name: 'Azure JUnit publisher', file: template, breakDocument: document => (document.jobs[1][ciBranch][1].steps[2].task = 'PublishTestResults@1') },
  { name: 'Azure lcov publisher', file: template, breakDocument: document => (document.jobs[1][ciBranch][1].steps[3].inputs.summaryFileLocation = 'missing.xml') },
  { name: 'Azure Bicep command', file: template, breakDocument: document => (document.jobs[1][ciBranch][3].steps[1].bash = 'echo skipped') },
  { name: 'Azure Bicep prerequisite', file: template, breakDocument: document => (document.jobs[1][ciBranch][3].steps[0].parameters.bicep = false) },
  { name: 'Azure Bicep installer', file: setup, breakDocument: document => (document.steps.at(-2).bash = 'az bicep install') },
];

for (const fixture of brokenCopies) {
  test(`rejects broken copy: ${fixture.name}`, () => {
    const files = readPipelineInput().files;
    expect(() => checkContinuousIntegration(files)).not.toThrow();
    const document = parse(files[fixture.file]);
    const before = stringify(document);
    fixture.breakDocument(document);
    expect(stringify(document)).not.toBe(before);
    files[fixture.file] = stringify(document);
    expect(() => checkContinuousIntegration(files)).toThrow('CI:');
  });
}

test('delivery skips duplicate PR validation and retains what-if and main validation', () => {
  const documents = lintPipeline(readPipelineInput(), JSON.parse(readFileSync('deploy/azure-devops/schema/service-schema.json', 'utf8')));
  const pr = buildPlan(documents, readSampleVariables(), 'pr');
  expect(pr.filter(step => step.stage === 'Validate').every(step => !step.enabled)).toBe(true);
  expect(pr.some(step => step.enabled && step.command === 'bun run infra:azure -- what-if')).toBe(true);
  const main = buildPlan(documents, readSampleVariables(), 'main');
  expect(main.filter(step => step.stage === 'Validate' && step.kind === 'local').every(step => step.enabled)).toBe(true);
  expect(main.some(step => step.enabled && step.command === 'bun run infra:azure -- deploy')).toBe(true);
});

test('Bicep tests fail in CI when the compiler is unavailable', () => {
  // The Bicep tests also look in ~/.azure/bin, so an empty home hides a compiler installed there.
  const emptyHome = mkdtempSync(join(tmpdir(), 'no-bicep-home-'));
  try {
    const result = spawnSync(process.execPath, ['test', './tests/pipeline/bicep.test.ts'], {
      env: { ...process.env, CI: 'true', PATH: '/nonexistent', HOME: emptyHome },
      encoding: 'utf8',
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Bicep CLI unavailable');
  } finally {
    rmSync(emptyHome, { recursive: true, force: true });
  }
  // A whole child test run can take longer than the default 5 s while other suites run in parallel.
}, 30_000);
