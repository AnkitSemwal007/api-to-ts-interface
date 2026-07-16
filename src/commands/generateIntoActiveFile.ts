/**
 * Command: Generate Interface into Active TypeScript File
 *
 * Reads clipboard JSON and merges generated declarations into the active
 * .ts / .tsx document via the TypeScript Compiler API.
 */

import * as vscode from 'vscode';
import { isTypescriptEditor } from './chooseDestination';
import { generateAndPresent } from './generateHelpers';

export async function generateIntoActiveFile(): Promise<void> {
  const editor = vscode.window.activeTextEditor;

  if (!isTypescriptEditor(editor)) {
    void vscode.window.showWarningMessage(
      'Open a TypeScript (.ts / .tsx) file first, then run this command.',
    );
    return;
  }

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
    editor,
    preferUpdateActive: true,
  });
}
