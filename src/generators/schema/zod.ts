/**
 * Render SchemaBundle as Zod schemas.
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

export function generateZodFromAst(
  ast: JsonAstNode,
  options: GenerateOptions,
): GenerateResult {
  const bundle = buildSchemaBundle(ast, options);
  return {
    interfaces: renderZod(bundle, options),
    rootName: bundle.rootName,
    warnings: bundle.warnings,
  };
}

function renderZod(bundle: SchemaBundle, options: GenerateOptions): string {
  const { indentSize, quoteStyle, useExport } = styleMeta(options);
  const exp = exportKeyword(useExport);
  const blocks: string[] = [
    "import { z } from 'zod';",
  ];

  for (const entry of bundle.enums) {
    const values = entry.literals
      .map((literal) => quoteString(literal, quoteStyle))
      .join(', ');
    blocks.push(
      `${exp}const ${entry.name}Schema = z.enum([${values}]);`,
    );
  }

  for (const object of bundle.objects) {
    const lines = object.properties.map((property) => {
      let expr = renderExpr(property.value, quoteStyle);
      if (property.optional) {
        expr = `${expr}.optional()`;
      }
      return `${indent(1, indentSize)}${quoteKey(property.key, quoteStyle)}: ${expr},`;
    });

    blocks.push(
      [
        `${exp}const ${object.name}Schema = z.object({`,
        ...lines,
        '});',
        '',
        `${exp}type ${object.name} = z.infer<typeof ${object.name}Schema>;`,
      ].join('\n'),
    );
  }

  if (bundle.root.kind !== 'ref') {
    const expr = renderExpr(bundle.root, quoteStyle);
    blocks.push(
      [
        `${exp}const ${bundle.rootName}Schema = ${expr};`,
        '',
        `${exp}type ${bundle.rootName} = z.infer<typeof ${bundle.rootName}Schema>;`,
      ].join('\n'),
    );
  }

  return joinBlocks(blocks);
}

function renderExpr(ir: SchemaIr, quoteStyle: 'single' | 'double'): string {
  switch (ir.kind) {
    case 'ref':
      return `${ir.name}Schema`;
    case 'string':
      if (ir.format === 'email') {
        return 'z.string().email()';
      }
      if (ir.format === 'url') {
        return 'z.string().url()';
      }
      if (ir.format === 'uuid') {
        return 'z.string().uuid()';
      }
      if (ir.format === 'iso-date' || ir.format === 'iso-datetime') {
        return 'z.string().datetime({ offset: true })';
      }
      return 'z.string()';
    case 'number':
      return ir.format === 'timestamp' ? 'z.number().int()' : 'z.number()';
    case 'boolean':
      return 'z.boolean()';
    case 'null':
      return 'z.null()';
    case 'undefined':
      return 'z.undefined()';
    case 'unknown':
      return 'z.unknown()';
    case 'array':
      return `z.array(${renderExpr(ir.items, quoteStyle)})`;
    case 'union': {
      if (ir.variants.length === 1) {
        return renderExpr(ir.variants[0], quoteStyle);
      }
      const hasNull = ir.variants.some((variant) => variant.kind === 'null');
      const nonNull = ir.variants.filter((variant) => variant.kind !== 'null');
      if (hasNull && nonNull.length === 1) {
        return `${renderExpr(nonNull[0], quoteStyle)}.nullable()`;
      }
      const parts = ir.variants.map((variant) => renderExpr(variant, quoteStyle));
      return `z.union([${parts.join(', ')}])`;
    }
    case 'object':
      return `${ir.name}Schema`;
    default:
      return 'z.unknown()';
  }
}
