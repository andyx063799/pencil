import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Download,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderSync,
  HelpCircle,
  MoveRight,
  Pencil,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import type { NoteFile } from '../../core/types/vault';
import { useVaultStore } from '../../state/useVaultStore';

interface TreeNode {
  name: string;
  path: string;
  childrenFolders: TreeNode[];
  notes: NoteFile[];
}

export const SidebarExplorer: React.FC = () => {
  const {
    notes,
    folders,
    activeNote,
    openTab,
    createNote,
    createFolder,
    renameNote,
    moveNoteToFolder,
    deleteNote,
    duplicateNote,
    deleteFolder,
    renameFolder,
    revealEntry,
    adapterLabel,
    connectLocalFolderVault,
    chooseVaultFolder,
    isDesktop,
    exportVaultJson,
    resetDemoVault,
    settings,
    bookmarks,
    isBookmarked,
    toggleBookmark,
  } = useVaultStore();

  const [filterText, setFilterText] = useState('');
  const [sortMode, setSortMode] = useState<'name' | 'modified'>('name');
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    '00-Arquitectura': true,
    '01-Novela-Meridiano': true,
    '01-Novela-Meridiano/Escenas': true,
    '01-Novela-Meridiano/Biblia': true,
    '02-Notas-Tecnicas': true,
  });

  const [creatingNoteIn, setCreatingNoteIn] = useState<string | null>(null);
  const [newNoteName, setNewNoteName] = useState('');
  const [creatingFolderOpen, setCreatingFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [movingPath, setMovingPath] = useState<string | null>(null);
  const [menu, setMenu] = useState<{
    kind: 'note' | 'folder';
    path: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('resize', close);
    };
  }, [menu]);

  const runMenu = (action: () => void) => {
    action();
    setMenu(null);
  };

  const parentOf = (path: string) => path.split('/').slice(0, -1).join('/');

  const renameFolderFromMenu = (folderPath: string) => {
    const currentName = folderPath.split('/').filter(Boolean).pop() ?? folderPath;
    const nextName = window.prompt('Nuevo nombre de la carpeta', currentName)?.trim();
    if (!nextName || nextName === currentName) return;
    const parent = parentOf(folderPath);
    const target = parent ? `${parent}/${nextName}` : nextName;
    void renameFolder(folderPath, target);
  };

  const filteredNotes = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) => n.name.toLowerCase().includes(q) || n.path.toLowerCase().includes(q)
    );
  }, [notes, filterText]);

  const rootTree = useMemo(() => {
    const root: TreeNode = { name: '', path: '', childrenFolders: [], notes: [] };
    const nodeMap = new Map<string, TreeNode>([['', root]]);

    const ensureFolderNode = (folderPath: string): TreeNode => {
      if (nodeMap.has(folderPath)) return nodeMap.get(folderPath)!;
      const parts = folderPath.split('/');
      const name = parts[parts.length - 1];
      const parentPath = parts.slice(0, -1).join('/');
      const parentNode = ensureFolderNode(parentPath);
      const node: TreeNode = { name, path: folderPath, childrenFolders: [], notes: [] };
      parentNode.childrenFolders.push(node);
      nodeMap.set(folderPath, node);
      return node;
    };

    for (const folder of folders) {
      ensureFolderNode(folder);
    }
    for (const note of filteredNotes) {
      const parent = ensureFolderNode(note.folder);
      parent.notes.push(note);
    }

    const sortTree = (node: TreeNode) => {
      node.childrenFolders.sort((a, b) => a.name.localeCompare(b.name));
      node.notes.sort((a, b) =>
        sortMode === 'modified' ? b.updatedAt - a.updatedAt : a.name.localeCompare(b.name)
      );
      node.childrenFolders.forEach(sortTree);
    };
    sortTree(root);
    return root;
  }, [folders, filteredNotes, sortMode]);

  const toggleFolder = (path: string) => {
    setExpanded((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const setAllExpanded = (value: boolean) => {
    if (!value) {
      setExpanded({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const folder of folders) next[folder] = true;
    setExpanded(next);
  };

  const NOTE_DRAG_TYPE = 'application/x-pencil-note';

  const handleNoteDragStart = (event: React.DragEvent, path: string) => {
    event.dataTransfer.setData(NOTE_DRAG_TYPE, path);
    event.dataTransfer.setData('text/plain', path);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleFolderDrop = (event: React.DragEvent, targetFolder: string) => {
    event.preventDefault();
    event.stopPropagation();
    setDropTarget(null);
    const path = event.dataTransfer.getData(NOTE_DRAG_TYPE);
    if (path) void moveNoteToFolder(path, targetFolder);
  };

  const handleCreateNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteName.trim()) return;
    await createNote({ folder: creatingNoteIn ?? '', name: newNoteName.trim() });
    setCreatingNoteIn(null);
    setNewNoteName('');
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await createFolder(newFolderName.trim());
    setExpanded((prev) => ({ ...prev, [newFolderName.trim()]: true }));
    setCreatingFolderOpen(false);
    setNewFolderName('');
  };

  const renderNode = (node: TreeNode, depth = 0): React.ReactNode => {
    const isExpanded = Boolean(filterText.trim()) || (expanded[node.path] ?? false);

    return (
      <div key={node.path || 'root'}>
        {node.path !== '' && (
          <div
            className={`group flex items-center justify-between rounded px-2 py-1 text-xs transition-colors ${
              dropTarget === node.path
                ? 'bg-blue-500/15 ring-1 ring-blue-400'
                : 'text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800/70'
            }`}
            style={{ paddingLeft: `${depth * 12 + 6}px` }}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(NOTE_DRAG_TYPE)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dropTarget !== node.path) setDropTarget(node.path);
            }}
            onDragLeave={() => setDropTarget((prev) => (prev === node.path ? null : prev))}
            onDrop={(e) => handleFolderDrop(e, node.path)}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ kind: 'folder', path: node.path, x: e.clientX, y: e.clientY });
            }}
          >
            <button
              type="button"
              onClick={() => toggleFolder(node.path)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              )}
              {isExpanded ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              )}
              <span className="truncate font-medium">{node.name}</span>
            </button>

            <div className="hidden items-center gap-0.5 group-hover:flex shrink-0">
              <button
                type="button"
                onClick={() => {
                  setExpanded((prev) => ({ ...prev, [node.path]: true }));
                  setCreatingNoteIn(node.path);
                  setNewNoteName('');
                }}
                title="Nueva nota en esta carpeta"
                className="rounded p-0.5 text-zinc-500 hover:bg-zinc-300/60 dark:hover:bg-zinc-700"
              >
                <FilePlus className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => void deleteFolder(node.path)}
                title="Eliminar carpeta"
                className="rounded p-0.5 text-zinc-500 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {(node.path === '' || isExpanded) && (
          <div>
            {creatingNoteIn === node.path && (
              <form
                onSubmit={(e) => void handleCreateNoteSubmit(e)}
                className="my-1 px-2"
                style={{ paddingLeft: `${(depth + 1) * 12 + 8}px` }}
              >
                <input
                  autoFocus
                  type="text"
                  value={newNoteName}
                  onChange={(e) => setNewNoteName(e.target.value)}
                  onBlur={() => setCreatingNoteIn(null)}
                  placeholder="Nombre de la nota..."
                  className="w-full rounded border border-blue-500 bg-white px-2 py-1 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                />
              </form>
            )}

            {node.childrenFolders.map((child) => renderNode(child, depth + 1))}

            {node.notes.map((note) => {
              const isActive = activeNote?.path === note.path;
              const isRenaming = renamingPath === note.path;
              const isMoving = movingPath === note.path;

              return (
                <div key={note.path}>
                  <div
                    draggable={!isRenaming}
                    onDragStart={(e) => handleNoteDragStart(e, note.path)}
                    onDragEnd={() => setDropTarget(null)}
                    className={`group flex items-center justify-between rounded px-2 py-1 text-xs transition-colors ${
                      isActive
                        ? 'bg-blue-600/12 font-medium text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                        : 'text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800/70'
                    }`}
                    style={{ paddingLeft: `${(depth + (node.path === '' ? 0 : 1)) * 12 + 12}px` }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setMenu({ kind: 'note', path: note.path, x: e.clientX, y: e.clientY });
                    }}
                  >
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void renameNote(note.path, renameDraft);
                          setRenamingPath(null);
                        }}
                        className="flex-1"
                      >
                        <input
                          autoFocus
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => setRenamingPath(null)}
                          className="w-full rounded border border-blue-500 bg-white px-1.5 py-0.5 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) =>
                          openTab(
                            { type: 'note', path: note.path },
                            { inSplit: e.altKey || e.metaKey || e.ctrlKey }
                          )
                        }
                        title={`${note.path} (Alt/Ctrl+Clic para dividir)`}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 opacity-60" />
                        <span className="truncate">{note.name}</span>
                      </button>
                    )}

                    {!isRenaming && (
                      <div className="hidden items-center gap-0.5 group-hover:flex shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleBookmark(note.path, 'note')}
                          title={isBookmarked(note.path) ? 'Quitar de marcadores' : 'Añadir a marcadores'}
                          className={`rounded p-0.5 hover:bg-zinc-300/60 dark:hover:bg-zinc-700 ${
                            isBookmarked(note.path)
                              ? 'text-amber-500'
                              : 'text-zinc-500'
                          }`}
                        >
                          <Star
                            className={`h-3 w-3 ${isBookmarked(note.path) ? 'fill-amber-400' : ''}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingPath(note.path);
                            setRenameDraft(note.name);
                          }}
                          title="Renombrar nota"
                          className="rounded p-0.5 text-zinc-500 hover:bg-zinc-300/60 dark:hover:bg-zinc-700"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMovingPath((prev) => (prev === note.path ? null : note.path))
                          }
                          title="Mover a otra carpeta"
                          className="rounded p-0.5 text-zinc-500 hover:bg-zinc-300/60 dark:hover:bg-zinc-700"
                        >
                          <MoveRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteNote(note.path)}
                          title="Eliminar nota"
                          className="rounded p-0.5 text-zinc-500 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isMoving && (
                    <div
                      className="my-1 px-2"
                      style={{ paddingLeft: `${(depth + 1) * 12 + 12}px` }}
                    >
                      <select
                        value={note.folder}
                        onChange={(e) => {
                          void moveNoteToFolder(note.path, e.target.value);
                          setMovingPath(null);
                        }}
                        className="w-full rounded border border-blue-500 bg-white px-2 py-1 text-[11px] text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                      >
                        <option value="">/ (Raíz de bóveda)</option>
                        {folders.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header & Quick Actions */}
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
        <span className="text-xs font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
          Explorador de Bóveda
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSortMode((prev) => (prev === 'name' ? 'modified' : 'name'))}
            title={sortMode === 'name' ? 'Ordenado por nombre (clic: por fecha)' : 'Ordenado por fecha (clic: por nombre)'}
            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            {sortMode === 'name' ? (
              <ArrowDownWideNarrow className="h-3.5 w-3.5" />
            ) : (
              <ArrowUpNarrowWide className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setAllExpanded(true)}
            title="Expandir todas las carpetas"
            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAllExpanded(false)}
            title="Contraer todas las carpetas"
            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatingNoteIn('');
              setNewNoteName('');
            }}
            title="Nueva nota en raíz"
            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <FilePlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCreatingFolderOpen((v) => !v)}
            title="Nueva carpeta"
            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Quick Filter */}
      <div className="border-b border-zinc-200/80 px-2.5 py-2 dark:border-zinc-800/80">
        <input
          type="text"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Filtrar archivos..."
          className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
        />
        {creatingFolderOpen && (
          <form onSubmit={(e) => void handleCreateFolderSubmit(e)} className="mt-2">
            <input
              autoFocus
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Ej. 03-Ideas/Borradores"
              className="w-full rounded border border-blue-500 bg-white px-2 py-1 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            />
          </form>
        )}
      </div>

      {/* Bookmarks */}
      {bookmarks.length > 0 && (
        <div className="border-b border-zinc-200/80 px-2.5 py-2 dark:border-zinc-800/80">
          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
            Marcadores
          </div>
          <div className="space-y-0.5">
            {bookmarks.map((entry) => {
              const label = entry.path.split('/').filter(Boolean).pop() ?? entry.path;
              return (
                <div
                  key={entry.path}
                  className="group flex items-center justify-between rounded px-1.5 py-1 text-xs text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800/70"
                >
                  <button
                    type="button"
                    onClick={() =>
                      entry.kind === 'note'
                        ? openTab({ type: 'note', path: entry.path })
                        : setExpanded((prev) => ({ ...prev, [entry.path]: true }))
                    }
                    title={entry.path}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    {entry.kind === 'note' ? (
                      <FileText className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    ) : (
                      <Folder className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    )}
                    <span className="truncate">{label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBookmark(entry.path, entry.kind)}
                    title="Quitar de marcadores"
                    className="hidden shrink-0 rounded p-0.5 text-zinc-500 hover:bg-zinc-300/60 group-hover:block dark:hover:bg-zinc-700"
                  >
                    <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tree */}
      <div
        className={`flex-1 overflow-y-auto px-1.5 py-2 ${
          dropTarget === '' ? 'bg-blue-500/5' : ''
        }`}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(NOTE_DRAG_TYPE)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dropTarget !== '') setDropTarget('');
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setDropTarget((prev) => (prev === '' ? null : prev));
        }}
        onDrop={(e) => handleFolderDrop(e, '')}
      >
        {renderNode(rootTree, 0)}
        {folders.length === 0 && filteredNotes.length === 0 && (
          <div className="px-2 py-6 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
            La bóveda está vacía. Crea una nota con el botón de arriba.
          </div>
        )}
      </div>

      {/* Storage Adapter Footer */}
      <div className="border-t border-zinc-200 bg-stone-100/70 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="truncate font-medium text-zinc-700 dark:text-zinc-300" title={adapterLabel}>
          Almacenamiento: {adapterLabel}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void (isDesktop ? chooseVaultFolder() : connectLocalFolderVault())}
            title={isDesktop ? 'Cambiar la carpeta de la bóveda' : 'Conectar carpeta local (.md) vía File System Access API'}
            className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <FolderSync className="h-3 w-3" />
            <span>{isDesktop ? 'Cambiar carpeta' : 'Carpeta local'}</span>
          </button>
          <button
            type="button"
            onClick={exportVaultJson}
            title="Descargar copia de respaldo (.json)"
            className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <Download className="h-3 w-3" />
            <span>Exportar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Se reemplazará el contenido visible de la bóveda por el ejemplo inicial. ¿Continuar?'
                )
              ) {
                void resetDemoVault();
              }
            }}
            title="Restaurar bóveda de ejemplo"
            className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
        <div className="mt-2.5 flex items-center justify-between border-t border-zinc-200/80 pt-2 dark:border-zinc-800">
          <span className="truncate font-semibold text-zinc-700 dark:text-zinc-200">
            {settings.vaultDisplayName}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                openTab({
                  type: 'note',
                  path: '00-Arquitectura/Bienvenida y Flujo de Trabajo.md',
                })
              }
              title="Abrir la guía de bienvenida"
              className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
      {/* Context menu for notes and folders */}
      {menu && (
        <div
          role="menu"
          style={{ left: Math.min(menu.x, window.innerWidth - 220), top: menu.y + 4 }}
          className="fixed z-50 w-52 overflow-hidden rounded-md border border-zinc-200 bg-white py-1 text-xs shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="truncate px-3 py-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {menu.path.split('/').filter(Boolean).pop() ?? menu.path}
          </div>
          {menu.kind === 'note' ? (
            <>
              <button
                type="button"
                onClick={() => runMenu(() => openTab({ type: 'note', path: menu.path }))}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <FileText className="h-3.5 w-3.5" /> Abrir
              </button>
              <button
                type="button"
                onClick={() =>
                  runMenu(() => openTab({ type: 'note', path: menu.path }, { inSplit: true }))
                }
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <MoveRight className="h-3.5 w-3.5" /> Abrir en panel dividido
              </button>
              <button
                type="button"
                onClick={() =>
                  runMenu(() => {
                    const note = notes.find((item) => item.path === menu.path);
                    if (!note) return;
                    setRenamingPath(note.path);
                    setRenameDraft(note.name);
                  })
                }
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Pencil className="h-3.5 w-3.5" /> Renombrar
              </button>
              <button
                type="button"
                onClick={() => runMenu(() => void duplicateNote(menu.path))}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Copy className="h-3.5 w-3.5" /> Duplicar
              </button>
              {isDesktop && (
                <button
                  type="button"
                  onClick={() => runMenu(() => void revealEntry(menu.path))}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <FolderOpen className="h-3.5 w-3.5" /> Revelar en el sistema
                </button>
              )}
              <button
                type="button"
                onClick={() => runMenu(() => toggleBookmark(menu.path, 'note'))}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    isBookmarked(menu.path) ? 'fill-amber-400 text-amber-500' : ''
                  }`}
                />
                {isBookmarked(menu.path) ? 'Quitar de marcadores' : 'Añadir a marcadores'}
              </button>
              <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
              <button
                type="button"
                onClick={() => runMenu(() => void deleteNote(menu.path))}
                className="w-full px-3 py-1.5 text-left text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                Mover a la papelera
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() =>
                  runMenu(() => {
                    setExpanded((prev) => ({ ...prev, [menu.path]: true }));
                    setCreatingNoteIn(menu.path);
                    setNewNoteName('');
                  })
                }
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <FilePlus className="h-3.5 w-3.5" /> Nueva nota aquí
              </button>
              <button
                type="button"
                onClick={() => runMenu(() => renameFolderFromMenu(menu.path))}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Pencil className="h-3.5 w-3.5" /> Renombrar carpeta
              </button>
              {isDesktop && (
                <button
                  type="button"
                  onClick={() => runMenu(() => void revealEntry(menu.path))}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <FolderOpen className="h-3.5 w-3.5" /> Revelar en el sistema
                </button>
              )}
              <button
                type="button"
                onClick={() => runMenu(() => toggleBookmark(menu.path, 'folder'))}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    isBookmarked(menu.path) ? 'fill-amber-400 text-amber-500' : ''
                  }`}
                />
                {isBookmarked(menu.path) ? 'Quitar de marcadores' : 'Añadir a marcadores'}
              </button>
              <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
              <button
                type="button"
                onClick={() => runMenu(() => void deleteFolder(menu.path))}
                className="w-full px-3 py-1.5 text-left text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                Mover a la papelera
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
