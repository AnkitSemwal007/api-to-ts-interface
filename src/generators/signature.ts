/**
 * Structural signatures used to detect duplicate object shapes.
 */

import type { JsonAstNode } from '../types/ast';

/**
 * Build a canonical structural signature for an AST node.
 * Two nodes with the same signature can share one interface / type.
 */
export function computeSignature(node: JsonAstNode): string {
  const nullPart = node.nullable && node.type !== 'null' ? '|null' : '';
  const undefPart =
    node.undefinable && node.type !== 'undefined' ? '|undefined' : '';
  const optionalPart = node.optional ? '?' : '';

  switch (node.type) {
    case 'string': {
      const literals = node.stringLiterals;
      if (literals && literals.length >= 2) {
        const sorted = [...literals].sort();
        return `enum<${sorted.map((value) => JSON.stringify(value)).join('|')}>${optionalPart}${nullPart}${undefPart}`;
      }
      const formatPart = node.format ? `:${node.format}` : '';
      return `string${formatPart}${optionalPart}${nullPart}${undefPart}`;
    }

    case 'number': {
      const formatPart = node.format ? `:${node.format}` : '';
      return `number${formatPart}${optionalPart}${nullPart}${undefPart}`;
    }

    case 'boolean':
    case 'null':
    case 'undefined':
    case 'unknown':
      return `${node.type}${optionalPart}${nullPart}${undefPart}`;

    case 'object': {
      const entries = Object.entries(node.children ?? {})
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, child]) => {
          const optional = child.optional ? '?' : '';
          return `${JSON.stringify(key)}${optional}:${computeSignature(child)}`;
        })
        .join(',');
      return `object{${entries}}${optionalPart}${nullPart}${undefPart}`;
    }

    case 'array': {
      const items = node.items ?? {
        type: 'unknown' as const,
        optional: false,
        nullable: false,
      };
      return `array<${computeSignature(items)}>${optionalPart}${nullPart}${undefPart}`;
    }

    case 'union': {
      const variants = (node.variants ?? [])
        .map(computeSignature)
        .sort((left, right) => left.localeCompare(right));
      return `union<${variants.join('|')}>${optionalPart}${nullPart}${undefPart}`;
    }

    default:
      return `unknown${optionalPart}${nullPart}${undefPart}`;
  }
}
