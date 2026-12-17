export type NoteKind = 'note' | 'scene' | 'character' | 'location' | 'rule' | 'artifact' | 'technical';

export type SceneStatus = 'draft' | 'revision' | 'final';

export interface NoteFrontmatter {
  title?: string;
  kind?: NoteKind;
  tags?: string[];
  aliases?: string[];
  storylines?: string[];
  act?: string;
  sceneOrder?: number;
  status?: SceneStatus;
  pov?: string;
  location?: string;
  summary?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface WikiLinkRef {
  raw: string;
  target: string;
  alias?: string;
  heading?: string;
  line: number;
  column: number;
}

export interface HeadingNode {
  level: number;
  text: string;
  line: number;
  slug: string;
}

export interface NoteFile {
  /** Normalized relative path inside the vault, e.g. "Historia/Escenas/01-El-Eclipse.md" */
  path: string;
  /** File name without extension, used as default WikiLink target */
  name: string;
  /** Parent folder path, "" for vault root */
  folder: string;
  /** Full raw Markdown content including YAML frontmatter */
  rawContent: string;
  /** Parsed frontmatter object */
  frontmatter: NoteFrontmatter;
  /** Markdown body without frontmatter */
  body: string;
  /** Extracted outgoing WikiLinks */
  links: WikiLinkRef[];
  /** Extracted tags (from frontmatter + inline #tags) */
  tags: string[];
  /** Extracted headings for document outline */
  headings: HeadingNode[];
  /** Word count of body */
  wordCount: number;
  /** Last modified timestamp (epoch ms) */
  updatedAt: number;
}

export interface FolderEntry {
  path: string;
  name: string;
  parent: string;
}

export interface BacklinkMatch {
  sourcePath: string;
  sourceName: string;
  line: number;
  snippet: string;
}

export interface UnlinkedMention {
  sourcePath: string;
  sourceName: string;
  line: number;
  snippet: string;
  matchedText: string;
}

export interface SearchResult {
  path: string;
  name: string;
  folder: string;
  kind: NoteKind;
  score: number;
  matches: Array<{
    line: number;
    text: string;
  }>;
  tags: string[];
}

export type EditorViewMode = 'live' | 'source' | 'split' | 'preview';

export type WorkspaceTabType =
  | { type: 'note'; path: string }
  | { type: 'graph' }
  | { type: 'storylines' };

export interface WorkspaceTab {
  id: string;
  title: string;
  payload: WorkspaceTabType;
  pinned?: boolean;
}
