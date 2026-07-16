/**
 * Generate TypeScript interfaces / types / enums from an OpenAPI document.
 *
 * - Preserves `$ref` as named type references (does not force-inline)
 * - Supports `oneOf` (union), `anyOf` (union), `allOf` (intersection / merge)
 * - Emits enums according to `GenerateOptions.enumStyle`
 */

import type { GenerateOptions, GenerateResult, QuoteStyle } from '../types';
import {
  allocateUniqueName,
  formatPropertyName,
  toPascalCase,
} from '../generators/naming';
import {
  joinInterfaces,
  quoteLiteral,
  renderDeclaration,
  renderFormatAlias,
  renderStringEnum,
  renderStringUnionType,
  renderTypeAlias,
  styleFromOptions,
  type RenderProperty,
  type RenderStyle,
} from '../templates';
import { getNamedSchemas } from './detect';
import { resolveRef } from './refs';
import type { OpenApiDocument, SchemaObject } from './types';

interface PendingInterface {
  name: string;
  properties: RenderProperty[];
}

interface PendingTypeAlias {
  name: string;
  type: string;
}

interface PendingEnum {
  name: string;
  literals: string[];
}

interface GeneratorContext {
  document: OpenApiDocument;
  options: GenerateOptions;
  style: RenderStyle;
  usedNames: Set<string>;
  /** Original schema key → emitted TypeScript name */
  schemaNames: Map<string, string>;
  interfaces: PendingInterface[];
  typeAliases: PendingTypeAlias[];
  enums: PendingEnum[];
  warnings: string[];
  emitting: Set<string>;
  emitted: Set<string>;
  usedFormats: Set<string>;
}

/**
 * Generate TypeScript declarations from an OpenAPI / Swagger document.
 */
export function generateFromOpenApi(
  document: OpenApiDocument,
  options: GenerateOptions,
): GenerateResult {
  const named = getNamedSchemas(document);
  const keys = Object.keys(named);

  const ctx: GeneratorContext = {
    document,
    options,
    style: styleFromOptions(options),
    usedNames: new Set(),
    schemaNames: new Map(),
    interfaces: [],
    typeAliases: [],
    enums: [],
    warnings: [],
    emitting: new Set(),
    emitted: new Set(),
    usedFormats: new Set(),
  };

  if (keys.length === 0) {
    ctx.warnings.push(
      'OpenAPI document has no components.schemas / definitions to generate.',
    );
    return {
      interfaces: '',
      rootName: options.rootName,
      warnings: ctx.warnings,
    };
  }

  for (const key of keys) {
    ensureNamedSchema(ctx, key);
  }

  const rootName = ctx.schemaNames.get(keys[0]) ?? toPascalCase(keys[0]);

  return {
    interfaces: joinInterfaces(renderAll(ctx)),
    rootName,
    warnings: ctx.warnings,
  };
}

function ensureNamedSchema(ctx: GeneratorContext, rawKey: string): string {
  const cached = ctx.schemaNames.get(rawKey);
  if (cached) {
    return cached;
  }

  const named = getNamedSchemas(ctx.document);
  const schema = named[rawKey];
  const typeName = allocateUniqueName(toPascalCase(rawKey), ctx.usedNames);
  ctx.schemaNames.set(rawKey, typeName);

  if (ctx.emitted.has(typeName)) {
    return typeName;
  }

  if (ctx.emitting.has(typeName)) {
    // Cycle — return the name; declaration will complete on the outer call
    return typeName;
  }

  if (!schema) {
    ctx.warnings.push(`Schema "${rawKey}" could not be resolved.`);
    ctx.typeAliases.push({ name: typeName, type: 'unknown' });
    ctx.emitted.add(typeName);
    return typeName;
  }

  ctx.emitting.add(typeName);
  emitSchemaAsDeclaration(ctx, typeName, schema);
  ctx.emitting.delete(typeName);
  ctx.emitted.add(typeName);
  return typeName;
}

