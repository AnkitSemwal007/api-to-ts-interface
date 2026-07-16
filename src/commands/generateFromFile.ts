/**
 * Command: Generate TypeScript interfaces from a JSON file on disk.
 */

import * as vscode from 'vscode';
import { generateAndPresent } from './generateHelpers';
import { logger } from '../utils/logger';

export async function generateFromFile(): Promise<void> {
  const uris = await vscode.window.showOpenDialog({
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    filters: {
      'OpenAPI / JSON': ['json'],
      JSON: ['json'],
      'All Files': ['*'],
    },
    openLabel: 'Generate Interfaces',
    title: 'Select a JSON API response or OpenAPI / Swagger document',
  });

  if (!uris || uris.length === 0) {
    return;
  }

  const fileUri = uris[0];

  try {
    const bytes = await vscode.workspace.fs.readFile(fileUri);
    const raw = new TextDecoder('utf8').decode(bytes);
    const fileName = fileUri.path.split('/').pop() || fileUri.fsPath;
    await generateAndPresent(raw, {
      output: 'typescriptDestination',
      sourceLabel: 'file',
      fileName,
    });
  } catch (error) {
    logger.error(`Failed to read file: ${fileUri.fsPath}`, error);
    void vscode.window.showErrorMessage(
      `Failed to read file: ${fileUri.fsPath}`,
    );
  }
}
