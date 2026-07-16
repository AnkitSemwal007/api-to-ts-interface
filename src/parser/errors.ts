/**
 * Errors thrown by the JSON parser layer.
 */

export class JsonParseError extends Error {
  readonly offset?: number;

  constructor(message: string, offset?: number) {
    super(message);
    this.name = 'JsonParseError';
    this.offset = offset;
  }
}
