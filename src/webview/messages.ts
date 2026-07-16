/**
 * Message protocol between the Generator webview and the extension host.
 */

import type { OutputFormat } from '../types';
import type { FavoriteTemplate } from '../services/favorites';
import type { HistoryEntry } from '../services/history';
import type { CodeTab } from './splitTabs';

export type WebviewToHostMessage =
  | { type: 'ready' }
  | {
      type: 'generate';
      json: string;
      format: OutputFormat;
      rootName?: string;
      autoDetectRootName?: boolean;
    }
  | { type: 'format'; json: string }
  | { type: 'copy'; text: string }
  | { type: 'download'; text: string; fileName?: string }
  | { type: 'saveHistory'; json: string; format: OutputFormat; rootName: string; code: string }
  | { type: 'loadHistory'; id: string }
  | { type: 'clearHistory' }
  | { type: 'listHistory' }
  | {
      type: 'addFavorite';
      name: string;
      json: string;
      format: OutputFormat;
      rootName?: string;
    }
  | { type: 'removeFavorite'; id: string }
  | { type: 'loadFavorite'; id: string }
  | { type: 'listFavorites' };

export type HostToWebviewMessage =
  | {
      type: 'update';
      code: string;
      error: string | null;
      warning?: string | null;
      rootName?: string;
      format?: OutputFormat;
      tabs?: CodeTab[];
      fileName?: string;
      progress?: string | null;
    }
  | {
      type: 'formatted';
      json: string;
      error: string | null;
    }
  | {
      type: 'toast';
      message: string;
      level: 'info' | 'error';
    }
  | {
      type: 'setJson';
      json: string;
      format?: OutputFormat;
      rootName?: string;
    }
  | {
      type: 'history';
      entries: HistoryEntry[];
    }
  | {
      type: 'favorites';
      entries: FavoriteTemplate[];
    }
  | {
      type: 'progress';
      message: string | null;
    };
