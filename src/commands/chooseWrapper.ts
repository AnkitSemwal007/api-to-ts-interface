/**
 * VS Code Quick Pick for choosing entire API response vs unwrapped payload.
 */

import * as vscode from 'vscode';
import {
  buildWrapperTargets,
  detectApiWrappers,
  type WrapperGenerationTarget,
} from '../parser/wrappers';

interface WrapperQuickPickItem extends vscode.QuickPickItem {
  target: WrapperGenerationTarget;
}

/**
 * If wrappers like `data` / `result` are present, ask the user what to generate.
 * Returns `undefined` when the user cancels.
 * When no wrappers are found, returns the entire-response target immediately.
 */
export async function chooseGenerationTarget(
  root: unknown,
): Promise<WrapperGenerationTarget | undefined> {
  const wrappers = detectApiWrappers(root);

  if (wrappers.length === 0) {
    return {
      kind: 'entire',
      value: root,
      label: 'Entire response',
    };
  }

  const targets = buildWrapperTargets(root);
  const items: WrapperQuickPickItem[] = targets.map((target) => {
    if (target.kind === 'entire') {
      return {
        label: 'Entire response',
        description: 'Generate interfaces for the full JSON',
        detail: 'Includes status, success, and wrapper fields',
        target,
      };
    }

    return {
      label: `Only "${target.key}"`,
      description: 'Unwrap common API envelope',
      detail: `Generate interfaces from the "${target.key}" payload only`,
      target,
    };
  });

  const picked = await vscode.window.showQuickPick(items, {
    title: 'API to TypeScript',
    placeHolder: 'Generate from entire response or unwrap a payload?',
    matchOnDescription: true,
    matchOnDetail: true,
    ignoreFocusOut: true,
  });

  return picked?.target;
}
