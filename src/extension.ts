/**
 * Extension entry point for API to TypeScript Interface Generator.
 *
 * Responsibilities:
 * - Activate the extension when a contributed command is invoked
 * - Register commands and dispose resources on deactivation
 */

import * as vscode from 'vscode';
import { registerCommands } from './commands';
import { EXTENSION_ID } from './types';
import { logger } from './utils/logger';

export function activate(context: vscode.ExtensionContext): void {
  logger.info(`${EXTENSION_ID} activating`);

  const disposables = registerCommands(context);
  context.subscriptions.push(...disposables);

  logger.info(`${EXTENSION_ID} activated`);
}

export function deactivate(): void {
  logger.info(`${EXTENSION_ID} deactivated`);
}
