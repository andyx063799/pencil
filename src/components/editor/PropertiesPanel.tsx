import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { NoteFile, NoteFrontmatter, NoteKind, SceneStatus } from '../../core/types/vault';
import { useVaultStore } from '../../state/useVaultStore';

interface PropertiesPanelProps {
  note: NoteFile;
  onUpdate: (patch: Partial<NoteFrontmatter>) => void;
}

/** Keys rendered by first-class controls; everything else is a custom field. */
const RESERVED_KEYS = new Set([
  'title',
  'kind',
  'tags',
  'aliases',
  'storylines',
  'act',
  'sceneOrder',
  'status',
  'pov',
  'location',
  'summary',
  'createdAt',
  'updatedAt',
]);

function fieldToString(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(', ');
  if (value === null || value === undefined) return '';
  return String(value);
}

function parseFieldValue(input: string, previous: unknown): unknown {
  if (Array.isArray(previous)) {
    return input
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  }
  if (typeof previous === 'number' && input.trim() !== '' && !Number.isNaN(Number(input))) {
    return Number(input);
  }
  if (typeof previous === 'boolean') return input.trim().toLowerCase() === 'true';
  return input;
}

const NOTE_KINDS: Array<{ value: NoteKind; label: string }> = [
  { value: 'note', label: 'Nota general' },
  { value: 'scene', label: 'Escena narrativa' },
  { value: 'character', label: 'Personaje (Biblia)' },
  { value: 'location', label: 'Ubicación (Biblia)' },
  { value: 'rule', label: 'Regla del mundo' },
  { value: 'artifact', label: 'Objeto / Artefacto' },
  { value: 'technical', label: 'Documento técnico' },
];

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({ note, onUpdate }) => {
  const { storylines } = useVaultStore();
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldValue, setNewFieldValue] = useState('');
  const kind = (note.frontmatter.kind as NoteKind) ?? 'note';
  const assignedStorylines = Array.isArray(note.frontmatter.storylines)
    ? note.frontmatter.storylines.map(String)
    : [];
  const tagsString = Array.isArray(note.frontmatter.tags)
    ? note.frontmatter.tags.join(', ')
    : '';
  const aliasesString = Array.isArray(note.frontmatter.aliases)
    ? note.frontmatter.aliases.join(', ')
    : '';
  const customEntries = Object.entries(note.frontmatter).filter(
    ([key]) => !RESERVED_KEYS.has(key)
  );

  const addCustomField = () => {
    const key = newFieldName.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '');
    if (!key || RESERVED_KEYS.has(key)) return;
    onUpdate({ [key]: newFieldValue });
    setNewFieldName('');
    setNewFieldValue('');
  };

  const toggleStoryline = (slId: string) => {
    const next = assignedStorylines.includes(slId)
      ? assignedStorylines.filter((id) => id !== slId)
      : [...assignedStorylines, slId];
    onUpdate({ storylines: next });
  };

  return (
    <div className="border-b border-zinc-200 bg-stone-50/70 px-5 py-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Tipo de ficha
          </span>
          <select
            value={kind}
            onChange={(e) => onUpdate({ kind: e.target.value as NoteKind })}
            className="rounded border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            {NOTE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Etiquetas (separadas por coma)
          </span>
          <input
            type="text"
            value={tagsString}
            onChange={(e) =>
              onUpdate({
                tags: e.target.value
                  .split(',')
                  .map((s) => s.trim().replace(/^#/, ''))
                  .filter(Boolean),
              })
            }
            placeholder="escena, acto-1, lore"
            className="rounded border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Alias (separados por coma)
          </span>
          <input
            type="text"
            value={aliasesString}
            onChange={(e) =>
              onUpdate({
                aliases: e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
            placeholder="El Meridiano, la ciudad"
            className="rounded border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>

        {kind === 'scene' ? (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Acto y orden
              </span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={String(note.frontmatter.act ?? 'Acto I')}
                  onChange={(e) => onUpdate({ act: e.target.value })}
                  className="w-2/3 rounded border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
                <input
                  type="number"
                  min={1}
                  value={Number(note.frontmatter.sceneOrder ?? 1)}
                  onChange={(e) => onUpdate({ sceneOrder: Number(e.target.value) || 1 })}
                  className="w-1/3 rounded border border-zinc-200 bg-white px-2 py-1.5 font-mono-code tabular-nums text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Estado / POV
              </span>
              <div className="flex gap-1.5">
                <select
                  value={String(note.frontmatter.status ?? 'draft')}
                  onChange={(e) => onUpdate({ status: e.target.value as SceneStatus })}
                  className="w-1/2 rounded border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  <option value="draft">Borrador</option>
                  <option value="revision">Revisión</option>
                  <option value="final">Final</option>
                </select>
                <input
                  type="text"
                  value={String(note.frontmatter.pov ?? '')}
                  onChange={(e) => onUpdate({ pov: e.target.value })}
                  placeholder="POV"
                  className="w-1/2 rounded border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Ubicación
              </span>
              <input
                type="text"
                value={String(note.frontmatter.location ?? '')}
                onChange={(e) => onUpdate({ location: e.target.value })}
                placeholder="Ciudad, sala, nave..."
                className="rounded border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
          </>
        ) : (
          <label className="flex flex-col gap-1 md:col-span-2">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Resumen breve
            </span>
            <input
              type="text"
              value={String(note.frontmatter.summary ?? '')}
              onChange={(e) => onUpdate({ summary: e.target.value })}
              placeholder="Resumen estructural o sinopsis de la ficha"
              className="rounded border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>
        )}
      </div>

      {(kind === 'scene' || kind === 'character' || kind === 'location' || kind === 'rule' || kind === 'artifact') && (
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-zinc-200/80 pt-2.5 dark:border-zinc-800">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Storylines asociadas:
          </span>
          {storylines.map((sl) => {
            const active = assignedStorylines.includes(sl.id);
            return (
              <button
                key={sl.id}
                type="button"
                onClick={() => toggleStoryline(sl.id)}
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'border-blue-500/50 bg-blue-500/10 text-zinc-900 dark:text-zinc-100'
                    : 'border-zinc-200 text-zinc-500 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-xs shrink-0"
                  style={{ backgroundColor: sl.color }}
                />
                <span>{sl.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Free-form frontmatter fields (status, POV, custom metadata, ...) */}
      <div className="mt-3 border-t border-zinc-200/80 pt-2.5 dark:border-zinc-800">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Campos personalizados
          </span>
          <span className="font-mono-code text-[10px] text-zinc-400">
            {customEntries.length}
          </span>
        </div>

        {customEntries.length > 0 && (
          <div className="mb-2 grid grid-cols-1 gap-1.5 md:grid-cols-2">
            {customEntries.map(([key, value]) => (
              <div key={key} className="group flex items-center gap-1.5">
                <span
                  title={key}
                  className="w-28 shrink-0 truncate rounded bg-zinc-200/60 px-1.5 py-1 font-mono-code text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  {key}
                </span>
                <input
                  type="text"
                  value={fieldToString(value)}
                  onChange={(e) => onUpdate({ [key]: parseFieldValue(e.target.value, value) })}
                  className="min-w-0 flex-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => onUpdate({ [key]: undefined })}
                  title={`Eliminar el campo «${key}»`}
                  className="shrink-0 rounded p-1 text-zinc-400 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addCustomField();
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={newFieldName}
            onChange={(e) => setNewFieldName(e.target.value)}
            placeholder="campo (p. ej. estado)"
            className="w-32 shrink-0 rounded border border-dashed border-zinc-300 bg-transparent px-2 py-1 font-mono-code text-[11px] text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:text-zinc-100"
          />
          <input
            type="text"
            value={newFieldValue}
            onChange={(e) => setNewFieldValue(e.target.value)}
            placeholder="valor"
            className="min-w-0 flex-1 rounded border border-dashed border-zinc-300 bg-transparent px-2 py-1 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={!newFieldName.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <Plus className="h-3 w-3" />
            Añadir
          </button>
        </form>
      </div>
    </div>
  );
};
