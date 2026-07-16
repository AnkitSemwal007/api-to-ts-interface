/**
 * Generator webview panel — premium live preview studio.
 */

import * as vscode from 'vscode';
import { defaultFileName, formatLabel } from '../generators';
import {
  addFavorite,
  getFavorite,
  listFavorites,
  removeFavorite,
} from '../services/favorites';
import {
  clearHistory,
  getHistoryEntry,
  listHistory,
  pushHistory,
} from '../services/history';
import type { OutputFormat } from '../types';
import { logger } from '../utils/logger';
import { getExtensionConfig } from '../utils/config';
import { formatJsonText, generateLivePreview } from './liveGenerate';
import { getGeneratorWebviewHtml } from './getWebviewContent';
import type { HostToWebviewMessage, WebviewToHostMessage } from './messages';

export class GeneratorPanel {
  public static readonly viewType = 'apiToTypescript.generatorPanel';

  private static current: GeneratorPanel | undefined;

  private readonly panel: vscode.WebviewPanel;
  private readonly context: vscode.ExtensionContext;
  private readonly disposables: vscode.Disposable[] = [];
  private initialJson: string | undefined;

  private constructor(
    panel: vscode.WebviewPanel,
    context: vscode.ExtensionContext,
    initialJson?: string,
  ) {
    this.panel = panel;
    this.context = context;
    this.initialJson = initialJson;

    this.panel.webview.html = this.getHtml();
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);

