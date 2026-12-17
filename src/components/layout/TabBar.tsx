import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Columns2,
  Copy,
  FileText,
  FolderOpen,
  Network,
  PanelLeft,
  PanelRight,
  Pin,
  PinOff,
  Star,
  X,
} from 'lucide-react';
import type { WorkspaceTab } from '../../core/types/vault';
import { useVaultStore } from '../../state/useVaultStore';
import { WindowControls } from './WindowControls';

function TabIcon({ tab }: { tab: WorkspaceTab }) {
  switch (tab.payload.type) {
    case 'graph':
      return <Network className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />;
    case 'storylines':
      return <BookOpenText className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />;
    default:
      return <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-400" />;
  }
}

interface TabMenuState {
  tabId: string;
  x: number;
  y: number;
}

export const TabBar: React.FC = () => {
  const {
    tabs,
    activeTabId,
    splitTabId,
    setActiveTabId,
    setSplitTabId,
    closeTab,
    closeOtherTabs,
    reorderTabs,
    togglePinTab,
    toggleSplitView,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightSidebarOpen,
    setRightSidebarOpen,
    duplicateNote,
    revealEntry,
    isDesktop,
    canGoBack,
    canGoForward,
    goBack,
    goForward,
    isBookmarked,
    toggleBookmark,
  } = useVaultStore();
  const [menu, setMenu] = useState<TabMenuState | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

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

  const menuTab = menu ? tabs.find((tab) => tab.id === menu.tabId) : undefined;
  const menuIndex = menu ? tabs.findIndex((tab) => tab.id === menu.tabId) : -1;
  const menuNotePath =
    menuTab && menuTab.payload.type === 'note' ? menuTab.payload.path : null;

  const runMenu = (action: () => void) => {
    action();
    setMenu(null);
  };

  return (
    <header
      data-tauri-drag-region="deep"
      className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-zinc-200 bg-stone-100/70 pl-2 dark:border-zinc-800 dark:bg-[#141519]"
    >
      {/* Left Dock Toggle + Brand Wordmark */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
          title={leftSidebarOpen ? 'Colapsar barra izquierda' : 'Mostrar barra izquierda'}
          className="rounded p-1.5 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <PanelLeft className="h-4 w-4" />
        </button>
        <span className="whitespace-nowrap text-xs font-bold tracking-tight text-zinc-900 shrink-0 dark:text-zinc-100">
          Pencil
        </span>
        <div className="flex items-center gap-0.5 border-l border-zinc-200 pl-1 dark:border-zinc-800">
          <button
            type="button"
            onClick={goBack}
            disabled={!canGoBack}
            title="Pestaña anterior (Alt+←)"
            aria-label="Pestaña anterior"
            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 disabled:opacity-35 disabled:hover:bg-transparent dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={!canGoForward}
            title="Pestaña siguiente (Alt+→)"
            aria-label="Pestaña siguiente"
            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 disabled:opacity-35 disabled:hover:bg-transparent dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Open Tabs Strip */}
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isSplit = tab.id === splitTabId;
          return (
            <div
              key={tab.id}
              draggable
              onDragStart={() => setDraggingId(tab.id)}
              onDragEnd={() => setDraggingId(null)}
              onDragOver={(e) => {
                if (draggingId && draggingId !== tab.id) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (draggingId && draggingId !== tab.id) {
                  reorderTabs(draggingId, tab.id);
                }
                setDraggingId(null);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ tabId: tab.id, x: e.clientX, y: e.clientY });
              }}
              className={`group flex h-7 max-w-[200px] shrink-0 cursor-grab items-center gap-1.5 rounded-md px-2.5 text-xs transition-colors active:cursor-grabbing ${
                draggingId === tab.id ? 'opacity-40' : ''
              } ${
                isActive
                  ? 'bg-white font-medium text-zinc-900 shadow-xs dark:bg-[#1E2026] dark:text-zinc-100'
                  : isSplit
                    ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
                    : 'text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800/70'
              }`}
            >
              {tab.pinned && <Pin className="h-3 w-3 shrink-0 text-amber-500" />}
              <button
                type="button"
                onClick={(e) => {
                  if (e.altKey) {
                    setSplitTabId(tab.id);
                  } else {
                    setActiveTabId(tab.id);
                  }
                }}
                title={`${tab.title} (Alt+Clic para abrir en panel dividido)`}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              >
                <TabIcon tab={tab} />
                <span className="truncate">{tab.title}</span>
              </button>

              {(tabs.length > 1 || tab.pinned) && (
                <button
                  type="button"
                  onClick={() => closeTab(tab.id)}
                  aria-label={`Cerrar ${tab.title}`}
                  className="rounded p-0.5 opacity-50 hover:bg-zinc-200 hover:opacity-100 dark:hover:bg-zinc-700"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Workspace Controls + Window Buttons */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={toggleSplitView}
          title="Dividir vista (Ctrl/Cmd + \)"
          className={`rounded p-1.5 transition-colors ${
            splitTabId
              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
          }`}
        >
          <Columns2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
          title={rightSidebarOpen ? 'Colapsar inspector' : 'Mostrar inspector'}
          className="rounded p-1.5 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <PanelRight className="h-4 w-4" />
        </button>

        <div className="ml-1 flex h-10 items-stretch border-l border-zinc-200 dark:border-zinc-800">
          <WindowControls />
        </div>
      </div>

      {menu && menuTab && (
        <div
          role="menu"
          style={{ left: Math.min(menu.x, window.innerWidth - 220), top: menu.y + 4 }}
          className="fixed z-50 w-52 overflow-hidden rounded-md border border-zinc-200 bg-white py-1 text-xs shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="truncate px-3 py-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {menuTab.title}
          </div>
          <button
            type="button"
            onClick={() => runMenu(() => togglePinTab(menuTab.id))}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {menuTab.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            {menuTab.pinned ? 'Desfijar pestaña' : 'Fijar pestaña'}
          </button>
          {menuIndex > 0 && (
            <button
              type="button"
              onClick={() => runMenu(() => reorderTabs(menuTab.id, tabs[menuIndex - 1].id))}
              className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Mover a la izquierda
            </button>
          )}
          {menuIndex >= 0 && menuIndex < tabs.length - 1 && (
            <button
              type="button"
              onClick={() => runMenu(() => reorderTabs(menuTab.id, tabs[menuIndex + 1].id))}
              className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Mover a la derecha
            </button>
          )}
          {menuNotePath && (
            <>
              <button
                type="button"
                onClick={() => runMenu(() => void duplicateNote(menuNotePath))}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Copy className="h-3.5 w-3.5" /> Duplicar nota
              </button>
              <button
                type="button"
                onClick={() =>
                  runMenu(() => {
                    void navigator.clipboard
                      .writeText(menuNotePath)
                      .catch(() => undefined);
                  })
                }
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <FileText className="h-3.5 w-3.5" /> Copiar ruta relativa
              </button>
              {isDesktop && (
                <button
                  type="button"
                  onClick={() => runMenu(() => void revealEntry(menuNotePath))}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <FolderOpen className="h-3.5 w-3.5" /> Revelar en el sistema
                </button>
              )}
            </>
          )}
          <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
          {menuNotePath && (
            <button
              type="button"
              onClick={() => runMenu(() => toggleBookmark(menuNotePath))}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  isBookmarked(menuNotePath) ? 'fill-amber-400 text-amber-500' : ''
                }`}
              />
              {isBookmarked(menuNotePath) ? 'Quitar de marcadores' : 'Añadir a marcadores'}
            </button>
          )}
          <button
            type="button"
            onClick={() => runMenu(() => closeOtherTabs(menuTab.id))}
            className="w-full px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cerrar las demás
          </button>
          <button
            type="button"
            onClick={() => runMenu(() => closeTab(menuTab.id))}
            className="w-full px-3 py-1.5 text-left text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            Cerrar pestaña
          </button>
        </div>
      )}
    </header>
  );
};
