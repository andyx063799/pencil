import React from 'react';
import {
  BookOpenText,
  Command,
  FolderTree,
  Hash,
  ListTodo,
  Moon,
  Network,
  Puzzle,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { useVaultStore, type LeftPanelMode } from '../../state/useVaultStore';

export const ActivityRibbon: React.FC = () => {
  const {
    leftPanelMode,
    setLeftPanelMode,
    leftSidebarOpen,
    setLeftSidebarOpen,
    openTab,
    activeTabId,
    setCommandPaletteOpen,
    settingsOpen,
    setSettingsOpen,
    darkMode,
    toggleDarkMode,
  } = useVaultStore();

  const toggleLeftMode = (mode: LeftPanelMode) => {
    if (leftSidebarOpen && leftPanelMode === mode) {
      setLeftSidebarOpen(false);
    } else {
      setLeftPanelMode(mode);
      setLeftSidebarOpen(true);
    }
  };

  const navBtn = (active: boolean) =>
    `flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
      active
        ? 'bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800 dark:text-zinc-50'
        : 'text-zinc-500 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
    }`;

  return (
    <aside
      aria-label="Barra de actividades"
      className="flex w-12 shrink-0 flex-col items-center justify-between border-r border-zinc-200 bg-stone-100/80 py-3 dark:border-zinc-800 dark:bg-[#141519]"
    >
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => toggleLeftMode('explorer')}
          title="Explorador de Bóveda"
          className={navBtn(leftSidebarOpen && leftPanelMode === 'explorer')}
        >
          <FolderTree className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => toggleLeftMode('search')}
          title="Búsqueda Global"
          className={navBtn(leftSidebarOpen && leftPanelMode === 'search')}
        >
          <Search className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => toggleLeftMode('tags')}
          title="Etiquetas (#tags)"
          className={navBtn(leftSidebarOpen && leftPanelMode === 'tags')}
        >
          <Hash className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => toggleLeftMode('tasks')}
          title="Tareas de la bóveda"
          className={navBtn(leftSidebarOpen && leftPanelMode === 'tasks')}
        >
          <ListTodo className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => toggleLeftMode('plugins')}
          title="Plugins Internos"
          className={navBtn(leftSidebarOpen && leftPanelMode === 'plugins')}
        >
          <Puzzle className="h-4 w-4" />
        </button>

        <div className="my-2 h-px w-6 bg-zinc-300 dark:bg-zinc-800" />

        <button
          type="button"
          onClick={() => openTab({ type: 'storylines' })}
          title="Estudio de Storylines (Ctrl+Shift+S)"
          className={navBtn(activeTabId === 'storylines')}
        >
          <BookOpenText className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => openTab({ type: 'graph' })}
          title="Grafo de Conocimiento (Ctrl+G)"
          className={navBtn(activeTabId === 'graph')}
        >
          <Network className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="Paleta de Comandos (Ctrl/Cmd + P)"
          className={navBtn(false)}
        >
          <Command className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={toggleDarkMode}
          title={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className={navBtn(false)}
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title="Configuración / Preferencias (Ctrl/Cmd + ,)"
          className={navBtn(settingsOpen)}
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
};
