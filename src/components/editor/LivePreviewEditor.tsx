import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AlertTriangle, BookOpen, Info, Lightbulb, Link2 } from 'lucide-react';
import { getNoteResolver, type NoteResolver } from '../../core/graph/VaultIndexer';
import { parseInlineTokens, type InlineToken } from '../../core/markdown/parser';
import type { NoteFile } from '../../core/types/vault';
import { useVaultStore } from '../../state/useVaultStore';
import { VaultImage } from './VaultImage';

export interface LivePreviewHandle {
  wrapSelection: (beforeToken: string, afterToken?: string) => void;
  insertSnippet: (snippet: string) => void;
  focusLine: (
    line: number,
    column?: number,
    options?: { focus?: boolean; scroll?: boolean }
  ) => void;
}

interface LivePreviewEditorProps {
  note: NoteFile;
  body: string;
  allNotes: NoteFile[];
  onChangeBody: (nextBody: string) => void;
  onRenameNoteTitle: (newTitle: string) => void;
  onOpenWikiLink: (target: string, inSplit?: boolean) => void;
  onSelectTag?: (tag: string) => void;
  onTogglePreview?: () => void;
  /** Persist a pasted/dropped image and return the Markdown snippet to insert. */
  onImportImage?: (file: File) => Promise<string | null>;
}

