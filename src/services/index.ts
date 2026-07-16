/**
 * Shared services: progress, history, favorites.
 */

export {
  withGenerationProgress,
  reportParseProgress,
} from './progress';
export {
  listHistory,
  pushHistory,
  clearHistory,
  getHistoryEntry,
} from './history';
export type { HistoryEntry } from './history';
export {
  listFavorites,
  addFavorite,
  removeFavorite,
  getFavorite,
} from './favorites';
export type { FavoriteTemplate } from './favorites';
