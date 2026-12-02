import * as path from 'node:path';
import * as vscode from 'vscode';
import type { DotnetProject, DotnetProjectKind } from '../services/projectDiscovery';
import { ProjectDiscoveryService } from '../services/projectDiscovery';

export type ProjectStatus = 'idle' | 'running' | 'succeeded' | 'failed';

export class ProjectTreeItem extends vscode.TreeItem {
  constructor(readonly project: DotnetProject) {
    super(project.name, vscode.TreeItemCollapsibleState.None);
    this.contextValue = project.kind === 'project' ? 'dotnetProject' : 'dotnetSolution';
    this.description = project.relativePath;
    this.tooltip = `${project.relativePath} (${project.kind})`;
  }
}

export class ProjectTreeProvider implements vscode.TreeDataProvider<ProjectTreeItem> {
  private readonly onDidChangeEmitter = new vscode.EventEmitter<
    ProjectTreeItem | undefined | null | void
  >();
  readonly onDidChangeTreeData = this.onDidChangeEmitter.event;
  private items: ProjectTreeItem[] = [];
  private readonly statuses = new Map<string, ProjectStatus>();

  constructor(private readonly discovery: ProjectDiscoveryService) {}

  async refresh(): Promise<void> {
    const projects = await this.discovery.discover();
    const nextPaths = new Set(projects.map((project) => projectKey(project.uri.fsPath)));
    for (const key of this.statuses.keys()) {
      if (!nextPaths.has(key)) {
        this.statuses.delete(key);
      }
    }
    this.items = projects.map((project) => new ProjectTreeItem(project));
    this.onDidChangeEmitter.fire();
  }

  getTreeItem(item: ProjectTreeItem): vscode.TreeItem {
    const status = this.getStatus(item.project.uri.fsPath);
    item.description =
      status === 'idle' ? item.project.relativePath : `${item.project.relativePath} · ${status}`;
    item.iconPath = new vscode.ThemeIcon(iconForStatus(status, item.project.kind));
    return item;
  }

  getChildren(_item?: ProjectTreeItem): ProjectTreeItem[] {
    return this.items;
  }

  getProjects(kind?: DotnetProjectKind): ProjectTreeItem[] {
    return kind ? this.items.filter((item) => item.project.kind === kind) : [...this.items];
  }

  getStatus(projectPath: string): ProjectStatus {
    return this.statuses.get(projectKey(projectPath)) ?? 'idle';
  }

  setStatus(projectPath: string, status: ProjectStatus): void {
    this.statuses.set(projectKey(projectPath), status);
    this.onDidChangeEmitter.fire();
  }
}

function projectKey(projectPath: string): string {
  return path.resolve(projectPath);
}

function iconForStatus(status: ProjectStatus, kind: DotnetProjectKind): string {
  switch (status) {
    case 'running':
      return 'sync~spin';
    case 'succeeded':
      return 'check';
    case 'failed':
      return 'error';
    case 'idle':
      return kind === 'solution' ? 'file-code' : 'project';
  }
}
