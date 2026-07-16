/**
 * Merge generated declarations into an existing TypeScript source file
 * using the TypeScript Compiler API (no regex mutation of code).
 *
 * - Detects existing top-level interfaces / types / enums by name
 * - Updates matching declarations in place
 * - Appends only truly new declarations
 * - Leaves all unrelated source text untouched
 */

import ts from 'typescript';
import {
  collectGeneratedDeclarations,
  collectNamedDeclarations,
  getPropertyName,
  parseSourceFile,
  type NamedDeclarationInfo,
} from './declarations';

export interface TextEdit {
  start: number;
  end: number;
  text: string;
}

export interface MergeDeclarationsResult {
  /** Updated source text. */
  text: string;
  /** True when the file content changed. */
  changed: boolean;
  updated: string[];
  inserted: string[];
  skipped: string[];
}

export interface MergeDeclarationsOptions {
  /** Prefer keeping existing members not present in the generated interface. */
  mergeInterfaceMembers?: boolean;
}

/**
 * Merge generated TypeScript declarations into an existing source string.
 */
export function mergeGeneratedIntoSource(
  existingText: string,
  generatedText: string,
  fileName = 'file.ts',
  options: MergeDeclarationsOptions = {},
): MergeDeclarationsResult {
  const mergeInterfaceMembers = options.mergeInterfaceMembers !== false;
  const generated = collectGeneratedDeclarations(generatedText.trim());

  if (generated.length === 0) {
    return {
      text: existingText,
      changed: false,
      updated: [],
      inserted: [],
      skipped: [],
    };
  }

  const sourceFile = parseSourceFile(fileName, existingText);
  const existing = collectNamedDeclarations(sourceFile);

  const edits: TextEdit[] = [];
  const updated: string[] = [];
  const inserted: string[] = [];
  const skipped: string[] = [];
  const toAppend: string[] = [];

  const printer = ts.createPrinter({
    newLine: ts.NewLineKind.LineFeed,
    removeComments: true,
  });

  // Print against an empty source file so original leading trivia/comments
  // are never re-emitted into the replacement text.
  const printFile = ts.createSourceFile(
    '__print__.ts',
    '',
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  for (const gen of generated) {
    const current = existing.get(gen.name);

    if (!current) {
      const text = sliceNodeText(gen);
      toAppend.push(text);
      inserted.push(gen.name);
      continue;
    }

    // Kind mismatch (e.g. existing type vs generated interface) — replace whole decl.
    if (current.kind !== gen.kind) {
      const replacement = sliceNodeText(gen);
      if (existingText.slice(current.start, current.end) === replacement) {
        skipped.push(gen.name);
        continue;
      }
      edits.push({ start: current.start, end: current.end, text: replacement });
      updated.push(gen.name);
      continue;
    }

    if (
      current.kind === 'interface' &&
      gen.kind === 'interface' &&
      mergeInterfaceMembers
    ) {
      const merged = mergeInterfaceNodes(
        current.node as ts.InterfaceDeclaration,
        gen.node as ts.InterfaceDeclaration,
      );
      const replacement = printer.printNode(
        ts.EmitHint.Unspecified,
        merged,
        printFile,
      );

      if (normalizeWs(existingText.slice(current.start, current.end)) === normalizeWs(replacement)) {
        skipped.push(gen.name);
        continue;
      }

      edits.push({ start: current.start, end: current.end, text: replacement });
      updated.push(gen.name);
      continue;
    }

    // type alias / enum / non-merged interface → replace declaration text
    const replacement = sliceNodeText(gen);
    if (existingText.slice(current.start, current.end) === replacement) {
      skipped.push(gen.name);
      continue;
    }

    edits.push({ start: current.start, end: current.end, text: replacement });
    updated.push(gen.name);
  }

  let nextText = applyEdits(existingText, edits);

  if (toAppend.length > 0) {
    nextText = appendDeclarations(nextText, toAppend);
  }

  return {
    text: nextText,
    changed: nextText !== existingText,
    updated,
    inserted,
    skipped,
  };
}

/**
 * Merge interface members: generated properties win on name conflict;
 * existing members that are not regenerated are preserved.
 */
function mergeInterfaceNodes(
  existing: ts.InterfaceDeclaration,
  incoming: ts.InterfaceDeclaration,
): ts.InterfaceDeclaration {
  const byName = new Map<string, ts.TypeElement>();
  const anonymousExisting: ts.TypeElement[] = [];

  for (const member of existing.members) {
    const name = getPropertyName(member);
    if (name) {
      byName.set(name, member);
    } else {
      anonymousExisting.push(member);
    }
  }

  const ordered: ts.TypeElement[] = [];
  const seen = new Set<string>();

  for (const member of incoming.members) {
    const name = getPropertyName(member);
    if (name) {
      byName.set(name, member);
      ordered.push(member);
      seen.add(name);
    } else {
      ordered.push(member);
    }
  }

  for (const member of existing.members) {
    const name = getPropertyName(member);
    if (name && !seen.has(name)) {
      ordered.push(byName.get(name) ?? member);
      seen.add(name);
    }
  }

  // Preserve anonymous signatures (index/call) from the existing interface.
  ordered.push(...anonymousExisting);

  const modifiers = incoming.modifiers ?? existing.modifiers;

  return ts.factory.updateInterfaceDeclaration(
    existing,
    modifiers,
    existing.name,
    incoming.typeParameters ?? existing.typeParameters,
    incoming.heritageClauses ?? existing.heritageClauses,
    ordered,
  );
}

function sliceNodeText(info: NamedDeclarationInfo): string {
  const sf = info.node.getSourceFile();
  return sf.text.slice(info.start, info.end);
}

/**
 * Apply edits from the end of the file backwards so offsets stay valid.
 */
export function applyEdits(sourceText: string, edits: TextEdit[]): string {
  if (edits.length === 0) {
    return sourceText;
  }

  const ordered = [...edits].sort((left, right) => right.start - left.start);
  let result = sourceText;

  for (const edit of ordered) {
    result =
      result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }

  return result;
}

function appendDeclarations(sourceText: string, declarations: string[]): string {
  const block = declarations.join('\n\n');
  if (!sourceText) {
    return `${block}\n`;
  }

  const trimmedEnd = sourceText.replace(/\s+$/u, '');
  return `${trimmedEnd}\n\n${block}\n`;
}

function normalizeWs(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}
