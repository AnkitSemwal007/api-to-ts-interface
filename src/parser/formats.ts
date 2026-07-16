/**
 * Detect specialized scalar formats from sample values.
 */

import type { ValueFormat } from '../types/formats';

export type { ValueFormat };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EMAIL_RE =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

/** Date only: 2024-01-15 */
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Date-time: 2024-01-15T10:30:00Z / with offset / with millis */
const ISO_DATETIME_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/** Soft cap — beyond this we treat the field as free-form string. */
export const MAX_TRACKED_STRING_LITERALS = 32;

/**
 * Detect a string format. Returns undefined for ordinary strings.
 */
export function detectStringFormat(value: string): ValueFormat | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  if (UUID_RE.test(trimmed)) {
    return 'uuid';
  }

  if (ISO_DATETIME_RE.test(trimmed) && !Number.isNaN(Date.parse(trimmed))) {
    return 'iso-datetime';
  }

  if (ISO_DATE_RE.test(trimmed) && isValidIsoDate(trimmed)) {
    return 'iso-date';
  }

  if (EMAIL_RE.test(trimmed) && trimmed.length <= 254) {
    return 'email';
  }

  if (isUrl(trimmed)) {
    return 'url';
  }

  return undefined;
}

/**
 * Detect unix timestamp numbers (seconds or milliseconds).
 */
export function detectNumberFormat(value: number): ValueFormat | undefined {
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    return undefined;
  }

  // Seconds since epoch ≈ 2001–2100
  if (value >= 1_000_000_000 && value <= 4_102_444_800) {
    return 'timestamp';
  }

  // Milliseconds since epoch
  if (value >= 1_000_000_000_000 && value <= 4_102_444_800_000) {
    return 'timestamp';
  }

  return undefined;
}

/**
 * True when a string looks like a discrete enum member (not free text).
 */
export function isEnumLikeLiteral(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) {
    return false;
  }

  // Identifier-like: Pending, APPROVED, in_progress, pending-review
  return /^[A-Za-z_][A-Za-z0-9_-]*$/.test(trimmed);
}

export function formatTypeName(format: ValueFormat): string {
  switch (format) {
    case 'iso-date':
      return 'IsoDate';
    case 'iso-datetime':
      return 'IsoDateTime';
    case 'uuid':
      return 'Uuid';
    case 'email':
      return 'Email';
    case 'url':
      return 'Url';
    case 'timestamp':
      return 'Timestamp';
    default:
      return 'string';
  }
}

export function formatBaseType(format: ValueFormat): 'string' | 'number' {
  return format === 'timestamp' ? 'number' : 'string';
}

/**
 * True when literals should become a string union / enum.
 */
export function isEnumCandidate(
  literals: string[] | undefined,
  maxValues: number,
): boolean {
  if (!literals || literals.length < 2 || literals.length > maxValues) {
    return false;
  }
  return literals.every(isEnumLikeLiteral);
}

function isValidIsoDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
