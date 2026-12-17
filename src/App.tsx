import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, FolderOpen, HardDrive, X } from 'lucide-react';
import { MarkdownEditorPane } from './components/editor/MarkdownEditorPane';
import { LinkHoverPreview } from './components/editor/LinkHoverPreview';
import { ActivityRibbon } from './components/layout/ActivityRibbon';
import { RightInspector } from './components/layout/RightInspector';
import { SidebarExplorer } from './components/layout/SidebarExplorer';
import { SidebarSearch } from './components/layout/SidebarSearch';
import { SidebarPlugins, SidebarTags } from './components/layout/SidebarTags';
import { SidebarTasks } from './components/layout/SidebarTasks';
import { TabBar } from './components/layout/TabBar';
import { WindowControls } from './components/layout/WindowControls';
import { WindowResizeHandles } from './components/layout/WindowResizeHandles';
import { computeBacklinks } from './core/graph/VaultIndexer';
import { PERF_MARKS, perfMark, perfMeasure } from './core/perf/marks';
import { isTauriRuntime } from './core/storage/native';
import type { WorkspaceTab } from './core/types/vault';
import { useVaultStore, VaultProvider } from './state/useVaultStore';

const KnowledgeGraphView = React.lazy(() =>
  import('./components/graph/KnowledgeGraphView').then((module) => ({
    default: module.KnowledgeGraphView,
  }))
);
const StorylinesStudio = React.lazy(() =>
  import('./components/storylines/StorylinesStudio').then((module) => ({
    default: module.StorylinesStudio,
  }))
);
const SettingsModal = React.lazy(() =>
  import('./components/settings/SettingsModal').then((module) => ({
    default: module.SettingsModal,
  }))
);
const CommandPalette = React.lazy(() =>
  import('./components/layout/CommandPalette').then((module) => ({
    default: module.CommandPalette,
  }))
);

const ViewFallback: React.FC = () => (
  <div className="flex h-full items-center justify-center p-8 text-xs text-zinc-500 dark:text-zinc-400">
    Cargando vista...
  </div>
);

/**
 * Minimal drag strip and window buttons for the loading and onboarding screens,
 * which render before the workspace tab bar exists.
 */
const StandaloneWindowChrome: React.FC = () => {
  const [isDesktop] = useState(() => isTauriRuntime());
  if (!isDesktop) return null;

  return (
    <>
      <div data-tauri-drag-region="deep" className="fixed inset-x-0 top-0 z-40 h-10" />
      <div className="fixed right-0 top-0 z-50">
        <WindowControls />
      </div>
    </>
  );
};

