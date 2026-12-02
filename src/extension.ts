import * as vscode from 'vscode';
import { ProjectCommands } from './commands/projectCommands';
import { DotnetProcessService } from './services/dotnetProcessService';
import { ProjectDiscoveryService } from './services/projectDiscovery';
import { ProjectTreeProvider } from './views/projectTreeProvider';

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel('.NET Tools');
  const discovery = new ProjectDiscoveryService();
  const tree = new ProjectTreeProvider(discovery);
  const processes = new DotnetProcessService(output);
  const treeView = vscode.window.createTreeView('dotnetTools.projects', {
    treeDataProvider: tree,
  });

  context.subscriptions.push(
    output,
    treeView,
    { dispose: () => processes.dispose() },
  );
  new ProjectCommands(tree, processes, output).register(context);

  void tree.refresh().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    output.appendLine(`Initial project discovery failed: ${message}`);
    void vscode.window.showErrorMessage(`Could not discover .NET projects: ${message}`);
  });
}

export function deactivate(): void {}
