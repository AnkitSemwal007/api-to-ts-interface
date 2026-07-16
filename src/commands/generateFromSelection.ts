/**
 * Command: Generate TypeScript Interface from Selection
 *
 * Workflow:
 * 1. User selects JSON in the editor
 * 2. Right-click → "Generate TypeScript Interface"
 *    or Command Palette → "API to TypeScript: Generate TypeScript Interface"
 * 3. Extension parses the selection and generates interfaces
 * 4. Output follows `apiToTypescript.selectionOutput`:
 *    - `replace` (default) → replace the selection
 *    - `newFile` → open an untitled TypeScript document
 */

import * as vscode from 'vscode';
import { generateAndPresent } from './generateHelpers';

export async function generateFromSelection(): Promise<void> {
  const editor = vscode.window.activeTextEditor;

  if (!editor) {
    void vscode.window.showWarningMessage('No active editor found.');
    return;
  }

  if (editor.selection.isEmpty) {
    void vscode.window.showWarningMessage(
      'No text selected. Select a JSON snippet and try again.',
    );
    return;
  }

  const selection = editor.document.getText(editor.selection);

  if (!selection.trim()) {
    void vscode.window.showWarningMessage(
      'No text selected. Select a JSON snippet and try again.',
    );
    return;
  }

  await generateAndPresent(selection, {
    output: 'selectionSetting',
    sourceLabel: 'selection',
    editor,
  });
}
