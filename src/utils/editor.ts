/**
 * Editor helpers for inserting or presenting generated TypeScript.
 */

import * as vscode from 'vscode';
import { mergeGeneratedIntoSource } from '../updater';
import { getExtensionConfig } from './config';

function ensureTrailingNewline(text: string): string {
  return text.endsWith('\n') ? text : `${text}\n`;
}

/**
 * Open generated TypeScript in a new untitled document and show it.
 */
export async function showUntitledTypeScript(
  text: string,
): Promise<vscode.TextEditor> {
  const document = await vscode.workspace.openTextDocument({
    language: 'typescript',
    content: ensureTrailingNewline(text),
  });
  return vscode.window.showTextDocument(document, { preview: false });
}

/**
 * Replace the current editor selection with generated TypeScript.
 */
export async function replaceSelectionWithText(
  text: string,
  editor?: vscode.TextEditor,
): Promise<boolean> {
  const target = editor ?? vscode.window.activeTextEditor;
  if (!target) {
    return false;
  }

  if (target.selection.isEmpty) {
    return false;
  }

  const content = ensureTrailingNewline(text);
  const success = await target.edit((editBuilder) => {
    editBuilder.replace(target.selection, content);
  });

  return success;
}

/**
 * Replace the entire document text while preserving the undo stack entry.
 */
export async function replaceDocumentText(
  document: vscode.TextDocument,
  text: string,
): Promise<boolean> {
  const editor = await vscode.window.showTextDocument(document, {
    preview: false,
    preserveFocus: false,
  });

  const fullRange = new vscode.Range(
    document.positionAt(0),
    document.positionAt(document.getText().length),
  );

  return editor.edit((editBuilder) => {
    editBuilder.replace(fullRange, text);
  });
}

/**
 * Merge generated declarations into the active TypeScript editor.
 */
export async function mergeIntoActiveTypescriptFile(
  generatedText: string,
  editor?: vscode.TextEditor,
): Promise<{ updated: string[]; inserted: string[]; skipped: string[] } | undefined> {
  const target = editor ?? vscode.window.activeTextEditor;
  if (!target) {
    return undefined;
  }

  const languageId = target.document.languageId;
  if (languageId !== 'typescript' && languageId !== 'typescriptreact') {
    return undefined;
  }

  const fileName =
    target.document.uri.fsPath ||
    target.document.fileName ||
    (languageId === 'typescriptreact' ? 'file.tsx' : 'file.ts');

  const result = mergeGeneratedIntoSource(
    target.document.getText(),
    generatedText,
    fileName,
  );

  if (!result.changed) {
    return {
      updated: result.updated,
      inserted: result.inserted,
      skipped: result.skipped,
    };
  }

  const replaced = await replaceDocumentText(target.document, result.text);
  if (!replaced) {
    return undefined;
  }

  return {
    updated: result.updated,
    inserted: result.inserted,
    skipped: result.skipped,
  };
}

/**
 * Insert text at the active cursor, or open a new untitled TypeScript
 * document when insertion is disabled / no editor is available.
 */
export async function insertOrShowText(text: string): Promise<void> {
  const { insertAtCursor } = getExtensionConfig();
  const editor = vscode.window.activeTextEditor;

  if (insertAtCursor && editor) {
    await editor.edit((editBuilder) => {
      editBuilder.insert(editor.selection.active, ensureTrailingNewline(text));
    });
    return;
  }

  await showUntitledTypeScript(text);
}

