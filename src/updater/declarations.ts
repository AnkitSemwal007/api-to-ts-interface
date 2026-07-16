/**
 * Named top-level declaration discovery via the TypeScript Compiler API.
 */

import ts from 'typescript';

export type NamedDeclKind = 'interface' | 'type' | 'enum';

export interface NamedDeclarationInfo {
  kind: NamedDeclKind;
  name: string;
  node:
    | ts.InterfaceDeclaration
    | ts.TypeAliasDeclaration
    | ts.EnumDeclaration;
  /** Start offset including leading JSDoc (excludes other trivia). */
  start: number;
  end: number;
}

/**
 * Parse TypeScript / TSX source into a SourceFile.
 */
export function parseSourceFile(
  fileName: string,
  sourceText: string,
): ts.SourceFile {
  const kind = fileName.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS;

  return ts.createSourceFile(
    fileName,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    kind,
  );
}

/**
 * Collect top-level interface / type alias / enum declarations by name.
 * Nested declarations inside namespaces/modules are ignored so unrelated
 * scoped code is never modified.
 */
export function collectNamedDeclarations(
  sourceFile: ts.SourceFile,
): Map<string, NamedDeclarationInfo> {
  const declarations = new Map<string, NamedDeclarationInfo>();

  for (const statement of sourceFile.statements) {
    const info = toNamedDeclarationInfo(statement, sourceFile);
    if (!info) {
      continue;
    }

    // First wins — avoid clobbering earlier declarations if duplicates exist.
    if (!declarations.has(info.name)) {
      declarations.set(info.name, info);
    }
  }

  return declarations;
}

/**
 * Extract top-level named declarations from generated source text.
 */
export function collectGeneratedDeclarations(
  generatedText: string,
): NamedDeclarationInfo[] {
  const sourceFile = parseSourceFile('__generated__.ts', generatedText);
  const result: NamedDeclarationInfo[] = [];

  for (const statement of sourceFile.statements) {
    const info = toNamedDeclarationInfo(statement, sourceFile);
    if (info) {
      result.push(info);
    }
  }

  return result;
}

function toNamedDeclarationInfo(
  statement: ts.Statement,
  sourceFile: ts.SourceFile,
): NamedDeclarationInfo | undefined {
  if (ts.isInterfaceDeclaration(statement) && statement.name) {
    return {
      kind: 'interface',
      name: statement.name.text,
      node: statement,
      start: statement.getStart(sourceFile, false),
      end: statement.end,
    };
  }

  if (ts.isTypeAliasDeclaration(statement) && statement.name) {
    return {
      kind: 'type',
      name: statement.name.text,
      node: statement,
      start: statement.getStart(sourceFile, false),
      end: statement.end,
    };
  }

  if (ts.isEnumDeclaration(statement) && statement.name) {
    return {
      kind: 'enum',
      name: statement.name.text,
      node: statement,
      start: statement.getStart(sourceFile, false),
      end: statement.end,
    };
  }

  return undefined;
}

export function getPropertyName(
  member: ts.TypeElement,
): string | undefined {
  if (
    !ts.isPropertySignature(member) &&
    !ts.isMethodSignature(member) &&
    !ts.isGetAccessorDeclaration(member) &&
    !ts.isSetAccessorDeclaration(member)
  ) {
    // Index / call signatures — keep by identity via text later
    return undefined;
  }

  if (!member.name) {
    return undefined;
  }

  if (ts.isIdentifier(member.name) || ts.isPrivateIdentifier(member.name)) {
    return member.name.text;
  }

  if (ts.isStringLiteral(member.name) || ts.isNumericLiteral(member.name)) {
    return member.name.text;
  }

  if (ts.isComputedPropertyName(member.name)) {
    return undefined;
  }

  return undefined;
}
