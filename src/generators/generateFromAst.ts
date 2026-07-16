/**
 * Walk a JsonAstNode tree and emit TypeScript interface declarations.
 *
 * Also emits:
 * - Format aliases (IsoDate, Uuid, Email, Url, Timestamp)
 * - String unions or enums from discrete literals (status values)
 */

import type { GenerateOptions, GenerateResult } from '../types';
import type { JsonAstNode } from '../types/ast';
import type { ValueFormat } from '../types/formats';
import {
  formatBaseType,
  formatTypeName,
  isEnumCandidate,
} from '../parser/formats';
import {
  asArrayType,
  DEFAULT_NULLISH_TYPE,
  joinInterfaces,
  renderDeclaration,
  renderFormatAlias,
  renderStringEnum,
  renderStringUnionType,
  renderTypeAlias,
  styleFromOptions,
  withNullability,
  withUndefinability,
  type RenderProperty,
} from '../templates';
import {
  allocateUniqueName,
  formatPropertyName,
  toArrayItemTypeName,
  toObjectTypeName,
} from './naming';
import { computeSignature } from './signature';

interface PendingInterface {
  name: string;
  properties: RenderProperty[];
}

interface PendingEnum {
  name: string;
  literals: string[];
  kind: 'union' | 'enum';
}

class InterfaceGenerator {
  private readonly options: GenerateOptions;
  private readonly usedNames = new Set<string>();
  private readonly signatureToName = new Map<string, string>();
  private readonly enumSignatureToName = new Map<string, string>();
  private readonly usedFormats = new Set<ValueFormat>();
  private readonly declarations: PendingInterface[] = [];
  private readonly enums: PendingEnum[] = [];
  private readonly warnings: string[] = [];

  constructor(options: GenerateOptions) {
    this.options = options;
  }

  generate(ast: JsonAstNode): GenerateResult {
    const rootName = toObjectTypeName(this.options.rootName || 'RootModel');
    const style = styleFromOptions(this.options);

    if (ast.type === 'object') {
      const name = this.resolveObjectType(ast, rootName);
      return this.toResult(name);
    }

    if (ast.type === 'array') {
      const itemNode = ast.items ?? unknownNode();

      if (itemNode.type === 'object') {
        const name = this.resolveObjectType(itemNode, rootName);
        return this.toResult(name);
      }

      const itemType = this.resolveType(
        itemNode,
        toArrayItemTypeName(rootName),
        false,
      );
      const arrayType = this.applyNullish(asArrayType(itemType), ast, false);
      const name = allocateUniqueName(rootName, this.usedNames);
      const alias = renderTypeAlias(name, arrayType, style);
      return {
        interfaces: joinInterfaces([
          ...this.renderLeadingDeclarations(),
          ...this.renderDeclarations(),
          alias,
        ]),
        rootName: name,
        warnings: [...this.warnings],
      };
    }

    const type = this.resolveType(ast, rootName, false);
    const name = allocateUniqueName(rootName, this.usedNames);
    const alias = renderTypeAlias(name, type, style);
    return {
      interfaces: joinInterfaces([
        ...this.renderLeadingDeclarations(),
        alias,
      ]),
      rootName: name,
      warnings: [...this.warnings],
    };
  }

  private toResult(rootName: string): GenerateResult {
    return {
      interfaces: joinInterfaces([
        ...this.renderLeadingDeclarations(),
        ...this.renderDeclarations(),
      ]),
      rootName,
      warnings: [...this.warnings],
    };
  }

  private renderLeadingDeclarations(): string[] {
    const style = styleFromOptions(this.options);
    const parts: string[] = [];

    const formatOrder: ValueFormat[] = [
      'iso-date',
      'iso-datetime',
      'uuid',
      'email',
      'url',
      'timestamp',
    ];

    for (const format of formatOrder) {
      if (!this.usedFormats.has(format)) {
        continue;
      }
      parts.push(
        renderFormatAlias(
          formatTypeName(format),
          formatBaseType(format),
          style,
        ),
      );
    }

    for (const pending of this.enums) {
      if (pending.kind === 'enum') {
        parts.push(
          renderStringEnum(
            pending.name,
            pending.literals,
            style,
            this.options.quoteStyle,
          ),
        );
      } else {
        parts.push(
          renderStringUnionType(
            pending.name,
            pending.literals,
            style,
            this.options.quoteStyle,
          ),
        );
      }
    }

    return parts;
  }

  private renderDeclarations(): string[] {
    const style = styleFromOptions(this.options);
    return this.declarations.map((declaration) =>
      renderDeclaration(declaration.name, declaration.properties, style),
    );
  }

  private resolveType(
    node: JsonAstNode,
    preferredName: string,
    asProperty: boolean,
  ): string {
    switch (node.type) {
      case 'string':
        return this.resolveStringType(node, preferredName, asProperty);

      case 'number':
        return this.resolveNumberType(node, asProperty);

      case 'boolean':
      case 'unknown':
        return this.applyNullish(node.type, node, asProperty);

      case 'null':
        return this.applyNullish(DEFAULT_NULLISH_TYPE, node, asProperty);

      case 'undefined':
        return this.applyNullish(DEFAULT_NULLISH_TYPE, node, asProperty);

      case 'object':
        return this.applyNullish(
          this.resolveObjectType(node, preferredName),
          node,
          asProperty,
        );

      case 'array': {
        const itemType = this.resolveType(
          node.items ?? unknownNode(),
          preferredName,
          false,
        );
        return this.applyNullish(asArrayType(itemType), node, asProperty);
      }

      case 'union':
        return this.resolveUnion(node, preferredName, asProperty);

      default:
        this.warnings.push(
          `Unhandled AST type "${String(node.type)}"; emitting unknown.`,
        );
        return this.applyNullish('unknown', node, asProperty);
    }
  }

