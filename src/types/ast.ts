/**
 * AST types produced by the JSON parser.
 */

import type { ValueFormat } from './formats';

export type { ValueFormat } from './formats';

export type JsonAstType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'undefined'
  | 'object'
  | 'array'
  | 'union'
  | 'unknown';

/**
 * A node in the inferred JSON structure tree.
 */
export interface JsonAstNode {
  type: JsonAstType;
  optional: boolean;
  nullable: boolean;
  /** True when a JavaScript `undefined` value was observed. */
  undefinable?: boolean;
  /**
   * Specialized scalar format (ISO date, UUID, email, URL, timestamp).
   * Cleared when samples disagree.
   */
  format?: ValueFormat;
  /**
   * Distinct string literals observed for this node (enum inference).
   * Omitted for format-detected strings and free-form text once capped.
   */
  stringLiterals?: string[];
  /** Object fields. Present when `type === 'object'`. */
  children?: Record<string, JsonAstNode>;
  /** Array element type. Present when `type === 'array'`. */
  items?: JsonAstNode;
  /** Union members. Present when `type === 'union'`. */
  variants?: JsonAstNode[];
}

/**
 * Root parse result with optional name for the top-level type.
 */
export interface JsonAstRoot {
  rootName: string;
  ast: JsonAstNode;
}