function emitSchemaAsDeclaration(
  ctx: GeneratorContext,
  typeName: string,
  schema: SchemaObject,
): void {
  if (schema.$ref && isOnlyRef(schema)) {
    const target = typeFromRef(ctx, schema.$ref);
    ctx.typeAliases.push({ name: typeName, type: target });
    return;
  }

  if (schema.enum && schema.enum.length > 0) {
    emitEnumDeclaration(ctx, typeName, schema.enum);
    return;
  }

  if (schema.oneOf && schema.oneOf.length > 0) {
    ctx.typeAliases.push({
      name: typeName,
      type: withNullable(
        composeUnion(ctx, schema.oneOf, typeName, 'OneOf'),
        isNullable(schema),
      ),
    });
    return;
  }

  if (schema.anyOf && schema.anyOf.length > 0) {
    ctx.typeAliases.push({
      name: typeName,
      type: withNullable(
        composeUnion(ctx, schema.anyOf, typeName, 'AnyOf'),
        isNullable(schema),
      ),
    });
    return;
  }

  if (schema.allOf && schema.allOf.length > 0) {
    emitAllOfDeclaration(ctx, typeName, schema);
    return;
  }

  const types = normalizeTypes(schema.type);

  if (
    types.includes('object') ||
    schema.properties ||
    schema.additionalProperties !== undefined
  ) {
    emitObjectInterface(ctx, typeName, schema);
    return;
  }

  if (types.includes('array')) {
    const items = Array.isArray(schema.items) ? schema.items[0] : schema.items;
    const itemType = schemaToType(ctx, items, `${typeName}Item`);
    ctx.typeAliases.push({
      name: typeName,
      type: withNullable(asArray(itemType), isNullable(schema)),
    });
    return;
  }

  ctx.typeAliases.push({
    name: typeName,
    type: schemaToType(ctx, schema, typeName),
  });
}

function emitAllOfDeclaration(
  ctx: GeneratorContext,
  typeName: string,
  schema: SchemaObject,
): void {
  const parts = schema.allOf ?? [];
  const intersectionParts: string[] = [];
  const objectParts: SchemaObject[] = [];

  for (const part of parts) {
    if (part.$ref && isOnlyRef(part)) {
      intersectionParts.push(typeFromRef(ctx, part.$ref));
      continue;
    }

    if (isObjectSchema(part)) {
      objectParts.push(part);
      continue;
    }

    intersectionParts.push(
      schemaToType(ctx, part, `${typeName}Part`),
    );
  }

  if (objectParts.length > 0) {
    const merged = mergeObjectSchemas(objectParts);
    if (intersectionParts.length === 0) {
      emitObjectInterface(ctx, typeName, {
        ...merged,
        nullable: schema.nullable,
      });
      return;
    }

    const extraName = allocateUniqueName(`${typeName}Extensions`, ctx.usedNames);
    emitObjectInterface(ctx, extraName, merged);
    intersectionParts.push(extraName);
  }

  if (intersectionParts.length > 0) {
    ctx.typeAliases.push({
      name: typeName,
      type: withNullable(intersectionParts.join(' & '), isNullable(schema)),
    });
    return;
  }

  emitObjectInterface(ctx, typeName, mergeObjectSchemas(parts));
}

function emitObjectInterface(
  ctx: GeneratorContext,
  typeName: string,
  schema: SchemaObject,
): void {
  const required = new Set(schema.required ?? []);
  const entries = Object.entries(schema.properties ?? {});
  const sorted =
    ctx.options.sortProperties === 'alphabetical'
      ? [...entries].sort(([left], [right]) =>
          left.localeCompare(right, undefined, { sensitivity: 'base' }),
        )
      : entries;

  const properties: RenderProperty[] = sorted.map(([key, propSchema]) => ({
    name: formatPropertyName(key, ctx.options.quoteStyle),
    optional: !required.has(key) || ctx.options.optionalProperties,
    type: schemaToType(ctx, propSchema, `${typeName}${toPascalCase(key)}`),
  }));

  if (
    schema.additionalProperties &&
    typeof schema.additionalProperties === 'object'
  ) {
    properties.push({
      name: '[key: string]',
      optional: false,
      type: schemaToType(
        ctx,
        schema.additionalProperties,
        `${typeName}Additional`,
      ),
    });
  } else if (schema.additionalProperties === true && properties.length === 0) {
    properties.push({
      name: '[key: string]',
      optional: false,
      type: 'unknown',
    });
  }

  ctx.interfaces.push({ name: typeName, properties });
}

function emitEnumDeclaration(
  ctx: GeneratorContext,
  typeName: string,
  values: unknown[],
): void {
  const stringLiterals = values.filter(
    (value): value is string => typeof value === 'string',
  );
  const allStrings =
    stringLiterals.length === values.length && values.length > 0;

  if (allStrings) {
    ctx.enums.push({ name: typeName, literals: stringLiterals });
    return;
  }

  const parts = values.map((value) =>
    literalToTs(value, ctx.options.quoteStyle),
  );
  ctx.typeAliases.push({
    name: typeName,
    type: parts.join(' | ') || 'never',
  });
}

