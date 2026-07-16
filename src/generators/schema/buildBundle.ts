/**
 * Build a SchemaBundle from a JsonAstNode (shared by all schema emitters).
 */

import type { GenerateOptions } from '../../types';
import type { JsonAstNode } from '../../types/ast';
import { isEnumCandidate } from '../../parser/formats';
import {
  allocateUniqueName,
  toArrayItemTypeName,
  toObjectTypeName,
} from '../naming';
import { computeSignature } from '../signature';
import type {
  SchemaBundle,
  SchemaEnumIr,
  SchemaIr,
  SchemaPropertyIr,
} from './ir';

class SchemaBundleBuilder {
  private readonly options: GenerateOptions;
  private readonly usedNames = new Set<string>();
  private readonly signatureToName = new Map<string, string>();
  private readonly enumSignatureToName = new Map<string, string>();
  private readonly objects: SchemaBundle['objects'] = [];
  private readonly enums: SchemaEnumIr[] = [];
  private readonly warnings: string[] = [];

  constructor(options: GenerateOptions) {
    this.options = options;
  }

  build(ast: JsonAstNode): SchemaBundle {
    const rootName = toObjectTypeName(this.options.rootName || 'RootModel');

    if (ast.type === 'object') {
      const root = this.resolve(ast, rootName, false);
      return this.toBundle(rootName, root);
    }

    if (ast.type === 'array') {
      const itemNode = ast.items ?? unknownNode();
      if (itemNode.type === 'object') {
        const root = this.resolve(itemNode, rootName, false);
        return this.toBundle(rootName, root);
      }
      const items = this.resolve(itemNode, toArrayItemTypeName(rootName), false);
      return this.toBundle(rootName, { kind: 'array', items });
    }

    const root = this.resolve(ast, rootName, false);
    return this.toBundle(rootName, root);
  }

  private toBundle(rootName: string, root: SchemaIr): SchemaBundle {
    return {
      rootName,
      root,
      objects: this.objects,
      enums: this.enums,
      warnings: [...this.warnings],
    };
  }

  private resolve(
    node: JsonAstNode,
    preferredName: string,
    asProperty: boolean,
  ): SchemaIr {
    let base: SchemaIr;

    switch (node.type) {
      case 'string':
        base = this.resolveString(node, preferredName);
        break;
      case 'number':
        base =
          this.options.detectFormats && node.format === 'timestamp'
            ? { kind: 'number', format: 'timestamp' }
            : { kind: 'number', format: node.format };
        break;
      case 'boolean':
        base = { kind: 'boolean' };
        break;
      case 'null':
        base = { kind: 'null' };
        break;
      case 'undefined':
        base = { kind: 'undefined' };
        break;
      case 'unknown':
        base = { kind: 'unknown' };
        break;
      case 'object':
        base = this.resolveObject(node, preferredName);
        break;
      case 'array':
        base = {
          kind: 'array',
          items: this.resolve(
            node.items ?? unknownNode(),
            preferredName,
            false,
          ),
        };
        break;
      case 'union':
        base = this.resolveUnion(node, preferredName);
        break;
      default:
        this.warnings.push(
          `Unhandled AST type "${String(node.type)}"; emitting unknown.`,
        );
        base = { kind: 'unknown' };
    }

    return this.applyNullish(base, node, asProperty);
  }

  private resolveString(node: JsonAstNode, preferredName: string): SchemaIr {
    if (
      this.options.detectEnums &&
      isEnumCandidate(node.stringLiterals, this.options.maxEnumValues)
    ) {
      const name = this.resolveEnum(node.stringLiterals ?? [], preferredName);
      return { kind: 'ref', name };
    }

    if (this.options.detectFormats && node.format) {
      return { kind: 'string', format: node.format };
    }

    return { kind: 'string' };
  }

  private resolveEnum(literals: string[], preferredName: string): string {
    const signature = [...literals].sort().join('\0');
    const existing = this.enumSignatureToName.get(signature);
    if (existing) {
      return existing;
    }

    const name = allocateUniqueName(preferredName || 'Status', this.usedNames);
    this.enumSignatureToName.set(signature, name);
    this.enums.push({ name, literals: [...literals] });
    return name;
  }

  private resolveObject(node: JsonAstNode, preferredName: string): SchemaIr {
    const signature = computeSignature({
      ...node,
      nullable: false,
      undefinable: false,
      optional: false,
    });

    const existing = this.signatureToName.get(signature);
    if (existing) {
      return { kind: 'ref', name: existing };
    }

    const name = allocateUniqueName(preferredName, this.usedNames);
    this.signatureToName.set(signature, name);

    let entries = Object.entries(node.children ?? {});
    if (this.options.sortProperties === 'alphabetical') {
      entries = [...entries].sort(([left], [right]) =>
        left.localeCompare(right, undefined, { sensitivity: 'base' }),
      );
    }

    const properties: SchemaPropertyIr[] = entries.map(([key, child]) => {
      const optional =
        child.optional ||
        child.type === 'undefined' ||
        Boolean(child.undefinable) ||
        this.options.optionalProperties;

      const nestedPreferred =
        child.type === 'array'
          ? toArrayItemTypeName(key)
          : toObjectTypeName(key);

      return {
        key,
        optional,
        value: this.resolve(child, nestedPreferred, true),
      };
    });

    this.objects.push({ name, properties });
    return { kind: 'ref', name };
  }

  private resolveUnion(node: JsonAstNode, preferredName: string): SchemaIr {
    const variants = node.variants ?? [];
    if (variants.length === 0) {
      return { kind: 'unknown' };
    }
    if (variants.length === 1) {
      return this.resolve(variants[0], preferredName, false);
    }

    return {
      kind: 'union',
      variants: variants.map((variant, index) =>
        this.resolve(
          { ...variant, nullable: false, undefinable: false },
          index === 0 ? preferredName : `${preferredName}${index + 1}`,
          false,
        ),
      ),
    };
  }

  private applyNullish(
    base: SchemaIr,
    node: JsonAstNode,
    asProperty: boolean,
  ): SchemaIr {
    const variants: SchemaIr[] = [base];
    if (node.nullable || node.type === 'null') {
      variants.push({ kind: 'null' });
    }
    if (
      !asProperty &&
      (Boolean(node.undefinable) || node.type === 'undefined')
    ) {
      variants.push({ kind: 'undefined' });
    }

    if (variants.length === 1) {
      return base;
    }

    return { kind: 'union', variants: dedupeIr(variants) };
  }
}

function unknownNode(): JsonAstNode {
  return { type: 'unknown', optional: false, nullable: false };
}

function dedupeIr(variants: SchemaIr[]): SchemaIr[] {
  const seen = new Set<string>();
  const result: SchemaIr[] = [];
  for (const variant of variants) {
    const key = JSON.stringify(variant);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(variant);
  }
  return result;
}

export function buildSchemaBundle(
  ast: JsonAstNode,
  options: GenerateOptions,
): SchemaBundle {
  return new SchemaBundleBuilder(options).build(ast);
}
