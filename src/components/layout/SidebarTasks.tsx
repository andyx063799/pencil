import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, ListTodo } from 'lucide-react';
import { extractTasks, type TaskItem } from '../../core/markdown/tasks';
import { useVaultStore } from '../../state/useVaultStore';

type TaskFilter = 'open' | 'all' | 'done';

interface TaskGroup {
  path: string;
  noteName: string;
  tasks: TaskItem[];
  openCount: number;
}

export const SidebarTasks: React.FC = () => {
  const { notes, openTab, requestEditorFocus, toggleTaskAtLine } = useVaultStore();
  const [filter, setFilter] = useState<TaskFilter>('open');
  const [query, setQuery] = useState('');

  // Scan the vault once per notes change; filters are cheap afterwards.
  const allTasks = useMemo(() => notes.flatMap((note) => extractTasks(note)), [notes]);
  const totals = useMemo(
    () => ({
      total: allTasks.length,
      open: allTasks.reduce((count, task) => (task.done ? count : count + 1), 0),
    }),
    [allTasks]
  );

  const groups = useMemo<TaskGroup[]>(() => {
    const q = query.trim().toLowerCase();
    const byNote = new Map<string, TaskGroup>();

    for (const task of allTasks) {
      if (filter === 'open' && task.done) continue;
      if (filter === 'done' && !task.done) continue;
      if (
        q &&
        !task.text.toLowerCase().includes(q) &&
        !task.noteName.toLowerCase().includes(q)
      ) {
        continue;
      }

      const group = byNote.get(task.path) ?? {
        path: task.path,
        noteName: task.noteName,
        tasks: [],
        openCount: 0,
      };
      group.tasks.push(task);
      if (!task.done) group.openCount += 1;
      byNote.set(task.path, group);
    }

    return Array.from(byNote.values()).sort((a, b) =>
      a.noteName.localeCompare(b.noteName)
    );
  }, [allTasks, filter, query]);

  const openTask = (path: string, line: number) => {
    openTab({ type: 'note', path });
    requestEditorFocus(path, line);
  };

  const filterButton = (value: TaskFilter, label: string) => (
    <button
      type="button"
      onClick={() => setFilter(value)}
      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
        filter === value
          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
          : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
        <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
          <ListTodo className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          Tareas de la Bóveda
        </span>
        <span className="font-mono-code text-[11px] tabular-nums text-zinc-400">
          {totals.open}/{totals.total}
        </span>
      </div>

      <div className="space-y-2 border-b border-zinc-200/80 px-2.5 py-2 dark:border-zinc-800/80">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrar tareas..."
          className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <div className="flex items-center gap-1">
          {filterButton('open', 'Pendientes')}
          {filterButton('all', 'Todas')}
          {filterButton('done', 'Hechas')}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {groups.length === 0 ? (
          <div className="px-2 py-6 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
            {totals.total === 0
              ? 'Todavía no hay tareas. Añade una con - [ ] en cualquier nota.'
              : 'No hay tareas que coincidan con el filtro.'}
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => (
              <div key={group.path}>
                <div className="flex items-center justify-between px-1 pb-1">
                  <button
                    type="button"
                    onClick={() => openTab({ type: 'note', path: group.path })}
                    title={group.path}
                    className="min-w-0 truncate text-left text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  >
                    {group.noteName}
                  </button>
                  <span className="ml-2 shrink-0 font-mono-code text-[10px] tabular-nums text-zinc-400">
                    {group.openCount}
                  </span>
                </div>
                <div className="space-y-0.5">
                  {group.tasks.map((task) => (
                    <div
                      key={`${task.path}:${task.line}`}
                      className="flex items-start gap-2 rounded px-1.5 py-1 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70"
                    >
                      <button
                        type="button"
                        onClick={() => void toggleTaskAtLine(task.path, task.line)}
                        title={task.done ? 'Marcar como pendiente' : 'Marcar como hecha'}
                        className="mt-0.5 shrink-0 text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {task.done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openTask(task.path, task.line)}
                        title={`${task.folder || 'Raíz'} · línea ${task.line}`}
                        className={`min-w-0 flex-1 text-left text-xs leading-snug ${
                          task.done
                            ? 'text-zinc-400 line-through dark:text-zinc-500'
                            : 'text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {task.text || '(tarea sin texto)'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
