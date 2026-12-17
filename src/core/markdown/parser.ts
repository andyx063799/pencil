export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; children: InlineToken[] }
  | { type: 'italic'; children: InlineToken[] }
  | { type: 'strike'; children: InlineToken[] }
  | { type: 'code'; value: string }
  | { type: 'wikilink'; target: string; alias?: string; heading?: string }
  | { type: 'tag'; tag: string }
  | { type: 'link'; label: string; href: string }
  | { type: 'image'; alt: string; src: string };

export type BlockNode =
  | { type: 'heading'; level: number; text: string; tokens: InlineToken[]; line: number }
  | { type: 'paragraph'; tokens: InlineToken[]; line: number }
  | { type: 'codeblock'; lang: string; code: string; line: number }
  | { type: 'blockquote'; lines: InlineToken[][]; line: number }
  | { type: 'callout'; kind: string; title: string; lines: InlineToken[][]; line: number }
  | {
      type: 'list';
      ordered: boolean;
      items: Array<{
        line: number;
        checked?: boolean;
        tokens: InlineToken[];
      }>;
      line: number;
    }
  | {
      type: 'table';
      headers: InlineToken[][];
      rows: InlineToken[][][];
      line: number;
    }
  | { type: 'hr'; line: number };

export function parseInlineTokens(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let i = 0;

  while (i < input.length) {
    // Escaped character
    if (input[i] === '\\' && i + 1 < input.length) {
      tokens.push({ type: 'text', value: input[i + 1] });
      i += 2;
      continue;
    }

    // Inline code `...`
    if (input[i] === '`') {
      const end = input.indexOf('`', i + 1);
      if (end !== -1) {
        tokens.push({ type: 'code', value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // WikiLink [[target#heading|alias]]
    if (input.startsWith('[[', i)) {
      const end = input.indexOf(']]', i + 2);
      if (end !== -1) {
        const inner = input.slice(i + 2, end);
        const [targetPart, alias] = inner.split('|');
        const [target, heading] = targetPart.split('#');
        tokens.push({
          type: 'wikilink',
          target: target.trim(),
          heading: heading?.trim(),
          alias: alias?.trim(),
        });
        i = end + 2;
        continue;
      }
    }

    // Markdown image ![alt](src)
    if (input.startsWith('![', i)) {
      const closeBracket = input.indexOf(']', i + 2);
      if (closeBracket !== -1 && input[closeBracket + 1] === '(') {
        const closeParen = input.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          tokens.push({
            type: 'image',
            alt: input.slice(i + 2, closeBracket),
            src: input.slice(closeBracket + 2, closeParen).trim(),
          });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Standard Markdown Link [label](url)
    if (input[i] === '[') {
      const closeBracket = input.indexOf(']', i + 1);
      if (closeBracket !== -1 && input[closeBracket + 1] === '(') {
        const closeParen = input.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          const label = input.slice(i + 1, closeBracket);
          const href = input.slice(closeBracket + 2, closeParen).trim();
          tokens.push({ type: 'link', label, href });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Bold **...**
    if (input.startsWith('**', i)) {
      const end = input.indexOf('**', i + 2);
      if (end !== -1) {
        tokens.push({ type: 'bold', children: parseInlineTokens(input.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    // Strikethrough ~~...~~
    if (input.startsWith('~~', i)) {
      const end = input.indexOf('~~', i + 2);
      if (end !== -1) {
        tokens.push({ type: 'strike', children: parseInlineTokens(input.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    // Italic *...* or _..._
    if (input[i] === '*' && input[i + 1] !== '*') {
      const end = input.indexOf('*', i + 1);
      if (end !== -1 && end > i + 1) {
        tokens.push({ type: 'italic', children: parseInlineTokens(input.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }

    // Inline #tag (preceded by start or whitespace)
    if (input[i] === '#' && (i === 0 || /\s/.test(input[i - 1]))) {
      const tagMatch = input.slice(i).match(/^#([A-Za-zÀ-ÿ0-9_-]{2,40})/);
      if (tagMatch) {
        tokens.push({ type: 'tag', tag: tagMatch[1] });
        i += tagMatch[0].length;
        continue;
      }
    }

    // Plain text accumulation
    let nextSpecial = input.length;
    for (const marker of ['\\', '`', '[[', '[', '**', '~~', '*', '#', '!']) {
      const idx = input.indexOf(marker, i + 1);
      if (idx !== -1 && idx < nextSpecial) {
        nextSpecial = idx;
      }
    }
    tokens.push({ type: 'text', value: input.slice(i, nextSpecial) });
    i = nextSpecial;
  }

  return tokens;
}

export function parseMarkdownBlocks(body: string): BlockNode[] {
  const lines = body.split(/\r?\n/);
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr', line: i + 1 });
      i++;
      continue;
    }

    // Code block ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const startLine = i + 1;
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'codeblock', lang, code: codeLines.join('\n'), line: startLine });
      continue;
    }

    // Heading # ...
    const hMatch = rawLine.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      blocks.push({
        type: 'heading',
        level: hMatch[1].length,
        text: hMatch[2].trim(),
        tokens: parseInlineTokens(hMatch[2].trim()),
        line: i + 1,
      });
      i++;
      continue;
    }

    // Callout or Blockquote >
    if (trimmed.startsWith('>')) {
      const startLine = i + 1;
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }

      const calloutMatch = quoteLines[0]?.match(/^\[!([A-Za-z0-9_-]+)\]\s*(.*)$/);
      if (calloutMatch) {
        const kind = calloutMatch[1].toLowerCase();
        const title = calloutMatch[2].trim() || kind.charAt(0).toUpperCase() + kind.slice(1);
        const bodyLines = quoteLines.slice(1).map((l) => parseInlineTokens(l));
        blocks.push({ type: 'callout', kind, title, lines: bodyLines, line: startLine });
      } else {
        blocks.push({
          type: 'blockquote',
          lines: quoteLines.map((l) => parseInlineTokens(l)),
          line: startLine,
        });
      }
      continue;
    }

    // Markdown Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const startLine = i + 1;
      const splitRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => parseInlineTokens(cell.trim()));

      const headers = splitRow(rawLine);
      i += 2; // skip header & separator
      const rows: InlineToken[][][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows, line: startLine });
      continue;
    }

    // Unordered / Task / Ordered list
    const ulMatch = rawLine.match(/^\s*[-*]\s+(?:\[([ xX])\]\s+)?(.*)$/);
    const olMatch = rawLine.match(/^\s*\d+\.\s+(.*)$/);
    if (ulMatch || olMatch) {
      const startLine = i + 1;
      const ordered = Boolean(olMatch);
      const items: Array<{ line: number; checked?: boolean; tokens: InlineToken[] }> = [];

      while (i < lines.length) {
        const l = lines[i];
        const mUl = l.match(/^\s*[-*]\s+(?:\[([ xX])\]\s+)?(.*)$/);
        const mOl = l.match(/^\s*\d+\.\s+(.*)$/);
        if (!ordered && mUl) {
          items.push({
            line: i + 1,
            checked: mUl[1] !== undefined ? mUl[1].toLowerCase() === 'x' : undefined,
            tokens: parseInlineTokens(mUl[2]),
          });
          i++;
        } else if (ordered && mOl) {
          items.push({
            line: i + 1,
            tokens: parseInlineTokens(mOl[1]),
          });
          i++;
        } else {
          break;
        }
      }

      blocks.push({ type: 'list', ordered, items, line: startLine });
      continue;
    }

    // Paragraph (accumulate consecutive non-special lines)
    const startLine = i + 1;
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(-{3,}|\*{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push({
      type: 'paragraph',
      tokens: parseInlineTokens(paraLines.join(' ')),
      line: startLine,
    });
  }

  return blocks;
}
