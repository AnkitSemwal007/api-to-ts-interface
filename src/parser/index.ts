/**
 * JSON parsing and AST inference — isolated from interface generation.
 *
 * Pipeline:
 *   raw string → JSON.parse → buildAst → JsonAstNode tree
 *   multiple samples → mergeAstSamples → unified tree
 */

import type { JsonAstNode, JsonAstRoot } from '../types/ast';
import { buildAst } from './buildAst';
import { JsonParseError } from './errors';
import { mergeAstSamples } from './merge';

export { buildAst } from './buildAst';
export { JsonParseError } from './errors';
export {
  canMergeAsSameArray,
  mergeAstSamples,
  mergeNodes,
} from './merge';
export {
  API_WRAPPER_KEYS,
  buildWrapperTargets,
  detectApiWrappers,
  hasApiWrapper,
  resolveWrapperTarget,
} from './wrappers';
export {
  detectNumberFormat,
  detectStringFormat,
  formatBaseType,
  formatTypeName,
  isEnumCandidate,
  isEnumLikeLiteral,
} from './formats';
export {
  DEFAULT_MAX_JSON_BYTES,
  LARGE_JSON_WARNING_BYTES,
  STREAMING_THRESHOLD_BYTES,
  byteLength,
  formatBytes,
  isLargeJson,
  parseJsonSmart,
} from './streaming';
export type { ParseProgress, StreamingParseOptions } from './streaming';
export { detectRootName } from './autoRootName';
export type {
  ApiWrapperKey,
  DetectedWrapper,
  WrapperGenerationTarget,
} from './wrappers';
export type { ValueFormat } from './formats';
export type { JsonAstNode, JsonAstRoot, JsonAstType } from '../types/ast';

export interface ParseJsonOptions {
  /** Root type name attached to the parse result. Defaults to `"Root"`. */
  rootName?: string;
}

/**
 * Parse raw JSON text into a JavaScript value.
 *
 * @throws {JsonParseError} when the input is not valid JSON
 */
export function parseJson(raw: string): unknown {
  const trimmed = raw.trim();

  if (!trimmed) {
    throw new JsonParseError('JSON input is empty.');
  }

  try {
    return JSON.parse(trimmed) as unknown;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Invalid JSON.';
    throw new JsonParseError(`Failed to parse JSON: ${message}`);
  }
}

/**
 * Parse raw JSON text and return an inferred AST tree.
 */
export function parseJsonToAst(
  raw: string,
  options: ParseJsonOptions = {},
): JsonAstRoot {
  const value = parseJson(raw);
  const ast = buildAst(value);
  const rootName = options.rootName?.trim() || 'Root';

  return { rootName, ast };
}

/**
 * Infer an AST from an already-parsed value (object, array, or primitive).
 */
export function valueToAst(value: unknown): JsonAstNode {
  return buildAst(value);
}

/**
 * Infer a single AST by merging multiple sample values
 * (e.g. two different API responses for the same endpoint).
 */
export function samplesToAst(values: unknown[]): JsonAstNode {
  return mergeAstSamples(values.map((value) => buildAst(value)));
}

/**
 * Returns true when the input looks like a JSON object or array literal.
 */
export function looksLikeJson(raw: string): boolean {
  const trimmed = raw.trim();
  return (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  );
}
