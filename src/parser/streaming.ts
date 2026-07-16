/**
 * Streaming / incremental JSON parser with progress for large payloads.
 * Falls back to JSON.parse for small inputs (faster).
 */

import { JsonParseError } from './errors';

/** Inputs at or above this size use the streaming parser. */
export const STREAMING_THRESHOLD_BYTES = 256 * 1024;

/** Soft warning threshold for very large documents. */
export const LARGE_JSON_WARNING_BYTES = 1024 * 1024;

/** Hard ceiling — refuse to parse (configurable via settings). */
export const DEFAULT_MAX_JSON_BYTES = 16 * 1024 * 1024;

export interface ParseProgress {
  bytesRead: number;
  totalBytes: number;
  phase: 'parsing' | 'building' | 'done';
}

export interface StreamingParseOptions {
  /** Force streaming even for small inputs. */
  forceStreaming?: boolean;
  /** Maximum accepted UTF-8 byte length. */
  maxBytes?: number;
  onProgress?: (progress: ParseProgress) => void;
}

/**
 * Parse JSON with automatic large-document optimization.
 */
export function parseJsonSmart(
  raw: string,
  options: StreamingParseOptions = {},
): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new JsonParseError('JSON input is empty.');
  }

  const totalBytes = byteLength(trimmed);
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_JSON_BYTES;

  if (totalBytes > maxBytes) {
    throw new JsonParseError(
      `JSON is too large (${formatBytes(totalBytes)}). Maximum allowed is ${formatBytes(maxBytes)}.`,
    );
  }

  const useStreaming =
    options.forceStreaming || totalBytes >= STREAMING_THRESHOLD_BYTES;

  if (!useStreaming) {
    options.onProgress?.({
      bytesRead: totalBytes,
      totalBytes,
      phase: 'parsing',
    });
    try {
      const value = JSON.parse(trimmed) as unknown;
      options.onProgress?.({
        bytesRead: totalBytes,
        totalBytes,
        phase: 'done',
      });
      return value;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Invalid JSON.';
      throw new JsonParseError(`Failed to parse JSON: ${message}`);
    }
  }

  options.onProgress?.({
    bytesRead: 0,
    totalBytes,
    phase: 'parsing',
  });

  try {
    const parser = new StreamingJsonParser(trimmed, totalBytes, options.onProgress);
    const value = parser.parse();
    options.onProgress?.({
      bytesRead: totalBytes,
      totalBytes,
      phase: 'done',
    });
    return value;
  } catch (error) {
    if (error instanceof JsonParseError) {
      throw error;
    }
    const message =
      error instanceof Error ? error.message : 'Invalid JSON.';
    throw new JsonParseError(`Failed to parse JSON: ${message}`);
  }
}

export function isLargeJson(raw: string): boolean {
  return byteLength(raw.trim()) >= LARGE_JSON_WARNING_BYTES;
}

