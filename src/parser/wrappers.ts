/**
 * Detect and unwrap common API response envelope keys.
 *
 * Example:
 * `{ status: 200, success: true, data: { ... } }`
 * → user can generate from the entire response or only `data`.
 */

export const API_WRAPPER_KEYS = [
  'data',
  'result',
  'payload',
  'response',
  'body',
] as const;

export type ApiWrapperKey = (typeof API_WRAPPER_KEYS)[number];

/** Meta fields that often appear alongside a wrapped payload. */
const ENVELOPE_META_KEYS = new Set([
  'status',
  'success',
  'ok',
  'code',
  'message',
  'msg',
  'error',
  'errors',
  'meta',
  'metadata',
  'timestamp',
  'requestId',
  'request_id',
]);

export interface DetectedWrapper {
  key: ApiWrapperKey;
  /** The wrapped payload (object or array). */
  value: unknown;
  /** True when sibling keys look like an API envelope (status, success, …). */
  looksLikeEnvelope: boolean;
}

export type WrapperGenerationTarget =
  | { kind: 'entire'; value: unknown; label: string }
  | {
      kind: 'unwrap';
      key: ApiWrapperKey;
      value: unknown;
      label: string;
    };

/**
 * Find supported wrapper keys whose values are objects or arrays.
 */
export function detectApiWrappers(value: unknown): DetectedWrapper[] {
  if (!isPlainObject(value)) {
    return [];
  }

  const record = value;
  const keys = Object.keys(record);
  const hasEnvelopeMeta = keys.some((key) => ENVELOPE_META_KEYS.has(key));

  const detected: DetectedWrapper[] = [];

  for (const key of API_WRAPPER_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) {
      continue;
    }

    const payload = record[key];
    if (!isWrappablePayload(payload)) {
      continue;
    }

    detected.push({
      key,
      value: payload,
      looksLikeEnvelope: hasEnvelopeMeta,
    });
  }

  // Prefer envelope-looking wrappers first, then known key order.
  return detected.sort((left, right) => {
    if (left.looksLikeEnvelope !== right.looksLikeEnvelope) {
      return left.looksLikeEnvelope ? -1 : 1;
    }
    return (
      API_WRAPPER_KEYS.indexOf(left.key) - API_WRAPPER_KEYS.indexOf(right.key)
    );
  });
}

/**
 * True when the value looks like a common API envelope with a wrappable payload.
 */
export function hasApiWrapper(value: unknown): boolean {
  return detectApiWrappers(value).length > 0;
}

/**
 * Resolve the JSON value to generate from, given a Quick Pick choice.
 */
export function resolveWrapperTarget(
  root: unknown,
  choice: WrapperGenerationTarget,
): unknown {
  if (choice.kind === 'entire') {
    return root;
  }
  return choice.value;
}

/**
 * Build Quick Pick targets: entire response + each detected wrapper.
 */
export function buildWrapperTargets(
  root: unknown,
): WrapperGenerationTarget[] {
  const wrappers = detectApiWrappers(root);
  const targets: WrapperGenerationTarget[] = [
    {
      kind: 'entire',
      value: root,
      label: 'Entire response',
    },
  ];

  for (const wrapper of wrappers) {
    const payloadKind = Array.isArray(wrapper.value) ? 'array' : 'object';
    targets.push({
      kind: 'unwrap',
      key: wrapper.key,
      value: wrapper.value,
      label: `Only "${wrapper.key}" (${payloadKind})`,
    });
  }

  return targets;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isWrappablePayload(value: unknown): boolean {
  return (
    value !== null &&
    value !== undefined &&
    (Array.isArray(value) || isPlainObject(value))
  );
}
