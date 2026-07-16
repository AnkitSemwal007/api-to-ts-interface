/**
 * Merge two AST nodes into one, used when:
 * - Inferring array item types from multiple elements
 * - Unifying object shapes across array-of-object samples
 * - Building unions for incompatible primitives (`string | number`)
 *
 * Rules:
 * - Same primitives → keep a single type (no redundant union)
 * - Different primitives → `string | number | boolean`
 * - Objects → always deep-merge (never `ObjectA | ObjectB`)
 * - Homogeneous arrays with compatible items → merge item types
 * - Incompatible array samples → `number[] | string[]` (not `(number | string)[]`)
 * - `null` / `undefined` → flags, not extra union variants
 */

import type { JsonAstNode, JsonAstType } from '../types/ast';
import { MAX_TRACKED_STRING_LITERALS } from './formats';

const PRIMITIVE_KINDS = new Set<JsonAstType>([
  'string',
  'number',
  'boolean',
]);

/**
 * Merge `incoming` into `existing`, returning a new node.
 * Prefer calling with the accumulating node first.
 */
export function mergeNodes(
  existing: JsonAstNode,
  incoming: JsonAstNode,
): JsonAstNode {
  if (existing.type === 'undefined') {
    return markUndefinable(markOptional(cloneNode(incoming)));
  }

  if (incoming.type === 'undefined') {
    return markUndefinable(markOptional(cloneNode(existing)));
  }

  if (existing.type === 'null') {
    return markNullable(cloneNode(incoming));
  }

  if (incoming.type === 'null') {
    return markNullable(cloneNode(existing));
  }

  if (existing.type === 'unknown') {
    return cloneNode(incoming);
  }

  if (incoming.type === 'unknown') {
    return cloneNode(existing);
  }

  if (existing.type === 'union' || incoming.type === 'union') {
    return createUnion([existing, incoming]);
  }

  if (existing.type !== incoming.type) {
    // Incompatible top-level kinds → necessary union (e.g. string | number)
    return createUnion([existing, incoming]);
  }

  switch (existing.type) {
    case 'object':
      return mergeObjects(existing, incoming);
    case 'array':
      return mergeArrays(existing, incoming);
    case 'string':
      return mergeStrings(existing, incoming);
    case 'number':
      return mergeNumbers(existing, incoming);
    default:
      // Same primitive → single type (avoid boolean | boolean)
      return {
        type: existing.type,
        optional: existing.optional || incoming.optional,
        nullable: existing.nullable || incoming.nullable,
        undefinable: Boolean(existing.undefinable || incoming.undefinable),
      };
  }
}

/**
 * Merge multiple AST roots into one inferred shape.
 */
export function mergeAstSamples(nodes: JsonAstNode[]): JsonAstNode {
  if (nodes.length === 0) {
    return unknownNode();
  }

  let merged = cloneNode(nodes[0]);
  for (let index = 1; index < nodes.length; index += 1) {
    merged = mergeNodes(merged, nodes[index]);
  }
  return merged;
}

function mergeStrings(
  existing: JsonAstNode,
  incoming: JsonAstNode,
): JsonAstNode {
  const optional = existing.optional || incoming.optional;
  const nullable = existing.nullable || incoming.nullable;
  const undefinable = Boolean(existing.undefinable || incoming.undefinable);

  const format =
    existing.format && existing.format === incoming.format
      ? existing.format
      : undefined;

  // Format-detected strings don't participate in enum literal tracking.
  if (format) {
    return {
      type: 'string',
      optional,
      nullable,
      undefinable,
      format,
    };
  }

  // Mixed formats (or format + plain) → plain string, drop enum tracking.
  if (existing.format || incoming.format) {
    return { type: 'string', optional, nullable, undefinable };
  }

  const literals = mergeStringLiterals(
    existing.stringLiterals,
    incoming.stringLiterals,
  );

  return {
    type: 'string',
    optional,
    nullable,
    undefinable,
    ...(literals ? { stringLiterals: literals } : {}),
  };
}

function mergeNumbers(
  existing: JsonAstNode,
  incoming: JsonAstNode,
): JsonAstNode {
  const format =
    existing.format && existing.format === incoming.format
      ? existing.format
      : undefined;

  return {
    type: 'number',
    optional: existing.optional || incoming.optional,
    nullable: existing.nullable || incoming.nullable,
    undefinable: Boolean(existing.undefinable || incoming.undefinable),
    ...(format ? { format } : {}),
  };
}

function mergeStringLiterals(
  left: string[] | undefined,
  right: string[] | undefined,
): string[] | undefined {
  if (!left && !right) {
    return undefined;
  }

  const merged = [...new Set([...(left ?? []), ...(right ?? [])])];
  if (merged.length === 0) {
    return undefined;
  }

  // Too many distinct values → free-form string
  if (merged.length > MAX_TRACKED_STRING_LITERALS) {
    return undefined;
  }

  return merged;
}

