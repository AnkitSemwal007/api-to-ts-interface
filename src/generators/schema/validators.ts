/**
 * Render SchemaBundle as lightweight runtime validators (no deps).
 */

import type { GenerateOptions, GenerateResult } from '../../types';
import type { JsonAstNode } from '../../types/ast';
import { buildSchemaBundle } from './buildBundle';
import type { SchemaBundle, SchemaIr } from './ir';
import {
  exportKeyword,
  indent,
  joinBlocks,
  quoteString,
  styleMeta,
} from './renderUtils';

export function generateValidatorsFromAst(
  ast: JsonAstNode,
  options: GenerateOptions,
): GenerateResult {
  const bundle = buildSchemaBundle(ast, options);
  return {
    interfaces: renderValidators(bundle, options),
    rootName: bundle.rootName,
    warnings: bundle.warnings,
  };
}

function renderValidators(
  bundle: SchemaBundle,
  options: GenerateOptions,
): string {
  const { indentSize, quoteStyle, useExport } = styleMeta(options);
  const exp = exportKeyword(useExport);
  const blocks: string[] = [
    '/** Runtime validators generated from JSON — zero dependencies. */',
    `${exp}type ValidationResult = { ok: true } | { ok: false; path: string; message: string };`,
    [
      'function fail(path: string, message: string): ValidationResult {',
      `${indent(1, indentSize)}return { ok: false, path, message };`,
      '}',
      '',
      'function ok(): ValidationResult {',
      `${indent(1, indentSize)}return { ok: true };`,
      '}',
    ].join('\n'),
  ];

  for (const entry of bundle.enums) {
    const values = entry.literals
      .map((literal) => quoteString(literal, quoteStyle))
      .join(', ');
    blocks.push(
      [
        `${exp}const ${entry.name}Values = [${values}] as const;`,
        `${exp}type ${entry.name} = (typeof ${entry.name}Values)[number];`,
        `${exp}function is${entry.name}(value: unknown): value is ${entry.name} {`,
        `${indent(1, indentSize)}return typeof value === ${quoteString('string', quoteStyle)} && (${entry.name}Values as readonly string[]).includes(value);`,
        '}',
      ].join('\n'),
    );
  }

  for (const object of bundle.objects) {
    const checks = object.properties.map((property) => {
      const keyLit = quoteString(property.key, quoteStyle);
      const access = `record[${keyLit}]`;
      const pathExpr = `path + ${quoteString(`.${property.key}`, quoteStyle)}`;
      const check = renderCheck(
        property.value,
        access,
        pathExpr,
        indentSize,
        quoteStyle,
      );

      if (property.optional) {
        return [
          `${indent(1, indentSize)}if (${access} !== undefined) {`,
          ...check.map((line) => `${indent(1, indentSize)}${line}`),
          `${indent(1, indentSize)}}`,
        ].join('\n');
      }

      return [
        `${indent(1, indentSize)}if (!(${keyLit} in record)) {`,
        `${indent(2, indentSize)}return fail(${pathExpr}, ${quoteString('missing required property', quoteStyle)});`,
        `${indent(1, indentSize)}}`,
        ...check,
      ].join('\n');
    });

    blocks.push(
      [
        `${exp}function validate${object.name}(value: unknown, path = ${quoteString(object.name, quoteStyle)}): ValidationResult {`,
        `${indent(1, indentSize)}if (value === null || typeof value !== ${quoteString('object', quoteStyle)} || Array.isArray(value)) {`,
        `${indent(2, indentSize)}return fail(path, ${quoteString('expected object', quoteStyle)});`,
        `${indent(1, indentSize)}}`,
        `${indent(1, indentSize)}const record = value as Record<string, unknown>;`,
        ...checks,
        `${indent(1, indentSize)}return ok();`,
        '}',
        '',
        `${exp}function is${object.name}(value: unknown): boolean {`,
        `${indent(1, indentSize)}return validate${object.name}(value).ok;`,
        '}',
      ].join('\n'),
    );
  }

  if (bundle.root.kind !== 'ref') {
    const check = renderCheck(
      bundle.root,
      'value',
      quoteString(bundle.rootName, quoteStyle),
      indentSize,
      quoteStyle,
    );
    blocks.push(
      [
        `${exp}function validate${bundle.rootName}(value: unknown, path = ${quoteString(bundle.rootName, quoteStyle)}): ValidationResult {`,
        ...check,
        `${indent(1, indentSize)}return ok();`,
        '}',
        '',
        `${exp}function is${bundle.rootName}(value: unknown): boolean {`,
        `${indent(1, indentSize)}return validate${bundle.rootName}(value).ok;`,
        '}',
      ].join('\n'),
    );
  }

  return joinBlocks(blocks);
}

