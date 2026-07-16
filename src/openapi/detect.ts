/**
 * Detect OpenAPI 3.x and Swagger 2.0 documents.
 */

import type { OpenApiDocument } from './types';

/**
 * True when the value looks like an OpenAPI / Swagger document root.
 */
export function isOpenApiDocument(value: unknown): value is OpenApiDocument {
  if (!isPlainObject(value)) {
    return false;
  }

  if (typeof value.openapi === 'string' && value.openapi.trim().length > 0) {
    return true;
  }

  if (typeof value.swagger === 'string' && value.swagger.trim().length > 0) {
    return true;
  }

  // Partial schema documents that only expose components/definitions
  if (isPlainObject(value.components) && isPlainObject(value.components.schemas)) {
    return Object.keys(value.components.schemas).length > 0;
  }

  if (isPlainObject(value.definitions) && Object.keys(value.definitions).length > 0) {
    return true;
  }

  return false;
}

/**
 * Collect named schemas from an OpenAPI / Swagger document.
 */
export function getNamedSchemas(
  document: OpenApiDocument,
): Record<string, import('./types').SchemaObject> {
  const fromComponents = document.components?.schemas;
  if (fromComponents && Object.keys(fromComponents).length > 0) {
    return fromComponents;
  }

  const fromDefinitions = document.definitions;
  if (fromDefinitions && Object.keys(fromDefinitions).length > 0) {
    return fromDefinitions;
  }

  return {};
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
