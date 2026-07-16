/**
 * Choose where generated TypeScript should be written.
 */

import * as vscode from 'vscode';
import { getExtensionConfig } from '../utils/config';

export type TypescriptDestination = 'newFile' | 'updateActive';

/**
 * Resolve the TypeScript output destination from settings / Quick Pick.
 */
export async function chooseTypescriptDestination(
  preferredEditor?: vscode.TextEditor,
): Promise<TypescriptDestination | undefined> {
  const config = getExtensionConfig();
  const editor = preferredEditor ?? vscode.window.activeTextEditor;
  const canUpdateActive = isTypescriptEditor(editor);

  if (config.typescriptOutput === 'newFile') {
    return 'newFile';
  }

  if (config.typescriptOutput === 'updateActive') {
    if (!canUpdateActive) {
      void vscode.window.showWarningMessage(
        'No active TypeScript file to update. Opening a new untitled file instead.',
      );
      return 'newFile';
    }
    return 'updateActive';
  }

  // ask
  const items: Array<vscode.QuickPickItem & { value: TypescriptDestination }> = [
    {
      label: 'New untitled file',
      description: 'Open generated interfaces in a new TypeScript document',
      value: 'newFile',
    },
  ];

  if (canUpdateActive && editor) {
    items.unshift({
      label: 'Update active TypeScript file',
      description: editor.document.uri.fsPath || editor.document.fileName,
      detail: 'Merge into existing interfaces — unrelated code is left untouched',
      value: 'updateActive',
    });
  }

  const picked = await vscode.window.showQuickPick(items, {
    title: 'API to TypeScript',
    placeHolder: 'Where should the generated interfaces go?',
    ignoreFocusOut: true,
  });

  return picked?.value;
}

export function isTypescriptEditor(
  editor: vscode.TextEditor | undefined,
): editor is vscode.TextEditor {
  if (!editor) {
    return false;
  }

  const languageId = editor.document.languageId;
  return languageId === 'typescript' || languageId === 'typescriptreact';
}