function renderCheck(
  ir: SchemaIr,
  valueExpr: string,
  pathExpr: string,
  indentSize: number,
  quoteStyle: 'single' | 'double',
): string[] {
  const i1 = indent(1, indentSize);

  switch (ir.kind) {
    case 'ref':
      return [
        `${i1}{`,
        `${indent(2, indentSize)}const result = validate${ir.name}(${valueExpr}, ${pathExpr});`,
        `${indent(2, indentSize)}if (!result.ok) return result;`,
        `${i1}}`,
      ];
    case 'string':
      return [
        `${i1}if (typeof ${valueExpr} !== ${quoteString('string', quoteStyle)}) {`,
        `${indent(2, indentSize)}return fail(${pathExpr}, ${quoteString('expected string', quoteStyle)});`,
        `${i1}}`,
      ];
    case 'number':
      return [
        `${i1}if (typeof ${valueExpr} !== ${quoteString('number', quoteStyle)} || Number.isNaN(${valueExpr})) {`,
        `${indent(2, indentSize)}return fail(${pathExpr}, ${quoteString('expected number', quoteStyle)});`,
        `${i1}}`,
      ];
    case 'boolean':
      return [
        `${i1}if (typeof ${valueExpr} !== ${quoteString('boolean', quoteStyle)}) {`,
        `${indent(2, indentSize)}return fail(${pathExpr}, ${quoteString('expected boolean', quoteStyle)});`,
        `${i1}}`,
      ];
    case 'null':
      return [
        `${i1}if (${valueExpr} !== null) {`,
        `${indent(2, indentSize)}return fail(${pathExpr}, ${quoteString('expected null', quoteStyle)});`,
        `${i1}}`,
      ];
    case 'undefined':
      return [
        `${i1}if (${valueExpr} !== undefined) {`,
        `${indent(2, indentSize)}return fail(${pathExpr}, ${quoteString('expected undefined', quoteStyle)});`,
        `${i1}}`,
      ];
    case 'unknown':
      return [];
    case 'array': {
      const itemChecks = renderCheck(
        ir.items,
        'item',
        `${pathExpr} + ${quoteString('[', quoteStyle)} + index + ${quoteString(']', quoteStyle)}`,
        indentSize,
        quoteStyle,
      );
      return [
        `${i1}if (!Array.isArray(${valueExpr})) {`,
        `${indent(2, indentSize)}return fail(${pathExpr}, ${quoteString('expected array', quoteStyle)});`,
        `${i1}}`,
        `${i1}for (let index = 0; index < ${valueExpr}.length; index += 1) {`,
        `${indent(2, indentSize)}const item = ${valueExpr}[index];`,
        ...itemChecks.map((line) => `${indent(1, indentSize)}${line}`),
        `${i1}}`,
      ];
    }
    case 'union': {
      if (ir.variants.length === 1) {
        return renderCheck(
          ir.variants[0],
          valueExpr,
          pathExpr,
          indentSize,
          quoteStyle,
        );
      }
      const hasNull = ir.variants.some((variant) => variant.kind === 'null');
      const nonNull = ir.variants.filter((variant) => variant.kind !== 'null');
      if (hasNull && nonNull.length === 1) {
        return [
          `${i1}if (${valueExpr} !== null) {`,
          ...renderCheck(
            nonNull[0],
            valueExpr,
            pathExpr,
            indentSize,
            quoteStyle,
          ).map((line) => `${indent(1, indentSize)}${line}`),
          `${i1}}`,
        ];
      }
      return [
        `${i1}// union — accept any JSON value at runtime`,
      ];
    }
    case 'object':
      return renderCheck(
        { kind: 'ref', name: ir.name },
        valueExpr,
        pathExpr,
        indentSize,
        quoteStyle,
      );
    default:
      return [];
  }
}
