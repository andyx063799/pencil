import React, { useMemo, useState } from 'react';
import { BookOpen, Compass, MapPin, Plus, Sparkles, User } from 'lucide-react';
import type { StoryBibleEntry } from '../../core/types/storylines';
import { useVaultStore } from '../../state/useVaultStore';

type CategoryFilter = 'all' | StoryBibleEntry['category'];

const CATEGORY_META: Record<
  StoryBibleEntry['category'],
  { label: string; folder: string; icon: React.ComponentType<{ className?: string }> }
> = {
  character: {
    label: 'Personaje',
    folder: '01-Novela-Meridiano/Biblia/Personajes',
    icon: User,
  },
  location: {
    label: 'Ubicación',
    folder: '01-Novela-Meridiano/Biblia/Ubicaciones',
    icon: MapPin,
  },
  rule: {
    label: 'Regla del Mundo',
    folder: '01-Novela-Meridiano/Biblia/Reglas-y-Objetos',
    icon: Compass,
  },
  artifact: {
    label: 'Objeto',
    folder: '01-Novela-Meridiano/Biblia/Reglas-y-Objetos',
    icon: Sparkles,
  },
};

export const StoryBibleView: React.FC = () => {
  const { storyBible, openTab, createNote } = useVaultStore();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return storyBible.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (q) {
        const hay = `${entry.name} ${entry.roleOrType} ${entry.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [storyBible, category, query]);

  const handleQuickCreate = (cat: StoryBibleEntry['category']) => {
    const meta = CATEGORY_META[cat];
    void createNote({
      folder: meta.folder,
      name: `Nuevo ${meta.label}`,
      kind: cat,
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'character', label: 'Personajes' },
              { id: 'location', label: 'Ubicaciones' },
              { id: 'rule', label: 'Reglas' },
              { id: 'artifact', label: 'Objetos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                category === tab.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en Biblia..."
            className="w-48 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />

          <button
            type="button"
            onClick={() =>
              handleQuickCreate(category === 'all' ? 'character' : category)
            }
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>
              Nueva ficha ({category === 'all' ? 'Personaje' : CATEGORY_META[category].label})
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((entry) => {
          const meta = CATEGORY_META[entry.category];
          const Icon = meta.icon;
          return (
            <div
              key={entry.path}
              className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
                    <button
                      type="button"
                      onClick={() => openTab({ type: 'note', path: entry.path })}
                      className="text-left text-sm font-semibold text-zinc-900 hover:text-blue-600 dark:text-zinc-100 dark:hover:text-blue-400"
                    >
                      {entry.name}
                    </button>
                  </div>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                    {meta.label}
                  </span>
                </div>

                <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {entry.roleOrType}
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {entry.summary || 'Sin descripción registrada.'}
                </p>
              </div>

              <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  <BookOpen className="h-3 w-3" />
                  <span className="font-mono-code tabular-nums">
                    Aparece en {entry.appearances.length} escena(s):
                  </span>
                </div>
                {entry.appearances.length === 0 ? (
                  <p className="mt-1 text-[11px] italic text-zinc-400 dark:text-zinc-500">
                    Aún no enlazada en ninguna escena con [[{entry.name}]].
                  </p>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1 text-[11px]">
                    {entry.appearances.map((app, i) => (
                      <React.Fragment key={app.scenePath}>
                        {i > 0 && <span className="text-zinc-400">·</span>}
                        <button
                          type="button"
                          onClick={() => openTab({ type: 'note', path: app.scenePath })}
                          className="text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {app.sceneTitle}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
