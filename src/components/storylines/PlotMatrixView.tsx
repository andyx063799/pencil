import React, { useMemo } from 'react';
import { AlertCircle, Plus } from 'lucide-react';
import { detectPlotGaps } from '../../core/graph/VaultIndexer';
import { useVaultStore } from '../../state/useVaultStore';

const DEFAULT_ACTS = ['Acto I', 'Acto II', 'Acto III'];

export const PlotMatrixView: React.FC = () => {
  const { storylines, scenes, openTab, createNote } = useVaultStore();

  const acts = useMemo(() => {
    const set = new Set<string>(DEFAULT_ACTS);
    for (const sc of scenes) {
      if (sc.act) set.add(sc.act);
    }
    return Array.from(set);
  }, [scenes]);

  const gapWarnings = useMemo(
    () => detectPlotGaps(storylines, scenes, acts),
    [storylines, scenes, acts]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Gap Diagnostic Summary */}
      {gapWarnings.length > 0 ? (
        <div className="rounded-lg border border-amber-300/70 bg-amber-50/70 p-4 dark:border-amber-800/60 dark:bg-amber-950/25">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Diagnóstico de ritmo narrativo: {gapWarnings.length} hueco(s) detectado(s) en la matriz
            </span>
          </div>
          <ul className="mt-2 space-y-1 pl-6 text-xs text-amber-800 dark:text-amber-200/90 list-disc">
            {gapWarnings.map((w, idx) => (
              <li key={idx}>
                <span className="font-medium">{w.storylineName}</span> — {w.reason}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-lg border border-emerald-300/70 bg-emerald-50/60 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/25 dark:text-emerald-300">
          Cobertura completa: todas las storylines tienen presencia activa en cada acto.
        </div>
      )}

      {/* Swimlane Matrix Table */}
      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/40">
        <table className="w-full min-w-[780px] border-collapse text-left">
          <thead>
            <tr className="border-b border-zinc-200 bg-stone-50 dark:border-zinc-800 dark:bg-zinc-900">
              <th className="w-64 px-4 py-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                Línea Argumental (Carril)
              </th>
              {acts.map((act) => (
                <th
                  key={act}
                  className="border-l border-zinc-200 px-4 py-3 text-xs font-semibold text-zinc-700 dark:border-zinc-800 dark:text-zinc-200"
                >
                  {act}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {storylines.map((sl) => (
              <tr key={sl.id} className="align-top">
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: sl.color }}
                    />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {sl.name}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {sl.description}
                  </p>
                </td>

                {acts.map((act) => {
                  const cellScenes = scenes.filter(
                    (sc) => sc.act === act && sc.storylines.includes(sl.id)
                  );
                  return (
                    <td
                      key={act}
                      className="border-l border-zinc-200 p-3 dark:border-zinc-800"
                    >
                      <div className="space-y-2">
                        {cellScenes.length === 0 ? (
                          <div className="rounded border border-dashed border-zinc-200 p-3 text-center dark:border-zinc-800">
                            <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                              Hueco narrativo
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                void createNote({
                                  folder: '01-Novela-Meridiano/Escenas',
                                  name: `0${scenes.length + 1} - Escena ${act}`,
                                  kind: 'scene',
                                  act,
                                  storylines: [sl.id],
                                })
                              }
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Añadir escena</span>
                            </button>
                          </div>
                        ) : (
                          cellScenes.map((sc) => (
                            <button
                              key={sc.path}
                              type="button"
                              onClick={() => openTab({ type: 'note', path: sc.path })}
                              className="block w-full rounded-md border border-zinc-200 bg-stone-50/70 p-2.5 text-left transition-colors hover:border-blue-500/50 hover:bg-blue-500/5 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-blue-500/50"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                  {sc.title}
                                </span>
                                <span className="font-mono-code text-[10px] tabular-nums text-zinc-400 shrink-0">
                                  #{sc.order}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <span className="truncate">{sc.pov}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-code tabular-nums shrink-0">
                                  {sc.wordCount}p
                                </span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