function schemaToType(
  ctx: GeneratorContext,
  schema: SchemaObject | undefined,
  anonymousHint: string,
): string {
  if (!schema) {
    return 'unknown';
  }

  if (schema.$ref) {
    return withNullable(typeFromRef(ctx, schema.$ref), isNullable(schema));
  }

  if (schema.enum && schema.enum.length > 0) {
    const stringLiterals = schema.enum.filter(
      (value): value is string => typeof value === 'string',
    );
    const allStrings =
      stringLiterals.length === schema.enum.length && schema.enum.length > 0;

    // Anonymous enums inline as string unions to avoid noisy helper types.
    if (allStrings) {
      return withNullable(
        stringLiterals
          .map((value) => literalToTs(value, ctx.options.quoteStyle))
          .join(' | '),
        isNullable(schema),
      );
    }

    const anonName = allocateUniqueName(
      toPascalCase(anonymousHint) || 'Enum',
      ctx.usedNames,
    );
    emitEnumDeclaration(ctx, anonName, schema.enum);
    return withNullable(anonName, isNullable(schema));
  }

  if (schema.const !== undefined) {
    return withNullable(
      literalToTs(schema.const, ctx.options.quoteStyle),
      isNullable(schema),
    );
  }

  if (schema.oneOf && schema.oneOf.length > 0) {
    return withNullable(
      composeUnion(ctx, schema.oneOf, anonymousHint, 'OneOf'),
      isNullable(schema),
    );
  }

  if (schema.anyOf && schema.anyOf.length > 0) {
    return withNullable(
      composeUnion(ctx, schema.anyOf, anonymousHint, 'AnyOf'),
      isNullable(schema),
    );
  }

  if (schema.allOf && schema.allOf.length > 0) {
    const parts = schema.allOf.map((entry, index) =>
      schemaToType(ctx, entry, `${anonymousHint}AllOf${index + 1}`),
    );
    return withNullable(parts.join(' & '), isNullable(schema));
  }

  const types = normalizeTypes(schema.type);

  if (types.includes('array')) {
    const items = Array.isArray(schema.items) ? schema.items[0] : schema.items;
    const itemType = schemaToType(ctx, items, `${anonymousHint}Item`);
    return withNullable(
      asArray(itemType),
      isNullable(schema) || types.includes('null'),
    );
  }

  if (types.includes('object') || schema.properties) {
    if (!schema.properties || Object.keys(schema.properties).length === 0) {
      if (schema.additionalProperties) {
        const valueType =
          schema.additionalProperties === true
            ? 'unknown'
            : schemaToType(
                ctx,
                schema.additionalProperties,
                `${anonymousHint}Value`,
              );
        return withNullable(
          `Record<string, ${valueType}>`,
          isNullable(schema) || types.includes('null'),
        );
      }
      return withNullable(
        'Record<string, unknown>',
        isNullable(schema) || types.includes('null'),
      );
    }

    const anonName = allocateUniqueName(
      toPascalCase(anonymousHint) || 'Object',
      ctx.usedNames,
    );
    emitObjectInterface(ctx, anonName, schema);
    return withNullable(
      anonName,
      isNullable(schema) || types.includes('null'),
    );
  }

  return withNullable(
    mapPrimitive(types, schema.format, ctx),
    isNullable(schema) || types.includes('null'),
  );
}

function composeUnion(
  ctx: GeneratorContext,
  schemas: SchemaObject[],
  hint: string,
  label: string,
): string {
  return schemas
    .map((entry, index) =>
      schemaToType(ctx, entry, `${hint}${label}${index + 1}`),
    )
    .join(' | ');
}

function typeFromRef(ctx: GeneratorContext, ref: string): string {
  const resolved = resolveRef(ref, ctx.document);
  const named = getNamedSchemas(ctx.document);

  // Match schema key by PascalCase or exact name
  const key =
    Object.keys(named).find(
      (name) =>
        name === resolved.typeName ||
        toPascalCase(name) === resolved.typeName,
    ) ??
    Object.keys(named).find((name) => {
      const pointerName = resolved.pointer.split('/').filter(Boolean).pop();
      return pointerName === name;
    });

  if (key) {
    return ensureNamedSchema(ctx, key);
  }

  if (resolved.schema) {
    // Inline-defined via pointer but not in schemas map — emit under ref name
    const typeName = allocateUniqueName(resolved.typeName, ctx.usedNames);
    if (!ctx.emitted.has(typeName) && !ctx.emitting.has(typeName)) {
      ctx.emitting.add(typeName);
      emitSchemaAsDeclaration(ctx, typeName, resolved.schema);
      ctx.emitting.delete(typeName);
      ctx.emitted.add(typeName);
    }
    return typeName;
  }

  ctx.warnings.push(
    `Unresolved $ref "${ref}" — emitting type name "${resolved.typeName}".`,
  );

  if (!ctx.emitted.has(resolved.typeName)) {
    allocateUniqueName(resolved.typeName, ctx.usedNames);
    ctx.typeAliases.push({ name: resolved.typeName, type: 'unknown' });
    ctx.emitted.add(resolved.typeName);
  }

  return resolved.typeName;
}

