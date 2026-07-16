/**
 * Shared helpers for generation commands: config → options → output.
 */

import * as vscode from 'vscode';
import {
  formatLabel,
  generateFromAstWithFormat,
  generateFromOpenApi,
  isOpenApiDocument,
} from '../generators';
import {
  JsonParseError,
  buildAst,
  detectRootName,
  formatBytes,
  isLargeJson,
  looksLikeJson,
  parseJsonSmart,
  resolveWrapperTarget,
  byteLength,
} from '../parser';
import type { GenerateOptions, GenerateResult, OutputFormat } from '../types';
import { getExtensionConfig, toGenerateOptions } from '../utils/config';
import {
  insertOrShowText,
  mergeIntoActiveTypescriptFile,
  replaceSelectionWithText,
  showUntitledTypeScript,
} from '../utils/editor';
import { logger } from '../utils/logger';
import {
  reportParseProgress,
  withGenerationProgress,
} from '../services/progress';
import { chooseTypescriptDestination } from './chooseDestination';
import { chooseGenerationTarget } from './chooseWrapper';

export function getGenerateOptions(
  rootNameOverride?: string,
  formatOverride?: OutputFormat,
): GenerateOptions {
  return toGenerateOptions(
    getExtensionConfig(),
    rootNameOverride,
    formatOverride,
  );
}

export type GenerationOutputMode =
  | 'untitled'
  | 'insertOrShow'
  | 'replaceSelection'
  | 'selectionSetting'
  | 'typescriptDestination';

export interface GenerateAndPresentOptions {
  rootNameOverride?: string;
  /** Where to place the result. Defaults to `insertOrShow`. */
  output?: GenerationOutputMode;
  /** Source label used in error messages (e.g. "clipboard"). */
  sourceLabel?: string;
  /** Editor used when replacing a selection / updating a file. */
  editor?: vscode.TextEditor;
  /** Skip the wrapper Quick Pick (tests / advanced callers). */
  skipWrapperPrompt?: boolean;
  /** Skip the destination Quick Pick and force update-active when possible. */
  preferUpdateActive?: boolean;
  /** Override output format (zod / yup / io-ts / validators / typescript). */
  format?: OutputFormat;
  /** Optional filename hint for auto root-name detection. */
  fileName?: string;
}

/**
 * Parse JSON text, generate interfaces, and present the result.
 * Automatically detects OpenAPI / Swagger documents vs plain JSON payloads.
 * Invalid JSON is reported gracefully.
 */
export async function generateAndPresent(
  raw: string,
  presentOptions: GenerateAndPresentOptions = {},
): Promise<GenerateResult | undefined> {
  const {
    rootNameOverride,
    output = 'insertOrShow',
    sourceLabel = 'input',
    editor,
    skipWrapperPrompt = false,
    preferUpdateActive = false,
    format,
    fileName,
  } = presentOptions;

  const trimmed = raw.trim();
  if (!trimmed) {
    void vscode.window.showWarningMessage(
      `No JSON found in ${sourceLabel}. Select or copy a JSON API response first.`,
    );
    return undefined;
  }

  if (!looksLikeJson(trimmed)) {
    void vscode.window.showErrorMessage(
      `Invalid JSON in ${sourceLabel}: content must be a JSON object \`{...}\` or array \`[...]\`.`,
    );
    return undefined;
  }

  const config = getExtensionConfig();
  const outputFormat = format ?? config.outputFormat;
  const large = isLargeJson(trimmed);

  try {
    const result = await withGenerationProgress(
      `Generating ${formatLabel(outputFormat)}…`,
      async (progress) => {
        progress.report({ message: 'Parsing JSON…' });

        const parsed = parseJsonSmart(trimmed, {
          maxBytes: config.maxJsonSizeMb * 1024 * 1024,
          onProgress: (parseProgress) => {
            reportParseProgress(
              progress,
              parseProgress.bytesRead,
              parseProgress.totalBytes,
            );
          },
        });

        progress.report({ message: 'Inferring types…' });

        const detectedName =
          rootNameOverride?.trim() ||
          (config.autoDetectRootName
            ? detectRootName(parsed, {
                fileName,
                fallback: config.interfaceName,
              })
            : config.interfaceName);

        let options = getGenerateOptions(detectedName, outputFormat);

        if (large && byteLength(trimmed) >= config.largeJsonOptimizeKb * 1024) {
          options = {
            ...options,
            detectEnums: false,
          };
          progress.report({
            message: `Large JSON (${formatBytes(byteLength(trimmed))}) — optimized mode…`,
          });
        }

        let generated: GenerateResult;
        let scope = '';

        if (isOpenApiDocument(parsed)) {
          if (outputFormat !== 'typescript') {
            progress.report({
              message: 'OpenAPI detected — emitting TypeScript schemas…',
            });
          }
          generated = generateFromOpenApi(parsed, options);
          scope = ' (OpenAPI)';
          if (outputFormat !== 'typescript') {
            generated = {
              ...generated,
              warnings: [
                ...generated.warnings,
                `${formatLabel(outputFormat)} for OpenAPI is not available yet; emitted TypeScript interfaces.`,
              ],
            };
          }
        } else {
          const targetChoice = skipWrapperPrompt
            ? {
                kind: 'entire' as const,
                value: parsed,
                label: 'Entire response',
              }
            : await chooseGenerationTarget(parsed);

          if (!targetChoice) {
            return undefined;
          }

          const generationValue = resolveWrapperTarget(parsed, targetChoice);
          const ast = buildAst(generationValue);
          progress.report({
            message: `Emitting ${formatLabel(outputFormat)}…`,
          });
          generated = generateFromAstWithFormat(ast, options, outputFormat);
          scope =
            targetChoice.kind === 'unwrap'
              ? ` (from "${targetChoice.key}")`
              : '';
        }

        return { generated, scope, options };
      },
    );

    if (!result) {
      return undefined;
    }

    const { generated, scope } = result;

    if (!generated.interfaces.trim()) {
      void vscode.window.showWarningMessage(
        generated.warnings[0] ||
          'No TypeScript interfaces were generated from the input.',
      );
      return undefined;
    }

    await presentGeneratedCode(
      generated.interfaces,
      output,
      editor,
      preferUpdateActive,
      outputFormat,
      generated.rootName,
    );

    for (const warning of generated.warnings) {
      logger.warn(warning);
    }

    const suffix =
      generated.warnings.length > 0
        ? ` (${generated.warnings.length} warning(s) — see Output)`
        : '';

    void vscode.window.showInformationMessage(
      `Generated ${formatLabel(outputFormat)} for "${generated.rootName}"${scope}${suffix}.`,
    );

    return generated;
  } catch (error) {
    if (error instanceof JsonParseError) {
      void vscode.window.showErrorMessage(
        `Invalid JSON in ${sourceLabel}: ${formatJsonError(error.message)}`,
      );
      logger.warn(`Invalid JSON from ${sourceLabel}: ${error.message}`);
      return undefined;
    }

    const message =
      error instanceof Error ? error.message : 'Unknown generation error.';
    logger.error('Interface generation failed', error);
    void vscode.window.showErrorMessage(
      `Failed to generate interfaces: ${message}`,
    );
    return undefined;
  }
}

