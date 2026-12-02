const esbuild = require('esbuild');

const watch = process.argv.includes('--watch');

const options = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  external: ['vscode'],
  sourcemap: true,
  sourcesContent: false,
  outfile: 'dist/extension.js',
  logLevel: 'info',
};

async function build() {
  if (watch) {
    const context = await esbuild.context(options);
    await context.watch();
    console.log('Watching extension sources...');
    return;
  }

  await esbuild.build(options);
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
