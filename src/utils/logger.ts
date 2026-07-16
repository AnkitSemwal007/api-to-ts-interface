/**
 * Lightweight logger that writes to the extension Output channel.
 */

import * as vscode from 'vscode';
import { EXTENSION_ID } from '../types';

class Logger {
  private channel: vscode.OutputChannel | undefined;

  private getChannel(): vscode.OutputChannel {
    if (!this.channel) {
      this.channel = vscode.window.createOutputChannel(
        'API to TypeScript Interface Generator',
      );
    }
    return this.channel;
  }

  info(message: string): void {
    this.write('INFO', message);
  }

  warn(message: string): void {
    this.write('WARN', message);
  }

  error(message: string, error?: unknown): void {
    const detail =
      error instanceof Error
        ? `${error.message}${error.stack ? `\n${error.stack}` : ''}`
        : error !== undefined
          ? String(error)
          : undefined;

    this.write('ERROR', detail ? `${message}\n${detail}` : message);
  }

  show(): void {
    this.getChannel().show(true);
  }

  dispose(): void {
    this.channel?.dispose();
    this.channel = undefined;
  }

  private write(level: string, message: string): void {
    const timestamp = new Date().toISOString();
    this.getChannel().appendLine(
      `[${timestamp}] [${EXTENSION_ID}] [${level}] ${message}`,
    );
  }
}

export const logger = new Logger();
