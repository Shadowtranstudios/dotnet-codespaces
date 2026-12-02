import { describe, expect, it } from 'vitest';
import { getDotnetArguments } from '../src/services/dotnetArguments';

describe('getDotnetArguments', () => {
  const projectPath = '/workspace/My App/My App.csproj';

  it('builds a project', () => {
    expect(getDotnetArguments('build', projectPath)).toEqual(['build', projectPath]);
  });

  it('tests a project', () => {
    expect(getDotnetArguments('test', projectPath)).toEqual(['test', projectPath]);
  });

  it('runs a project explicitly', () => {
    expect(getDotnetArguments('run', projectPath)).toEqual([
      'run',
      '--project',
      projectPath,
    ]);
  });

  it('watches a project and runs it', () => {
    expect(getDotnetArguments('watch', projectPath)).toEqual([
      'watch',
      '--project',
      projectPath,
      'run',
    ]);
  });
});
