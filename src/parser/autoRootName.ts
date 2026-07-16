/**
 * Infer a human-friendly root type name from JSON shape / context.
 */

import { toObjectTypeName, toPascalCase } from '../generators/naming';
import { API_WRAPPER_KEYS } from './wrappers';

const BORING_KEYS = new Set([
  ...API_WRAPPER_KEYS,
  'items',
  'results',
  'list',
  'rows',
  'records',
  'content',
  'value',
  'values',
  'meta',
  'metadata',
  'pagination',
  'page',
  'error',
  'errors',
  'message',
  'status',
  'success',
  'code',
]);

export interface AutoRootNameOptions {
  /** File basename without extension, when available. */
  fileName?: string;
  /** Fallback when nothing can be inferred. */
  fallback?: string;
}

/**
 * Detect a root interface name from a parsed JSON value.
 *
 * Heuristics (first match wins):
 * 1. OpenAPI / Swagger `info.title`
 * 2. Single top-level object key that wraps an object/array
 * 3. Filename stem (user-response.json → UserResponse)
 * 4. Common entity keys inside wrapper envelopes
 * 5. Fallback (RootModel)
 */
export function detectRootName(
  value: unknown,
  options: AutoRootNameOptions = {},
): string {
  const fallback = options.fallback?.trim() || 'RootModel';

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;

    const openApiTitle = readOpenApiTitle(record);
    if (openApiTitle) {
      return toObjectTypeName(openApiTitle);
    }

    const keys = Object.keys(record);
    if (keys.length === 1) {
      const onlyKey = keys[0];
      const child = record[onlyKey];
      if (isObjectOrArray(child) && !BORING_KEYS.has(onlyKey.toLowerCase())) {
        return toObjectTypeName(onlyKey);
      }
    }

    for (const wrapper of API_WRAPPER_KEYS) {
      if (!(wrapper in record)) {
        continue;
      }
      const nested = record[wrapper];
      const nestedName = nameFromPayload(nested);
      if (nestedName) {
        return nestedName;
      }
    }

    const entityKey = keys.find(
      (key) =>
        !BORING_KEYS.has(key.toLowerCase()) && isObjectOrArray(record[key]),
    );
    if (entityKey) {
      return toObjectTypeName(entityKey);
    }
  }

  if (Array.isArray(value) && value.length > 0) {
    const itemName = nameFromPayload(value[0]);
    if (itemName) {
      return itemName;
    }
  }

  if (options.fileName) {
    const fromFile = nameFromFile(options.fileName);
    if (fromFile) {
      return fromFile;
    }
  }

  return toObjectTypeName(fallback);
}

function readOpenApiTitle(record: Record<string, unknown>): string | undefined {
  const isOpenApi =
    typeof record.openapi === 'string' || typeof record.swagger === 'string';
  if (!isOpenApi) {
    return undefined;
  }
  const info = record.info;
  if (!info || typeof info !== 'object' || Array.isArray(info)) {
    return undefined;
  }
  const title = (info as Record<string, unknown>).title;
  return typeof title === 'string' && title.trim() ? title.trim() : undefined;
}

function nameFromPayload(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return undefined;
    }
    return nameFromPayload(value[0]);
  }

  const keys = Object.keys(value as Record<string, unknown>);
  const hint = keys.find(
    (key) =>
      /id$/i.test(key) ||
      /name$/i.test(key) ||
      key === 'type' ||
      key === 'kind',
  );
  if (hint && /id$/i.test(hint)) {
    const stem = hint.replace(/_?id$/i, '').replace(/Id$/, '');
    if (stem) {
      return toObjectTypeName(stem);
    }
  }

  return undefined;
}

function nameFromFile(fileName: string): string | undefined {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[-_.]+/g, ' ')
    .trim();
  if (!base) {
    return undefined;
  }
  const cleaned = base
    .replace(/\b(response|request|payload|sample|data|json|api)\b/gi, ' ')
    .trim();
  const candidate = cleaned || base;
  const pascal = toPascalCase(candidate);
  return pascal ? toObjectTypeName(pascal) : undefined;
}

function isObjectOrArray(value: unknown): boolean {
  return value !== null && typeof value === 'object';
}