export function byteLength(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Recursive-descent JSON parser that reports progress as the cursor advances.
 */
class StreamingJsonParser {
  private readonly source: string;
  private readonly totalBytes: number;
  private readonly onProgress?: (progress: ParseProgress) => void;
  private index = 0;
  private lastProgressAt = 0;

  constructor(
    source: string,
    totalBytes: number,
    onProgress?: (progress: ParseProgress) => void,
  ) {
    this.source = source;
    this.totalBytes = totalBytes;
    this.onProgress = onProgress;
  }

  parse(): unknown {
    this.skipWhitespace();
    const value = this.parseValue();
    this.skipWhitespace();
    if (this.index < this.source.length) {
      throw new JsonParseError(
        `Unexpected trailing content at position ${this.index}.`,
      );
    }
    return value;
  }

  private parseValue(): unknown {
    this.skipWhitespace();
    this.maybeReportProgress();
    const char = this.source[this.index];

    if (char === '{') {
      return this.parseObject();
    }
    if (char === '[') {
      return this.parseArray();
    }
    if (char === '"') {
      return this.parseString();
    }
    if (char === 't') {
      return this.parseLiteral('true', true);
    }
    if (char === 'f') {
      return this.parseLiteral('false', false);
    }
    if (char === 'n') {
      return this.parseLiteral('null', null);
    }
    if (char === '-' || (char >= '0' && char <= '9')) {
      return this.parseNumber();
    }

    throw new JsonParseError(
      `Unexpected character ${JSON.stringify(char ?? 'EOF')} at position ${this.index}.`,
    );
  }

  private parseObject(): Record<string, unknown> {
    this.expect('{');
    this.skipWhitespace();
    const result: Record<string, unknown> = {};

    if (this.peek() === '}') {
      this.index += 1;
      return result;
    }

    let more = true;
    while (more) {
      this.skipWhitespace();
      if (this.peek() !== '"') {
        throw new JsonParseError(
          `Expected string key at position ${this.index}.`,
        );
      }
      const key = this.parseString();
      this.skipWhitespace();
      this.expect(':');
      result[key] = this.parseValue();
      this.skipWhitespace();
      const next = this.peek();
      if (next === '}') {
        this.index += 1;
        more = false;
      } else {
        this.expect(',');
      }
    }
    return result;
  }

  private parseArray(): unknown[] {
    this.expect('[');
    this.skipWhitespace();
    const result: unknown[] = [];

    if (this.peek() === ']') {
      this.index += 1;
      return result;
    }

    let more = true;
    while (more) {
      result.push(this.parseValue());
      this.skipWhitespace();
      const next = this.peek();
      if (next === ']') {
        this.index += 1;
        more = false;
      } else {
        this.expect(',');
      }
    }
    return result;
  }

  private parseString(): string {
    this.expect('"');
    let result = '';
    while (this.index < this.source.length) {
      const char = this.source[this.index];
      if (char === '"') {
        this.index += 1;
        return result;
      }
      if (char === '\\') {
        this.index += 1;
        result += this.parseEscape();
        continue;
      }
      if (char.charCodeAt(0) < 0x20) {
        throw new JsonParseError(
          `Invalid control character in string at position ${this.index}.`,
        );
      }
      result += char;
      this.index += 1;
    }
    throw new JsonParseError('Unterminated string.');
  }

  private parseEscape(): string {
    const char = this.source[this.index];
    if (char === undefined) {
      throw new JsonParseError('Unterminated escape sequence.');
    }
    this.index += 1;
    switch (char) {
      case '"':
      case '\\':
      case '/':
        return char;
      case 'b':
        return '\b';
      case 'f':
        return '\f';
      case 'n':
        return '\n';
      case 'r':
        return '\r';
      case 't':
        return '\t';
      case 'u': {
        const hex = this.source.slice(this.index, this.index + 4);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
          throw new JsonParseError(
            `Invalid unicode escape at position ${this.index - 1}.`,
          );
        }
        this.index += 4;
        return String.fromCharCode(Number.parseInt(hex, 16));
      }
      default:
        throw new JsonParseError(
          `Invalid escape \\${char} at position ${this.index - 1}.`,
        );
    }
  }

  private parseNumber(): number {
    const start = this.index;
    if (this.peek() === '-') {
      this.index += 1;
    }
    if (this.peek() === '0') {
      this.index += 1;
    } else if (this.peek() >= '1' && this.peek() <= '9') {
      while (this.peek() >= '0' && this.peek() <= '9') {
        this.index += 1;
      }
    } else {
      throw new JsonParseError(`Invalid number at position ${start}.`);
    }

    if (this.peek() === '.') {
      this.index += 1;
      if (!(this.peek() >= '0' && this.peek() <= '9')) {
        throw new JsonParseError(`Invalid number at position ${start}.`);
      }
      while (this.peek() >= '0' && this.peek() <= '9') {
        this.index += 1;
      }
    }

    if (this.peek() === 'e' || this.peek() === 'E') {
      this.index += 1;
      if (this.peek() === '+' || this.peek() === '-') {
        this.index += 1;
      }
      if (!(this.peek() >= '0' && this.peek() <= '9')) {
        throw new JsonParseError(`Invalid number at position ${start}.`);
      }
      while (this.peek() >= '0' && this.peek() <= '9') {
        this.index += 1;
      }
    }

    const text = this.source.slice(start, this.index);
    const value = Number(text);
    if (!Number.isFinite(value)) {
      throw new JsonParseError(`Invalid number "${text}" at position ${start}.`);
    }
    return value;
  }

  private parseLiteral(literal: string, value: unknown): unknown {
    if (this.source.startsWith(literal, this.index)) {
      this.index += literal.length;
      return value;
    }
    throw new JsonParseError(
      `Expected "${literal}" at position ${this.index}.`,
    );
  }

  private skipWhitespace(): void {
    while (this.index < this.source.length) {
      const char = this.source[this.index];
      if (
        char === ' ' ||
        char === '\n' ||
        char === '\r' ||
        char === '\t'
      ) {
        this.index += 1;
        continue;
      }
      break;
    }
  }

  private peek(): string {
    return this.source[this.index] ?? '';
  }

  private expect(char: string): void {
    if (this.peek() !== char) {
      throw new JsonParseError(
        `Expected "${char}" at position ${this.index}.`,
      );
    }
    this.index += 1;
  }

  private maybeReportProgress(): void {
    if (!this.onProgress) {
      return;
    }
    if (this.index - this.lastProgressAt < 64 * 1024) {
      return;
    }
    this.lastProgressAt = this.index;
    this.onProgress({
      bytesRead: Math.min(this.index, this.totalBytes),
      totalBytes: this.totalBytes,
      phase: 'parsing',
    });
  }
}
