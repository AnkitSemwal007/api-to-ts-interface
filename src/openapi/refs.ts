/**
 * OpenAPI $ref helpers — preserve named schema references.
 */

import { toPascalCase } from '../generators/naming';
import type { OpenApiDocument, SchemaObject } from './types';
import { getNamedSchemas } from './detect';

export interface ResolvedRef {
  /** Original $ref string */
  ref: string;
  /** TypeScript type name to emit (e.g. User) */
  typeName: string;
  /** Pointer path inside the document */
  pointer: string;
  /** Target schema when resolvable inside the document */
  schema?: SchemaObject;
}

/**
 * Parse a $ref into a TypeScript-friendly type name.
 * `#/components/schemas/User` → `User`
 * `#/definitions/Pet` → `Pet`
 */
export function refToTypeName(ref: string): string {
  const trimmed = ref.trim();
  const hashIndex = trimmed.indexOf('#');
  const pointer = hashIndex >= 0 ? trimmed.slice(hashIndex + 1) : trimmed;
  const segments = pointer.split('/').filter(Boolean);
  const last = segments[segments.length - 1] ?? 'Ref';
  // JSON Pointer escapes
  const unescaped = last.replace(/~1/g, '/').replace(/~0/g, '~');
  return toPascalCase(unescaped);
}

/**
 * Resolve a local $ref against the OpenAPI document.
 * External refs are preserved as type names only.
 */
export function resolveRef(
  ref: string,
  document: OpenApiDocument,
): ResolvedRef {
  const typeName = refToTypeName(ref);
  const hashIndex = ref.indexOf('#');

  if (hashIndex < 0 || (hashIndex > 0 && !ref.startsWith('#'))) {
    // External or non-pointer ref — keep the name, no inline schema
    return { ref, typeName, pointer: '' };
  }

  const pointer = ref.slice(hashIndex + 1);
  const schema = lookupPointer(document, pointer);

  return {
    ref,
    typeName,
    pointer,
    schema,
  };
}

/**
 * Look up a JSON Pointer within the document (e.g. `/components/schemas/User`).
 */
export function lookupPointer(
  document: OpenApiDocument,
  pointer: string,
): SchemaObject | undefined {
  const segments = pointer
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));

  let current: unknown = document;
  for (const segment of segments) {
    if (!isPlainObject(current) && !Array.isArray(current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }

  if (current && typeof current === 'object' && !Array.isArray(current)) {
    return current as SchemaObject;
  }

  return undefined;
}

/**
 * True when every named schema name is already registered for generation.
 */
export function listSchemaNames(document: OpenApiDocument): string[] {
  return Object.keys(getNamedSchemas(document));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
