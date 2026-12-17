import React, { useEffect, useMemo, useState } from 'react';
import { Command, FileText, Search, Terminal } from 'lucide-react';
import { useVaultStore } from '../../state/useVaultStore';

type PaletteEntry =
  | { kind: 'command'; id: string; title: string; subtitle: string; shortcut?: string; run: () => void }
  | { kind: 'note'; id: string; title: string; subtitle: string; run: () => void };

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    commandPaletteMode,
    commands,
    notes,
    openTab,
    settings,
  } = useVaultStore();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [commandPaletteOpen]);

  const entries = useMemo<PaletteEntry[]>(() => {
    // Cheap guard so the whole vault is never filtered when the palette is
    // mounted but closed.
    if (!commandPaletteOpen) return [];
    const q = query.trim().toLowerCase();
    const notesOnly = commandPaletteMode === 'notes';
    const isCommandMode = !notesOnly && q.startsWith('>');
    const cleanQ = isCommandMode ? q.slice(1).trim() : q;

    const cmdItems: PaletteEntry[] = notesOnly
      ? []
      : commands
      .filter(
        (cmd) =>
          !cleanQ ||
          cmd.title.toLowerCase().includes(cleanQ) ||
          cmd.category.toLowerCase().includes(cleanQ)
      )
      .map((cmd) => ({
        kind: 'command',
        id: `cmd:${cmd.id}`,
        title: cmd.title,
        subtitle: cmd.category,
        shortcut: cmd.shortcut,
        run: () => void cmd.execute(),
      }));

    if (isCommandMode) return cmdItems;

    const noteItems: PaletteEntry[] = notes
      .filter((n) => {
        if (!cleanQ) return true;
        const aliases = settings.quickSwitcherIncludeAliases
          ? (n.frontmatter.aliases ?? []).map((alias) => String(alias).toLowerCase())
          : [];
        return (
          n.name.toLowerCase().includes(cleanQ) ||
          n.path.toLowerCase().includes(cleanQ) ||
          n.tags.some((t) => t.toLowerCase().includes(cleanQ)) ||
          aliases.some((alias) => alias.includes(cleanQ))
        );
      })
      .map((n) => ({
        kind: 'note',
        id: `note:${n.path}`,
        title: n.name,
        subtitle: n.folder || 'Raíz',
        run: () => openTab({ type: 'note', path: n.path }),
      }));

    return [...cmdItems, ...noteItems].slice(0, Math.max(5, settings.commandPaletteMaxResults));
  }, [
    commandPaletteOpen,
    commandPaletteMode,
    query,
    commands,
    notes,
    openTab,
    settings.commandPaletteMaxResults,
    settings.quickSwitcherIncludeAliases,
  ]);

  if (!commandPaletteOpen) return null;

  const executeEntry = (entry: PaletteEntry) => {
    setCommandPaletteOpen(false);
    entry.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setCommandPaletteOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (entries.length ? (i + 1) % entries.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (entries.length ? (i - 1 + entries.length) % entries.length : 0));
    } else if (e.key === 'Enter' && entries[selectedIndex]) {
      e.preventDefault();
      executeEntry(entries[selectedIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-20 backdrop-blur-[2px]"
      onMouseDown={() => setCommandPaletteOpen(false)}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#17181D]"
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              commandPaletteMode === 'notes'
                ? 'Buscar nota por título, alias o #etiqueta...'
                : 'Ir a nota, #etiqueta o escribe > para ver solo comandos...'
            }
            className="w-full bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100"
          />
          <kbd className="rounded border border-zinc-200 px-1.5 py-0.5 font-mono-code text-[10px] text-zinc-400 dark:border-zinc-700">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {entries.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
              {commandPaletteMode === 'notes'
                ? `No hay notas que coincidan con "${query}".`
                : `No se encontraron notas ni comandos para "${query}".`}
            </div>
          ) : (
            entries.map((entry, idx) => {
              const selected = idx === selectedIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeEntry(entry)}
                  className={`flex w-full items-center justify-between px-4 py-2 text-left text-xs transition-colors ${
                    selected
                      ? 'bg-blue-600 text-white'
                      : 'text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {entry.kind === 'command' ? (
                      <Terminal
                        className={`h-3.5 w-3.5 shrink-0 ${
                          selected ? 'text-blue-100' : 'text-amber-500'
                        }`}
                      />
                    ) : (
                      <FileText
                        className={`h-3.5 w-3.5 shrink-0 ${
                          selected ? 'text-blue-100' : 'text-zinc-400'
                        }`}
                      />
                    )}
                    <span className="truncate font-medium">{entry.title}</span>
                    <span
                      className={`truncate text-[11px] ${
                        selected ? 'text-blue-100' : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      {entry.subtitle}
                    </span>
                  </div>

                  {entry.kind === 'command' && entry.shortcut && (
                    <kbd
                      className={`ml-2 shrink-0 rounded px-1.5 py-0.5 font-mono-code text-[10px] ${
                        selected
                          ? 'bg-blue-700 text-blue-100'
                          : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {entry.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 bg-stone-50 px-4 py-2 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <Command className="h-3 w-3" />
            <span>Navega con ↑ ↓ y pulsa Enter</span>
          </span>
          <span>Prefijo &gt; filtra comandos</span>
        </div>
      </div>
    </div>
  );
};
