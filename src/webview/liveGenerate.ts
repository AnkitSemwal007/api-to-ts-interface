/**
 * Headless generation used by the webview (no Quick Picks).
 */

import {
  defaultFileName,
  formatLabel,
  generateFromAstWithFormat,
  generateFromOpenApi,
  isOpenApiDocument,
} from '../generators';
import {
  JsonParseError,
  buildAst,
  byteLength,
  detectRootName,
  formatBytes,
  isLargeJson,
  looksLikeJson,
  parseJsonSmart,
} from '../parser';
import type { GenerateResult, OutputFormat } from '../types';
import { getExtensionConfig, toGenerateOptions } from '../utils/config';
import { splitCodeIntoTabs, type CodeTab } from './splitTabs';

export interface LiveGenerateResult {
  code: string;
  error: string | null;
  warning: string | null;
  rootName: string;
  format: OutputFormat;
  tabs: CodeTab[];
  fileName: string;
  optimized: boolean;
}

export interface LiveGenerateRequest {
  json: string;
  format?: OutputFormat;
  rootName?: string;
  autoDetectRootName?: boolean;
}

/**
 * Generate preview code from raw JSON / OpenAPI text.
 */
export function generateLivePreview(
  request: LiveGenerateRequest | string,
): LiveGenerateResult {
  const payload =
    typeof request === 'string' ? { json: request } : request;
  const trimmed = payload.json.trim();
  const config = getExtensionConfig();
  const format = payload.format ?? config.outputFormat;

  if (!trimmed) {
    return emptyResult(
      format,
      null,
      'Paste JSON or drop a .json file to preview interfaces.',
    );
  }

  if (!looksLikeJson(trimmed)) {
    return emptyResult(
      format,
      'Content must be a JSON object `{...}` or array `[...]`.',
      null,
    );
  }

  try {
    const size = byteLength(trimmed);
    const large = isLargeJson(trimmed);
    const optimize =
      size >= config.largeJsonOptimizeKb * 1024;

    const parsed = parseJsonSmart(trimmed, {
      maxBytes: config.maxJsonSizeMb * 1024 * 1024,
    });

    const autoDetect =
      payload.autoDetectRootName ?? config.autoDetectRootName;
    const rootName =
      payload.rootName?.trim() ||
      (autoDetect
        ? detectRootName(parsed, { fallback: config.interfaceName })
        : config.interfaceName);

    let options = toGenerateOptions(config, rootName, format);
    const warnings: string[] = [];

    if (optimize) {
      options = { ...options, detectEnums: false };
      warnings.push(
        `Large JSON (${formatBytes(size)}) — enum inference disabled for speed.`,
      );
    }

    let result: GenerateResult;

    if (isOpenApiDocument(parsed)) {
      result = generateFromOpenApi(parsed, options);
      if (format !== 'typescript') {
        warnings.push(
          `${formatLabel(format)} for OpenAPI is not available yet; showing TypeScript.`,
        );
      }
    } else {
      result = generateFromAstWithFormat(buildAst(parsed), options, format);
    }

    warnings.push(...result.warnings);

    if (!result.interfaces.trim()) {
      return emptyResult(
        format,
        null,
        warnings[0] || 'No code was generated from the input.',
        result.rootName,
      );
    }

    const code = result.interfaces.endsWith('\n')
      ? result.interfaces
      : `${result.interfaces}\n`;

    return {
      code,
      error: null,
      warning: warnings.length > 0 ? warnings.join(' · ') : null,
      rootName: result.rootName,
      format,
      tabs: splitCodeIntoTabs(code),
      fileName: defaultFileName(result.rootName, format),
      optimized: optimize || large,
    };
  } catch (error) {
    if (error instanceof JsonParseError) {
      return emptyResult(format, formatJsonError(error.message), null);
    }

    const message =
      error instanceof Error ? error.message : 'Unknown generation error.';
    return emptyResult(format, message, null);
  }
}

/**
 * Pretty-print JSON text. Returns an error string when invalid.
 */
export function formatJsonText(raw: string): { json: string; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { json: '', error: null };
  }

  try {
    const config = getExtensionConfig();
    const parsed = parseJsonSmart(trimmed, {
      maxBytes: config.maxJsonSizeMb * 1024 * 1024,
    });
    return { json: `${JSON.stringify(parsed, null, 2)}\n`, error: null };
  } catch (error) {
    if (error instanceof JsonParseError) {
      return { json: raw, error: formatJsonError(error.message) };
    }
    return {
      json: raw,
      error: error instanceof Error ? error.message : 'Invalid JSON.',
    };
  }
}

function emptyResult(
  format: OutputFormat,
  error: string | null,
  warning: string | null,
  rootName = '',
): LiveGenerateResult {
  return {
    code: '',
    error,
    warning,
    rootName,
    format,
    tabs: [],
    fileName: defaultFileName(rootName || 'interfaces', format),
    optimized: false,
  };
}

function formatJsonError(message: string): string {
  return (
    message
      .replace(/^Failed to parse JSON:\s*/i, '')
      .replace(/^JSON\.parse:\s*/i, '')
      .trim() || 'could not be parsed.'
  );
}