async function presentGeneratedCode(
  interfaces: string,
  output: GenerationOutputMode,
  editor?: vscode.TextEditor,
  preferUpdateActive = false,
  format: OutputFormat = 'typescript',
  rootName = 'interfaces',
): Promise<void> {
  if (output === 'selectionSetting') {
    const mode =
      getExtensionConfig().selectionOutput === 'newFile'
        ? 'untitled'
        : 'replaceSelection';
    await presentGeneratedCode(
      interfaces,
      mode,
      editor,
      preferUpdateActive,
      format,
      rootName,
    );
    return;
  }

  if (output === 'typescriptDestination' || preferUpdateActive) {
    if (format !== 'typescript') {
      await showUntitledTypeScript(interfaces);
      return;
    }

    const destination = preferUpdateActive
      ? 'updateActive'
      : await chooseTypescriptDestination(editor);

    if (!destination) {
      return;
    }

    if (destination === 'updateActive') {
      const mergeResult = await mergeIntoActiveTypescriptFile(
        interfaces,
        editor,
      );
      if (!mergeResult) {
        await showUntitledTypeScript(interfaces);
        return;
      }

      const parts: string[] = [];
      if (mergeResult.updated.length > 0) {
        parts.push(`updated ${mergeResult.updated.join(', ')}`);
      }
      if (mergeResult.inserted.length > 0) {
        parts.push(`added ${mergeResult.inserted.join(', ')}`);
      }
      if (
        mergeResult.updated.length === 0 &&
        mergeResult.inserted.length === 0 &&
        mergeResult.skipped.length > 0
      ) {
        parts.push('already up to date');
      }

      if (parts.length > 0) {
        void vscode.window.showInformationMessage(
          `TypeScript file ${parts.join('; ')}.`,
        );
      }
      return;
    }

    await showUntitledTypeScript(interfaces);
    return;
  }

  if (output === 'untitled') {
    await showUntitledTypeScript(interfaces);
    return;
  }

  if (output === 'replaceSelection') {
    const replaced = await replaceSelectionWithText(interfaces, editor);
    if (!replaced) {
      await showUntitledTypeScript(interfaces);
    }
    return;
  }

  await insertOrShowText(interfaces);
}

/**
 * @deprecated Prefer {@link generateAndPresent}.
 */
export async function generateAndInsert(
  raw: string,
  rootNameOverride?: string,
): Promise<void> {
  await generateAndPresent(raw, { rootNameOverride, output: 'insertOrShow' });
}

function formatJsonError(message: string): string {
  return (
    message
      .replace(/^Failed to parse JSON:\s*/i, '')
      .replace(/^JSON\.parse:\s*/i, '')
      .trim() || 'could not be parsed.'
  );
}