    this.panel.webview.onDidReceiveMessage(
      (message: WebviewToHostMessage) => {
        void this.handleMessage(message);
      },
      null,
      this.disposables,
    );
  }

  public static createOrShow(
    context: vscode.ExtensionContext,
    initialJson?: string,
  ): GeneratorPanel {
    const column =
      vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One;

    if (GeneratorPanel.current) {
      GeneratorPanel.current.panel.reveal(column);
      if (initialJson !== undefined) {
        GeneratorPanel.current.post({ type: 'setJson', json: initialJson });
      }
      return GeneratorPanel.current;
    }

    const panel = vscode.window.createWebviewPanel(
      GeneratorPanel.viewType,
      'API Studio',
      column,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [],
      },
    );

    GeneratorPanel.current = new GeneratorPanel(panel, context, initialJson);
    return GeneratorPanel.current;
  }

  private getHtml(): string {
    const nonce = getNonce();
    const config = getExtensionConfig();
    return getGeneratorWebviewHtml(nonce, this.panel.webview.cspSource, {
      defaultFormat: config.outputFormat,
      autoDetectRootName: config.autoDetectRootName,
      interfaceName: config.interfaceName,
    });
  }

  private post(message: HostToWebviewMessage): void {
    void this.panel.webview.postMessage(message);
  }

  private async handleMessage(message: WebviewToHostMessage): Promise<void> {
    switch (message.type) {
      case 'ready': {
        this.post({ type: 'history', entries: listHistory(this.context) });
        this.post({ type: 'favorites', entries: listFavorites(this.context) });
        if (this.initialJson !== undefined) {
          this.post({ type: 'setJson', json: this.initialJson });
          this.initialJson = undefined;
        } else {
          this.runGenerate({
            json: '',
            format: getExtensionConfig().outputFormat,
          });
        }
        return;
      }

      case 'generate': {
        this.runGenerate({
          json: message.json,
          format: message.format,
          rootName: message.rootName,
          autoDetectRootName: message.autoDetectRootName,
        });
        return;
      }

      case 'format': {
        const formatted = formatJsonText(message.json);
        this.post({
          type: 'formatted',
          json: formatted.json,
          error: formatted.error,
        });
        return;
      }

      case 'copy': {
        try {
          await vscode.env.clipboard.writeText(message.text);
          this.post({
            type: 'toast',
            message: 'Copied to clipboard.',
            level: 'info',
          });
        } catch (error) {
          logger.error('Failed to copy from webview', error);
          this.post({
            type: 'toast',
            message: 'Failed to copy to clipboard.',
            level: 'error',
          });
        }
        return;
      }

      case 'download': {
        await this.exportToFile(message.text, message.fileName);
        return;
      }

      case 'saveHistory': {
        const entries = await pushHistory(this.context, {
          json: message.json,
          format: message.format,
          rootName: message.rootName,
          code: message.code,
        });
        this.post({ type: 'history', entries });
        return;
      }

      case 'listHistory': {
        this.post({ type: 'history', entries: listHistory(this.context) });
        return;
      }

      case 'clearHistory': {
        await clearHistory(this.context);
        this.post({ type: 'history', entries: [] });
        this.post({
          type: 'toast',
          message: 'History cleared.',
          level: 'info',
        });
        return;
      }

      case 'loadHistory': {
        const entry = getHistoryEntry(this.context, message.id);
        if (!entry) {
          this.post({
            type: 'toast',
            message: 'History entry not found.',
            level: 'error',
          });
          return;
        }
        this.post({
          type: 'setJson',
          json: entry.json,
          format: entry.format,
          rootName: entry.rootName,
        });
        return;
      }

      case 'listFavorites': {
        this.post({ type: 'favorites', entries: listFavorites(this.context) });
        return;
      }

      case 'addFavorite': {
        const entries = await addFavorite(this.context, {
          name: message.name,
          json: message.json,
          format: message.format,
          rootName: message.rootName,
        });
        this.post({ type: 'favorites', entries });
        this.post({
          type: 'toast',
          message: `Saved favorite “${message.name}”.`,
          level: 'info',
        });
        return;
      }

      case 'removeFavorite': {
        const entries = await removeFavorite(this.context, message.id);
        this.post({ type: 'favorites', entries });
        return;
      }

      case 'loadFavorite': {
        const favorite = getFavorite(this.context, message.id);
        if (!favorite) {
          this.post({
            type: 'toast',
            message: 'Favorite not found.',
            level: 'error',
          });
          return;
        }
        this.post({
          type: 'setJson',
          json: favorite.json,
          format: favorite.format,
          rootName: favorite.rootName,
        });
        return;
      }

      default:
        return;
    }
  }

  private runGenerate(input: {
    json: string;
    format: OutputFormat;
    rootName?: string;
    autoDetectRootName?: boolean;
  }): void {
    this.post({ type: 'progress', message: 'Generating preview…' });
    const result = generateLivePreview(input);
    this.post({ type: 'progress', message: null });
    this.post({
      type: 'update',
      code: result.code,
      error: result.error,
      warning: result.warning,
      rootName: result.rootName,
      format: result.format,
      tabs: result.tabs,
      fileName: result.fileName,
    });
  }

  private async exportToFile(
    text: string,
    fileName = 'interfaces.ts',
  ): Promise<void> {
    const format = getExtensionConfig().outputFormat;
    const uri = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(fileName || defaultFileName('interfaces', format)),
      filters: {
        TypeScript: ['ts'],
        'All Files': ['*'],
      },
      saveLabel: 'Export',
      title: `Export ${formatLabel(format)}`,
    });

    if (!uri) {
      return;
    }

    try {
      await vscode.workspace.fs.writeFile(uri, Buffer.from(text, 'utf8'));
      this.post({
        type: 'toast',
        message: `Exported ${uri.fsPath}`,
        level: 'info',
      });
    } catch (error) {
      logger.error(`Failed to save file: ${uri.fsPath}`, error);
      this.post({
        type: 'toast',
        message: `Failed to export file: ${uri.fsPath}`,
        level: 'error',
      });
    }
  }

  private dispose(): void {
    GeneratorPanel.current = undefined;
    while (this.disposables.length) {
      this.disposables.pop()?.dispose();
    }
  }
}

function getNonce(): string {
  const chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let nonce = '';
  for (let index = 0; index < 32; index += 1) {
    nonce += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return nonce;
}
