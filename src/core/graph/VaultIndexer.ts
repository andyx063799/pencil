import { parseFrontmatter } from '../markdown/frontmatter';
import type { StoredFileRecord } from '../storage/StorageAdapter';
import type { GraphData, GraphEdge, GraphFilter, GraphNode } from '../types/graph';
import type { PlotGapWarning, SceneItem, StoryBibleEntry, Storyline } from '../types/storylines';
import type {
  BacklinkMatch,
  HeadingNode,
  NoteFile,
  NoteKind,
  SceneStatus,
  SearchResult,
  UnlinkedMention,
  WikiLinkRef,
} from '../types/vault';

const WIKILINK_REGEX = /\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g;
const INLINE_TAG_REGEX = /(?:^|\s)#([A-Za-zÀ-ÿ0-9_-]{2,40})/g;
const HEADING_REGEX = /^(#{1,6})\s+(.+)$/;

export function getFileNameWithoutExt(path: string): string {
  const base = path.split('/').pop() ?? path;
  return base.replace(/\.md$/i, '');
}

export function getParentFolder(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function parseNoteRecord(record: StoredFileRecord): NoteFile {
  const { frontmatter, body } = parseFrontmatter(record.rawContent);
  const name = getFileNameWithoutExt(record.path);
  const folder = getParentFolder(record.path);

  const links: WikiLinkRef[] = [];
  const headings: HeadingNode[] = [];
  const tagSet = new Set<string>();

  if (Array.isArray(frontmatter.tags)) {
    for (const t of frontmatter.tags) {
      const clean = String(t).replace(/^#/, '').trim();
      if (clean) tagSet.add(clean);
    }
  }

  const lines = body.split(/\r?\n/);
  let inCodeFence = false;

  lines.forEach((lineText, idx) => {
    const lineNum = idx + 1;
    if (/^```/.test(lineText.trim())) {
      inCodeFence = !inCodeFence;
      return;
    }
    if (inCodeFence) return;

    const hMatch = lineText.match(HEADING_REGEX);
    if (hMatch) {
      headings.push({
        level: hMatch[1].length,
        text: hMatch[2].trim(),
        line: lineNum,
        slug: slugify(hMatch[2].trim()),
      });
    }

    WIKILINK_REGEX.lastIndex = 0;
    let wMatch: RegExpExecArray | null;
    while ((wMatch = WIKILINK_REGEX.exec(lineText)) !== null) {
      links.push({
        raw: wMatch[0],
        target: wMatch[1].trim(),
        heading: wMatch[2]?.trim(),
        alias: wMatch[3]?.trim(),
        line: lineNum,
        column: wMatch.index + 1,
      });
    }

    INLINE_TAG_REGEX.lastIndex = 0;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = INLINE_TAG_REGEX.exec(lineText)) !== null) {
      tagSet.add(tMatch[1]);
    }
  });

  const cleanTextForWords = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_`>\[\]|-]/g, ' ')
    .trim();
  const wordCount = cleanTextForWords ? cleanTextForWords.split(/\s+/).length : 0;

  return {
    path: record.path,
    name,
    folder,
    rawContent: record.rawContent,
    frontmatter,
    body,
    links,
    tags: Array.from(tagSet),
    headings,
    wordCount,
    updatedAt: record.updatedAt,
  };
}

export type NoteResolver = (target: string) => NoteFile | undefined;

// The store replaces the notes array on every edit, so WeakMap caches are
// automatically collected with old arrays and never keep stale data alive.
const resolverCache = new WeakMap<NoteFile[], NoteResolver>();

/**
 * Build a lookup index once (O(n)) so resolving many wiki links is O(1)
 * instead of scanning the whole vault for every link.
 */
export function createNoteResolver(notes: NoteFile[]): NoteResolver {
  const byName = new Map<string, NoteFile>();
  const byPath = new Map<string, NoteFile>();
  const byAlias = new Map<string, NoteFile>();

  for (const note of notes) {
    const name = note.name.toLowerCase();
    if (!byName.has(name)) byName.set(name, note);
    const path = note.path.toLowerCase();
    if (!byPath.has(path)) byPath.set(path, note);
    const withoutExt = path.replace(/\.md$/, '');
    if (!byPath.has(withoutExt)) byPath.set(withoutExt, note);
    if (Array.isArray(note.frontmatter.aliases)) {
      for (const alias of note.frontmatter.aliases) {
        const key = String(alias).trim().toLowerCase();
        if (key && !byAlias.has(key)) byAlias.set(key, note);
      }
    }
  }

  return (target: string) => {
    const norm = target.trim().toLowerCase().replace(/\.md$/, '');
    if (!norm) return undefined;
    return byName.get(norm) ?? byPath.get(norm) ?? byPath.get(`${norm}.md`) ?? byAlias.get(norm);
  };
}

export function getNoteResolver(notes: NoteFile[]): NoteResolver {
  let resolver = resolverCache.get(notes);
  if (!resolver) {
    resolver = createNoteResolver(notes);
    resolverCache.set(notes, resolver);
  }
  return resolver;
}

export function resolveNoteByTarget(notes: NoteFile[], target: string): NoteFile | undefined {
  return getNoteResolver(notes)(target);
}

const backlinksCache = new WeakMap<NoteFile[], Map<string, BacklinkMatch[]>>();

export function computeBacklinks(targetNote: NoteFile, allNotes: NoteFile[]): BacklinkMatch[] {
  let perNotes = backlinksCache.get(allNotes);
  if (!perNotes) {
    perNotes = new Map();
    backlinksCache.set(allNotes, perNotes);
  }
  const cached = perNotes.get(targetNote.path);
  if (cached) return cached;

  const targetNames = new Set<string>([targetNote.name.toLowerCase()]);
  if (Array.isArray(targetNote.frontmatter.aliases)) {
    for (const alias of targetNote.frontmatter.aliases) {
      targetNames.add(String(alias).trim().toLowerCase());
    }
  }
  const targetPath = targetNote.path.toLowerCase().replace(/\.md$/, '');

  const results: BacklinkMatch[] = [];
  for (const note of allNotes) {
    if (note.path === targetNote.path) continue;
    const matchingLinks = note.links.filter((link) => {
      const linkTarget = link.target.toLowerCase().replace(/\.md$/, '');
      return targetNames.has(linkTarget) || linkTarget === targetPath;
    });
    if (matchingLinks.length === 0) continue;
    const lines = note.body.split(/\r?\n/);
    for (const link of matchingLinks) {
      results.push({
        sourcePath: note.path,
        sourceName: note.name,
        line: link.line,
        snippet: lines[link.line - 1]?.trim() ?? '',
      });
    }
  }
  perNotes.set(targetNote.path, results);
  return results;
}

const mentionsCache = new WeakMap<NoteFile[], Map<string, UnlinkedMention[]>>();

export function computeUnlinkedMentions(
  targetNote: NoteFile,
  allNotes: NoteFile[]
): UnlinkedMention[] {
  let perNotes = mentionsCache.get(allNotes);
  if (!perNotes) {
    perNotes = new Map();
    mentionsCache.set(allNotes, perNotes);
  }
  const cached = perNotes.get(targetNote.path);
  if (cached) return cached;

  const candidates = [targetNote.name];
  if (Array.isArray(targetNote.frontmatter.aliases)) {
    for (const alias of targetNote.frontmatter.aliases) {
      const aliasText = String(alias).trim();
      if (aliasText.length >= 3) candidates.push(aliasText);
    }
  }

  const validTerms = Array.from(
    new Set(candidates.filter((term) => term.length >= 3).map((term) => term.toLowerCase()))
  );
  if (validTerms.length === 0) return [];

  // Compile once per call instead of once per term per line.
  const matchers = validTerms.map((term) => ({
    needle: term,
    regex: new RegExp(`\\b(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\b`, 'i'),
  }));

  const mentions: UnlinkedMention[] = [];

  for (const note of allNotes) {
    if (note.path === targetNote.path) continue;
    // Body-level prefilter: a term must appear somewhere in the note.
    const lowerBody = getLowerBody(note);
    if (!validTerms.some((term) => lowerBody.includes(term))) continue;

    const lines = note.body.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx += 1) {
      const lineText = lines[idx];
      const lowerLine = lineText.toLowerCase();
      const hasCandidate = validTerms.some((term) => lowerLine.includes(term));
      if (!hasCandidate) continue;
      // Strip existing wikilinks before searching for unlinked occurrences.
      const withoutLinks = lineText.replace(/\[\[[^\]]+\]\]/g, (m) => ' '.repeat(m.length));
      for (const matcher of matchers) {
        const match = withoutLinks.match(matcher.regex);
        if (match) {
          mentions.push({
            sourcePath: note.path,
            sourceName: note.name,
            line: idx + 1,
            snippet: lineText.trim(),
            matchedText: match[1],
          });
          break;
        }
      }
    }
  }

  perNotes.set(targetNote.path, mentions);
  return mentions;
}

export interface ParsedSearchQuery {
  terms: string[];
  tags: string[];
  paths: string[];
  kinds: string[];
}

/**
 * Supports plain terms, quoted phrases and the `tag:`, `path:` and `kind:`
 * operators. Unknown `foo:bar` tokens are treated as plain text.
 */
export function parseSearchQuery(query: string): ParsedSearchQuery {
  const terms: string[] = [];
  const tags: string[] = [];
  const paths: string[] = [];
  const kinds: string[] = [];
  const tokenPattern = /"([^"]*)"|(\S+)/g;

  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(query)) !== null) {
    if (match[1] !== undefined) {
      const phrase = match[1].trim().toLowerCase();
      if (phrase) terms.push(phrase);
      continue;
    }

    const token = match[2].toLowerCase();
    if (!token) continue;

    const separator = token.indexOf(':');
    if (separator > 0) {
      const key = token.slice(0, separator);
      const value = token.slice(separator + 1).replace(/^#/, '');
      if (value && (key === 'tag' || key === 'path' || key === 'kind')) {
        if (key === 'tag') tags.push(value);
        else if (key === 'path') paths.push(value);
        else kinds.push(value);
        continue;
      }
    }

    terms.push(token);
  }

  return { terms, tags, paths, kinds };
}