function getLineVisualStyle(line: string, fontSize: number, isStoryProse: boolean) {
  const baseFont = isStoryProse ? 'font-serif-prose' : '';
  if (/^#\s/.test(line)) {
    return {
      className: `${baseFont} text-[1.65em] font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug`,
      prefixBadge: '#',
    };
  }
  if (/^##\s/.test(line)) {
    return {
      className: `${baseFont} text-[1.35em] font-bold tracking-tight text-zinc-900 dark:text-zinc-100 leading-snug`,
      prefixBadge: '##',
    };
  }
  if (/^###\s/.test(line)) {
    return {
      className: `${baseFont} text-[1.15em] font-semibold text-zinc-900 dark:text-zinc-100 leading-snug`,
      prefixBadge: '###',
    };
  }
  if (/^#{4,6}\s/.test(line)) {
    return {
      className: `${baseFont} text-[1.02em] font-semibold text-zinc-800 dark:text-zinc-200 leading-snug`,
      prefixBadge: '####',
    };
  }
  if (/^>\s?/.test(line)) {
    return {
      className: `${baseFont} italic text-zinc-600 dark:text-zinc-300 leading-relaxed`,
      prefixBadge: '>',
    };
  }
  if (/^```/.test(line.trim())) {
    return {
      className: 'font-mono-code text-[0.9em] text-zinc-500 dark:text-zinc-400',
      prefixBadge: null,
    };
  }
  return {
    className: `${baseFont} text-zinc-800 dark:text-zinc-200 leading-[1.75]`,
    prefixBadge: null,
    fontSize,
  };
}

interface LivePreviewLineProps {
  line: string;
  idx: number;
  isStoryProse: boolean;
  inCodeBlock: boolean;
  notePath: string;
  resolveNote: NoteResolver;
  onActivate: (idx: number) => void;
  onToggleTask: (idx: number) => void;
  onOpenWikiLink: (target: string, inSplit?: boolean) => void;
  onSelectTag?: (tag: string) => void;
}

const LivePreviewLine = memo(function LivePreviewLine({
  line,
  idx,
  isStoryProse,
  inCodeBlock,
  notePath,
  resolveNote,
  onActivate,
  onToggleTask,
  onOpenWikiLink,
  onSelectTag,
}: LivePreviewLineProps) {
  const renderInline = (tokens: InlineToken[], keyPrefix: string): React.ReactNode[] =>
    tokens.map((tok, i) => {
      const k = `${keyPrefix}-${i}`;
      switch (tok.type) {
        case 'text':
          return <React.Fragment key={k}>{tok.value}</React.Fragment>;
        case 'bold':
          return (
            <strong key={k} className="font-semibold text-zinc-950 dark:text-zinc-50">
              {renderInline(tok.children, k)}
            </strong>
          );
        case 'italic':
          return (
            <em key={k} className="italic">
              {renderInline(tok.children, k)}
            </em>
          );
        case 'strike':
          return (
            <del key={k} className="line-through text-zinc-400 dark:text-zinc-500">
              {renderInline(tok.children, k)}
            </del>
          );
        case 'code':
          return (
            <code
              key={k}
              className="font-mono-code rounded bg-zinc-100 px-1.5 py-0.5 text-[0.86em] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
            >
              {tok.value}
            </code>
          );
        case 'wikilink': {
          const exists = Boolean(resolveNote(tok.target));
          return (
            <button
              key={k}
              type="button"
              data-wikilink={tok.target}
              onClick={(e) => {
                e.stopPropagation();
                onOpenWikiLink(tok.target, e.altKey || e.metaKey || e.ctrlKey);
              }}
              className={`inline-flex items-center gap-1 rounded px-0.5 font-medium underline decoration-1 underline-offset-4 transition-colors ${
                exists
                  ? 'text-blue-600 decoration-blue-400/60 hover:bg-blue-500/10 dark:text-blue-400'
                  : 'text-zinc-500 decoration-dashed decoration-zinc-400 hover:bg-zinc-500/10 dark:text-zinc-400'
              }`}
            >
              <Link2 className="h-3 w-3 opacity-60 shrink-0" />
              <span>{tok.alias || tok.target}</span>
            </button>
          );
        }
        case 'tag':
          return (
            <button
              key={k}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTag?.(tok.tag);
              }}
              className="font-medium text-teal-700 hover:underline dark:text-teal-400"
            >
              #{tok.tag}
            </button>
          );
        case 'link': {
          const safeHref = /^https?:\/\//i.test(tok.href) ? tok.href : '#';
          return (
            <a
              key={k}
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-blue-600 underline underline-offset-4 dark:text-blue-400"
            >
              {tok.label}
            </a>
          );
        }
        case 'image':
          return <VaultImage key={k} src={tok.src} alt={tok.alt} notePath={notePath} />;
      }
    });

  const renderInactiveLine = (line: string, idx: number) => {
    const trimmed = line.trim();
    const proseClass = isStoryProse ? 'font-serif-prose' : 'font-writing-sans';

    if (trimmed === '') {
      return <div className="min-h-[1.5em]" />;
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      return <hr className="my-3 border-zinc-200 dark:border-zinc-800" />;
    }

    if (inCodeBlock) {
      return (
        <div className="rounded bg-zinc-900/90 px-3 py-0.5 font-mono-code text-[0.88em] text-zinc-200 dark:bg-zinc-950/90">
          {line || ' '}
        </div>
      );
    }

    // Headings
    const hMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      const lvl = hMatch[1].length;
      const cls: Record<number, string> = {
        1: 'text-[1.65em] font-bold tracking-tight text-zinc-950 dark:text-zinc-50 pt-2 pb-0.5',
        2: 'text-[1.35em] font-bold tracking-tight text-zinc-900 dark:text-zinc-100 pt-2',
        3: 'text-[1.15em] font-semibold text-zinc-900 dark:text-zinc-100 pt-1.5',
        4: 'text-[1.02em] font-semibold text-zinc-800 dark:text-zinc-200 pt-1',
        5: 'text-[0.95em] font-semibold text-zinc-700 dark:text-zinc-300',
        6: 'text-[0.9em] font-semibold text-zinc-600 dark:text-zinc-400',
      };
      return (
        <div className={`${proseClass} ${cls[lvl] ?? cls[3]}`}>
          {renderInline(parseInlineTokens(hMatch[2]), `lp-h-${idx}`)}
        </div>
      );
    }

    // Callout header > [!note] Title
    const calloutMatch = line.match(/^>\s*\[!([A-Za-z0-9_-]+)\]\s*(.*)$/);
    if (calloutMatch) {
      const kind = calloutMatch[1].toLowerCase();
      const title = calloutMatch[2].trim() || kind;
      const Icon =
        kind === 'warning' || kind === 'caution'
          ? AlertTriangle
          : kind === 'tip'
            ? Lightbulb
            : kind === 'scene' || kind === 'lore'
              ? BookOpen
              : Info;
      return (
        <div className="flex items-center gap-2 rounded-t-md border border-b-0 border-blue-300/60 bg-blue-500/8 px-3 py-1.5 text-[0.95em] font-semibold text-zinc-900 dark:border-blue-800/60 dark:text-zinc-100">
          <Icon className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>{title}</span>
        </div>
      );
    }

    // Blockquote
    const bqMatch = line.match(/^>\s?(.*)$/);
    if (bqMatch) {
      return (
        <div className="rounded border border-zinc-200/80 bg-stone-50/70 px-3.5 py-1.5 text-zinc-600 italic dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-300">
          {renderInline(parseInlineTokens(bqMatch[1]), `lp-bq-${idx}`)}
        </div>
      );
    }

    // Task item - [ ] or - [x]
    const taskMatch = line.match(/^(\s*)[-*]\s+\[([ xX])\]\s*(.*)$/);
    if (taskMatch) {
      const indent = taskMatch[1].length;
      const checked = taskMatch[2].toLowerCase() === 'x';
      return (
        <div
          className={`${proseClass} flex items-start gap-2.5 leading-[1.7]`}
          style={{ paddingLeft: `${indent * 8}px` }}
        >
          <input
            type="checkbox"
            checked={checked}
            onClick={(e) => e.stopPropagation()}
            onChange={() => onToggleTask(idx)}
            className="mt-1.5 h-4 w-4 cursor-pointer rounded border-zinc-300 accent-blue-600 dark:border-zinc-700"
          />
          <span
            className={
              checked
                ? 'line-through text-zinc-400 dark:text-zinc-500'
                : 'text-zinc-800 dark:text-zinc-200'
            }
          >
            {renderInline(parseInlineTokens(taskMatch[3]), `lp-tk-${idx}`)}
          </span>
        </div>
      );
    }

    // Unordered list
    const ulMatch = line.match(/^(\s*)[-*]\s+(.*)$/);
    if (ulMatch) {
      const indent = ulMatch[1].length;
      return (
        <div
          className={`${proseClass} flex items-start gap-2.5 leading-[1.7] text-zinc-800 dark:text-zinc-200`}
          style={{ paddingLeft: `${indent * 8 + 4}px` }}
        >
          <span className="mt-[0.65em] h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400 dark:bg-zinc-500" />
          <span>{renderInline(parseInlineTokens(ulMatch[2]), `lp-ul-${idx}`)}</span>
        </div>
      );
    }

    // Ordered list
    const olMatch = line.match(/^(\s*)(\d+)\.\s+(.*)$/);
    if (olMatch) {
      const indent = olMatch[1].length;
      return (
        <div
          className={`${proseClass} flex items-start gap-2 leading-[1.7] text-zinc-800 dark:text-zinc-200`}
          style={{ paddingLeft: `${indent * 8 + 2}px` }}
        >
          <span className="font-mono-code text-[0.88em] tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
            {olMatch[2]}.
          </span>
          <span>{renderInline(parseInlineTokens(olMatch[3]), `lp-ol-${idx}`)}</span>
        </div>
      );
    }

    // Markdown table row
    if (/^\|.*\|$/.test(trimmed)) {
      if (/^\|[\s:|-]+\|$/.test(trimmed)) {
        return <div className="my-0.5 h-px bg-zinc-200 dark:bg-zinc-800" />;
      }
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      return (
        <div
          className="grid gap-3 border-b border-zinc-200/70 py-1.5 text-[0.92em] text-zinc-800 dark:border-zinc-800/70 dark:text-zinc-200"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, cells.length)}, minmax(0, 1fr))` }}
        >
          {cells.map((cell, cIdx) => (
            <div key={cIdx} className="truncate">
              {renderInline(parseInlineTokens(cell), `lp-tbl-${idx}-${cIdx}`)}
            </div>
          ))}
        </div>
      );
    }

    // Standard paragraph
    return (
      <div className={`${proseClass} leading-[1.75] text-zinc-800 dark:text-zinc-200`}>
        {renderInline(parseInlineTokens(line), `lp-p-${idx}`)}
      </div>
    );
  };

  return (
    <div
      data-line={idx + 1}
      onClick={() => onActivate(idx)}
      className="pencil-live-line cursor-text rounded px-1 -mx-1 transition-colors hover:bg-zinc-500/4"
    >
      {renderInactiveLine(line, idx)}
    </div>
  );
});

