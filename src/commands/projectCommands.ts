import * as vscode from 'vscode';
import { getDotnetArguments, type DotnetOperation } from '../services/dotnetArguments';
import {
  DotnetProcessService,
  type OutputSink,
  type ProcessResult,
} from '../services/dotnetProcessService';
import type { DotnetProject } from '../services/projectDiscovery';
import { ProjectTreeItem, ProjectTreeProvider } from '../views/projectTreeProvider';

export class ProjectCommands {
  constructor(
    private readonly tree: ProjectTreeProvider,
    private readonly processes: DotnetProcessService,
    private readonly output: OutputSink,
  ) {}

  register(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
      vscode.commands.registerCommand('dotnetTools.refreshProjects', () => this.refresh()),
      vscode.commands.registerCommand('dotnetTools.build', (target?: ProjectTreeItem) =>
        this.executeFinite('build', target),
      ),
      vscode.commands.registerCommand('dotnetTools.test', (target?: ProjectTreeItem) =>
        this.executeFinite('test', target),
      ),
      vscode.commands.registerCommand('dotnetTools.run', (target?: ProjectTreeItem) =>
        this.startLongRunning('run', target),
      ),
      vscode.commands.registerCommand('dotnetTools.watch', (target?: ProjectTreeItem) =>
        this.startLongRunning('watch', target),
      ),
      vscode.commands.registerCommand('dotnetTools.stop', (target?: ProjectTreeItem) =>
        this.stop(target),
      ),
    );
  }

  private async refresh(): Promise<void> {
    try {
      await this.tree.refresh();
      const count = this.tree.getProjects().length;
      this.output.appendLine(`Discovered ${count} .NET project or solution file(s).`);
      void vscode.window.showInformationMessage(
        count === 0
          ? 'No .NET projects or solutions found in the workspace.'
          : `Found ${count} .NET project or solution file(s).`,
      );
    } catch (error) {
      const message = errorMessage(error);
      this.output.appendLine(`Project discovery failed: ${message}`);
      void vscode.window.showErrorMessage(`Could not discover .NET projects: ${message}`);
    }
  }

  private async executeFinite(
    operation: Extract<DotnetOperation, 'build' | 'test'>,
    target?: ProjectTreeItem,
  ): Promise<void> {
    const item = await this.selectProject(target);
    if (!item) {
      return;
    }

    const project = item.project;
    this.outputChannelShow();
    this.tree.setStatus(project.uri.fsPath, 'running');
    const result = await this.processes.execute(
      project,
      getDotnetArguments(operation, project.uri.fsPath),
      operation,
    );
    this.reportResult(operation, project, result);
  }

  private async startLongRunning(
    operation: Extract<DotnetOperation, 'run' | 'watch'>,
    target?: ProjectTreeItem,
  ): Promise<void> {
    const item = await this.selectProject(target, 'project');
    if (!item) {
      return;
    }

    const project = item.project;
    if (this.processes.isRunning(project.uri.fsPath)) {
      void vscode.window.showInformationMessage(
        `${project.name} already has a running process. Use Stop Project Process first.`,
      );
      return;
    }

    this.outputChannelShow();
    this.tree.setStatus(project.uri.fsPath, 'running');
    this.processes.start(
      project,
      getDotnetArguments(operation, project.uri.fsPath),
      operation,
      (result) => this.reportResult(operation, project, result),
    );
  }

  private async stop(target?: ProjectTreeItem): Promise<void> {
    const item = await this.selectRunningProject(target);
    if (!item) {
      return;
    }

    const stopped = this.processes.stop(item.project.uri.fsPath);
    if (stopped) {
      this.output.appendLine(`Stopping process for ${item.project.name}...`);
    } else {
      void vscode.window.showInformationMessage(`No running process found for ${item.project.name}.`);
    }
  }

  private async selectProject(
    target?: ProjectTreeItem,
    kind?: DotnetProject['kind'],
  ): Promise<ProjectTreeItem | undefined> {
    if (target) {
      if (kind && target.project.kind !== kind) {
        void vscode.window.showErrorMessage('Run and watch require a .csproj project.');
        return undefined;
      }
      return target;
    }

    const items = this.tree.getProjects(kind);
    if (items.length === 0) {
      void vscode.window.showInformationMessage(
        kind === 'project'
          ? 'No .csproj projects were found. Refresh the .NET Projects view and select a project.'
          : 'No .NET projects or solutions were found. Refresh the .NET Projects view first.',
      );
      return undefined;
    }
    if (items.length === 1) {
      return items[0];
    }

    const selected = await vscode.window.showQuickPick(
      items.map((item) => ({
        label: item.project.name,
        description: item.project.relativePath,
        detail: item.project.kind === 'solution' ? 'Solution' : 'Project',
        item,
      })),
      { placeHolder: 'Select a .NET project or solution' },
    );
    return selected?.item;
  }

  private async selectRunningProject(target?: ProjectTreeItem): Promise<ProjectTreeItem | undefined> {
    if (target) {
      return target;
    }

    const runningPaths = new Set(this.processes.getRunningPaths());
    const items = this.tree
      .getProjects()
      .filter((item) => runningPaths.has(item.project.uri.fsPath));
    if (items.length === 0) {
      void vscode.window.showInformationMessage('There are no .NET processes running.');
      return undefined;
    }
    if (items.length === 1) {
      return items[0];
    }

    const selected = await vscode.window.showQuickPick(
      items.map((item) => ({
        label: item.project.name,
        description: item.project.relativePath,
        item,
      })),
      { placeHolder: 'Select a running .NET process to stop' },
    );
    return selected?.item;
  }

  private reportResult(
    operation: DotnetOperation,
    project: DotnetProject,
    result: ProcessResult,
  ): void {
    if (result.stopped) {
      this.tree.setStatus(project.uri.fsPath, 'idle');
      this.output.appendLine(`${operation} process stopped for ${project.name}.`);
      return;
    }

    if (!result.error && result.exitCode === 0) {
      this.tree.setStatus(project.uri.fsPath, 'succeeded');
      this.output.appendLine(`${operation} completed successfully for ${project.name}.`);
      return;
    }

    this.tree.setStatus(project.uri.fsPath, 'failed');
    const message = result.error
      ? isMissingDotnet(result.error)
        ? 'Could not start dotnet. Install the .NET SDK and ensure dotnet is available on PATH.'
        : `${operation} could not start: ${result.error.message}`
      : `${operation} failed for ${project.name} with exit code ${String(result.exitCode)}. See the .NET Tools output for details.`;
    this.output.appendLine(message);
    void vscode.window.showErrorMessage(message);
  }

  private outputChannelShow(): void {
    if ('show' in this.output && typeof this.output.show === 'function') {
      this.output.show(true);
    }
  }
}

function isMissingDotnet(error: Error): boolean {
  return 'code' in error && error.code === 'ENOENT';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
