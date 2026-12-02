export type DotnetOperation = 'build' | 'test' | 'run' | 'watch';

export function getDotnetArguments(operation: DotnetOperation, projectPath: string): string[] {
  switch (operation) {
    case 'build':
      return ['build', projectPath];
    case 'test':
      return ['test', projectPath];
    case 'run':
      return ['run', '--project', projectPath];
    case 'watch':
      return ['watch', '--project', projectPath, 'run'];
  }
}
