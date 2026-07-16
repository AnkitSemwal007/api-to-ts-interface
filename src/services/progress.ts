/**
 * VS Code progress notifications for long-running generation.
 */

import * as vscode from 'vscode';

export async function withGenerationProgress<T>(
  title: string,
  task: (
    progress: vscode.Progress<{ message?: string; increment?: number }>,
    token: vscode.CancellationToken,
  ) => Thenable<T> | T,
): Promise<T> {
  return vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title,
      cancellable: false,
    },
    async (progress, token) => task(progress, token),
  );
}

export function reportParseProgress(
  progress: vscode.Progress<{ message?: string; increment?: number }>,
  bytesRead: number,
  totalBytes: number,
): void {
  if (totalBytes <= 0) {
    return;
  }
  const percent = Math.min(99, Math.round((bytesRead / totalBytes) * 100));
  progress.report({
    message: `Parsing JSON… ${percent}%`,
  });
}
