/**
 * Human-friendly naming for generated TypeScript interfaces.
 *
 * Rules:
 * - Root object → options.rootName (e.g. User)
 * - Nested object property `address` → Address
 * - Plural arrays `employees` → Employee
 * - snake_case / camelCase → PascalCase (`employee_data`, `orderItems`)
 * - Collisions → numeric suffix (Address2, Address3, …)
 */

const RESERVED_WORDS = new Set([
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'new',
  'null',
  'return',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'var',
  'void',
  'while',
  'with',
  'as',
  'implements',
  'interface',
  'let',
  'package',
  'private',
  'protected',
  'public',
  'static',
  'yield',
  'any',
  'boolean',
  'constructor',
  'declare',
  'get',
  'module',
  'require',
  'number',
  'set',
  'string',
  'symbol',
  'type',
  'from',
  'of',
  'namespace',
  'keyof',
  'readonly',
  'unique',
  'infer',
  'abstract',
  'assert',
  'asserts',
  'async',
  'await',
]);

/** Last-segment wrappers that mean "collection of X". */
const COLLECTION_WRAPPERS = new Set([
  'list',
  'lists',
  'collection',
  'collections',
  'array',
  'arrays',
  'set',
  'sets',
]);

/** Words that end with "s" but are already singular. */
const SINGULAR_ENDING_S = new Set([
  'address',
  'alias',
  'analysis',
  'bus',
  'canvas',
  'class',
  'focus',
  'gas',
  'glass',
  'iris',
  'lens',
  'news',
  'series',
  'species',
  'status',
  'stylus',
  'this',
]);

/** Irregular plural → singular (lowercase keys). */
const IRREGULAR_SINGULARS: Record<string, string> = {
  people: 'person',
  children: 'child',
  men: 'man',
  women: 'woman',
  mice: 'mouse',
  geese: 'goose',
  feet: 'foot',
  teeth: 'tooth',
  indices: 'index',
  criteria: 'criterion',
  phenomena: 'phenomenon',
  data: 'data',
  media: 'media',
  metadata: 'metadata',
  info: 'info',
};

/**
 * Split a property key into words.
 * Handles camelCase, PascalCase, snake_case, kebab-case, and digits.
 */
export function tokenize(raw: string): string[] {
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([A-Za-z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Za-z])/g, '$1 $2')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function capitalizeWord(word: string): string {
  if (!word) {
    return word;
  }
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function toPascalCaseFromParts(parts: string[]): string {
  if (parts.length === 0) {
    return 'Interface';
  }

  const pascal = parts.map(capitalizeWord).join('');
  return /^[A-Za-z_]/.test(pascal) ? pascal : `I${pascal}`;
}

/**
 * Convert an arbitrary string into PascalCase.
 * `employee_data` → EmployeeData, `orderItems` → OrderItems
 */
export function toPascalCase(raw: string): string {
  return toPascalCaseFromParts(tokenize(raw));
}

/**
 * Best-effort English singularization for a single word/token.
 */
export function singularize(raw: string): string {
  const value = raw.trim();
  if (!value) {
    return value;
  }

  const lower = value.toLowerCase();

  if (IRREGULAR_SINGULARS[lower]) {
    return preserveCase(value, IRREGULAR_SINGULARS[lower]);
  }

  if (SINGULAR_ENDING_S.has(lower)) {
    return value;
  }

  if (lower.endsWith('ies') && value.length > 3) {
    return `${value.slice(0, -3)}y`;
  }

  if (
    lower.endsWith('ches') ||
    lower.endsWith('shes') ||
    lower.endsWith('xes') ||
    lower.endsWith('zes') ||
    lower.endsWith('sses')
  ) {
    return value.slice(0, -2);
  }

  if (lower.endsWith('oes') && value.length > 3) {
    return value.slice(0, -2);
  }

  if (lower.endsWith('ses') && value.length > 3) {
    return value.slice(0, -1);
  }

  if (lower.endsWith('s') && !lower.endsWith('ss') && value.length > 1) {
    return value.slice(0, -1);
  }

  return value;
}

function preserveCase(original: string, singularLower: string): string {
  if (original === original.toUpperCase()) {
    return singularLower.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase()) {
    return capitalizeWord(singularLower);
  }
  return singularLower;
}

/**
 * Nested object property → interface name.
 * `address` → Address, `company` → Company, `employee_data` → EmployeeData
 */
export function toObjectTypeName(propertyKey: string): string {
  const parts = tokenize(propertyKey);
  if (parts.length === 0) {
    return 'Interface';
  }
  return toPascalCaseFromParts(parts);
}

/**
 * Array property → element interface name (singular, human-friendly).
 *
 * - `employees` → Employee
 * - `orders` → Order
 * - `products` → Product
 * - `address_list` → Address
 * - `orderItems` → OrderItem
 * - `employee_data` → EmployeeData (kept as compound name)
 */
export function toArrayItemTypeName(propertyKey: string): string {
  const parts = tokenize(propertyKey);
  if (parts.length === 0) {
    return 'Item';
  }

  const normalized = parts.map((part) => part.toLowerCase());
  const last = normalized[normalized.length - 1];

  if (parts.length > 1 && COLLECTION_WRAPPERS.has(last)) {
    // address_list → Address
    return toPascalCaseFromParts(parts.slice(0, -1).map(singularizeLastSegment));
  }

  if (parts.length > 1 && last === 'items') {
    // orderItems → OrderItem
    return toPascalCaseFromParts([
      ...parts.slice(0, -1).map(singularizeLastSegment),
      'Item',
    ]);
  }

  if (parts.length > 1 && last === 'item') {
    return toPascalCaseFromParts([
      ...parts.slice(0, -1).map(singularizeLastSegment),
      'Item',
    ]);
  }

  // employees → Employee, products → Product
  const singularParts = [...parts];
  singularParts[singularParts.length - 1] = singularize(
    singularParts[singularParts.length - 1],
  );
  return toPascalCaseFromParts(singularParts);
}

function singularizeLastSegment(token: string): string {
  return singularize(token);
}

/**
 * @deprecated Prefer {@link toArrayItemTypeName} — kept as an alias for callers.
 */
export function toItemTypeName(propertyName: string): string {
  return toArrayItemTypeName(propertyName);
}

/**
 * True when a property key can be written unquoted in TypeScript.
 */
export function isValidIdentifier(name: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) && !RESERVED_WORDS.has(name);
}

/**
 * Format a property name for emission (quote when required).
 */
export function formatPropertyName(
  name: string,
  quoteStyle: 'single' | 'double' = 'single',
): string {
  if (isValidIdentifier(name)) {
    return name;
  }

  const quote = quoteStyle === 'single' ? "'" : '"';
  const escaped =
    quoteStyle === 'single'
      ? name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
      : name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `${quote}${escaped}${quote}`;
}

/**
 * Allocate a unique interface name.
 * On collision, appends a numeric suffix: Address, Address2, Address3, …
 */
export function allocateUniqueName(
  preferred: string,
  usedNames: Set<string>,
): string {
  const base = toPascalCase(preferred || 'Interface');

  if (!usedNames.has(base)) {
    usedNames.add(base);
    return base;
  }

  let suffix = 2;
  while (usedNames.has(`${base}${suffix}`)) {
    suffix += 1;
  }

  const unique = `${base}${suffix}`;
  usedNames.add(unique);
  return unique;
}
