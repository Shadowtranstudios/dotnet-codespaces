import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { ChildProcess, spawn } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import type { DotnetProject } from '../src/services/projectDiscovery';
import { DotnetProcessService, type OutputSink } from '../src/services/dotnetProcessService';

interface TestChild extends ChildProcess {
  readonly stdout: PassThrough;
  readonly stderr: PassThrough;
  kill: ReturnType<typeof vi.fn>;
}

function createChild(): TestChild {
  const child = new EventEmitter() as unknown as TestChild;
  Object.assign(child, {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    kill: vi.fn(() => true),
  });
  return child;
}

function createOutput(): OutputSink & { readonly text: string[] } {
  const text: string[] = [];
  return {
    text,
    append: (value) => text.push(value),
    appendLine: (value) => text.push(`${value}\n`),
  };
}

const project: DotnetProject = {
  uri: { fsPath: '/workspace/Sample/Sample.csproj' } as DotnetProject['uri'],
  name: 'Sample',
  relativePath: 'Sample/Sample.csproj',
  kind: 'project',
};

describe('DotnetProcessService', () => {
  it('executes dotnet without a shell and streams output', async () => {
    const child = createChild();
    const spawnMock = vi.fn(() => child);
    const output = createOutput();
    const service = new DotnetProcessService(output, spawnMock as unknown as typeof spawn);

    const resultPromise = service.execute(project, ['build', project.uri.fsPath], 'build');
    child.stdout.write('build output');
    child.stderr.write('warning output');
    child.emit('close', 0, null);

    const result = await resultPromise;
    expect(spawnMock).toHaveBeenCalledWith(
      'dotnet',
      ['build', project.uri.fsPath],
      expect.objectContaining({
        cwd: '/workspace/Sample',
        shell: false,
        windowsHide: true,
      }),
    );
    expect(output.text.join('')).toContain('build output');
    expect(output.text.join('')).toContain('warning output');
    expect(result.exitCode).toBe(0);
  });

  it('reports process startup errors', async () => {
    const child = createChild();
    const output = createOutput();
    const service = new DotnetProcessService(
      output,
      vi.fn(() => child) as unknown as typeof spawn,
    );
    const resultPromise = service.execute(project, ['test', project.uri.fsPath], 'test');
    const error = Object.assign(new Error('dotnet was not found'), { code: 'ENOENT' });
    child.emit('error', error);

    const result = await resultPromise;
    expect(result.error).toBe(error);
    expect(output.text.join('')).toContain('dotnet was not found');
  });

  it('tracks and stops streaming processes', () => {
    const child = createChild();
    const output = createOutput();
    const service = new DotnetProcessService(
      output,
      vi.fn(() => child) as unknown as typeof spawn,
    );
    const onExit = vi.fn();

    service.start(project, ['watch', '--project', project.uri.fsPath, 'run'], 'watch', onExit);
    expect(service.isRunning(project.uri.fsPath)).toBe(true);
    expect(service.stop(project.uri.fsPath)).toBe(true);
    child.emit('close', null, 'SIGTERM');

    expect(child.kill).toHaveBeenCalledOnce();
    expect(service.isRunning(project.uri.fsPath)).toBe(false);
    expect(onExit).toHaveBeenCalledWith(
      expect.objectContaining({ exitCode: null, signal: 'SIGTERM', stopped: true }),
    );
  });
});
