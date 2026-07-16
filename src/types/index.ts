/**
 * Shared TypeScript types and command identifiers for the extension.
 */

export type { JsonAstNode, JsonAstRoot, JsonAstType } from './ast';

export const EXTENSION_ID = 'api-to-typescript';

/**
 * Command identifiers contributed in package.json.
 * Keep these in sync with the `contributes.commands` section.
 */
export const Commands = {
  GenerateFromClipboard: 'apiToTypescript.generateFromClipboard',
  GenerateInterface: 'apiToTypescript.generateInterface',
  GenerateFromSelection: 'apiToTypescript.generateFromSelection',
  GenerateFromFile: 'apiToTypescript.generateFromFile',
  GenerateIntoActiveFile: 'apiToTypescript.generateIntoActiveFile',
  OpenGeneratorPanel: 'apiToTypescript.openGeneratorPanel',
  GenerateZod: 'apiToTypescript.generateZod',
  GenerateYup: 'apiToTypescript.generateYup',
  GenerateIoTs: 'apiToTypescript.generateIoTs',
  GenerateValidators: 'apiToTypescript.generateValidators',
} as const;

export type CommandId = (typeof Commands)[keyof typeof Commands];

export type DeclarationKind = 'interface' | 'type';
export type QuoteStyle = 'single' | 'double';
export type IndentationSize = 2 | 4;
export type PropertySortOrder = 'alphabetical' | 'source';
export type SelectionOutput = 'replace' | 'newFile';
export type EnumStyle = 'union' | 'enum';
export type TypescriptOutput = 'newFile' | 'updateActive' | 'ask';
export type OutputFormat =
  | 'typescript'
  | 'zod'
  | 'yup'
  | 'iots'
  | 'validators';

export const OUTPUT_FORMATS: OutputFormat[] = [
  'typescript',
  'zod',
  'yup',
  'iots',
  'validators',
];

export function isOutputFormat(value: string): value is OutputFormat {
  return (OUTPUT_FORMATS as string[]).includes(value);
}

/**
 * Extension configuration keys under `apiToTypescript.*`.
 * Mirrors `contributes.configuration` in package.json / settings.json.
 */
export interface ExtensionConfig {
  /** Root interface / type name. Default: RootModel */
  interfaceName: string;
  /** Infer root name from JSON shape / filename. Default: true */
  autoDetectRootName: boolean;
  /** Default code output format. Default: typescript */
  outputFormat: OutputFormat;
  /** Prefix declarations with `export`. Default: true */
  useExport: boolean;
  /** Emit `interface` or `type` aliases. Default: interface */
  declarationKind: DeclarationKind;
  /** Quote style for non-identifier property names. Default: single */
  quoteStyle: QuoteStyle;
  /** Spaces per indent level. Default: 2 */
  indentation: IndentationSize;
  /** Emit trailing semicolons. Default: true */
  semicolons: boolean;
  /** Property ordering inside declarations. Default: alphabetical */
  sortProperties: PropertySortOrder;
  /** Prefix properties with `readonly`. Default: false */
  generateReadonly: boolean;
  /** Force every property optional. Default: false */
  optionalProperties: boolean;
  /** Detect ISO date, UUID, email, URL, timestamp. Default: true */
  detectFormats: boolean;
  /** Infer string unions / enums from repeated literals. Default: true */
  detectEnums: boolean;
  /** Emit string union types or TypeScript enums. Default: union */
  enumStyle: EnumStyle;
  /** Maximum distinct literals for enum inference. Default: 20 */
  maxEnumValues: number;
  /** How selection-based generation places output. */
  selectionOutput: SelectionOutput;
  /**
   * Where generated declarations are written for clipboard / file flows.
   * Default: ask
   */
  typescriptOutput: TypescriptOutput;
  insertAtCursor: boolean;
  /** Max JSON size in MB accepted by the parser. Default: 16 */
  maxJsonSizeMb: number;
  /** Disable expensive enum inference above this size in KB. Default: 512 */
  largeJsonOptimizeKb: number;
}

/**
 * Options passed into the interface generator.
 */
export interface GenerateOptions {
  rootName: string;
  useExport: boolean;
  declarationKind: DeclarationKind;
  quoteStyle: QuoteStyle;
  indentation: IndentationSize;
  semicolons: boolean;
  sortProperties: PropertySortOrder;
  generateReadonly: boolean;
  optionalProperties: boolean;
  detectFormats: boolean;
  detectEnums: boolean;
  enumStyle: EnumStyle;
  maxEnumValues: number;
  /** Selected emitter format (used by registry). */
  outputFormat?: OutputFormat;
}

/**
 * Result returned by the JSON → TypeScript pipeline.
 */
export interface GenerateResult {
  interfaces: string;
  rootName: string;
  warnings: string[];
}

/**
 * Discriminated source of JSON input for generation commands.
 */
export type JsonSource =
  | { kind: 'clipboard'; content: string }
  | { kind: 'selection'; content: string }
  | { kind: 'file'; content: string; filePath: string };
