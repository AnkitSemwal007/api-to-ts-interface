# API to TypeScript Interface Generator

VS Code extension that generates TypeScript interfaces from JSON API responses or request bodies.

## Status

Foundation only — command registration, configuration, and project tooling are in place. Generator logic is not implemented yet.

## Commands

| Command | ID |
| --- | --- |
| Generate Interface from Clipboard | `apiToTypescript.generateFromClipboard` |
| Generate Interface from Selection | `apiToTypescript.generateFromSelection` |
| Generate Interface from JSON File | `apiToTypescript.generateFromFile` |

## Development

```bash
npm install
npm run compile
```

Press **F5** (`Run Extension`) to launch an Extension Development Host. Watch mode:

```bash
npm run watch
```

## Scripts

| Script | Description |
| --- | --- |
| `npm run compile` | Type-check and bundle with esbuild |
| `npm run watch` | Watch TypeScript + esbuild |
| `npm run package` | Production bundle |
| `npm run lint` | ESLint |

## Architecture

```
src/
  extension.ts       # Activation entry point
  commands/          # VS Code command handlers
  generators/        # JSON → TypeScript interface pipeline (stub)
  parser/            # JSON parse / validate (stub)
  templates/         # Interface source templates (stub)
  types/             # Shared types and command IDs
  utils/             # Config, logger, editor helpers
```
