/**
 * Typed access to `apiToTypescript.*` configuration settings.
 * Integrates with VS Code settings.json / UI.
 */

import * as vscode from 'vscode';
import type {
  DeclarationKind,
  EnumStyle,
  ExtensionConfig,
  GenerateOptions,
  IndentationSize,
  OutputFormat,
  PropertySortOrder,
  QuoteStyle,
  SelectionOutput,
  TypescriptOutput,
} from '../types';
import { isOutputFormat } from '../types';

const CONFIG_SECTION = 'apiToTypescript';

const DEFAULTS: ExtensionConfig = {
  interfaceName: 'RootModel',
  autoDetectRootName: true,
  outputFormat: 'typescript',
  useExport: true,
  declarationKind: 'interface',
  quoteStyle: 'single',
  indentation: 2,
  semicolons: true,
  sortProperties: 'alphabetical',
  generateReadonly: false,
  optionalProperties: false,
  detectFormats: true,
  detectEnums: true,
  enumStyle: 'union',
  maxEnumValues: 20,
  selectionOutput: 'replace',
  typescriptOutput: 'ask',
  insertAtCursor: true,
  maxJsonSizeMb: 16,
  largeJsonOptimizeKb: 512,
};

/**
 * Map extension settings to generator options.
 */
export function toGenerateOptions(
  config: ExtensionConfig,
  rootNameOverride?: string,
  formatOverride?: OutputFormat,
): GenerateOptions {
  return {
    rootName: rootNameOverride?.trim() || config.interfaceName,
    useExport: config.useExport,
    declarationKind: config.declarationKind,
    quoteStyle: config.quoteStyle,
    indentation: config.indentation,
    semicolons: config.semicolons,
    sortProperties: config.sortProperties,
    generateReadonly: config.generateReadonly,
    optionalProperties: config.optionalProperties,
    detectFormats: config.detectFormats,
    detectEnums: config.detectEnums,
    enumStyle: config.enumStyle,
    maxEnumValues: config.maxEnumValues,
    outputFormat: formatOverride ?? config.outputFormat,
  };
}

export function getExtensionConfig(): ExtensionConfig {
  const config = vscode.workspace.getConfiguration(CONFIG_SECTION);

  return {
    interfaceName: readString(config, 'interfaceName', DEFAULTS.interfaceName),
    autoDetectRootName: config.get<boolean>(
      'autoDetectRootName',
      DEFAULTS.autoDetectRootName,
    ),
    outputFormat: readOutputFormat(config),
    useExport: config.get<boolean>('useExport', DEFAULTS.useExport),
    declarationKind: readEnum(
      config,
      'declarationKind',
      ['interface', 'type'] as const,
      DEFAULTS.declarationKind,
    ),
    quoteStyle: readEnum(
      config,
      'quoteStyle',
      ['single', 'double'] as const,
      DEFAULTS.quoteStyle,
    ),
    indentation: readIndentation(config),
    semicolons: config.get<boolean>('semicolons', DEFAULTS.semicolons),
    sortProperties: readEnum(
      config,
      'sortProperties',
      ['alphabetical', 'source'] as const,
      DEFAULTS.sortProperties,
    ),
    generateReadonly: config.get<boolean>(
      'generateReadonly',
      DEFAULTS.generateReadonly,
    ),
    optionalProperties: config.get<boolean>(
      'optionalProperties',
      DEFAULTS.optionalProperties,
    ),
    detectFormats: config.get<boolean>('detectFormats', DEFAULTS.detectFormats),
    detectEnums: config.get<boolean>('detectEnums', DEFAULTS.detectEnums),
    enumStyle: readEnum(
      config,
      'enumStyle',
      ['union', 'enum'] as const,
      DEFAULTS.enumStyle,
    ),
    maxEnumValues: readMaxEnumValues(config),
    selectionOutput: readEnum(
      config,
      'selectionOutput',
      ['replace', 'newFile'] as const,
      DEFAULTS.selectionOutput,
    ),
    typescriptOutput: readEnum(
      config,
      'typescriptOutput',
      ['newFile', 'updateActive', 'ask'] as const,
      DEFAULTS.typescriptOutput,
    ),
    insertAtCursor: config.get<boolean>(
      'insertAtCursor',
      DEFAULTS.insertAtCursor,
    ),
    maxJsonSizeMb: readPositiveNumber(
      config,
      'maxJsonSizeMb',
      DEFAULTS.maxJsonSizeMb,
      1,
      128,
    ),
    largeJsonOptimizeKb: readPositiveNumber(
      config,
      'largeJsonOptimizeKb',
      DEFAULTS.largeJsonOptimizeKb,
      64,
      8192,
    ),
  };
}

/**
 * Default config values (useful for tests / non-VS Code callers).
 */
export function getDefaultExtensionConfig(): ExtensionConfig {
  return { ...DEFAULTS };
}

function readString(
  config: vscode.WorkspaceConfiguration,
  key: string,
  fallback: string,
): string {
  const value = config.get<string>(key, fallback);
  const trimmed = value?.trim();
  return trimmed || fallback;
}

function readEnum<T extends string>(
  config: vscode.WorkspaceConfiguration,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = config.get<string>(key, fallback);
  return (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function readOutputFormat(config: vscode.WorkspaceConfiguration): OutputFormat {
  const value = config.get<string>('outputFormat', DEFAULTS.outputFormat);
  return isOutputFormat(value) ? value : DEFAULTS.outputFormat;
}

function readIndentation(
  config: vscode.WorkspaceConfiguration,
): IndentationSize {
  const value = config.get<number>('indentation', DEFAULTS.indentation);
  return value === 4 ? 4 : 2;
}

function readMaxEnumValues(config: vscode.WorkspaceConfiguration): number {
  const value = config.get<number>('maxEnumValues', DEFAULTS.maxEnumValues);
  if (!Number.isFinite(value) || value < 2) {
    return DEFAULTS.maxEnumValues;
  }
  return Math.min(Math.floor(value), 64);
}

function readPositiveNumber(
  config: vscode.WorkspaceConfiguration,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = config.get<number>(key, fallback);
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.floor(value)));
}

export type {
  DeclarationKind,
  EnumStyle,
  IndentationSize,
  OutputFormat,
  PropertySortOrder,
  QuoteStyle,
  SelectionOutput,
  TypescriptOutput,
};
