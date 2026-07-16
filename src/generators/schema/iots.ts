/**
 * Render SchemaBundle as io-ts codecs.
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

export function generateIoTsFromAst(
  ast: JsonAstNode,
  options: GenerateOptions,
): GenerateResult {
  const bundle = buildSchemaBundle(ast, options);
  return {
    interfaces: renderIoTs(bundle, options),
    rootName: bundle.rootName,
    warnings: bundle.warnings,
  };
}

function renderIoTs(bundle: SchemaBundle, options: GenerateOptions): string {
  const { indentSize, quoteStyle, useExport } = styleMeta(options);
  const exp = exportKeyword(useExport);
  const blocks: string[] = [
    "import * as t from 'io-ts';",
  ];

  for (const entry of bundle.enums) {
    const literals = entry.literals
      .map((literal) => `t.literal(${quoteString(literal, quoteStyle)})`)
      .join(', ');
    blocks.push(
      entry.literals.length === 1
        ? `${exp}const ${entry.name} = ${literals};`
        : `${exp}const ${entry.name} = t.union([${literals}]);`,
    );
  }

  for (const object of bundle.objects) {
    const required: string[] = [];
    const optional: string[] = [];

    for (const property of object.properties) {
      const line = `${indent(1, indentSize)}${quoteKey(property.key, quoteStyle)}: ${renderExpr(property.value, quoteStyle)},`;
      if (property.optional) {
        optional.push(line);
      } else {
        required.push(line);
      }
    }

    if (optional.length === 0) {
      blocks.push(
        [
          `${exp}const ${object.name} = t.type({`,
          ...required,
          '});',
        ].join('\n'),
      );
    } else if (required.length === 0) {
      blocks.push(
        [
          `${exp}const ${object.name} = t.partial({`,
          ...optional,
          '});',
        ].join('\n'),
      );
    } else {
      blocks.push(
        [
          `${exp}const ${object.name} = t.intersection([`,
          `${indent(1, indentSize)}t.type({`,
          ...required.map((line) => `${indent(1, indentSize)}${line}`),
          `${indent(1, indentSize)}}),`,
          `${indent(1, indentSize)}t.partial({`,
          ...optional.map((line) => `${indent(1, indentSize)}${line}`),
          `${indent(1, indentSize)}}),`,
          ']);',
        ].join('\n'),
      );
    }

    blocks.push(
      `${exp}type ${object.name} = t.TypeOf<typeof ${object.name}>;`,
    );
  }

  if (bundle.root.kind !== 'ref') {
    blocks.push(
      [
        `${exp}const ${bundle.rootName} = ${renderExpr(bundle.root, quoteStyle)};`,
        `${exp}type ${bundle.rootName} = t.TypeOf<typeof ${bundle.rootName}>;`,
      ].join('\n'),
    );
  }

  return joinBlocks(blocks);
}

function renderExpr(ir: SchemaIr, quoteStyle: 'single' | 'double'): string {
  switch (ir.kind) {
    case 'ref':
      return ir.name;
    case 'string':
      return 't.string';
    case 'number':
      return 't.number';
    case 'boolean':
      return 't.boolean';
    case 'null':
      return 't.null';
    case 'undefined':
      return 't.undefined';
    case 'unknown':
      return 't.unknown';
    case 'array':
      return `t.array(${renderExpr(ir.items, quoteStyle)})`;
    case 'union': {
      if (ir.variants.length === 1) {
        return renderExpr(ir.variants[0], quoteStyle);
      }
      const hasNull = ir.variants.some((variant) => variant.kind === 'null');
      const nonNull = ir.variants.filter((variant) => variant.kind !== 'null');
      if (hasNull && nonNull.length === 1) {
        return `t.union([${renderExpr(nonNull[0], quoteStyle)}, t.null])`;
      }
      const parts = ir.variants.map((variant) => renderExpr(variant, quoteStyle));
      return `t.union([${parts.join(', ')}])`;
    }
    case 'object':
      return ir.name;
    default:
      return 't.unknown';
  }
}