const FirstRunSetup: React.FC = () => {
  const { defaultVaultRoot, finishFirstRun, notice } = useVaultStore();
  const [busy, setBusy] = useState<'default' | 'custom' | null>(null);

  const run = async (mode: 'default' | 'custom') => {
    setBusy(mode);
    try {
      await finishFirstRun(mode === 'default');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-stone-50 px-6 py-10 text-zinc-900 dark:bg-[#111215] dark:text-zinc-100">
      <StandaloneWindowChrome />
      <div className="w-full max-w-xl">
        <div className="mb-6 flex items-center gap-3">
          <img src="/pencil.png" alt="" className="h-11 w-11 rounded-xl" />
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Pencil</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Bóveda Markdown local y estudio de Storylines
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-[#1A1B1F]">
          <h2 className="text-sm font-semibold">Elige dónde guardar tu bóveda</h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Pencil trabaja directamente sobre archivos <code className="font-mono-code">.md</code>{' '}
            en tu equipo. No se envía nada a la nube y no hay telemetría.
          </p>

          <button
            type="button"
            onClick={() => void run('default')}
            disabled={busy !== null}
            className="mt-5 flex w-full items-start gap-3 rounded-lg border border-zinc-200 bg-stone-50/80 p-4 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900/50 dark:hover:border-blue-500/60 dark:hover:bg-blue-500/5"
          >
            <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold">Usar la carpeta recomendada</span>
              <span className="mt-0.5 block truncate font-mono-code text-[11px] text-zinc-500 dark:text-zinc-400">
                {defaultVaultRoot ?? '~/Documents/Pencil'}
              </span>
              <span className="mt-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                Se creará con notas de ejemplo que puedes editar o borrar.
              </span>
            </span>
            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-zinc-400" />
          </button>

          <button
            type="button"
            onClick={() => void run('custom')}
            disabled={busy !== null}
            className="mt-2.5 flex w-full items-start gap-3 rounded-lg border border-zinc-200 bg-white p-4 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-transparent dark:hover:border-zinc-600 dark:hover:bg-zinc-800/40"
          >
            <FolderOpen className="mt-0.5 h-5 w-5 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold">Elegir otra carpeta</span>
              <span className="mt-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                Puedes usar una bóveda existente con archivos Markdown.
              </span>
            </span>
            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-zinc-400" />
          </button>

          <p className="mt-4 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
            Podrás cambiar la carpeta más tarde desde Preferencias → Almacenamiento.
          </p>

          {notice && (
            <div className="mt-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {notice}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


const WorkspaceShell: React.FC = () => {
  const {
    ready,
    notes,
    tabs,
    activeTabId,
    splitTabId,
    setSplitTabId,
    editorMode,
    setEditorMode,
    leftPanelMode,
    leftSidebarOpen,
    rightSidebarOpen,
    updateNoteFrontmatter,
    openNoteByTarget,
    setLeftPanelMode,
    setLeftSidebarOpen,
    activeNote,
    settings,
    settingsOpen,
    commandPaletteOpen,
    adapterLabel,
    notice,
    noticeAction,
    clearNotice,
    needsVaultSetup,
    focusMode,
    toggleFocusMode,
    sessionWords,
    editorFocusRequest,
  } = useVaultStore();

  const [leftWidth, setLeftWidth] = useState(268);
  const [rightWidth, setRightWidth] = useState(292);
  const draggingSideRef = useRef<'left' | 'right' | null>(null);

  const activeBacklinkCount = useMemo(
    () => (activeNote ? computeBacklinks(activeNote, notes).length : 0),
    [activeNote, notes]
  );

  const startResize = (side: 'left' | 'right') => {
    draggingSideRef.current = side;
    const onMove = (e: PointerEvent) => {
      if (draggingSideRef.current === 'left') {
        setLeftWidth(Math.min(420, Math.max(200, e.clientX - 48)));
      } else if (draggingSideRef.current === 'right') {
        setRightWidth(Math.min(440, Math.max(220, window.innerWidth - e.clientX)));
      }
    };
    const onUp = () => {
      draggingSideRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const renderTabContent = (tab: WorkspaceTab | undefined) => {
    if (!tab) {
      return (
        <div className="flex h-full items-center justify-center p-8 text-xs text-zinc-500 dark:text-zinc-400">
          Selecciona una nota en el explorador o pulsa Ctrl/Cmd + P para abrir la paleta.
        </div>
      );
    }

    if (tab.payload.type === 'graph') return <KnowledgeGraphView />;
    if (tab.payload.type === 'storylines') return <StorylinesStudio />;

    const notePath = tab.payload.path;
    const note = notes.find((n) => n.path === notePath);
    if (!note) {
      return (
        <div className="flex h-full items-center justify-center p-8 text-xs text-zinc-500 dark:text-zinc-400">
          Nota no encontrada: {notePath}
        </div>
      );
    }

    return (
      <MarkdownEditorPane
        note={note}
        allNotes={notes}
        viewMode={editorMode}
        onChangeViewMode={setEditorMode}
        onUpdateFrontmatter={updateNoteFrontmatter}
        onOpenWikiLink={(target, inSplit) => openNoteByTarget(target, { inSplit })}
        onSelectTag={() => {
          setLeftPanelMode('tags');
          setLeftSidebarOpen(true);
        }}
        focusRequest={tab.id === activeTabId ? editorFocusRequest : null}
      />
    );
  };

  useEffect(() => {
    if (!ready) return;
    perfMark(PERF_MARKS.firstWorkspacePaint);
    perfMeasure('pencil:bootstrap', PERF_MARKS.bootstrapStart, PERF_MARKS.firstWorkspacePaint);
  }, [ready]);

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const splitTab = splitTabId ? tabs.find((t) => t.id === splitTabId) : undefined;

  if (needsVaultSetup) {
    return <FirstRunSetup />;
  }

  if (!ready) {
    return (
      <div className="relative flex h-screen w-screen items-center justify-center bg-stone-50 text-xs text-zinc-500 dark:bg-[#111215] dark:text-zinc-400">
        <StandaloneWindowChrome />
        Abriendo tu bóveda local...
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-stone-50 text-zinc-900 dark:bg-[#111215] dark:text-zinc-100">
      <TabBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!focusMode && <ActivityRibbon />}

        {/* Left Resizable Sidebar */}
        {leftSidebarOpen && !focusMode && (
          <>
            <aside
              style={{ width: `${leftWidth}px` }}
              className="hidden md:flex shrink-0 flex-col overflow-hidden border-r border-zinc-200 bg-stone-100/50 dark:border-zinc-800 dark:bg-[#16171B]"
            >
              {leftPanelMode === 'explorer' && <SidebarExplorer />}
              {leftPanelMode === 'search' && <SidebarSearch />}
              {leftPanelMode === 'tags' && <SidebarTags />}
              {leftPanelMode === 'tasks' && <SidebarTasks />}
              {leftPanelMode === 'plugins' && <SidebarPlugins />}
            </aside>
            <div
              onPointerDown={() => startResize('left')}
              role="separator"
              aria-orientation="vertical"
              title="Arrastrar para redimensionar panel"
              className="hidden md:block w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-blue-500/40"
            />
          </>
        )}

        {/* Main Center Viewport (Single or Split Pane) */}
        <main className="flex min-w-0 flex-1 overflow-hidden">
          <div className={`min-w-0 flex-1 overflow-hidden ${splitTab ? 'border-r border-zinc-200 dark:border-zinc-800' : ''}`}>
            <React.Suspense fallback={<ViewFallback />}>
              {renderTabContent(activeTab)}
            </React.Suspense>
          </div>

          {splitTab && (
            <div className="relative hidden min-w-0 flex-1 overflow-hidden lg:flex lg:flex-col">
              <div className="flex items-center justify-between border-b border-zinc-200 bg-stone-100/60 px-3 py-1 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-[#141519] dark:text-zinc-400">
                <span className="truncate font-medium">Vista dividida: {splitTab.title}</span>
                <button
                  type="button"
                  onClick={() => setSplitTabId(null)}
                  title="Cerrar vista dividida"
                  className="rounded p-0.5 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                <React.Suspense fallback={<ViewFallback />}>
                  {renderTabContent(splitTab)}
                </React.Suspense>
              </div>
            </div>
          )}
        </main>

        {/* Right Resizable Inspector */}
        {rightSidebarOpen && !focusMode && (
          <>
            <div
              onPointerDown={() => startResize('right')}
              role="separator"
              aria-orientation="vertical"
              title="Arrastrar para redimensionar inspector"
              className="hidden xl:block w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-blue-500/40"
            />
            <aside
              style={{ width: `${rightWidth}px` }}
              className="hidden xl:flex shrink-0 flex-col overflow-hidden border-l border-zinc-200 bg-stone-100/50 dark:border-zinc-800 dark:bg-[#16171B]"
            >
              <RightInspector />
            </aside>
          </>
        )}
      </div>

      {/* Optional Authentic Bottom Status Bar */}
      {settings.showStatusBar && (
        <footer className="flex h-6 shrink-0 items-center justify-between border-t border-zinc-200 bg-stone-100/80 px-3 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-[#141519] dark:text-zinc-400">
          <div className="flex items-center gap-3 truncate">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              {settings.vaultDisplayName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{adapterLabel}</span>
          </div>

          <div className="flex items-center gap-3 font-mono-code tabular-nums shrink-0">
            {activeNote ? (
              <>
                <span>{activeBacklinkCount} entrantes</span>
                <span aria-hidden="true">·</span>
                <span>{activeNote.wordCount} palabras</span>
                <span aria-hidden="true">·</span>
                <span>{activeNote.body.length} caracteres</span>
              </>
            ) : (
              <span>{notes.length} notas en bóveda</span>
            )}
            {settings.dailyWordGoal > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  title={`Sesión: ${sessionWords} de ${settings.dailyWordGoal} palabras de objetivo`}
                  className={
                    sessionWords >= settings.dailyWordGoal
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : undefined
                  }
                >
                  {sessionWords} / {settings.dailyWordGoal} sesión
                </span>
              </>
            )}
            {focusMode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-600 dark:text-blue-400">Enfoque</span>
              </>
            )}
          </div>
        </footer>
      )}

      {focusMode && (
        <button
          type="button"
          onClick={toggleFocusMode}
          className="fixed right-4 top-12 z-30 rounded-md border border-zinc-200 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-zinc-600 shadow-sm backdrop-blur transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title="Salir del modo enfoque (Esc)"
        >
          Salir del enfoque
        </button>
      )}

      {/* Hover preview for [[WikiLinks]] across editors and previews */}
      <LinkHoverPreview />

      {/* Command Palette & Settings Modals */}
      {commandPaletteOpen && (
        <React.Suspense fallback={null}>
          <CommandPalette />
        </React.Suspense>
      )}
      {settingsOpen && (
        <React.Suspense fallback={null}>
          <SettingsModal />
        </React.Suspense>
      )}

      {/* Subtle Toast Notice */}
      {notice && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-xs text-zinc-800 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
          <span>{notice}</span>
          {noticeAction && (
            <button
              type="button"
              onClick={() => {
                const action = noticeAction;
                clearNotice();
                action.run();
              }}
              className="rounded border border-zinc-300 px-2 py-0.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {noticeAction.label}
            </button>
          )}
          <button
            type="button"
            onClick={clearNotice}
            className="rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <VaultProvider>
      <WorkspaceShell />
      <WindowResizeHandles />
    </VaultProvider>
  );
}