  private resolveStringType(
    node: JsonAstNode,
    preferredName: string,
    asProperty: boolean,
  ): string {
    if (
      this.options.detectEnums &&
      isEnumCandidate(node.stringLiterals, this.options.maxEnumValues)
    ) {
      const enumName = this.resolveEnumType(
        node.stringLiterals ?? [],
        preferredName,
      );
      return this.applyNullish(enumName, node, asProperty);
    }

    if (this.options.detectFormats && node.format) {
      this.usedFormats.add(node.format);
      return this.applyNullish(formatTypeName(node.format), node, asProperty);
    }

    return this.applyNullish('string', node, asProperty);
  }

  private resolveNumberType(node: JsonAstNode, asProperty: boolean): string {
    if (this.options.detectFormats && node.format === 'timestamp') {
      this.usedFormats.add('timestamp');
      return this.applyNullish('Timestamp', node, asProperty);
    }

    return this.applyNullish('number', node, asProperty);
  }

  private resolveEnumType(literals: string[], preferredName: string): string {
    const signature = [...literals].sort().join('\0');
    const existing = this.enumSignatureToName.get(signature);
    if (existing) {
      return existing;
    }

    const name = allocateUniqueName(preferredName || 'Status', this.usedNames);
    this.enumSignatureToName.set(signature, name);
    this.enums.push({
      name,
      literals: [...literals],
      kind: this.options.enumStyle,
    });
    return name;
  }

  private applyNullish(
    type: string,
    node: JsonAstNode,
    asProperty: boolean,
  ): string {
    const withNull = withNullability(
      type,
      node.nullable || node.type === 'null',
    );
    return withUndefinability(
      withNull,
      Boolean(node.undefinable) || node.type === 'undefined',
      asProperty || node.optional,
    );
  }

  private resolveUnion(
    node: JsonAstNode,
    preferredName: string,
    asProperty: boolean,
  ): string {
    const variants = node.variants ?? [];
    if (variants.length === 0) {
      return this.applyNullish(DEFAULT_NULLISH_TYPE, node, asProperty);
    }

    if (variants.length === 1) {
      return this.resolveType(
        {
          ...variants[0],
          optional: variants[0].optional || node.optional,
          nullable: variants[0].nullable || node.nullable,
          undefinable: Boolean(variants[0].undefinable || node.undefinable),
        },
        preferredName,
        asProperty,
      );
    }

    const parts = variants.map((variant, index) =>
      this.resolveType(
        {
          ...variant,
          nullable: false,
          undefinable: false,
        },
        index === 0 ? preferredName : `${preferredName}${index + 1}`,
        false,
      ),
    );

    const uniqueParts = dedupeUnionParts(parts);
    if (uniqueParts.length === 1) {
      return this.applyNullish(uniqueParts[0], node, asProperty);
    }

    return this.applyNullish(uniqueParts.join(' | '), node, asProperty);
  }

  private resolveObjectType(node: JsonAstNode, preferredName: string): string {
    const signature = computeSignature({
      ...node,
      nullable: false,
      undefinable: false,
      optional: false,
    });

    const existing = this.signatureToName.get(signature);
    if (existing) {
      return existing;
    }

    const name = allocateUniqueName(preferredName, this.usedNames);
    this.signatureToName.set(signature, name);

    const children = node.children ?? {};
    let entries = Object.entries(children);

    if (this.options.sortProperties === 'alphabetical') {
      entries = [...entries].sort(([left], [right]) =>
        left.localeCompare(right, undefined, { sensitivity: 'base' }),
      );
    }

    const properties: RenderProperty[] = entries.map(([key, child]) => {
      const optional =
        child.optional ||
        child.type === 'undefined' ||
        Boolean(child.undefinable) ||
        this.options.optionalProperties;

      return {
        name: formatPropertyName(key, this.options.quoteStyle),
        optional,
        type: this.resolveType(
          child,
          this.nestedPreferredName(key, child),
          true,
        ),
      };
    });

    this.declarations.push({ name, properties });
    return name;
  }

  private nestedPreferredName(propertyKey: string, child: JsonAstNode): string {
    if (child.type === 'array') {
      return toArrayItemTypeName(propertyKey);
    }
    return toObjectTypeName(propertyKey);
  }
}

function unknownNode(): JsonAstNode {
  return { type: 'unknown', optional: false, nullable: false };
}

function dedupeUnionParts(parts: string[]): string[] {
  const unique = [...new Set(parts.filter(Boolean))];

  const rank = (type: string): number => {
    if (type === 'string') {
      return 0;
    }
    if (type === 'number') {
      return 1;
    }
    if (type === 'boolean') {
      return 2;
    }
    if (type === 'unknown') {
      return 5;
    }
    if (type.endsWith('[]') || type.includes(')[]')) {
      return 4;
    }
    return 3;
  };

  return unique.sort((left, right) => {
    const delta = rank(left) - rank(right);
    return delta !== 0 ? delta : left.localeCompare(right);
  });
}

/**
 * Generate TypeScript interfaces from an inferred AST.
 */
export function generateInterfacesFromAst(
  ast: JsonAstNode,
  options: GenerateOptions,
): GenerateResult {
  return new InterfaceGenerator(options).generate(ast);
}