function mergeObjects(
  existing: JsonAstNode,
  incoming: JsonAstNode,
): JsonAstNode {
  const left = existing.children ?? {};
  const right = incoming.children ?? {};
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  const children: Record<string, JsonAstNode> = {};

  for (const key of keys) {
    const leftChild = left[key];
    const rightChild = right[key];

    if (leftChild && rightChild) {
      children[key] = mergeNodes(leftChild, rightChild);
    } else if (leftChild) {
      children[key] = markOptional(cloneNode(leftChild));
    } else if (rightChild) {
      children[key] = markOptional(cloneNode(rightChild));
    }
  }

  return {
    type: 'object',
    optional: existing.optional || incoming.optional,
    nullable: existing.nullable || incoming.nullable,
    undefinable: Boolean(existing.undefinable || incoming.undefinable),
    children,
  };
}

function mergeArrays(
  existing: JsonAstNode,
  incoming: JsonAstNode,
): JsonAstNode {
  const leftItems = existing.items ?? unknownNode();
  const rightItems = incoming.items ?? unknownNode();

  // Compatible item shapes → one array type with merged items.
  // Incompatible (e.g. number[] vs string[]) → union of array types.
  if (!canMergeAsSameArray(leftItems, rightItems)) {
    return createUnion([existing, incoming]);
  }

  return {
    type: 'array',
    optional: existing.optional || incoming.optional,
    nullable: existing.nullable || incoming.nullable,
    undefinable: Boolean(existing.undefinable || incoming.undefinable),
    items: mergeNodes(leftItems, rightItems),
  };
}

/**
 * True when two array-item ASTs should collapse into one `T[]`
 * instead of `A[] | B[]`.
 *
 * Within a single JSON array, `inferArray` still merges element-by-element
 * via `mergeNodes`, so `[1, "a"]` correctly becomes `(number | string)[]`.
 */
export function canMergeAsSameArray(
  left: JsonAstNode,
  right: JsonAstNode,
): boolean {
  const kinds = new Set<JsonAstType>([
    ...collectConcreteKinds(left),
    ...collectConcreteKinds(right),
  ]);

  const primitives = [...kinds].filter((kind) => PRIMITIVE_KINDS.has(kind));
  const hasObject = kinds.has('object');
  const hasArray = kinds.has('array');

  // string vs number across samples → number[] | string[]
  if (primitives.length > 1) {
    return false;
  }

  // object vs primitive / nested array vs primitive → keep as union of arrays
  if (primitives.length === 1 && (hasObject || hasArray)) {
    return false;
  }

  if (hasObject && hasArray) {
    return false;
  }

  return true;
}

function collectConcreteKinds(node: JsonAstNode): JsonAstType[] {
  if (node.type === 'null' || node.type === 'undefined' || node.type === 'unknown') {
    return [];
  }

  if (node.type === 'union') {
    return (node.variants ?? []).flatMap(collectConcreteKinds);
  }

  return [node.type];
}

/**
 * Collapse one or more nodes into the narrowest type.
 * - Flattens nested unions
 * - Merges same-kind variants (objects deep-merge; compatible arrays merge)
 * - Lifts null/undefined into flags (avoids `string | null` as dual representation)
 * - Collapses single-variant unions
 */
function createUnion(nodes: JsonAstNode[]): JsonAstNode {
  const mergedVariants: JsonAstNode[] = [];
  let nullable = false;
  let optional = false;
  let undefinable = false;

  for (const node of nodes) {
    optional = optional || node.optional;
    nullable = nullable || node.nullable || node.type === 'null';
    undefinable =
      undefinable || Boolean(node.undefinable) || node.type === 'undefined';

    if (node.type === 'null' || node.type === 'undefined') {
      continue;
    }

    const candidates =
      node.type === 'union' ? (node.variants ?? []) : [node];

    for (const candidate of candidates) {
      optional = optional || candidate.optional;
      nullable =
        nullable || candidate.nullable || candidate.type === 'null';
      undefinable =
        undefinable ||
        Boolean(candidate.undefinable) ||
        candidate.type === 'undefined';

      if (candidate.type === 'null' || candidate.type === 'undefined') {
        continue;
      }

      const index = mergedVariants.findIndex((variant) =>
        canMergeVariants(variant, candidate),
      );

      if (index === -1) {
        mergedVariants.push(cloneNode(candidate));
      } else {
        mergedVariants[index] = mergeCompatibleVariants(
          mergedVariants[index],
          candidate,
        );
      }
    }
  }

  if (mergedVariants.length === 0) {
    if (nullable && !undefinable) {
      return { type: 'null', optional, nullable: true };
    }
    if (undefinable && !nullable) {
      return {
        type: 'undefined',
        optional: true,
        nullable: false,
        undefinable: true,
      };
    }
    return {
      type: 'unknown',
      optional: optional || undefinable,
      nullable,
      undefinable,
    };
  }

  if (mergedVariants.length === 1) {
    return {
      ...mergedVariants[0],
      optional: mergedVariants[0].optional || optional || undefinable,
      nullable: mergedVariants[0].nullable || nullable,
      undefinable: Boolean(mergedVariants[0].undefinable || undefinable),
    };
  }

  return {
    type: 'union',
    optional: optional || undefinable,
    nullable,
    undefinable,
    variants: sortVariants(mergedVariants),
  };
}