export const LivePreviewEditor = forwardRef<LivePreviewHandle, LivePreviewEditorProps>(
  function LivePreviewEditor(
    {
      note,
      body,
      allNotes,
      onChangeBody,
      onRenameNoteTitle,
      onOpenWikiLink,
      onSelectTag,
      onTogglePreview,
      onImportImage,
    },
    ref
  ) {
    const { settings } = useVaultStore();
    const [titleDraft, setTitleDraft] = useState(note.name);
    const [activeLine, setActiveLine] = useState<number | null>(null);
    const [pendingCursor, setPendingCursor] = useState<{
      line: number;
      pos: number;
      focus?: boolean;
      scroll?: boolean;
    } | null>(null);

    const [wikiQuery, setWikiQuery] = useState<string | null>(null);
    const [wikiTriggerCol, setWikiTriggerCol] = useState<number>(-1);
    const [selectedSuggestion, setSelectedSuggestion] = useState(0);

    const activeTextareaRef = useRef<HTMLTextAreaElement | null>(null);

    useEffect(() => {
      setTitleDraft(note.name);
      setActiveLine(null);
      setWikiQuery(null);
    }, [note.path, note.name]);

  const lines = useMemo(() => {
    const split = body.split(/\r?\n/);
    return split.length === 0 ? [''] : split;
  }, [body]);
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const commitLinesRef = useRef<(next: string[]) => void>(() => {});
  const resolveNote = useMemo(() => getNoteResolver(allNotes), [allNotes]);

  // Compute code fence line ranges so inactive code blocks render nicely
  const codeFenceMap = useMemo(() => {
    const inside = new Set<number>();
    let inFence = false;
    lines.forEach((l, idx) => {
      if (/^```/.test(l.trim())) {
        inside.add(idx);
        inFence = !inFence;
      } else if (inFence) {
        inside.add(idx);
      }
    });
    return inside;
  }, [lines]);

  useLayoutEffect(() => {
    const el = activeTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;

    if (pendingCursor && pendingCursor.line === activeLine) {
      if (pendingCursor.focus !== false) el.focus();
      el.setSelectionRange(pendingCursor.pos, pendingCursor.pos);
      if (pendingCursor.scroll) el.scrollIntoView({ block: 'center' });
      setPendingCursor(null);
    }
  }, [activeLine, lines, pendingCursor]);

  const wikiSuggestions = useMemo(() => {
    if (wikiQuery === null || !settings.autocompleteWikiLinks) return [];
    const q = wikiQuery.toLowerCase();
    return allNotes
      .filter((n) => n.path !== note.path && n.name.toLowerCase().includes(q))
      .slice(0, 7);
  }, [wikiQuery, settings.autocompleteWikiLinks, allNotes, note.path]);

  const commitLines = (nextLines: string[]) => {
    onChangeBody(nextLines.join('\n'));
  };
  commitLinesRef.current = commitLines;

    const focusLineRef = useRef<(
      line: number,
      cursorPos?: number,
      options?: { focus?: boolean; scroll?: boolean }
    ) => void>(() => {});
    const toggleTaskRef = useRef<(idx: number) => void>(() => {});
    const onOpenWikiLinkRef = useRef(onOpenWikiLink);
    onOpenWikiLinkRef.current = onOpenWikiLink;
    const onSelectTagRef = useRef(onSelectTag);
    onSelectTagRef.current = onSelectTag;

    const focusLine = (
      lineIdx: number,
      cursorPos?: number,
      options?: { focus?: boolean; scroll?: boolean }
    ) => {
      const clamped = Math.max(0, Math.min(lines.length - 1, lineIdx));
      const targetLen = lines[clamped]?.length ?? 0;
      setActiveLine(clamped);
      setPendingCursor({
        line: clamped,
        pos: cursorPos !== undefined ? Math.min(cursorPos, targetLen) : targetLen,
        focus: options?.focus !== false,
        scroll: options?.scroll === true,
      });
      setWikiQuery(null);
    };

    focusLineRef.current = focusLine;
    toggleTaskRef.current = (idx: number) => {
      const current = linesRef.current;
      const next = [...current];
      next[idx] = (next[idx] ?? '').replace(
        /^(\s*[-*]\s+\[)([ xX])(\])/,
        (_, pre, state, post) => `${pre}${state === ' ' ? 'x' : ' '}${post}`
      );
      commitLinesRef.current(next);
    };

    useImperativeHandle(ref, () => ({
      focusLine: (line: number, column?: number, options?: { focus?: boolean; scroll?: boolean }) =>
        focusLine(line, column, options),
      wrapSelection: (beforeToken: string, afterToken = '') => {
        const idx = activeLine ?? Math.max(0, lines.length - 1);
        const lineText = lines[idx] ?? '';
        const el = activeLine === idx ? activeTextareaRef.current : null;
        const start = el ? el.selectionStart : lineText.length;
        const end = el ? el.selectionEnd : lineText.length;
        const sel = lineText.slice(start, end) || 'texto';
        const nextLine = `${lineText.slice(0, start)}${beforeToken}${sel}${afterToken}${lineText.slice(end)}`;
        const nextLines = [...lines];
        nextLines[idx] = nextLine;
        commitLines(nextLines);
        setActiveLine(idx);
        setPendingCursor({
          line: idx,
          pos: start + beforeToken.length + sel.length,
        });
      },
      insertSnippet: (snippet: string) => {
        const cleanLines = snippet.replace(/^\n+/, '').replace(/\n+$/, '').split(/\r?\n/);
        const targetIdx = activeLine ?? Math.max(0, lines.length - 1);
        const currentLine = lines[targetIdx] ?? '';
        const nextLines = [...lines];

        if (cleanLines.length === 1 && currentLine.trim() === '') {
          nextLines[targetIdx] = cleanLines[0];
          commitLines(nextLines);
          setActiveLine(targetIdx);
          setPendingCursor({ line: targetIdx, pos: cleanLines[0].length });
        } else if (cleanLines.length === 1 && activeLine !== null && activeTextareaRef.current) {
          const pos = activeTextareaRef.current.selectionStart;
          const updated = `${currentLine.slice(0, pos)}${cleanLines[0]}${currentLine.slice(pos)}`;
          nextLines[targetIdx] = updated;
          commitLines(nextLines);
          setPendingCursor({ line: targetIdx, pos: pos + cleanLines[0].length });
        } else {
          const insertAt = currentLine.trim() === '' ? targetIdx : targetIdx + 1;
          const deleteCount = currentLine.trim() === '' ? 1 : 0;
          nextLines.splice(insertAt, deleteCount, ...cleanLines);
          commitLines(nextLines);
          setActiveLine(insertAt);
          setPendingCursor({ line: insertAt, pos: cleanLines[0].length });
        }
      },
    }));

  const insertWikiSuggestion = (targetName: string) => {
    if (activeLine === null || wikiTriggerCol < 0) return;
    const el = activeTextareaRef.current;
    const lineText = lines[activeLine] ?? '';
    const cursor = el ? el.selectionStart : lineText.length;

    const before = lineText.slice(0, wikiTriggerCol);
    const after = lineText.slice(cursor);
    const inserted = `[[${targetName}]]`;
    const nextLine = `${before}${inserted}${after}`;

    const nextLines = [...lines];
    nextLines[activeLine] = nextLine;
    commitLines(nextLines);
    setWikiQuery(null);
    setWikiTriggerCol(-1);
    setPendingCursor({ line: activeLine, pos: before.length + inserted.length });
  };

  const handleLineChange = (idx: number, e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursor = e.target.selectionStart;

    const nextLines = [...lines];
    nextLines[idx] = value;
    commitLines(nextLines);

    // Auto-resize height immediately while typing
    e.target.style.height = 'auto';
    e.target.style.height = `${e.target.scrollHeight}px`;

    if (settings.autocompleteWikiLinks) {
      const beforeCursor = value.slice(0, cursor);
      const lastOpen = beforeCursor.lastIndexOf('[[');
      const lastClose = beforeCursor.lastIndexOf(']]');
      if (lastOpen !== -1 && lastOpen > lastClose) {
        const partial = beforeCursor.slice(lastOpen + 2);
        if (!partial.includes('\n') && partial.length <= 48) {
          setWikiTriggerCol(lastOpen);
          setWikiQuery(partial);
          setSelectedSuggestion(0);
          return;
        }
      }
    }
    setWikiQuery(null);
  };

  const handleLineKeyDown = (idx: number, e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const lineText = lines[idx] ?? '';
    const start = el.selectionStart;
    const end = el.selectionEnd;

    // WikiLink autocomplete navigation
    if (wikiQuery !== null && wikiSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestion((i) => (i + 1) % wikiSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestion((i) => (i - 1 + wikiSuggestions.length) % wikiSuggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertWikiSuggestion(wikiSuggestions[selectedSuggestion].name);
        return;
      }
      if (e.key === 'Escape') {
        setWikiQuery(null);
        return;
      }
    }

    // Bold / Italic shortcuts
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      const sel = lineText.slice(start, end) || 'texto';
      const nextLine = `${lineText.slice(0, start)}**${sel}**${lineText.slice(end)}`;
      const nextLines = [...lines];
      nextLines[idx] = nextLine;
      commitLines(nextLines);
      setPendingCursor({ line: idx, pos: start + 2 + sel.length });
      return;
    }
    if (mod && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      const sel = lineText.slice(start, end) || 'texto';
      const nextLine = `${lineText.slice(0, start)}*${sel}*${lineText.slice(end)}`;
      const nextLines = [...lines];
      nextLines[idx] = nextLine;
      commitLines(nextLines);
      setPendingCursor({ line: idx, pos: start + 1 + sel.length });
      return;
    }
    if (mod && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      onTogglePreview?.();
      return;
    }

    // Auto-pair brackets/quotes when enabled
    if (settings.autoPairBrackets && !mod && !e.altKey) {
      const pairs: Record<string, string> = { '[': ']', '(': ')', '"': '"' };
      if (pairs[e.key] && start === end) {
        // Let '[' pair into '[]' cleanly; if typing second '[' inside '[]', becomes '[[]]'
        e.preventDefault();
        const close = pairs[e.key];
        const nextLine = `${lineText.slice(0, start)}${e.key}${close}${lineText.slice(end)}`;
        const nextLines = [...lines];
        nextLines[idx] = nextLine;
        commitLines(nextLines);
        const nextPos = start + 1;
        setPendingCursor({ line: idx, pos: nextPos });

        // Trigger [[WikiLink]] immediately if user just typed second '['
        if (e.key === '[' && lineText[start - 1] === '[' && settings.autocompleteWikiLinks) {
          setWikiTriggerCol(start - 1);
          setWikiQuery('');
          setSelectedSuggestion(0);
        }
        return;
      }
    }

    // Smart Enter: split line & auto-continue lists/tasks/quotes
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const before = lineText.slice(0, start);
      const after = lineText.slice(end);

      // Check empty list item exit
      if (/^\s*([-*]\s+\[[ xX]\]|[-*]|\d+\.|>)\s*$/.test(lineText) && after === '') {
        const nextLines = [...lines];
        nextLines[idx] = '';
        commitLines(nextLines);
        setPendingCursor({ line: idx, pos: 0 });
        return;
      }

      let continuation = '';
      const taskMatch = before.match(/^(\s*[-*]\s+)\[[ xX]\]\s+/);
      const ulMatch = before.match(/^(\s*[-*]\s+)/);
      const olMatch = before.match(/^(\s*)(\d+)\.\s+/);
      const quoteMatch = before.match(/^(\s*>\s+)/);

      if (taskMatch) continuation = `${taskMatch[1]}[ ] `;
      else if (ulMatch) continuation = ulMatch[1];
      else if (olMatch) continuation = `${olMatch[1]}${Number(olMatch[2]) + 1}. `;
      else if (quoteMatch) continuation = quoteMatch[1];

      const nextLines = [...lines];
      nextLines.splice(idx, 1, before, `${continuation}${after}`);
      commitLines(nextLines);
      setActiveLine(idx + 1);
      setPendingCursor({ line: idx + 1, pos: continuation.length });
      return;
    }

    // Backspace at start of line merges with previous line
    if (e.key === 'Backspace' && start === 0 && end === 0 && idx > 0) {
      e.preventDefault();
      const prevLen = lines[idx - 1].length;
      const nextLines = [...lines];
      nextLines.splice(idx - 1, 2, `${lines[idx - 1]}${lineText}`);
      commitLines(nextLines);
      setActiveLine(idx - 1);
      setPendingCursor({ line: idx - 1, pos: prevLen });
      return;
    }

    // ArrowUp / ArrowDown across lines
    if (e.key === 'ArrowUp' && idx > 0) {
      const textBefore = lineText.slice(0, start);
      if (!textBefore.includes('\n')) {
        e.preventDefault();
        focusLine(idx - 1, start);
      }
      return;
    }
    if (e.key === 'ArrowDown' && idx < lines.length - 1) {
      const textAfter = lineText.slice(end);
      if (!textAfter.includes('\n')) {
        e.preventDefault();
        focusLine(idx + 1, start);
      }
      return;
    }

    // Tab indentation for lists
    if (e.key === 'Tab') {
      e.preventDefault();
      const spaces = ' '.repeat(settings.tabSize);
      const nextLines = [...lines];
      if (e.shiftKey) {
        if (lineText.startsWith(spaces)) {
          nextLines[idx] = lineText.slice(spaces.length);
          commitLines(nextLines);
          setPendingCursor({ line: idx, pos: Math.max(0, start - spaces.length) });
        }
      } else {
        nextLines[idx] = `${spaces}${lineText}`;
        commitLines(nextLines);
        setPendingCursor({ line: idx, pos: start + spaces.length });
      }
    }
  };

  const handlePaste = (idx: number, e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imageFile = Array.from(e.clipboardData.files ?? []).find((file) =>
      file.type.startsWith('image/')
    );
    if (imageFile && onImportImage) {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const importImage = onImportImage;
      void importImage(imageFile).then((snippet) => {
        if (!snippet) return;
        const currentLines = linesRef.current;
        const currentLine = currentLines[idx] ?? '';
        const next = [...currentLines];
        next[idx] = `${currentLine.slice(0, start)}${snippet}${currentLine.slice(end)}`;
        commitLinesRef.current(next);
        setActiveLine(idx);
        setPendingCursor({ line: idx, pos: start + snippet.length });
      });
      return;
    }
    const pasted = e.clipboardData.getData('text/plain');
    if (!pasted.includes('\n')) return;

    e.preventDefault();
    const el = e.currentTarget;
    const lineText = lines[idx] ?? '';
    const before = lineText.slice(0, el.selectionStart);
    const after = lineText.slice(el.selectionEnd);
    const pastedLines = pasted.split(/\r?\n/);

    pastedLines[0] = `${before}${pastedLines[0]}`;
    const lastIdx = pastedLines.length - 1;
    const lastCursorPos = pastedLines[lastIdx].length;
    pastedLines[lastIdx] = `${pastedLines[lastIdx]}${after}`;

    const nextLines = [...lines];
    nextLines.splice(idx, 1, ...pastedLines);
    commitLines(nextLines);
    const targetLine = idx + lastIdx;
    setActiveLine(targetLine);
    setPendingCursor({ line: targetLine, pos: lastCursorPos });
  };

  const insertImageSnippet = (snippet: string) => {
    const idx = activeLine ?? Math.max(0, lines.length - 1);
    const currentLines = linesRef.current;
    const currentLine = currentLines[idx] ?? '';
    const el = activeLine === idx ? activeTextareaRef.current : null;
    const start = el ? el.selectionStart : currentLine.length;
    const end = el ? el.selectionEnd : currentLine.length;
    const next = [...currentLines];
    next[idx] = `${currentLine.slice(0, start)}${snippet}${currentLine.slice(end)}`;
    commitLinesRef.current(next);
    setActiveLine(idx);
    setPendingCursor({ line: idx, pos: start + snippet.length });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer.files ?? []);
    if (!files.length) return;
    const imageFile = files.find((file) => file.type.startsWith('image/'));
    if (!imageFile || !onImportImage) return;
    e.preventDefault();
    const importImage = onImportImage;
    void importImage(imageFile).then((snippet) => {
      if (snippet) insertImageSnippet(snippet);
    });
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (Array.from(e.dataTransfer.types ?? []).includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const isStoryProse =
    (note.frontmatter.kind === 'scene' && settings.pagePreviewUseLiterarySerifForScenes) ||
    settings.proseFontFamily === 'serif';

  const activateLine = useCallback((idx: number) => {
    focusLineRef.current(idx);
  }, []);
  const handleToggleTaskLine = useCallback((idx: number) => {
    toggleTaskRef.current(idx);
  }, []);
  const handleOpenWikiLink = useCallback((target: string, inSplit?: boolean) => {
    onOpenWikiLinkRef.current(target, inSplit);
  }, []);
  const handleSelectTag = useCallback((tag: string) => {
    onSelectTagRef.current?.(tag);
  }, []);

  return (
    <div
      className="flex-1 overflow-y-auto px-6 py-8 md:px-14"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          focusLine(lines.length - 1);
        }
      }}
    >
      <div
        className={`mx-auto ${settings.readableLineWidth ? 'max-w-[72ch]' : 'max-w-none'}`}
        style={{ fontSize: `${settings.editorFontSize}px` }}
      >
        {/* Inline Editable Title (like Obsidian) */}
        {settings.showInlineTitle && (
          <input
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => {
              const trimmed = titleDraft.trim();
              if (trimmed && trimmed !== note.name) {
                onRenameNoteTitle(trimmed);
              } else {
                setTitleDraft(note.name);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const trimmed = titleDraft.trim();
                if (trimmed && trimmed !== note.name) {
                  onRenameNoteTitle(trimmed);
                }
                focusLine(0, 0);
              }
            }}
            aria-label="Título de la nota"
            className="font-writing-sans mb-4 w-full bg-transparent text-[2em] font-bold tracking-tight text-zinc-950 outline-none placeholder:text-zinc-400 dark:text-zinc-50"
          />
        )}

        {/* Live Preview Lines */}
        <div className="space-y-1">
          {lines.map((line, idx) => {
            const isActive = activeLine === idx;
            if (!isActive) {
              return (
                <LivePreviewLine
                  key={idx}
                  line={line}
                  idx={idx}
                  isStoryProse={isStoryProse}
                  inCodeBlock={codeFenceMap.has(idx)}
                  notePath={note.path}
                  resolveNote={resolveNote}
                  onActivate={activateLine}
                  onToggleTask={handleToggleTaskLine}
                  onOpenWikiLink={handleOpenWikiLink}
                  onSelectTag={handleSelectTag}
                />
              );
            }

            const visual = getLineVisualStyle(line, settings.editorFontSize, isStoryProse);
            return (
              <div key={idx} data-line={idx + 1} className="relative rounded bg-zinc-500/5 px-1 -mx-1">
                <textarea
                  ref={activeTextareaRef}
                  rows={1}
                  value={line}
                  spellCheck={settings.spellcheck}
                  onChange={(e) => handleLineChange(idx, e)}
                  onKeyDown={(e) => handleLineKeyDown(idx, e)}
                  onPaste={(e) => handlePaste(idx, e)}
                  placeholder={idx === 0 ? 'Escribe # para título, ## subtítulo, - lista o [[ para enlazar...' : ''}
                  className={`w-full resize-none overflow-hidden bg-transparent outline-none ${visual.className}`}
                />

                {/* Inline [[WikiLink]] Autocomplete right below active line */}
                {wikiQuery !== null && (
                  <div className="absolute left-0 top-full z-30 mt-1 w-80 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
                    <div className="border-b border-zinc-200 px-3 py-1.5 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      Enlazar nota [[{wikiQuery}]]
                    </div>
                    {wikiSuggestions.length === 0 ? (
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          insertWikiSuggestion(wikiQuery.trim() || 'Nueva Nota');
                        }}
                        className="w-full px-3 py-2 text-left text-xs text-blue-600 hover:bg-zinc-100 dark:text-blue-400 dark:hover:bg-zinc-800"
                      >
                        Crear enlace a nueva nota: [[{wikiQuery.trim() || 'Nueva Nota'}]]
                      </button>
                    ) : (
                      <ul className="max-h-52 overflow-y-auto py-1">
                        {wikiSuggestions.map((item, sIdx) => (
                          <li key={item.path}>
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                insertWikiSuggestion(item.name);
                              }}
                              className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition-colors ${
                                sIdx === selectedSuggestion
                                  ? 'bg-blue-600 text-white'
                                  : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <span className="truncate font-medium">{item.name}</span>
                              <span
                                className={`ml-2 truncate text-[11px] ${
                                  sIdx === selectedSuggestion
                                    ? 'text-blue-100'
                                    : 'text-zinc-400 dark:text-zinc-500'
                                }`}
                              >
                                {item.folder || 'Raíz'}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Clickable bottom padding so user can always click below text to continue writing */}
        <div
          className="h-44 cursor-text"
          onClick={() => focusLine(lines.length - 1)}
        />
      </div>
    </div>
    );
  }
);
