/**
 * Intermediate representation shared by Zod / Yup / io-ts / runtime validators.
 * Built once from JsonAstNode, then rendered by format-specific emitters.
 */

import type { ValueFormat } from '../../types/formats';

export type SchemaIr =
  | { kind: 'string'; format?: ValueFormat; literals?: string[] }
  | { kind: 'number'; format?: ValueFormat }
  | { kind: 'boolean' }
  | { kind: 'null' }
  | { kind: 'undefined' }
  | { kind: 'unknown' }
  | { kind: 'array'; items: SchemaIr }
  | { kind: 'union'; variants: SchemaIr[] }
  | { kind: 'ref'; name: string }
  | {
      kind: 'object';
      name: string;
      properties: SchemaPropertyIr[];
    };

export interface SchemaPropertyIr {
  key: string;
  optional: boolean;
  value: SchemaIr;
}

export interface SchemaEnumIr {
  name: string;
  literals: string[];
}

export interface SchemaBundle {
  rootName: string;
  root: SchemaIr;
  objects: Array<{
    name: string;
    properties: SchemaPropertyIr[];
  }>;
  enums: SchemaEnumIr[];
  warnings: string[];
}
