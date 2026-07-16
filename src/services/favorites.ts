/**
 * Favorite templates — saved JSON + format presets.
 */

import type * as vscode from 'vscode';
import type { OutputFormat } from '../types';

const FAVORITES_KEY = 'apiToTypescript.favorites';
const MAX_FAVORITES = 30;

export interface FavoriteTemplate {
  id: string;
  name: string;
  json: string;
  format: OutputFormat;
  rootName?: string;
  createdAt: number;
}

export function listFavorites(
  context: vscode.ExtensionContext,
): FavoriteTemplate[] {
  return context.globalState.get<FavoriteTemplate[]>(FAVORITES_KEY, []);
}

export async function addFavorite(
  context: vscode.ExtensionContext,
  template: Omit<FavoriteTemplate, 'id' | 'createdAt'>,
): Promise<FavoriteTemplate[]> {
  const next: FavoriteTemplate = {
    ...template,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };

  const previous = listFavorites(context).filter(
    (item) => item.name !== next.name,
  );
  const updated = [next, ...previous].slice(0, MAX_FAVORITES);
  await context.globalState.update(FAVORITES_KEY, updated);
  return updated;
}

export async function removeFavorite(
  context: vscode.ExtensionContext,
  id: string,
): Promise<FavoriteTemplate[]> {
  const updated = listFavorites(context).filter((item) => item.id !== id);
  await context.globalState.update(FAVORITES_KEY, updated);
  return updated;
}

export function getFavorite(
  context: vscode.ExtensionContext,
  id: string,
): FavoriteTemplate | undefined {
  return listFavorites(context).find((item) => item.id === id);
}
