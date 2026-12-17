import React, { useMemo, useState } from 'react';
import { BookMarked, GitBranch, Kanban, ListOrdered, Plus, Trash2 } from 'lucide-react';
import type { Storyline } from '../../core/types/storylines';
import { useVaultStore } from '../../state/useVaultStore';
import { PlotMatrixView } from './PlotMatrixView';
import { StoryBibleView } from './StoryBibleView';
import { TimelineView } from './TimelineView';

type StudioTab = 'timeline' | 'matrix' | 'bible' | 'arcs';

const ARC_COLORS = ['#2563EB', '#D97706', '#0D9488', '#DC2626', '#7C3AED', '#059669'];

export const StorylinesStudio: React.FC = () => {
  const { storylines, scenes, storyBible, createNote, upsertStoryline, deleteStoryline } =
    useVaultStore();

  const [activeTab, setActiveTab] = useState<StudioTab>('timeline');
  const [newArcFormOpen, setNewArcFormOpen] = useState(false);
  const [arcName, setArcName] = useState('');
  const [arcDesc, setArcDesc] = useState('');
  const [arcChars, setArcChars] = useState('');
  const [arcColor, setArcColor] = useState(ARC_COLORS[0]);

  const totalWords = useMemo(
    () => scenes.reduce((acc, s) => acc + s.wordCount, 0),
    [scenes]
  );

  const handleCreateArc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arcName.trim()) return;
    const id = arcName
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const storyline: Storyline = {
      id: `${id}-${Date.now().toString(36).slice(-3)}`,
      name: arcName.trim(),
      color: arcColor,
      description: arcDesc.trim() || 'Línea argumental sin descripción.',
      characters: arcChars
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
      createdAt: Date.now(),
    };
    await upsertStoryline(storyline);
    setArcName('');
    setArcDesc('');
    setArcChars('');
    setNewArcFormOpen(false);
  };

  return (
    <div className="flex h-full flex-col bg-stone-50 dark:bg-[#111215]">
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 bg-white px-6 py-3.5 dark:border-zinc-800 dark:bg-[#141519]">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Estudio Narrativo y Storylines
          </h1>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-mono-code tabular-nums">{storylines.length} arcos</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-code tabular-nums">{scenes.length} escenas</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-code tabular-nums">{storyBible.length} fichas en Biblia</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-code tabular-nums">{totalWords} palabras en escenas</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              void createNote({
                folder: '01-Novela-Meridiano/Escenas',
                name: `0${scenes.length + 1} - Nueva Escena`,
                kind: 'scene',
                act: 'Acto II',
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nueva Escena</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('arcs');
              setNewArcFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nuevo Arco</span>
          </button>
        </div>
      </div>

      {/* Studio Sub-navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-zinc-200 bg-white px-6 py-1.5 dark:border-zinc-800 dark:bg-[#141519]">
        {[
          { id: 'timeline', label: 'Timeline de Escenas', icon: ListOrdered },
          { id: 'matrix', label: 'Matriz de Tramas', icon: Kanban },
          { id: 'bible', label: 'Biblia de Historia', icon: BookMarked },
          { id: 'arcs', label: 'Arcos Narrativos', icon: GitBranch },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as StudioTab)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === 'timeline' && <TimelineView />}
        {activeTab === 'matrix' && <PlotMatrixView />}
        {activeTab === 'bible' && <StoryBibleView />}
        {activeTab === 'arcs' && (
          <div className="mx-auto max-w-4xl space-y-6">
            {newArcFormOpen && (
              <form
                onSubmit={(e) => void handleCreateArc(e)}
                className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60"
              >
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Crear nueva línea argumental (Storyline)
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium text-zinc-600 dark:text-zinc-400">
                      Nombre del arco
                    </span>
                    <input
                      type="text"
                      required
                      value={arcName}
                      onChange={(e) => setArcName(e.target.value)}
                      placeholder="Ej. Subtrama: El Sabotaje Ferroviario"
                      className="rounded border border-zinc-200 bg-transparent px-3 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:text-zinc-100"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium text-zinc-600 dark:text-zinc-400">
                      Personajes / POV asociados (coma)
                    </span>
                    <input
                      type="text"
                      value={arcChars}
                      onChange={(e) => setArcChars(e.target.value)}
                      placeholder="Lyra Vane, Kaelen Thorne"
                      className="rounded border border-zinc-200 bg-transparent px-3 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:text-zinc-100"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs md:col-span-2">
                    <span className="font-medium text-zinc-600 dark:text-zinc-400">
                      Descripción y conflicto central
                    </span>
                    <textarea
                      rows={2}
                      value={arcDesc}
                      onChange={(e) => setArcDesc(e.target.value)}
                      placeholder="Objetivo dramático de esta línea argumental..."
                      className="rounded border border-zinc-200 bg-transparent px-3 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:text-zinc-100"
                    />
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">Color:</span>
                    {ARC_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setArcColor(c)}
                        className={`h-5 w-5 rounded-xs border transition-transform ${
                          arcColor === c ? 'scale-110 border-zinc-900 dark:border-white' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`Color ${c}`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setNewArcFormOpen(false)}
                      className="rounded border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      Guardar Storyline
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/40">
              {storylines.map((sl) => {
                const count = scenes.filter((sc) => sc.storylines.includes(sl.id)).length;
                return (
                  <div key={sl.id} className="flex items-start justify-between gap-4 p-5">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: sl.color }}
                        />
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {sl.name}
                        </h3>
                      </div>
                      <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {sl.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span className="font-mono-code tabular-nums">
                          {count} escenas vinculadas
                        </span>
                        {sl.characters.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Personajes: {sl.characters.join(', ')}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void deleteStoryline(sl.id)}
                      title="Eliminar storyline"
                      className="rounded p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
