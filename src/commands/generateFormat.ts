/**
 * Generate schema / validator output from clipboard using a fixed format.
 */

import type { OutputFormat } from '../types';
import { generateAndPresent } from './generateHelpers';
import * as vscode from 'vscode';

export async function generateFormatFromClipboard(
  format: OutputFormat,
): Promise<void> {
  const text = await vscode.env.clipboard.readText();
  await generateAndPresent(text, {
    sourceLabel: 'clipboard',
    output: 'typescriptDestination',
    format,
  });
}
