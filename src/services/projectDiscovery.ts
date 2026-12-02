import * as path from 'node:path';
import * as vscode from 'vscode';

export type DotnetProjectKind = 'project' | 'solution';

export interface DotnetProject {
  readonly uri: vscode.Uri;
  readonly name: string;
  readonly relativePath: string;
  readonly kind: DotnetProjectKind;
}

const excludedFiles = '**/{bin,obj,node_modules,.git}/**';

export class ProjectDiscoveryService {
  async discover(): Promise<DotnetProject[]> {
    if (!vscode.workspace.workspaceFolders?.length) {
      return [];
    }

    const [projectFiles, solutionFiles, solutionXFiles] = await Promise.all([
      vscode.workspace.findFiles('**/*.csproj', excludedFiles, 1000),
      vscode.workspace.findFiles('**/*.sln', excludedFiles, 1000),
      vscode.workspace.findFiles('**/*.slnx', excludedFiles, 1000),
    ]);

    const uniqueFiles = new Map<string, { uri: vscode.Uri; kind: DotnetProjectKind }>();
    for (const uri of projectFiles) {
      uniqueFiles.set(uri.toString(), { uri, kind: 'project' });
    }
    for (const uri of [...solutionFiles, ...solutionXFiles]) {
      uniqueFiles.set(uri.toString(), { uri, kind: 'solution' });
    }

    return [...uniqueFiles.values()]
      .map(({ uri, kind }) => ({
        uri,
        kind,
        name: path.basename(uri.fsPath).replace(/\.(?:csproj|slnx?)$/i, ''),
        relativePath: vscode.workspace.asRelativePath(uri, false),
      }))
      .sort((left, right) => left.relativePath.localeCompare(right.relativePath));
  }
}
