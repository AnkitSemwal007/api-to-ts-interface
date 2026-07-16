/**
 * Generation history persisted in extension globalState.
 */

import type * as vscode from 'vscode';
import type { OutputFormat } from '../types';

const HISTORY_KEY = 'apiToTypescript.history';
const MAX_HISTORY = 40;

export interface HistoryEntry {
  id: string;
  timestamp: number;
  rootName: string;
  format: OutputFormat;
  jsonPreview: string;
  json: string;
  codePreview: string;
}

export function listHistory(
  context: vscode.ExtensionContext,
): HistoryEntry[] {
  return context.globalState.get<HistoryEntry[]>(HISTORY_KEY, []);
}

export async function pushHistory(
  context: vscode.ExtensionContext,
  entry: Omit<HistoryEntry, 'id' | 'timestamp' | 'jsonPreview' | 'codePreview'> & {
    code: string;
  },
): Promise<HistoryEntry[]> {
  const next: HistoryEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    rootName: entry.rootName,
    format: entry.format,
    json: entry.json,
    jsonPreview: truncate(entry.json, 160),
    codePreview: truncate(entry.code, 160),
  };

  const previous = listHistory(context).filter(
    (item) => item.json !== next.json || item.format !== next.format,
  );
  const updated = [next, ...previous].slice(0, MAX_HISTORY);
  await context.globalState.update(HISTORY_KEY, updated);
  return updated;
}

export async function clearHistory(
  context: vscode.ExtensionContext,
): Promise<void> {
  await context.globalState.update(HISTORY_KEY, []);
}

export function getHistoryEntry(
  context: vscode.ExtensionContext,
  id: string,
): HistoryEntry | undefined {
  return listHistory(context).find((entry) => entry.id === id);
}

function truncate(text: string, max: number): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= max) {
    return compact;
  }
  return `${compact.slice(0, max - 1)}…`;
}
