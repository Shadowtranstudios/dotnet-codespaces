# .NET Tools for VS Code

A local-first VS Code extension for discovering `.csproj`, `.sln`, and `.slnx` files in the current workspace and running common .NET CLI operations.

## Features

- Lists discovered projects and solutions in the Explorer's **.NET Projects** view.
- Builds or tests a selected project or solution.
- Runs or watches a selected `.csproj`.
- Streams standard output and errors to the **.NET Tools** output channel.
- Reports command failures and tracks each project's current operation status.
- Stops processes started by the extension.

The extension uses the locally installed .NET SDK. It does not connect to Azure or require an account or datastore.

## Commands

Open the Command Palette and run:

- **.NET Tools: Refresh Projects**
- **.NET Tools: Build Project**
- **.NET Tools: Test Project**
- **.NET Tools: Run Project**
- **.NET Tools: Watch Project**
- **.NET Tools: Stop Project Process**

Project actions are also available from the **.NET Projects** view. Build and test support solution files; run and watch require a `.csproj`.

## Development

Requirements: Node.js 18+, npm, and a .NET SDK available as `dotnet`.

```sh
npm install
npm test
npm run compile
```

In VS Code, press **F5** to launch the Extension Development Host. The extension's sources are bundled to `dist/extension.js`.

## Build and test

- `npm test` runs the Vitest suite.
- `npm run check-types` type-checks source and tests.
- `npm run compile` type-checks and bundles the extension.
- `npm run build` is an alias for the complete compile step.
- `npm run watch` rebuilds the extension when source files change.
