/**
 * Command registration barrel.
 * All VS Code commands are registered here and returned as disposables.
 */

import * as vscode from 'vscode';
import { Commands } from '../types';
import { generateFromClipboard } from './generateFromClipboard';
import { generateFromFile } from './generateFromFile';
import { generateFromSelection } from './generateFromSelection';
import { generateIntoActiveFile } from './generateIntoActiveFile';
import { generateFormatFromClipboard } from './generateFormat';
import { openGeneratorPanel } from './openGeneratorPanel';

export function registerCommands(
  context: vscode.ExtensionContext,
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(
      Commands.GenerateFromClipboard,
      generateFromClipboard,
    ),
    vscode.commands.registerCommand(
      Commands.GenerateInterface,
      generateFromClipboard,
    ),
    vscode.commands.registerCommand(
      Commands.GenerateFromSelection,
      generateFromSelection,
    ),
    vscode.commands.registerCommand(
      Commands.GenerateFromFile,
      generateFromFile,
    ),
    vscode.commands.registerCommand(
      Commands.GenerateIntoActiveFile,
      generateIntoActiveFile,
    ),
    vscode.commands.registerCommand(Commands.OpenGeneratorPanel, () =>
      openGeneratorPanel(context),
    ),
    vscode.commands.registerCommand(Commands.GenerateZod, () =>
      generateFormatFromClipboard('zod'),
    ),
    vscode.commands.registerCommand(Commands.GenerateYup, () =>
      generateFormatFromClipboard('yup'),
    ),
    vscode.commands.registerCommand(Commands.GenerateIoTs, () =>
      generateFormatFromClipboard('iots'),
    ),
    vscode.commands.registerCommand(Commands.GenerateValidators, () =>
      generateFormatFromClipboard('validators'),
    ),
  ];
}

export { generateFromClipboard } from './generateFromClipboard';
export { generateFromFile } from './generateFromFile';
export { generateFromSelection } from './generateFromSelection';
export { generateIntoActiveFile } from './generateIntoActiveFile';
export { openGeneratorPanel } from './openGeneratorPanel';
export { generateFormatFromClipboard } from './generateFormat';
