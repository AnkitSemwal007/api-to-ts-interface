/**
 * Modular generator registry — TypeScript + schema library outputs.
 */

import type { GenerateOptions, GenerateResult, OutputFormat } from '../../types';
import { OUTPUT_FORMATS, isOutputFormat } from '../../types';
import type { JsonAstNode } from '../../types/ast';
import { generateInterfacesFromAst } from '../generateFromAst';
import { generateIoTsFromAst } from './iots';
import { generateValidatorsFromAst } from './validators';
import { generateYupFromAst } from './yup';
import { generateZodFromAst } from './zod';

export type AstCodeGenerator = (
  ast: JsonAstNode,
  options: GenerateOptions,
) => GenerateResult;

const REGISTRY: Record<OutputFormat, AstCodeGenerator> = {
  typescript: generateInterfacesFromAst,
  zod: generateZodFromAst,
  yup: generateYupFromAst,
  iots: generateIoTsFromAst,
  validators: generateValidatorsFromAst,
};

export { OUTPUT_FORMATS, isOutputFormat };

export function getGenerator(format: OutputFormat): AstCodeGenerator {
  return REGISTRY[format] ?? REGISTRY.typescript;
}

/**
 * Generate code from an AST using the selected output format.
 */
export function generateFromAstWithFormat(
  ast: JsonAstNode,
  options: GenerateOptions,
  format: OutputFormat = 'typescript',
): GenerateResult {
  return getGenerator(format)(ast, options);
}

export function defaultFileName(
  rootName: string,
  format: OutputFormat,
): string {
  const base = rootName || 'interfaces';
  switch (format) {
    case 'zod':
      return `${base}.zod.ts`;
    case 'yup':
      return `${base}.yup.ts`;
    case 'iots':
      return `${base}.iots.ts`;
    case 'validators':
      return `${base}.validators.ts`;
    default:
      return `${base}.ts`;
  }
}

export function formatLabel(format: OutputFormat): string {
  switch (format) {
    case 'typescript':
      return 'TypeScript Interfaces';
    case 'zod':
      return 'Zod Schema';
    case 'yup':
      return 'Yup Schema';
    case 'iots':
      return 'io-ts Types';
    case 'validators':
      return 'Runtime Validators';
    default:
      return format;
  }
}

export { generateZodFromAst } from './zod';
export { generateYupFromAst } from './yup';
export { generateIoTsFromAst } from './iots';
export { generateValidatorsFromAst } from './validators';
export { buildSchemaBundle } from './buildBundle';