// Note objects are replaced on every edit, so this cache invalidates itself
// without keeping stale copies of the whole vault alive.
const lowerBodyCache = new WeakMap<NoteFile, string>();

function getLowerBody(note: NoteFile): string {
  const cached = lowerBodyCache.get(note);
  if (cached !== undefined) return cached;
  const lower = note.body.toLowerCase();
  lowerBodyCache.set(note, lower);
  return lower;
}

const DEFAULT_SEARCH_LIMIT = 100;

export function searchNotes(
  notes: NoteFile[],
  query: string,
  tagFilter?: string,
  limit = DEFAULT_SEARCH_LIMIT
): SearchResult[] {
  const parsed = parseSearchQuery(query);
  const tag = tagFilter?.replace(/^#/, '').toLowerCase();
  const hasQuery =
    parsed.terms.length > 0 ||
    parsed.tags.length > 0 ||
    parsed.paths.length > 0 ||
    parsed.kinds.length > 0;

  const results: SearchResult[] = [];

  for (const note of notes) {
    if (tag && !note.tags.some((t) => t.toLowerCase() === tag)) continue;

    if (
      parsed.tags.length > 0 &&
      !parsed.tags.every((wanted) => note.tags.some((t) => t.toLowerCase() === wanted))
    ) {
      continue;
    }

    const kind = (note.frontmatter.kind as NoteKind) ?? 'note';
    if (parsed.kinds.length > 0 && !parsed.kinds.includes(kind.toLowerCase())) continue;

    const lowerPath = note.path.toLowerCase();
    if (parsed.paths.length > 0 && !parsed.paths.every((p) => lowerPath.includes(p))) {
      continue;
    }

    const lowerName = note.name.toLowerCase();
    const lowerSummary = String(note.frontmatter.summary ?? '').toLowerCase();
    const lowerTags = note.tags.join(' ').toLowerCase();

    let score = 1;
    let lineMatches: Array<{ line: number; text: string }> = [];

    if (hasQuery && parsed.terms.length > 0) {
      const lowerBody = getLowerBody(note);
      const haystack = `${lowerName}\n${lowerPath}\n${lowerTags}\n${lowerSummary}\n${lowerBody}`;
      if (!parsed.terms.every((term) => haystack.includes(term))) continue;

      score = 0;
      for (const term of parsed.terms) {
        if (lowerName.includes(term)) score += 10;
        if (lowerTags.includes(term)) score += 6;
        if (lowerSummary.includes(term)) score += 4;
        if (lowerBody.includes(term)) score += 2;
      }

      if (score > 0) {
        const lines = note.body.split(/\r?\n/);
        for (let idx = 0; idx < lines.length && lineMatches.length < 3; idx += 1) {
          const lineLower = lines[idx].toLowerCase();
          if (parsed.terms.some((term) => lineLower.includes(term))) {
            lineMatches.push({ line: idx + 1, text: lines[idx].trim() });
          }
        }
      }
    }

    results.push({
      path: note.path,
      name: note.name,
      folder: note.folder,
      kind,
      score,
      matches: lineMatches,
      tags: note.tags,
    });
  }

  return results
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export function buildKnowledgeGraph(notes: NoteFile[], filter: GraphFilter): GraphData {
  const nodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();
  const resolveOnce = getNoteResolver(notes);

  const q = filter.query.trim().toLowerCase();

  const filteredNotes = notes.filter((note) => {
    const kind = (note.frontmatter.kind as NoteKind) ?? 'note';
    if (filter.kindFilter !== 'all' && kind !== filter.kindFilter) return false;
    if (filter.storylineId !== 'all') {
      const sls = Array.isArray(note.frontmatter.storylines)
        ? note.frontmatter.storylines.map(String)
        : [];
      if (!sls.includes(filter.storylineId)) return false;
    }
    if (q) {
      const hay = `${note.name} ${note.tags.join(' ')} ${note.body.slice(0, 300)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const total = Math.max(filteredNotes.length, 1);
  filteredNotes.forEach((note, idx) => {
    const angle = (idx / total) * Math.PI * 2;
    const radius = 160 + (idx % 3) * 55;
    nodeMap.set(`note:${note.path}`, {
      id: `note:${note.path}`,
      label: note.name,
      path: note.path,
      kind: (note.frontmatter.kind as NoteKind) ?? 'note',
      storylines: Array.isArray(note.frontmatter.storylines)
        ? note.frontmatter.storylines.map(String)
        : [],
      tags: note.tags,
      degree: 0,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
    });
  });

  for (const note of filteredNotes) {
    const sourceId = `note:${note.path}`;

    for (const link of note.links) {
      const resolved = resolveOnce(link.target);
      let targetId: string | null = null;

      if (resolved && nodeMap.has(`note:${resolved.path}`)) {
        targetId = `note:${resolved.path}`;
      } else if (!resolved && filter.showUnresolved) {
        targetId = `unresolved:${link.target.toLowerCase()}`;
        if (!nodeMap.has(targetId)) {
          nodeMap.set(targetId, {
            id: targetId,
            label: link.target,
            kind: 'unresolved',
            storylines: [],
            tags: [],
            degree: 0,
            x: (Math.random() - 0.5) * 260,
            y: (Math.random() - 0.5) * 260,
            vx: 0,
            vy: 0,
          });
        }
      }

      if (targetId && targetId !== sourceId) {
        const edgeKey = [sourceId, targetId].sort().join('->');
        if (!edgeMap.has(edgeKey)) {
          edgeMap.set(edgeKey, {
            id: edgeKey,
            source: sourceId,
            target: targetId,
            kind: 'wikilink',
          });
        }
      }
    }

    if (filter.showTags) {
      for (const tag of note.tags) {
        const tagId = `tag:${tag.toLowerCase()}`;
        if (!nodeMap.has(tagId)) {
          nodeMap.set(tagId, {
            id: tagId,
            label: `#${tag}`,
            kind: 'tag',
            storylines: [],
            tags: [tag],
            degree: 0,
            x: (Math.random() - 0.5) * 320,
            y: (Math.random() - 0.5) * 320,
            vx: 0,
            vy: 0,
          });
        }
        const edgeKey = `${sourceId}->${tagId}`;
        if (!edgeMap.has(edgeKey)) {
          edgeMap.set(edgeKey, {
            id: edgeKey,
            source: sourceId,
            target: tagId,
            kind: 'tag',
          });
        }
      }
    }
  }

  const edges = Array.from(edgeMap.values());
  for (const edge of edges) {
    const s = nodeMap.get(edge.source);
    const t = nodeMap.get(edge.target);
    if (s) s.degree += 1;
    if (t) t.degree += 1;
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges,
  };
}

