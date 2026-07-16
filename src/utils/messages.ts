/**
 * User-facing message helpers.
 */

import * as vscode from 'vscode';

export async function showNotImplemented(feature: string): Promise<void> {
  await vscode.window.showInformationMessage(
    `${feature}: foundation is ready. Generator logic is not implemented yet.`,
  );
}
