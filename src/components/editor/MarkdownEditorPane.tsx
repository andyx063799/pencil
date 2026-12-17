import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bold,
  CheckSquare,
  Code,
  Columns2,
  Download,
  Eye,
  Heading2,
  Italic,
  Link2,
  MessageSquareQuote,
  PenLine,
  Printer,
  Search,
  SlidersHorizontal,
  Table,
} from 'lucide-react';
import { relativeAttachmentPath } from '../../core/attachments/vaultImages';
import { serializeMarkdownWithFrontmatter } from '../../core/markdown/frontmatter';
import { PERF_MARKS, perfMark, perfMeasure } from '../../core/perf/marks';
import { saveTextFileAs } from '../../core/storage/native';
import type { EditorViewMode, NoteFile, NoteFrontmatter } from '../../core/types/vault';
import { useVaultStore, type EditorFocusRequest } from '../../state/useVaultStore';
import { LivePreviewEditor, type LivePreviewHandle } from './LivePreviewEditor';
import { MarkdownRenderer } from './MarkdownRenderer';
import { PropertiesPanel } from './PropertiesPanel';
import { FindReplaceBar } from './FindReplaceBar';

interface MarkdownEditorPaneProps {
  note: NoteFile;
  allNotes: NoteFile[];
  viewMode: EditorViewMode;
  onChangeViewMode: (mode: EditorViewMode) => void;
  onUpdateFrontmatter: (path: string, patch: Partial<NoteFrontmatter>) => Promise<void>;
  onOpenWikiLink: (target: string, inSplit?: boolean) => void;
  onSelectTag?: (tag: string) => void;
  focusRequest?: EditorFocusRequest | null;
}

// Split view mounts two panes and both listen for Ctrl/Cmd+F. This module
// level marker remembers which pane the user touched last so the finder opens
// in that one, even when the click landed on a non-focusable preview area.
let lastInteractedPane: symbol | null = null;