export function extractScenes(notes: NoteFile[]): SceneItem[] {
  return notes
    .filter((n) => n.frontmatter.kind === 'scene')
    .map((n, index) => ({
      path: n.path,
      title: String(n.frontmatter.title || n.name),
      order: typeof n.frontmatter.sceneOrder === 'number' ? n.frontmatter.sceneOrder : index + 1,
      act: String(n.frontmatter.act || 'Acto I'),
      status: (n.frontmatter.status === 'final' || n.frontmatter.status === 'revision'
        ? n.frontmatter.status
        : 'draft') as SceneStatus,
      storylines: Array.isArray(n.frontmatter.storylines)
        ? n.frontmatter.storylines.map(String)
        : [],
      pov: String(n.frontmatter.pov || 'Sin asignar'),
      location: String(n.frontmatter.location || 'Sin ubicación'),
      summary: String(n.frontmatter.summary || ''),
      wordCount: n.wordCount,
      linkedEntities: n.links.map((l) => l.target),
    }))
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

export function extractStoryBible(notes: NoteFile[], scenes: SceneItem[]): StoryBibleEntry[] {
  const bibleKinds = new Set(['character', 'location', 'rule', 'artifact']);
  // Index linked entities once instead of scanning every linked entity of
  // every scene for each bible note.
  const scenesByEntity = new Map<string, SceneItem[]>();
  for (const scene of scenes) {
    for (const target of scene.linkedEntities) {
      const key = target.trim().toLowerCase();
      if (!key) continue;
      const list = scenesByEntity.get(key);
      if (list) list.push(scene);
      else scenesByEntity.set(key, [scene]);
    }
  }

  return notes
    .filter((n) => bibleKinds.has(String(n.frontmatter.kind)))
    .map((n) => {
      const category = n.frontmatter.kind as StoryBibleEntry['category'];
      const title = String(n.frontmatter.title || n.name);
      const keys = new Set([n.name.toLowerCase(), title.toLowerCase()]);
      const matched = new Set<SceneItem>();
      for (const key of keys) {
        for (const scene of scenesByEntity.get(key) ?? []) matched.add(scene);
      }
      const nameLower = n.name.toLowerCase();
      for (const scene of scenes) {
        if (matched.has(scene)) continue;
        if (
          scene.pov.toLowerCase().includes(nameLower) ||
          scene.location.toLowerCase().includes(nameLower)
        ) {
          matched.add(scene);
        }
      }

      return {
        path: n.path,
        name: title,
        category,
        roleOrType: String(n.frontmatter.role || n.frontmatter.region || category),
        summary: String(n.frontmatter.summary || ''),
        tags: n.tags,
        appearances: Array.from(matched).map((scene) => ({
          scenePath: scene.path,
          sceneTitle: scene.title,
        })),
      };
    })
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

export interface DerivedStoryData {
  scenes: SceneItem[];
  storyBible: StoryBibleEntry[];
}

const storyDataCache = new WeakMap<NoteFile[], DerivedStoryData>();

/** Lazily derived story data, cached per immutable notes array. */
export function deriveStoryData(notes: NoteFile[]): DerivedStoryData {
  const cached = storyDataCache.get(notes);
  if (cached) return cached;
  const scenes = extractScenes(notes);
  const storyBible = extractStoryBible(notes, scenes);
  const value = { scenes, storyBible };
  storyDataCache.set(notes, value);
  return value;
}

export function detectPlotGaps(
  storylines: Storyline[],
  scenes: SceneItem[],
  acts: string[]
): PlotGapWarning[] {
  const warnings: PlotGapWarning[] = [];
  for (const sl of storylines) {
    const slScenes = scenes.filter((s) => s.storylines.includes(sl.id));
    if (slScenes.length === 0) {
      warnings.push({
        storylineId: sl.id,
        storylineName: sl.name,
        actTitle: 'Toda la obra',
        reason: 'Línea argumental sin escenas vinculadas todavía.',
      });
      continue;
    }

    for (const act of acts) {
      const inAct = slScenes.filter((s) => s.act === act);
      if (inAct.length === 0) {
        warnings.push({
          storylineId: sl.id,
          storylineName: sl.name,
          actTitle: act,
          reason: `Ausencia de escenas en ${act} (posible arco estancado).`,
        });
      }
    }
  }
  return warnings;
}