function canMergeVariants(left: JsonAstNode, right: JsonAstNode): boolean {
  if (left.type !== right.type) {
    return false;
  }

  if (left.type === 'array' && right.type === 'array') {
    return canMergeAsSameArray(
      left.items ?? unknownNode(),
      right.items ?? unknownNode(),
    );
  }

  // Same kind: primitives, objects, arrays (compatible) — merge, don't union
  return true;
}

/**
 * Merge two variants already known to be compatible (same kind).
 * Avoids re-entering createUnion for incompatible arrays.
 */
function mergeCompatibleVariants(
  existing: JsonAstNode,
  incoming: JsonAstNode,
): JsonAstNode {
  if (existing.type === 'object' && incoming.type === 'object') {
    return mergeObjects(existing, incoming);
  }

  if (existing.type === 'array' && incoming.type === 'array') {
    const leftItems = existing.items ?? unknownNode();
    const rightItems = incoming.items ?? unknownNode();
    return {
      type: 'array',
      optional: existing.optional || incoming.optional,
      nullable: existing.nullable || incoming.nullable,
      undefinable: Boolean(existing.undefinable || incoming.undefinable),
      items: mergeNodes(leftItems, rightItems),
    };
  }

  if (existing.type === 'string' && incoming.type === 'string') {
    return mergeStrings(existing, incoming);
  }

  if (existing.type === 'number' && incoming.type === 'number') {
    return mergeNumbers(existing, incoming);
  }

  return {
    type: existing.type,
    optional: existing.optional || incoming.optional,
    nullable: existing.nullable || incoming.nullable,
    undefinable: Boolean(existing.undefinable || incoming.undefinable),
  };
}

/** Stable variant order: string, number, boolean, object, array, other. */
function sortVariants(variants: JsonAstNode[]): JsonAstNode[] {
  const rank = (node: JsonAstNode): number => {
    switch (node.type) {
      case 'string':
        return 0;
      case 'number':
        return 1;
      case 'boolean':
        return 2;
      case 'object':
        return 3;
      case 'array':
        return 4;
      case 'unknown':
        return 5;
      default:
        return 6;
    }
  };

  return [...variants].sort((left, right) => rank(left) - rank(right));
}

function markNullable(node: JsonAstNode): JsonAstNode {
  if (node.type === 'null') {
    return { type: 'null', optional: node.optional, nullable: true };
  }

  if (node.type === 'undefined') {
    return {
      type: 'undefined',
      optional: true,
      nullable: true,
      undefinable: true,
    };
  }

  return {
    ...node,
    nullable: true,
  };
}

function markOptional(node: JsonAstNode): JsonAstNode {
  return {
    ...node,
    optional: true,
  };
}

function markUndefinable(node: JsonAstNode): JsonAstNode {
  if (node.type === 'undefined') {
    return {
      type: 'undefined',
      optional: true,
      nullable: node.nullable,
      undefinable: true,
    };
  }

  return {
    ...node,
    optional: true,
    undefinable: true,
  };
}

export function cloneNode(node: JsonAstNode): JsonAstNode {
  const clone: JsonAstNode = {
    type: node.type,
    optional: node.optional,
    nullable: node.nullable,
  };

  if (node.undefinable) {
    clone.undefinable = true;
  }

  if (node.format) {
    clone.format = node.format;
  }

  if (node.stringLiterals) {
    clone.stringLiterals = [...node.stringLiterals];
  }

  if (node.children) {
    clone.children = Object.fromEntries(
      Object.entries(node.children).map(([key, child]) => [
        key,
        cloneNode(child),
      ]),
    );
  }

  if (node.items) {
    clone.items = cloneNode(node.items);
  }

  if (node.variants) {
    clone.variants = node.variants.map(cloneNode);
  }

  return clone;
}

export function unknownNode(): JsonAstNode {
  return {
    type: 'unknown' satisfies JsonAstType,
    optional: false,
    nullable: false,
  };
}