function mapPrimitive(
  types: string[],
  format: string | undefined,
  ctx: GeneratorContext,
): string {
  const primary =
    types.find((type) => type !== 'null') ?? types[0] ?? 'unknown';

  if (primary === 'string') {
    if (ctx.options.detectFormats && format) {
      const mapped = mapStringFormat(format);
      if (mapped !== 'string') {
        ctx.usedFormats.add(mapped);
      }
      return mapped;
    }
    return 'string';
  }

  if (primary === 'integer' || primary === 'number') {
    return 'number';
  }

  if (primary === 'boolean') {
    return 'boolean';
  }

  if (primary === 'null') {
    return 'null';
  }

  return 'unknown';
}

function mapStringFormat(format: string): string {
  switch (format) {
    case 'date':
      return 'IsoDate';
    case 'date-time':
      return 'IsoDateTime';
    case 'uuid':
      return 'Uuid';
    case 'email':
      return 'Email';
    case 'uri':
    case 'url':
      return 'Url';
    default:
      return 'string';
  }
}

function renderAll(ctx: GeneratorContext): string[] {
  const parts: string[] = [];
  const style = ctx.style;

  const formatBase: Record<string, 'string'> = {
    IsoDate: 'string',
    IsoDateTime: 'string',
    Uuid: 'string',
    Email: 'string',
    Url: 'string',
  };

  for (const [name, base] of Object.entries(formatBase)) {
    if (ctx.usedFormats.has(name)) {
      parts.push(renderFormatAlias(name, base, style));
    }
  }

  for (const pending of ctx.enums) {
    if (ctx.options.enumStyle === 'enum') {
      parts.push(
        renderStringEnum(
          pending.name,
          pending.literals,
          style,
          ctx.options.quoteStyle,
        ),
      );
    } else {
      parts.push(
        renderStringUnionType(
          pending.name,
          pending.literals,
          style,
          ctx.options.quoteStyle,
        ),
      );
    }
  }

  for (const alias of ctx.typeAliases) {
    parts.push(renderTypeAlias(alias.name, alias.type, style));
  }

  for (const iface of ctx.interfaces) {
    parts.push(renderDeclaration(iface.name, iface.properties, style));
  }

  return parts;
}

function isObjectSchema(schema: SchemaObject): boolean {
  const types = normalizeTypes(schema.type);
  return (
    types.includes('object') ||
    Boolean(schema.properties) ||
    schema.additionalProperties !== undefined
  );
}

function mergeObjectSchemas(schemas: SchemaObject[]): SchemaObject {
  const properties: Record<string, SchemaObject> = {};
  const required = new Set<string>();

  for (const schema of schemas) {
    for (const [key, value] of Object.entries(schema.properties ?? {})) {
      properties[key] = value;
    }
    for (const key of schema.required ?? []) {
      required.add(key);
    }
  }

  return {
    type: 'object',
    properties,
    required: [...required],
  };
}

function normalizeTypes(type: string | string[] | undefined): string[] {
  if (!type) {
    return [];
  }
  return Array.isArray(type) ? type : [type];
}

function isNullable(schema: SchemaObject): boolean {
  if (schema.nullable) {
    return true;
  }
  return normalizeTypes(schema.type).includes('null');
}

function withNullable(type: string, nullable: boolean): string {
  if (!nullable || type === 'null' || type.includes('| null')) {
    return type;
  }
  return `${type} | null`;
}

function asArray(itemType: string): string {
  const needsParens =
    itemType.includes('|') ||
    itemType.includes('&') ||
    itemType.includes('=>') ||
    /\s/.test(itemType);
  return needsParens ? `(${itemType})[]` : `${itemType}[]`;
}

function isOnlyRef(schema: SchemaObject): boolean {
  return Object.keys(schema).every(
    (key) =>
      key === '$ref' ||
      key === 'description' ||
      key === 'title' ||
      key === 'nullable',
  );
}

function literalToTs(value: unknown, quoteStyle: QuoteStyle): string {
  if (typeof value === 'string') {
    return quoteLiteral(value, quoteStyle);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value === null) {
    return 'null';
  }
  return 'unknown';
}
