/**
 * Minimal OpenAPI / Swagger schema types used by the generator.
 */

export interface OpenApiDocument {
  openapi?: string;
  swagger?: string;
  info?: { title?: string; version?: string };
  components?: {
    schemas?: Record<string, SchemaObject>;
  };
  definitions?: Record<string, SchemaObject>;
  paths?: Record<string, unknown>;
}

export interface SchemaObject {
  $ref?: string;
  type?: string | string[];
  format?: string;
  title?: string;
  description?: string;
  properties?: Record<string, SchemaObject>;
  required?: string[];
  items?: SchemaObject | SchemaObject[];
  additionalProperties?: boolean | SchemaObject;
  enum?: unknown[];
  const?: unknown;
  oneOf?: SchemaObject[];
  anyOf?: SchemaObject[];
  allOf?: SchemaObject[];
  not?: SchemaObject;
  nullable?: boolean;
  default?: unknown;
  /** OpenAPI 3.1 */
  prefixItems?: SchemaObject[];
}

export type SchemaComposition = 'oneOf' | 'anyOf' | 'allOf';
