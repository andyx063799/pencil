import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Filter } from 'lucide-react';
import type { SceneStatus } from '../../core/types/vault';
import { useVaultStore } from '../../state/useVaultStore';

const STATUS_LABELS: Record<SceneStatus, { label: string; tone: string }> = {
  draft: { label: 'Borrador', tone: 'text-amber-600 dark:text-amber-400' },
  revision: { label: 'Revisión', tone: 'text-blue-600 dark:text-blue-400' },
  final: { label: 'Final', tone: 'text-emerald-600 dark:text-emerald-400' },
};

export const TimelineView: React.FC = () => {
  const { scenes, storylines, openTab, updateNoteFrontmatter, reorderScene } = useVaultStore();
  const [storylineFilter, setStorylineFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const storylineMap = useMemo(
    () => new Map(storylines.map((s) => [s.id, s])),
    [storylines]
  );

  const filteredScenes = useMemo(() => {
    return scenes.filter((sc) => {
      if (storylineFilter !== 'all' && !sc.storylines.includes(storylineFilter)) return false;
      if (statusFilter !== 'all' && sc.status !== statusFilter) return false;
      return true;
    });
  }, [scenes, storylineFilter, statusFilter]);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      {/* Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <Filter className="h-3.5 w-3.5" />
            Filtrar secuencia:
          </span>
          <select
            value={storylineFilter}
            onChange={(e) => setStorylineFilter(e.target.value)}
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-800 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <option value="all">Todas las líneas argumentales</option>
            {storylines.map((sl) => (
              <option key={sl.id} value={sl.id}>
                {sl.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-800 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <option value="all">Todos los estados</option>
            <option value="draft">Borrador</option>
            <option value="revision">Revisión</option>
            <option value="final">Final</option>
          </select>
        </div>

        <span className="font-mono-code text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
          Mostrando {filteredScenes.length} de {scenes.length} escenas
        </span>
      </div>

      {/* Sequential Timeline Table / List */}
      {filteredScenes.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400">
          No hay escenas que coincidan con el filtro seleccionado.
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/40">
          {filteredScenes.map((scene, idx) => {
            const statusMeta = STATUS_LABELS[scene.status];
            return (
              <div
                key={scene.path}
                className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-stone-50/80 dark:hover:bg-zinc-800/30 md:flex-row md:items-center md:justify-between"
              >
                <div className="flex items-start gap-4">
                  <div className="flex flex-col items-center gap-0.5 pt-0.5">
                    <span className="font-mono-code text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
                      {String(scene.order).padStart(2, '0')}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void reorderScene(scene.path, 'up')}
                        title="Mover escena antes"
                        className="rounded p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === filteredScenes.length - 1}
                        onClick={() => void reorderScene(scene.path, 'down')}
                        title="Mover escena después"
                        className="rounded p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openTab({ type: 'note', path: scene.path })}
                        className="text-left text-sm font-semibold text-zinc-900 hover:text-blue-600 dark:text-zinc-100 dark:hover:text-blue-400"
                      >
                        {scene.title}
                      </button>
                      <span className="text-xs text-zinc-400">·</span>
                      <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        {scene.act}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {scene.summary || 'Sin resumen asignado.'}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span>POV: {scene.pov}</span>
                      <span aria-hidden="true">·</span>
                      <span>Escenario: {scene.location}</span>
                      {scene.storylines.map((slId) => {
                        const sl = storylineMap.get(slId);
                        if (!sl) return null;
                        return (
                          <React.Fragment key={slId}>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                              <span
                                className="h-2 w-2 rounded-xs shrink-0"
                                style={{ backgroundColor: sl.color }}
                              />
                              <span>{sl.name}</span>
                            </span>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                  <span className="font-mono-code text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                    {scene.wordCount} pal.
                  </span>

                  <select
                    value={scene.status}
                    onChange={(e) =>
                      void updateNoteFrontmatter(scene.path, {
                        status: e.target.value as SceneStatus,
                      })
                    }
                    className={`rounded border border-zinc-200 bg-transparent px-2 py-1 text-xs font-medium outline-none dark:border-zinc-700 ${statusMeta.tone}`}
                  >
                    <option value="draft">Borrador</option>
                    <option value="revision">Revisión</option>
                    <option value="final">Final</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => openTab({ type: 'note', path: scene.path })}
                    className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Editar</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
