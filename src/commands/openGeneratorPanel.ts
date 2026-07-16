/**
 * Command: Open the live Generator webview panel.
 */

import * as vscode from 'vscode';
import { GeneratorPanel } from '../webview/GeneratorPanel';

export async function openGeneratorPanel(
  context: vscode.ExtensionContext,
): Promise<void> {
  let initialJson: string | undefined;

  const editor = vscode.window.activeTextEditor;
  if (editor && !editor.selection.isEmpty) {
    const selected = editor.document.getText(editor.selection).trim();
    if (selected) {
      initialJson = selected;
    }
  }

  if (!initialJson) {
    try {
      const clipboard = (await vscode.env.clipboard.readText()).trim();
      if (clipboard.startsWith('{') || clipboard.startsWith('[')) {
        initialJson = clipboard;
      }
    } catch {
      // ignore clipboard errors — panel still opens empty
    }
  }

  GeneratorPanel.createOrShow(context, initialJson);
}
