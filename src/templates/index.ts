/**
 * Templates for emitting readable TypeScript declarations.
 */

import type {
  DeclarationKind,
  GenerateOptions,
  IndentationSize,
  QuoteStyle,
} from '../types';

export interface RenderProperty {
  /** Already-formatted property key (quoted if needed). */
  name: string;
  type: string;
  optional: boolean;
}

export interface RenderStyle {
  useExport: boolean;
  declarationKind: DeclarationKind;
  indentation: IndentationSize;
  semicolons: boolean;
  generateReadonly: boolean;
}

/**
 * Default concrete type used when only `null` / `undefined` was observed.
 */
export const DEFAULT_NULLISH_TYPE = 'string';

export function styleFromOptions(options: GenerateOptions): RenderStyle {
  return {
    useExport: options.useExport,
    declarationKind: options.declarationKind,
    indentation: options.indentation,
    semicolons: options.semicolons,
    generateReadonly: options.generateReadonly,
  };
}

/**
 * Render a named object shape as `interface` or `type`.
 */
export function renderDeclaration(
  name: string,
  properties: RenderProperty[],
  style: RenderStyle,
): string {
  if (style.declarationKind === 'type') {
    return renderTypeObject(name, properties, style);
  }
  return renderInterface(name, properties, style);
}

/**
 * Render a single `interface` declaration.
 */
export function renderInterface(
  name: string,
  properties: RenderProperty[],
  style: RenderStyle | boolean,
): string {
  const resolved = normalizeStyle(style);
  const keyword = resolved.useExport ? 'export interface' : 'interface';
  return renderObjectLike(keyword, name, properties, resolved, 'interface');
}

/**
 * Render `type Name = { ... }`.
 */
export function renderTypeObject(
  name: string,
  properties: RenderProperty[],
  style: RenderStyle | boolean,
): string {
  const resolved = normalizeStyle(style);
  const keyword = resolved.useExport ? 'export type' : 'type';
  return renderObjectLike(keyword, name, properties, resolved, 'type');
}

/**
 * Render a `type` alias to an expression (arrays / primitives at root).
 */
export function renderTypeAlias(
  name: string,
  type: string,
  style: RenderStyle | boolean,
): string {
  const resolved = normalizeStyle(style);
  const keyword = resolved.useExport ? 'export type' : 'type';
  const semi = resolved.semicolons ? ';' : '';
  return `${keyword} ${name} = ${type}${semi}`;
}

function renderObjectLike(
  keyword: string,
  name: string,
  properties: RenderProperty[],
  style: RenderStyle,
  kind: DeclarationKind,
): string {
  const indent = ' '.repeat(style.indentation);
  const semi = style.semicolons ? ';' : '';

  if (properties.length === 0) {
    if (kind === 'type') {
      return `${keyword} ${name} = {}${semi}`;
    }
    return `${keyword} ${name} {}`;
  }

  const body = properties
    .map((property) => {
      const optionalMark = property.optional ? '?' : '';
      const readonlyMark = style.generateReadonly ? 'readonly ' : '';
      return `${indent}${readonlyMark}${property.name}${optionalMark}: ${property.type}${semi}`;
    })
    .join('\n');

  if (kind === 'type') {
    return `${keyword} ${name} = {\n${body}\n}${semi}`;
  }

  return `${keyword} ${name} {\n${body}\n}`;
}

function normalizeStyle(style: RenderStyle | boolean): RenderStyle {
  if (typeof style === 'boolean') {
    return {
      useExport: style,
      declarationKind: 'interface',
      indentation: 2,
      semicolons: true,
      generateReadonly: false,
    };
  }
  return style;
}

/**
 * Join multiple declarations into a single source string.
 */
export function joinInterfaces(parts: string[]): string {
  return parts.filter((part) => part.trim().length > 0).join('\n\n');
}

/**
 * Wrap a type in parentheses when required before appending `[]`.
 */
export function asArrayType(itemType: string): string {
  const needsParens =
    itemType.includes('|') ||
    itemType.includes('&') ||
    itemType.includes('=>') ||
    /\s/.test(itemType);

  return needsParens ? `(${itemType})[]` : `${itemType}[]`;
}

/**
 * Append `| null` when the value is nullable.
 */
export function withNullability(type: string, nullable: boolean): string {
  if (
    !nullable ||
    type === 'null' ||
    type.endsWith('| null') ||
    type.includes('| null')
  ) {
    return type;
  }
  return `${type} | null`;
}

/**
 * Append `| undefined` when observed and the property is not already optional via `?`.
 */
export function withUndefinability(
  type: string,
  undefinable: boolean,
  alreadyOptional: boolean,
): string {
  if (!undefinable || alreadyOptional) {
    return type;
  }
  if (type === 'undefined' || type.includes('| undefined')) {
    return type;
  }
  return `${type} | undefined`;
}

/**
 * Render `type Name = "A" | "B"`.
 */
export function renderStringUnionType(
  name: string,
  literals: string[],
  style: RenderStyle,
  quoteStyle: QuoteStyle,
): string {
  const keyword = style.useExport ? 'export type' : 'type';
  const semi = style.semicolons ? ';' : '';
  const indent = ' '.repeat(style.indentation);
  const members = [...literals]
    .sort((left, right) => left.localeCompare(right))
    .map((value) => `${indent}| ${quoteLiteral(value, quoteStyle)}`)
    .join('\n');

  return `${keyword} ${name} =\n${members}${semi}`;
}

/**
 * Render a string enum declaration.
 */
export function renderStringEnum(
  name: string,
  literals: string[],
  style: RenderStyle,
  quoteStyle: QuoteStyle,
): string {
  const keyword = style.useExport ? 'export enum' : 'enum';
  const indent = ' '.repeat(style.indentation);
  const semi = style.semicolons ? ';' : '';

  const body = [...literals]
    .sort((left, right) => left.localeCompare(right))
    .map((value) => {
      const member = toEnumMemberName(value);
      return `${indent}${member} = ${quoteLiteral(value, quoteStyle)}${semi}`;
    })
    .join('\n');

  return `${keyword} ${name} {\n${body}\n}`;
}

/**
 * Render a format alias such as `export type Email = string`.
 */
export function renderFormatAlias(
  name: string,
  baseType: 'string' | 'number',
  style: RenderStyle,
): string {
  return renderTypeAlias(name, baseType, style);
}

export function quoteLiteral(value: string, quoteStyle: QuoteStyle): string {
  const quote = quoteStyle === 'single' ? "'" : '"';
  const escaped =
    quoteStyle === 'single'
      ? value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
      : value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `${quote}${escaped}${quote}`;
}

/**
 * Convert an enum value into a valid TypeScript enum member name.
 */
export function toEnumMemberName(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!cleaned) {
    return 'Value';
  }

  if (/^[0-9]/.test(cleaned)) {
    return `Value_${cleaned}`;
  }

  // Prefer PascalCase for mixed/identifier values when they contain separators
  if (cleaned.includes('_')) {
    return cleaned
      .split('_')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join('');
  }

  return cleaned;
}
