/**
 * Build a JsonAstNode tree from a parsed JavaScript value.
 *
 * Attaches specialized formats (ISO date, UUID, email, URL, timestamp)
 * and tracks string literals for enum inference.
 */

import type { JsonAstNode } from '../types/ast';
import {
  detectNumberFormat,
  detectStringFormat,
  MAX_TRACKED_STRING_LITERALS,
} from './formats';
import { mergeNodes, unknownNode } from './merge';

/**
 * Infer an AST describing the shape of `value`.
 */
export function buildAst(value: unknown): JsonAstNode {
  return inferValue(value);
}

function inferValue(value: unknown): JsonAstNode {
  if (value === null) {
    return { type: 'null', optional: false, nullable: true };
  }

  if (value === undefined) {
    return {
      type: 'undefined',
      optional: true,
      nullable: false,
      undefinable: true,
    };
  }

  if (Array.isArray(value)) {
    return inferArray(value);
  }

  switch (typeof value) {
    case 'string':
      return inferString(value);
    case 'number':
      return inferNumber(value);
    case 'boolean':
      return { type: 'boolean', optional: false, nullable: false };
    case 'object':
      return inferObject(value as Record<string, unknown>);
    default:
      return unknownNode();
  }
}

function inferString(value: string): JsonAstNode {
  const format = detectStringFormat(value);

  if (format) {
    return {
      type: 'string',
      optional: false,
      nullable: false,
      format,
    };
  }

  return {
    type: 'string',
    optional: false,
    nullable: false,
    stringLiterals: [value],
  };
}

function inferNumber(value: number): JsonAstNode {
  const format = detectNumberFormat(value);
  return {
    type: 'number',
    optional: false,
    nullable: false,
    ...(format ? { format } : {}),
  };
}

function inferObject(value: Record<string, unknown>): JsonAstNode {
  const children: Record<string, JsonAstNode> = {};

  for (const key of Object.keys(value)) {
    children[key] = inferValue(value[key]);
  }

  return {
    type: 'object',
    optional: false,
    nullable: false,
    children,
  };
}

function inferArray(values: unknown[]): JsonAstNode {
  if (values.length === 0) {
    return {
      type: 'array',
      optional: false,
      nullable: false,
      items: unknownNode(),
    };
  }

  let items = inferValue(values[0]);

  for (let index = 1; index < values.length; index += 1) {
    items = mergeNodes(items, inferValue(values[index]));
  }

  return {
    type: 'array',
    optional: false,
    nullable: false,
    items,
  };
}

export { MAX_TRACKED_STRING_LITERALS };
