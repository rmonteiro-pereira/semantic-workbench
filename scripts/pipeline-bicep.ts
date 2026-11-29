import type { PipelineNode } from './pipeline-lint';

/** Keeps infrastructure credentials limited to PR previews and protected branch deployments. */
export function checkInfrastructure(pipeline: PipelineNode): void {
  const stage = pipeline.stages.find((entry: PipelineNode) => entry.stage === 'Infrastructure');
  const branchGate = "and(succeeded(), or(eq(variables['Build.SourceBranch'], 'refs/heads/main'), startsWith(variables['Build.SourceBranch'], 'refs/tags/v')))";
  const previewGate = "and(succeeded(), eq(variables['Build.Reason'], 'PullRequest'))";
  const stageGate =
    "and(succeeded(), or(eq(variables['Build.Reason'], 'PullRequest'), eq(variables['Build.SourceBranch'], 'refs/heads/main'), startsWith(variables['Build.SourceBranch'], 'refs/tags/v')))";
  if (stage?.dependsOn !== 'Image' || stage.condition !== stageGate || stage.jobs?.length !== 1 || !stage.jobs[0].deployment) {
    throw Error('Infrastructure requires a protected deployment after Image');
  }
  const steps = stage.jobs[0].strategy?.runOnce?.deploy?.steps ?? [];
  if (steps[0]?.parameters?.production !== true) {
    throw Error('Infrastructure must install production dependencies only');
  }
  const commands = steps.filter((step: PipelineNode) => step.task === 'AzureCLI@2');
  if (steps.length !== 3 || commands.length !== 2) {
    throw Error('Infrastructure requires exactly preview and deploy operations');
  }
  for (const [index, operation] of ['what-if', 'deploy'].entries()) {
    const step = commands[index];
    const condition = operation === 'what-if' ? previewGate : branchGate;
    if (
      step.condition !== condition ||
      step.inputs?.azureSubscription !== '${{ parameters.deployServiceConnection }}' ||
      step.inputs?.inlineScript !== `bun run infra:azure -- ${operation}` ||
      step.env?.BICEP_PARAMETERS !== '${{ parameters.bicepParameters }}'
    ) {
      throw Error(`Infrastructure ${operation} must retain its branch gate, connection and parameters`);
    }
  }
}
