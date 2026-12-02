import { spawn, type ChildProcess } from 'node:child_process';
import * as path from 'node:path';
import type { DotnetProject } from './projectDiscovery';

export interface OutputSink {
  append(value: string): void;
  appendLine(value: string): void;
}

export interface ProcessResult {
  readonly exitCode: number | null;
  readonly signal?: NodeJS.Signals | null;
  readonly error?: Error;
  readonly stopped?: boolean;
}

interface ActiveProcess {
  readonly child: ChildProcess;
  stopRequested: boolean;
}

export class DotnetProcessService {
  private readonly activeProcesses = new Map<string, ActiveProcess>();

  constructor(
    private readonly output: OutputSink,
    private readonly spawnProcess: typeof spawn = spawn,
  ) {}

  execute(project: DotnetProject, args: string[], label: string): Promise<ProcessResult> {
    this.writeCommand(label, args, project);

    return new Promise((resolve) => {
      let child: ChildProcess;
      try {
        child = this.spawnDotnet(args, project);
      } catch (error) {
        const processError = toError(error);
        this.writeProcessError(processError);
        resolve({ exitCode: null, error: processError });
        return;
      }

      let finished = false;
      const finish = (result: ProcessResult): void => {
        if (finished) {
          return;
        }
        finished = true;
        resolve(result);
      };

      this.forwardOutput(child);
      child.once('error', (error: Error) => {
        this.writeProcessError(error);
        finish({ exitCode: null, error });
      });
      child.once('close', (exitCode, signal) => {
        finish({ exitCode, signal });
      });
    });
  }

  start(
    project: DotnetProject,
    args: string[],
    label: string,
    onExit: (result: ProcessResult) => void,
  ): void {
    const key = processKey(project.uri.fsPath);
    if (this.activeProcesses.has(key)) {
      throw new Error(`A process is already running for ${project.name}.`);
    }

    this.writeCommand(label, args, project);
    let child: ChildProcess;
    try {
      child = this.spawnDotnet(args, project);
    } catch (error) {
      const processError = toError(error);
      this.writeProcessError(processError);
      onExit({ exitCode: null, error: processError });
      return;
    }

    const active: ActiveProcess = { child, stopRequested: false };
    this.activeProcesses.set(key, active);
    let finished = false;
    const finish = (result: ProcessResult): void => {
      if (finished) {
        return;
      }
      finished = true;
      if (this.activeProcesses.get(key) === active) {
        this.activeProcesses.delete(key);
      }
      onExit({ ...result, stopped: active.stopRequested });
    };

    this.forwardOutput(child);
    child.once('error', (error: Error) => {
      this.writeProcessError(error);
      finish({ exitCode: null, error });
    });
    child.once('close', (exitCode, signal) => {
      finish({ exitCode, signal });
    });
  }

  isRunning(projectPath: string): boolean {
    return this.activeProcesses.has(processKey(projectPath));
  }

  getRunningPaths(): string[] {
    return [...this.activeProcesses.keys()];
  }

  stop(projectPath: string): boolean {
    const active = this.activeProcesses.get(processKey(projectPath));
    if (!active) {
      return false;
    }

    active.stopRequested = true;
    try {
      return active.child.kill();
    } catch (error) {
      this.output.appendLine(`Could not stop process: ${toError(error).message}`);
      return false;
    }
  }

  dispose(): void {
    for (const projectPath of this.getRunningPaths()) {
      this.stop(projectPath);
    }
  }

  private spawnDotnet(args: string[], project: DotnetProject): ChildProcess {
    return this.spawnProcess('dotnet', args, {
      cwd: path.dirname(project.uri.fsPath),
      shell: false,
      windowsHide: true,
    });
  }

  private forwardOutput(child: ChildProcess): void {
    child.stdout?.on('data', (chunk: Buffer | string) => {
      this.output.append(chunk.toString());
    });
    child.stderr?.on('data', (chunk: Buffer | string) => {
      this.output.append(chunk.toString());
    });
  }

  private writeCommand(label: string, args: string[], project: DotnetProject): void {
    this.output.appendLine('');
    this.output.appendLine(`[${label}] dotnet ${args.map(quoteArgument).join(' ')}`);
    this.output.appendLine(`[${project.relativePath}]`);
  }

  private writeProcessError(error: Error): void {
    this.output.appendLine(`Process error: ${error.message}`);
  }
}

function processKey(projectPath: string): string {
  return path.resolve(projectPath);
}

function quoteArgument(argument: string): string {
  return /\s/.test(argument) ? `"${argument.replaceAll('"', '\\"')}"` : argument;
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
