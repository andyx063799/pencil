import type { NoteFrontmatter } from '../types/vault';

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function parseScalar(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null' || trimmed === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(',').map((item) => String(parseScalar(item)));
  }
  return trimmed;
}

/**
 * Dependency-free YAML frontmatter parser safe for browser & Tauri WebView.
 */
export function parseFrontmatter(rawContent: string): {
  frontmatter: NoteFrontmatter;
  body: string;
} {
  const match = rawContent.match(FRONTMATTER_REGEX);
  if (!match) {
    return { frontmatter: {}, body: rawContent };
  }

  const yamlBlock = match[1];
  const body = rawContent.slice(match[0].length);
  const frontmatter: NoteFrontmatter = {};

  const lines = yamlBlock.split(/\r?\n/);
  let currentArrayKey: string | null = null;

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentArrayKey) {
      const arr = Array.isArray(frontmatter[currentArrayKey])
        ? (frontmatter[currentArrayKey] as unknown[])
        : [];
      arr.push(parseScalar(listMatch[1]));
      frontmatter[currentArrayKey] = arr;
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kvMatch) {
      const [, key, rest] = kvMatch;
      if (rest.trim() === '') {
        frontmatter[key] = [];
        currentArrayKey = key;
      } else {
        frontmatter[key] = parseScalar(rest);
        currentArrayKey = null;
      }
    }
  }

  return { frontmatter, body };
}

function serializeValue(val: unknown): string {
  if (val === null || val === undefined) return '""';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    const items = val.map((item) => {
      const str = String(item);
      return /[:#,\[\]]/.test(str) ? `"${str.replace(/"/g, '\\"')}"` : str;
    });
    return `[${items.join(', ')}]`;
  }
  const str = String(val);
  if (str === '' || /[:#\[\]{}&*!|>'"%@`]/.test(str) || /^\s|\s$/.test(str)) {
    return `"${str.replace(/"/g, '\\"')}"`;
  }
  return str;
}

export function serializeMarkdownWithFrontmatter(
  frontmatter: NoteFrontmatter,
  body: string
): string {
  const entries = Object.entries(frontmatter).filter(
    ([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)
  );

  if (entries.length === 0) {
    return body;
  }

  const lines = entries.map(([key, value]) => `${key}: ${serializeValue(value)}`);
  const cleanBody = body.replace(/^\r?\n/, '');
  return `---\n${lines.join('\n')}\n---\n\n${cleanBody}`;
}
