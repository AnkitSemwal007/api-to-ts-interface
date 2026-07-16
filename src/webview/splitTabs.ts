/**
 * Split generated source into named declaration tabs for the preview UI.
 */

export interface CodeTab {
  id: string;
  title: string;
  code: string;
}

const DECL_START =
  /^(?:export\s+)?(?:interface|type|enum|const|function)\s+([A-Za-z_$][\w$]*)/m;

/**
 * Produce an "All" tab plus one tab per top-level declaration.
 */
export function splitCodeIntoTabs(code: string): CodeTab[] {
  const trimmed = code.trim();
  if (!trimmed) {
    return [];
  }

  const lines = code.replace(/\r\n/g, '\n').split('\n');
  const starts: number[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (
      /^(?:export\s+)?(?:interface|type|enum|const|function)\b/.test(line) ||
      /^import\b/.test(line)
    ) {
      // Group consecutive imports into the first block only via later merge
      starts.push(index);
    }
  }

  if (starts.length === 0) {
    return [{ id: 'all', title: 'All', code }];
  }

  // Merge leading import lines into the first real declaration when possible
  const blocks: Array<{ title: string; code: string }> = [];
  for (let i = 0; i < starts.length; i += 1) {
    const start = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1] : lines.length;
    const chunk = lines.slice(start, end).join('\n').trim();
    if (!chunk) {
      continue;
    }
    if (/^import\b/.test(chunk) && blocks.length === 0) {
      // Hold imports — prepend to next declaration
      const nextStart = i + 1 < starts.length ? starts[i + 1] : undefined;
      if (nextStart !== undefined) {
        const nextEnd =
          i + 2 < starts.length ? starts[i + 2] : lines.length;
        const nextChunk = lines.slice(nextStart, nextEnd).join('\n').trim();
        const merged = `${chunk}\n\n${nextChunk}`.trim();
        const title = extractTitle(nextChunk) || 'Imports';
        blocks.push({ title, code: merged });
        i += 1;
        continue;
      }
    }
    blocks.push({
      title: extractTitle(chunk) || `Part ${blocks.length + 1}`,
      code: chunk,
    });
  }

  const tabs: CodeTab[] = [
    { id: 'all', title: 'All', code: code.endsWith('\n') ? code : `${code}\n` },
  ];

  for (const [index, block] of blocks.entries()) {
    tabs.push({
      id: `decl-${index}-${block.title}`,
      title: block.title,
      code: block.code.endsWith('\n') ? block.code : `${block.code}\n`,
    });
  }

  return tabs;
}

function extractTitle(chunk: string): string | undefined {
  const match = chunk.match(DECL_START);
  return match?.[1];
}
