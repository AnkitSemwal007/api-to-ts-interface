/**
 * Shared helpers for rendering schema libraries from SchemaBundle.
 */

import type { GenerateOptions } from '../../types';
import type { ValueFormat } from '../../types/formats';

export function indent(level: number, size: number): string {
  return ' '.repeat(level * size);
}

export function quoteKey(key: string, quoteStyle: 'single' | 'double'): string {
  const needsQuotes = !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);
  if (!needsQuotes) {
    return key;
  }
  const q = quoteStyle === 'double' ? '"' : "'";
  const escaped = key.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), `\\${q}`);
  return `${q}${escaped}${q}`;
}

export function quoteString(
  value: string,
  quoteStyle: 'single' | 'double',
): string {
  const q = quoteStyle === 'double' ? '"' : "'";
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(new RegExp(q, 'g'), `\\${q}`);
  return `${q}${escaped}${q}`;
}

export function exportKeyword(useExport: boolean): string {
  return useExport ? 'export ' : '';
}

export function formatHint(format?: ValueFormat): string {
  switch (format) {
    case 'iso-date':
      return 'ISO date';
    case 'iso-datetime':
      return 'ISO datetime';
    case 'uuid':
      return 'UUID';
    case 'email':
      return 'email';
    case 'url':
      return 'URL';
    case 'timestamp':
      return 'unix timestamp';
    default:
      return '';
  }
}

export function joinBlocks(blocks: string[]): string {
  return `${blocks.filter(Boolean).join('\n\n')}\n`;
}

export function styleMeta(options: GenerateOptions): {
  indentSize: number;
  quoteStyle: 'single' | 'double';
  useExport: boolean;
} {
  return {
    indentSize: options.indentation,
    quoteStyle: options.quoteStyle,
    useExport: options.useExport,
  };
}