export const MarkdownEditorPane: React.FC<MarkdownEditorPaneProps> = ({
  note,
  allNotes,
  viewMode,
  onChangeViewMode,
  onUpdateFrontmatter,
  onOpenWikiLink,
  onSelectTag,
  focusRequest,
}) => {
  const {
    settings,
    renameNote,
    stageDraft,
    flushDraft,
    saveImageAttachment,
    showNotice,
  } = useVaultStore();
  const [draftBody, setDraftBody] = useState(note.body);
  const [showProperties, setShowProperties] = useState(note.frontmatter.kind === 'scene');
  const [wikiQuery, setWikiQuery] = useState<string | null>(null);
  const [wikiTriggerIndex, setWikiTriggerIndex] = useState<number>(-1);
  const [selectedSuggestion, setSelectedSuggestion] = useState(0);
  const [findOpen, setFindOpen] = useState(false);
  const [findWithReplace, setFindWithReplace] = useState(false);
  const [printing, setPrinting] = useState(false);
  const deferredDraftBody = useDeferredValue(draftBody);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const paneIdRef = useRef<symbol>(Symbol('editor-pane'));

  useEffect(() => {
    perfMark(PERF_MARKS.editorMounted);
    perfMeasure('pencil:editor-mount', PERF_MARKS.vaultReady, PERF_MARKS.editorMounted);
    if (lastInteractedPane === null) lastInteractedPane = paneIdRef.current;
    return () => {
      if (lastInteractedPane === paneIdRef.current) lastInteractedPane = null;
    };
  }, []);

  const markInteracted = () => {
    lastInteractedPane = paneIdRef.current;
  };

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const liveEditorRef = useRef<LivePreviewHandle | null>(null);
  const draftBodyRef = useRef(draftBody);
  draftBodyRef.current = draftBody;
  const handledFocusNonceRef = useRef<number | null>(null);
  const draftPathRef = useRef(note.path);
  const lastSeenStoreBodyRef = useRef(note.body);
  const currentDraftPathRef = useRef<string | null>(note.path);

  // Sync local draft with the store without reverting newer keystrokes while
  // an autosave is still in flight. Switching notes flushes the old draft first.
  useEffect(() => {
    const previousPath = draftPathRef.current;
    if (previousPath !== note.path) {
      if (previousPath) void flushDraft(previousPath);
      draftPathRef.current = note.path;
      lastSeenStoreBodyRef.current = note.body;
      draftBodyRef.current = note.body;
      setDraftBody(note.body);
      setWikiQuery(null);
      return;
    }

    if (note.body === lastSeenStoreBodyRef.current) return;
    const previousStore = lastSeenStoreBodyRef.current;
    lastSeenStoreBodyRef.current = note.body;

    if (note.body === draftBodyRef.current) {
      // Confirmation of the latest local draft.
      return;
    }
    if (draftBodyRef.current === previousStore) {
      // External change (watcher, history restore) and no local edits pending.
      draftBodyRef.current = note.body;
      setDraftBody(note.body);
    }
  }, [note.path, note.body, flushDraft]);

  useEffect(() => {
    currentDraftPathRef.current = note.path;
  }, [note.path]);

  useEffect(() => {
    return () => {
      const path = currentDraftPathRef.current;
      if (path) void flushDraft(path);
    };
  }, [flushDraft]);

  // Switching notes closes the finder so a stale query never jumps around.
  useEffect(() => {
    setFindOpen(false);
  }, [note.path]);

  // The "Esquema" panel in the inspector asks the editor to jump to a heading.
  useEffect(() => {
    if (!focusRequest || focusRequest.path !== note.path) return;
    if (handledFocusNonceRef.current === focusRequest.nonce) return;
    handledFocusNonceRef.current = focusRequest.nonce;

    if (viewMode === 'live') {
      liveEditorRef.current?.focusLine(focusRequest.line - 1);
      return;
    }

    if (viewMode === 'preview') return;

    const el = textareaRef.current;
    if (!el) return;
    const lines = draftBodyRef.current.split('\n');
    const index = Math.max(0, Math.min(lines.length - 1, focusRequest.line - 1));
    let offset = 0;
    for (let i = 0; i < index; i += 1) offset += lines[i].length + 1;
    el.focus();
    el.setSelectionRange(offset, offset + (lines[index]?.length ?? 0));
  }, [focusRequest, note.path, viewMode]);

  // Ctrl/Cmd+F opens the in-note finder; Ctrl/Cmd+H opens it with replace.
  // Only the pane that currently owns the focus reacts, so split view works.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod || event.altKey) return;
      const root = rootRef.current;
      const target = event.target as Node | null;
      if (!root) return;
      const insidePane = Boolean(target && root.contains(target));
      const activeEl = document.activeElement;
      const idleFocus = !activeEl || activeEl === document.body;
      // Preview text is not focusable, so after clicking it the target is the
      // body. Fall back to the last pane the user touched.
      if (!insidePane && (!idleFocus || lastInteractedPane !== paneIdRef.current)) return;

      const key = event.key.toLowerCase();
      if (key === 'f') {
        event.preventDefault();
        event.stopPropagation();
        setFindWithReplace(false);
        setFindOpen(true);
      } else if (key === 'h') {
        event.preventDefault();
        event.stopPropagation();
        setFindWithReplace(true);
        setFindOpen(true);
      } else if (event.key === 'Escape' && findOpen) {
        setFindOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [findOpen]);

  const scheduleSave = (nextBody: string) => {
    draftBodyRef.current = nextBody;
    setDraftBody(nextBody);
    stageDraft(note.path, nextBody);
  };

  const jumpToMatch = useCallback(
    (line: number, column: number, length: number) => {
      if (viewMode === 'live') {
        liveEditorRef.current?.focusLine(line - 1, Math.max(0, column - 1), {
          focus: false,
          scroll: true,
        });
        return;
      }

      if (viewMode === 'preview') {
        const container = previewScrollRef.current;
        const target = container?.querySelector<HTMLElement>(`[data-line="${line}"]`);
        if (!target) return;
        target.scrollIntoView({ block: 'center' });
        target.classList.add('rounded', 'ring-2', 'ring-amber-400/70');
        window.setTimeout(() => {
          target.classList.remove('rounded', 'ring-2', 'ring-amber-400/70');
        }, 900);
        return;
      }

      const el = textareaRef.current;
      if (!el) return;
      const lines = draftBodyRef.current.split('\n');
      let offset = 0;
      for (let i = 0; i < Math.min(line - 1, lines.length); i += 1) {
        offset += lines[i].length + 1;
      }
      const start = Math.min(offset + Math.max(0, column - 1), draftBodyRef.current.length);
      const end = Math.min(start + Math.max(1, length), draftBodyRef.current.length);
      // Do not steal focus from the finder input; just reveal the match.
      el.setSelectionRange(start, end);
      const lineHeight = Number.parseFloat(window.getComputedStyle(el).lineHeight) || 22;
      el.scrollTop = Math.max(0, (line - 1) * lineHeight - el.clientHeight / 2);

      // In split view the reading pane is visible too, so mirror the jump.
      if (viewMode === 'split') {
        const previewTarget = previewScrollRef.current?.querySelector<HTMLElement>(
          `[data-line="${line}"]`
        );
        previewTarget?.scrollIntoView({ block: 'center' });
      }
    },
    [viewMode]
  );

  const wikiSuggestions = useMemo(() => {
    if (wikiQuery === null) return [];
    const q = wikiQuery.toLowerCase();
    return allNotes
      .filter((n) => n.path !== note.path && n.name.toLowerCase().includes(q))
      .slice(0, 7);
  }, [wikiQuery, allNotes, note.path]);

  const insertWikiSuggestion = (targetName: string) => {
    const el = textareaRef.current;
    if (!el || wikiTriggerIndex < 0) return;

    const cursor = el.selectionStart;
    const before = draftBody.slice(0, wikiTriggerIndex);
    const after = draftBody.slice(cursor);
    const inserted = `[[${targetName}]]`;
    const nextBody = `${before}${inserted}${after}`;

    scheduleSave(nextBody);
    setWikiQuery(null);
    setWikiTriggerIndex(-1);

    requestAnimationFrame(() => {
      el.focus();
      const nextPos = before.length + inserted.length;
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const wrapSelection = (beforeToken: string, afterToken = '') => {
    if (viewMode === 'live') {
      liveEditorRef.current?.wrapSelection(beforeToken, afterToken);
      return;
    }
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = draftBody.slice(start, end) || 'texto';
    const nextBody =
      draftBody.slice(0, start) + beforeToken + selected + afterToken + draftBody.slice(end);
    scheduleSave(nextBody);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + beforeToken.length, start + beforeToken.length + selected.length);
    });
  };

  const insertAtCursor = (snippet: string) => {
    if (viewMode === 'live') {
      liveEditorRef.current?.insertSnippet(snippet);
      return;
    }
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const body = draftBodyRef.current;
    const nextBody = body.slice(0, start) + snippet + body.slice(el.selectionEnd);
    scheduleSave(nextBody);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursor = e.target.selectionStart;
    scheduleSave(value);

    // Detect active [[WikiLink autocomplete trigger
    if (settings.autocompleteWikiLinks) {
      const textBeforeCursor = value.slice(0, cursor);
      const lastOpen = textBeforeCursor.lastIndexOf('[[');
      const lastClose = textBeforeCursor.lastIndexOf(']]');

      if (lastOpen !== -1 && lastOpen > lastClose) {
        const partial = textBeforeCursor.slice(lastOpen + 2);
        if (!partial.includes('\n') && partial.length <= 48) {
          setWikiTriggerIndex(lastOpen);
          setWikiQuery(partial);
          setSelectedSuggestion(0);
          return;
        }
      }
    }
    setWikiQuery(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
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

    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      wrapSelection('**', '**');
    } else if (mod && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      wrapSelection('*', '*');
    } else if (mod && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      onChangeViewMode(viewMode === 'preview' ? 'live' : 'preview');
    }
  };

  const handleImportImage = useCallback(
    async (file: File): Promise<string | null> => {
      const vaultPath = await saveImageAttachment(file);
      if (!vaultPath) return null;
      const relative = relativeAttachmentPath(note.path, vaultPath);
      const alt =
        file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[\[\]]/g, '')
          .trim() || 'imagen';
      showNotice(`Imagen guardada en "${vaultPath}".`);
      return `![${alt}](${relative})`;
    },
    [saveImageAttachment, note.path, showNotice]
  );

  const handleSourcePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imageFile = Array.from(e.clipboardData.files ?? []).find((file) =>
      file.type.startsWith('image/')
    );
    if (!imageFile) return;
    e.preventDefault();
    void handleImportImage(imageFile).then((snippet) => {
      if (snippet) insertAtCursor(snippet);
    });
  };

  const handleSourceDrop = (e: React.DragEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.dataTransfer.files ?? []);
    const imageFile = files.find((file) => file.type.startsWith('image/'));
    if (!imageFile) return;
    e.preventDefault();
    void handleImportImage(imageFile).then((snippet) => {
      if (snippet) insertAtCursor(snippet);
    });
  };

  const handleSourceDragOver = (e: React.DragEvent<HTMLTextAreaElement>) => {
    if (Array.from(e.dataTransfer.types ?? []).includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const exportMarkdown = async () => {
    const raw = serializeMarkdownWithFrontmatter(note.frontmatter, draftBodyRef.current);
    try {
      const saved = await saveTextFileAs(
        `${note.name}.md`,
        raw,
        'Documento Markdown',
        ['md'],
        'text/markdown;charset=utf-8'
      );
      if (saved) showNotice(`Nota exportada como "${note.name}.md".`);
    } catch (error) {
      console.error('Pencil: no se pudo exportar la nota', error);
      showNotice('No se pudo exportar la nota.');
    }
  };

  useEffect(() => {
    if (!printing) return;
    const onAfterPrint = () => setPrinting(false);
    window.addEventListener('afterprint', onAfterPrint);
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch (error) {
        console.error('Pencil: no se pudo abrir la impresión', error);
        setPrinting(false);
      }
    }, 220);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, [printing]);

  const handleToggleTaskLine = (lineNumber: number) => {
    const lines = draftBody.split(/\r?\n/);
    const idx = lineNumber - 1;
    if (idx < 0 || idx >= lines.length) return;
    lines[idx] = lines[idx].replace(
      /^(\s*[-*]\s+\[)([ xX])(\])/,
      (_, pre, state, post) => `${pre}${state === ' ' ? 'x' : ' '}${post}`
    );
    scheduleSave(lines.join('\n'));
  };

  const isStoryProse = note.frontmatter.kind === 'scene';
  const liveWordCount = useMemo(() => {
    const clean = draftBody.replace(/```[\s\S]*?```/g, ' ').trim();
    return clean ? clean.split(/\s+/).length : 0;
  }, [draftBody]);

  return (
    <div
      ref={rootRef}
      onPointerDownCapture={markInteracted}
      onFocusCapture={markInteracted}
      className="flex h-full flex-col bg-white dark:bg-[#111215]"
    >
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-2 dark:border-zinc-800/80">
        <div className="flex items-center gap-1 overflow-x-auto">
          <nav
            aria-label="Ruta de la nota"
            className="mr-2 flex items-center gap-1 overflow-hidden text-xs text-zinc-500 dark:text-zinc-400"
          >
            {(note.folder ? note.folder.split('/') : []).map((segment, i) => (
              <React.Fragment key={`${segment}-${i}`}>
                <span className="max-w-[110px] truncate">{segment}</span>
                <span className="text-zinc-400 dark:text-zinc-600">/</span>
              </React.Fragment>
            ))}
            <span className="max-w-[170px] truncate font-medium text-zinc-700 dark:text-zinc-200">
              {note.name}
            </span>
          </nav>

          {viewMode !== 'preview' && (
            <div className="flex items-center gap-0.5 border-l border-zinc-200 pl-2 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => insertAtCursor('\n## ')}
                title="Encabezado H2"
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <Heading2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('**', '**')}
                title="Negrita (Ctrl/Cmd + B)"
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('*', '*')}
                title="Cursiva (Ctrl/Cmd + I)"
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('[[', ']]')}
                title="Enlace bidireccional [[Nota]]"
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('\n- [ ] ')}
                title="Lista de tareas"
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <CheckSquare className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('\n> [!note] Título\n> Contenido del callout\n')}
                title="Insertar Callout"
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <MessageSquareQuote className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('\n| Columna A | Columna B |\n| :--- | :--- |\n| Dato 1 | Dato 2 |\n')}
                title="Insertar tabla Markdown"
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <Table className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('\n```\n', '\n```\n')}
                title="Bloque de código"
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <Code className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (findOpen) {
                setFindOpen(false);
              } else {
                setFindWithReplace(false);
                setFindOpen(true);
              }
            }}
            title="Buscar en la nota (Ctrl/Cmd + F)"
            aria-pressed={findOpen}
            className={`rounded p-1.5 transition-colors ${
              findOpen
                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void exportMarkdown()}
            title="Exportar nota como Markdown (.md)"
            aria-label="Exportar nota como Markdown"
            className="rounded p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setPrinting(true)}
            title="Imprimir o guardar como PDF"
            aria-label="Imprimir nota"
            className="rounded p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Printer className="h-3.5 w-3.5" />
          </button>

          <span className="font-mono-code text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {liveWordCount} palabras
          </span>

          <button
            type="button"
            onClick={() => setShowProperties((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              showProperties
                ? 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Propiedades</span>
          </button>

          <div className="flex items-center rounded-md border border-zinc-200 p-0.5 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => onChangeViewMode('live')}
              title="Vista En Vivo (estilo Obsidian)"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'live'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <PenLine className="h-3 w-3" />
              <span>En vivo</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('source')}
              title="Modo Fuente Markdown"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'source'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Code className="h-3 w-3" />
              <span>Fuente</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('split')}
              title="Vista Dividida"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'split'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Columns2 className="h-3 w-3" />
              <span>Dividido</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('preview')}
              title="Modo Lectura (Ctrl/Cmd + E)"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'preview'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Eye className="h-3 w-3" />
              <span>Lectura</span>
            </button>
          </div>
        </div>
      </div>

      {findOpen && (
        <FindReplaceBar
          body={draftBody}
          withReplace={findWithReplace}
          onReplaceBody={scheduleSave}
          onJump={jumpToMatch}
          onClose={() => setFindOpen(false)}
        />
      )}

      {/* Collapsible Frontmatter / Properties Drawer */}
      {showProperties && (
        <PropertiesPanel
          note={note}
          onUpdate={(patch) => void onUpdateFrontmatter(note.path, patch)}
        />
      )}

      {/* Main Editor & Preview Area */}
      <div className="relative flex flex-1 overflow-hidden">
        {viewMode === 'live' ? (
          <LivePreviewEditor
            ref={liveEditorRef}
            note={note}
            body={draftBody}
            allNotes={allNotes}
            onChangeBody={scheduleSave}
            onRenameNoteTitle={(newTitle) => void renameNote(note.path, newTitle)}
            onOpenWikiLink={onOpenWikiLink}
            onSelectTag={onSelectTag}
            onTogglePreview={() => onChangeViewMode('preview')}
            onImportImage={handleImportImage}
          />
        ) : (
          <>
            {viewMode !== 'preview' && (
              <div
                className={`relative flex flex-col overflow-hidden ${
                  viewMode === 'split'
                    ? 'w-1/2 border-r border-zinc-200 dark:border-zinc-800/80'
                    : 'w-full'
                }`}
              >
                <textarea
                  ref={textareaRef}
                  value={draftBody}
                  onChange={handleTextChange}
                  onKeyDown={handleKeyDown}
                  onPaste={handleSourcePaste}
                  onDrop={handleSourceDrop}
                  onDragOver={handleSourceDragOver}
                  spellCheck={settings.spellcheck}
                  aria-label={`Editor Markdown para ${note.name}`}
                  placeholder="Escribe en Markdown... Usa [[ para enlazar notas o #etiqueta"
                  style={{ fontSize: `${settings.editorFontSize}px` }}
                  className="h-full w-full resize-none bg-transparent p-6 font-mono-code leading-[1.7] text-zinc-800 outline-none dark:text-zinc-200"
                />

                {/* [[WikiLink]] Autocomplete Popover */}
                {wikiQuery !== null && (
                  <div className="absolute bottom-4 left-6 z-20 w-80 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
                    <div className="border-b border-zinc-200 px-3 py-1.5 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      Enlazar nota [[{wikiQuery}]]
                    </div>
                    {wikiSuggestions.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => insertWikiSuggestion(wikiQuery.trim() || 'Nueva Nota')}
                        className="w-full px-3 py-2 text-left text-xs text-blue-600 hover:bg-zinc-100 dark:text-blue-400 dark:hover:bg-zinc-800"
                      >
                        Crear enlace a nueva nota: [[{wikiQuery.trim() || 'Nueva Nota'}]]
                      </button>
                    ) : (
                      <ul className="max-h-56 overflow-y-auto py-1">
                        {wikiSuggestions.map((item, idx) => (
                          <li key={item.path}>
                            <button
                              type="button"
                              onClick={() => insertWikiSuggestion(item.name)}
                              className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition-colors ${
                                idx === selectedSuggestion
                                  ? 'bg-blue-600 text-white'
                                  : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <span className="truncate font-medium">{item.name}</span>
                              <span
                                className={`ml-2 truncate text-[11px] ${
                                  idx === selectedSuggestion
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
            )}

            {viewMode !== 'source' && (
              <div
                ref={previewScrollRef}
                className={`overflow-y-auto px-8 py-6 ${
                  viewMode === 'split' ? 'w-1/2' : 'w-full flex justify-center'
                }`}
              >
                <div
                  className={
                    viewMode === 'preview' && settings.readableLineWidth
                      ? 'w-full max-w-[72ch]'
                      : 'w-full'
                  }
                >
                  {viewMode === 'preview' && settings.showInlineTitle && (
                    <h1
                      className="font-writing-sans mb-5 font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
                      style={{ fontSize: `${settings.editorFontSize * 2}px` }}
                    >
                      {note.name}
                    </h1>
                  )}
                  <MarkdownRenderer
                    body={viewMode === 'split' ? deferredDraftBody : draftBody}
                    notes={allNotes}
                    notePath={note.path}
                    isStoryProse={
                      (isStoryProse && settings.pagePreviewUseLiterarySerifForScenes) ||
                      settings.proseFontFamily === 'serif'
                    }
                    onOpenWikiLink={onOpenWikiLink}
                    onSelectTag={onSelectTag}
                    onToggleTaskLine={handleToggleTaskLine}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {printing &&
        createPortal(
          <div className="pencil-print-root" aria-hidden="true">
            <h1>{note.name}</h1>
            <MarkdownRenderer
              body={draftBody}
              notes={allNotes}
              notePath={note.path}
              isStoryProse={
                (isStoryProse && settings.pagePreviewUseLiterarySerifForScenes) ||
                settings.proseFontFamily === 'serif'
              }
              onOpenWikiLink={() => {}}
            />
          </div>,
          document.body
        )}
    </div>
  );
};
