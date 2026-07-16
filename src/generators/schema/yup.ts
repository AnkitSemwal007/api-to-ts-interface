/**
 * Render SchemaBundle as Yup schemas.
 */

import type { GenerateOptions, GenerateResult } from '../../types';
import type { JsonAstNode } from '../../types/ast';
import { buildSchemaBundle } from './buildBundle';
import type { SchemaBundle, SchemaIr } from './ir';
import {
  exportKeyword,
  indent,
  joinBlocks,
  quoteKey,
  quoteString,
  styleMeta,
} from './renderUtils';

export function generateYupFromAst(
  ast: JsonAstNode,
  options: GenerateOptions,
): GenerateResult {
  const bundle = buildSchemaBundle(ast, options);
  return {
    interfaces: renderYup(bundle, options),
    rootName: bundle.rootName,
    warnings: bundle.warnings,
  };
}

function renderYup(bundle: SchemaBundle, options: GenerateOptions): string {
  const { indentSize, quoteStyle, useExport } = styleMeta(options);
  const exp = exportKeyword(useExport);
  const blocks: string[] = ["import * as yup from 'yup';"];

  for (const entry of bundle.enums) {
    const values = entry.literals
      .map((literal) => quoteString(literal, quoteStyle))
      .join(', ');
    blocks.push(
      `${exp}const ${entry.name}Schema = yup.string().oneOf([${values}]).required();`,
    );
  }

  for (const object of bundle.objects) {
    const lines = object.properties.map((property) => {
      let expr = renderExpr(property.value, quoteStyle);
      expr = property.optional
        ? `${expr}.optional()`
        : `${expr}.required()`;
      return `${indent(1, indentSize)}${quoteKey(property.key, quoteStyle)}: ${expr},`;
    });

    blocks.push(
      [
        `${exp}const ${object.name}Schema = yup.object({`,
        ...lines,
        '});',
      ].join('\n'),
    );
  }

  if (bundle.root.kind !== 'ref') {
    blocks.push(
      `${exp}const ${bundle.rootName}Schema = ${renderExpr(bundle.root, quoteStyle)};`,
    );
  }

  return joinBlocks(blocks);
}

function renderExpr(ir: SchemaIr, quoteStyle: 'single' | 'double'): string {
  switch (ir.kind) {
    case 'ref':
      return ir.name.endsWith('Schema') ? ir.name : `${ir.name}Schema`;
    case 'string':
      if (ir.format === 'email') {
        return 'yup.string().email()';
      }
      if (ir.format === 'url') {
        return 'yup.string().url()';
      }
      if (ir.format === 'uuid') {
        return 'yup.string().uuid()';
      }
      return 'yup.string()';
    case 'number':
      return 'yup.number()';
    case 'boolean':
      return 'yup.boolean()';
    case 'null':
      return 'yup.mixed().nullable()';
    case 'undefined':
      return 'yup.mixed().optional()';
    case 'unknown':
      return 'yup.mixed()';
    case 'array':
      return `yup.array().of(${renderExpr(ir.items, quoteStyle)})`;
    case 'union': {
      if (ir.variants.length === 1) {
        return renderExpr(ir.variants[0], quoteStyle);
      }
      const hasNull = ir.variants.some((variant) => variant.kind === 'null');
      const nonNull = ir.variants.filter((variant) => variant.kind !== 'null');
      if (hasNull && nonNull.length === 1) {
        return `${renderExpr(nonNull[0], quoteStyle)}.nullable()`;
      }
      return 'yup.mixed()';
    }
    case 'object':
      return `${ir.name}Schema`;
    default:
      return 'yup.mixed()';
  }
}
