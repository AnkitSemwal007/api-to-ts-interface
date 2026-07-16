/**
 * Command: Generate Interface from Clipboard
 *
 * Asks (by default) whether to open a new file or merge into the active
 * TypeScript document using the TypeScript Compiler API.
 */

import * as vscode from 'vscode';
import { generateAndPresent } from './generateHelpers';

export async function generateFromClipboard(): Promise<void> {
  let clipboardText: string;

  try {
    clipboardText = await vscode.env.clipboard.readText();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unable to read clipboard.';
    void vscode.window.showErrorMessage(
      `Could not read clipboard: ${message}`,
    );
    return;
  }

  if (!clipboardText.trim()) {
    void vscode.window.showWarningMessage(
      'Clipboard is empty. Copy a JSON API response or request body first.',
    );
    return;
  }

  await generateAndPresent(clipboardText, {
    output: 'typescriptDestination',
    sourceLabel: 'clipboard',
  });
}
