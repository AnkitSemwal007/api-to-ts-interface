/**
 * TypeScript interface generation pipeline.
 *
 * AST → named interfaces (nested objects) + readable source text.
 * Duplicate object shapes share a single interface.
 * Incompatible primitives become unions (`string | number`).
 */

import { buildAst, mergeAstSamples, parseJson, samplesToAst } from '../parser';
import type { GenerateOptions, GenerateResult, OutputFormat } from '../types';
import type { JsonAstNode } from '../types/ast';
import { generateFromAstWithFormat } from './schema';

export { generateInterfacesFromAst } from './generateFromAst';
export {
  allocateUniqueName,
  formatPropertyName,
  singularize,
  toArrayItemTypeName,
  toItemTypeName,
  toObjectTypeName,
  toPascalCase,
  tokenize,
} from './naming';
export { computeSignature } from './signature';
export { generateFromOpenApi, isOpenApiDocument } from '../openapi';
export {
  defaultFileName,
  formatLabel,
  generateFromAstWithFormat,
  generateIoTsFromAst,
  generateValidatorsFromAst,
  generateYupFromAst,
  generateZodFromAst,
  getGenerator,
  isOutputFormat,
  OUTPUT_FORMATS,
} from './schema';

/**
 * Generate TypeScript interfaces from a parsed JSON value.
 */
export function generateInterfaces(
  value: unknown,
  options: GenerateOptions,
  format: OutputFormat = options.outputFormat ?? 'typescript',
): GenerateResult {
  const ast = buildAst(value);
  return generateFromAstWithFormat(ast, options, format);
}

/**
 * Generate TypeScript interfaces from raw JSON text.
 *
 * @throws {JsonParseError} when the input is not valid JSON
 */
export function generateInterfacesFromJson(
  raw: string,
  options: GenerateOptions,
): GenerateResult {
  const value = parseJson(raw);
  return generateInterfaces(value, options);
}

/**
 * Merge multiple sample values into one shape, then generate interfaces.
 *
 * Useful when the same endpoint returns different shapes over time:
 * `{ value: "abc" }` and `{ value: 123 }` → `value: string | number`
 */
export function generateFromSamples(
  samples: unknown[],
  options: GenerateOptions,
  format: OutputFormat = options.outputFormat ?? 'typescript',
): GenerateResult {
  if (samples.length === 0) {
    return {
      interfaces: '',
      rootName: options.rootName,
      warnings: ['No samples provided.'],
    };
  }

  const ast = samplesToAst(samples);
  return generateFromAstWithFormat(ast, options, format);
}

/**
 * Generate code from an existing AST node.
 */
export function generateFromAst(
  ast: JsonAstNode,
  options: GenerateOptions,
  format: OutputFormat = options.outputFormat ?? 'typescript',
): GenerateResult {
  return generateFromAstWithFormat(ast, options, format);
}

/**
 * Merge multiple AST roots, then generate.
 */
export function generateFromAstSamples(
  nodes: JsonAstNode[],
  options: GenerateOptions,
  format: OutputFormat = options.outputFormat ?? 'typescript',
): GenerateResult {
  return generateFromAstWithFormat(mergeAstSamples(nodes), options, format);
}
