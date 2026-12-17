import React, { useMemo, useState } from 'react';
import { Hash, Puzzle } from 'lucide-react';
import { useVaultStore } from '../../state/useVaultStore';

export const SidebarTags: React.FC = () => {
  const { notes, openTab } = useVaultStore();
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const note of notes) {
      for (const tag of note.tags) {
        map.set(tag, (map.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [notes]);

  const matchingNotes = useMemo(() => {
    if (!selectedTag) return [];
    return notes.filter((n) => n.tags.includes(selectedTag));
  }, [notes, selectedTag]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
        <span className="text-xs font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
          Explorador de Etiquetas
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        <div className="space-y-0.5">
          {tagCounts.map(([tag, count]) => {
            const active = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(active ? null : tag)}
                className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-xs transition-colors ${
                  active
                    ? 'bg-blue-600/12 font-medium text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                    : 'text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800/70'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Hash className="h-3 w-3 shrink-0 text-teal-600 dark:text-teal-400" />
                  <span className="truncate">{tag}</span>
                </span>
                <span className="font-mono-code text-[11px] tabular-nums text-zinc-400">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {selectedTag && (
          <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <div className="px-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Notas con #{selectedTag}
            </div>
            <div className="mt-1.5 space-y-1">
              {matchingNotes.map((n) => (
                <button
                  key={n.path}
                  type="button"
                  onClick={() => openTab({ type: 'note', path: n.path })}
                  className="block w-full truncate rounded px-2 py-1 text-left text-xs text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  {n.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const SidebarPlugins: React.FC = () => {
  const { pluginRegistry } = useVaultStore();
  const [, setVersion] = useState(0);

  const items = pluginRegistry.listPlugins();

  const togglePlugin = (id: string, currentlyEnabled: boolean) => {
    if (currentlyEnabled) pluginRegistry.disablePlugin(id);
    else pluginRegistry.enablePlugin(id);
    setVersion((v) => v + 1);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
        <span className="text-xs font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
          Plugins Internos
        </span>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
          Sistema extensible basado en eventos (`EventBus`) y comandos registrados en la paleta.
        </p>
        {items.map(({ plugin, enabled }) => (
          <div
            key={plugin.id}
            className="rounded-md border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/50"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Puzzle className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {plugin.name}
                </span>
              </div>
              <input
                type="checkbox"
                checked={enabled}
                onChange={() => togglePlugin(plugin.id, enabled)}
                className="mt-0.5 cursor-pointer accent-blue-600"
                aria-label={`Activar ${plugin.name}`}
              />
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
              {plugin.description}
            </p>
            <div className="mt-2 text-[10px] text-zinc-400">
              {plugin.author} · v{plugin.version}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
